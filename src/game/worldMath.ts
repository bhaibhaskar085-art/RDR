import type { BiomeId, OutfitId, WeatherMode } from './types';
import { BIOME_META, OUTFITS } from './types';

export const TERRAIN_SIZE = 440;
export const PLAYABLE_RADIUS = 132;
export const WATER_LEVEL = 0.0;

export const BRIDGE_X_CENTER = 0;
export const BRIDGE_HALF_WIDTH = 3.2;
export const BRIDGE_Z_START = -11;
export const BRIDGE_Z_END = 15;

export interface LandmarkCoord {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  biome: BiomeId;
}

export const SHRINE_LOCATIONS: LandmarkCoord[] = [
  { id: 'shrine_varanasi', name: 'Varanasi Ghat Brazier', x: 10, z: 16.5, radius: 3.5, biome: 'varanasi' },
  { id: 'shrine_rajasthan', name: 'Sandstone Fort Brazier', x: -64, z: 54, radius: 3.8, biome: 'rajasthan' },
  { id: 'shrine_fuji', name: 'Torii Summit Sanctuary', x: -50, z: -50, radius: 4.0, biome: 'fuji' },
];

export const MERCHANT_LOCATIONS: LandmarkCoord[] = [
  { id: 'merchant_rajasthan', name: 'Desert Caravan Trader', x: -46, z: 36, radius: 3.0, biome: 'rajasthan' },
  { id: 'merchant_kyoto', name: 'Kyoto Tea & Pelt Merchant', x: 34, z: -38, radius: 3.0, biome: 'kyoto' },
];

export const FORT_CENTER = { x: -64, z: 54 };
export const FUJI_PEAK = { x: -82, z: -84 };
export const FUJI_SHRINE = { x: -50, z: -50 };
export const KYOTO_CENTER = { x: 36, z: -42 };
export const BAMBOO_CENTER = { x: 80, z: -26 };
export const WATERFALL_POS = { x: 92, z: 74 };

// Deterministic pseudo-noise helpers
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function smoothNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * (smoothNoise2D(x * freq, z * freq) * 2 - 1);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function riverCenterZ(x: number): number {
  return Math.sin(x * 0.024) * 5.2 + Math.cos(x * 0.011) * 3.0 - 1.0;
}

export function riverHalfWidth(x: number): number {
  return 9.2 + Math.sin(x * 0.04 + 0.5) * 1.4;
}

export function riverSignedDist(x: number, z: number): number {
  const cz = riverCenterZ(x);
  return Math.abs(z - cz) - riverHalfWidth(x);
}

export interface BiomeWeights {
  sand: number; // Rajasthan desert
  mud: number; // Western Ghats / paths / damp bamboo
  grass: number; // Varanasi / Kyoto meadows
  snow: number; // Mount Fuji alpine
  stone: number; // Ghats / basalt / fort plateau
}

export function getBiomeWeights(x: number, z: number): BiomeWeights {
  // Region centers & soft masks
  const dRaj = Math.hypot((x + 68) / 56, (z - 52) / 52);
  const wRaj = 1 - smoothstep(0.55, 1.25, dRaj);

  const dGhats = Math.hypot((x - 68) / 58, (z - 56) / 54);
  const wGhats = 1 - smoothstep(0.48, 1.2, dGhats);

  const dFuji = Math.hypot((x + 70) / 58, (z + 70) / 58);
  const wFuji = 1 - smoothstep(0.42, 1.22, dFuji);

  const dBamboo = Math.hypot((x - 82) / 40, (z + 28) / 40);
  const wBamboo = 1 - smoothstep(0.45, 1.15, dBamboo);

  const dKyoto = Math.hypot((x - 36) / 46, (z + 42) / 44);
  const wKyoto = 1 - smoothstep(0.4, 1.18, dKyoto);

  // Varanasi riverfront stone steps
  const cz = riverCenterZ(x);
  const onGhatX = smoothstep(-28, -20, x) * (1 - smoothstep(32, 42, x));
  const onGhatZ = smoothstep(cz + 6.5, cz + 10.5, z) * (1 - smoothstep(cz + 22, cz + 30, z));
  const wVaranasiStone = onGhatX * onGhatZ;

  // Height-based snow on Fuji cone
  const dPeak = Math.hypot(x - FUJI_PEAK.x, z - FUJI_PEAK.z);
  const snowFromPeak = (1 - smoothstep(22, 54, dPeak)) * wFuji + (1 - smoothstep(14, 30, dPeak)) * 0.7;

  // Kyoto cobblestone lane
  const laneDist = Math.abs(x - KYOTO_CENTER.x);
  const inLaneZ = smoothstep(-62, -55, z) * (1 - smoothstep(-24, -17, z));
  const kyotoStone = (1 - smoothstep(2.4, 4.8, laneDist)) * inLaneZ;

  // Rajasthan fort plateau stone
  const dFort = Math.hypot(x - FORT_CENTER.x, z - FORT_CENTER.z);
  const fortStone = 1 - smoothstep(13, 19, dFort);

  // Riverbank silt
  const rd = riverSignedDist(x, z);
  const bankMud = 1 - smoothstep(-1.0, 5.2, Math.abs(rd));

  let sand = wRaj * 1.15;
  let mud = wGhats * 0.9 + wBamboo * 0.45 + bankMud * 0.65;
  let grass = 0.45 + wKyoto * 0.6 + wGhats * 0.55 + wBamboo * 0.45;
  let snow = clamp(snowFromPeak, 0, 1.4);
  let stone = clamp(wVaranasiStone * 1.2 + kyotoStone * 1.1 + fortStone * 1.15, 0, 1.5);

  // Keep basalt rocky fringe around Fuji lower slopes
  if (wFuji > 0.25 && snow < 0.6) {
    stone += wFuji * 0.45 * (1 - snow);
  }

  // Slight path carving from bridge to landmarks
  const roadBridge = (1 - smoothstep(2.2, 4.8, Math.abs(x))) * smoothstep(-32, -24, z) * (1 - smoothstep(28, 36, z));
  mud += roadBridge * 0.55;

  const total = sand + mud + grass + snow + stone + 1e-4;
  return {
    sand: sand / total,
    mud: mud / total,
    grass: grass / total,
    snow: snow / total,
    stone: stone / total,
  };
}

export function getBiomeAt(x: number, z: number): BiomeId {
  // Priority checks for signature landmarks
  if (Math.hypot(x - FUJI_PEAK.x, z - FUJI_PEAK.z) < 58 || (x < -16 && z < -18)) {
    return 'fuji';
  }
  if (Math.hypot(x - BAMBOO_CENTER.x, z - BAMBOO_CENTER.z) < 34 || (x > 56 && z < 0)) {
    return 'arashiyama';
  }
  if (z < riverCenterZ(x) - 2 && x >= -16) {
    return 'kyoto';
  }
  if (x < -28 && z >= 18) {
    return 'rajasthan';
  }
  if (x > 34 && z >= 14) {
    return 'western_ghats';
  }
  return 'varanasi';
}

export function groundHeightAt(x: number, z: number): number {
  const n1 = fbm2D(x * 0.012, z * 0.012, 4);
  const n2 = fbm2D(x * 0.04 + 13.7, z * 0.04 - 9.2, 3);
  let h = 1.4 + n1 * 1.9 + n2 * 0.45;

  // Flatten crossroads & south plaza gently
  const dCenter = Math.hypot(x, z - 24);
  const flatCenter = 1 - smoothstep(6, 22, dCenter);
  h = h * (1 - flatCenter) + 1.85 * flatCenter;

  // Rajasthan dunes & sandstone fort plateau
  const dRaj = Math.hypot((x + 70) / 60, (z - 56) / 56);
  const rajMask = 1 - smoothstep(0.35, 1.15, dRaj);
  const duneWave = Math.sin(x * 0.095 + z * 0.065 + n1 * 1.8) * 1.25;
  h += rajMask * (1.2 + duneWave);

  const dFort = Math.hypot(x - FORT_CENTER.x, z - FORT_CENTER.z);
  const fortPlateau = 1 - smoothstep(14, 24, dFort);
  h = h * (1 - fortPlateau) + 6.4 * fortPlateau;

  // Western Ghats rolling jungle hills & waterfall basalt ridge
  const dGhats = Math.hypot((x - 72) / 56, (z - 60) / 52);
  const ghatsMask = 1 - smoothstep(0.25, 1.1, dGhats);
  h += ghatsMask * (2.8 + Math.abs(n1) * 3.4);

  const dWaterfallRidge = Math.hypot((x - WATERFALL_POS.x) / 18, (z - (WATERFALL_POS.z + 10)) / 14);
  h += (1 - smoothstep(0.3, 1.2, dWaterfallRidge)) * 11.5;

  // Kyoto gentle flat valley
  const dKyoto = Math.hypot((x - KYOTO_CENTER.x) / 36, (z - KYOTO_CENTER.z) / 32);
  const kyotoMask = 1 - smoothstep(0.3, 1.1, dKyoto);
  h = h * (1 - kyotoMask) + 2.0 * kyotoMask;

  // Arashiyama undulating mossy floor
  const dBamboo = Math.hypot((x - BAMBOO_CENTER.x) / 38, (z - BAMBOO_CENTER.z) / 36);
  const bambooMask = 1 - smoothstep(0.3, 1.1, dBamboo);
  h = h * (1 - bambooMask) + (2.3 + n2 * 0.9) * bambooMask;

  // Mount Fuji majestic volcanic cone
  const dFuji = Math.hypot(x - FUJI_PEAK.x, z - FUJI_PEAK.z);
  const fujiCone = Math.pow(clamp(1 - dFuji / 72, 0, 1), 1.65) * 44;
  h += fujiCone;

  // Flat summit crater dip at extreme top
  const crater = 1 - smoothstep(3.5, 9.5, dFuji);
  h -= crater * 4.5;

  // Walkable terrace for Torii Summit Sanctuary
  const dShrine = Math.hypot(x - FUJI_SHRINE.x, z - FUJI_SHRINE.z);
  const shrinePad = 1 - smoothstep(6.2, 13.5, dShrine);
  h = h * (1 - shrinePad) + 8.6 * shrinePad;

  // Natural outer mountain perimeter (never a box wall!)
  const radial = Math.hypot(x, z);
  const outerRim = smoothstep(PLAYABLE_RADIUS - 2, PLAYABLE_RADIUS + 46, radial);
  h += outerRim * (20 + Math.abs(n1) * 16 + Math.sin(Math.atan2(z, x) * 7) * 5);

  // Carve wide river channel across the center
  const cz = riverCenterZ(x);
  const distFromCenter = Math.abs(z - cz);
  const rw = riverHalfWidth(x);
  const riverCarve = 1 - smoothstep(rw - 2.6, rw + 4.8, distFromCenter);
  const bedHeight = -2.3 + Math.sin(x * 0.14) * 0.25;
  h = h * (1 - riverCarve) + bedHeight * riverCarve;

  // Varanasi tiered ghat steps descending smoothly on south bank
  const onGhatX = smoothstep(-24, -18, x) * (1 - smoothstep(28, 36, x));
  if (onGhatX > 0.01 && z > cz + rw - 1.5 && z < cz + rw + 14.5) {
    const t = clamp((z - (cz + rw - 1.5)) / 15.0, 0, 1);
    const steps = Math.floor(t * 7) / 7;
    const ghatH = 0.05 + steps * 2.45;
    h = h * (1 - onGhatX * 0.92) + ghatH * (onGhatX * 0.92);
  }

  return h;
}

export function bridgeDeckHeightAt(x: number, z: number): number | null {
  if (
    Math.abs(x - BRIDGE_X_CENTER) <= BRIDGE_HALF_WIDTH &&
    z >= BRIDGE_Z_START &&
    z <= BRIDGE_Z_END
  ) {
    const t = (z - BRIDGE_Z_START) / (BRIDGE_Z_END - BRIDGE_Z_START);
    const arch = Math.sin(t * Math.PI) * 2.35;
    return 1.65 + arch;
  }
  return null;
}

export function walkHeightAt(x: number, z: number): number {
  const terrainY = groundHeightAt(x, z);
  const bridgeY = bridgeDeckHeightAt(x, z);
  if (bridgeY !== null && bridgeY >= terrainY - 0.5) {
    return bridgeY;
  }
  return terrainY;
}

export function getSurfaceType(x: number, z: number): 'stone' | 'sand' | 'snow' | 'mud' | 'grass' {
  if (bridgeDeckHeightAt(x, z) !== null) return 'stone';
  const w = getBiomeWeights(x, z);
  if (w.snow > 0.35) return 'snow';
  if (w.stone > 0.36) return 'stone';
  if (w.sand > 0.36) return 'sand';
  if (w.mud > 0.36) return 'mud';
  return 'grass';
}

export function getTemperatureC(
  x: number,
  z: number,
  timeOfDay: number,
  weather: WeatherMode,
  outfit: OutfitId
): { tempC: number; warning: 'none' | 'heat' | 'cold' } {
  const biome = getBiomeAt(x, z);
  let base = BIOME_META[biome].baseTempC;
  const alt = Math.max(0, groundHeightAt(x, z));
  base -= alt * 0.35;

  // Diurnal curve peaking around 14:00
  const sunWave = Math.sin(((timeOfDay - 8) / 24) * Math.PI * 2);
  base += sunWave * 6.5;

  if (weather === 'monsoon') base -= 4.5;
  if (weather === 'snow') base -= 8.0;
  if (weather === 'haze') base += 5.0;

  const tempC = Math.round(base);
  const o = OUTFITS[outfit];
  let warning: 'none' | 'heat' | 'cold' = 'none';
  if (tempC >= 34 && o.heatResist < 0.75) {
    warning = 'heat';
  } else if (tempC <= 2 && o.coldResist < 0.75) {
    warning = 'cold';
  }
  return { tempC, warning };
}

export function getGroundNormal(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 0.8;
  const hL = walkHeightAt(x - e, z);
  const hR = walkHeightAt(x + e, z);
  const hD = walkHeightAt(x, z - e);
  const hU = walkHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

export function isWaterAt(x: number, z: number): boolean {
  if (bridgeDeckHeightAt(x, z) !== null) return false;
  return groundHeightAt(x, z) < WATER_LEVEL - 0.35;
}
