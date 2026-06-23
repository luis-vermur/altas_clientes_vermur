// Backend de almacenamiento LOCAL para pruebas sin OneDrive/SharePoint.
// Guarda todo en la carpeta ./data y "envía" correos escribiéndolos en
// ./data/_correos. Implementa la misma interfaz que src/graph.js.

const fs = require('fs/promises');
const fssync = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');

function abs(rel) {
  return path.join(DATA_DIR, ...String(rel).split('/'));
}

function configured() {
  return true; // el modo local siempre está disponible
}

async function ensureFolderPath(segments) {
  const rel = segments.join('/');
  await fs.mkdir(abs(rel), { recursive: true });
  return rel;
}

async function uploadFile(localPath, destFolderPath, fileName, sizeBytes) {
  await fs.mkdir(abs(destFolderPath), { recursive: true });
  const dest = abs(`${destFolderPath}/${fileName}`);
  await fs.copyFile(localPath, dest);
  return { name: fileName, webUrl: `file://${dest}`, size: sizeBytes };
}

async function writeJson(folderPath, fileName, obj) {
  await fs.mkdir(abs(folderPath), { recursive: true });
  const dest = abs(`${folderPath}/${fileName}`);
  await fs.writeFile(dest, JSON.stringify(obj, null, 2), 'utf8');
  return { webUrl: `file://${dest}` };
}

async function readJson(filePath) {
  try {
    const txt = await fs.readFile(abs(filePath), 'utf8');
    return JSON.parse(txt);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function folderUrl(folderPath) {
  return fssync.existsSync(abs(folderPath)) ? `file://${abs(folderPath)}` : null;
}

async function sendMail(subject, html, to) {
  await fs.mkdir(abs('_correos'), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const recipients = (Array.isArray(to) ? to : [to]).join(', ');
  const file = abs(`_correos/${stamp}.html`);
  await fs.writeFile(file, `<!-- Para: ${recipients} | Asunto: ${subject} -->\n${html}`, 'utf8');
  console.log(`[correo simulado] "${subject}" -> ${recipients}  (guardado en ${file})`);
  return true;
}

module.exports = { configured, ensureFolderPath, uploadFile, writeJson, readJson, folderUrl, sendMail };
