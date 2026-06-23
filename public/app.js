// Wizard de alta de cliente. Renderiza el formulario desde el esquema del
// servidor, valida cada sección, la guarda por separado y permite reanudar.

const state = {
  stage: null,
  id: null,
  answers: {},          // valores en vivo
  existingFiles: {},     // { campo: [{name}] } ya cargados en el servidor
  pending: {},           // { campo: [File, ...] } seleccionados, aún no enviados
  completed: new Set(),  // secciones completadas
  index: 0,              // sección actual
};

const $ = (sel) => document.querySelector(sel);

init();

async function init() {
  const params = new URLSearchParams(location.search);
  state.id = params.get('id');

  try {
    const stage = await fetch('/api/schema').then((r) => r.json());
    state.stage = stage;

    if (state.id) {
      const res = await fetch(`/api/submissions/${state.id}`);
      if (res.ok) {
        const m = await res.json();
        state.answers = m.answers || {};
        state.existingFiles = m.files || {};
        (m.completedSections || []).forEach((s) => state.completed.add(s));
        const firstIncomplete = stage.sections.findIndex((s) => !state.completed.has(s.key));
        state.index = firstIncomplete === -1 ? 0 : firstIncomplete;
        showFolio(state.id);
      } else {
        state.id = null; // id inválido: empezar de cero
      }
    }
  } catch (err) {
    $('#loading').textContent = 'No se pudo cargar el formulario. Recarga la página.';
    return;
  }

  $('#loading').hidden = true;
  $('#stepper').hidden = false;
  $('#panel').hidden = false;
  render();
}

function showFolio(id) {
  $('#folio').hidden = false;
  $('#folioId').textContent = id.slice(0, 8).toUpperCase();
}

function render() {
  renderStepper();
  renderPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderStepper() {
  const el = $('#stepper');
  el.innerHTML = '';
  state.stage.sections.forEach((s, i) => {
    const done = state.completed.has(s.key);
    const active = i === state.index;
    const canClick = done || i <= maxReachable();
    const div = document.createElement('div');
    div.className = `step${active ? ' active' : ''}${done ? ' complete' : ''}${canClick ? ' clickable' : ''}`;
    div.innerHTML = `
      <span class="step-code">E${state.stage.stageNumber}·${String(i + 1).padStart(2, '0')}</span>
      <span class="step-dot">${done ? '✓' : i + 1}</span>
      <span>
        <span class="step-title">${s.title}</span>
        ${done ? '<span class="step-state">Completada</span>' : ''}
      </span>`;
    if (canClick) div.onclick = () => { saveLive(); state.index = i; render(); };
    el.appendChild(div);
  });
}

// Hasta dónde puede navegar el usuario (primera sección no completada).
function maxReachable() {
  const idx = state.stage.sections.findIndex((s) => !state.completed.has(s.key));
  return idx === -1 ? state.stage.sections.length - 1 : idx;
}

function renderPanel() {
  const section = state.stage.sections[state.index];
  const isLast = state.index === state.stage.sections.length - 1;
  const panel = $('#panel');
  panel.innerHTML = `
    <div class="panel-head">
      <span class="eyebrow">${state.stage.title} · Sección ${state.index + 1} de ${state.stage.sections.length}</span>
      <h2>${section.title}</h2>
      ${section.note ? `<p class="panel-note">${section.note}</p>` : ''}
    </div>
    <div class="banner error" id="banner"></div>
    <div class="panel-body" id="fields"></div>
    <div class="panel-foot">
      <button class="btn-ghost" id="backBtn" ${state.index === 0 ? 'style="visibility:hidden"' : ''}>← Anterior</button>
      <button class="btn-primary" id="nextBtn">
        <span>${isLast ? 'Finalizar etapa' : 'Guardar y continuar'}</span>
        <span class="spin"></span>
      </button>
    </div>`;

  const fields = $('#fields');
  section.fields.forEach((f) => fields.appendChild(renderField(f)));

  $('#backBtn').onclick = () => { saveLive(); state.index--; render(); };
  $('#nextBtn').onclick = () => submitSection(section, isLast);
}

function renderField(f) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  wrap.dataset.key = f.key;

  const label = document.createElement('label');
  label.className = 'q';
  label.innerHTML = `${f.label}${f.required ? '<span class="req">*</span>' : ''}`;
  wrap.appendChild(label);
  if (f.help) {
    const h = document.createElement('span');
    h.className = 'help';
    h.textContent = f.help;
    wrap.appendChild(h);
  }

  if (f.type === 'text' || f.type === 'email') {
    const input = document.createElement('input');
    input.type = f.type === 'email' ? 'email' : 'text';
    input.value = state.answers[f.key] || '';
    input.oninput = () => { state.answers[f.key] = input.value; clearError(wrap); };
    wrap.appendChild(input);

  } else if (f.type === 'textarea') {
    const ta = document.createElement('textarea');
    ta.value = state.answers[f.key] || '';
    ta.oninput = () => { state.answers[f.key] = ta.value; clearError(wrap); };
    wrap.appendChild(ta);

  } else if (f.type === 'radio' || f.type === 'checkbox') {
    const box = document.createElement('div');
    box.className = 'choices';
    const current = state.answers[f.key];
    f.options.forEach((opt) => {
      const isSel = f.type === 'checkbox'
        ? Array.isArray(current) && current.includes(opt)
        : current === opt;
      const lab = document.createElement('label');
      lab.className = `choice${isSel ? ' sel' : ''}`;
      const input = document.createElement('input');
      input.type = f.type === 'checkbox' ? 'checkbox' : 'radio';
      input.name = f.key;
      input.value = opt;
      input.checked = isSel;
      input.onchange = () => {
        if (f.type === 'checkbox') {
          const arr = Array.isArray(state.answers[f.key]) ? state.answers[f.key].slice() : [];
          if (input.checked) arr.push(opt); else arr.splice(arr.indexOf(opt), 1);
          state.answers[f.key] = arr;
        } else {
          state.answers[f.key] = opt;
        }
        box.querySelectorAll('.choice').forEach((c, i) => {
          c.classList.toggle('sel', box.querySelectorAll('input')[i].checked);
        });
        clearError(wrap);
      };
      lab.appendChild(input);
      lab.appendChild(document.createTextNode(opt));
      box.appendChild(lab);
    });
    wrap.appendChild(box);

  } else if (f.type === 'file') {
    wrap.appendChild(renderFileField(f));
  }

  const err = document.createElement('div');
  err.className = 'field-err';
  err.textContent = f.type === 'file'
    ? 'Adjunta el archivo requerido.'
    : (f.type === 'checkbox' ? 'Selecciona al menos una opción.' : 'Este campo es obligatorio.');
  wrap.appendChild(err);
  return wrap;
}

function renderFileField(f) {
  const box = document.createElement('div');
  const pending = state.pending[f.key] || [];
  const existing = state.existingFiles[f.key] || [];
  box.className = `filebox${pending.length || existing.length ? ' has' : ''}`;

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = f.accept || '';
  input.multiple = f.maxFiles > 1;
  input.style.display = 'none';

  const row = document.createElement('div');
  row.className = 'file-row';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'file-btn';
  btn.textContent = f.maxFiles > 1 ? 'Seleccionar archivos' : 'Seleccionar archivo';
  btn.onclick = () => input.click();
  const meta = document.createElement('span');
  meta.className = 'file-meta';
  meta.textContent = `Hasta ${f.maxFiles} archivo(s) · máx ${f.maxSizeMB} MB c/u`;
  row.appendChild(btn);
  row.appendChild(meta);
  box.appendChild(row);
  box.appendChild(input);

  const list = document.createElement('ul');
  list.className = 'file-list';
  box.appendChild(list);

  const prev = document.createElement('div');
  prev.className = 'file-prev';
  box.appendChild(prev);

  const refresh = () => {
    list.innerHTML = '';
    (state.pending[f.key] || []).forEach((file, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB</span>`;
      const rm = document.createElement('button');
      rm.className = 'rm'; rm.type = 'button'; rm.textContent = 'Quitar';
      rm.onclick = () => { state.pending[f.key].splice(i, 1); refresh(); };
      li.appendChild(rm);
      list.appendChild(li);
    });
    const ex = state.existingFiles[f.key] || [];
    prev.textContent = ex.length ? `Ya cargado: ${ex.map((x) => x.name.replace(f.key + '__', '')).join(', ')}. Subir otro lo reemplaza.` : '';
    box.classList.toggle('has', (state.pending[f.key] || []).length > 0 || ex.length > 0);
  };

  input.onchange = () => {
    const chosen = Array.from(input.files);
    const arr = state.pending[f.key] || [];
    for (const file of chosen) {
      if (arr.length >= f.maxFiles) { alert(`Máximo ${f.maxFiles} archivo(s) para este campo.`); break; }
      if (file.size > f.maxSizeMB * 1024 * 1024) { alert(`"${file.name}" supera ${f.maxSizeMB} MB.`); continue; }
      arr.push(file);
    }
    state.pending[f.key] = arr;
    input.value = '';
    clearError(box.closest('.field'));
    refresh();
  };

  refresh();
  return box;
}

// Guarda en memoria lo escrito al cambiar de sección (no envía al servidor).
function saveLive() { /* state.answers ya se actualiza en cada input */ }

function clearError(fieldEl) { if (fieldEl) fieldEl.classList.remove('invalid'); }

function validateSection(section) {
  const problems = [];
  section.fields.forEach((f) => {
    if (!f.required) return;
    const fieldEl = document.querySelector(`.field[data-key="${f.key}"]`);
    let ok = true;
    if (f.type === 'file') {
      ok = (state.pending[f.key] || []).length > 0 || (state.existingFiles[f.key] || []).length > 0;
    } else if (f.type === 'checkbox') {
      ok = Array.isArray(state.answers[f.key]) && state.answers[f.key].length > 0;
    } else {
      ok = state.answers[f.key] !== undefined && String(state.answers[f.key]).trim() !== '';
    }
    if (!ok) { problems.push(f.label); if (fieldEl) fieldEl.classList.add('invalid'); }
  });
  return problems;
}

async function submitSection(section, isLast) {
  const banner = $('#banner');
  banner.className = 'banner error';
  const problems = validateSection(section);
  if (problems.length) {
    banner.textContent = `Faltan campos obligatorios (${problems.length}). Revisa los marcados en rojo.`;
    banner.classList.add('show');
    const firstInvalid = document.querySelector('.field.invalid');
    if (firstInvalid) firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  banner.classList.remove('show');

  const btn = $('#nextBtn');
  btn.disabled = true; btn.classList.add('busy');

  try {
    const fd = new FormData();
    fd.append('stage', state.stage.key);
    fd.append('section', section.key);
    if (state.id) fd.append('id', state.id);

    section.fields.forEach((f) => {
      if (f.type === 'file') {
        (state.pending[f.key] || []).forEach((file) => fd.append(f.key, file, file.name));
      } else if (f.type === 'checkbox') {
        (state.answers[f.key] || []).forEach((v) => fd.append(f.key, v));
      } else if (state.answers[f.key] !== undefined) {
        fd.append(f.key, state.answers[f.key]);
      }
    });

    const res = await fetch('/api/submissions/sections', { method: 'POST', body: fd });
    const data = await res.json();

    if (!res.ok) {
      const msg = data.errors ? data.errors.join(' · ') : (data.error || 'Ocurrió un error al guardar.');
      banner.textContent = msg;
      banner.classList.add('show');
      return;
    }

    // Éxito: fija el folio y registra archivos como ya cargados.
    if (!state.id) {
      state.id = data.id;
      const url = new URL(location.href);
      url.searchParams.set('id', state.id);
      history.replaceState(null, '', url);
      showFolio(state.id);
    }
    section.fields.forEach((f) => {
      if (f.type === 'file' && (state.pending[f.key] || []).length) {
        const ex = state.existingFiles[f.key] || [];
        state.pending[f.key].forEach((file) => ex.push({ name: `${f.key}__${file.name}` }));
        state.existingFiles[f.key] = ex;
        state.pending[f.key] = [];
      }
    });
    state.completed.add(section.key);

    if (isLast) {
      await finishStage();
    } else {
      state.index++;
      render();
    }
  } catch (err) {
    banner.textContent = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    banner.classList.add('show');
  } finally {
    btn.disabled = false; btn.classList.remove('busy');
  }
}

async function finishStage() {
  const res = await fetch(`/api/submissions/${state.id}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage: state.stage.key }),
  });
  const data = await res.json();
  if (!res.ok) {
    const banner = $('#banner');
    banner.textContent = data.error || 'No se pudo finalizar la etapa.';
    banner.className = 'banner error show';
    return;
  }
  $('#panel').hidden = true;
  $('#stepper').hidden = true;
  const done = $('#done');
  done.hidden = false;
  $('#doneMsg').textContent = data.nextStage
    ? 'Recibimos esta etapa. Cuando esté lista la siguiente, podrás continuar desde el mismo enlace sin volver a capturar lo anterior.'
    : 'Recibimos toda tu información. El área de altas la revisará y se pondrá en contacto contigo.';
  const link = location.href;
  $('#resumeLink').textContent = link;
  $('#copyResume').onclick = async () => {
    try { await navigator.clipboard.writeText(link); $('#copyResume').textContent = 'Copiado ✓'; }
    catch (_) { /* sin portapapeles */ }
  };
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
