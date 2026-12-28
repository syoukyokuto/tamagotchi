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
export const MAX_AGE = 999;
export const MAX_LEVEL = 10;
export const MAX_HUNGER = 6;
export const MAX_HAPPINESS = 20;
export const MAX_CLEANLINESS = 3;
export const MAX_FUEL = 60;
export const MAX_MEALS = 99;
export const MAX_MISTAKES = 255;
export const MAX_CELLS = 11;
export const MAX_STAGES = 5;

// Save-page blocks.  The editor offsets mirror the on-device menu and ParaLab
// (GPL-3.0-or-later); only fields present in the user's own save are touched.
export const CARE_SAVE = 0xFC8;
export const CARE_LEGACY_SAVE = 0xF80;
export const CARE_MARK = 0xC7;
export const POINTS_LOCK_SAVE = 0xFD2;
export const POINTS_LOCK_MARK = 0xBA;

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
  gen1: { tama: 0x104, level: 0x7C, dirt: 0x142, illnessTimers: 0x17C },
  jade: { tama: 0x108, level: 0x7C, dirt: 0x146, illnessTimers: 0x180 },
  gen3: { tama: 0x114, level: 0x88, dirt: 0x152, illnessTimers: 0x194 },
  neon: { tama: 0x114, level: 0x88, dirt: 0x153, illnessTimers: 0x19C },
};
const SAVE_LAYOUT = {
  gen1: { points: 0xB4, bag: 0x240, poop: 0x140, timers: 0x170, elapsed: 0x18A, stars: 0x1DC, active: 0xDEE000, table: 0x94214, field: 0x1B7 },
  jade: { points: 0xB4, bag: 0x244, poop: 0x144, timers: 0x174, elapsed: 0x18E, stars: 0x1E0, active: 0xDEE000, table: 0x9954C, field: 0x1BB },
  gen3: { points: 0xC0, bag: 0x270, poop: 0x150, timers: 0x188, elapsed: 0x1A2, stars: 0x20C, active: 0xDCE000, table: 0xACBB8, field: 0x1F3 },
  neon: { points: 0xC0, bag: 0x284, poop: 0x151, timers: 0x190, elapsed: 0x1AA, stars: 0x220, active: 0xE4E000, table: 0xAE954, field: null },
};

export const FIELD_NAMES = {
  1: 'Land', 2: 'Water', 3: 'Sky', 4: 'Forest', 5: 'Tropical', 6: 'Glacier',
  7: 'Cosmic Planet', 8: 'New Tamagotchi Planet', 9: 'Tamagotchi Planet',
};

export const PROFILE_FIELD_NAMES = {
  gen1: ['Land', 'Water', 'Sky'],
  jade: ['Land', 'Water', 'Forest'],
  gen3: ['Tropical', 'Glacier', 'Forest'],
  neon: ['Cosmic Planet', 'New Tamagotchi Planet', 'Tamagotchi Planet'],
};

/** Game field IDs (character-record field values) in PROFILE_FIELD_NAMES order. */
export const PROFILE_FIELD_IDS = {
  gen1: [1, 2, 3],
  jade: [1, 2, 4],
  gen3: [5, 6, 4],
  neon: [7, 8, 9],
};

export const MISSION_NAMES = [
  'Feed Meals', 'Feed Snacks', 'Clean Tamas', 'Play Wins', 'Clean Poop', 'Collect Poop',
  'Fast Collections', 'Visit Planets', 'Put to Sleep', 'Wake Tamas', 'Connections', 'Send Gifts',
  'Minigame Wins', 'Earn Points', 'Breeding', 'Egg Hunt Wins', 'Egg Food Types', 'Chef Meals',
  'Land Adults', 'Water Adults', 'Sky Adults', 'Tama Colors',
];
export const MISSION_NAMES_ZH = [
  '喂食正餐', '喂零食', '清洁 Tama', '小游戏获胜', '清理便便', '收集便便',
  '快速收集', '访问星球', '哄睡', '叫醒 Tama', '连接', '送礼物',
  '小游戏胜利', '赚取金币', '培育', '彩蛋狩猎获胜', '蛋食种类', '主厨料理',
  'Land 成年 Tama', 'Water 成年 Tama', 'Sky 成年 Tama', 'Tama 颜色',
];
const MISSION_TARGETS = [500, 500, 100, 100, 100, 1000, 10, 7, 50, 50, 100, 50, 100, 99999, 50, 50, 18, 12, 16, 16, 16, 16];
const MISSION_OFFSETS = [0xB8, 0xBA, 0xBC, 0xBE, 0xC0, 0xC2, 0xC4, 0xC6, 0xC8, 0xCA, 0xCC, 0xCE, 0xD0, 0xD4, 0xD8, 0xDA, 0xDC, 0xDF, 0xE1, 0xE3, 0xE5, 0xE7];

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

export function activeTamaPage(family) {
  return SAVE_LAYOUT[family]?.active ?? null;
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
  const delta = family === 'neon' ? 1 : 0;
  const characterId = u16(page, tama + 4);
  const dirt = page[petLayout.dirt];
  const stage = (page[tama + 0x18] >> 2) & 7;
  const pet = {
    alive: characterId > 0 && characterId < 0xFFFF && stage >= 2 && stage <= 5,
    characterId,
    stage,
    level: page[petLayout.level] & 15,
    age: u16(page, tama + 0xC),
    eyeId: u16(page, tama + 6),
    color: page[tama + 0x19] & 31,
    hunger: page[tama + 0x1C],
    happiness: page[tama + 0x1D],
    sick: page[tama + 0x10] !== 0,
    vitamin: !!(page[tama + 0x14] & 2),
    cleanliness: page[tama + 0x14] & 16 ? 0 : Math.max(0, 3 - dirt),
    fuel: page[tama + 0x1B],
    poop: page[layout.poop],
    meals: page[tama + 0x3A + delta],
    happinessCount: page[tama + 0x3B + delta],
    mistakes: page[tama + 0x1E],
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

function editorNumber(value, max, min = 0) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error('数值超出允许范围');
  }
  return value;
}

export function saveEditorBit(page, bit, value) {
  const at = bit >> 3;
  const mask = 1 << (bit & 7);
  if (value === undefined) return !!(page[at] & mask);
  page[at] = value ? page[at] | mask : page[at] & ~mask;
  return value;
}

export function missionFlagBit(family, index) {
  const shift = family === 'gen3' ? 12 : 0;
  return (0xF4 + shift) * 8 + index;
}

function missionCounter(page, family, index) {
  const shift = family === 'gen3' ? 12 : 0;
  const offset = MISSION_OFFSETS[index] + shift;
  if (index >= 16) {
    let count = 0;
    for (let i = 0; i < MISSION_TARGETS[index]; i++) if (saveEditorBit(page, offset * 8 + i)) count++;
    return count;
  }
  if (index === 13) return u32(page, offset);
  return u16(page, offset);
}

function editMission(page, family, index, complete) {
  editorNumber(index, MISSION_NAMES.length - 1);
  if (family === 'neon') throw new Error('Neon 的任务进度结构不同，暂不支持直接修改');
  const shift = family === 'gen3' ? 12 : 0;
  const flag = missionFlagBit(family, index);
  if (saveEditorBit(page, flag) === complete) return;
  const offset = MISSION_OFFSETS[index] + shift;
  const target = MISSION_TARGETS[index];
  if (index >= 16) {
    for (let i = 0; i < target; i++) saveEditorBit(page, offset * 8 + i, complete);
  } else if (index === 13) {
    const count = u32(page, offset);
    w32(page, offset, complete ? Math.max(count, target) : Math.min(count, target - 1));
  } else {
    const count = u16(page, offset);
    const value = complete ? Math.max(count, target) : Math.min(count, target - 1);
    w16(page, offset, value);
  }
  for (let i = 0; i < 3; i++) saveEditorBit(page, flag - i * 32, complete);
}

function cellIdsFor(page, family, config) {
  if (config?.ids?.length) return config.ids.slice();
  if (family === 'gen3' && page[0xF0F] === 0x5A) return [0, 1, 2, 3, 4, 5];
  return [0, 1, 2];
}

function rawCellIds(page, family, config) {
  const at = PET_LAYOUT[family].tama + 0x21;
  const count = page[at];
  if (count > MAX_CELLS) return null;
  const ids = [...page.subarray(at + 1, at + 1 + count)];
  const split = !!config?.split;
  const legacy = split && page[0xF0F] !== 0x5A && page[0xF04] === 1;
  return ids.map((id) => (legacy && id < 3 && (cellIdsFor(page, family, config).length === 6 || id === 1) ? id + 3 : id));
}

export function analyzeAdvancedSettings(page, family) {
  assertPage(page);
  const layout = SAVE_LAYOUT[family];
  if (!layout) throw new Error('不支持的存档家族');
  const at = PET_LAYOUT[family].tama;
  const knownIds = cellIdsFor(page, family);
  const rawIds = rawCellIds(page, family, { ids: knownIds, split: knownIds.length > 3 });
  const cells = rawIds
    ? {
        ids: knownIds,
        names: knownIds.map((id) => PROFILE_FIELD_NAMES[family]?.[id] || (family === 'gen3'
          ? ['Tropical', 'Glacier', 'Forest', 'Land', 'Water', 'Sky'][id] || `Field ${id}`
          : `Field ${id}`)),
        rawIds,
        counts: knownIds.map((id) => ({ id, count: rawIds.filter((value) => value === id).length })),
        total: rawIds.length,
      }
    : null;
  const missions = family === 'neon' ? [] : MISSION_NAMES.map((name, index) => ({
    index,
    name,
    nameZh: MISSION_NAMES_ZH[index],
    target: MISSION_TARGETS[index],
    complete: saveEditorBit(page, missionFlagBit(family, index)),
    value: missionCounter(page, family, index),
  }));
  const starShift = family === 'neon' ? 13 : 4;
  const starMax = family === 'neon' ? 1023 : 255;
  const stars = Array.from({ length: 5 }, (_, slot) => {
    const word = u32(page, layout.stars + slot * 4);
    return {
      slot,
      used: !!(word & 1),
      age: (word >> starShift) & starMax,
      cause: (word >> 1) & 7,
    };
  });
  const names = PROFILE_FIELD_NAMES[family] || [];
  const ids = PROFILE_FIELD_IDS[family] || [];
  const fieldOffset = layout.field;
  let field = null;
  if (fieldOffset !== null && fieldOffset !== undefined && names.length) {
    const value = page[fieldOffset];
    const six = family === 'gen3' && page[0xF0F] === 0x5A;
    field = {
      supported: !six && !!(names[value] || (value < names.length)),
      six,
      value,
      name: names[value] || `Field ${value}`,
      names: names.slice(),
      ids: ids.slice(),
    };
  }
  return {
    cells,
    missions,
    stars,
    planet: family === 'neon' ? page[0x207] : null,
    planets: family === 'neon' ? page[0x89] & 7 : null,
    field,
  };
}

function clearPetEvent(page, at, event) {
  const byte = event >> 3;
  const mask = ~(1 << (event & 7));
  page[at - 10 + byte] &= mask;
  page[at - 5 + byte] &= mask;
}

function restoreCare(page, family) {
  const pet = PET_LAYOUT[family];
  const at = pet.tama;
  page[at + 0x1C] = 6;
  page[at + 0x1D] = 20;
  page[at + 0x10] = 0;
  page[at + 0x14] &= ~0x10;
  page[pet.dirt] = 0;
  page.fill(0, pet.illnessTimers, pet.illnessTimers + 8);
  page[at - 9] &= ~0x0C;
  page[at - 4] &= ~0x0C;
}

/**
 * Apply a batch of save-field edits to a sealed settings page.  Character/
 * appearance and Tama-own-file work lives in the worker because it touches
 * pages outside the settings block.  The function only changes explicitly
 * supplied fields, so all other progress is preserved.
 */
export function patchAdvancedSettingsPage(page, family, changes, config) {
  assertPage(page);
  const layout = SAVE_LAYOUT[family];
  const petLayout = PET_LAYOUT[family];
  if (!layout || !petLayout) throw new Error('不支持的存档家族');
  const next = new Uint8Array(page);
  const at = petLayout.tama;
  const nextPet = analyzeSettings(next, family).pet;
  if (!nextPet.alive && (changes.body !== undefined || changes.eyes !== undefined ||
      changes.bodyColor !== undefined || changes.restoreCare || changes.age !== undefined ||
      changes.hunger !== undefined || changes.happiness !== undefined || changes.sick !== undefined ||
      changes.vitamin !== undefined || changes.cleanliness !== undefined)) {
    throw new Error('当前存档没有可修改的宠物');
  }
  if (changes.points !== undefined) w32(next, layout.points, editorNumber(changes.points, MAX_TAMAPOINTS));
  if (changes.items) {
    for (const entry of changes.items) {
      if (!Array.isArray(entry) || entry.length !== 2) throw new Error('道具数量修改格式错误');
      const [slot, count] = entry;
      if (!Number.isInteger(slot) || slot < 0 || slot >= BAG_SLOTS) throw new Error('道具槽位越界');
      if (u16(next, layout.bag + slot * 2) === 0 || u16(next, layout.bag + slot * 2) === 0xFFFF) {
        throw new Error('道具槽位是空的');
      }
      const offset = layout.bag + BAG_COUNT_OFFSET + (slot >> 1);
      const shift = (slot & 1) * 4;
      next[offset] = (next[offset] & ~(0xF << shift)) | (editorNumber(count, MAX_ITEM_COUNT) << shift);
    }
  }
  if (changes.level !== undefined) {
    const level = editorNumber(changes.level, MAX_LEVEL);
    const neon = family === 'neon';
    next[petLayout.level] = !neon && level > nextPet.level
      ? (next[petLayout.level] & 0xF0) | level
      : level * 17;
  }
  if (changes.age !== undefined) w16(next, at + 0xC, editorNumber(changes.age, MAX_AGE));
  if (changes.restoreCare) restoreCare(next, family);
  if (changes.hunger !== undefined) {
    const hunger = editorNumber(changes.hunger, MAX_HUNGER);
    next[at + 0x1C] = hunger;
    if (family !== 'neon' && hunger === 6) {
      clearPetEvent(next, at, 0x11);
      next.fill(0, at + 0x40, at + 0x42);
      const timer = petLayout.illnessTimers + 8;
      next.fill(0, timer, timer + 4);
    }
  }
  if (changes.happiness !== undefined) {
    const happiness = editorNumber(changes.happiness, MAX_HAPPINESS);
    next[at + 0x1D] = happiness;
    if (family !== 'neon' && happiness === 20) clearPetEvent(next, at, 0x12);
  }
  if (changes.fuel !== undefined) next[at + 0x1B] = editorNumber(changes.fuel, MAX_FUEL);
  if (changes.meals !== undefined) next[at + 0x3A + (family === 'neon' ? 1 : 0)] = editorNumber(changes.meals, MAX_MEALS);
  if (changes.happinessCount !== undefined) {
    next[at + 0x3B + (family === 'neon' ? 1 : 0)] = editorNumber(changes.happinessCount, MAX_MEALS);
  }
  if (changes.cleanliness !== undefined) {
    const dirt = 3 - editorNumber(changes.cleanliness, MAX_CLEANLINESS);
    next[petLayout.dirt] = dirt;
    next[at + 0x14] = (next[at + 0x14] & ~16) | (dirt === 3 ? 16 : 0);
  }
  if (changes.sick !== undefined) {
    if (typeof changes.sick !== 'boolean') throw new Error('健康状态必须是开/关');
    next[at + 0x10] = changes.sick ? 2 : 0;
    next.fill(0, petLayout.illnessTimers, petLayout.illnessTimers + 8);
    next[at - 9] &= ~12;
    next[at - 4] &= ~12;
  }
  if (changes.vitamin !== undefined) {
    if (typeof changes.vitamin !== 'boolean') throw new Error('维生素状态必须是开/关');
    next[at + 0x14] = changes.vitamin ? (next[at + 0x14] & 16) | 2 : next[at + 0x14] & ~2;
  }
  if (changes.mistakes !== undefined) {
    const count = editorNumber(changes.mistakes, MAX_MISTAKES);
    const visible = Math.min(count, 6);
    for (let i = 0; i < 6; i++) {
      if (i >= visible) next[at + 0x34 + i] = 0;
      else if (i >= next[at + 0x33] || !next[at + 0x34 + i]) next[at + 0x34 + i] = 0x11;
    }
    next[at + 0x33] = visible;
    next[at + 0x1E] = count;
  }
  if (changes.clearPoop) {
    next.fill(0, layout.timers, layout.timers + 12);
    next.fill(0, layout.poop, layout.poop + 2);
    next.fill(0, layout.elapsed, layout.elapsed + 2);
    for (const origin of [at - 10, at - 5]) {
      next[origin + 1] &= ~64;
      next[origin + 2] &= ~1;
    }
  }
  if (changes.field !== undefined) {
    const names = PROFILE_FIELD_NAMES[family] || [];
    const fieldOffset = layout.field;
    if (fieldOffset === null || fieldOffset === undefined || !names.length) throw new Error('当前版本没有当前区域字段');
    if (family === 'gen3' && next[0xF0F] === 0x5A && changes.sixSet === undefined) throw new Error('六区域 ROM 的当前区域切换需使用区域存档功能，暂不支持直接改写');
    const value = editorNumber(changes.field, names.length - 1);
    next[fieldOffset] = value;
  }
  if (changes.sixSet !== undefined) {
    if (family !== 'gen3') throw new Error('只有 Tropical/Glacier 六区域 ROM 有六区域组切换');
    next[0xF04] = changes.sixSet ? 1 : 0;
  }
  if (changes.cells) {
    const known = cellIdsFor(next, family, config);
    const before = rawCellIds(next, family, { ids: known, split: known.length > 3 });
    if (!before) throw new Error('当前存档的区域列表无法识别');
    const counts = new Map();
    for (const entry of changes.cells) {
      if (!Array.isArray(entry) || entry.length !== 2) throw new Error('区域数量格式错误');
      const [id, count] = entry;
      if (!known.includes(id)) throw new Error('未知的生态区域编号');
      counts.set(id, editorNumber(count, MAX_CELLS));
    }
    const rest = before.filter((id) => !counts.has(id));
    for (const [id, count] of counts) rest.push(...Array(count).fill(id));
    if (rest.length > MAX_CELLS) throw new Error('基因/Cell 数量总和超过 11');
    if (config?.split && next[0xF0F] !== 0x5A) {
      next.fill(0, 0xF10, known.length === 6 ? 0xF71 : 0xF11);
      next[0xF0F] = 0x5A;
    }
    next[at + 0x21] = rest.length;
    next.set(rest, at + 0x22);
  }
  if (changes.missions) {
    if (family === 'neon') throw new Error('Neon 的任务进度结构不同，暂不支持直接修改');
    for (const entry of changes.missions) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[1] !== 'boolean') {
        throw new Error('任务修改格式错误');
      }
      editMission(next, family, entry[0], entry[1]);
    }
  }
  if (changes.book) {
    for (const entry of changes.book) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[1] !== 'boolean') {
        throw new Error('图鉴修改格式错误');
      }
      editorNumber(entry[0], 0x10000);
      saveEditorBit(next, entry[0], entry[1]);
    }
  }
  if (changes.bookViewed) {
    for (const entry of changes.bookViewed) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[1] !== 'boolean') {
        throw new Error('图鉴浏览状态格式错误');
      }
      editorNumber(entry[0], 0x10000);
      saveEditorBit(next, entry[0], entry[1]);
    }
  }
  if (changes.planet !== undefined || changes.planets !== undefined) {
    if (family !== 'neon') throw new Error('星球访问字段只存在于 Neon Planets');
    const current = analyzeAdvancedSettings(next, family);
    if (!current) throw new Error('Neon 存档结构无法识别');
    const planet = editorNumber(changes.planet ?? current.planet ?? 0, 2);
    const access = editorNumber(changes.planets ?? current.planets ?? 0, 7);
    if (!(access & (1 << planet))) throw new Error('需要先解锁当前星球');
    next[0x89] = (next[0x89] & ~7) | access;
    if (planet !== current.planet) {
      next[0x207] = planet;
      next.fill(0, 0x162, 0x168);
      if ((next[petLayout.level] & 15) === 4) next[petLayout.level] = 0x45;
    }
  }
  sealSettings(next);
  return next;
}

/** Build the Tama File (book) roster and current bit state for the three
 * standard fields of the loaded ROM.  Names come from the ROM character table. */
export function buildBookRoster(catalog, family, page) {
  if (!Array.isArray(catalog) || !catalog.length || family === 'neon') {
    return { supported: false, fields: [], entries: [] };
  }
  const profileNames = PROFILE_FIELD_NAMES[family];
  if (!profileNames) return { supported: false, fields: [], entries: [] };
  const entries = [];
  const fields = [];
  profileNames.forEach((title, fieldIndex) => {
    const group = catalog.filter((entry) => entry.stage >= 3 && entry.fieldName === title);
    const header = family === 'gen3' ? 0x94 + 4 * fieldIndex
      : 0x88 + 4 * fieldIndex;
    const useCharacterNumber = family === 'gen1';
    fields.push({ index: fieldIndex, title, count: group.length });
    group.forEach((character, index) => {
      const bit = header * 8 + (useCharacterNumber ? character.id % 1000 : index);
      entries.push({
        bit,
        viewed: bit + 128,
        id: character.id,
        name: character.name,
        field: fieldIndex,
        fieldTitle: title,
        index,
        unlocked: !!(page[bit >> 3] & (1 << (bit & 7))),
        viewedUnlocked: !!(page[(bit + 128) >> 3] & (1 << ((bit + 128) & 7))),
      });
    });
  });
  return { supported: true, fields, entries };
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

// ---------------------------------------------------------------------------
// Character catalog (names/fields from the user's own ROM).  The asset archive
// starts at 0x111000; its first file holds the 30-byte character records.
// This mirrors ParaLab's verified table layout.  No names or sprites are
// bundled with the site.
// ---------------------------------------------------------------------------

const CHARACTER_ARC_BASE = 0x111000;
const ARC_MAGIC = 0x32435241;

function arcFiles(image) {
  if (!image || image.length < CHARACTER_ARC_BASE + 32) return null;
  if (u32(image, CHARACTER_ARC_BASE) !== ARC_MAGIC) return null;
  const length = u32(image, CHARACTER_ARC_BASE + 8);
  const count = u32(image, CHARACTER_ARC_BASE + 12);
  if (length > image.length - CHARACTER_ARC_BASE - 16 || count < 1 || count > 64 ||
      count > Math.floor(length / 16)) return null;
  const files = [];
  for (let i = 0; i < count; i++) {
    const entry = CHARACTER_ARC_BASE + 16 + 16 * i;
    const offset = u32(image, entry + 4);
    const uncompressed = u32(image, entry + 12);
    if (offset < 16 + 16 * count || offset + uncompressed > 16 + length) return null;
    files.push(image.subarray(CHARACTER_ARC_BASE + offset, CHARACTER_ARC_BASE + offset + uncompressed));
  }
  return files;
}

function characterTable(data) {
  if (!data || data.length < 16) return [];
  const count = u32(data, 0);
  for (let table = 0; table < Math.min(count, 40); table++) {
    const start = u32(data, 4 + 4 * table) * 2;
    const end = u32(data, 8 + 4 * table) * 2;
    if (end <= start || end > data.length || (end - start) % 30 !== 0 ||
        end - start < 60 || u16(data, start) !== 0xFFFF || u16(data, start + 30) !== 1000) continue;
    const records = [];
    for (let offset = start; offset < end; offset += 30) {
      records.push({
        id: u16(data, offset),
        name: u16(data, offset + 4) + 1,
        stage: u16(data, offset + 6),
        field: u16(data, offset + 14),
      });
    }
    return records;
  }
  return [];
}

/**
 * Characters offered by the game and the Tama File.  Returns [] rather than
 * guessing when the ROM's character/text tables cannot be read.  Field numbers
 * are the game's raw field IDs (see FIELD_NAMES).
 */
export function scanCharacterCatalog(image, edition) {
  if (!image || image.length !== 0x1000000 || edition < 1 || edition > 8) return [];
  const files = arcFiles(image);
  if (!files || !files[0]) return [];
  const textTable = catalogTextTable(image);
  const records = characterTable(files[0]);
  if (!records.length) return [];
  const characters = [];
  for (const record of records) {
    if (record.id < 1001 || record.id > 4999 || record.stage < 2 || record.stage > 5) continue;
    if (record.stage !== 2 && !FIELD_NAMES[record.field]) continue;
    const name = (textTable >= 0 ? catalogString(image, textTable, record.name) : '') || `NO. ${record.id}`;
    const fieldName = FIELD_NAMES[record.field] || '';
    characters.push({
      id: record.id,
      name: name.replace(/\s+/g, ' '),
      stage: record.stage,
      field: record.field,
      fieldName,
    });
  }
  return characters;
}

// ---------------------------------------------------------------------------
// Appearance rebuild patch.  Vanilla code already has the active-Tama record
// and the rebuild routine; ParaLab's in-place 54-byte patch preserves the
// settings' eyes/colour when the pending marker (0xFF000000 at record +0x10C)
// is set.  We apply it to the emulated flash only, never to the base ROM file.
// ---------------------------------------------------------------------------

export const APPEARANCE_PENDING = 0xFF000000;
const APPEARANCE_REBUILD = [
  {
    family: 'gen1', offset: 0x41E84, flag: '41f69c31', record: 'de02', delta: 'f861',
    stock: '41f69c30c1f60000b0f805000009c007e8b1ffe740f6a031c1f60001b1f80401a1f806010120a1f80e0191f8190140f01f0081f81901',
  },
  {
    family: 'jade', offset: 0x43E8C, flag: '41f69c31', record: 'de02', delta: 'f461',
    stock: '41f69c30c1f60000b0f805000009c007e8b1ffe740f6a031c1f60001b1f80801a1f80a010120a1f8120191f81d0140f01f0081f81d01',
  },
  {
    family: 'gen3', offset: 0x48A50, flag: '41f6e431', record: 'dc02', delta: 'e861',
    stock: '41f6e430c1f60000b0f805000009c007e8b1ffe740f6e831c1f60001b1f81401a1f816010120a1f81e0191f8290140f01f0081f82901',
  },
  {
    family: 'neon', offset: 0x4902C, flag: '41f29021', record: 'e402', delta: 'e861',
    stock: '41f29020c1f60000b0f805000009c007e8b1ffe740f29421c1f60001b1f81401a1f816010120a1f81e0191f8290140f01f0081f82901',
  },
].map((entry) => ({
  ...entry,
  stock: Uint8Array.from(entry.stock.match(/../g), (byte) => parseInt(byte, 16)),
  patched: Uint8Array.from((entry.flag + 'c1f600014879c0061fd54ef20c12c6f2' + entry.record +
    '1268b2f17f4f0bd0a1f6' + entry.delta + '0888488001204881487d40f01f00487500bf00bf')
    .match(/../g), (byte) => parseInt(byte, 16)),
}));

export function appearancePatchInfo(image, family) {
  const profile = APPEARANCE_REBUILD.find((entry) => entry.family === family);
  const layout = SAVE_LAYOUT[family];
  if (!profile || !layout || !image || image.length !== 0x1000000) return { supported: false, reason: '不支持的版本' };
  const table = u32(image, layout.table);
  if (table !== ((0x60000000 + layout.active) >>> 0)) {
    return { supported: false, reason: '当前 ROM 没有可用的外观重建表' };
  }
  const current = image.subarray(profile.offset, profile.offset + profile.stock.length);
  const equal = (expected) => expected.every((byte, index) => current[index] === byte);
  const status = equal(profile.stock) ? 'stock' : equal(profile.patched) ? 'patched' : 'unknown';
  return {
    supported: true,
    status,
    page: profile.offset & ~0xFFF,
    offset: profile.offset & 0xFFF,
    length: profile.stock.length,
  };
}

/** Return a copy of a code page with the appearance rebuild installed. */
export function installAppearancePatch(page, family) {
  assertPage(page);
  const profile = APPEARANCE_REBUILD.find((entry) => entry.family === family);
  if (!profile) throw new Error('不支持的版本');
  const offset = profile.offset & 0xFFF;
  const current = page.subarray(offset, offset + profile.stock.length);
  const equal = (expected) => expected.every((byte, index) => current[index] === byte);
  if (equal(profile.patched)) return new Uint8Array(page);
  if (!equal(profile.stock)) throw new Error('ROM 外观重建代码与原版不符；未安装补丁');
  const next = new Uint8Array(page);
  next.set(profile.patched, offset);
  return next;
}

/**
 * Update the pet appearance fields in the settings page.  The caller installs
 * the rebuild code and sets the pending marker on the active-Tama record.  The
 * body/eyes are validated against the ROM character table by the worker.
 */
export function patchAppearanceSettingsPage(page, family, appearance, catalog) {
  assertPage(page);
  const layout = SAVE_LAYOUT[family];
  const petLayout = PET_LAYOUT[family];
  if (!layout || !petLayout) throw new Error('不支持的存档家族');
  const info = analyzeSettings(page, family).pet;
  if (!info.alive) throw new Error('当前存档没有可修改的宠物');
  const body = editorNumber(appearance.body, 4999, 1001);
  const eyes = editorNumber(appearance.eyes, 4999, 1001);
  const stage = editorNumber(appearance.stage, 5, 2);
  const color = appearance.color === 31 ? 31 : editorNumber(appearance.color, 15);
  const known = (id) => Array.isArray(catalog) && catalog.some((entry) => entry.id === id && entry.stage === stage);
  if ((body !== info.characterId || stage !== info.stage) && !known(body)) {
    throw new Error('所选宠物角色不存在或阶段不匹配');
  }
  if ((eyes !== info.eyeId || stage !== info.stage) && !known(eyes)) {
    throw new Error('所选眼睛不存在或阶段不匹配');
  }
  const at = petLayout.tama;
  const next = new Uint8Array(page);
  next[at + 4] = body & 255;
  next[at + 5] = body >> 8;
  next[at + 6] = eyes & 255;
  next[at + 7] = eyes >> 8;
  next[at + 0x19] = (next[at + 0x19] & ~31) | color;
  if (stage !== info.stage) {
    next[at + 0x18] = (next[at + 0x18] & ~0x1C) | (stage << 2);
    if (family !== 'neon') {
      next.fill(0, at + 0x48, at + 0x4C);
      next[at + 0x14] &= 16;
      next.fill(0, at + 0x15, at + 0x18);
      next.fill(0, at - 12, at - 10);
      for (const event of [1, 19, 20, 28]) clearPetEvent(next, at, event);
    }
  }
  sealSettings(next);
  return next;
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
