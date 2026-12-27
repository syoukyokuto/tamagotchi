// Online character/appearance previews.
//
// The actual character art (body/eyes/mouth sprites, palette index maps and
// per-character palettes) is loaded on demand from the fan TamaParaGenerator v2
// site.  That project / the underlying game art is not distributed in this
// repository.  The composition code below mirrors its preview layout:
// body + eyes + mouth with the body's eye/mouth offsets, plus palette tinting
// of the body and mouth sprites.  No game ROM, save or device key is involved.

const PREVIEW_BASE = 'https://iceomort.github.io/tamaparageneratorv2/';

// Game colour IDs 0..15, plus 31 = original palette.  Names follow the game /
// ParaLab's palette labels (the generator's English names differ slightly).
export const COLOR_NAMES = [
  '红色', '粉红色', '洋红色', '紫色', '蓝色', '青色', '绿色', '黄色',
  '橘色', '玫瑰色', '薰衣草紫', '天蓝色', '莱姆绿', '奶油色', '白色', '灰色',
];

let dataPromise = null;
let previewData = null;
let spritePalettes = null;
let colorEntriesCache = null;
let lastPreviewFailure = 0;
const imageCache = new Map();
const indexMapCache = new Map();
const compositionCache = new Map();

async function fetchJson(name) {
  const response = await fetch(PREVIEW_BASE + name, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`预览数据 HTTP ${response.status}`);
  return response.json();
}

async function ensureData() {
  if (previewData) return previewData;
  if (dataPromise) return dataPromise;
  if (lastPreviewFailure && Date.now() - lastPreviewFailure < 60_000) {
    throw new Error('预览源暂不可用');
  }
  dataPromise = Promise.all([fetchJson('data.json'), fetchJson('sprite-palettes.json')])
    .then(([data, palettes]) => {
      previewData = {
        characters: new Map(data.Characters.map((character) => [character.Id, character])),
        palettes: data.Palettes,
      };
      spritePalettes = palettes;
      return previewData;
    })
    .catch((error) => {
      lastPreviewFailure = Date.now();
      dataPromise = null;
      throw error;
    });
  return dataPromise;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('预览图片加载失败'));
    image.src = url;
  });
}

function imageFor(id, kind) {
  const key = `${id}:${kind}`;
  if (!imageCache.has(key)) {
    const path = kind === 'eyes'
      ? `${PREVIEW_BASE}images/${id}_eyes.png`
      : `${PREVIEW_BASE}sprites/${id}_${kind}.png`;
    imageCache.set(key, loadImage(path));
  }
  return imageCache.get(key);
}

function readIndexMap(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const indices = new Uint8Array(canvas.width * canvas.height);
  const opaque = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < indices.length; i++) {
    indices[i] = pixels[i * 4];
    opaque[i] = pixels[i * 4 + 3] ? 1 : 0;
  }
  return { width: canvas.width, height: canvas.height, indices, opaque };
}

async function indexMapFor(id, kind) {
  const key = `${id}:${kind}`;
  if (!indexMapCache.has(key)) {
    indexMapCache.set(key, imageFor(id, kind).then(readIndexMap));
  }
  return indexMapCache.get(key);
}

function buildPalette(original, colors) {
  const palette = original.map((color) => color.slice(0, 3));
  for (let i = 0; i < Math.floor(colors.length / 4); i++) {
    if (i < palette.length) palette[i] = [colors[i * 4], colors[i * 4 + 1], colors[i * 4 + 2]];
  }
  return palette;
}

function recolour(map, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = map.width;
  canvas.height = map.height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(map.width, map.height);
  for (let i = 0; i < map.indices.length; i++) {
    if (!map.opaque[i]) continue;
    const rgb = palette[map.indices[i]] || [0, 0, 0];
    image.data[i * 4] = rgb[0];
    image.data[i * 4 + 1] = rgb[1];
    image.data[i * 4 + 2] = rgb[2];
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function paletteForColor(value) {
  if (value === 31) return previewData.palettes[0];
  const entry = previewData.palettes[value + 1];
  return entry || previewData.palettes[0];
}

async function composition(bodyId, eyesId, colorValue) {
  const cacheKey = `${bodyId}:${eyesId}:${colorValue}`;
  if (compositionCache.has(cacheKey)) return compositionCache.get(cacheKey);
  const body = previewData.characters.get(bodyId);
  const eyes = previewData.characters.get(eyesId);
  if (!body || !eyes) throw new Error('角色预览数据中缺少该角色');
  const original = spritePalettes[String(bodyId)];
  if (!original) throw new Error('缺少该角色的调色板');
  const [bodyMap, mouthMap, eyesImage] = await Promise.all([
    indexMapFor(bodyId, 'body'),
    indexMapFor(bodyId, 'mouth'),
    imageFor(eyesId, 'eyes'),
  ]);
  const drawOffset = [0, 0];
  for (const property of ['EyePos', 'MouthPos']) {
    for (let i = 0; i < 2; i++) {
      if (body[property][i] < drawOffset[i]) drawOffset[i] = body[property][i];
    }
  }
  drawOffset[0] = -drawOffset[0];
  drawOffset[1] = -drawOffset[1];
  const dimensions = [0, 0];
  for (const part of [bodyMap, { width: eyesImage.width, height: eyesImage.height }, mouthMap]) {
    dimensions[0] = Math.max(dimensions[0], part.width + drawOffset[0]);
    dimensions[1] = Math.max(dimensions[1], part.height + drawOffset[1]);
  }
  const canvas = document.createElement('canvas');
  canvas.width = dimensions[0];
  canvas.height = dimensions[1];
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  const color = paletteForColor(colorValue);
  const bodyPalette = buildPalette(original.body, color.Colors);
  const mouthPalette = buildPalette(original.mouth, color.Colors);
  context.drawImage(recolour(bodyMap, bodyPalette), drawOffset[0], drawOffset[1]);
  context.drawImage(eyesImage, drawOffset[0] + body.EyePos[0], drawOffset[1] + body.EyePos[1]);
  context.drawImage(recolour(mouthMap, mouthPalette), drawOffset[0] + body.MouthPos[0], drawOffset[1] + body.MouthPos[1]);
  const result = { canvas, width: canvas.width, height: canvas.height };
  compositionCache.set(cacheKey, result);
  return result;
}

/** Draw the composed Tama into `canvas`.  colorValue is 0..15, or 31 for the
 * character's original palette. */
export async function renderTama(canvas, bodyId, eyesId, colorValue) {
  if (!canvas) return;
  await ensureData();
  const result = await composition(bodyId, eyesId, colorValue);
  canvas.width = result.width;
  canvas.height = result.height;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(result.canvas, 0, 0);
}

/** A Tama using its own body, eyes and mouth (Tama File / picker thumbnail). */
export async function renderThumbnail(canvas, id) {
  return renderTama(canvas, id, id, 31);
}

function swatchGradient(colors) {
  if (!colors || !colors.length) {
    return 'conic-gradient(from 45deg, #ff8a80, #ffd180, #ffff8d, #b9f6ca, #80d8ff, #b388ff, #ff8a80)';
  }
  const stops = [];
  for (const index of [2, 3, 4, 5, 7]) {
    const offset = index * 4;
    if (offset + 2 < colors.length) stops.push(`rgb(${colors[offset]}, ${colors[offset + 1]}, ${colors[offset + 2]})`);
  }
  return stops.length ? `linear-gradient(135deg, ${stops.join(', ')})` : 'conic-gradient(from 45deg, #ff8a80, #ffd180, #b9f6ca, #80d8ff, #b388ff, #ff8a80)';
}

/** Color choices with real game palette swatches.  Value 31 is the original
 * palette; 0..15 are the sixteen tint palettes in game order. */
export async function colorEntries() {
  if (colorEntriesCache) return colorEntriesCache;
  await ensureData();
  const entries = [{
    value: 31,
    name: '原色',
    colors: [],
    style: swatchGradient([]),
  }];
  for (let value = 0; value < 16; value++) {
    const palette = previewData.palettes[value + 1];
    entries.push({
      value,
      name: COLOR_NAMES[value],
      colors: palette?.Colors || [],
      style: swatchGradient(palette?.Colors || []),
    });
  }
  colorEntriesCache = entries;
  return entries;
}

/** True when the remote preview source is reachable.  A failed fetch clears
 * the promise so a later network recovery can retry. */
export async function previewAvailable() {
  try { await ensureData(); return true; } catch (_) { return false; }
}

export { PREVIEW_BASE };
