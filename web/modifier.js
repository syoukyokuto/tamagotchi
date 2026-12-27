// Pure Paradise save-layout helpers shared by the emulator worker.
//
// The field offsets, CRC and edition tables follow the verified layout used by
// TamaParadiseModifier / ParaLab and are deliberately restricted to the 4 KiB
// settings pages.  ROM text, item names and pet data are never bundled here;
// item names, if requested, are scanned from the user's own ROM at runtime.
//
// Portions of this file are derived from TamaParadiseModifier and ParaLab
// (GPL-3.0-or-later). See THIRD_PARTY_NOTICES.md for attribution.

export const PAGE = 4096;
export const REGION_END = 0xF00000;
export const SET_A = 0xEFE000;
export const SET_B = 0xEFF000;
export const NEON_SETTINGS = [0xD86000, 0xD87000, 0xD88000, 0xD89000, 0xD8A000];
export const NEON_GENERATION = 0xAD0;
export const MAX_TAMAPOINTS = 99999;
export const BAG_SLOTS = 640;
export const BAG_COUNT_OFFSET = 0x500;
export const BAG_RESERVED_OFFSET = 0x640;
export const MAX_ITEM_COUNT = 15;

export const EDITION_NAMES_ZH = {
  1: '大地（Land）',
  2: '海洋（Water）',
  3: '天空（Sky）',
  4: '翡翠森林（Jade Forest）',
  5: '热带（Tropical）',
  6: '冰川（Glacier）',
  7: '热带/冰川（Tropical/Glacier）',
  8: '霓虹星球（Neon Planets）',
};

export const FAMILY_NAMES_ZH = {
  gen1: '第一代（Land/Water/Sky）',
  jade: '翡翠森林（Jade Forest）',
  gen3: '第三代（Tropical/Glacier）',
  neon: '霓虹星球（Neon Planets）',
};

const EDITION_C = {
  1: 0x70169E2C, 2: 0x70169E2C, 3: 0x70169E2C, 4: 0x849633DB,
  5: 0x96CB83B8, 6: 0x96CB83B8, 7: 0x99431749,
};
const EDITION_PAGES = [0xD85000, 0xD29000, 0xD49000, 0xEFD000];
const SAVE_ID_PAGE = {
  1: 0xD49000, 2: 0xD49000, 3: 0xD49000, 4: 0xD49000,
  5: 0xD29000, 6: 0xD29000, 7: 0xD29000, 8: 0xD85000,
};
const PET_LAYOUT = {
  gen1: { tama: 0x104, level: 0x7C },
  jade: { tama: 0x108, level: 0x7C },
  gen3: { tama: 0x114, level: 0x88 },
  neon: { tama: 0x114, level: 0x88 },
};
const SAVE_LAYOUT = {
  gen1: { points: 0xB4, bag: 0x240 },
  jade: { points: 0xB4, bag: 0x244 },
  gen3: { points: 0xC0, bag: 0x270 },
  neon: { points: 0xC0, bag: 0x284 },
};

export function u16(data, off) {
  return data[off] | (data[off + 1] << 8);
}

export function u32(data, off) {
  return (data[off] | (data[off + 1] << 8) | (data[off + 2] << 16) | (data[off + 3] << 24)) >>> 0;
}

function w16(data, off, value) {
  data[off] = value & 0xFF;
  data[off + 1] = (value >> 8) & 0xFF;
}

function w32(data, off, value) {
  data[off] = value & 0xFF;
  data[off + 1] = (value >> 8) & 0xFF;
  data[off + 2] = (value >> 16) & 0xFF;
  data[off + 3] = (value >>> 24) & 0xFF;
}

export function crc16arc(data, start = 0, end = data.length) {
  let value = 0;
  for (let i = start; i < end; i++) {
    value ^= data[i];
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) ? ((value >> 1) ^ 0xA001) : (value >> 1);
    }
  }
  return value & 0xFFFF;
}

export function settingsOk(page) {
  if (!page || page.length !== PAGE) return false;
  const checksum = crc16arc(page, 4, PAGE);
  return u16(page, 0) === checksum && u16(page, 2) === ((~checksum) & 0xFFFF);
}

export function sealSettings(page) {
  if (!page || page.length !== PAGE) throw new Error('设置页必须是 4 KiB');
  const checksum = crc16arc(page, 4, PAGE);
  w32(page, 0, checksum | (((~checksum) & 0xFFFF) << 16));
  return page;
}

function editionPageId(page, pageOffset) {
  if (!page || page.length < PAGE) return 0;
  const value = u32(page, 0);
  const footerKey = u32(page, 0xFF8);
  if (u32(page, 0xFFC) !== ((~footerKey) >>> 0)) return 0;
  const footer = (footerKey + value) >>> 0;
  if ((pageOffset === 0xD85000 || pageOffset === 0xEFD000) && value === 7 && footer === EDITION_C[7]) return 8;
  if ((pageOffset === 0xD29000 || pageOffset === 0xEFD000) && value === 4 && footer === EDITION_C[5]) return 7;
  if (value < 1 || value > 6 || pageOffset === 0xD85000 ||
      (pageOffset === 0xD29000 && value < 5) || (pageOffset === 0xD49000 && value > 4)) return 0;
  return footer === EDITION_C[value] ? value : 0;
}

export function editionIdFromPages(pages) {
  for (const address of EDITION_PAGES) {
    const page = pages instanceof Map ? pages.get(address) : pages[address];
    if (!page) continue;
    const value = editionPageId(page, address);
    if (value) return value;
  }
  return 0;
}

export function editionIdFromImage(image) {
  if (!image || image.length !== 0x1000000) throw new Error('Flash 镜像必须是 16 MiB');
  return editionIdFromPages({
    0xD85000: image.subarray(0xD85000, 0xD86000),
    0xD29000: image.subarray(0xD29000, 0xD2A000),
    0xD49000: image.subarray(0xD49000, 0xD4A000),
    0xEFD000: image.subarray(0xEFD000, 0xEFE000),
  });
}

export function editionFamily(edition) {
  if (edition >= 1 && edition <= 3) return 'gen1';
  if (edition === 4) return 'jade';
  if (edition >= 5 && edition <= 7) return 'gen3';
  if (edition === 8) return 'neon';
  throw new Error(`未知的版本编号 ${edition}`);
}

export function editionInfo(edition) {
  const family = editionFamily(edition);
  return {
    edition,
    family,
    idPage: SAVE_ID_PAGE[edition],
    editionName: EDITION_NAMES_ZH[edition] || `未知版本（ID ${edition}）`,
    familyName: FAMILY_NAMES_ZH[family] || family,
  };
}

export function findSettingsPage(family, pages) {
  const at = (address) => pages instanceof Map ? pages.get(address) : pages[address];
  if (family === 'neon') {
    let best = null;
    for (const address of NEON_SETTINGS) {
      const page = at(address);
      if (!page || !settingsOk(page)) continue;
      const generation = u32(page, NEON_GENERATION);
      if (!best || generation >= best.generation) best = { address, page, generation };
    }
    return best;
  }
  for (const address of [SET_A, SET_B]) {
    const page = at(address);
    if (page && settingsOk(page)) return { address, page, generation: null };
  }
  return null;
}

export function analyzeSettings(page, family) {
  const layout = SAVE_LAYOUT[family];
  if (!layout) throw new Error('不支持的存档家族');
  const petLayout = PET_LAYOUT[family];
  const bag = layout.bag;
  const counts = bag + BAG_COUNT_OFFSET;
  const items = [];
  for (let slot = 0; slot < BAG_SLOTS; slot++) {
    const entry = bag + slot * 2;
    const itemId = u16(page, entry);
    if (family !== 'neon' && itemId === 0) break;
    const shift = (slot & 1) * 4;
    const countByte = page[counts + (slot >> 1)];
    const count = (countByte >> shift) & 0xF;
    let reserved = 0;
    if (family === 'neon') {
      reserved = (page[bag + BAG_RESERVED_OFFSET + (slot >> 1)] >> shift) & 0xF;
    }
    if (itemId && itemId !== 0xFFFF && count) items.push({ slot, id: itemId, count, reserved });
  }
  const tama = petLayout.tama;
  const characterId = u16(page, tama + 4);
  const stage = (page[tama + 0x18] >> 2) & 7;
  const pet = {
    alive: characterId > 0 && characterId < 0xFFFF && stage >= 2 && stage <= 5,
    characterId,
    stage,
    level: page[petLayout.level] & 15,
    hunger: page[tama + 0x1C],
    happiness: page[tama + 0x1D],
    sick: page[tama + 0x10] !== 0,
  };
  const generation = family === 'neon' ? u32(page, NEON_GENERATION) : null;
  return { points: u32(page, layout.points), items, pet, generation };
}

export function petSnapshot(pet) {
  return JSON.stringify(pet);
}

function assertPage(page) {
  if (!page || page.length !== PAGE) throw new Error('设置页长度异常');
}

export function patchPointsPage(page, family, points) {
  assertPage(page);
  const layout = SAVE_LAYOUT[family];
  if (!layout) throw new Error('不支持的存档家族');
  if (!Number.isInteger(points) || points < 0 || points > MAX_TAMAPOINTS) {
    throw new Error(`金币必须是 0–${MAX_TAMAPOINTS} 的整数`);
  }
  const next = new Uint8Array(page);
  w32(next, layout.points, points);
  sealSettings(next);
  return next;
}

export function patchItemCountPage(page, family, slot, count) {
  assertPage(page);
  const layout = SAVE_LAYOUT[family];
  if (!layout) throw new Error('不支持的存档家族');
  if (!Number.isInteger(slot) || slot < 0 || slot >= BAG_SLOTS) throw new Error('道具槽位越界');
  if (!Number.isInteger(count) || count < 0 || count > MAX_ITEM_COUNT) {
    throw new Error(`道具数量必须是 0–${MAX_ITEM_COUNT}`);
  }
  const next = new Uint8Array(page);
  const offset = layout.bag + BAG_COUNT_OFFSET + (slot >> 1);
  const shift = (slot & 1) * 4;
  next[offset] = (next[offset] & ~(0xF << shift)) | (count << shift);
  sealSettings(next);
  return next;
}

export function patchAllItemCountsPage(page, family, count) {
  assertPage(page);
  if (!Number.isInteger(count) || count < 0 || count > MAX_ITEM_COUNT) {
    throw new Error(`道具数量必须是 0–${MAX_ITEM_COUNT}`);
  }
  const layout = SAVE_LAYOUT[family];
  if (!layout) throw new Error('不支持的存档家族');
  const { items } = analyzeSettings(page, family);
  const next = new Uint8Array(page);
  const counts = layout.bag + BAG_COUNT_OFFSET;
  for (const item of items) {
    const offset = counts + (item.slot >> 1);
    const shift = (item.slot & 1) * 4;
    next[offset] = (next[offset] & ~(0xF << shift)) | (count << shift);
  }
  sealSettings(next);
  return next;
}

function findItemSlot(page, family, itemId) {
  const neon = family === 'neon';
  const bag = SAVE_LAYOUT[family].bag;
  const counts = bag + BAG_COUNT_OFFSET;
  let target = -1;
  for (let slot = 0; slot < BAG_SLOTS; slot++) {
    const entry = u16(page, bag + slot * 2);
    const shift = (slot & 1) * 4;
    const held = (page[counts + (slot >> 1)] >> shift) & 0xF;
    let reserved = 0;
    if (neon) reserved = (page[bag + BAG_RESERVED_OFFSET + (slot >> 1)] >> shift) & 0xF;
    if (itemId === entry && (held || reserved || !neon)) return slot;
    if (target === -1 && (neon ? (!held && !reserved) : !entry)) target = slot;
    if (!neon && !entry) break;
  }
  return target;
}

export function addMissingItemsPage(page, family, itemIds, count = 1) {
  assertPage(page);
  if (!Number.isInteger(count) || count < 1 || count > MAX_ITEM_COUNT) {
    throw new Error(`道具数量必须是 1–${MAX_ITEM_COUNT}`);
  }
  const layout = SAVE_LAYOUT[family];
  if (!layout) throw new Error('不支持的存档家族');
  const seen = new Set(analyzeSettings(page, family).items.map((item) => item.id));
  const requested = [];
  for (const id of itemIds) {
    if (!Number.isInteger(id) || id < 5000 || id > 8999) throw new Error('道具 ID 超出范围');
    if (seen.has(id)) continue;
    seen.add(id);
    requested.push(id);
  }
  if (!requested.length) {
    const same = new Uint8Array(page);
    return same;
  }
  const next = new Uint8Array(page);
  const bag = layout.bag;
  const counts = bag + BAG_COUNT_OFFSET;
  for (const id of requested) {
    const target = findItemSlot(next, family, id);
    if (target < 0) throw new Error('背包已满，不能继续添加道具');
    const entry = bag + target * 2;
    w16(next, entry, id);
    const offset = counts + (target >> 1);
    const shift = (target & 1) * 4;
    next[offset] = (next[offset] & ~(0xF << shift)) | (count << shift);
  }
  sealSettings(next);
  return next;
}

// ---------------------------------------------------------------------------
// Item-name catalog, read from the user's own ROM at runtime
// ---------------------------------------------------------------------------

const SATZ = 46;
const CH_A = 318;
const SONDER = {
  305: ' ', 317: ' ', 375: '&', 376: "'", 381: '.', 370: '!', 388: '?', 382: '/',
  306: '0', 307: '1', 308: '2', 309: '3', 310: '4', 311: '5', 312: '6', 313: '7', 314: '8', 315: '9',
};
const CATALOG_WORDS = ['FOOD', 'SNACKS', 'OUTSIDE TOY', 'LAB LOG', 'MILK'];

function assetEnd(image) {
  if (image.length < 0x111010) return 0;
  return Math.min(image.length, 0x111000 + 16 + u32(image, 0x111008));
}

function pictureTable(image) {
  let end = image.length;
  if (image.length >= 0x111000) end = Math.min(image.length, assetEnd(image));
  if (end < 0x111000) return -1;
  for (let offset = 0x111000; offset < Math.max(0x111000, end - 4); offset += 4) {
    const first = u32(image, offset);
    if (first < 0x1000 || first > 0x8000 || first % 4) continue;
    let previous = first;
    let ok = true;
    for (let index = 1; index < 60; index++) {
      const word = u32(image, offset + 4 * index);
      if (word <= previous || word > 0x1000000) { ok = false; break; }
      previous = word;
    }
    if (!ok) continue;
    const header = offset + first;
    if (header + 24 >= image.length) continue;
    const group = u32(image, header);
    const palette = u32(image, header + 20);
    if (24 < palette && palette < group && group <= 0x20000 &&
        palette % 8 === 0 && image[header + 8] > 0 && image[header + 9] > 0) return offset;
  }
  return -1;
}

function catalogString(image, table, number) {
  if (table < 0 || table + 2 * number + 2 > image.length) return '';
  const relative = u16(image, table + 2 * number);
  if (relative <= 0 || relative > 0x8000) return '';
  let offset = table + 2 * relative;
  const chars = [];
  while (chars.length < 40) {
    if (offset + 2 > image.length) return '';
    const code = u16(image, offset);
    if (code === 0) break;
    if (code >= CH_A && code < CH_A + 26) chars.push(String.fromCharCode(65 + code - CH_A));
    else if (Object.prototype.hasOwnProperty.call(SONDER, code)) chars.push(SONDER[code]);
    else return '';
    offset += 2;
  }
  return chars.join('').trim();
}

function threeLetters(image, table, number) {
  if (table + 2 * number + 2 > image.length) return false;
  const relative = u16(image, table + 2 * number);
  if (relative <= 0 || relative > 0x8000) return false;
  const offset = table + 2 * relative;
  for (let index = 0; index < 3; index++) {
    if (offset + 2 * (index + 1) > image.length) return false;
    const code = u16(image, offset + 2 * index);
    if (code < CH_A || code >= CH_A + 26) return false;
  }
  return true;
}

function catalogTextTable(image) {
  let best = -1;
  let bestHits = 0;
  const limit = image.length - 8;
  for (let offset = 0; offset < limit; offset += 2) {
    const count = u16(image, offset);
    if (count < 100 || count > 4000) continue;
    const a = u16(image, offset + 2);
    const b = u16(image, offset + 4);
    const c = u16(image, offset + 6);
    if (!(a > count && b > a && c > b)) continue;
    if (!threeLetters(image, offset, 1)) continue;
    let previous = count;
    let ok = true;
    const checkCount = Math.min(count, 200);
    for (let index = 1; index < checkCount; index++) {
      const word = u16(image, offset + 2 * index);
      if (word < previous || word > 0x8000) { ok = false; break; }
      previous = word;
    }
    if (!ok) continue;
    let hits = 0;
    for (let index = 1; index < 120; index++) {
      if (CATALOG_WORDS.includes(catalogString(image, offset, index))) hits++;
    }
    if (hits > bestHits) { best = offset; bestHits = hits; }
  }
  return bestHits >= 2 ? best : -1;
}

function catalogItemTable(image, pictureCount) {
  let best = -1;
  let bestCount = 0;
  let offset = 0;
  const limit = image.length;
  while (offset + SATZ < limit) {
    const firstId = u16(image, offset);
    if (firstId >= 5001 && firstId <= 9999) {
      const seen = new Set();
      let count = 0;
      while (count < 400 && offset + count * SATZ + 5 < limit) {
        const itemId = u16(image, offset + count * SATZ);
        const picture = u16(image, offset + count * SATZ + 4);
        if (itemId < 5001 || itemId > 9999 || picture >= pictureCount || seen.has(itemId)) break;
        seen.add(itemId);
        count++;
      }
      if (count > bestCount) { best = offset; bestCount = count; }
      if (count > 8) offset += count * SATZ - 2;
    }
    offset += 2;
  }
  return [best, bestCount];
}

/**
 * Scan item names from the user's own ROM, mirroring the verified ParaLab
 * table scan.  Returns [] rather than guessing when the tables are unclear.
 * Neon Planets uses packed tables and is intentionally unsupported.
 */
export function scanItemCatalog(image, edition) {
  if (!image || image.length !== 0x1000000 || edition < 1 || edition > 7) return [];
  const pictures = pictureTable(image);
  if (pictures < 0) return [];
  const textTable = catalogTextTable(image);
  if (textTable < 0) return [];
  const pictureCount = Math.floor(u32(image, pictures) / 4);
  const [table, count] = catalogItemTable(image, pictureCount);
  if (table < 0 || count < 100) return [];
  const items = [];
  for (let index = 0; index < count; index++) {
    const record = table + index * SATZ;
    const id = u16(image, record);
    if (id < 5001 || id > 8999) continue;
    const row = u16(image, record + 2) + 1;
    const name = catalogString(image, textTable, row) || `Item #${id}`;
    items.push({ id, name, fixed: u16(image, record + 24) === 0xFFFF });
  }
  items.sort((a, b) => a.id - b.id);
  if (new Set(items.map((item) => item.id)).size !== items.length) return [];
  return items;
}

/// Return the writes needed to publish a sealed settings page.  Non-Neon
/// consoles keep two identical copies; Neon uses a five-page generation ring.
export function settingsWrites(page, family, originalAddress) {
  const next = new Uint8Array(page);
  if (family === 'neon') {
    const generation = u32(next, NEON_GENERATION);
    if (generation === 0xFFFFFFFF) throw new Error('Neon 设置代次已用尽，不能继续写入');
    w32(next, NEON_GENERATION, (generation + 1) >>> 0);
    sealSettings(next);
    const index = NEON_SETTINGS.indexOf(originalAddress);
    if (index < 0) throw new Error('Neon 设置页地址无效');
    const nextAddress = NEON_SETTINGS[(index + 1) % NEON_SETTINGS.length];
    return [{ address: nextAddress, data: next }];
  }
  sealSettings(next);
  return [
    { address: SET_A, data: next },
    { address: SET_B, data: next },
  ];
}
