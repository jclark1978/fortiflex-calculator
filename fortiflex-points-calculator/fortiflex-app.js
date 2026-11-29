/* FortiFlex Points Calculator app 1.1.0 */
/* ---------- Catalog helpers ---------- */
const FORM_FACTORS = [...new Set(FORTIFLEX_CATALOG.map(p => p.ff))];
const byFF = ff => FORTIFLEX_CATALOG.filter(p => p.ff === ff);
const byId = id => FORTIFLEX_CATALOG.find(p => p.id === Number(id));
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt = n => Number(n).toLocaleString('en-US');
const $ = id => document.getElementById(id);

// Category icons from the Fortinet Icon Library (icons.fortinet.com)
// Icons are embedded in icons-1.js to icons-3.js (FFCALC_ICONS) and shown as data URIs, so the page needs no style/icons files.
// A data URI per icon keeps each SVG's own CSS classes from clashing with the others.
const ICONS = window.FFCALC_ICONS || {};
const iconSrc = name => ICONS[name]
  ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ICONS[name])
  : `style/icons/${name}.svg`;
const FF_ICONS = {
  'Virtual Machines': iconSrc('Virtual'),
  'Hardware Appliances': iconSrc('Data-Center-Rack'),
  'Cloud Services': iconSrc('Cloud-Generic')
};
// Product icons from the same library, keyed by catalog product name
const PRODUCT_ICONS = {
  'FortiGate Virtual Machine - Service Bundle': 'FortiGate-VM',
  'FortiGate Virtual Machine - A La Carte Services': 'FortiGate-VM',
  'FortiManager Virtual Machine': 'FortiManager',
  'FortiWeb Virtual Machine - Service Bundle': 'FortiWeb',
  'FortiClient EMS On-Prem': 'FortiClient-EMS',
  'FortiAnalyzer Virtual Machine': 'FortiAnalyzer',
  'FortiPortal Virtual Machine': 'FortiPortal',
  'FortiADC Virtual Machine': 'FortiADC',
  'FortiSOAR Virtual Machine': 'FortiSOAR',
  'FortiMail Virtual Machine': 'FortiMail',
  'FortiNAC Virtual Machine': 'FortiNAC',
  'FortiGate Hardware': 'FortiGate',
  'FortiAP': 'FortiAP',
  'FortiSwitch': 'FortiSwitch',
  'FortiExtender': 'FortiExtender',
  'FortiSASE-OBS': 'FortiSASE',
  'FortiSASE': 'FortiSASE-Cloud',
  'FortiWeb Cloud - Private': 'FortiWeb-Cloud',
  'FortiClient EMS Cloud': 'FortiClient-Cloud',
  'FortiEDR MSSP': 'FortiEDR',
  'FortiNDR Cloud': 'FortiNDR-Cloud',
  'FortiRecon': 'FortiRecon',
  'FortiSIEM Cloud': 'FortiSIEM-Cloud',
  'FortiDeceptor Cloud': 'FortiDeceptor',
  'FortiAppSec': 'FortiAppSec',
  'FortiDLP': 'FortiDLP-Cloud',
  'FortiManager Cloud': 'FortiManager-Cloud',
  'SOCaaS': 'Fortinet-SOCaaS-Cloud'
};
// Falls back to the form-factor icon if a future catalog product has no mapping
const productIcon = (pt, cls) => {
  const src = PRODUCT_ICONS[pt.name] ? iconSrc(PRODUCT_ICONS[pt.name]) : FF_ICONS[pt.ff];
  return src ? `<img class="${cls}" src="${src}" alt="">` : '';
};

function defaultValues(pt) {
  const values = {};
  for (const p of pt.params) {
    if (p.type === 'NUMERIC') values[p.id] = p.min != null ? p.min : 1;  // start at the catalog minimum (0 = none of an add-on)
    else if (p.type === 'SINGLEVALUE') values[p.id] = p.values[0] ? p.values[0].v : '';
    else if (p.type === 'MULTIVALUE') values[p.id] = [];
    else if (p.type === 'READONLY') values[p.id] = '';
  }
  return values;
}
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- State ---------- */
let rows = [];                 // committed BOM lines: { ff, productTypeId, count, values }
let draft = blankDraft();      // the line being built / edited
let editingIndex = null;       // null = adding a new line
let productQuery = '';

function blankDraft(ff = FORM_FACTORS[0]) {
  return { ff, productTypeId: null, count: 1, values: {} };
}

/* ---------- Connector status (written by the skill into status.js at launch) ---------- */
const CONNECTOR_URL = 'https://fortiagent.fortinet.com/skills/fortijeff/fortiflex';
const STATUS = window.FFCALC_STATUS || null;
const connectorReady = !STATUS || STATUS.server === 'connected';  // not checked: let FortiAgent check at calculate time
function renderStatus() {
  const box = $('req'), act = $('req-action');
  const link = `<a href="${CONNECTOR_URL}" target="_blank" rel="noopener">${CONNECTOR_URL}</a>`;
  if (!STATUS) {
    act.textContent = '';
    $('req-checked').textContent = 'Status not checked in this view.';
    return;
  }
  const setRow = (dot, label, ok, text) => { $(dot).className = 'dot ' + (ok ? 'ok' : 'bad'); $(label).textContent = text; };
  setRow('dot-skill', 'st-skill', !!STATUS.skill, STATUS.skill ? 'Installed' : 'Not installed');
  const serverText = { connected: 'Connected', missing: 'Not installed', disabled: 'Turned off', 'connect-failed': 'Cannot connect' }[STATUS.server] || `Not connected (${STATUS.server})`;
  setRow('dot-server', 'st-server', STATUS.server === 'connected', serverText);
  box.classList.add(STATUS.server === 'connected' ? 'ok' : 'bad');
  let action = '';
  if (STATUS.server === 'connected') action = '';
  else if (STATUS.server === 'missing' && !STATUS.skill) action = `Install the FortiFlex Connector skill from ${link}, then run it once to install the FortiFlex MCP server. Click Recheck when done.`;
  else if (STATUS.server === 'missing') action = 'Run the FortiFlex Connector skill once. Its first run installs the FortiFlex MCP server. Click Recheck when done.';
  else if (STATUS.server === 'disabled') action = 'Turn on the FortiFlex MCP server in FortiAgent\'s MCP server settings, then click Recheck.';
  else action = 'The FortiFlex MCP server is installed but not connecting. Check its FortiFlex API credentials or run the FortiFlex Connector skill again, then click Recheck.';
  act.innerHTML = action;
  const t = new Date(STATUS.checked);
  $('req-checked').textContent = isNaN(t) ? '' : `Checked ${t.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
}
function setupRecheck() {
  const b = $('recheck-btn');
  if (!(window.fortiagent && window.fortiagent.canSendMessage)) return;
  window.fortiagent.canSendMessage().then(ok => { b.hidden = !ok; }).catch(() => {});
  b.addEventListener('click', () => {
    window.fortiagent.sendMessage('FortiFlex connector status check (FortiFlex Points Calculator skill): check the FortiFlex Connector skill and FortiFlex MCP server and update the calculator.')
      .then(() => toast('Asked FortiAgent to recheck. The banner updates when it finishes.'))
      .catch(() => toast('FortiAgent could not receive the request. Try again in a few seconds.'));
  });
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

/* ---------- Validation ---------- */
function numericError(p, v) {
  if (v === '' || v === null || v === undefined || Number.isNaN(v)) return 'Enter a value';
  if (p.min != null && v < p.min) return `Minimum is ${fmt(p.min)}`;
  if (p.max != null && v > p.max) return `Maximum is ${fmt(p.max)}`;
  if (p.step && p.step > 1 && (v - (p.min || 0)) % p.step !== 0) return `Use steps of ${fmt(p.step)}`;
  return '';
}
function draftErrors() {
  const pt = draft.productTypeId && byId(draft.productTypeId);
  if (!pt) return ['product'];
  return pt.params.filter(p => p.type === 'NUMERIC' && numericError(p, draft.values[p.id])).map(p => p.id);
}

/* ---------- Step 1: form factor ---------- */
function renderFF() {
  $('ff-tabs').innerHTML = FORM_FACTORS.map(ff => `
    <button type="button" class="ff-tab" data-ff="${esc(ff)}" aria-pressed="${ff === draft.ff}">
      ${FF_ICONS[ff] ? `<img class="ff-icon" src="${FF_ICONS[ff]}" alt="">` : ''}
      <div><strong>${esc(ff)}</strong><span>${byFF(ff).length} products</span></div>
    </button>`).join('');
}
$('ff-tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-ff]'); if (!b || b.dataset.ff === draft.ff) return;
  draft = { ...blankDraft(b.dataset.ff), count: draft.count };
  productQuery = '';
  renderBuilder();
});

/* ---------- Step 2: product ---------- */
function renderProduct() {
  const pt = draft.productTypeId && byId(draft.productTypeId);
  const step = $('step-pt');
  step.classList.toggle('done', !!pt);
  if (pt) {
    $('pt-sub').textContent = '';
    $('pt-body').innerHTML = `
      <div class="chosen">
        ${productIcon(pt, 'pt-icon')}
        <div class="grow"><strong>${esc(pt.name)}</strong><span>${esc(pt.ff)}</span></div>
        <button class="btn btn-ghost btn-sm" type="button" id="change-pt">Change product</button>
      </div>`;
    return;
  }
  const list = byFF(draft.ff);
  $('pt-sub').textContent = `${list.length} available`;
  $('pt-body').innerHTML = `
    <input class="search" type="search" id="pt-search" placeholder="Search ${esc(draft.ff.toLowerCase())}…" value="${esc(productQuery)}" aria-label="Search products">
    <div class="product-grid" id="pt-grid"></div>`;
  renderProductGrid();
}
function renderProductGrid() {
  const q = productQuery.trim().toLowerCase();
  const list = byFF(draft.ff).filter(p => !q || p.name.toLowerCase().includes(q));
  const editable = p => p.params.filter(x => x.type !== 'READONLY').length;
  $('pt-grid').innerHTML = list.length
    ? list.map(p => `<button type="button" class="product" data-pt="${p.id}">
        ${productIcon(p, 'pt-icon')}
        <div><strong>${esc(p.name)}</strong><span>${editable(p)} setting${editable(p) === 1 ? '' : 's'}</span></div></button>`).join('')
    : `<div class="no-match">No products match “${esc(productQuery)}”.</div>`;
}
$('pt-body').addEventListener('input', e => {
  if (e.target.id !== 'pt-search') return;
  productQuery = e.target.value;
  renderProductGrid();
});
$('pt-body').addEventListener('click', e => {
  if (e.target.id === 'change-pt') {
    draft.productTypeId = null; draft.values = {};
    renderBuilder();
    $('pt-search')?.focus();
    return;
  }
  const b = e.target.closest('[data-pt]'); if (!b) return;
  draft.productTypeId = Number(b.dataset.pt);
  draft.values = defaultValues(byId(draft.productTypeId));
  renderBuilder();
});

/* ---------- Step 3: configuration ---------- */
function fieldHtml(p, value) {
  const fid = 'f' + p.id;
  if (p.type === 'NUMERIC') {
    const range = p.min != null && p.max != null ? `${fmt(p.min)} to ${fmt(p.max)}` : p.min != null ? `min ${fmt(p.min)}` : '';
    const stepTxt = p.step && p.step > 1 ? ` · steps of ${fmt(p.step)}` : '';
    return `<div class="field" data-pid="${p.id}">
      <div class="field-head"><label for="${fid}">${esc(p.name)}</label><span class="meta">${range}${stepTxt}</span></div>
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="Decrease ${esc(p.name)}">−</button>
        <input id="${fid}" type="number" inputmode="numeric" value="${esc(value)}"
          ${p.min != null ? `min="${p.min}"` : ''} ${p.max != null ? `max="${p.max}"` : ''} ${p.step != null ? `step="${p.step}"` : ''}>
        <button type="button" data-step="1" aria-label="Increase ${esc(p.name)}">+</button>
      </div>
      <div class="field-err"></div>
    </div>`;
  }
  if (p.type === 'SINGLEVALUE') {
    const n = p.values.length;
    if (n > 12) {
      const cur = p.values.find(v => v.v === value);
      return `<div class="field" data-pid="${p.id}">
        <div class="field-head"><label for="${fid}">${esc(p.name)}</label><span class="meta">${n} options · type to search</span></div>
        <div class="combo">
          <input id="${fid}" class="input combo-input" type="text" autocomplete="off" role="combobox"
            aria-expanded="false" aria-controls="${fid}-list" value="${esc(cur ? cur.d : '')}" placeholder="Search…">
          <ul class="combo-list" id="${fid}-list" role="listbox" hidden></ul>
        </div>
      </div>`;
    }
    if (n > 6) {
      return `<div class="field" data-pid="${p.id}">
        <div class="field-head"><label for="${fid}">${esc(p.name)}</label></div>
        <select id="${fid}" class="select">${p.values.map(v => `<option value="${esc(v.v)}"${v.v === value ? ' selected' : ''}>${esc(v.d)}</option>`).join('')}</select>
      </div>`;
    }
    return `<div class="field wide" data-pid="${p.id}" role="radiogroup" aria-labelledby="${fid}-l">
      <div class="field-head"><span class="label" id="${fid}-l">${esc(p.name)}</span></div>
      <div class="options">${p.values.map(v => `
        <label class="opt"><input type="radio" name="${fid}" value="${esc(v.v)}"${v.v === value ? ' checked' : ''}>${esc(v.d)}</label>`).join('')}
      </div>
    </div>`;
  }
  if (p.type === 'MULTIVALUE') {
    const sel = Array.isArray(value) ? value : [];
    const bulk = p.values.length > 3
      ? `<button type="button" data-bulk="all">Select all</button><button type="button" data-bulk="none">Clear</button>` : '';
    return `<div class="field wide" data-pid="${p.id}" role="group" aria-labelledby="${fid}-l">
      <div class="field-head"><span class="label" id="${fid}-l">${esc(p.name)}</span>
        <span class="links"><span class="meta" data-selcount>${multiMeta(sel.length)}</span>${bulk}</span></div>
      <div class="options">${p.values.map(v => `
        <label class="opt"><input type="checkbox" value="${esc(v.v)}"${sel.includes(v.v) ? ' checked' : ''}>${esc(v.d)}</label>`).join('')}
      </div>
    </div>`;
  }
  return '';
}
const multiMeta = n => n ? `${n} selected` : 'Optional';

function renderConfig() {
  const pt = draft.productTypeId && byId(draft.productTypeId);
  const step = $('step-cfg');
  step.classList.toggle('locked', !pt);
  if (!pt) {
    $('cfg-sub').textContent = '';
    $('cfg-body').innerHTML = `<div class="placeholder">Choose a product above to see its configuration options.</div>`;
    return;
  }
  const editable = pt.params.filter(p => p.type !== 'READONLY');
  const auto = pt.params.filter(p => p.type === 'READONLY');
  // Compact fields first (numbers, dropdowns), then full-width option groups.
  const isWide = p => p.type === 'MULTIVALUE' || (p.type === 'SINGLEVALUE' && p.values.length <= 6);
  const ordered = [...editable.filter(p => !isWide(p)), ...editable.filter(isWide)];
  $('cfg-sub').textContent = editable.length ? `${editable.length} setting${editable.length === 1 ? '' : 's'}` : '';
  $('cfg-body').innerHTML =
    (editable.length
      ? `<div class="cfg-grid">${ordered.map(p => fieldHtml(p, draft.values[p.id])).join('')}</div>`
      : `<div class="placeholder">This product has no settings to choose. Just set the quantity.</div>`) +
    (auto.length ? `<div class="auto-note">Set automatically by FortiFlex: ${auto.map(p => esc(p.name)).join(', ')}.</div>` : '');
  pt.params.filter(p => p.type === 'NUMERIC').forEach(validateField);
}

function paramOf(el) {
  const f = el.closest('[data-pid]'); if (!f) return null;
  return byId(draft.productTypeId).params.find(p => String(p.id) === f.dataset.pid);
}
function validateField(p) {
  const f = document.querySelector(`#cfg-body [data-pid="${p.id}"]`); if (!f) return;
  const err = numericError(p, draft.values[p.id]);
  f.classList.toggle('invalid', !!err);
  f.querySelector('.field-err').textContent = err;
}

const cfg = $('cfg-body');
cfg.addEventListener('input', e => {
  const p = paramOf(e.target); if (!p) return;
  if (p.type === 'NUMERIC') {
    draft.values[p.id] = e.target.value === '' ? '' : Number(e.target.value);
    validateField(p); updateCommit();
  } else if (e.target.classList.contains('combo-input')) {
    openCombo(e.target, e.target.value);
  }
});
cfg.addEventListener('change', e => {
  const p = paramOf(e.target); if (!p) return;
  if (p.type === 'MULTIVALUE') {
    const f = e.target.closest('[data-pid]');
    draft.values[p.id] = [...f.querySelectorAll('input:checked')].map(x => x.value);
    f.querySelector('[data-selcount]').textContent = multiMeta(draft.values[p.id].length);
  } else if (p.type === 'SINGLEVALUE' && !e.target.classList.contains('combo-input')) {
    draft.values[p.id] = e.target.value;
  }
});
cfg.addEventListener('click', e => {
  const stepBtn = e.target.closest('[data-step]');
  if (stepBtn) {
    const p = paramOf(stepBtn);
    const inc = (p.step || 1) * Number(stepBtn.dataset.step);
    let v = (Number(draft.values[p.id]) || 0) + inc;
    if (p.min != null) v = Math.max(p.min, v);
    if (p.max != null) v = Math.min(p.max, v);
    draft.values[p.id] = v;
    stepBtn.parentElement.querySelector('input').value = v;
    validateField(p); updateCommit();
    return;
  }
  const bulk = e.target.closest('[data-bulk]');
  if (bulk) {
    const f = bulk.closest('[data-pid]');
    f.querySelectorAll('input[type=checkbox]').forEach(x => { x.checked = bulk.dataset.bulk === 'all'; });
    f.querySelector('input[type=checkbox]').dispatchEvent(new Event('change', { bubbles: true }));
  }
});

/* Searchable combobox for long lists (device models, throughput tiers) */
let comboActive = -1;
function openCombo(input, query) {
  const p = paramOf(input);
  const list = input.parentElement.querySelector('.combo-list');
  const q = (query || '').trim().toLowerCase();
  const matches = p.values.filter(v => !q || v.d.toLowerCase().includes(q) || v.v.toLowerCase().includes(q));
  comboActive = matches.length ? 0 : -1;
  list.innerHTML = matches.length
    ? matches.map((v, i) => `<li role="option" data-v="${esc(v.v)}" aria-selected="${v.v === draft.values[p.id]}" class="${i === 0 ? 'active' : ''}">${esc(v.d)}</li>`).join('')
    : `<li class="none">No matches</li>`;
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}
function closeCombo(input) {
  const p = paramOf(input); if (!p) return;
  const list = input.parentElement.querySelector('.combo-list');
  list.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  const cur = p.values.find(v => v.v === draft.values[p.id]);
  input.value = cur ? cur.d : '';
}
function pickCombo(input, v) {
  const p = paramOf(input);
  draft.values[p.id] = v;
  closeCombo(input);
}
cfg.addEventListener('focusin', e => {
  if (e.target.classList.contains('combo-input')) { e.target.select(); openCombo(e.target, ''); }
});
cfg.addEventListener('focusout', e => {
  if (e.target.classList.contains('combo-input')) closeCombo(e.target);
});
cfg.addEventListener('mousedown', e => {
  const li = e.target.closest('.combo-list li[data-v]'); if (!li) return;
  e.preventDefault();
  const input = li.closest('.combo').querySelector('.combo-input');
  pickCombo(input, li.dataset.v);
  input.blur();
});
cfg.addEventListener('keydown', e => {
  const input = e.target; if (!input.classList.contains('combo-input')) return;
  const items = [...input.parentElement.querySelectorAll('.combo-list li[data-v]')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (input.parentElement.querySelector('.combo-list').hidden) openCombo(input, '');
    if (!items.length) return;
    comboActive = (comboActive + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((li, i) => li.classList.toggle('active', i === comboActive));
    items[comboActive].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (items[comboActive]) { pickCombo(input, items[comboActive].dataset.v); input.blur(); }
  } else if (e.key === 'Escape') {
    closeCombo(input); input.blur();
  }
});

/* ---------- Quantity + commit ---------- */
const qtyInput = $('qty-input');
qtyInput.addEventListener('input', () => { draft.count = Math.max(1, parseInt(qtyInput.value, 10) || 1); });
qtyInput.addEventListener('change', () => { qtyInput.value = draft.count; });
document.querySelector('.builder-foot').addEventListener('click', e => {
  const b = e.target.closest('[data-qty]'); if (!b) return;
  draft.count = Math.max(1, (draft.count || 1) + Number(b.dataset.qty));
  qtyInput.value = draft.count;
});

function updateCommit() {
  const errs = draftErrors();
  const btn = $('commit-btn');
  btn.disabled = errs.length > 0;
  btn.title = errs.includes('product') ? 'Choose a product first' : errs.length ? 'Fix the highlighted settings first' : '';
}

$('commit-btn').addEventListener('click', () => {
  if (draftErrors().length) return;
  const line = clone({ ff: draft.ff, productTypeId: draft.productTypeId, count: draft.count, values: draft.values });
  if (editingIndex !== null) {
    rows[editingIndex] = line;
    toast(`Line ${editingIndex + 1} updated.`);
    editingIndex = null;
    draft = blankDraft(line.ff);
  } else {
    rows.push(line);
    toast(`Added ${byId(line.productTypeId).name} × ${line.count}.`);
    draft = blankDraft(line.ff);
  }
  productQuery = '';
  renderAll();
});
$('cancel-btn').addEventListener('click', () => {
  editingIndex = null;
  draft = blankDraft(draft.ff);
  renderAll();
});

function renderBuilder() {
  const editing = editingIndex !== null;
  $('builder-title').textContent = editing ? `Edit line ${editingIndex + 1}` : 'Add a line';
  $('builder-sub').textContent = editing
    ? 'Change anything below, then save. Switching the form factor or product resets its settings.'
    : 'Pick a form factor and product, set the configuration, then add it to the BOM.';
  $('mode-pill').hidden = !editing;
  $('mode-pill').textContent = `Editing line ${(editingIndex ?? 0) + 1}`;
  $('cancel-btn').hidden = !editing;
  $('commit-btn').textContent = editing ? 'Save changes' : 'Add to BOM';
  qtyInput.value = draft.count;
  renderFF();
  renderProduct();
  renderConfig();
  updateCommit();
}

/* ---------- BOM sidebar ---------- */
function displayValue(p, v) {
  if (p.type === 'MULTIVALUE') {
    const arr = Array.isArray(v) ? v : [];
    return arr.length ? arr.map(x => (p.values.find(o => o.v === x) || { d: x }).d).join(', ') : '';
  }
  if (p.type === 'SINGLEVALUE') return (p.values.find(o => o.v === v) || { d: v }).d;
  return fmt(v);
}
function renderBom() {
  const list = $('bom-list');
  if (!rows.length) {
    list.innerHTML = `<li class="bom-empty"><strong>No lines yet</strong>Build a line on the left and click Add to BOM.</li>`;
  } else {
    list.innerHTML = rows.map((r, i) => {
      const pt = byId(r.productTypeId);
      const cfgRows = pt.params
        .filter(p => p.type !== 'READONLY')
        .map(p => [p.name, displayValue(p, r.values[p.id])])
        .filter(([, d]) => d !== '' && d != null)
        .map(([n, d]) => `<dt>${esc(n)}</dt><dd>${esc(d)}</dd>`).join('');
      return `<li class="line${i === editingIndex ? ' editing' : ''}" data-i="${i}">
        <div class="line-top">
          <span class="line-num">${i + 1}</span>
          ${productIcon(pt, 'line-icon')}
          <div class="grow"><div class="line-name">${esc(pt.name)}</div><div class="line-ff">${esc(pt.ff)}</div></div>
          <span class="line-qty">× ${fmt(r.count)}</span>
        </div>
        ${cfgRows ? `<dl class="line-cfg">${cfgRows}</dl>` : ''}
        <div class="line-actions">
          <button type="button" data-act="edit">Edit</button>
          <button type="button" data-act="dup">Duplicate</button>
          <button type="button" data-act="remove" class="danger">Remove</button>
        </div>
      </li>`;
    }).join('');
  }
  const devices = rows.reduce((s, r) => s + (Number(r.count) || 0), 0);
  $('line-badge').textContent = rows.length;
  $('tot-lines').textContent = rows.length;
  $('tot-devices').textContent = fmt(devices);
  $('clear-btn').hidden = !rows.length;
  ['ask-calc-btn', 'preview-btn', 'copy-btn'].forEach(id => { $(id).disabled = !rows.length; });
  if (!connectorReady) {
    $('ask-calc-btn').disabled = true;
    $('ask-calc-btn').textContent = 'Set up the FortiFlex connector first';
  }
}
$('bom-list').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const i = Number(b.closest('[data-i]').dataset.i);
  if (b.dataset.act === 'edit') {
    editingIndex = i;
    draft = clone(rows[i]);
    renderAll();
    document.querySelector('.builder').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (b.dataset.act === 'dup') {
    rows.splice(i + 1, 0, clone(rows[i]));
    if (editingIndex !== null && editingIndex > i) editingIndex++;
    renderAll();
    toast(`Line ${i + 1} duplicated.`);
  } else if (b.dataset.act === 'remove') {
    rows.splice(i, 1);
    if (editingIndex === i) { editingIndex = null; draft = blankDraft(draft.ff); }
    else if (editingIndex !== null && editingIndex > i) editingIndex--;
    renderAll();
  }
});
$('clear-btn').addEventListener('click', () => {
  if (!confirm(`Remove all ${rows.length} lines from the BOM?`)) return;
  rows = []; editingIndex = null; draft = blankDraft(draft.ff);
  renderAll();
});

function renderAll() { renderBuilder(); renderBom(); }

/* ---------- Request (unchanged format) ---------- */
function collectLines() {
  return rows.map((row, i) => {
    const pt = byId(row.productTypeId);
    const params = pt.params
      .filter(p => p.type !== 'READONLY')
      .map(p => ({ id: p.id, name: p.name, value: row.values[p.id],
        // An optional add-on count left at 0 (catalog minimum 0) is left out of the payload:
        // FortiFlex /tools/calc rejects it as 0 (seen for FortiGate Hardware FPC modules, parameter 89).
        noneAddon: p.type === 'NUMERIC' && p.min === 0 && Number(row.values[p.id]) === 0 }));
    return { line: i + 1, formFactor: row.ff, productType: pt.name, productTypeId: pt.id, count: Number(row.count) || 1, parameters: params };
  });
}
const SEND_LIMIT = 4000;  // window.fortiagent.sendMessage accepts up to 4,000 characters
function payloadLines(lines) {
  return lines.map(l => JSON.stringify({
    productTypeId: l.productTypeId,
    count: l.count,
    parameters: l.parameters.filter(p => !p.noneAddon).flatMap(p => Array.isArray(p.value)
      ? p.value.map(v => ({ id: p.id, value: String(v) }))
      : (p.value === '' || p.value === null || p.value === undefined ? [] : [{ id: p.id, value: String(p.value) }]))
  }));
}
// compact = true leaves out the readable settings so larger BOMs still fit one message
function buildRequest(compact = false) {
  const lines = collectLines();
  const payload = payloadLines(lines).map((j, i) => `${i + 1}. ${j}`).join('\n');
  const readable = lines.map(l => {
    if (compact) return `${l.line}. ${l.productType}, count ${l.count}`;
    const pt = byId(l.productTypeId);
    const cfg = l.parameters
      .filter(p => !p.noneAddon && !(Array.isArray(p.value) && p.value.length === 0))
      .map(p => `${p.name}=${displayValue(pt.params.find(x => x.id === p.id), p.value)}`).join('; ');
    return `${l.line}. [${l.formFactor}] ${l.productType} (productTypeId ${l.productTypeId}), count ${l.count}\n   ${cfg}`;
  }).join('\n');
  return `FortiFlex points request (FortiFlex Points Calculator skill, calculator v1.1.0): calculate the daily FortiFlex points for each line below with the FortiFlex connector (fortiflex_tools_calc), then reply with a table of points per line, the daily total, and the 365-day total.\n\nLines:\n${readable}\n\nConnector payload, one JSON object per line:\n${payload}`;
}
function requestForSend() {
  const full = buildRequest();
  if (full.length <= SEND_LIMIT) return full;
  const compact = buildRequest(true);
  return compact.length <= SEND_LIMIT ? compact : null;
}

async function copyRequest() {
  try { await navigator.clipboard.writeText(buildRequest()); toast('Request copied. Paste it into the FortiAgent chat.'); }
  catch { openPreview(); toast('Copy is blocked here. Select the text in the preview and copy it.'); }
}
function openPreview() {
  $('request-preview').textContent = buildRequest();
  const d = $('preview-dlg');
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
$('preview-btn').addEventListener('click', openPreview);
$('copy-btn').addEventListener('click', copyRequest);
$('dlg-copy').addEventListener('click', copyRequest);
$('dlg-close').addEventListener('click', () => $('preview-dlg').close());

$('ask-calc-btn').addEventListener('click', () => {
  if (!rows.length) return;
  const note = editingIndex !== null ? ` Unsaved edits to line ${editingIndex + 1} were not included.` : '';
  const msg = requestForSend();
  if (!msg) { toast('This BOM is too large for one message. Use Copy request and paste it into the chat.'); return; }
  if (window.fortiagent && window.fortiagent.sendMessage) {
    window.fortiagent.sendMessage(msg).catch(() => toast('FortiAgent could not receive the request. Check the chat and try again.'));
    toast('Sent to FortiAgent. Watch the chat for the calculation and BOM report.' + note);
  } else {
    toast('This view cannot send to the chat. Use Copy request instead.');
  }
});

renderStatus();
setupRecheck();
renderAll();
