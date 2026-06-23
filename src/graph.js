// Integración con Microsoft Graph (OneDrive / SharePoint + correo).
// Usa el flujo "client credentials" (app-only): NO requiere que el cliente
// inicie sesión. Tú registras una app en Entra ID (Azure AD) una sola vez.
//
// Variables de entorno necesarias (ver README):
//   GRAPH_TENANT_ID
//   GRAPH_CLIENT_ID
//   GRAPH_CLIENT_SECRET
//   GRAPH_DRIVE         -> ej. "users/altas@tuempresa.com/drive"  (OneDrive)
//                       -> o   "sites/{SITE_ID}/drive"            (SharePoint)
//   MAIL_SENDER         -> buzón desde el que se envía el correo (ej. altas@tuempresa.com)

const fs = require('fs/promises');

const TENANT = process.env.GRAPH_TENANT_ID;
const CLIENT_ID = process.env.GRAPH_CLIENT_ID;
const CLIENT_SECRET = process.env.GRAPH_CLIENT_SECRET;
const DRIVE = (process.env.GRAPH_DRIVE || '').replace(/\/$/, '');
const GRAPH = 'https://graph.microsoft.com/v1.0';

let _token = null;
let _tokenExp = 0;

function configured() {
  return Boolean(TENANT && CLIENT_ID && CLIENT_SECRET && DRIVE);
}

async function getToken() {
  const now = Date.now();
  if (_token && now < _tokenExp - 60_000) return _token;

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const res = await fetch(`https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) {
    throw new Error(`No se pudo obtener token de Graph (${res.status}): ${await res.text()}`);
  }
  const json = await res.json();
  _token = json.access_token;
  _tokenExp = now + json.expires_in * 1000;
  return _token;
}

async function graph(path, options = {}) {
  const token = await getToken();
  const res = await fetch(`${GRAPH}/${DRIVE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  return res;
}

function encodePath(p) {
  // Codifica cada segmento de la ruta, conservando las diagonales.
  return p.split('/').map(encodeURIComponent).join('/');
}

// Crea una carpeta (idempotente). parentPath puede ser '' para la raíz.
async function ensureFolder(parentPath, name) {
  const childrenPath = parentPath
    ? `/root:/${encodePath(parentPath)}:/children`
    : '/root/children';
  const res = await graph(childrenPath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      folder: {},
      '@microsoft.graph.conflictBehavior': 'fail',
    }),
  });
  if (res.ok || res.status === 409) return true; // 409 = ya existe
  throw new Error(`No se pudo crear la carpeta "${name}" (${res.status}): ${await res.text()}`);
}

// Asegura que exista una ruta completa de carpetas anidadas.
async function ensureFolderPath(segments) {
  let parent = '';
  for (const seg of segments) {
    await ensureFolder(parent, seg);
    parent = parent ? `${parent}/${seg}` : seg;
  }
  return parent;
}

// Sube un archivo desde disco. Decide automáticamente entre subida simple
// (<=4MB) y sesión de subida reanudable (archivos grandes, hasta 100MB+).
async function uploadFile(localPath, destFolderPath, fileName, sizeBytes) {
  const destPath = `${destFolderPath}/${fileName}`;
  const SIMPLE_LIMIT = 4 * 1024 * 1024;

  if (sizeBytes <= SIMPLE_LIMIT) {
    const buf = await fs.readFile(localPath);
    const res = await graph(`/root:/${encodePath(destPath)}:/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buf,
    });
    if (!res.ok) throw new Error(`Error al subir ${fileName} (${res.status}): ${await res.text()}`);
    const item = await res.json();
    return { name: item.name, webUrl: item.webUrl, size: sizeBytes };
  }

  // Sesión de subida reanudable, por bloques (chunks).
  const sessRes = await graph(`/root:/${encodePath(destPath)}:/createUploadSession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }),
  });
  if (!sessRes.ok) throw new Error(`No se pudo iniciar la subida de ${fileName} (${sessRes.status}): ${await sessRes.text()}`);
  const { uploadUrl } = await sessRes.json();

  const CHUNK = 5 * 1024 * 1024; // 5 MB (múltiplo de 320 KiB requerido por Graph)
  const fh = await fs.open(localPath, 'r');
  let finalItem = null;
  try {
    let start = 0;
    while (start < sizeBytes) {
      const end = Math.min(start + CHUNK, sizeBytes);
      const len = end - start;
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, start);
      const res = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Length': String(len),
          'Content-Range': `bytes ${start}-${end - 1}/${sizeBytes}`,
        },
        body: buf,
      });
      if (![200, 201, 202].includes(res.status)) {
        throw new Error(`Error en bloque de ${fileName} (${res.status}): ${await res.text()}`);
      }
      if (res.status === 200 || res.status === 201) {
        finalItem = await res.json();
      }
      start = end;
    }
  } finally {
    await fh.close();
  }
  return { name: finalItem?.name || fileName, webUrl: finalItem?.webUrl || null, size: sizeBytes };
}

// Escribe un objeto JSON como archivo en la carpeta indicada.
async function writeJson(folderPath, fileName, obj) {
  const destPath = `${folderPath}/${fileName}`;
  const res = await graph(`/root:/${encodePath(destPath)}:/content`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(obj, null, 2),
  });
  if (!res.ok) throw new Error(`No se pudo guardar ${fileName} (${res.status}): ${await res.text()}`);
  const item = await res.json();
  return { webUrl: item.webUrl };
}

// Lee un archivo JSON. Devuelve null si no existe.
async function readJson(filePath) {
  const res = await graph(`/root:/${encodePath(filePath)}:/content`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`No se pudo leer ${filePath} (${res.status}): ${await res.text()}`);
  return res.json();
}

// Devuelve el webUrl de una carpeta (o null si no existe).
async function folderUrl(folderPath) {
  const res = await graph(`/root:/${encodePath(folderPath)}`);
  if (!res.ok) return null;
  const item = await res.json();
  return item.webUrl || null;
}

// Envía un correo desde el buzón MAIL_SENDER usando Graph (permiso Mail.Send).
async function sendMail(subject, html, to) {
  const sender = process.env.MAIL_SENDER;
  if (!sender) throw new Error('Falta la variable MAIL_SENDER.');
  const token = await getToken();
  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean).map((address) => ({
    emailAddress: { address },
  }));
  const res = await fetch(`${GRAPH}/users/${encodeURIComponent(sender)}/sendMail`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'HTML', content: html },
        toRecipients: recipients,
      },
      saveToSentItems: true,
    }),
  });
  if (!res.ok) throw new Error(`No se pudo enviar el correo (${res.status}): ${await res.text()}`);
  return true;
}

module.exports = {
  configured,
  ensureFolderPath,
  uploadFile,
  writeJson,
  readJson,
  folderUrl,
  sendMail,
};
