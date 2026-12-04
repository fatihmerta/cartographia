import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const ARTIFACT_DIR = process.env.RAW_ASSETS_DIR || path.resolve('raw_assets');
const STAMPS_OUT = path.resolve('public/assets/stamps');
const TEXTURES_OUT = path.resolve('public/assets/textures');

const SHEETS = [
  {
    file: 'sheet_mountains_1796416201535.jpg',
    items: [
      { id: 'mountain_snow_range', holes: false },
      { id: 'mountain_rocky_cluster', holes: false },
      { id: 'mountain_volcano', holes: false },
      { id: 'mountain_lone_peak', holes: false },
      { id: 'hills_green', holes: false },
      { id: 'desert_mesa', holes: false },
      { id: 'highland_ridge', holes: false },
      { id: 'glacier_peaks', holes: false },
      { id: 'hills_autumn', holes: false },
    ],
  },
  {
    file: 'sheet_forests_clean_1796416218973.jpg',
    items: [
      { id: 'forest_pine', holes: false },
      { id: 'forest_oak', holes: false },
      { id: 'forest_autumn', holes: false },
      { id: 'forest_haunted', holes: true },
      { id: 'forest_winter_pine', holes: false },
      { id: 'desert_oasis', holes: true },
      { id: 'world_tree', holes: true },
      { id: 'swamp_cypress', holes: true },
      { id: 'cliff_waterfall', holes: false },
    ],
  },
  {
    file: 'sheet_settlements_1796416203879.jpg',
    items: [
      { id: 'city_capital', holes: false },
      { id: 'castle_fortress', holes: false },
      { id: 'town_walled', holes: false },
      { id: 'village_hamlet', holes: true },
      { id: 'port_harbor', holes: false },
      { id: 'rocky_keep', holes: false },
      { id: 'elven_citadel', holes: false },
      { id: 'dwarven_gate', holes: false },
      { id: 'desert_city', holes: false },
    ],
  },
  {
    file: 'sheet_landmarks_1796416203569.jpg',
    items: [
      { id: 'wizard_tower', holes: false },
      { id: 'castle_ruins', holes: true },
      { id: 'lighthouse', holes: false },
      { id: 'stone_bridge', holes: true },
      { id: 'watchtower', holes: true },
      { id: 'gothic_abbey', holes: false },
      { id: 'stone_circle', holes: true },
      { id: 'mine_entrance', holes: false },
      { id: 'army_camp', holes: true },
    ],
  },
  {
    file: 'sheet_nautical_1796416202129.jpg',
    items: [
      { id: 'ship_galleon', holes: true },
      { id: 'ship_viking', holes: true },
      { id: 'sea_serpent', holes: true },
      { id: 'sea_kraken', holes: true },
      { id: 'fantasy_dragon', holes: false },
      { id: 'compass_rose', holes: true },
      { id: 'scroll_banner', holes: false },
      { id: 'battle_swords', holes: true },
      { id: 'skull_danger', holes: true },
    ],
  },
  {
    file: 'sheet_wonders_1796417594200.jpg',
    items: [
      { id: 'canyon_chasm', holes: false },
      { id: 'iceberg_floes', holes: false },
      { id: 'crystal_cavern', holes: false },
      { id: 'dragon_skeleton', holes: true },
      { id: 'hot_springs', holes: false },
      { id: 'sand_dunes', holes: false },
      { id: 'sea_stacks', holes: false },
      { id: 'meteor_crater', holes: false },
      { id: 'floating_island', holes: false },
    ],
  },
  {
    file: 'sheet_civilization_1796417597515.jpg',
    items: [
      { id: 'viking_fort', holes: true },
      { id: 'windmill_farm', holes: false },
      { id: 'grand_colosseum', holes: false },
      { id: 'stone_aqueduct', holes: true },
      { id: 'cliff_fortress', holes: false },
      { id: 'nomad_yurts', holes: true },
      { id: 'colossus_statue', holes: false },
      { id: 'harbor_shipyard', holes: false },
      { id: 'border_gatehouse', holes: false },
    ],
  },
  {
    file: 'sheet_lore_1796417594083.jpg',
    items: [
      { id: 'necromancer_citadel', holes: false },
      { id: 'arcane_portal', holes: false },
      { id: 'winged_griffin', holes: false },
      { id: 'sea_leviathan', holes: false },
      { id: 'trade_caravan', holes: true },
      { id: 'heraldic_crest', holes: false },
      { id: 'compass_silver', holes: true },
      { id: 'treasure_chest', holes: false },
      { id: 'scale_bar', holes: false },
    ],
  },
  {
    file: 'sheet_parchment_1_1796418828825.jpg',
    inkMode: true,
    items: [
      { id: 'parch_mountain_range', holes: true },
      { id: 'parch_lone_peak', holes: true },
      { id: 'parch_hills', holes: true },
      { id: 'parch_pine_forest', holes: true },
      { id: 'parch_deciduous_woods', holes: true },
      { id: 'parch_walled_city', holes: true },
      { id: 'parch_castle', holes: true },
      { id: 'parch_village', holes: true },
      { id: 'parch_ruins', holes: true },
    ],
  },
  {
    file: 'sheet_parchment_2_1796418828206.jpg',
    inkMode: true,
    items: [
      { id: 'parch_galleon', holes: true },
      { id: 'parch_sea_serpent', holes: true },
      { id: 'parch_compass', holes: true },
      { id: 'parch_cartouche', holes: true },
      { id: 'parch_zephyr_wind', holes: true },
      { id: 'parch_dragon', holes: true },
      { id: 'parch_battle_crest', holes: true },
      { id: 'parch_lighthouse', holes: true },
      { id: 'parch_flourish', holes: true },
    ],
  },
  {
    file: 'sheet_single_pines_1796421004006.jpg',
    items: [
      { id: 'tree_pine_1', holes: false },
      { id: 'tree_pine_2', holes: false },
      { id: 'tree_pine_3', holes: false },
      { id: 'tree_pine_4', holes: true },
      { id: 'tree_pine_5', holes: false },
      { id: 'tree_winter_1', holes: false },
      { id: 'tree_winter_2', holes: false },
      { id: 'tree_winter_3', holes: false },
      { id: 'tree_winter_4', holes: false },
    ],
  },
  {
    file: 'sheet_single_broadleaf_1796421005232.jpg',
    items: [
      { id: 'tree_oak_1', holes: false },
      { id: 'tree_oak_2', holes: false },
      { id: 'tree_oak_3', holes: false },
      { id: 'tree_autumn_1', holes: false },
      { id: 'tree_autumn_2', holes: false },
      { id: 'tree_autumn_3', holes: false },
      { id: 'tree_dead_1', holes: true },
      { id: 'tree_dead_2', holes: true },
      { id: 'tree_palm_1', holes: true },
    ],
  },
  {
    file: 'sheet_single_mountains_1796421003919.jpg',
    items: [
      { id: 'peak_snow_1', holes: false },
      { id: 'peak_snow_2', holes: false },
      { id: 'peak_snow_3', holes: false },
      { id: 'peak_snow_4', holes: false },
      { id: 'peak_rock_1', holes: false },
      { id: 'peak_rock_2', holes: false },
      { id: 'peak_rock_3', holes: false },
      { id: 'hill_single_green', holes: false },
      { id: 'hill_single_brown', holes: false },
    ],
  },
  {
    file: 'sheet_single_parchment_1796421007682.jpg',
    inkMode: true,
    items: [
      { id: 'parch_peak_1', holes: true },
      { id: 'parch_peak_2', holes: true },
      { id: 'parch_peak_3', holes: true },
      { id: 'parch_pine_1', holes: true },
      { id: 'parch_pine_2', holes: true },
      { id: 'parch_pine_3', holes: true },
      { id: 'parch_oak_1', holes: true },
      { id: 'parch_gnarled_1', holes: true },
      { id: 'parch_hill_1', holes: true },
    ],
  },
];

function isNearWhite(r, g, b, threshold = 240, maxSat = 18) {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  return minC >= threshold && (maxC - minC) <= maxSat;
}

function findSmartSplits(data, width, height, channels) {
  const findBestAxisSplit = (isHorizontal, targetPos, searchRadius) => {
    let bestPos = targetPos;
    let bestScore = Infinity;
    const minP = Math.max(10, targetPos - searchRadius);
    const maxP = Math.min((isHorizontal ? height : width) - 10, targetPos + searchRadius);

    for (let p = minP; p <= maxP; p++) {
      let inkCount = 0;
      const len = isHorizontal ? width : height;
      for (let i = 0; i < len; i++) {
        const x = isHorizontal ? i : p;
        const y = isHorizontal ? p : i;
        const idx = (y * width + x) * channels;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        if (!isNearWhite(r, g, b, 232, 24)) {
          inkCount++;
        }
      }
      // Small preference for staying close to nominal 1/3 or 2/3 when tied at 0 ink
      const score = inkCount * 1000 + Math.abs(p - targetPos);
      if (score < bestScore) {
        bestScore = score;
        bestPos = p;
      }
    }
    return bestPos;
  };

  const x1 = findBestAxisSplit(false, Math.round(width / 3), Math.round(width * 0.06));
  const x2 = findBestAxisSplit(false, Math.round((2 * width) / 3), Math.round(width * 0.06));
  const y1 = findBestAxisSplit(true, Math.round(height / 3), Math.round(height * 0.06));
  const y2 = findBestAxisSplit(true, Math.round((2 * height) / 3), Math.round(height * 0.06));

  return {
    xs: [0, x1, x2, width],
    ys: [0, y1, y2, height],
  };
}

function removeWhiteBackground(rgba, w, h, removeInteriorPureWhite) {
  const visited = new Uint8Array(w * h);
  const isBg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const whiteDist = (idx4) => {
    const r = rgba[idx4];
    const g = rgba[idx4 + 1];
    const b = rgba[idx4 + 2];
    const dr = 255 - r;
    const dg = 255 - g;
    const db = 255 - b;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const tryEnqueue = (x, y) => {
    const p = y * w + x;
    if (visited[p]) return;
    const idx4 = p * 4;
    const r = rgba[idx4], g = rgba[idx4 + 1], b = rgba[idx4 + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    // Exterior flood threshold: catches pure white & very light JPEG white artifacts
    if (whiteDist(idx4) < 42 && (maxC - minC) < 22) {
      visited[p] = 1;
      isBg[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x < w - 1) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y < h - 1) tryEnqueue(x, y + 1);
  }

  // Optional interior pure-white hole removal for open geometry stamps
  if (removeInteriorPureWhite) {
    for (let p = 0; p < w * h; p++) {
      if (isBg[p]) continue;
      const idx4 = p * 4;
      const r = rgba[idx4], g = rgba[idx4 + 1], b = rgba[idx4 + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (minC >= 245 && (maxC - minC) <= 10) {
        isBg[p] = 1;
      }
    }
  }

  // Apply transparency to bg pixels
  for (let p = 0; p < w * h; p++) {
    if (isBg[p]) {
      rgba[p * 4 + 3] = 0;
    }
  }

  // Smooth anti-aliasing + color de-fringing on 2-pixel fringe bordering transparent background
  const alphaCopy = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) alphaCopy[p] = rgba[p * 4 + 3];

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (alphaCopy[p] === 0) continue;

      // Check if adjacent to background
      let adjBg = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (alphaCopy[(y + dy) * w + (x + dx)] === 0) adjBg++;
        }
      }
      if (adjBg > 0) {
        const idx4 = p * 4;
        const r = rgba[idx4], g = rgba[idx4 + 1], b = rgba[idx4 + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 185 && sat < 35) {
          // Soft alpha fade based on whiteness
          const t = Math.max(0, Math.min(1, (245 - lum) / 60));
          const newAlpha = Math.round(t * 255);
          rgba[idx4 + 3] = newAlpha;
          // Un-premultiply white halo slightly
          if (newAlpha > 15 && t < 0.99) {
            const inv = 1 / Math.max(0.25, t);
            rgba[idx4] = Math.max(0, Math.min(255, Math.round((r - (1 - t) * 255) * inv)));
            rgba[idx4 + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - t) * 255) * inv)));
            rgba[idx4 + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - t) * 255) * inv)));
          }
        }
      }
    }
  }

  // Find tight non-transparent bounding box
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { buffer: rgba, w, h, crop: { left: 0, top: 0, width: w, height: h } };
  }

  const pad = 6;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const right = Math.min(w - 1, maxX + pad);
  const bottom = Math.min(h - 1, maxY + pad);

  return {
    buffer: rgba,
    w,
    h,
    crop: { left, top, width: right - left + 1, height: bottom - top + 1 },
  };
}

function extractParchmentInk(rgba, w, h) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx4 = (y * w + x) * 4;
      const r = rgba[idx4], g = rgba[idx4 + 1], b = rgba[idx4 + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Smooth ink-to-alpha curve: pure white (>=242) -> 0 alpha, dark ink (<=110) -> full opaque
      const a = lum >= 242 ? 0 : Math.min(255, Math.round(((242 - lum) / 145) * 255));
      // Keep crisp warm sepia-brown quill ink color
      rgba[idx4] = Math.min(r, 56);
      rgba[idx4 + 1] = Math.min(g, 38);
      rgba[idx4 + 2] = Math.min(b, 24);
      rgba[idx4 + 3] = a;
      if (a > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { buffer: rgba, w, h, crop: { left: 0, top: 0, width: w, height: h } };
  }
  const pad = 6;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const right = Math.min(w - 1, maxX + pad);
  const bottom = Math.min(h - 1, maxY + pad);
  return {
    buffer: rgba,
    w,
    h,
    crop: { left, top, width: right - left + 1, height: bottom - top + 1 },
  };
}

async function processSheets() {
  await fs.mkdir(STAMPS_OUT, { recursive: true });

  for (const sheet of SHEETS) {
    const srcPath = path.join(ARTIFACT_DIR, sheet.file);
    const img = sharp(srcPath);
    const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { xs, ys } = findSmartSplits(data, info.width, info.height, info.channels);
    console.log(`Sheet ${sheet.file} (${info.width}x${info.height}) splits x=[${xs}] y=[${ys}]`);

    let idx = 0;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const item = sheet.items[idx++];
        const left = xs[col];
        const top = ys[row];
        const cw = xs[col + 1] - left;
        const ch = ys[row + 1] - top;

        const cellRaw = Buffer.alloc(cw * ch * 4);
        for (let y = 0; y < ch; y++) {
          const srcOffset = ((top + y) * info.width + left) * 4;
          const dstOffset = y * cw * 4;
          data.copy(cellRaw, dstOffset, srcOffset, srcOffset + cw * 4);
        }

        const res = sheet.inkMode
          ? extractParchmentInk(cellRaw, cw, ch)
          : removeWhiteBackground(cellRaw, cw, ch, item.holes);
        const outPath = path.join(STAMPS_OUT, `${item.id}.png`);
        await sharp(res.buffer, { raw: { width: cw, height: ch, channels: 4 } })
          .extract(res.crop)
          .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 9 })
          .toFile(outPath);
      }
    }
  }
  console.log('All 90 stamps sliced and processed cleanly!');
}

async function makeSeamlessTile(srcPath, outPath, size = 512, tintMod = null) {
  let pipeline = sharp(srcPath).resize(size, size, { fit: 'cover' });
  if (tintMod) {
    if (tintMod.modulate) pipeline = pipeline.modulate(tintMod.modulate);
    if (tintMod.tint) pipeline = pipeline.tint(tintMod.tint);
    if (tintMod.linear) pipeline = pipeline.linear(tintMod.linear[0], tintMod.linear[1]);
  }

  const { data } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Half-offset cosine diamond blend for mathematically seamless wrap-around tiling
  const out = Buffer.alloc(size * size * 4);
  const half = size >> 1;

  for (let y = 0; y < size; y++) {
    const wy = 0.5 - 0.5 * Math.cos((2 * Math.PI * y) / size);
    for (let x = 0; x < size; x++) {
      const wx = 0.5 - 0.5 * Math.cos((2 * Math.PI * x) / size);
      // Center weight = wx * wy; shifted copy fills edges seamlessly
      const wA = wx * wy;
      const sx = (x + half) % size;
      const sy = (y + half) % size;
      const wB = (0.5 - 0.5 * Math.cos((2 * Math.PI * sx) / size)) *
                 (0.5 - 0.5 * Math.cos((2 * Math.PI * sy) / size));
      const sum = wA + wB || 1;
      const a = wA / sum;
      const b = wB / sum;

      const idxA = (y * size + x) * 4;
      const idxB = (sy * size + sx) * 4;
      out[idxA] = Math.round(data[idxA] * a + data[idxB] * b);
      out[idxA + 1] = Math.round(data[idxA + 1] * a + data[idxB + 1] * b);
      out[idxA + 2] = Math.round(data[idxA + 2] * a + data[idxB + 2] * b);
      out[idxA + 3] = 255;
    }
  }

  await sharp(out, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function processTextures() {
  await fs.mkdir(TEXTURES_OUT, { recursive: true });

  const baseTextures = [
    { src: 'parchment_1796416213504.jpg', out: 'parchment.png' },
    { src: 'grassland_texture_1796416211153.jpg', out: 'grassland.png' },
    { src: 'ocean_texture_1796416210914.jpg', out: 'ocean.png' },
    { src: 'desert_texture_v2_1796416230375.jpg', out: 'desert.png' },
    { src: 'snow_tundra_texture_1796416228651.jpg', out: 'snow.png' },
    { src: 'volcanic_1796416216094.jpg', out: 'volcanic.png' },
  ];

  for (const t of baseTextures) {
    await makeSeamlessTile(path.join(ARTIFACT_DIR, t.src), path.join(TEXTURES_OUT, t.out), 512);
  }

  // Rich derived seamless biome & ocean variants
  const variants = [
    {
      src: 'grassland_texture_1796416211153.jpg',
      out: 'forest_floor.png',
      mod: { modulate: { brightness: 0.68, saturation: 1.15, hue: 14 } },
    },
    {
      src: 'grassland_texture_1796416211153.jpg',
      out: 'autumn_plains.png',
      mod: { modulate: { brightness: 0.96, saturation: 1.25, hue: -48 } },
    },
    {
      src: 'grassland_texture_1796416211153.jpg',
      out: 'swamp.png',
      mod: { modulate: { brightness: 0.62, saturation: 0.72, hue: -12 }, tint: { r: 88, g: 98, b: 68 } },
    },
    {
      src: 'desert_texture_v2_1796416230375.jpg',
      out: 'highlands.png',
      mod: { modulate: { brightness: 0.78, saturation: 0.55 }, tint: { r: 162, g: 145, b: 120 } },
    },
    {
      src: 'parchment_1796416213504.jpg',
      out: 'parchment_ocean.png',
      mod: { modulate: { brightness: 0.88, saturation: 0.85 }, tint: { r: 196, g: 178, b: 146 } },
    },
    {
      src: 'ocean_texture_1796416210914.jpg',
      out: 'deep_ocean.png',
      mod: { modulate: { brightness: 0.58, saturation: 1.18, hue: 10 } },
    },
    {
      src: 'ocean_texture_1796416210914.jpg',
      out: 'shallow_sea.png',
      mod: { modulate: { brightness: 1.28, saturation: 1.05, hue: -14 } },
    },
  ];

  for (const v of variants) {
    await makeSeamlessTile(path.join(ARTIFACT_DIR, v.src), path.join(TEXTURES_OUT, v.out), 512, v.mod);
  }

  console.log('All 13 seamless textures generated!');
}

await processSheets();
await processTextures();
