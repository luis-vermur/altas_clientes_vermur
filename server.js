// Servidor principal. Sirve el formulario y expone la API.
require('dotenv').config();

const path = require('path');
const os = require('os');
const fs = require('fs/promises');
const express = require('express');
const multer = require('multer');

const backend = require('./src/backend');
const storage = require('./src/storage');
const { getStage, STAGE_ORDER } = require('./src/schema');

const app = express();
const PORT = process.env.PORT || 3000;

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 105 * 1024 * 1024 }, // 105 MB de margen sobre el tope de 100 MB
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Esquema del formulario (lo consume el frontend) ---
app.get('/api/schema', (req, res) => {
  const key = req.query.stage || STAGE_ORDER[0];
  const stage = getStage(key);
  if (!stage) return res.status(404).json({ error: 'Etapa no encontrada.' });
  res.json(stage);
});

// --- Reanudar: devuelve lo ya guardado de una solicitud ---
app.get('/api/submissions/:id', async (req, res) => {
  try {
    const state = await storage.load(req.params.id);
    if (!state) return res.status(404).json({ error: 'Solicitud no encontrada.' });
    const m = state.manifest;
    res.json({
      id: m.id,
      currentStage: m.currentStage,
      status: m.status,
      answers: m.answers,
      // Solo nombres de archivos ya cargados (no URLs internas).
      files: Object.fromEntries(
        Object.entries(m.files).map(([k, arr]) => [k, arr.map((x) => ({ name: x.name }))])
      ),
      completedSections: m.completedSections,
      completedStages: m.completedStages,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function normalizeAnswers(section, body) {
  const out = {};
  for (const f of section.fields) {
    if (f.type === 'file') continue;
    let v = body[f.key];
    if (f.type === 'checkbox') {
      if (v === undefined) v = [];
      else if (!Array.isArray(v)) v = [v];
    }
    if (v !== undefined) out[f.key] = v;
  }
  return out;
}

function validate(section, answers, files, manifest) {
  const errors = [];
  const byField = {};
  for (const x of files || []) (byField[x.fieldname] = byField[x.fieldname] || []).push(x);

  for (const f of section.fields) {
    if (f.type === 'file') {
      const uploaded = (byField[f.key] || []).length > 0;
      const existing = manifest && manifest.files && (manifest.files[f.key] || []).length > 0;
      if (f.required && !uploaded && !existing) errors.push(`Falta el archivo: ${f.label}`);
      const fs = byField[f.key] || [];
      if (fs.length > f.maxFiles) errors.push(`${f.label}: máximo ${f.maxFiles} archivo(s).`);
      for (const x of fs) {
        if (x.size > f.maxSizeMB * 1024 * 1024) errors.push(`${f.label}: "${x.originalname}" supera ${f.maxSizeMB} MB.`);
      }
    } else if (f.required && f.type === 'checkbox') {
      if (!answers[f.key] || answers[f.key].length === 0) errors.push(`Selecciona al menos una opción: ${f.label}`);
    } else if (f.required) {
      if (answers[f.key] === undefined || String(answers[f.key]).trim() === '') errors.push(`Campo obligatorio: ${f.label}`);
    }
  }
  return errors;
}

// --- Guardar una sección (texto + archivos) ---
app.post('/api/submissions/sections', upload.any(), async (req, res) => {
  const tmp = (req.files || []).map((f) => f.path);
  try {
    if (!backend.configured()) {
      return res.status(503).json({ error: 'El servidor no tiene configurado el almacenamiento. Revisa las variables de entorno.' });
    }
    const stageKey = req.body.stage || STAGE_ORDER[0];
    const sectionKey = req.body.section;
    const id = req.body.id || null;

    const stage = getStage(stageKey);
    if (!stage) return res.status(400).json({ error: 'Etapa inválida.' });
    const section = stage.sections.find((s) => s.key === sectionKey);
    if (!section) return res.status(400).json({ error: 'Sección inválida.' });

    const answers = normalizeAnswers(section, req.body);
    const existing = id ? await storage.load(id) : null;
    const errors = validate(section, answers, req.files, existing ? existing.manifest : null);
    if (errors.length) return res.status(422).json({ errors });

    const manifest = await storage.saveSection({
      id,
      stageKey,
      sectionKey,
      answers,
      files: req.files,
    });

    res.json({ id: manifest.id, completedSections: manifest.completedSections });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    await Promise.all(tmp.map((p) => fs.unlink(p).catch(() => {})));
  }
});

// --- Completar una etapa (dispara el correo de aviso) ---
app.post('/api/submissions/:id/complete', async (req, res) => {
  try {
    const stageKey = (req.body && req.body.stage) || STAGE_ORDER[0];
    const stage = getStage(stageKey);
    if (!stage) return res.status(400).json({ error: 'Etapa inválida.' });

    const state = await storage.load(req.params.id);
    if (!state) return res.status(404).json({ error: 'Solicitud no encontrada.' });

    // Verifica que todas las secciones de la etapa estén completas.
    const missing = stage.sections.filter((s) => !state.manifest.completedSections.includes(s.key));
    if (missing.length) {
      return res.status(422).json({ error: 'Faltan secciones por completar.', missing: missing.map((s) => s.title) });
    }

    const result = await storage.completeStage({ id: req.params.id, stageKey });
    res.json({ ok: true, nextStage: result.nextStage, status: result.manifest.status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ ok: true, storage: backend.configured() }));

app.listen(PORT, () => console.log(`Servidor escuchando en el puerto ${PORT}`));
