/** Shared battle space. Coordinates are metres, local to the ground battle. */

export const BATTLE_ORIGIN = Object.freeze({ x: 4200, y: 0, z: 0 });

export const FACTION = Object.freeze({
  CORE: 0,
  CONSCRIPT: 1,
  AOTS: 2,
});

export const CITY = Object.freeze({ x: 170, z: 20 });
export const DROP = Object.freeze({ x: -520, z: 40 });
export const SOUTH = Object.freeze({ x: -20, z: 300 });

export const SECTORS = Object.freeze([
  {
    id: "spire",
    name: "Grey Spire",
    x: 150,
    z: 10,
    brief: "The city itself. The Alliance of the Sun holds the blocks. Core companies are the point of the assault.",
  },
  {
    id: "drop",
    name: "West Drop",
    x: -480,
    z: 40,
    brief: "The landing ground. Conscript hosts come off the ramps here and feed the causeway.",
  },
  {
    id: "cut",
    name: "South Cut",
    x: -10,
    z: 280,
    brief: "Armor and guns along the south road. The front is wider here and the shelling is heavier.",
  },
]);

const MIN = -720;
const SPAN = 1440;
const N = 257;

function hash2(ix, iy) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a * (1 - sx) * (1 - sy) + b * sx * (1 - sy) + c * (1 - sx) * sy + d * sx * sy;
}

function fbm(x, y) {
  return noise(x, y) * 0.55 + noise(x * 2.07 + 4.2, y * 2.07 + 1.3) * 0.28 + noise(x * 4.15 + 8.0, y * 4.15) * 0.17;
}

function crater(x, z, cx, cz, r, depth) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= r) return 0;
  const u = 1 - d / r;
  return -depth * u * u;
}

export function terrainRaw(x, z) {
  let h = fbm(x * 0.0032, z * 0.0032) * 16;
  h += fbm(x * 0.016 + 3, z * 0.016) * 1.6;
  h += crater(x, z, -80, 70, 34, 5);
  h += crater(x, z, -210, -160, 22, 3.2);
  h += crater(x, z, 40, 250, 26, 3.6);
  h += crater(x, z, 260, -80, 18, 2.4);
  h += crater(x, z, -400, 180, 20, 2.2);
  const cd = Math.hypot(x - CITY.x, z - CITY.z);
  if (cd < 260) h *= Math.max(0.08, (cd - 30) / 230);
  const ld = Math.hypot(x - DROP.x, z - DROP.z);
  if (ld < 70) h *= ld / 70;
  return h;
}

const field = new Float32Array(N * N);
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const x = MIN + (i / (N - 1)) * SPAN;
    const z = MIN + (j / (N - 1)) * SPAN;
    field[j * N + i] = terrainRaw(x, z);
  }
}

export function heightAt(x, z) {
  const u = ((x - MIN) / SPAN) * (N - 1);
  const v = ((z - MIN) / SPAN) * (N - 1);
  const x0 = Math.max(0, Math.min(N - 2, Math.floor(u)));
  const y0 = Math.max(0, Math.min(N - 2, Math.floor(v)));
  const fx = Math.max(0, Math.min(1, u - x0));
  const fy = Math.max(0, Math.min(1, v - y0));
  const i = y0 * N + x0;
  const a = field[i];
  const b = field[i + 1];
  const c = field[i + N];
  const d = field[i + N + 1];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

/** Ramp of the landed assault boat at the west drop. High at the hull, ground at the east lip. */
export function rampHeight(x, z) {
  const x0 = -535.4;
  const x1 = -527.2;
  if (x < x0 || x > x1) return -100;
  if (Math.abs(z - DROP.z) > 3.5) return -100;
  const u = (x - x0) / (x1 - x0);
  return 3.05 * (1 - u);
}

export function feetAt(x, z) {
  const h = heightAt(x, z);
  const r = rampHeight(x, z);
  return r > h ? r : h;
}

export function inCity(x, z) {
  return Math.hypot(x - CITY.x, z - CITY.z) < 240;
}

export function streetMask(x, z) {
  if (!inCity(x, z)) return 0;
  const lx = Math.abs((((x - CITY.x) % 46) + 46) % 46 - 23);
  const lz = Math.abs((((z - CITY.z) % 46) + 46) % 46 - 23);
  return lx > 15 || lz > 15 ? 1 : 0;
}
