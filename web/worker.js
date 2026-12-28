// Capybara H717 machine hosted in a module Web Worker.  The main thread only
// receives RGBA frames, note frequencies, statistics and save snapshots.

import init, { Paradise } from './pkg/paradise_wasm.js';
import {
  PAGE, SET_A, SET_B, NEON_SETTINGS, REGION_END, MAX_TAMAPOINTS,
  editionIdFromPages, editionInfo, findSettingsPage, analyzeSettings,
  patchPointsPage, patchItemCountPage, patchAllItemCountsPage,
  addMissingItemsPage, settingsWrites, settingsOk, scanItemCatalog,
  analyzeAdvancedSettings, patchAdvancedSettingsPage, scanCharacterCatalog,
  buildBookRoster, patchAppearanceSettingsPage, appearancePatchInfo,
  installAppearancePatch, APPEARANCE_PENDING, activeTamaPage,
  PROFILE_FIELD_NAMES, u16, u32,
} from './modifier.js';

const CLOCK = 96_000_000;
const wasmReady = init();

let machine = null;
let packageBytes = null;
let speed = 1;
let paused = false;
let slotId = null;
let timer = null;
let dialHold = { left: 0, right: 0 };
let baseCycles = 0;
let baseTime = 0;
let lastFrameAt = 0;
let lastNoteAt = 0;
let lastStatsAt = 0;
let lastNoteHz = 0;
let active = false;
let loopGeneration = 0;
let immediatePending = false;
let statsHistory = [];
let catalogCache = null;
let characterCache = null;
const channel = new MessageChannel();
channel.port1.onmessage = (event) => {
  if (event.data !== loopGeneration || !immediatePending) return;
  immediatePending = false;
  loop();
};

function post(message, transfer) {
  self.postMessage(message, transfer || []);
}

function reportError(message, code = 0) {
  post({ type: 'error', message, code });
}

function destroyMachine() {
  if (machine) {
    try { machine.free(); } catch (_) { /* already freed */ }
    machine = null;
  }
}

function schedule(delay) {
  if (!active) return;
  if (delay <= 0) {
    if (immediatePending) return;
    if (timer !== null) { clearTimeout(timer); timer = null; }
    immediatePending = true;
    channel.port2.postMessage(loopGeneration);
  } else {
    if (timer !== null || immediatePending) return;
    const generation = loopGeneration;
    timer = setTimeout(() => {
      timer = null;
      if (generation !== loopGeneration) return;
      loop();
    }, delay);
  }
}

function rebase() {
  if (!machine) return;
  baseCycles = machine.cycles();
  baseTime = performance.now();
}

function readGuestSeconds(bytes) {
  if (!bytes || bytes.length < 16) return null;
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
}

function createMachine(saveBytes, savedAt, now, requestedSlot) {
  destroyMachine();
  machine = new Paradise(packageBytes);
  slotId = requestedSlot || null;
  paused = false;
  lastNoteHz = 0;
  lastFrameAt = 0;
  lastNoteAt = 0;
  lastStatsAt = 0;
  statsHistory = [];
  if (saveBytes && saveBytes.length) {
    const ok = machine.restore_save(saveBytes);
    if (!ok) throw new Error('存档与该 ROM 不匹配，或存档已损坏');
    const elapsed = savedAt ? Math.max(0, Math.floor((now - savedAt) / 1000)) : 0;
    // Always finish the restore: even a zero-elapsed reload must recreate the
    // wake trace, otherwise the firmware asks for the date/time on every boot.
    machine.finish_load(Math.min(elapsed, 0xFFFFFFFF));
  }
  rebase();
  active = true;
}

function loop() {
  if (!active || !machine) return;
  const start = performance.now();
  try {
    // Pointer/keyboard dial auto-repeat lives in the emulator worker so a busy
    // main thread (first frame, canvas upload, iOS startup) cannot swallow the
    // long-press repeat.
    for (const dir of ['left', 'right']) {
      if (!dialHold[dir] || start < dialHold[dir]) continue;
      machine.dial(dir === 'left' ? -1 : 1);
      dialHold[dir] = start + 145;
    }
    if (!paused) {
      const sliceStart = start;
      while (true) {
        const now = performance.now();
        const target = baseCycles + ((now - baseTime) / 1000) * CLOCK * speed;
        if (machine.cycles() >= target) break;
        if (performance.now() - sliceStart >= 8) break;
        const stop = machine.step(2048);
        if (stop !== 0) {
          post({ type: 'stopped', code: stop });
          paused = true;
          break;
        }
      }
    }
    emitOutputs(performance.now());
  } catch (error) {
    reportError(error && error.message ? error.message : String(error));
    paused = true;
  }
  const now = performance.now();
  let delay = 4;
  if (!paused) {
    const target = baseCycles + ((now - baseTime) / 1000) * CLOCK * speed;
    const ahead = machine.cycles() - target;
    delay = ahead <= 0 ? 0 : Math.min(20, (ahead / (CLOCK * speed)) * 1000);
  } else {
    delay = 80;
  }
  schedule(delay);
}

function emitOutputs(now) {
  if (!machine) return;
  if (!paused && now - lastFrameAt >= 14) {
    lastFrameAt = now;
    const rgba = machine.frame_rgba();
    if (rgba.length) post({ type: 'frame', buffer: rgba.buffer }, [rgba.buffer]);
  }
  if (!paused && now - lastNoteAt >= 8) {
    lastNoteAt = now;
    const hz = machine.note();
    if (Math.abs(hz - lastNoteHz) > 0.25) {
      lastNoteHz = hz;
      post({ type: 'note', hz });
    }
  }
  if (now - lastStatsAt >= 500) {
    lastStatsAt = now;
    const stats = machine.stats();
    const cycles = Number(stats[0]);
    statsHistory.push([now, cycles]);
    while (statsHistory.length > 2 && now - statsHistory[0][0] > 4000) statsHistory.shift();
    let measured = null;
    if (statsHistory.length >= 2) {
      const first = statsHistory[0];
      const elapsed = (now - first[0]) / 1000;
      if (elapsed > 0.1) measured = ((cycles - first[1]) / elapsed) / CLOCK;
    }
    post({ type: 'stats', stats: Array.from(stats), speed, paused, measured });
  }
}

function loadSave(saveBytes, savedAt, now, requestedSlot, sendInit) {
  active = false;
  dialHold = { left: 0, right: 0 };
  loopGeneration++;
  if (timer !== null) clearTimeout(timer);
  timer = null;
  immediatePending = false;
  createMachine(saveBytes, savedAt, now, requestedSlot);
  post({ type: 'ready', slotId, initial: !!sendInit });
  post({ type: 'note', hz: 0 });
  schedule(0);
}

function readPages(addresses) {
  const pages = new Map();
  for (const address of addresses) {
    const page = machine.read_flash(address, PAGE);
    if (!page || page.length !== PAGE) throw new Error('无法读取 ROM 的存档页');
    pages.set(address, page);
  }
  return pages;
}

function readSaveContext() {
  if (!machine) throw new Error('模拟器尚未启动');
  const editionPages = readPages([0xD85000, 0xD29000, 0xD49000, 0xEFD000]);
  const edition = editionIdFromPages(editionPages);
  if (!edition) throw new Error('无法识别版本 ID 页；修改器已停用');
  const info = editionInfo(edition);
  const family = info.family;
  const addresses = family === 'neon' ? NEON_SETTINGS : [SET_A, SET_B];
  const settingsPages = readPages(addresses);
  const settings = findSettingsPage(family, settingsPages);
  if (!settings) throw new Error('没有找到校验通过的存档设置页；修改器已停用');
  return {
    edition, info, family, settings,
    analysis: analyzeSettings(settings.page, family),
  };
}

function readFullFlash() {
  if (!machine) throw new Error('模拟器尚未启动');
  const flash = machine.read_flash(0, 0x1000000);
  if (!flash || flash.length !== 0x1000000) throw new Error('无法读取完整 ROM 镜像');
  return flash;
}

function getItemCatalog(edition, family, flash = null) {
  if (family === 'neon') return [];
  if (catalogCache && catalogCache.edition === edition) return catalogCache.items;
  const image = flash || readFullFlash();
  const items = scanItemCatalog(image, edition);
  if (items.length) catalogCache = { edition, items };
  return items;
}

function getCharacterCatalog(edition, flash = null) {
  if (characterCache && characterCache.edition === edition) return characterCache.characters;
  const image = flash || readFullFlash();
  const characters = scanCharacterCatalog(image, edition);
  if (characters.length) characterCache = { edition, characters };
  return characters;
}
function modifierInfo(includeCatalog = true) {
  const context = readSaveContext();
  const image = readFullFlash();
  const catalog = includeCatalog ? getItemCatalog(context.edition, context.family, image) : [];
  const characters = getCharacterCatalog(context.edition, image);
  const characterById = new Map(characters.map((entry) => [entry.id, entry]));
  const pet = context.analysis.pet;
  const advanced = analyzeAdvancedSettings(context.settings.page, context.family);
  const book = buildBookRoster(characters, context.family, context.settings.page);
  const appearance = appearancePatchInfo(image, context.family);
  const characterName = characterById.get(pet.characterId)?.name || '';
  const eyeName = characterById.get(pet.eyeId)?.name || '';
  return {
    ok: true,
    edition: context.edition,
    editionName: context.info.editionName,
    family: context.family,
    familyName: context.info.familyName,
    settingsAddress: context.settings.address,
    settingsGeneration: context.settings.generation,
    points: context.analysis.points,
    items: context.analysis.items,
    pet: { ...pet, characterName, eyeName },
    characters,
    profileFields: PROFILE_FIELD_NAMES[context.family] || [],
    cells: advanced.cells,
    field: advanced.field,
    missions: advanced.missions,
    stars: advanced.stars,
    planet: advanced.planet,
    planets: advanced.planets,
    book,
    appearance,
    sixField: context.family === 'gen3' && context.settings.page[0xF0F] === 0x5A,
    rtcSeconds: machine.rtc(),
    catalog,
  };
}

/**
 * Recreate the machine from the latest save snapshot.  Recreating (rather
 * than live-patching the running firmware) is the same path the desktop
 * Capybara uses after a console reset: the game reads its settings again and
 * the battery RTC sees the time that passed while the page was closed.
 */
function rebootMachine(elapsedSeconds) {
  if (!machine) throw new Error('模拟器尚未启动');
  if (!packageBytes) throw new Error('缺少 ROM 数据');
  const snapshot = machine.save();
  if (!snapshot.length) throw new Error('无法生成重启前的存档快照');
  const wasPaused = paused;
  active = false;
  loopGeneration++;
  if (timer !== null) { clearTimeout(timer); timer = null; }
  immediatePending = false;
  const now = Date.now();
  const savedAt = Math.max(0, now - Math.max(0, elapsedSeconds) * 1000);
  createMachine(snapshot, savedAt, now, slotId);
  paused = wasPaused;
  if (wasPaused) post({ type: 'note', hz: 0 });
  post({ type: 'rebooted', seconds: Math.max(0, elapsedSeconds) });
  schedule(0);
}

function applyModifier(action, params) {
  if (!machine) throw new Error('模拟器尚未启动');
  if (action === 'time') {
    const seconds = Math.floor(Number(params.seconds));
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 366 * 86400) {
      throw new Error('时间跳跃必须在 1 秒到 366 天之间');
    }
    rebootMachine(seconds);
    return { ...modifierInfo(true), applied: `时间跳跃 ${seconds} 秒` };
  }

  const context = readSaveContext();
  const beforePet = JSON.stringify(context.analysis.pet);
  let nextPage;
  let label;
  if (action === 'points') {
    const points = Number(params.points);
    if (!Number.isInteger(points) || points < 0 || points > MAX_TAMAPOINTS) {
      throw new Error(`金币必须是 0–${MAX_TAMAPOINTS} 的整数`);
    }
    nextPage = patchPointsPage(context.settings.page, context.family, points);
    label = '金币';
  } else if (action === 'item-count') {
    const slot = Number(params.slot);
    const count = Number(params.count);
    if (!Number.isInteger(slot) || slot < 0 || slot > 639) throw new Error('道具槽位无效');
    if (!Number.isInteger(count) || count < 0 || count > 15) throw new Error('道具数量必须是 0–15');
    nextPage = patchItemCountPage(context.settings.page, context.family, slot, count);
    label = '道具数量';
  } else if (action === 'items-fill') {
    nextPage = patchAllItemCountsPage(context.settings.page, context.family, 15);
    label = '全部现有道具补满';
  } else if (action === 'items-add') {
    const catalog = getItemCatalog(context.edition, context.family);
    if (!catalog.length) throw new Error('未能从 ROM 扫描到道具目录');
    const held = new Set(context.analysis.items.map((item) => item.id));
    const missing = catalog.filter((entry) => !entry.fixed && !held.has(entry.id));
    if (!missing.length) throw new Error('没有可添加的缺失普通道具');
    nextPage = addMissingItemsPage(context.settings.page, context.family,
      missing.map((entry) => entry.id), 1);
    label = `添加 ${missing.length} 种缺失道具`;
  } else {
    throw new Error('未知的修改器操作');
  }

  if (!settingsOk(nextPage)) throw new Error('修改后的设置页 CRC 无效');
  const afterAnalysis = analyzeSettings(nextPage, context.family);
  if (JSON.stringify(afterAnalysis.pet) !== beforePet) {
    throw new Error('拒绝写入：宠物或进度字段发生了变化');
  }
  if (nextPage.length === context.settings.page.length &&
      nextPage.every((byte, index) => byte === context.settings.page[index])) {
    return { ...modifierInfo(true), applied: null, unchanged: true };
  }
  const writes = settingsWrites(nextPage, context.family, context.settings.address);
  for (const write of writes) {
    if (!settingsOk(write.data)) throw new Error('生成的设置页 CRC 无效');
    if (!machine.write_flash(write.address, write.data)) {
      throw new Error('Flash 写入失败；请从“修改前备份”存档恢复');
    }
  }
  // Re-read the settings ring to prove the game will see the new page.
  const check = readSaveContext();
  if (JSON.stringify(check.analysis.pet) !== beforePet) {
    throw new Error('写入后校验失败：宠物字段与修改前不一致');
  }
  rebootMachine(0);
  return { ...modifierInfo(true), applied: label };
}

/**
 * Update the Tama-own-file records when the character changes.  This mirrors
 * Paramix Studio 1.7.8's TAMA_ANY pass over the save region.  Pages whose
 * character header still points at the old Tama are copied and updated; the
 * original ROM image and unrelated progress are left untouched.
 */
function updateTamaOwnFilePages(image, idPage, family, oldId, newId, extraPages) {
  if (!oldId || oldId === newId) return 0;
  const excluded = new Set(family === 'neon' ? NEON_SETTINGS : [SET_A, SET_B]);
  const start = idPage + PAGE;
  let found = 0;
  for (let address = start; address < REGION_END; address += PAGE) {
    if (excluded.has(address)) continue;
    const data = image.subarray(address, address + PAGE);
    if (data.length !== PAGE) continue;
    if (u32(data, 8) === 0 || u32(data, 8) > 255 || (u16(data, 14) !== oldId && u16(data, 12) !== oldId)) continue;
    const next = new Uint8Array(data);
    let changed = false;
    if (u16(next, 14) === oldId) {
      next[14] = newId & 0xFF;
      next[15] = newId >> 8;
      changed = true;
    }
    if (u16(next, 12) === oldId) {
      next[12] = newId & 0xFF;
      next[13] = newId >> 8;
      changed = true;
    }
    if (u16(next, 0x10A) === oldId) {
      next[0x10A] = newId & 0xFF;
      next[0x10B] = newId >> 8;
      changed = true;
    }
    if (changed) {
      extraPages.set(address, next);
      found++;
    }
  }
  return found;
}

function applyAdvanced(changes = {}, appearance = null) {
  if (!machine) throw new Error('模拟器尚未启动');
  const context = readSaveContext();
  const image = readFullFlash();
  const beforePet = context.analysis.pet;
  const characters = getCharacterCatalog(context.edition, image);
  const extraPages = new Map();
  let page = context.settings.page;
  let appearanceChanged = false;
  let bodyChanged = false;

  if (appearance) {
    const status = appearancePatchInfo(image, context.family);
    if (!status.supported || status.status === 'unknown') {
      throw new Error(status.reason || '当前 ROM 的外观重建代码与原版不符，未安装外观补丁');
    }
    if (status.status === 'stock') {
      const codePage = machine.read_flash(status.page, PAGE);
      if (!codePage || codePage.length !== PAGE) throw new Error('无法读取外观重建代码页');
      const patched = installAppearancePatch(codePage, context.family);
      extraPages.set(status.page, patched);
    }
    page = patchAppearanceSettingsPage(page, context.family, appearance, characters);
    appearanceChanged = true;
    bodyChanged = appearance.body !== beforePet.characterId;
  }

  const normalized = {};
  for (const [key, value] of Object.entries(changes || {})) {
    if (value !== undefined) normalized[key] = value;
  }
  if (Array.isArray(normalized.book) && normalized.book.length) {
    const roster = buildBookRoster(characters, context.family, context.settings.page);
    if (!roster.supported) throw new Error('当前版本的图鉴结构暂不支持修改');
    const known = new Map(roster.entries.map((entry) => [entry.bit, entry]));
    const list = [];
    const viewed = Array.isArray(normalized.bookViewed) ? normalized.bookViewed.slice() : [];
    for (const entry of normalized.book) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[1] !== 'boolean') {
        throw new Error('图鉴修改格式错误');
      }
      const knownEntry = known.get(entry[0]);
      if (!knownEntry) throw new Error('未知的图鉴条目');
      list.push([entry[0], entry[1]]);
      if (!entry[1]) viewed.push([knownEntry.viewed, false]);
    }
    normalized.book = list;
    normalized.bookViewed = viewed;
  }
  if (Array.isArray(normalized.bookViewed) && normalized.bookViewed.length) {
    const roster = buildBookRoster(characters, context.family, context.settings.page);
    if (!roster.supported) throw new Error('当前版本的图鉴结构暂不支持修改');
    const viewedBits = new Set(roster.entries.map((entry) => entry.viewed));
    for (const entry of normalized.bookViewed) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[1] !== 'boolean') {
        throw new Error('图鉴浏览状态格式错误');
      }
      if (!viewedBits.has(entry[0])) throw new Error('未知的图鉴浏览条目');
    }
  }
  if (Object.keys(normalized).length) {
    page = patchAdvancedSettingsPage(page, context.family, normalized);
  }

  if (appearance) {
    if (bodyChanged) {
      const found = updateTamaOwnFilePages(image, context.info.idPage, context.family,
        beforePet.characterId, appearance.body, extraPages);
      if (!found) throw new Error('没有找到旧宠物自己的 Tama File，未修改角色');
    }
    const activeAddress = activeTamaPage(context.family);
    if (!activeAddress) throw new Error('当前版本没有可用的 Tama File 页');
    const active = extraPages.get(activeAddress) || machine.read_flash(activeAddress, PAGE);
    if (!active || active.length !== PAGE) throw new Error('无法读取当前 Tama File 页');
    const record = new Uint8Array(active);
    new DataView(record.buffer, record.byteOffset, record.byteLength)
      .setUint32(0x10C, APPEARANCE_PENDING, true);
    extraPages.set(activeAddress, record);
  }

  const settingsChanged = page.some((byte, index) => byte !== context.settings.page[index]);
  if (!settingsChanged && !extraPages.size) {
    return { ...modifierInfo(true), applied: null, unchanged: true };
  }
  if (!settingsOk(page)) throw new Error('修改后的设置页 CRC 无效');

  for (const [address, data] of extraPages) {
    if (!machine.write_flash(address, data)) {
      throw new Error('Flash 写入失败；请从“修改前备份”存档恢复');
    }
  }
  for (const write of settingsWrites(page, context.family, context.settings.address)) {
    if (!settingsOk(write.data)) throw new Error('生成的设置页 CRC 无效');
    if (!machine.write_flash(write.address, write.data)) {
      throw new Error('Flash 写入失败；请从“修改前备份”存档恢复');
    }
  }
  if (!readSaveContext()) throw new Error('写入后无法重新读取设置页');
  rebootMachine(0);
  return { ...modifierInfo(true), applied: appearanceChanged ? '宠物外观与状态' : '高级存档修改' };
}

// H717 keeps the live save in the B bank while the Paramix menu's set_load()
// reads the A bank.  Keep A in sync when the game has left A as erased flash.
if (typeof setInterval === 'function') {
  setInterval(() => {
    try {
      if (!machine) return;
      const a = machine.read_flash(0xEFE000, 0x1000);
      if (!a || a.length !== 0x1000) return;
      let allFF = true;
      for (let i = 0; i < a.length; i++) if (a[i] !== 0xFF) { allFF = false; break; }
      if (!allFF) return;
      const b = machine.read_flash(0xEFF000, 0x1000);
      if (b && b.length === 0x1000) machine.write_flash(0xEFE000, b);
    } catch (_) {}
  }, 100);
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  try {
    switch (msg.type) {
      case 'init': {
        await wasmReady;
        if (!msg.package) throw new Error('缺少 ROM 数据');
        packageBytes = new Uint8Array(msg.package);
        catalogCache = null;
        characterCache = null;
        speed = Number(msg.speed) || 1;
        paused = false;
        active = true;
        loadSave(msg.save ? new Uint8Array(msg.save) : null, msg.savedAt || 0, msg.now || Date.now(), msg.slotId || null, true);
        break;
      }
      case 'load': {
        if (!packageBytes) throw new Error('尚无可用的 ROM');
        if (!msg.save && msg.save !== null) throw new Error('新存档缺少 ROM');
        active = true;
        paused = false;
        loadSave(msg.save ? new Uint8Array(msg.save) : null, msg.savedAt || 0, msg.now || Date.now(), msg.slotId || null, false);
        break;
      }
      case 'input': {
        if (machine) machine.set_buttons(msg.mask & 15);
        break;
      }
      case 'dial': {
        if (machine) machine.dial(msg.delta | 0);
        break;
      }
      case 'dial-hold': {
        const dir = msg.direction === 'left' ? 'left' : msg.direction === 'right' ? 'right' : null;
        if (dir) dialHold[dir] = msg.active ? performance.now() + 360 : 0;
        break;
      }
      case 'speed': {
        speed = Math.max(0.25, Math.min(8, Number(msg.value) || 1));
        rebase();
        schedule(0);
        break;
      }
      case 'pause': {
        paused = true;
        post({ type: 'note', hz: 0 });
        break;
      }
      case 'resume': {
        if (machine && msg.advanceSeconds) {
          machine.advance_clock(Math.min(Math.max(0, Math.floor(msg.advanceSeconds)), 0xFFFFFFFF));
        }
        paused = false;
        rebase();
        schedule(0);
        break;
      }
      case 'advance': {
        if (machine && msg.seconds) {
          machine.advance_clock(Math.min(Math.max(0, Math.floor(msg.seconds)), 0xFFFFFFFF));
          rebase();
        }
        break;
      }
      case 'save': {
        if (!machine) throw new Error('模拟器尚未启动');
        const bytes = machine.save();
        if (!bytes.length) throw new Error('无法生成存档');
        const savedAt = Date.now();
        post({
          type: 'save', id: msg.id, slotId, savedAt,
          guestSeconds: readGuestSeconds(bytes),
          buffer: bytes.buffer,
        }, [bytes.buffer]);
        break;
      }
      case 'six-info': {
        const id = msg.id;
        try {
          const image = readFullFlash();
          const six = image.length >= 0x10F004 && (
            (image[0x10F000] | (image[0x10F001] << 8) | (image[0x10F002] << 16) | (image[0x10F003] << 24)) >>> 0
          ) === 0x31584953;
          post({ type: 'six-info', id, ok: true, six });
        } catch (error) {
          post({ type: 'six-info', id, ok: false, error: error && error.message ? error.message : String(error) });
        }
        break;
      }
      case 'modifier-info': {
        const id = msg.id;
        try {
          post({ type: 'modifier', id, ok: true, info: modifierInfo(msg.catalog !== false) });
        } catch (error) {
          post({ type: 'modifier', id, ok: false, error: error && error.message ? error.message : String(error) });
        }
        break;
      }
      case 'modifier-apply': {
        const id = msg.id;
        try {
          post({ type: 'modifier', id, ok: true, info: applyModifier(msg.action, msg) });
        } catch (error) {
          post({ type: 'modifier', id, ok: false, error: error && error.message ? error.message : String(error) });
        }
        break;
      }
      case 'modifier-apply-advanced': {
        const id = msg.id;
        try {
          post({ type: 'modifier', id, ok: true, info: applyAdvanced(msg.changes || {}, msg.appearance || null) });
        } catch (error) {
          post({ type: 'modifier', id, ok: false, error: error && error.message ? error.message : String(error) });
        }
        break;
      }
      case 'shutdown': {
        active = false;
        dialHold = { left: 0, right: 0 };
        loopGeneration++;
        if (timer !== null) clearTimeout(timer);
        timer = null;
        immediatePending = false;
        destroyMachine();
        packageBytes = null;
        catalogCache = null;
        characterCache = null;
        break;
      }
      default:
        reportError(`未知的 Worker 指令: ${msg.type}`);
    }
  } catch (error) {
    reportError(error && error.message ? error.message : String(error));
  }
};
