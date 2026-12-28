// Experimental six-region helper for imported H717 packages.  The program
// itself contains no ROM, save or device key.  The control only appears when
// the imported image carries the six-region helper page (magic at 0x10F000).
const SIX_FIELDS = [
  { id: 'tropical', name: 'Tropical', slot: 0, set: 0 },
  { id: 'glacier', name: 'Glacier', slot: 1, set: 0 },
  { id: 'forest', name: 'Forest', slot: 2, set: 0 },
  { id: 'land', name: 'Land', slot: 0, set: 1 },
  { id: 'water', name: 'Water', slot: 1, set: 1 },
  { id: 'sky', name: 'Sky', slot: 2, set: 1 },
];
let applyPendingId = 0;
let probeId = 0;
let probePending = false;
let lastRomKey = '';
const applyPending = new Map();

function worker() {
  return globalThis.__paradise?.state?.worker || null;
}

function install() {
  if (document.getElementById('sixFieldSection')) return true;
  const body = document.querySelector('#settingsDialog .settings-body');
  if (!body) return false;
  const section = document.createElement('section');
  section.className = 'settings-section';
  section.id = 'sixFieldSection';
  section.hidden = true;
  section.innerHTML = `
    <h3>六区域临时切换 <small>（实验性）</small></h3>
    <label class="six-field-row" for="sixFieldSelect">下一次孵化/进化使用
      <select id="sixFieldSelect">${SIX_FIELDS.map((f) => `<option value="${f.id}">${f.name}</option>`).join('')}</select>
    </label>
    <div class="inline-actions">
      <button id="btnSixFieldApply" class="secondary small" type="button">只切换当前区域（不改 Tama 角色）</button>
    </div>
    <p class="setting-help">检测到六区域 H717。它只切换游戏当前区域字段，不修改当前 Tama 角色或 Tama File；下一次孵化/进化会按所选区域选择角色表，之后可再切回。此功能为实验性，孵化/进化尚未完成全流程验证。</p>
    <p class="setting-help" id="sixFieldStatus"></p>`;
  body.insertBefore(section, body.firstChild);
  const select = section.querySelector('#sixFieldSelect');
  const button = section.querySelector('#btnSixFieldApply');
  const status = section.querySelector('#sixFieldStatus');
  button.addEventListener('click', () => apply(select.value, status, button));
  return true;
}

function probeSix() {
  const w = worker();
  const state = globalThis.__paradise?.state;
  if (!w || !state?.ready) return;
  const rom = state.romMeta || {};
  const key = `${rom.id || ''}|${rom.flashIdentity || ''}`;
  if (key && key === lastRomKey) return;
  if (probePending) return;
  probePending = true;
  const id = `six-info-${++probeId}`;
  const finish = () => {
    w.removeEventListener('message', onMessage);
    clearTimeout(timer);
    probePending = false;
  };
  const onMessage = (event) => {
    const data = event.data || {};
    if (data.type !== 'six-info' || data.id !== id) return;
    finish();
    const section = document.getElementById('sixFieldSection');
    if (!section) return;
    const found = !!data.six;
    lastRomKey = key;
    section.hidden = !found;
    if (!found) section.removeAttribute('data-six');
    else section.setAttribute('data-six', '');
  };
  const timer = setTimeout(() => { finish(); }, 5000);
  w.addEventListener('message', onMessage);
  w.postMessage({ type: 'six-info', id });
}

function apply(idName, status, button) {
  const field = SIX_FIELDS.find((f) => f.id === idName);
  const w = worker();
  if (!field || !w) {
    status.textContent = '模拟器尚未就绪。';
    return;
  }
  const id = `six-field-${++applyPendingId}`;
  const onMessage = (event) => {
    const data = event.data || {};
    if (data.type !== 'modifier' || data.id !== id) return;
    w.removeEventListener('message', onMessage);
    clearTimeout(timer);
    applyPending.delete(id);
    button.disabled = false;
    if (data.ok) {
      status.textContent = `当前区域已切换为 ${field.name}；Tama 角色未改。`;
    } else {
      status.textContent = `切换失败：${data.error || '未知错误'}`;
    }
  };
  const timer = setTimeout(() => {
    if (!applyPending.has(id)) return;
    w.removeEventListener('message', onMessage);
    applyPending.delete(id);
    button.disabled = false;
    status.textContent = '切换超时；请重试。';
  }, 15000);
  applyPending.set(id, onMessage);
  w.addEventListener('message', onMessage);
  button.disabled = true;
  status.textContent = '正在切换当前区域…';
  w.postMessage({
    type: 'modifier-apply-advanced',
    id,
    changes: { field: field.slot, sixSet: field.set },
  });
}

function setup() {
  if (!install()) return;
  probeSix();
  setInterval(probeSix, 1500);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setup);
} else {
  setup();
}
