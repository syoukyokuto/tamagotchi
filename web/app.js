import { xbrzScale } from './xbrz.js';
import { menuFrame, menuTap } from './menu-touch.js';
import {
  deleteRom, deleteSave, getRom, getSave, listSaves, putRom, putSave,
  renameSave, requestPersistence, storageEstimate,
} from './db.js';
import { AudioEngine } from './audio.js';
import {
  COLOR_NAMES, colorEntries, renderTama, renderThumbnail,
} from './preview.js';

const CLOCK = 96_000_000;
const SETTINGS_KEY = 'paradise-web-settings-v1';
const DEFAULT_SETTINGS = {
  romId: null, slotId: null, quality: 1, touch: true, sound: true, volume: 0.65, speed: 1, zoom: 1,
};
const SPEEDS = [0.5, 1, 2, 4];

const $ = (id) => document.getElementById(id);
const dom = {};
for (const id of [
  'app', 'statusPill', 'btnSaves', 'btnSettings', 'btnFullscreen', 'btnExitFocus',
  'screenViewport', 'screenZoom', 'screen', 'wakeHint', 'powerLed',
  'currentSlotName', 'currentSlotMeta', 'speedMetric', 'btnQuickSave',
  'importDialog', 'importTitle', 'importIntro', 'romDrop', 'romFile', 'romDropTitle',
  'romDropSub', 'romKey', 'importError', 'btnImportStart', 'btnImportCancel',
  'savesDialog', 'saveCurrentName', 'saveCurrentMeta', 'btnSaveNow', 'btnDuplicateSave',
  'btnImportSave', 'btnExportSave', 'btnBaseNew', 'saveFileInput', 'saveList',
  'settingsDialog', 'soundToggle', 'volumeRange', 'volumeValue', 'speedButtons',
  'btnPause', 'btnZoomReset', 'diagSpeed', 'diagGuest', 'diagInstr', 'diagWaits',
  'diagPc', 'diagError', 'diagAudio', 'diagContext', 'settingRomName', 'settingRomSource', 'settingRomSize',
  'btnReplaceRom', 'btnInstall', 'installHelp',
  'insecureBanner',
  'btnOpenModifier', 'modifierDialog', 'modifierStatus', 'modifierError',
  'modPoints', 'modPointsInput', 'btnModPointsApply', 'btnModPointsMax',
  'modItemSummary', 'modItemSelect', 'modItemCountInput',
  'btnModItemApply', 'btnModFillItems', 'btnModAddMissing', 'modPet',
  'modCatalogHelp',
  'modifierAdvanced', 'modAdvancedDirtyHint', 'modAppearanceHelp',
  'modPreviewBefore', 'modPreviewAfter', 'modPreviewBeforeLabel', 'modPreviewAfterLabel',
  'modPreviewStatus', 'modColorSwatches',
  'modChar', 'modEyes', 'modColor', 'modAge',
  'modHunger', 'modHappy', 'modCleanliness', 'modFuel', 'modMistakes',
  'modMeals', 'modHappyCount', 'modSick', 'modVitamin', 'modClearPoop',
  'btnModCareFill', 'modLevel', 'modField', 'modFieldHelp', 'modCells', 'modCellsHelp', 'modPlanetBox',
  'modPlanet', 'modPlanetAccess0', 'modPlanetAccess1', 'modPlanetAccess2',
  'modBook', 'modBookHelp', 'btnModBookAll', 'btnModBookLock',
  'modMissions', 'modMissionsHelp', 'btnModMissionsAll', 'btnModMissionsReset',
  'btnModAdvancedApply', 'btnModAdvancedReset',
  'renameDialog', 'renameInput', 'btnRenameConfirm',
  'confirmDialog', 'confirmTitle', 'confirmText', 'btnConfirmOk',
  'busyOverlay', 'busyText', 'toast',
]) dom[id] = $(id);
dom.keyRow = dom.romKey ? dom.romKey.closest('.form-row') : null;

const state = {
  settings: { ...DEFAULT_SETTINGS },
  romMeta: null,
  saves: [],
  activeSlotId: null,
  ready: false,
  userPaused: false,
  hidden: false,
  hiddenAt: 0,
  pausedByHidden: false,
  worker: null,
  readyWaiter: null,
  stats: null,
  previousStats: null,
  previousStatsAt: 0,
  measuredSpeed: null,
  modifierInfo: null,
  modifierBusy: false,
  modifierAdvancedDirty: false,
  modifierPreviewSeq: 0,
  modifierColorSeq: 0,
  modifierSeq: 0,
  modifierPending: new Map(),
  saveSeq: 0,
  pendingSaves: new Map(),
  saveChain: Promise.resolve(),
  autosaveTimer: null,
  selectedFile: null,
  selectedFileKind: null,
  importFirstRun: true,
  focusMode: false,
  enteredFullscreen: false,
  installPrompt: null,
  confirmResolve: null,
  renameResolve: null,
  renameSlotId: null,
  stopped: false,
  lastError: '',
  zoom: { scale: 1, tx: 0, ty: 0 },
  pinch: { pointers: new Map(), gesture: null },
  lastToastTimer: 0,
};

const canvas = dom.screen;
const ctx = canvas.getContext('2d', { alpha: false });
const audio = new AudioEngine();

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

function makeId(prefix = 'save') {
  let rand = '';
  try {
    if (globalThis.crypto && crypto.getRandomValues) {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (_) { /* fall through */ }
  if (!rand) rand = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
});
function formatDate(ms) {
  if (!ms) return '尚未保存';
  try { return dateFormatter.format(new Date(ms)); } catch (_) { return new Date(ms).toLocaleString(); }
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h) return `${h} 小时 ${m} 分`;
  if (m) return `${m} 分 ${sec} 秒`;
  return `${sec} 秒`;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('zh-CN');
}

function safeFileName(name) {
  const cleaned = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 60);
  return cleaned || 'paradise';
}

function bufferToBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBuffer(text) {
  const binary = atob(String(text));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function uniqueSaveName(base) {
  const names = new Set(state.saves.map((s) => s.name));
  if (!names.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base} ${i}`;
    if (!names.has(candidate)) return candidate;
  }
  return `${base} ${Date.now()}`;
}

function showToast(message, duration = 2600) {
  if (!dom.toast) return;
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  dom.toast.classList.add('show');
  clearTimeout(state.lastToastTimer);
  state.lastToastTimer = setTimeout(() => {
    dom.toast.classList.remove('show');
    setTimeout(() => { if (!dom.toast.classList.contains('show')) dom.toast.hidden = true; }, 240);
  }, duration);
}

function setBusy(on, text = '正在准备…') {
  dom.busyOverlay.hidden = !on;
  dom.busyText.textContent = text;
  dom.app.dataset.state = on ? 'loading' : (state.ready ? 'ready' : (state.romMeta ? 'empty' : 'empty'));
  if (on) dom.busyText.textContent = text;
}

function yieldToPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

function setStatus(text, tone = '') {
  dom.statusPill.textContent = text;
  if (tone) dom.statusPill.dataset.tone = tone; else delete dom.statusPill.dataset.tone;
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (_) { /* private mode */ }
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.romId === 'string' || parsed.romId === null) state.settings.romId = parsed.romId;
        if (typeof parsed.slotId === 'string' || parsed.slotId === null) state.settings.slotId = parsed.slotId;
        if ([1,2,4,6].includes(parsed.quality)) state.settings.quality = parsed.quality;
        if (typeof parsed.touch === 'boolean') state.settings.touch = parsed.touch;
        if (typeof parsed.sound === 'boolean') state.settings.sound = parsed.sound;
        if (Number.isFinite(Number(parsed.volume))) state.settings.volume = clamp(Number(parsed.volume), 0, 1);
        if (SPEEDS.includes(Number(parsed.speed))) state.settings.speed = Number(parsed.speed);
        if (Number.isFinite(Number(parsed.zoom))) state.settings.zoom = clamp(Number(parsed.zoom), 1, 4);
      }
    }
  } catch (_) { /* corrupt settings are ignored */ }
}

function setZoom(scale, tx, ty) {
  const viewport = dom.screenViewport;
  const rect = viewport.getBoundingClientRect();
  const s = clamp(Number(scale) || 1, 1, 4);
  const max = Math.max(0, (Math.min(rect.width, rect.height) * (s - 1)) / 2);
  state.zoom.scale = s;
  state.zoom.tx = clamp(Number(tx) || 0, -max, max);
  state.zoom.ty = clamp(Number(ty) || 0, -max, max);
  if (s <= 1) { state.zoom.tx = 0; state.zoom.ty = 0; }
  dom.screenZoom.style.transform = `translate3d(${state.zoom.tx}px, ${state.zoom.ty}px, 0) scale(${state.zoom.scale})`;
  viewport.style.cursor = s > 1 ? 'grab' : 'zoom-in';
  state.settings.zoom = s;
}

function resetZoom(announce = false) {
  setZoom(1, 0, 0);
  saveSettings();
  if (announce) showToast('屏幕缩放已重置');
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// ---------------------------------------------------------------------------
// IndexedDB / ROM metadata
// ---------------------------------------------------------------------------

function headerFromBytes(buffer) {
  if (!buffer || buffer.byteLength < 64) return null;
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const magic = new TextDecoder().decode(bytes.subarray(0, 8));
  if (magic !== 'H717ROM1') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const total = view.getUint32(12, true);
  if (total !== bytes.byteLength) return null;
  return {
    magic,
    total,
    flashIdentity: view.getUint32(16, true),
    deviceKey: view.getUint32(20, true),
    xipBase: view.getUint32(24, true),
  };
}

function metadataFromRecord(rom) {
  if (!rom) return null;
  return {
    id: rom.id,
    name: rom.name,
    size: rom.size,
    packageSize: rom.packageSize || (rom.bytes ? rom.bytes.byteLength : rom.size),
    source: rom.source || 'package',
    createdAt: rom.createdAt || 0,
    flashIdentity: rom.flashIdentity ?? null,
  };
}

function activeSlot() {
  return state.saves.find((s) => s.id === state.activeSlotId) || null;
}

async function createSaveRecord(romId, name, data, savedAt = null, extras = {}) {
  const now = Date.now();
  const record = {
    id: makeId('slot'),
    romId,
    name,
    data: data || null,
    savedAt,
    createdAt: now,
    updatedAt: now,
    guestSeconds: extras.guestSeconds ?? null,
  };
  await putSave(record);
  state.saves.push(record);
  return record;
}

// ---------------------------------------------------------------------------
// UI rendering
// ---------------------------------------------------------------------------

function renderTopbar() {
  const hasRom = !!state.romMeta;
  dom.btnSaves.disabled = !state.ready;
  dom.btnSettings.disabled = !state.ready;
  dom.btnFullscreen.disabled = !state.ready;
  dom.btnQuickSave.disabled = !state.ready;
  dom.powerLed.classList.toggle('on', state.ready && !state.userPaused && !state.stopped);
  let text = '未载入 ROM';
  let tone = '';
  if (hasRom) {
    if (state.stopped) { text = '核心已停止'; tone = 'error'; }
    else if (!state.ready) { text = '载入中…'; }
    else if (state.userPaused) { text = '已暂停'; tone = 'paused'; }
    else { text = '运行中'; tone = 'running'; }
  } else if (state.ready) {
    text = '运行中'; tone = 'running';
  }
  setStatus(text, tone);
}

function renderCurrentCard() {
  const slot = activeSlot();
  dom.currentSlotName.toggleAttribute('data-user-name', !!slot && !!state.romMeta);
  if (!state.romMeta) {
    dom.currentSlotName.textContent = '尚未开始';
    dom.currentSlotMeta.textContent = '导入 ROM 后即可开始';
  } else if (!slot) {
    dom.currentSlotName.textContent = '没有存档';
    dom.currentSlotMeta.textContent = '打开“存档”创建一个存档';
  } else {
    dom.currentSlotName.textContent = slot.name;
    if (!state.ready) {
      dom.currentSlotMeta.textContent = state.stopped ? '核心已停止，请重新载入' : '正在启动模拟器…';
    } else if (state.userPaused) {
      dom.currentSlotMeta.textContent = `已暂停 · ${slot.data ? `上次保存 ${formatDate(slot.updatedAt)}` : '原始 ROM 进度'}`;
    } else if (slot.data) {
      dom.currentSlotMeta.textContent = `自动保存于 ${formatDate(slot.updatedAt)}${Number.isFinite(slot.guestSeconds) ? ` · 游戏时钟 ${formatDuration(slot.guestSeconds)}` : ''}`;
    } else {
      dom.currentSlotMeta.textContent = '原始 ROM 进度（尚未写入存档）';
    }
  }
  const speedText = SPEEDS.includes(Number(state.settings.speed)) ? `${state.settings.speed}×` : '—';
  dom.speedMetric.textContent = speedText;
  dom.saveCurrentName.textContent = slot ? slot.name : '—';
  dom.saveCurrentMeta.textContent = slot
    ? (slot.data ? `上次保存 ${formatDate(slot.updatedAt)}` : '原始 ROM 进度（尚未写入存档）')
    : '—';
}

function makeButton(label, className, onClick, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.disabled = disabled;
  if (onClick) button.addEventListener('click', onClick);
  return button;
}

function renderSaveList() {
  if (!dom.saveList) return;
  dom.saveList.replaceChildren();
  const saves = [...state.saves].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!saves.length) {
    const empty = document.createElement('div');
    empty.className = 'save-empty';
    empty.textContent = state.romMeta ? '还没有存档，点击“从原始 ROM 进度新建”。' : '请先导入 ROM。';
    dom.saveList.appendChild(empty);
    return;
  }
  for (const save of saves) {
    const item = document.createElement('div');
    item.className = `save-item${save.id === state.activeSlotId ? ' active' : ''}`;
    const info = document.createElement('div');
    info.className = 'save-item-info';
    const title = document.createElement('h3');
    title.textContent = save.name;
    if (save.id === state.activeSlotId) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = '当前';
      title.appendChild(badge);
    }
    const meta = document.createElement('div');
    meta.className = 'save-item-meta';
    const bits = [];
    if (save.data) {
      bits.push(`保存于 ${formatDate(save.updatedAt)}`);
      if (Number.isFinite(save.guestSeconds)) bits.push(`游戏时钟 ${formatDuration(save.guestSeconds)}`);
      bits.push(formatBytes(save.data.byteLength));
    } else {
      bits.push('原始 ROM 进度（尚未写入存档）');
    }
    meta.textContent = bits.join(' · ');
    info.append(title, meta);

    const actions = document.createElement('div');
    actions.className = 'save-item-actions';
    if (save.id === state.activeSlotId) {
      actions.appendChild(makeButton('当前', 'secondary', null, true));
    } else {
      actions.appendChild(makeButton('读取', 'primary', () => { void loadSlot(save.id); }));
    }
    actions.appendChild(makeButton('重命名', 'secondary', () => openRenameDialog(save)));
    actions.appendChild(makeButton('导出', 'secondary', () => { void exportSlot(save); }, !save.data));
    actions.appendChild(makeButton('删除', 'secondary', () => { void removeSlot(save); }));
    item.append(info, actions);
    dom.saveList.appendChild(item);
  }
}

function renderDiagnostics() {
  const stats = state.stats;
  if (stats) {
    const cycles = stats[0] || 0;
    const instructions = stats[1] || 0;
    const skipped = stats[2] || 0;
    const waits = stats[3] || 0;
    const pc = stats[5] || 0;
    dom.diagGuest.textContent = formatDuration(cycles / CLOCK);
    dom.diagInstr.textContent = formatNumber(instructions);
    dom.diagWaits.textContent = `${formatDuration(skipped / CLOCK)} / ${formatNumber(waits)} 次`;
    dom.diagPc.textContent = `0x${pc.toString(16).padStart(8, '0')}`;
    dom.diagError.textContent = stats[6] ? `0x${Number(stats[6]).toString(16)}` : '无';
  } else {
    dom.diagGuest.textContent = dom.diagInstr.textContent = dom.diagWaits.textContent = dom.diagPc.textContent = dom.diagError.textContent = '—';
  }
  dom.diagSpeed.textContent = Number.isFinite(state.measuredSpeed)
    ? `${state.measuredSpeed.toFixed(2)}× (${formatNumber(state.measuredSpeed * CLOCK / 1e6)} MHz)`
    : '—';
  if (dom.diagAudio) {
    const ctx = audio.ctx ? audio.ctx.state : '未初始化';
    const note = audio.hz > 0 ? `${Math.round(audio.hz)} Hz` : '静音';
    dom.diagAudio.textContent = `${ctx} · ${note}`;
  }
}

function renderSettings() {
  if (!dom.settingsDialog) return;
  dom.soundToggle.checked = !!state.settings.sound;
  dom.volumeRange.value = String(Math.round(state.settings.volume * 100));
  dom.volumeValue.value = String(Math.round(state.settings.volume * 100));
  dom.volumeValue.textContent = String(Math.round(state.settings.volume * 100));
  for (const button of dom.speedButtons.querySelectorAll('button[data-speed]')) {
    button.classList.toggle('selected', Number(button.dataset.speed) === state.settings.speed);
  }
  dom.btnPause.textContent = state.userPaused ? '继续' : '暂停';
  dom.btnPause.disabled = !state.ready;
  dom.btnZoomReset.disabled = !state.ready;
  dom.btnReplaceRom.disabled = false;
  dom.btnReplaceRom.textContent = '导入其他 ROM';
  const rom = state.romMeta;
  dom.settingRomName.textContent = rom ? rom.name : '—';
  dom.settingRomSource.textContent = rom ? (rom.source === 'raw' ? '原始 16 MiB Flash（本机转换）' : 'H717ROM 包') : '—';
  dom.settingRomSize.textContent = rom ? formatBytes(rom.packageSize || rom.size) : '—';

  renderDiagnostics();
  renderInstallUI();
  if (dom.settingsDialog.open) {
    // Storage estimates are best-effort and never block the settings panel.
    void storageEstimate().then((estimate) => {
      if (estimate && estimate.usage != null) {
        dom.installHelp.textContent = `${getInstallHint()} 本机已用 ${formatBytes(estimate.usage)}。`;
      }
    }).catch(() => {});
  }
}

function getInstallHint() {
  if (isStandalone()) return '已作为主屏幕应用运行，浏览器地址栏和工具栏会隐藏。';
  if (isIOS()) return 'iPhone / iPad Safari：点击分享按钮，然后选择“添加到主屏幕”。注意：iOS 主屏幕应用的存储与 Safari 隔离，安装后需要在独立应用里重新导入 ROM。';
  return '在浏览器菜单中选择“安装应用”或“添加到主屏幕”。';
}

function renderInstallUI() {
  if (!dom.btnInstall) return;
  const canPrompt = !!state.installPrompt;
  dom.btnInstall.hidden = !canPrompt;
  if (isStandalone()) {
    dom.installHelp.textContent = '已作为主屏幕应用运行。iOS 主屏幕应用的存储与 Safari 隔离，如尚未导入 ROM，请在首次弹窗中导入；离线使用前请先成功加载一次。';
  } else {
    dom.installHelp.textContent = getInstallHint();
  }
}

function updateStats(values, measured) {
  if (!Array.isArray(values)) return;
  if (Number.isFinite(measured) && measured >= 0) state.measuredSpeed = measured;
  state.stats = values;
  if (dom.settingsDialog.open) renderDiagnostics();
  if (dom.savesDialog.open) renderCurrentCard();
}

function renderAll() {
  renderTopbar();
  renderCurrentCard();
  renderSaveList();
  renderSettings();
}

// ---------------------------------------------------------------------------
// Worker lifecycle
// ---------------------------------------------------------------------------

function rejectReady(error) {
  if (state.readyWaiter) {
    const waiter = state.readyWaiter;
    state.readyWaiter = null;
    clearTimeout(waiter.timer);
    waiter.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

function rejectPendingSaves(error) {
  for (const pending of state.pendingSaves.values()) {
    clearTimeout(pending.timer);
    pending.reject(error);
  }
  state.pendingSaves.clear();
}

function rejectPendingModifiers(error) {
  for (const pending of state.modifierPending.values()) {
    clearTimeout(pending.timer);
    pending.reject(error);
  }
  state.modifierPending.clear();
}

function teardownWorker() {
  rejectReady(new Error('模拟器已重新启动'));
  rejectPendingSaves(new Error('模拟器已重新启动'));
  rejectPendingModifiers(new Error('模拟器已重新启动'));
  if (state.autosaveTimer) {
    clearInterval(state.autosaveTimer);
    state.autosaveTimer = null;
  }
  if (state.worker) {
    try { state.worker.postMessage({ type: 'shutdown' }); } catch (_) { /* ignore */ }
    try { state.worker.terminate(); } catch (_) { /* ignore */ }
    state.worker = null;
  }
  state.ready = false;
  state.stopped = false;
  state.stats = null;
  state.previousStats = null;
  state.measuredSpeed = null;
  state.modifierInfo = null;
  audio.setNote(0);
  releaseAllInputs();
}

function waitForReady(timeout = 45000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (state.readyWaiter) {
        state.readyWaiter = null;
        reject(new Error('模拟器启动超时'));
      }
    }, timeout);
    state.readyWaiter = {
      resolve: (message) => { clearTimeout(timer); state.readyWaiter = null; resolve(message); },
      reject: (error) => { clearTimeout(timer); state.readyWaiter = null; reject(error); },
      timer,
    };
  });
}

function requestWorkerSave() {
  if (!state.worker || !state.ready) return Promise.reject(new Error('模拟器尚未就绪'));
  const id = ++state.saveSeq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (state.pendingSaves.has(id)) {
        state.pendingSaves.delete(id);
        reject(new Error('读取模拟器存档超时'));
      }
    }, 15000);
    state.pendingSaves.set(id, {
      resolve: (message) => { clearTimeout(timer); state.pendingSaves.delete(id); resolve(message); },
      reject: (error) => { clearTimeout(timer); state.pendingSaves.delete(id); reject(error); },
      timer,
    });
    state.worker.postMessage({ type: 'save', id });
  });
}

function requestWorkerModifier(message, timeout = 60000) {
  if (!state.worker || !state.ready) {
    return Promise.reject(new Error('模拟器尚未就绪'));
  }
  const id = ++state.modifierSeq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (state.modifierPending.has(id)) {
        state.modifierPending.delete(id);
        reject(new Error('修改器读取超时'));
      }
    }, timeout);
    state.modifierPending.set(id, {
      resolve: (info) => { clearTimeout(timer); state.modifierPending.delete(id); resolve(info); },
      reject: (error) => { clearTimeout(timer); state.modifierPending.delete(id); reject(error); },
      timer,
    });
    state.worker.postMessage({ ...message, id });
  });
}

function handleWorkerMessage(event) {
  const message = event.data || {};
  switch (message.type) {
    case 'ready': {
      if (state.readyWaiter) state.readyWaiter.resolve(message);
      break;
    }
    case 'frame': {
      drawFrame(message.buffer);
      break;
    }
    case 'note': {
      audio.setNote(Number(message.hz) || 0);
      break;
    }
    case 'stats': {
      updateStats(message.stats || [], message.measured);
      break;
    }
    case 'save': {
      const pending = state.pendingSaves.get(message.id);
      if (pending) pending.resolve(message);
      break;
    }
    case 'modifier': {
      const pending = state.modifierPending.get(message.id);
      if (!pending) break;
      clearTimeout(pending.timer);
      state.modifierPending.delete(message.id);
      if (message.ok) pending.resolve(message.info);
      else pending.reject(new Error(message.error || '修改器操作失败'));
      break;
    }
    case 'rebooted': {
      state.stats = null;
      state.measuredSpeed = null;
      break;
    }
    case 'stopped': {
      state.stopped = true;
      state.userPaused = true;
      audio.setNote(0);
      syncAudioState();
      showToast(`模拟器核心停止（错误 ${message.code}）`, 4200);
      renderAll();
      break;
    }
    case 'error': {
      state.lastError = message.message || '模拟器错误';
      if (state.readyWaiter) {
        rejectReady(new Error(state.lastError));
      } else {
        rejectPendingSaves(new Error(state.lastError));
        showToast(state.lastError, 4200);
        console.error('Paradise worker error:', state.lastError);
      }
      break;
    }
    default:
      break;
  }
}

function handleWorkerFatal(event) {
  const message = event && event.message ? event.message : '模拟器 Worker 加载失败';
  state.lastError = message;
  rejectReady(new Error(message));
  rejectPendingSaves(new Error(message));
  state.ready = false;
  showToast(message, 4200);
  console.error('Paradise worker fatal:', event);
  renderAll();
}

async function startWorker(romRecord, saveRecord) {
  teardownWorker();
  state.ready = false;
  state.stopped = false;
  state.userPaused = false;
  clearCanvas();
  showWakeHint();
  setBusy(true, '正在启动模拟器…');
  setAppState('loading');
  renderAll();

  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  state.worker = worker;
  worker.onmessage = handleWorkerMessage;
  worker.onerror = handleWorkerFatal;
  worker.onmessageerror = () => handleWorkerFatal({ message: '模拟器 Worker 消息解码失败' });

  try {
    const ready = waitForReady();
    const saveBuffer = saveRecord && saveRecord.data ? saveRecord.data.slice(0) : null;
    const saveMeta = saveRecord
      ? { savedAt: saveRecord.savedAt || 0, slotId: saveRecord.id }
      : { savedAt: 0, slotId: null };
    if (!romRecord || !romRecord.bytes) throw new Error('ROM 数据没有载入');
    const packageBuffer = romRecord.bytes;
    worker.postMessage({
      type: 'init',
      package: packageBuffer,
      save: saveBuffer,
      savedAt: saveMeta.savedAt,
      now: Date.now(),
      slotId: saveMeta.slotId,
      speed: state.settings.speed,
    }, saveBuffer ? [packageBuffer, saveBuffer] : [packageBuffer]);
    await ready;
    afterMachineReady();
    showOfflineTimeNotice(saveRecord);
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    state.lastError = message;
    state.ready = false;
    setBusy(false);
    setAppState('empty');
    teardownWorker();
    showToast(`启动失败：${message}`, 4800);
    console.error('Paradise start failed:', error);
    renderAll();
    throw error;
  }
}

function afterMachineReady() {
  state.ready = true;
  state.readyWaiter = null;
  state.stopped = false;
  state.previousStats = null;
  state.previousStatsAt = 0;
  state.measuredSpeed = null;
  setAppState('ready');
  setBusy(false);
  syncAudioState();
  startAutosave();
  renderAll();
  showWakeHint();
}

function showOfflineTimeNotice(saveRecord) {
  if (!saveRecord || !saveRecord.data || !saveRecord.savedAt) return;
  const elapsed = Math.max(0, Math.floor((Date.now() - saveRecord.savedAt) / 1000));
  if (elapsed < 5) return;
  showToast(`离线期间已推进 ${formatDuration(elapsed)}`, 5200);
}

async function loadIntoWorker(saveRecord) {
  if (!state.worker) throw new Error('模拟器尚未启动');
  releaseAllInputs();
  clearCanvas();
  showWakeHint();
  const wasPaused = state.userPaused;
  state.ready = false;
  state.stopped = false;
  state.userPaused = false;
  setBusy(true, '正在读取存档…');
  setAppState('loading');
  try {
    const ready = waitForReady();
    const saveBuffer = saveRecord && saveRecord.data ? saveRecord.data.slice(0) : null;
    state.worker.postMessage({
      type: 'load',
      save: saveBuffer,
      savedAt: saveRecord ? (saveRecord.savedAt || 0) : 0,
      now: Date.now(),
      slotId: saveRecord ? saveRecord.id : null,
    }, saveBuffer ? [saveBuffer] : []);
    await ready;
    state.userPaused = wasPaused;
    if (wasPaused) state.worker.postMessage({ type: 'pause' });
    afterMachineReady();
    if (wasPaused) syncAudioState();
    showOfflineTimeNotice(saveRecord);
  } catch (error) {
    state.ready = false;
    setBusy(false);
    setAppState('empty');
    showToast(`读取存档失败：${error && error.message ? error.message : error}`, 4800);
    renderAll();
    throw error;
  }
}

async function switchSlot(target, { closeDialog = false } = {}) {
  if (!target) return;
  try {
    if (state.ready) await enqueueSave();
  } catch (error) {
    showToast(`切换前保存失败：${error.message || error}`, 4200);
    return;
  }
  state.activeSlotId = target.id;
  state.settings.slotId = target.id;
  saveSettings();
  try {
    await loadIntoWorker(target);
    if (closeDialog && dom.savesDialog.open) dom.savesDialog.close();
    showToast(`已读取：${target.name}`);
  } catch (error) {
    renderAll();
  }
}

function startAutosave() {
  if (state.autosaveTimer) clearInterval(state.autosaveTimer);
  state.autosaveTimer = setInterval(() => {
    if (state.ready && !state.hidden) void autoSave();
  }, 8000);
}

function setAppState(value) {
  dom.app.dataset.state = value;
}

const qualityButtons = document.querySelectorAll('[data-quality]');
let rawFrame = null;
let outputImage, outputPixels;

function applyQuality() {
  const scale = state.settings.quality;
  for (const button of qualityButtons) {
    const selected = Number(button.dataset.quality) === scale;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  const size = 128 * scale;
  canvas.width = canvas.height = size;
  canvas.style.imageRendering = scale === 1 ? '' : 'auto';
  outputImage = new ImageData(size, size);
  outputPixels = new Uint32Array(outputImage.data.buffer);
  if (rawFrame) paintFrame(rawFrame);
  else clearCanvas();
}

function paintFrame(data) {
  if (state.settings.quality === 1) outputImage.data.set(data);
  else xbrzScale(state.settings.quality, new Uint32Array(data.buffer), outputPixels,
    128, 128, 'argbUnbuffered');
  ctx.putImageData(outputImage, 0, 0);
}

function clearCanvas() {
  rawFrame = null;
  if (!ctx) return;
  ctx.fillStyle = '#02030a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function sameFrame(a, b) {
  if (!a || a.length !== b.length) return false;
  const prev = new Uint32Array(a.buffer);
  const next = new Uint32Array(b.buffer);
  for (let i = 0; i < prev.length; i++) if (prev[i] !== next[i]) return false;
  return true;
}

function drawFrame(buffer) {
  if (!ctx || !buffer) return;
  try {
    const data = new Uint8ClampedArray(buffer);
    // Recognize menus on the native LCD even when display scaling is enabled.
    if (!sameFrame(rawFrame, data)) {
      rawFrame = data;
      paintFrame(data);
    }
    if (pendingMenu) checkMenuFrame(data);
    if (!dom.wakeHint.hidden) {
      // Any non-black content means the firmware has lit the LCD.
      for (let i = 0; i < data.length; i += 4 * 17) {
        if (data[i] > 4 || data[i + 1] > 4 || data[i + 2] > 4) {
          dom.wakeHint.hidden = true;
          break;
        }
      }
    }
  } catch (error) {
    console.error('Frame decode failed', error);
  }
}

function showWakeHint() {
  if (!dom.wakeHint) return;
  dom.wakeHint.hidden = !state.ready;
}

function hideWakeHint() {
  if (dom.wakeHint) dom.wakeHint.hidden = true;
}

// ---------------------------------------------------------------------------
// Saves
// ---------------------------------------------------------------------------

async function saveOnce() {
  if (!state.ready || !state.worker) throw new Error('模拟器尚未就绪');
  const slot = activeSlot();
  if (!slot) throw new Error('没有当前存档');
  const requestedSlot = slot.id;
  const response = await requestWorkerSave();
  const targetId = response.slotId || requestedSlot;
  const record = state.saves.find((s) => s.id === targetId) || slot;
  record.data = response.buffer;
  record.savedAt = response.savedAt || Date.now();
  record.updatedAt = record.savedAt;
  if (Number.isFinite(response.guestSeconds)) record.guestSeconds = response.guestSeconds;
  await putSave(record);
  renderCurrentCard();
  if (dom.savesDialog.open) renderSaveList();
  return record;
}

function enqueueSave() {
  const run = state.saveChain.then(() => saveOnce());
  state.saveChain = run.catch(() => {});
  return run;
}

async function autoSave() {
  try {
    await enqueueSave();
  } catch (error) {
    if (!state.hidden) console.warn('自动保存失败：', error);
  }
}

async function manualSave() {
  if (!state.ready) return;
  try {
    setBusy(true, '正在保存…');
    await enqueueSave();
    setBusy(false);
    renderAll();
    showToast('已保存到当前存档');
  } catch (error) {
    setBusy(false);
    showToast(`保存失败：${error.message || error}`, 3800);
  }
}

async function loadSlot(id) {
  if (!state.worker || !state.romMeta) return;
  if (id === state.activeSlotId) {
    showToast('当前已经在使用这个存档');
    return;
  }
  const target = state.saves.find((s) => s.id === id);
  if (!target) return;
  await switchSlot(target, { closeDialog: true });
}

async function removeSlot(slot) {
  const ok = await askConfirm('删除存档', `确定删除“${slot.name}”吗？该操作只删除本机存档，不影响 ROM。`, '删除');
  if (!ok) return;
  try {
    await state.saveChain;
    const wasActive = slot.id === state.activeSlotId;
    await deleteSave(slot.id);
    state.saves = state.saves.filter((s) => s.id !== slot.id);
    if (wasActive) {
      let next = [...state.saves].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
      if (!next) {
        next = await createSaveRecord(state.romMeta.id, uniqueSaveName('我的拓麻歌子'), null);
      }
      state.activeSlotId = next.id;
      state.settings.slotId = next.id;
      saveSettings();
      try {
        if (state.worker) await loadIntoWorker(next);
        else throw new Error('模拟器尚未启动');
      } catch (error) {
        showToast(`切换存档失败：${error.message || error}`, 4200);
      }
    }
    renderAll();
    showToast('存档已删除');
  } catch (error) {
    showToast(`删除失败：${error.message || error}`, 3800);
  }
}

function x(name) { return uniqueSaveName(name); }

async function openRenameDialog(slot) {
  state.renameSlotId = slot.id;
  dom.renameInput.value = slot.name;
  dom.renameDialog.showModal();
  setTimeout(() => dom.renameInput.select(), 30);
}

async function duplicateSlot() {
  if (!state.ready) return;
  try {
    await enqueueSave();
    const current = activeSlot();
    if (!current || !current.data) throw new Error('当前存档还没有可复制的内容');
    const name = uniqueSaveName(`${current.name} 副本`);
    const copy = await createSaveRecord(current.romId, name, current.data.slice(0), Date.now(), {
      guestSeconds: current.guestSeconds,
    });
    copy.savedAt = current.savedAt;
    copy.updatedAt = Date.now();
    await putSave(copy);
    renderSaveList();
    renderCurrentCard();
    showToast(`已复制为“${name}”`);
  } catch (error) {
    showToast(`复制失败：${error.message || error}`, 3800);
  }
}

async function baseNewSlot() {
  if (!state.romMeta) return;
  try {
    if (state.ready) await enqueueSave();
    const name = uniqueSaveName('原始进度');
    const record = await createSaveRecord(state.romMeta.id, name, null);
    state.activeSlotId = record.id;
    state.settings.slotId = record.id;
    saveSettings();
    if (state.worker) {
      await loadIntoWorker(record);
      if (dom.savesDialog.open) dom.savesDialog.close();
      showToast('已从原始 ROM 进度新建存档');
    } else {
      setBusy(true, '正在读取原始 ROM 进度…');
      await startWorker(state.romMeta, record);
      if (dom.savesDialog.open) dom.savesDialog.close();
      showToast('已从原始 ROM 进度新建存档');
    }
    renderAll();
  } catch (error) {
    setBusy(false);
    showToast(`新建失败：${error.message || error}`, 3800);
    renderAll();
  }
}

// ---------------------------------------------------------------------------
// Local save modifier
// ---------------------------------------------------------------------------

function modifierItemName(info, itemId) {
  if (!info || !Array.isArray(info.catalog)) return `道具 #${itemId}`;
  const entry = info.catalog.find((item) => item.id === itemId);
  return entry ? entry.name : `道具 #${itemId}`;
}

function modifierMissingCatalogItems(info) {
  if (!info || !Array.isArray(info.catalog)) return [];
  const held = new Set((info.items || []).map((item) => item.id));
  return info.catalog.filter((entry) => !entry.fixed && !held.has(entry.id));
}

function showModifierError(error) {
  if (!dom.modifierError) return;
  dom.modifierError.textContent = `修改器：${error && error.message ? error.message : error}`;
  dom.modifierError.hidden = false;
}

function modifierCharacterValue(id, stage) {
  return `${id}:${stage}`;
}

function parseModifierCharacterValue(value) {
  const [id, stage] = String(value || '').split(':').map(Number);
  if (!Number.isInteger(id) || !Number.isInteger(stage)) return null;
  return { id, stage };
}

function modifierCharacterLabel(character) {
  return `${character.name} · #${character.id} · ${character.fieldName || '—'}`;
}

function fillModifierCharacterSelect(select, characters, currentId, currentStage) {
  select.replaceChildren();
  const groups = new Map();
  for (const character of characters) {
    if (!groups.has(character.stage)) groups.set(character.stage, []);
    groups.get(character.stage).push(character);
  }
  for (const stage of [...groups.keys()].sort((a, b) => a - b)) {
    const group = document.createElement('optgroup');
    group.label = `阶段 ${stage}`;
    for (const character of groups.get(stage)) {
      const option = document.createElement('option');
      option.value = modifierCharacterValue(character.id, character.stage);
      option.textContent = modifierCharacterLabel(character);
      group.append(option);
    }
    select.append(group);
  }
  if (currentId) {
    const target = modifierCharacterValue(currentId, currentStage);
    if (![...select.options].some((option) => option.value === target)) {
      select.append(new Option(`当前角色 #${currentId} · 阶段 ${currentStage}`, target));
    }
    select.value = target;
  }
  if (!select.value && select.options.length) select.value = select.options[0].value;
}

function fillModifierEyeSelect(select, characters, stage, preferredId, bodyId) {
  select.replaceChildren();
  const list = characters.filter((character) => character.stage === stage);
  for (const character of list) {
    const option = document.createElement('option');
    option.value = modifierCharacterValue(character.id, character.stage);
    option.textContent = modifierCharacterLabel(character);
    select.append(option);
  }
  const targetId = list.some((character) => character.id === preferredId) ? preferredId
    : list.some((character) => character.id === bodyId) ? bodyId
      : list[0]?.id;
  if (targetId) select.value = modifierCharacterValue(targetId, stage);
  if (!select.value && preferredId) {
    const target = modifierCharacterValue(preferredId, stage);
    select.append(new Option(`当前眼睛 #${preferredId} · 阶段 ${stage}`, target));
    select.value = target;
  }
}

function fillModifierColorSelect(select, current) {
  select.replaceChildren();
  select.append(new Option('原色（31）', '31'));
  for (let index = 0; index < 16; index++) {
    select.add(new Option(COLOR_NAMES[index], String(index)));
  }
  select.value = String(current);
  if (!select.value) select.value = '31';
}

function refreshModifierEyeSelect() {
  const info = state.modifierInfo;
  if (!info || !Array.isArray(info.characters)) return;
  const body = parseModifierCharacterValue(dom.modChar.value);
  if (!body) return;
  const oldEye = parseModifierCharacterValue(dom.modEyes.value);
  const preferred = oldEye && oldEye.stage === body.stage ? oldEye.id : body.id;
  fillModifierEyeSelect(dom.modEyes, info.characters, body.stage, preferred, body.id);
}

function modifierFieldTarget(info) {
  if (!info?.field?.names) return null;
  const index = Number(dom.modField.value);
  if (!Number.isInteger(index) || index < 0 || index >= info.field.names.length) return null;
  return { index, name: info.field.names[index], fieldId: info.field.ids[index] };
}

function fieldCharacterFor(info, id, targetFieldId) {
  const entry = info.characters?.find((character) => character.id === id);
  if (!entry || !info.field?.ids?.includes(entry.field) || !info.field.ids.includes(targetFieldId)) return null;
  const group = (field) => info.characters
    .filter((character) => character.stage === entry.stage && character.field === field)
    .sort((a, b) => a.id - b.id);
  const source = group(entry.field);
  const target = group(targetFieldId);
  if (!source.length || source.length !== target.length) return null;
  const index = source.findIndex((character) => character.id === id);
  return index >= 0 ? (target[index]?.id ?? null) : null;
}

function modifierFieldHelp(info) {
  if (!info?.field) return '当前版本没有可切换的区域字段。';
  if (info.field.six) return '当前是六区域 ROM；当前 Tama 的三区域切换暂不支持，区域存档切换仍需设备菜单方案。';
  if (!info.field.supported) return '当前存档没有可切换的区域字段。';
  const target = modifierFieldTarget(info);
  const fieldText = target && target.index !== info.field.value
    ? `${info.field.name} → ${target.name}`
    : `当前区域：${info.field.name}`;
  const level = info.pet?.level;
  const levelNote = Number.isInteger(level) && level < 4 ? `（当前星球等级 ${level}；原版需 4 级）` : '';
  let mappingNote = '如 MEOWTCHI → WOLFTCHI';
  if (target && target.index !== info.field.value && info.pet?.characterId) {
    const mapped = fieldCharacterFor(info, info.pet.characterId, target.fieldId);
    if (mapped) mappingNote = `${info.pet.characterName || '#' + info.pet.characterId} → ${modifierCharacterName(info, mapped)}`;
  }
  return `${fieldText}${levelNote}。原版在星球等级 4、青年期前可从游戏 care 菜单的 Fields 切换，成体后锁定。`
    + `本修改器会直接改写当前区域，并把当前 Tama 映射到目标区域的同位置角色（${mappingNote}）、清空 field DNA/Cell、更新当前 Tama File；应用前会自动备份。`;
}

function applyModifierFieldMapping() {
  const info = state.modifierInfo;
  if (!info?.field?.supported) return;
  const target = modifierFieldTarget(info);
  if (!target) return;
  const body = parseModifierCharacterValue(dom.modChar.value);
  const eyes = parseModifierCharacterValue(dom.modEyes.value);
  if (!body || !eyes) return;
  const targetBody = fieldCharacterFor(info, body.id, target.fieldId);
  if (!targetBody) {
    dom.modField.value = String(info.field.value);
    dom.modFieldHelp.textContent = `当前角色 ${modifierCharacterName(info, body.id)} 不在区域对应表中，无法自动映射到 ${target.name}；当前区域保持 ${info.field.name}。请先在上方选择区域角色。`;
    void renderModifierAppearancePreview();
    return;
  }
  const targetEyes = fieldCharacterFor(info, eyes.id, target.fieldId) || targetBody;
  dom.modChar.value = modifierCharacterValue(targetBody, body.stage);
  dom.modEyes.value = modifierCharacterValue(targetEyes, eyes.stage);
  for (const input of dom.modCells.querySelectorAll('input[data-cell-id]')) input.value = '0';
  const bookEntry = info.book?.entries?.find((entry) => entry.id === targetBody && entry.field === target.index);
  if (bookEntry) {
    const checkbox = dom.modBook.querySelector(`input[data-book-bit="${bookEntry.bit}"]`);
    if (checkbox) checkbox.checked = true;
  }
  dom.modFieldHelp.textContent = modifierFieldHelp(info);
}

function clearModifierAppearancePreview() {
  state.modifierPreviewSeq++;
  state.modifierColorSeq++;
  for (const canvas of [dom.modPreviewBefore, dom.modPreviewAfter]) {
    if (!canvas) continue;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  if (dom.modPreviewStatus) dom.modPreviewStatus.textContent = '正在加载在线角色预览图…';
  if (dom.modColorSwatches) dom.modColorSwatches.replaceChildren();
}

async function renderModifierAppearancePreview() {
  const info = state.modifierInfo;
  if (!info) {
    clearModifierAppearancePreview();
    dom.modPreviewStatus.textContent = '没有可用的外观数据。';
    return;
  }
  if (!info.pet?.alive) {
    clearModifierAppearancePreview();
    dom.modPreviewStatus.textContent = '当前存档没有可预览的宠物。';
    return;
  }
  const seq = ++state.modifierPreviewSeq;
  const body = parseModifierCharacterValue(dom.modChar.value);
  const eyes = parseModifierCharacterValue(dom.modEyes.value);
  const color = Number(dom.modColor.value);
  if (!body || !eyes || !Number.isInteger(color)) return;
  dom.modPreviewStatus.textContent = '正在加载在线角色预览图…';
  try {
    await Promise.all([
      renderTama(dom.modPreviewBefore, info.pet.characterId, info.pet.eyeId, info.pet.color),
      renderTama(dom.modPreviewAfter, body.id, eyes.id, color),
    ]);
    if (seq !== state.modifierPreviewSeq) return;
    const targetField = modifierFieldTarget(info);
    if (dom.modPreviewBeforeLabel) dom.modPreviewBeforeLabel.textContent = `修改前${info.field?.name ? ` · ${info.field.name}` : ''}`;
    if (dom.modPreviewAfterLabel) dom.modPreviewAfterLabel.textContent = `修改后${targetField ? ` · ${targetField.name}` : ''}`;
    dom.modPreviewStatus.textContent = '预览已加载；修改角色、眼睛或颜色时右侧会即时更新。';
  } catch (_) {
    if (seq !== state.modifierPreviewSeq) return;
    dom.modPreviewStatus.textContent = '在线角色预览图暂不可用（需要联网访问 TamaParaGenerator）；存档修改仍可正常使用，效果会在游戏中生效。';
  }
}

async function renderModifierColorSwatches(info) {
  const seq = ++state.modifierColorSeq;
  if (!info || !dom.modColorSwatches) return;
  let entries;
  try {
    entries = await colorEntries();
  } catch (_) {
    if (seq === state.modifierColorSeq) dom.modColorSwatches.replaceChildren();
    return;
  }
  if (seq !== state.modifierColorSeq) return;
  const enabled = !state.modifierBusy && !!info.appearance?.supported && !!info.pet?.alive;
  dom.modColorSwatches.replaceChildren();
  for (const entry of entries) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'modifier-color-swatch';
    button.dataset.color = String(entry.value);
    button.style.background = entry.style;
    button.title = entry.name;
    button.setAttribute('aria-label', entry.name);
    button.classList.toggle('selected', String(entry.value) === dom.modColor.value);
    button.disabled = !enabled;
    button.addEventListener('click', () => {
      dom.modColor.value = String(entry.value);
      for (const child of dom.modColorSwatches.children) child.classList.toggle('selected', child === button);
      markModifierAdvancedDirty();
      void renderModifierAppearancePreview();
    });
    dom.modColorSwatches.append(button);
  }
}

function syncModifierDraftUI() {
  const dirty = state.modifierAdvancedDirty;
  if (dom.modAdvancedDirtyHint) dom.modAdvancedDirtyHint.hidden = !dirty;
  if (dom.btnModAdvancedReset) {
    dom.btnModAdvancedReset.disabled = state.modifierBusy || !state.modifierInfo || !dirty;
  }
  if (dirty) {
    for (const control of dom.settingsDialog.querySelectorAll(
      '[data-skip-seconds], #btnModPointsApply, #btnModPointsMax, #btnModItemApply, #btnModFillItems, #btnModAddMissing',
    )) control.disabled = true;
  }
}

function markModifierAdvancedDirty() {
  if (!state.modifierInfo) return;
  if (!state.modifierAdvancedDirty) state.modifierAdvancedDirty = true;
  syncModifierDraftUI();
}

function handleModifierAdvancedEdit(event) {
  if (event.target === dom.modChar) refreshModifierEyeSelect();
  if (event.target === dom.modField) applyModifierFieldMapping();
  markModifierAdvancedDirty();
  if (event.target === dom.modChar || event.target === dom.modEyes || event.target === dom.modColor) {
    void renderModifierAppearancePreview();
  } else if (event.target === dom.modField) {
    void renderModifierAppearancePreview();
  }
}

function renderModifierAdvancedInfo(info, busy) {
  if (!info) {
    dom.modChar.replaceChildren();
    dom.modEyes.replaceChildren();
    dom.modColor.replaceChildren();
    for (const id of ['modAge', 'modHunger', 'modHappy', 'modCleanliness', 'modFuel', 'modMistakes',
      'modMeals', 'modHappyCount', 'modLevel']) {
      dom[id].value = '';
    }
    dom.modSick.checked = false;
    dom.modVitamin.checked = false;
    dom.modClearPoop.checked = false;
    dom.modCells.replaceChildren();
    dom.modField.replaceChildren();
    dom.modField.disabled = true;
    dom.modFieldHelp.textContent = '当前版本没有可切换的区域字段。';
    dom.modBook.replaceChildren();
    dom.modMissions.replaceChildren();
    dom.modPlanetBox.hidden = true;
    clearModifierAppearancePreview();
    dom.modPreviewStatus.textContent = '没有可用的外观数据。';
    dom.modAppearanceHelp.textContent = '没有可用的外观数据。';
    dom.modCellsHelp.textContent = '没有可用的生态区域数据。';
    dom.modBookHelp.textContent = '没有可用的图鉴数据。';
    dom.modMissionsHelp.textContent = '没有可用的任务数据。';
    dom.btnModCareFill.disabled = true;
    dom.btnModBookAll.disabled = true;
    dom.btnModBookLock.disabled = true;
    dom.btnModMissionsAll.disabled = true;
    dom.btnModMissionsReset.disabled = true;
    dom.btnModAdvancedApply.disabled = true;
    return;
  }

  const pet = info.pet || {};
  const characters = Array.isArray(info.characters) ? info.characters : [];
  const appearanceOk = !!(info.appearance?.supported && pet.alive);
  fillModifierCharacterSelect(dom.modChar, characters, pet.characterId, pet.stage);
  fillModifierEyeSelect(dom.modEyes, characters, pet.stage, pet.eyeId, pet.characterId);
  fillModifierColorSelect(dom.modColor, pet.color);
  dom.modChar.disabled = busy || !appearanceOk;
  dom.modEyes.disabled = busy || !appearanceOk;
  dom.modColor.disabled = busy || !appearanceOk;
  dom.modAge.value = pet.alive ? String(pet.age ?? 0) : '';
  dom.modAge.disabled = busy || !pet.alive;
  if (!info.appearance?.supported) {
    dom.modAppearanceHelp.textContent = `当前 ROM 不支持外观重绘：${info.appearance?.reason || '缺少可用的外观重建表'}。角色、眼睛和颜色修改已禁用。`;
  } else if (info.appearance.status === 'patched') {
    dom.modAppearanceHelp.textContent = '外观重建补丁已在当前存档的 Flash 覆盖层中；修改角色/眼睛/颜色后游戏会按新外观重绘。';
  } else if (info.appearance.status === 'stock') {
    dom.modAppearanceHelp.textContent = '当前是原版外观重建代码。应用外观修改时会把 ParaLab 的 54 字节重建补丁写入当前存档的模拟器 Flash 覆盖层（不会写入原始 ROM 文件），并先创建备份。';
  } else {
    dom.modAppearanceHelp.textContent = '检测到未知的外观重建代码；为避免损坏 ROM 外观，外观修改不可用。';
  }

  const careDisabled = busy || !pet.alive;
  for (const [id, value] of [
    ['modHunger', pet.hunger], ['modHappy', pet.happiness], ['modCleanliness', pet.cleanliness],
    ['modFuel', pet.fuel], ['modMistakes', pet.mistakes], ['modMeals', pet.meals],
    ['modHappyCount', pet.happinessCount],
  ]) {
    dom[id].value = pet.alive ? String(value ?? 0) : '';
    dom[id].disabled = careDisabled;
  }
  dom.modSick.checked = !!pet.sick;
  dom.modSick.disabled = careDisabled;
  dom.modVitamin.checked = !!pet.vitamin;
  dom.modVitamin.disabled = careDisabled;
  dom.modClearPoop.checked = false;
  dom.modClearPoop.disabled = careDisabled;
  dom.btnModCareFill.disabled = careDisabled;
  dom.modLevel.value = String(pet.level ?? 0);
  dom.modLevel.disabled = busy;

  if (info.field?.names?.length) {
    dom.modField.replaceChildren(...info.field.names.map((name, index) => new Option(name, String(index))));
    dom.modField.value = String(info.field.value);
    dom.modField.disabled = busy || !info.field.supported || !pet.alive;
    dom.modFieldHelp.textContent = modifierFieldHelp(info);
  } else {
    dom.modField.replaceChildren();
    dom.modField.disabled = true;
    dom.modFieldHelp.textContent = '当前版本没有可切换的区域字段。';
  }

  dom.modCells.replaceChildren();
  if (info.cells && Array.isArray(info.cells.counts)) {
    for (const cell of info.cells.counts) {
      const label = document.createElement('label');
      label.className = 'modifier-field';
      label.textContent = `${info.cells.names?.[info.cells.ids.indexOf(cell.id)] || `生态 ${cell.id}`}（${cell.id}）`;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.max = '11';
      input.step = '1';
      input.inputMode = 'numeric';
      input.dataset.cellId = String(cell.id);
      input.value = String(cell.count);
      input.disabled = busy;
      label.append(input);
      dom.modCells.append(label);
    }
    const names = info.cells.names?.join(' / ') || '';
    dom.modCellsHelp.textContent = info.sixField
      ? `当前检测到六区域补丁标记（${names}）；field DNA/Cell 数量总和不能超过 11。`
      : `当前 ROM 提供 ${info.cells.ids.length} 个基因/Cell 区域：${names}；数量总和不能超过 11。Land/Water/Sky 六区域切换需要六区域 ROM 合并补丁和其他来源固件。`;
  } else {
    dom.modCellsHelp.textContent = '当前存档没有可识别的生态区域列表。';
  }

  if (info.family === 'neon' && info.planet !== null && info.planet !== undefined) {
    dom.modPlanetBox.hidden = false;
    dom.modPlanet.replaceChildren(
      new Option('Cosmic Planet', '0'),
      new Option('New Tamagotchi Planet', '1'),
      new Option('Tamagotchi Planet', '2'),
    );
    dom.modPlanet.value = String(info.planet);
    dom.modPlanet.disabled = busy;
    for (let index = 0; index < 3; index++) {
      const box = dom[`modPlanetAccess${index}`];
      box.checked = !!(info.planets & (1 << index));
      box.disabled = busy;
    }
  } else {
    dom.modPlanetBox.hidden = true;
  }

  dom.modBook.replaceChildren();
  if (info.book?.supported && Array.isArray(info.book.entries)) {
    const unlocked = info.book.entries.filter((entry) => entry.unlocked).length;
    dom.modBookHelp.textContent = `从 ROM 读取 ${info.book.entries.length} 个 Tama File 条目；当前已解锁 ${unlocked} 个。修改会让角色在游戏中进入图鉴。`;
    const fragment = document.createDocumentFragment();
    for (const field of info.book.fields || []) {
      const group = document.createElement('div');
      group.className = 'modifier-book-group';
      const heading = document.createElement('h4');
      const count = info.book.entries.filter((entry) => entry.field === field.index && entry.unlocked).length;
      heading.textContent = `${field.title}  `;
      const small = document.createElement('small');
      small.textContent = `${count}/${info.book.entries.filter((entry) => entry.field === field.index).length}`;
      heading.append(small);
      const grid = document.createElement('div');
      grid.className = 'modifier-book-grid';
      for (const entry of info.book.entries.filter((item) => item.field === field.index)) {
        const label = document.createElement('label');
        label.className = 'modifier-check modifier-book-entry';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.bookBit = String(entry.bit);
        input.checked = !!entry.unlocked;
        input.disabled = busy;
        const thumb = document.createElement('canvas');
        thumb.className = 'modifier-book-thumb';
        thumb.width = 32;
        thumb.height = 32;
        const text = document.createElement('span');
        text.textContent = `${entry.name} #${entry.id}`;
        label.append(input, thumb, text);
        renderThumbnail(thumb, entry.id).catch(() => {});
        grid.append(label);
      }
      group.append(heading, grid);
      fragment.append(group);
    }
    dom.modBook.append(fragment);
    dom.btnModBookAll.disabled = busy;
    dom.btnModBookLock.disabled = busy;
  } else {
    dom.modBookHelp.textContent = '当前 ROM/版本没有可识别的 Tama File 图鉴布局；图鉴修改已停用。';
    dom.btnModBookAll.disabled = true;
    dom.btnModBookLock.disabled = true;
  }

  dom.modMissions.replaceChildren();
  if (Array.isArray(info.missions) && info.missions.length) {
    const done = info.missions.filter((mission) => mission.complete).length;
    dom.modMissionsHelp.textContent = `共 ${info.missions.length} 项任务，当前完成 ${done} 项；勾选会同时调整任务计数器和完成标记。`;
    for (const mission of info.missions) {
      const label = document.createElement('label');
      label.className = 'modifier-check';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.missionIndex = String(mission.index);
      input.checked = !!mission.complete;
      input.disabled = busy;
      const text = document.createElement('span');
      text.textContent = `${mission.nameZh || mission.name}（${mission.value}/${mission.target}）`;
      label.append(input, text);
      dom.modMissions.append(label);
    }
    dom.btnModMissionsAll.disabled = busy;
    dom.btnModMissionsReset.disabled = busy;
  } else {
    dom.modMissionsHelp.textContent = '当前版本的任务使用 Neon 独立进度结构，暂不支持直接修改。';
    dom.btnModMissionsAll.disabled = true;
    dom.btnModMissionsReset.disabled = true;
  }
  void renderModifierColorSwatches(info);
  void renderModifierAppearancePreview();
  dom.btnModAdvancedApply.disabled = busy;
  syncModifierDraftUI();
}

function renderModifierInfo() {
  const info = state.modifierInfo;
  const busy = state.modifierBusy;
  const controls = dom.settingsDialog.querySelectorAll('button, input, select');
  for (const control of controls) {
    if (control.hasAttribute('data-close')) continue;
    control.disabled = busy || !info;
  }
  if (!info) {
    dom.modifierStatus.textContent = busy ? '正在读取存档和 ROM 道具目录…' : '没有读取到修改器数据';
    dom.modPoints.textContent = '—';
    dom.modPointsInput.value = '';
    dom.modItemSummary.textContent = '—';
    dom.modItemSelect.innerHTML = '';
    dom.modItemCountInput.value = '';
    dom.modPet.textContent = '—';
    dom.btnModAddMissing.textContent = '添加全部缺失普通道具';
    dom.modCatalogHelp.textContent = '道具名称从你自己的 ROM 扫描得到，不随网站发布；添加缺失道具会跳过游戏的固定道具。';
    state.modifierAdvancedDirty = false;
    renderModifierAdvancedInfo(null, busy);
    syncModifierDraftUI();
    return;
  }
  const address = Number.isInteger(info.settingsAddress) ? `0x${info.settingsAddress.toString(16)}` : '—';
  dom.modifierStatus.textContent = `${info.editionName || '未知版本'} · ${info.familyName || info.family || '—'} · 设置页 ${address}`;
  dom.modPoints.textContent = formatNumber(info.points);
  dom.modPointsInput.value = String(info.points);
  const items = Array.isArray(info.items) ? info.items : [];
  const catalog = Array.isArray(info.catalog) ? info.catalog : [];
  const held = new Set(items.map((item) => item.id));
  const missing = catalog.filter((entry) => !entry.fixed && !held.has(entry.id));
  const totalCount = items.reduce((sum, item) => sum + item.count, 0);
  dom.modItemSummary.textContent = items.length
    ? `${items.length} 种 · 共 ${formatNumber(totalCount)} 个`
    : '没有道具';
  const previousSlot = dom.modItemSelect.value;
  dom.modItemSelect.innerHTML = '';
  if (items.length) {
    for (const item of items) {
      dom.modItemSelect.add(new Option(
        `#${item.id} ${modifierItemName(info, item.id)} · 数量 ${item.count}`,
        String(item.slot),
      ));
    }
    if (previousSlot && items.some((item) => String(item.slot) === previousSlot)) {
      dom.modItemSelect.value = previousSlot;
    } else {
      dom.modItemSelect.value = String(items[0].slot);
    }
    const selected = items.find((item) => String(item.slot) === dom.modItemSelect.value) || items[0];
    dom.modItemCountInput.value = String(selected.count);
  } else {
    dom.modItemSelect.add(new Option('没有可修改的道具', ''));
    dom.modItemSelect.value = '';
    dom.modItemCountInput.value = '';
  }
  const pet = info.pet || {};
  dom.modPet.textContent =
    `${pet.alive ? '存活' : '无宠物'} · 角色 ${pet.characterId ?? '—'}${pet.characterName ? ` ${pet.characterName}` : ''} · ` +
    `眼睛 ${pet.eyeId ?? '—'}${pet.eyeName ? ` ${pet.eyeName}` : ''} · 阶段 ${pet.stage ?? '—'} · ` +
    `区域 ${info.field?.name || '—'} · 等级 ${pet.level ?? '—'} · 年龄 ${pet.age ?? '—'} 天 · ` +
    `饱食 ${pet.hunger ?? '—'} · 快乐 ${pet.happiness ?? '—'} · ${pet.sick ? '生病' : '健康'}`;
  dom.btnModAddMissing.textContent = missing.length
    ? `添加全部缺失普通道具（${missing.length}）`
    : '添加全部缺失普通道具';
  dom.modCatalogHelp.textContent = catalog.length
    ? `道具名称从你自己的 ROM 扫描得到（${catalog.length} 种），不随网站发布；添加缺失道具会跳过固定道具。`
    : '未能从 ROM 扫描到道具目录；仍可按游戏内道具 ID 修改现有道具数量，但不能显示名称或添加缺失道具。';
  renderModifierAdvancedInfo(info, busy);
  if (busy) {
    syncModifierDraftUI();
    return;
  }
  dom.btnModItemApply.disabled = !items.length;
  dom.btnModFillItems.disabled = !items.length || items.every((item) => item.count === 15);
  dom.btnModAddMissing.disabled = !missing.length;
  dom.modItemSelect.disabled = !items.length;
  dom.modItemCountInput.disabled = !items.length;
  syncModifierDraftUI();
}

async function refreshModifierInfo() {
  if (!state.ready) return;
  state.modifierBusy = true;
  dom.modifierError.hidden = true;
  renderModifierInfo();
  dom.modifierStatus.textContent = '正在读取存档和 ROM 道具目录…';
  try {
    const info = await requestWorkerModifier({ type: 'modifier-info', catalog: true });
    state.modifierInfo = info;
    state.modifierBusy = false;
    renderModifierInfo();
  } catch (error) {
    state.modifierInfo = null;
    state.modifierBusy = false;
    renderModifierInfo();
    showModifierError(error);
  }
}

async function openModifierDialog() {
  if (!state.ready) return;
  releaseAllInputs();
  state.modifierInfo = null;
  state.modifierBusy = true;
  state.modifierAdvancedDirty = false;
  dom.modifierError.hidden = true;
  renderModifierInfo();
  await refreshModifierInfo();
}

function selectedModifierItem() {
  const info = state.modifierInfo;
  if (!info || !Array.isArray(info.items)) return null;
  const slot = Number(dom.modItemSelect.value);
  return info.items.find((item) => item.slot === slot) || null;
}

async function createModifierBackup() {
  const current = activeSlot();
  if (!current || !current.data) throw new Error('当前存档没有可备份的内容');
  const name = uniqueSaveName(`修改前备份 ${formatDate(Date.now())}`);
  const copy = await createSaveRecord(
    current.romId, name, current.data.slice(0), current.savedAt || Date.now(),
    { guestSeconds: current.guestSeconds },
  );
  renderSaveList();
  renderCurrentCard();
  return copy;
}

async function applyModifierAction(action, params, confirmationText) {
  if (!state.ready || state.modifierBusy || !state.modifierInfo) return;
  if (state.modifierAdvancedDirty) {
    showToast('请先应用或放弃高级表单中的修改', 3000);
    return;
  }
  const ok = await askConfirm(
    '应用修改',
    `${confirmationText}\n\n将先自动保存并创建一个“修改前备份”存档；写入后游戏会按新存档重新载入。`,
    '应用',
  );
  if (!ok) return;
  state.modifierBusy = true;
  dom.modifierError.hidden = true;
  renderModifierInfo();
  dom.modifierStatus.textContent = action === 'time'
    ? '正在推进游戏时间并重新载入…'
    : '正在写入存档并重新载入…';
  try {
    await enqueueSave();
    const backup = await createModifierBackup();
    const info = await requestWorkerModifier({ type: 'modifier-apply', action, ...params });
    state.modifierInfo = info;
    state.modifierBusy = false;
    if (info && info.applied) {
      await enqueueSave();
      state.stats = null;
      state.measuredSpeed = null;
      clearCanvas();
      showWakeHint();
      showToast(`已应用：${info.applied}。备份：${backup.name}`, 5200);
    } else {
      showToast('没有变化；当前值已经相同', 3600);
    }
    renderModifierInfo();
  } catch (error) {
    state.modifierBusy = false;
    state.modifierAdvancedDirty = false;
    renderModifierInfo();
    showModifierError(error);
    showToast(`修改失败：${error && error.message ? error.message : error}`, 5000);
  }
}

async function requestModifierPoints(value) {
  const info = state.modifierInfo;
  if (!info) return;
  if (!Number.isInteger(value) || value < 0 || value > 99999) {
    showModifierError(new Error('金币必须是 0–99,999 的整数'));
    return;
  }
  if (value === info.points) {
    showToast('金币已经是这个数量', 3000);
    return;
  }
  await applyModifierAction(
    'points', { points: value },
    `将金币从 ${formatNumber(info.points)} 改为 ${formatNumber(value)}。`,
  );
}

async function requestModifierItemCount() {
  const info = state.modifierInfo;
  const item = selectedModifierItem();
  if (!info || !item) return;
  const rawCount = dom.modItemCountInput.value;
  if (rawCount.trim() === '') {
    showModifierError(new Error('请输入道具数量'));
    return;
  }
  const count = Number(rawCount);
  if (!Number.isInteger(count) || count < 0 || count > 15) {
    showModifierError(new Error('道具数量必须是 0–15 的整数'));
    return;
  }
  if (count === item.count) {
    showToast('这个道具已经是该数量', 3000);
    return;
  }
  await applyModifierAction(
    'item-count', { slot: item.slot, count },
    `将道具 #${item.id} ${modifierItemName(info, item.id)} 的数量从 ${item.count} 改为 ${count}。`,
  );
}

async function requestModifierFillItems() {
  const info = state.modifierInfo;
  if (!info || !info.items || !info.items.length) return;
  if (info.items.every((item) => item.count === 15)) {
    showToast('所有已有道具已经是 15', 3000);
    return;
  }
  await applyModifierAction(
    'items-fill', {},
    `将当前 ${info.items.length} 种已有道具的数量全部补满到 15。`,
  );
}

async function requestModifierAddMissing() {
  const info = state.modifierInfo;
  const missing = modifierMissingCatalogItems(info);
  if (!missing.length) {
    showToast('没有可添加的缺失普通道具', 3000);
    return;
  }
  const examples = missing.slice(0, 5).map((entry) => `${entry.name}（${entry.id}）`).join('、');
  const more = missing.length > 5 ? ` 等 ${missing.length} 种` : '';
  await applyModifierAction(
    'items-add', {},
    `将从 ROM 道具目录添加 ${missing.length} 种缺失的普通道具（每种 1 个）：${examples}${more}。`,
  );
}

async function requestModifierTimeSkip(seconds) {
  const label = seconds % 86400 === 0 ? `${seconds / 86400} 天` : `${seconds / 3600} 小时`;
  await applyModifierAction(
    'time', { seconds },
    `将游戏时间向前推进 ${label}。`,
  );
}

function modifierIntegerFromInput(input, min, max, label) {
  const raw = String(input.value ?? '').trim();
  if (raw === '') throw new Error(`${label}不能为空`);
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label}必须是 ${min}–${max} 的整数`);
  }
  return value;
}

function modifierCharacterName(info, id) {
  const entry = Array.isArray(info?.characters) ? info.characters.find((character) => character.id === id) : null;
  return entry ? `${entry.name}（#${id}）` : `#${id}`;
}

function readModifierAdvancedForm() {
  const info = state.modifierInfo;
  if (!info) throw new Error('修改器数据尚未就绪');
  const pet = info.pet || {};
  const changes = {};
  const labels = [];
  let appearance = null;

  const pointsRaw = dom.modPointsInput.value.trim();
  if (pointsRaw !== '') {
    const points = Number(pointsRaw);
    if (!Number.isInteger(points) || points < 0 || points > 99999) {
      throw new Error('金币必须是 0–99,999 的整数');
    }
    if (points !== info.points) {
      changes.points = points;
      labels.push(`金币 ${formatNumber(info.points)} → ${formatNumber(points)}`);
    }
  }
  const item = selectedModifierItem();
  if (item) {
    const raw = dom.modItemCountInput.value.trim();
    if (raw !== '') {
      const count = Number(raw);
      if (!Number.isInteger(count) || count < 0 || count > 15) throw new Error('道具数量必须是 0–15 的整数');
      if (count !== item.count) {
        changes.items = [[item.slot, count]];
        labels.push(`道具 #${item.id} ${modifierItemName(info, item.id)} ${item.count} → ${count}`);
      }
    }
  }

  if (pet.alive) {
    const body = parseModifierCharacterValue(dom.modChar.value);
    const eyes = parseModifierCharacterValue(dom.modEyes.value);
    if (!body || !eyes) throw new Error('请选择有效的角色和眼睛');
    const color = Number(dom.modColor.value);
    if (!Number.isInteger(color) || (color !== 31 && (color < 0 || color > 15))) {
      throw new Error('请选择有效的身体颜色');
    }
    const appearanceChanged = body.id !== pet.characterId || body.stage !== pet.stage ||
      eyes.id !== pet.eyeId || color !== pet.color;
    if (appearanceChanged) {
      if (!info.appearance?.supported) {
        throw new Error(info.appearance?.reason || '当前 ROM 不支持外观重建');
      }
      if (eyes.stage !== body.stage) throw new Error('眼睛必须和角色属于同一成长阶段');
      const known = (id) => info.characters?.some((character) => character.id === id && character.stage === body.stage);
      if ((body.id !== pet.characterId || body.stage !== pet.stage) && !known(body.id)) {
        throw new Error('所选角色不在当前 ROM 的角色表中');
      }
      if ((eyes.id !== pet.eyeId || body.stage !== pet.stage) && !known(eyes.id)) {
        throw new Error('所选眼睛不在当前 ROM 的角色表中');
      }
      appearance = { body: body.id, eyes: eyes.id, stage: body.stage, color };
      if (body.id !== pet.characterId || body.stage !== pet.stage) {
        labels.push(`角色 ${pet.characterName || '#' + pet.characterId} → ${modifierCharacterName(info, body.id)}（阶段 ${body.stage}）`);
      }
      if (eyes.id !== pet.eyeId) labels.push(`眼睛 ${pet.eyeName || '#' + pet.eyeId} → ${modifierCharacterName(info, eyes.id)}`);
      if (color !== pet.color) labels.push(`颜色 ${pet.color} → ${color === 31 ? '默认' : color}`);
    }

    const age = modifierIntegerFromInput(dom.modAge, 0, 999, '年龄');
    if (age !== pet.age) { changes.age = age; labels.push(`年龄 ${pet.age} → ${age} 天`); }
    const hunger = modifierIntegerFromInput(dom.modHunger, 0, 6, '饱腹度');
    if (hunger !== pet.hunger) { changes.hunger = hunger; labels.push(`饱腹度 ${pet.hunger} → ${hunger}`); }
    const happiness = modifierIntegerFromInput(dom.modHappy, 0, 20, '幸福度');
    if (happiness !== pet.happiness) { changes.happiness = happiness; labels.push(`幸福度 ${pet.happiness} → ${happiness}`); }
    const cleanliness = modifierIntegerFromInput(dom.modCleanliness, 0, 3, '清洁度');
    if (cleanliness !== pet.cleanliness) { changes.cleanliness = cleanliness; labels.push(`清洁度 ${pet.cleanliness} → ${cleanliness}`); }
    const fuel = modifierIntegerFromInput(dom.modFuel, 0, 60, '燃料');
    if (fuel !== pet.fuel) { changes.fuel = fuel; labels.push(`燃料 ${pet.fuel} → ${fuel}`); }
    const mistakes = modifierIntegerFromInput(dom.modMistakes, 0, 255, '失误次数');
    if (mistakes !== pet.mistakes) { changes.mistakes = mistakes; labels.push(`失误 ${pet.mistakes} → ${mistakes}`); }
    const meals = modifierIntegerFromInput(dom.modMeals, 0, 99, '喂食次数');
    if (meals !== pet.meals) { changes.meals = meals; labels.push(`喂食 ${pet.meals} → ${meals}`); }
    const happyCount = modifierIntegerFromInput(dom.modHappyCount, 0, 99, '照顾次数');
    if (happyCount !== pet.happinessCount) { changes.happinessCount = happyCount; labels.push(`照顾 ${pet.happinessCount} → ${happyCount}`); }
    if (dom.modSick.checked !== !!pet.sick) {
      changes.sick = dom.modSick.checked;
      labels.push(dom.modSick.checked ? '设为生病' : '治愈');
    }
    if (dom.modVitamin.checked !== !!pet.vitamin) {
      changes.vitamin = dom.modVitamin.checked;
      labels.push(dom.modVitamin.checked ? '服用维生素' : '移除维生素状态');
    }
    if (dom.modClearPoop.checked) { changes.clearPoop = true; labels.push('清除便便和事件'); }
  }

  let fieldChanged = false;
  if (info.field?.supported && pet.alive) {
    const fieldValue = Number(dom.modField.value);
    if (!Number.isInteger(fieldValue) || fieldValue < 0 || fieldValue >= info.field.names.length) {
      throw new Error('请选择有效的当前区域');
    }
    if (fieldValue !== info.field.value) {
      fieldChanged = true;
      changes.field = fieldValue;
      labels.push(`当前区域 ${info.field.name} → ${info.field.names[fieldValue]}`);
    }
  }

  const level = modifierIntegerFromInput(dom.modLevel, 0, 10, '等级');
  if (level !== pet.level) { changes.level = level; labels.push(`等级 ${pet.level} → ${level}`); }

  if (info.cells && Array.isArray(info.cells.counts)) {
    let changed = false;
    const counts = [];
    for (const cell of info.cells.counts) {
      const input = dom.modCells.querySelector(`input[data-cell-id="${cell.id}"]`);
      if (!input) continue;
      const value = modifierIntegerFromInput(input, 0, 11, `${info.cells.names?.[info.cells.ids.indexOf(cell.id)] || '生态区域'}数量`);
      counts.push([cell.id, value]);
      if (value !== cell.count) changed = true;
    }
    if (changed) {
      changes.cells = counts;
      const allZero = counts.every(([, value]) => value === 0);
      labels.push(fieldChanged && allZero ? 'field DNA/Cell 清空' : '生态区域数量');
    }
  }

  if (info.family === 'neon' && info.planet !== null && info.planet !== undefined) {
    const planet = Number(dom.modPlanet.value);
    let planets = 0;
    for (let index = 0; index < 3; index++) {
      if (dom[`modPlanetAccess${index}`].checked) planets |= 1 << index;
    }
    if (planet !== info.planet || planets !== info.planets) {
      changes.planet = planet;
      changes.planets = planets;
      labels.push('Neon 星球与访问权限');
    }
  }

  if (state.modifierInfo.missions?.length) {
    const completed = [];
    const reset = [];
    for (const mission of info.missions) {
      const input = dom.modMissions.querySelector(`input[data-mission-index="${mission.index}"]`);
      if (!input || input.checked === mission.complete) continue;
      (input.checked ? completed : reset).push([mission.index, input.checked]);
    }
    if (completed.length || reset.length) {
      changes.missions = [...completed, ...reset];
      const parts = [];
      if (completed.length) parts.push(`完成 ${completed.length} 项`);
      if (reset.length) parts.push(`重置 ${reset.length} 项`);
      labels.push(`任务：${parts.join('、')}`);
    }
  }

  if (info.book?.supported && info.book.entries?.length) {
    const unlock = [];
    const lock = [];
    for (const entry of info.book.entries) {
      const input = dom.modBook.querySelector(`input[data-book-bit="${entry.bit}"]`);
      if (!input || input.checked === entry.unlocked) continue;
      (input.checked ? unlock : lock).push([entry.bit, input.checked]);
    }
    if (unlock.length || lock.length) {
      changes.book = [...unlock, ...lock];
      const parts = [];
      if (unlock.length) parts.push(`解锁 ${unlock.length}`);
      if (lock.length) parts.push(`锁定 ${lock.length}`);
      labels.push(`图鉴：${parts.join('、')}`);
    }
  }

  return { changes, appearance, labels };
}

async function applyModifierAdvanced() {
  if (!state.ready || state.modifierBusy || !state.modifierInfo) return;
  let draft;
  try {
    draft = readModifierAdvancedForm();
  } catch (error) {
    showModifierError(error);
    return;
  }
  const { changes, appearance, labels } = draft;
  if (!Object.keys(changes).length && !appearance) {
    showToast('没有修改', 3000);
    return;
  }
  const summary = labels.length ? labels.join('；') : '应用高级修改';
  const ok = await askConfirm(
    '应用高级修改',
    `${summary}。\n\n将先自动保存并创建“修改前备份”存档；写入后游戏会按新存档重新载入。`,
    '应用',
  );
  if (!ok) return;
  state.modifierBusy = true;
  dom.modifierError.hidden = true;
  renderModifierInfo();
  dom.modifierStatus.textContent = appearance
    ? '正在安装外观重建补丁、更新宠物并重新载入…'
    : '正在写入高级存档字段并重新载入…';
  try {
    await enqueueSave();
    const backup = await createModifierBackup();
    const info = await requestWorkerModifier({
      type: 'modifier-apply-advanced', changes, appearance,
    }, 120000);
    state.modifierInfo = info;
    state.modifierBusy = false;
    state.modifierAdvancedDirty = false;
    if (info && info.applied) {
      await enqueueSave();
      state.stats = null;
      state.measuredSpeed = null;
      clearCanvas();
      showWakeHint();
      showToast(`已应用：${info.applied}。备份：${backup.name}`, 5200);
    } else {
      showToast('没有变化；当前值已经相同', 3600);
    }
    renderModifierInfo();
  } catch (error) {
    state.modifierBusy = false;
    state.modifierAdvancedDirty = false;
    renderModifierInfo();
    showModifierError(error);
    showToast(`修改失败：${error && error.message ? error.message : error}`, 5000);
  }
}

async function resetModifierAdvanced() {
  if (state.modifierBusy) return;
  if (state.modifierAdvancedDirty) {
    const ok = await askConfirm(
      '放弃高级修改',
      '表单中尚未应用的修改会被丢弃；已经保存的存档不会改变。',
      '放弃',
    );
    if (!ok) return;
  }
  state.modifierAdvancedDirty = false;
  dom.modifierError.hidden = true;
  renderModifierInfo();
}

function savePayloadFromBuffer(buffer, name, savedAt, guestSeconds) {
  return {
    format: 'paradise-web-save',
    version: 1,
    romId: state.romMeta.id,
    flashIdentity: state.romMeta.flashIdentity,
    name,
    savedAt: savedAt || Date.now(),
    guestSeconds: guestSeconds ?? null,
    encoding: 'base64',
    save: bufferToBase64(buffer),
  };
}

async function exportSlot(slot) {
  try {
    let record = slot;
    if (slot.id === state.activeSlotId && state.ready) {
      record = await enqueueSave();
    }
    if (!record || !record.data) throw new Error('该存档还没有写入内容');
    const payload = savePayloadFromBuffer(record.data, record.name, record.savedAt || record.updatedAt, record.guestSeconds);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFileName(record.name)}-${new Date().toISOString().slice(0, 10)}.paradise-save.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('正在下载存档文件');
  } catch (error) {
    showToast(`导出失败：${error.message || error}`, 3800);
  }
}

async function importSaveFile(file) {
  if (!state.romMeta) throw new Error('请先导入 ROM');
  const text = await file.text();
  let payload;
  try { payload = JSON.parse(text); } catch (_) { throw new Error('不是有效的存档 JSON 文件'); }
  if (!payload || payload.format !== 'paradise-web-save' || payload.version !== 1) {
    throw new Error('存档文件格式不受支持');
  }
  if (payload.romId && payload.romId !== state.romMeta.id) {
    throw new Error('这个存档属于另一个 ROM');
  }
  if (payload.flashIdentity != null && Number(payload.flashIdentity) !== state.romMeta.flashIdentity) {
    throw new Error('这个存档的 Flash 校验与当前 ROM 不匹配');
  }
  if (typeof payload.save !== 'string') throw new Error('存档文件缺少保存数据');
  const buffer = base64ToBuffer(payload.save);
  validateSaveBuffer(buffer);
  const name = uniqueSaveName(typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 32) : '导入的存档');
  const record = await createSaveRecord(state.romMeta.id, name, buffer, Number(payload.savedAt) || Date.now(), {
    guestSeconds: Number.isFinite(payload.guestSeconds) ? payload.guestSeconds : null,
  });
  record.updatedAt = Number(payload.savedAt) || Date.now();
  await putSave(record);
  renderSaveList();
  renderCurrentCard();
  showToast(`已导入存档“${name}”`);
}

function validateSaveBuffer(buffer) {
  if (!buffer || buffer.byteLength < 32 || buffer.byteLength > 1024 * 1024) throw new Error('存档数据大小异常');
  const bytes = new Uint8Array(buffer);
  if (new TextDecoder().decode(bytes.subarray(0, 8)) !== 'H717SAV1') throw new Error('不是有效的 H717 存档');
  const view = new DataView(buffer);
  if (view.getUint32(24, true) !== bytes.byteLength) throw new Error('存档长度字段与文件不符');
  if (state.romMeta && state.romMeta.flashIdentity != null && view.getUint32(8, true) !== state.romMeta.flashIdentity) {
    throw new Error('存档的 Flash 校验与当前 ROM 不匹配');
  }
}

// ---------------------------------------------------------------------------
// ROM import / session restore
// ---------------------------------------------------------------------------

function resetImportUi(firstRun) {
  state.selectedFile = null;
  state.selectedFileKind = null;
  dom.romFile.value = '';
  dom.importError.hidden = true;
  dom.importError.textContent = '';
  dom.btnImportStart.disabled = true;
  dom.romDrop.classList.remove('has-file', 'dragging');
  dom.romDropTitle.textContent = '选择或拖入 ROM 文件';
  dom.romDropSub.textContent = '支持 16 MiB .bin / .rom，也支持已准备的 .h717rom 包';
  dom.importTitle.textContent = firstRun ? '导入你的 ROM' : '更换 ROM';
  dom.importIntro.textContent = firstRun
    ? '请选择从你自己实体机读出的 16 MiB Flash 备份。文件只在这台设备的浏览器中读取，不会上传。'
    : '选择另一个你自己的 ROM。现有 ROM 的存档不会被删除，只会切换当前卡带。';
  dom.btnImportCancel.hidden = firstRun;
  const close = dom.importDialog.querySelector('.modal-close');
  if (close) close.hidden = firstRun;
  if (dom.keyRow) dom.keyRow.hidden = false;
  dom.romKey.value = '';
  state.importFirstRun = firstRun;
}

function openImportDialog(firstRun = false) {
  resetImportUi(firstRun);
  if (!dom.importDialog.open) dom.importDialog.showModal();
  setTimeout(() => dom.romDrop.focus(), 30);
}

function showImportError(message) {
  dom.importError.textContent = message;
  dom.importError.hidden = false;
}

async function detectSelectedFile(file) {
  if (!file) return;
  state.selectedFile = file;
  state.selectedFileKind = null;
  dom.importError.hidden = true;
  dom.btnImportStart.disabled = true;
  dom.romDrop.classList.remove('has-file');
  dom.romDropTitle.textContent = '正在检查文件…';
  dom.romDropSub.textContent = file.name;
  try {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const magic = new TextDecoder().decode(head);
    if (magic === 'H717ROM1') {
      state.selectedFileKind = 'package';
      dom.romDropTitle.textContent = '已选择 H717ROM 包';
      dom.romDropSub.textContent = `${file.name} · ${formatBytes(file.size)}`;
      if (dom.keyRow) dom.keyRow.hidden = true;
      dom.romDrop.classList.add('has-file');
      dom.btnImportStart.disabled = false;
    } else if (file.size === 16 * 1024 * 1024) {
      state.selectedFileKind = 'raw';
      dom.romDropTitle.textContent = '已选择原始 Flash';
      dom.romDropSub.textContent = `${file.name} · ${formatBytes(file.size)}`;
      if (dom.keyRow) dom.keyRow.hidden = false;
      dom.romDrop.classList.add('has-file');
      dom.btnImportStart.disabled = false;
      dom.romKey.focus();
    } else {
      dom.romDropTitle.textContent = '文件不符合要求';
      dom.romDropSub.textContent = '需要 16 MiB 的原始 Flash，或 H717ROM 包';
      showImportError('这个文件不是 16 MiB 的 Flash 备份，也不是 H717ROM 包。');
    }
  } catch (error) {
    dom.romDropTitle.textContent = '无法读取文件';
    dom.romDropSub.textContent = '请重新选择';
    showImportError(`读取文件失败：${error.message || error}`);
  }
}

function normalizeDeviceKey(input) {
  let key = String(input || '').trim().replace(/^0x/i, '').replace(/[\s:]/g, '').toUpperCase();
  if (!/^[0-9A-F]{8}$/.test(key)) return null;
  return key;
}

let prepareWasmPromise = null;
async function getPrepareWasm() {
  if (!prepareWasmPromise) {
    prepareWasmPromise = import('./pkg/paradise_wasm.js').then(async (module) => {
      await module.default();
      return module.prepare_raw_dump;
    });
  }
  return prepareWasmPromise;
}

async function preparePackageFromFile(file, kind, key) {
  if (kind === 'package') {
    const buffer = await file.arrayBuffer();
    const header = headerFromBytes(buffer);
    if (!header) throw new Error('H717ROM 包头校验失败');
    return { buffer, header };
  }
  if (file.size !== 16 * 1024 * 1024) throw new Error('原始 Flash 必须正好是 16 MiB');
  if (!key) throw new Error('请输入 8 位十六进制设备密钥');
  const raw = await file.arrayBuffer();
  setBusy(true, '正在解密并准备 ROM（只需一次）…');
  await yieldToPaint();
  const prepare = await getPrepareWasm();
  let result;
  try {
    result = prepare(new Uint8Array(raw), parseInt(key, 16));
  } catch (error) {
    throw new Error(`解密失败：${error && error.message ? error.message : (error || '设备密钥可能不正确')}`);
  }
  const buffer = result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength);
  const header = headerFromBytes(buffer);
  if (!header) throw new Error('转换出的 H717ROM 包头无效');
  return { buffer, header };
}

async function importRomFromSelection() {
  const file = state.selectedFile;
  const kind = state.selectedFileKind;
  if (!file || !kind) {
    showImportError('请先选择 ROM 文件');
    return;
  }
  dom.importError.hidden = true;
  dom.btnImportStart.disabled = true;
  let key = null;
  if (kind === 'raw') {
    key = normalizeDeviceKey(dom.romKey.value);
    if (!key) {
      showImportError('请输入 8 位十六进制设备密钥，例如 1A2B3C4D。');
      dom.btnImportStart.disabled = false;
      dom.romKey.focus();
      return;
    }
  }

  try {
    if (state.ready) await enqueueSave();
    setBusy(true, kind === 'raw' ? '正在读取 ROM…' : '正在导入 ROM…');
    if (kind === 'raw') {
      await yieldToPaint();
    }
    const { buffer, header } = await preparePackageFromFile(file, kind, key);
    const romId = `rom-${header.flashIdentity.toString(16).padStart(8, '0')}`;
    let romRecord = await getRom(romId);
    let createdRecord = false;
    if (!romRecord) {
      const source = kind === 'raw' ? 'raw' : 'package';
      romRecord = {
        id: romId,
        name: file.name,
        size: file.size,
        packageSize: buffer.byteLength,
        source,
        createdAt: Date.now(),
        flashIdentity: header.flashIdentity,
        bytes: buffer,
      };
      await putRom(romRecord);
      createdRecord = true;
      await requestPersistence();
    }

    if (state.romMeta && state.romMeta.id === romId) {
      setBusy(false);
      dom.importDialog.close();
      showToast('当前已经载入这个 ROM');
      renderAll();
      return;
    }

    const existingSaves = await listSaves(romId);
    let romSaves = existingSaves;
    let chosen = null;
    if (romSaves.length) {
      if (state.settings.romId === romId && state.settings.slotId) {
        chosen = romSaves.find((s) => s.id === state.settings.slotId) || null;
      }
      if (!chosen) chosen = [...romSaves].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    } else {
      chosen = await createSaveRecord(romId, uniqueSaveName('我的拓麻歌子'), null);
      romSaves = [chosen];
    }

    state.romMeta = metadataFromRecord(romRecord);
    state.saves = romSaves;
    state.activeSlotId = chosen.id;
    state.settings.romId = romId;
    state.settings.slotId = chosen.id;
    saveSettings();
    renderAll();
    dom.importDialog.close();
    dom.romKey.value = '';
    resetImportUi(false);
    await startWorker(romRecord, chosen);
    if (state.stopped) state.stopped = false;
    showToast(kind === 'raw' ? 'ROM 已解密并在本机载入' : 'ROM 已在本机载入');
    renderAll();
  } catch (error) {
    setBusy(false);
    const message = error && error.message ? error.message : String(error || '导入失败');
    showImportError(message);
    showToast(`导入失败：${message}`, 4200);
    console.error('ROM import failed:', error);
  } finally {
    setBusy(false);
    if (dom.btnImportStart) dom.btnImportStart.disabled = false;
  }
}

async function restoreSession() {
  const rid = state.settings.romId;
  if (!rid) return null;
  const rom = await getRom(rid);
  if (!rom) {
    state.settings.romId = null;
    state.settings.slotId = null;
    saveSettings();
    return null;
  }
  state.romMeta = metadataFromRecord(rom);
  let saves = await listSaves(rid);
  if (!saves.length) {
    const slot = await createSaveRecord(rid, uniqueSaveName('我的拓麻歌子'), null);
    saves = [slot];
  }
  let chosen = saves.find((s) => s.id === state.settings.slotId) || null;
  if (!chosen) {
    chosen = [...saves].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    state.settings.slotId = chosen.id;
    saveSettings();
  }
  state.saves = saves;
  state.activeSlotId = chosen.id;
  return { rom, save: chosen };
}

// ---------------------------------------------------------------------------
// Input handling
// ---------------------------------------------------------------------------

const pressed = { a: new Set(), b: new Set(), c: new Set(), wheel: new Set() };
const wheelDir = { left: new Set(), right: new Set() };
const keyInputs = new Map();
const MIN_PRESS_MS = 85;
const pressStarted = { a: 0, b: 0, c: 0, wheel: 0 };
const minMarkers = { a: null, b: null, c: null, wheel: null };

function computeMask() {
  let mask = 0;
  if (pressed.a.size) mask |= 1;
  if (pressed.b.size) mask |= 2;
  if (pressed.c.size) mask |= 4;
  if (pressed.wheel.size) mask |= 8;
  return mask;
}

function sendInputMask() {
  if (state.worker && state.ready) state.worker.postMessage({ type: 'input', mask: computeMask() });
}

function hideHintOnInput() {
  hideWakeHint();
  audio.ensure();
}

function pressBit(bit, pointerId) {
  if (!state.ready) return;
  const wasEmpty = pressed[bit].size === 0;
  pressed[bit].add(pointerId);
  if (wasEmpty) pressStarted[bit] = performance.now();
  hideHintOnInput();
  sendInputMask();
}

function releaseBit(bit, pointerId) {
  if (!pressed[bit].has(pointerId)) return;
  pressed[bit].delete(pointerId);
  if (pressed[bit].size) {
    sendInputMask();
    return;
  }
  const elapsed = performance.now() - pressStarted[bit];
  if (elapsed < MIN_PRESS_MS) {
    // The firmware samples the buttons on its own timing loop.  Keep the
    // logical press alive for a few milliseconds so a very fast tap (or the
    // synthetic pointerup immediately following pointerdown) is not lost.
    const marker = Symbol('min-hold');
    pressed[bit].add(marker);
    const timer = setTimeout(() => {
      pressed[bit].delete(marker);
      const entry = minMarkers[bit];
      if (entry && entry.marker === marker) minMarkers[bit] = null;
      if (!pressed[bit].size) sendInputMask();
    }, MIN_PRESS_MS - elapsed);
    minMarkers[bit] = { marker, timer };
  } else {
    sendInputMask();
  }
}

function sendDial(delta) {
  if (state.worker && state.ready) state.worker.postMessage({ type: 'dial', delta });
}

function sendDialHold(direction, active) {
  if (state.worker && state.ready) state.worker.postMessage({ type: 'dial-hold', direction, active });
}

function startWheelTurn(direction, pointerId) {
  if (!state.ready) return;
  const wasEmpty = wheelDir[direction].size === 0;
  wheelDir[direction].add(pointerId);
  hideHintOnInput();
  sendDial(direction === 'left' ? -1 : 1);
  if (wasEmpty) sendDialHold(direction, true);
}

function stopWheelTurn(direction, pointerId) {
  if (!wheelDir[direction].has(pointerId)) return;
  wheelDir[direction].delete(pointerId);
  if (!wheelDir[direction].size) sendDialHold(direction, false);
}

function releaseAllInputs() {
  cancelMenu();
  for (const bit of ['a', 'b', 'c', 'wheel']) {
    pressed[bit].clear();
    const marker = minMarkers[bit];
    if (marker) {
      clearTimeout(marker.timer);
      minMarkers[bit] = null;
    }
  }
  for (const dir of ['left', 'right']) {
    wheelDir[dir].clear();
    sendDialHold(dir, false);
  }
  keyInputs.clear();
  document.querySelectorAll('.tama-btn.is-down, .wheel-btn.is-down').forEach((el) => el.classList.remove('is-down'));
  if (state.worker && state.ready) state.worker.postMessage({ type: 'input', mask: 0 });
}

function bindHoldButton(button, bit) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    try { button.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    button.classList.add('is-down');
    pressBit(bit, event.pointerId);
  });
  const release = (event) => {
    button.classList.remove('is-down');
    if (event && event.pointerId != null) releaseBit(bit, event.pointerId);
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

function bindWheelButton(button, kind) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    try { button.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    button.classList.add('is-down');
    if (kind === 'press') pressBit('wheel', event.pointerId);
    else startWheelTurn(kind, event.pointerId);
  });
  const release = (event) => {
    button.classList.remove('is-down');
    if (!event || event.pointerId == null) return;
    if (kind === 'press') releaseBit('wheel', event.pointerId);
    else stopWheelTurn(kind, event.pointerId);
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

function bindButtons() {
  for (const button of document.querySelectorAll('[data-button]')) {
    bindHoldButton(button, button.dataset.button);
  }
  for (const button of document.querySelectorAll('[data-wheel]')) {
    const kind = button.dataset.wheel;
    if (kind === 'left' || kind === 'right' || kind === 'press') bindWheelButton(button, kind);
  }
  document.querySelectorAll('.device-shell').forEach((el) => {
    el.addEventListener('contextmenu', (event) => event.preventDefault());
  });
}

function modalityOpen() {
  return !!document.querySelector('dialog[open]');
}

function onKeyDown(event) {
  if (modalityOpen()) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  const code = event.code;
  if (code === 'ArrowLeft') {
    event.preventDefault();
    if (!event.repeat) startWheelTurn('left', 'key-left');
    return;
  }
  if (code === 'ArrowRight') {
    event.preventDefault();
    if (!event.repeat) startWheelTurn('right', 'key-right');
    return;
  }
  let bit = null;
  if (code === 'KeyA') bit = 'a';
  else if (code === 'KeyB' || code === 'Space') bit = 'b';
  else if (code === 'KeyC') bit = 'c';
  else if (code === 'Enter') bit = 'wheel';
  if (!bit) return;
  if (event.repeat) { event.preventDefault(); return; }
  event.preventDefault();
  const id = `key-${code}`;
  if (keyInputs.has(code)) return;
  keyInputs.set(code, id);
  pressBit(bit, id);
}

function onKeyUp(event) {
  const code = event.code;
  if (code === 'ArrowLeft') { stopWheelTurn('left', 'key-left'); return; }
  if (code === 'ArrowRight') { stopWheelTurn('right', 'key-right'); return; }
  const bitByCode = { KeyA: 'a', KeyB: 'b', Space: 'b', KeyC: 'c', Enter: 'wheel' };
  const bit = bitByCode[code];
  if (!bit) return;
  const id = keyInputs.get(code);
  if (id) {
    keyInputs.delete(code);
    releaseBit(bit, id);
  }
}

// ---------------------------------------------------------------------------
// Pinch / pan zoom on the LCD
// ---------------------------------------------------------------------------

function pointerDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pointerMidpoint(a, b, rect) {
  return {
    x: (a.x + b.x) / 2 - (rect.left + rect.width / 2),
    y: (a.y + b.y) / 2 - (rect.top + rect.height / 2),
  };
}

function startPinch() {
  const pointers = [...state.pinch.pointers.values()];
  if (pointers.length !== 2) return;
  const rect = dom.screenViewport.getBoundingClientRect();
  state.pinch.gesture = {
    type: 'pinch',
    startDist: Math.max(1, pointerDistance(pointers[0], pointers[1])),
    startScale: state.zoom.scale,
    startTx: state.zoom.tx,
    startTy: state.zoom.ty,
    startMid: pointerMidpoint(pointers[0], pointers[1], rect),
    rect,
  };
}

// A second input, loss of focus or a timeout cancels pending confirmation.
let pendingMenu = null;
function cancelMenu() {
  if (pendingMenu) clearTimeout(pendingMenu.timer);
  pendingMenu = null;
}
function menuInputAvailable() {
  return state.ready && !state.userPaused && !state.stopped && !document.hidden &&
    !modalityOpen() && state.settings.touch && !computeMask() &&
    !wheelDir.left.size && !wheelDir.right.size;
}
function checkMenuFrame(data) {
  const request = pendingMenu;
  if (!menuInputAvailable() || state.worker !== request.worker ||
      performance.now() > request.deadline) return cancelMenu();
  const frame = menuFrame(data);
  if (request.entries) {
    if (!frame?.entries || frame.selected !== request.expected) return;
    if (frame.entries.length !== request.entries.length ||
        frame.entries.some((row,i)=>row!==request.entries[i])) return cancelMenu();
    if (frame.selected !== request.index) {
      request.expected += request.direction;
      sendDial(request.direction);
      return;
    }
  } else if (frame?.rows?.[1] !== request.target) return;
  cancelMenu();
  screenButton('b');
}
function screenButton(action) {
  if ((action === 'a' && pressed.c.size) || (action === 'c' && pressed.a.size)) return;
  const token = Symbol('screen');
  pressBit(action,token);
  releaseBit(action,token);
}
function bindScreenGestures() {
  const viewport = dom.screenViewport;
  const toggle = document.getElementById('touchToggle');
  const foot = document.querySelector('.device-foot');
  function syncTouch() {
    toggle.checked = state.settings.touch;
    foot.textContent = toggle.checked ? '点选菜单 · 上下滑动选择 · 右滑返回' : 'A 选择 · B 确认 · C 取消 · 双指缩放屏幕';
  }
  syncTouch();
  toggle.onchange = () => {
    state.settings.touch = toggle.checked;
    syncTouch();
    saveSettings();
  };
  document.addEventListener('pointerdown',cancelMenu,true);
  document.addEventListener('keydown',cancelMenu,true);
  let contact = null;
  function finishTouch(event) {
    const start = contact;
    contact = null;
    if (!start || event.type !== 'pointerup' || event.pointerId !== start.id ||
        !state.ready || state.userPaused || state.stopped || modalityOpen()) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const rect = viewport.getBoundingClientRect();
    const tap = Math.max(start.travel, Math.hypot(dx,dy)) < 12;
    let action;
    if (tap) {
      const canvas = dom.screen.getBoundingClientRect();
      const row = (event.clientY - canvas.top) / canvas.height;
      if (row < 0 || row > 1) return;
      if (!dom.wakeHint.hidden) action = 'a';
      else {
        const frame = menuFrame(rawFrame || new Uint8ClampedArray(128 * 128 * 4));
        action = menuTap(frame,row*128) ?? (row < 1/3 ? -1 : row > 2/3 ? 1 : 'b');
        if (action === 'ignore') return;
        if (action === 'disabled') return showToast('此项暂不可用',1200);
        if (typeof action === 'object') {
          if (!menuInputAvailable()) return;
          const timeout = 1400 / Math.min(1,state.settings.speed);
          pendingMenu = {...action, worker:state.worker,
            deadline:performance.now()+timeout, timer:setTimeout(cancelMenu,timeout)};
          action = action.direction;
        }
      }
    } else {
      if (state.zoom.scale > 1 || Math.max(Math.abs(dx),Math.abs(dy)) < Math.max(26,rect.width * .13)) return;
      if (Math.abs(dx) > 1.4 * Math.abs(dy)) action = dx > 0 ? 'c' : 'a';
      else if (Math.abs(dy) > 1.4 * Math.abs(dx)) action = dy > 0 ? 1 : -1;
      else return;
    }
    if (typeof action === 'number') {
      hideHintOnInput();
      sendDial(action);
    } else {
      screenButton(action);
    }
    const selector = typeof action === 'number' ? '[data-wheel="' + (action < 0 ? 'left' : 'right') + '"]' : '[data-button="' + action + '"]';
    document.querySelector(selector)?.animate?.([{filter:'brightness(1.6)'},{filter:'none'}],180);
  }
  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try { viewport.setPointerCapture(event.pointerId); } catch (_) { /* ignore */ }
    contact = state.settings.touch && state.ready && !state.pinch.pointers.size
      ? { id:event.pointerId, x:event.clientX, y:event.clientY, travel:0 } : null;
    state.pinch.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    audio.ensure();
    if (state.pinch.pointers.size === 2) {
      startPinch();
    } else if (state.pinch.pointers.size === 1 && state.zoom.scale > 1) {
      state.pinch.gesture = {
        type: 'pan',
        startX: event.clientX,
        startY: event.clientY,
        startTx: state.zoom.tx,
        startTy: state.zoom.ty,
      };
    }
  });
  viewport.addEventListener('pointermove', (event) => {
    if (!state.pinch.pointers.has(event.pointerId)) return;
    event.preventDefault();
    const pointer = state.pinch.pointers.get(event.pointerId);
    if (contact) contact.travel = Math.max(contact.travel,Math.hypot(event.clientX-contact.x,event.clientY-contact.y));
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const gesture = state.pinch.gesture;
    if (!gesture) return;
    if (gesture.type === 'pinch' && state.pinch.pointers.size >= 2) {
      const pointers = [...state.pinch.pointers.values()];
      const rect = gesture.rect;
      const dist = Math.max(1, pointerDistance(pointers[0], pointers[1]));
      const scale = clamp(gesture.startScale * (dist / gesture.startDist), 1, 4);
      const mid = pointerMidpoint(pointers[0], pointers[1], rect);
      const u0 = {
        x: (gesture.startMid.x - gesture.startTx) / gesture.startScale,
        y: (gesture.startMid.y - gesture.startTy) / gesture.startScale,
      };
      let tx = mid.x - scale * u0.x;
      let ty = mid.y - scale * u0.y;
      setZoom(scale, tx, ty);
    } else if (gesture.type === 'pan') {
      setZoom(state.zoom.scale,
        gesture.startTx + (event.clientX - gesture.startX),
        gesture.startTy + (event.clientY - gesture.startY));
    }
  });
  const end = (event) => {
    if (!state.pinch.pointers.has(event.pointerId)) return;
    finishTouch(event);
    state.pinch.pointers.delete(event.pointerId);
    if (state.pinch.pointers.size === 0) {
      state.pinch.gesture = null;
      saveSettings();
    } else if (state.pinch.pointers.size === 1) {
      if (state.zoom.scale > 1) {
        const pointer = [...state.pinch.pointers.values()][0];
        state.pinch.gesture = {
          type: 'pan',
          startX: pointer.x,
          startY: pointer.y,
          startTx: state.zoom.tx,
          startTy: state.zoom.ty,
        };
      } else {
        state.pinch.gesture = null;
      }
      saveSettings();
    }
  };
  viewport.addEventListener('pointerup', end);
  viewport.addEventListener('pointercancel', end);
  viewport.addEventListener('lostpointercapture', end);
  viewport.addEventListener('dblclick', (event) => {
    if (state.settings.touch) return;
    event.preventDefault();
    if (state.zoom.scale > 1) resetZoom();
    else setZoom(2, 0, 0);
    saveSettings();
  });
  window.addEventListener('resize', () => setZoom(state.zoom.scale, state.zoom.tx, state.zoom.ty));
}

// ---------------------------------------------------------------------------
// Dialogs and app-level actions
// ---------------------------------------------------------------------------

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  if (id === 'settingsDialog') renderSettings();
  if (id === 'savesDialog') { renderSaveList(); renderCurrentCard(); }
  releaseAllInputs();
  if (!dialog.open) dialog.showModal();
  if (id === 'settingsDialog') void openModifierDialog();
}

function askConfirm(title, text, okLabel = '确认') {
  return new Promise((resolve) => {
    if (state.confirmResolve) state.confirmResolve(false);
    state.confirmResolve = resolve;
    dom.confirmTitle.textContent = title;
    dom.confirmText.textContent = text;
    dom.btnConfirmOk.textContent = okLabel;
    if (!dom.confirmDialog.open) dom.confirmDialog.showModal();
  });
}

function bindDialogs() {
  for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => {
      const dialog = button.closest('dialog');
      if (!dialog) return;
      if (dialog.id === 'modifierDialog' && state.modifierBusy) return;
      if (dialog.id === 'importDialog' && state.importFirstRun) return;
      dialog.close();
    });
  }
  for (const dialog of document.querySelectorAll('dialog.modal')) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      if (dialog.id === 'modifierDialog' && state.modifierBusy) return;
      if (dialog.id === 'importDialog' && state.importFirstRun) return;
      dialog.close();
    });
    dialog.addEventListener('cancel', (event) => {
      if (dialog.id === 'modifierDialog' && state.modifierBusy) event.preventDefault();
      if (dialog.id === 'importDialog' && state.importFirstRun) event.preventDefault();
    });
  }
  dom.importDialog.addEventListener('close', () => {
    if (state.importFirstRun) {
      // If the first-run import is dismissed, reopen it rather than leaving an
      // unusable empty shell.
      if (!state.romMeta) setTimeout(() => openImportDialog(true), 30);
    }
  });
  dom.confirmDialog.addEventListener('close', () => {
    if (state.confirmResolve) {
      const resolve = state.confirmResolve;
      state.confirmResolve = null;
      resolve(false);
    }
  });
  dom.renameDialog.addEventListener('close', () => {
    if (state.renameResolve) {
      const resolve = state.renameResolve;
      state.renameResolve = null;
      resolve(false);
    }
  });
  dom.btnConfirmOk.addEventListener('click', () => {
    const resolve = state.confirmResolve;
    state.confirmResolve = null;
    dom.confirmDialog.close();
    if (resolve) resolve(true);
  });
  dom.btnRenameConfirm.addEventListener('click', async () => {
    const resolve = state.renameResolve;
    state.renameResolve = null;
    const name = dom.renameInput.value.trim().slice(0, 32);
    if (!name) {
      state.renameResolve = resolve;
      showToast('请输入存档名称');
      return;
    }
    const slot = state.saves.find((s) => s.id === state.renameSlotId);
    dom.renameDialog.close();
    if (slot) {
      slot.name = name;
      slot.updatedAt = Date.now();
      try { await putSave(slot); } catch (_) { /* kept in memory */ }
      renderAll();
      showToast('存档已重命名');
    }
    if (resolve) resolve(true);
  });
  dom.renameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      dom.btnRenameConfirm.click();
    }
  });
}

// ---------------------------------------------------------------------------
// Session visibility, autosave, fullscreen, PWA
// ---------------------------------------------------------------------------

function syncAudioState() {
  audio.setEnabled(!!state.settings.sound);
  audio.setVolume(state.settings.volume);
  audio.setPaused(!state.ready || state.userPaused || state.hidden || state.stopped);
}

function sendPause() {
  if (state.worker && state.ready) state.worker.postMessage({ type: 'pause' });
  syncAudioState();
}

function handleHidden() {
  if (state.hidden) return;
  state.hidden = true;
  state.hiddenAt = Date.now();
  state.pausedByHidden = false;
  if (state.ready && state.worker && !state.userPaused) {
    state.worker.postMessage({ type: 'pause' });
    state.pausedByHidden = true;
  }
  syncAudioState();
  if (state.ready) void enqueueSave().catch(() => {});
}

function handleVisible() {
  if (!state.hidden) return;
  const elapsed = Math.max(0, (Date.now() - state.hiddenAt) / 1000);
  state.hidden = false;
  const resume = state.pausedByHidden;
  state.pausedByHidden = false;
  if (resume && state.ready && state.worker) {
    state.worker.postMessage({ type: 'resume', advanceSeconds: elapsed });
  }
  syncAudioState();
}

function setFocusMode(on) {
  state.focusMode = !!on;
  dom.app.classList.toggle('focus', state.focusMode);
  dom.btnExitFocus.hidden = !state.focusMode;
  if (state.focusMode) {
    dom.btnExitFocus.textContent = '退出全屏';
  }
}

async function enterFocus() {
  setFocusMode(true);
  if (document.documentElement.requestFullscreen) {
    try {
      await document.documentElement.requestFullscreen();
      state.enteredFullscreen = true;
    } catch (_) {
      state.enteredFullscreen = false;
    }
  } else {
    state.enteredFullscreen = false;
  }
}

async function exitFocus() {
  setFocusMode(false);
  if (document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch (_) { /* ignore */ }
  }
  state.enteredFullscreen = false;
}

function bindAppEvents() {
  dom.btnSaves.addEventListener('click', () => openDialog('savesDialog'));
  dom.btnSettings.addEventListener('click', () => openDialog('settingsDialog'));
  dom.btnQuickSave.addEventListener('click', () => { void manualSave(); });
  dom.btnSaveNow.addEventListener('click', () => { void manualSave(); });
  dom.btnFullscreen.addEventListener('click', () => { void enterFocus(); });
  dom.btnExitFocus.addEventListener('click', () => { void exitFocus(); });
  dom.btnDuplicateSave.addEventListener('click', () => { void duplicateSlot(); });
  dom.btnBaseNew.addEventListener('click', () => { void baseNewSlot(); });
  dom.btnExportSave.addEventListener('click', () => { void exportSlot(activeSlot()); });
  dom.btnImportSave.addEventListener('click', () => dom.saveFileInput.click());
  dom.btnReplaceRom.addEventListener('click', () => {
    dom.settingsDialog.close();
    openImportDialog(false);
  });
  dom.btnOpenModifier.addEventListener('click', () => {
    void openModifierDialog();
    const status = document.getElementById('modifierStatus');
    if (status) status.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  for (const button of dom.settingsDialog.querySelectorAll('[data-skip-seconds]')) {
    button.addEventListener('click', () => {
      void requestModifierTimeSkip(Number(button.dataset.skipSeconds));
    });
  }
  dom.btnModPointsApply.addEventListener('click', () => {
    const raw = dom.modPointsInput.value;
    if (raw.trim() === '') {
      showModifierError(new Error('请输入金币数量'));
      return;
    }
    void requestModifierPoints(Number(raw));
  });
  dom.btnModPointsMax.addEventListener('click', () => {
    dom.modPointsInput.value = '99999';
    void requestModifierPoints(99999);
  });
  dom.modItemSelect.addEventListener('change', () => {
    const item = selectedModifierItem();
    if (item) dom.modItemCountInput.value = String(item.count);
  });
  dom.btnModItemApply.addEventListener('click', () => { void requestModifierItemCount(); });
  dom.btnModFillItems.addEventListener('click', () => { void requestModifierFillItems(); });
  dom.btnModAddMissing.addEventListener('click', () => { void requestModifierAddMissing(); });
  dom.modifierAdvanced.addEventListener('input', handleModifierAdvancedEdit);
  dom.modifierAdvanced.addEventListener('change', handleModifierAdvancedEdit);
  dom.btnModCareFill.addEventListener('click', () => {
    dom.modHunger.value = '6';
    dom.modHappy.value = '20';
    dom.modCleanliness.value = '3';
    dom.modSick.checked = false;
    dom.modVitamin.checked = false;
    markModifierAdvancedDirty();
  });
  dom.btnModBookAll.addEventListener('click', () => {
    for (const input of dom.modBook.querySelectorAll('input[data-book-bit]')) input.checked = true;
    markModifierAdvancedDirty();
  });
  dom.btnModBookLock.addEventListener('click', () => {
    for (const input of dom.modBook.querySelectorAll('input[data-book-bit]')) input.checked = false;
    markModifierAdvancedDirty();
  });
  dom.btnModMissionsAll.addEventListener('click', () => {
    for (const input of dom.modMissions.querySelectorAll('input[data-mission-index]')) input.checked = true;
    markModifierAdvancedDirty();
  });
  dom.btnModMissionsReset.addEventListener('click', () => {
    for (const input of dom.modMissions.querySelectorAll('input[data-mission-index]')) input.checked = false;
    markModifierAdvancedDirty();
  });
  dom.btnModAdvancedApply.addEventListener('click', () => { void applyModifierAdvanced(); });
  dom.btnModAdvancedReset.addEventListener('click', () => { void resetModifierAdvanced(); });
  dom.btnZoomReset.addEventListener('click', () => resetZoom(true));
  dom.btnPause.addEventListener('click', () => {
    if (!state.ready) return;
    state.userPaused = !state.userPaused;
    if (state.userPaused) sendPause();
    else {
      if (state.worker) state.worker.postMessage({ type: 'resume' });
      syncAudioState();
    }
    state.stopped = false;
    renderAll();
  });

  dom.soundToggle.addEventListener('change', () => {
    state.settings.sound = dom.soundToggle.checked;
    saveSettings();
    audio.ensure();
    syncAudioState();
    renderSettings();
  });
  dom.volumeRange.addEventListener('input', () => {
    const value = clamp(Number(dom.volumeRange.value) / 100, 0, 1);
    state.settings.volume = value;
    dom.volumeValue.value = String(Math.round(value * 100));
    dom.volumeValue.textContent = String(Math.round(value * 100));
    audio.setVolume(value);
    saveSettings();
  });
  dom.speedButtons.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-speed]');
    if (!button) return;
    const speed = Number(button.dataset.speed);
    if (!SPEEDS.includes(speed)) return;
    state.settings.speed = speed;
    saveSettings();
    if (state.worker && state.ready) state.worker.postMessage({ type: 'speed', value: speed });
    renderSettings();
  });

  dom.romDrop.addEventListener('click', () => dom.romFile.click());
  dom.romDrop.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      dom.romFile.click();
    }
  });
  dom.romDrop.addEventListener('dragover', (event) => {
    event.preventDefault();
    dom.romDrop.classList.add('dragging');
  });
  dom.romDrop.addEventListener('dragleave', () => dom.romDrop.classList.remove('dragging'));
  dom.romDrop.addEventListener('drop', (event) => {
    event.preventDefault();
    dom.romDrop.classList.remove('dragging');
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) void detectSelectedFile(file);
  });
  dom.romFile.addEventListener('change', () => {
    const file = dom.romFile.files && dom.romFile.files[0];
    if (file) void detectSelectedFile(file);
  });
  dom.btnImportStart.addEventListener('click', () => { void importRomFromSelection(); });
  dom.btnImportCancel.addEventListener('click', () => {
    if (!state.importFirstRun) dom.importDialog.close();
  });

  dom.saveFileInput.addEventListener('change', async () => {
    const file = dom.saveFileInput.files && dom.saveFileInput.files[0];
    dom.saveFileInput.value = '';
    if (!file) return;
    try {
      setBusy(true, '正在导入存档…');
      await importSaveFile(file);
    } catch (error) {
      showToast(`导入存档失败：${error.message || error}`, 4200);
    } finally {
      setBusy(false);
    }
  });

  dom.btnInstall.addEventListener('click', async () => {
    if (state.installPrompt) {
      state.installPrompt.prompt();
      try { await state.installPrompt.userChoice; } catch (_) { /* ignore */ }
      state.installPrompt = null;
      renderInstallUI();
    } else {
      showToast(getInstallHint(), 4200);
    }
  });

  bindButtons();
  bindDialogs();
  bindScreenGestures();

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseAllInputs);
  window.addEventListener('pagehide', () => { if (!state.hidden) handleHidden(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handleHidden();
    else handleVisible();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.enteredFullscreen) {
      state.enteredFullscreen = false;
      setFocusMode(false);
    }
  });
  document.addEventListener('pointerdown', () => { void audio.ensure(); }, { passive: true });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    state.installPrompt = event;
    renderInstallUI();
  });
  window.addEventListener('appinstalled', () => {
    state.installPrompt = null;
    showToast('已安装到主屏幕');
    renderInstallUI();
  });
  window.addEventListener('load', () => {
    if ('serviceWorker' in navigator && !location.search.includes('nosw')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot() {
  loadSettings();
  for (const button of qualityButtons) {
    button.addEventListener('click', () => {
      state.settings.quality = Number(button.dataset.quality);
      saveSettings();
      applyQuality();
    });
  }
  applyQuality();
  const secureContext = window.isSecureContext !== false;
  if (dom.insecureBanner) dom.insecureBanner.hidden = secureContext;
  if (dom.diagContext) dom.diagContext.textContent = secureContext ? '安全（HTTPS / localhost）' : '不安全（HTTP 局域网）';
  syncAudioState();
  audio.setEnabled(state.settings.sound);
  audio.setVolume(state.settings.volume);
  // Create the audio context while the UI is settling instead of on the first
  // game input.  The first AudioContext construction can block the main thread
  // for several hundred ms on iPhone, which made the first long-press/auto-repeat
  // on the dial feel unresponsive.
  if (state.settings.sound) {
    try { void audio.ensure().catch(() => {}); } catch (_) { /* ignore */ }
  }
  setZoom(state.settings.zoom || 1, 0, 0);
  bindAppEvents();
  renderAll();
  showWakeHint();

  let restored = null;
  try {
    restored = await restoreSession();
  } catch (error) {
    console.error('restoreSession failed', error);
    showToast('读取本机数据失败，请重新导入 ROM', 4200);
  }

  if (restored) {
    try {
      await startWorker(restored.rom, restored.save);
      renderAll();
    } catch (error) {
      // startWorker already surfaced the error; allow the user to import again.
      if (dom.importDialog && !dom.importDialog.open) {
        openImportDialog(false);
      }
      renderAll();
    }
  } else {
    renderAll();
    openImportDialog(true);
  }
}

window.__paradise = {
  get state() { return state; },
  snapshot() {
    return {
      ready: state.ready, paused: state.userPaused, stopped: state.stopped,
      rom: state.romMeta, settings: { ...state.settings },
      activeSlotId: state.activeSlotId,
      saves: state.saves.map((s) => ({
        id: s.id, name: s.name, dataBytes: s.data ? s.data.byteLength : null,
        savedAt: s.savedAt, updatedAt: s.updatedAt, guestSeconds: s.guestSeconds,
      })),
      stats: state.stats, measuredSpeed: state.measuredSpeed,
      zoom: { ...state.zoom },
      audio: {
        enabled: audio.enabled, volume: audio.volume, hz: audio.hz,
        ctxState: audio.ctx ? audio.ctx.state : 'uninitialized',
        paused: audio.mutedByPause,
      },
    };
  },
  manualSave,
  loadSlot,
  autoSave,
  pressedMask: () => computeMask(),
};

boot().catch((error) => {
  console.error('Boot failed', error);
  showToast(`初始化失败：${error.message || error}`, 4500);
});
