// Lógica de negocio: crea/actualiza una "solicitud" (submission), guarda cada
// sección por separado en OneDrive/SharePoint y arma el correo de aviso.

const crypto = require('crypto');
const graph = require('./backend'); // backend seleccionable: Graph (producción) o local (pruebas)
const { getStage, STAGE_ORDER } = require('./schema');

const ROOT = process.env.ROOT_FOLDER || 'Altas de Clientes';

function sanitize(name) {
  return String(name || '')
    .replace(/["*:<>?/\\|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'cliente';
}

function indexPath(id) {
  return `${ROOT}/_index/${id}.json`;
}

function manifestPath(folder) {
  return `${ROOT}/${folder}/_respuestas.json`;
}

// Carga la solicitud por id. Devuelve { folder, manifest } o null.
async function load(id) {
  if (!id) return null;
  const idx = await graph.readJson(indexPath(id));
  if (!idx) return null;
  const manifest = await graph.readJson(manifestPath(idx.folder));
  if (!manifest) return null;
  return { folder: idx.folder, manifest };
}

// Crea la estructura inicial para una solicitud nueva.
async function create(stageKey, razonSocial) {
  const id = crypto.randomUUID();
  const folder = `${sanitize(razonSocial)}__${id.slice(0, 8)}`;
  await graph.ensureFolderPath([ROOT, folder]);
  await graph.ensureFolderPath([ROOT, '_index']);

  const manifest = {
    id,
    folder,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    currentStage: stageKey,
    status: 'in_progress',
    answers: {},     // { campo: valor }
    files: {},       // { campo: [{name, webUrl, size}] }
    completedSections: [],
    completedStages: [],
  };
  await graph.writeJson(`${ROOT}/${folder}`, '_respuestas.json', manifest);
  await graph.writeJson(`${ROOT}/_index`, `${id}.json`, { folder });
  return { folder, manifest };
}

// Guarda una sección: respuestas de texto + archivos subidos.
// `files` es el arreglo de multer (req.files); `tmpFiles` se borran fuera.
async function saveSection({ id, stageKey, sectionKey, answers, files }) {
  const stage = getStage(stageKey);
  if (!stage) throw new Error('Etapa desconocida.');
  const section = stage.sections.find((s) => s.key === sectionKey);
  if (!section) throw new Error('Sección desconocida.');

  // Crea la solicitud en la primera sección si no existe.
  let state = await load(id);
  if (!state) {
    const razon = answers.razon_social || answers.nombre_comercial || 'cliente';
    state = await create(stageKey, razon);
  }
  const { folder, manifest } = state;

  // Guarda respuestas de texto de los campos de esta sección.
  const textFields = section.fields.filter((f) => f.type !== 'file');
  for (const f of textFields) {
    if (answers[f.key] !== undefined) manifest.answers[f.key] = answers[f.key];
  }

  // Sube archivos a la carpeta de la solicitud.
  const folderPath = `${ROOT}/${folder}`;
  for (const file of files || []) {
    const fieldDef = section.fields.find((f) => f.key === file.fieldname && f.type === 'file');
    if (!fieldDef) continue;
    const safeOriginal = sanitize(file.originalname).replace(/\s/g, '_');
    const destName = `${fieldDef.key}__${safeOriginal}`;
    const meta = await graph.uploadFile(file.path, folderPath, destName, file.size);
    if (!manifest.files[fieldDef.key]) manifest.files[fieldDef.key] = [];
    // Evita duplicar el mismo nombre si re-suben.
    manifest.files[fieldDef.key] = manifest.files[fieldDef.key].filter((x) => x.name !== meta.name);
    manifest.files[fieldDef.key].push(meta);
  }

  if (!manifest.completedSections.includes(sectionKey)) {
    manifest.completedSections.push(sectionKey);
  }
  manifest.updatedAt = new Date().toISOString();
  await graph.writeJson(folderPath, '_respuestas.json', manifest);
  return manifest;
}

// Marca una etapa como completada y dispara el correo de aviso.
async function completeStage({ id, stageKey }) {
  const state = await load(id);
  if (!state) throw new Error('No se encontró la solicitud.');
  const { folder, manifest } = state;

  if (!manifest.completedStages.includes(stageKey)) {
    manifest.completedStages.push(stageKey);
  }
  const stageIndex = STAGE_ORDER.indexOf(stageKey);
  const nextStage = STAGE_ORDER[stageIndex + 1] || null;
  manifest.currentStage = nextStage || stageKey;
  manifest.status = nextStage ? 'in_progress' : 'completed';
  manifest.updatedAt = new Date().toISOString();
  await graph.writeJson(`${ROOT}/${folder}`, '_respuestas.json', manifest);

  const url = await graph.folderUrl(`${ROOT}/${folder}`);
  await sendNotification(manifest, stageKey, url);
  return { manifest, nextStage };
}

function buildSummaryHtml(manifest, stageKey, folderLink) {
  const stage = getStage(stageKey);
  const rows = [];
  for (const section of stage.sections) {
    rows.push(`<tr><td colspan="2" style="background:#0f2742;color:#fff;padding:8px 12px;font-weight:600">${section.title}</td></tr>`);
    for (const f of section.fields) {
      if (f.type === 'file') {
        const list = (manifest.files[f.key] || [])
          .map((x) => x.webUrl ? `<a href="${x.webUrl}">${x.name}</a>` : x.name)
          .join('<br>') || '<i>—</i>';
        rows.push(`<tr><td style="padding:6px 12px;border-bottom:1px solid #eee;width:45%">${f.label}</td><td style="padding:6px 12px;border-bottom:1px solid #eee">${list}</td></tr>`);
      } else {
        const v = manifest.answers[f.key];
        const val = Array.isArray(v) ? v.join(', ') : (v ?? '<i>—</i>');
        rows.push(`<tr><td style="padding:6px 12px;border-bottom:1px solid #eee;width:45%">${f.label}</td><td style="padding:6px 12px;border-bottom:1px solid #eee">${val}</td></tr>`);
      }
    }
  }
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:720px">
    <h2 style="color:#0f2742">Nueva alta de cliente — ${stage.title}</h2>
    <p>Se completó la <b>${stage.title}</b> de la solicitud <code>${manifest.id}</code>.</p>
    ${folderLink ? `<p><a href="${folderLink}" style="background:#0f2742;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px">Ver carpeta y archivos</a></p>` : ''}
    <table style="border-collapse:collapse;width:100%;font-size:14px;border:1px solid #ddd">${rows.join('')}</table>
    <p style="color:#777;font-size:12px">Carpeta: ${manifest.folder}</p>
  </div>`;
}

async function sendNotification(manifest, stageKey, folderLink) {
  const owner = process.env.OWNER_EMAIL;
  if (!owner) return; // sin destinatario configurado, no se envía
  const stage = getStage(stageKey);
  const html = buildSummaryHtml(manifest, stageKey, folderLink);
  const recipients = owner.split(',').map((s) => s.trim()).filter(Boolean);
  await graph.sendMail(`Alta de cliente — ${manifest.answers.razon_social || manifest.folder} — ${stage.title}`, html, recipients);

  // Confirmación opcional al representante legal.
  if (process.env.SEND_CLIENT_CONFIRMATION === 'true' && manifest.answers.rep_correo) {
    const confirm = `<div style="font-family:Arial,sans-serif"><h2 style="color:#0f2742">Recibimos tu información</h2>
      <p>Hola ${manifest.answers.rep_nombre || ''}, recibimos correctamente la <b>${stage.title}</b> de ${manifest.answers.razon_social || ''}. Te contactaremos para los siguientes pasos.</p></div>`;
    try {
      await graph.sendMail('Recibimos tu alta de cliente', confirm, manifest.answers.rep_correo);
    } catch (_) { /* la confirmación al cliente no debe romper el flujo */ }
  }
}

module.exports = { load, saveSection, completeStage };
