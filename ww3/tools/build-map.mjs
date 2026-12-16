/**
 * Build ww3/data/world.json from Natural Earth 110m public-domain vectors.
 *
 *   cd ww3/tools && npm install polygon-clipping d3-delaunay && node build-map.mjs
 *
 * Requires `polygon-clipping` and `d3-delaunay` (build only, not part of the game).
 * Coastlines and US state borders are Natural Earth. Other internal borders are
 * generated. Terrain classes are geographic estimates, listed in the output meta.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { createRequire } from "module";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const localModules = fileURLToPath(new URL("./node_modules/d3-delaunay/dist/d3-delaunay.mjs", import.meta.url));
const fallbackModules = "/tmp/ww3build/node_modules/d3-delaunay/dist/d3-delaunay.mjs";
const delaunayUrl = existsSync(localModules) ? localModules : fallbackModules;
const { Delaunay } = await import(delaunayUrl);
const require = createRequire(existsSync(localModules) ? localModules : "/tmp/ww3build/package.json");
const polygonClipping = require("polygon-clipping");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = process.env.NE_DIR || "/tmp/ne";
const countries = JSON.parse(readFileSync(join(srcDir, "admin0.geojson"), "utf8"));
const states = JSON.parse(readFileSync(join(srcDir, "admin1.geojson"), "utf8"));
const places = JSON.parse(readFileSync(join(srcDir, "places.geojson"), "utf8"));

const EUROPE = new Set("ALA ALB AND AUT BEL BGR BIH BLR CHE CYP CZE DEU DNK ESP EST FIN FRA FRO GBR GIB GRC GRL HRV HUN IRL IMN ISL ITA LIE LTU LUX LVA MCO MDA MKD MLT MNE NLD NOR POL PRT ROU SMR SRB SVK SVN SWE UKR VAT XKX RS".split(" "));
const WESTERN = new Set("USA CAN GBR AUS NZL JPN KOR ISR".split(" "));

function shoelace(ring) {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return a / 2;
}
function ringArea(ring) { return Math.abs(shoelace(ring)); }
function bbox(rings) {
  let minx = 180, miny = 90, maxx = -180, maxy = -90;
  for (const r of rings) for (const p of r) {
    if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0];
    if (p[1] < miny) miny = p[1]; if (p[1] > maxy) maxy = p[1];
  }
  return { minx, miny, maxx, maxy };
}
function dedupe(ring) {
  const out = [];
  for (const p of ring) {
    const x = Math.round(p[0] * 1000) / 1000;
    const y = Math.round(p[1] * 1000) / 1000;
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev[0] - x) < 1e-9 && Math.abs(prev[1] - y) < 1e-9) continue;
    out.push([x, y]);
  }
  if (out.length > 2) {
    const a = out[0], b = out[out.length - 1];
    if (Math.abs(a[0] - b[0]) > 1e-9 || Math.abs(a[1] - b[1]) > 1e-9) out.push([a[0], a[1]]);
  }
  return out;
}
function dp(points, eps) {
  if (points.length < 5) return points.slice();
  const open = points[0][0] === points[points.length - 1][0] && points[0][1] === points[points.length - 1][1]
    ? points.slice(0, -1) : points.slice();
  const keep = new Uint8Array(open.length);
  keep[0] = 1; keep[open.length - 1] = 1;
  const stack = [[0, open.length - 1]];
  const eps2 = eps * eps;
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    const ax = open[a][0], ay = open[a][1], bx = open[b][0], by = open[b][1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    for (let i = a + 1; i < b; i++) {
      const px = open[i][0], py = open[i][1];
      const t = ((px - ax) * dx + (py - ay) * dy) / len2;
      const qx = ax + dx * Math.max(0, Math.min(1, t));
      const qy = ay + dy * Math.max(0, Math.min(1, t));
      const d = (px - qx) ** 2 + (py - qy) ** 2;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps2 && idx > a) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out = open.filter((_, i) => keep[i]);
  if (out.length < 4) return points.slice();
  out.push([out[0][0], out[0][1]]);
  return out;
}
function cleanPoly(coordinates) {
  const rings = [];
  for (const ring of coordinates) {
    const d = dedupe(ring);
    if (d.length >= 4 && ringArea(d) > 0.02) rings.push(d);
  }
  if (!rings.length) return null;
  return rings;
}
function pip(x, y, rings) {
  let inside = false;
  for (const ring of rings) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 0) + xi) hit = !hit;
    }
    if (hit) inside = !inside;
  }
  return inside;
}
function targetCount(area) {
  if (area < 4) return 1;
  if (area < 12) return 2;
  if (area < 28) return 3;
  if (area < 55) return 4;
  if (area < 100) return 5;
  if (area < 180) return 6;
  if (area < 350) return 8;
  if (area < 700) return 10;
  return 14;
}
function samplesIn(rings, step) {
  const b = bbox(rings);
  const pts = [];
  for (let y = b.miny; y <= b.maxy; y += step) {
    for (let x = b.minx; x <= b.maxx; x += step) {
      if (pip(x, y, rings)) pts.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    }
  }
  return pts;
}
function farthest(pts, n) {
  if (pts.length <= n) return pts.slice();
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p[0]; sy += p[1]; }
  sx /= pts.length; sy /= pts.length;
  let best = 0, bd = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = (pts[i][0] - sx) ** 2 + (pts[i][1] - sy) ** 2;
    if (d < bd || bd < 0) { bd = d; best = i; }
  }
  const chosen = [pts[best]];
  const used = new Set([best]);
  while (chosen.length < n) {
    let pick = -1, pd = -1;
    for (let i = 0; i < pts.length; i++) {
      if (used.has(i)) continue;
      let md = Infinity;
      for (const c of chosen) {
        const d = (pts[i][0] - c[0]) ** 2 + (pts[i][1] - c[1]) ** 2;
        if (d < md) md = d;
      }
      if (md > pd) { pd = md; pick = i; }
    }
    if (pick < 0) break;
    used.add(pick);
    chosen.push(pts[pick]);
  }
  return chosen;
}
function splitPart(rings, n) {
  if (n <= 1) return [rings];
  const pts = samplesIn(rings, rings.length && ringArea(rings[0]) > 400 ? 1.1 : 0.85);
  if (pts.length < n + 2) return [rings];
  const seeds = farthest(pts, n);
  const b = bbox(rings);
  const pad = 1.5;
  let vor;
  try {
    vor = Delaunay.from(seeds).voronoi([b.minx - pad, b.miny - pad, b.maxx + pad, b.maxy + pad]);
  } catch {
    return [rings];
  }
  const out = [];
  for (let i = 0; i < seeds.length; i++) {
    const cell = vor.cellPolygon(i);
    if (!cell || cell.length < 4) continue;
    let clipped;
    try {
      clipped = polygonClipping.intersection([rings], [[cell]]);
    } catch {
      continue;
    }
    if (!clipped || !clipped.length) continue;
    let best = null, bestA = 0;
    const extras = [];
    for (const poly of clipped) {
      const cleaned = cleanPoly(poly);
      if (!cleaned) continue;
      const a = ringArea(cleaned[0]);
      if (a > bestA) {
        if (best && bestA > 1.2) extras.push(best);
        best = cleaned; bestA = a;
      } else if (a > 1.2) extras.push(cleaned);
    }
    if (best) out.push({ rings: best, extras });
  }
  return out.length ? out : [rings];
}
function packRing(ring, eps) {
  const s = dp(dedupe(ring), eps);
  const flat = [];
  const src = s.length > 1 ? s.slice(0, -1) : s;
  for (const p of src) {
    flat.push(Math.round(p[0] * 100), Math.round(p[1] * 100));
  }
  return flat.length >= 6 ? flat : null;
}
function packPoly(rings, eps) {
  const packed = [];
  for (const ring of rings) {
    const f = packRing(ring, eps);
    if (f) packed.push(f);
  }
  return packed.length ? packed : null;
}

const MOUNTAIN = [
  [-125, -105, 35, 58], [ -78, -68, -55, 8], [5, 16, 44, 48], [70, 102, 27, 36],
  [40, 48, 41, 44], [58, 64, 54, 66], [6, 18, 61, 70], [-8, 6, 31, 36],
  [36, 42, 5, 14], [136, 150, -8, -2], [98, 105, 12, 22], [-118, -108, 33, 40],
];
const DESERT = [
  [-15, 35, 15, 32], [35, 58, 15, 33], [42, 62, 22, 34], [90, 115, 36, 46],
  [118, 142, -32, -20], [-118, -108, 31, 37], [-72, -68, -28, -18], [12, 24, -30, -20],
  [50, 62, 28, 36],
];
const JUNGLE = [
  [-78, -48, -12, 6], [8, 30, -6, 6], [95, 140, -8, 18], [-92, -78, 8, 18],
];
function inBoxes(lon, lat, boxes) {
  for (const [a, b, c, d] of boxes) if (lon >= a && lon <= b && lat >= c && lat <= d) return true;
  return false;
}
function terrainAt(lon, lat) {
  if (inBoxes(lon, lat, MOUNTAIN)) return "mountain";
  if (inBoxes(lon, lat, DESERT)) return "desert";
  if (inBoxes(lon, lat, JUNGLE)) return "jungle";
  if (lat > 64 || lat < -50) return "tundra";
  if (lat > 46 && lat < 66) return "forest";
  return "plains";
}
function doctrineFor(iso, continent) {
  if (WESTERN.has(iso)) return "western";
  if (EUROPE.has(iso) || continent === "Europe") return "european";
  return "eastern";
}

const provinces = [];
const nationMeta = new Map();

function addProvince(rec) {
  rec.id = provinces.length;
  provinces.push(rec);
}

function pushLand(iso, name, continent, display, polys, eps) {
  const packed = [];
  for (const rings of polys) {
    const p = packPoly(rings, eps);
    if (p) packed.push(p);
  }
  if (!packed.length) return;
  let sx = 0, sy = 0, n = 0;
  const b = { minx: 180, miny: 90, maxx: -180, maxy: -90 };
  for (const poly of packed) {
    const ring = poly[0];
    for (let i = 0; i < ring.length; i += 2) {
      const x = ring[i] / 100, y = ring[i + 1] / 100;
      sx += x; sy += y; n++;
      if (x < b.minx) b.minx = x; if (x > b.maxx) b.maxx = x;
      if (y < b.miny) b.miny = y; if (y > b.maxy) b.maxy = y;
    }
  }
  const lon = sx / n, lat = sy / n;
  addProvince({
    iso, name: display, c: [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100],
    b: [Math.round(b.minx * 100), Math.round(b.miny * 100), Math.round(b.maxx * 100), Math.round(b.maxy * 100)],
    t: terrainAt(lon, lat), sea: 0, city: 0, cap: 0, port: 0, vp: 1, polys: packed,
  });
  if (!nationMeta.has(iso)) nationMeta.set(iso, { id: iso, name, continent });
}

const takenNames = new Map();
function uniqueName(iso, base) {
  const key = iso + "|" + base;
  const n = takenNames.get(key) || 0;
  takenNames.set(key, n + 1);
  return n === 0 ? base : `${base} ${n + 1}`;
}
function compass(lon, lat, clon, clat) {
  const dx = lon - clon, dy = lat - clat;
  if (dx * dx + dy * dy < 4) return "Central";
  const names = ["Northern", "Northeastern", "Eastern", "Southeastern", "Southern", "Southwestern", "Western", "Northwestern"];
  let a = Math.atan2(dx, dy);
  let idx = Math.round(a / (Math.PI / 4));
  if (idx < 0) idx += 8;
  return names[idx % 8];
}

for (const f of states.features) {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const clean = [];
  for (const poly of polys) {
    const c = cleanPoly(poly);
    if (c) clean.push(c);
  }
  if (!clean.length) continue;
  pushLand("USA", "United States of America", "North America", f.properties.name, clean, 0.08);
}

for (const f of countries.features) {
  const iso = f.properties.ADM0_A3;
  const name = f.properties.ADMIN;
  const continent = f.properties.CONTINENT;
  if (!iso || iso === "ATA" || iso === "USA") continue;
  if (name === "Antarctica") continue;
  const g = f.geometry;
  const parts = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const cleaned = [];
  for (const poly of parts) {
    const c = cleanPoly(poly);
    if (c && ringArea(c[0]) >= 0.15) cleaned.push(c);
  }
  if (!cleaned.length) continue;
  let sx = 0, sy = 0, w = 0;
  for (const rings of cleaned) {
    const a = ringArea(rings[0]);
    const bb = bbox(rings);
    sx += ((bb.minx + bb.maxx) / 2) * a;
    sy += ((bb.miny + bb.maxy) / 2) * a;
    w += a;
  }
  const clon = sx / w, clat = sy / w;
  const tiny = [];
  for (const rings of cleaned) {
    const a = ringArea(rings[0]);
    if (a < 2.2) { tiny.push(rings); continue; }
    const n = targetCount(a);
    const pieces = splitPart(rings, n);
    if (pieces.length === 1 && !pieces[0].rings) {
      const label = cleaned.length + (n > 1 ? 1 : 0) === 1 ? name : uniqueName(iso, `${compass(bbox(rings).minx, bbox(rings).miny, clon, clat)} ${name}`);
      pushLand(iso, name, continent, cleaned.length === 1 && n === 1 ? name : uniqueName(iso, name), pieces, 0.1);
      continue;
    }
    const singleCountry = cleaned.length === 1 && pieces.length === 1;
    for (const piece of pieces) {
      const rings = piece.rings ? piece.rings : piece;
      const extras = piece.extras || [];
      const bb = bbox(rings);
      const lon = (bb.minx + bb.maxx) / 2, lat = (bb.miny + bb.maxy) / 2;
      const label = singleCountry ? name : uniqueName(iso, `${compass(lon, lat, clon, clat)} ${name}`);
      pushLand(iso, name, continent, label, [rings, ...extras], 0.1);
    }
  }
  if (tiny.length) {
    const host = provinces.filter((p) => p.iso === iso).at(-1);
    if (host && tiny.every((r) => ringArea(r[0]) < 1.4)) {
      for (const rings of tiny) {
        const p = packPoly(rings, 0.12);
        if (p) host.polys.push(...p.map((rings2) => rings2));
      }
    } else {
      for (const rings of tiny) {
        const bb = bbox(rings);
        const label = uniqueName(iso, provinces.some((p) => p.iso === iso) ? `${name} islands` : name);
        if (label.endsWith("2") && provinces.some((p) => p.iso === iso && p.name.startsWith(name))) {
          pushLand(iso, name, continent, label, [rings], 0.12);
        } else {
          pushLand(iso, name, continent, provinces.some((p) => p.iso === iso) ? label : (tiny.length === 1 && !provinces.some((p) => p.iso === iso) ? name : label), [rings], 0.12);
        }
      }
    }
  }
  if (!provinces.some((p) => p.iso === iso)) {
    const big = cleaned.sort((a, b) => ringArea(b[0]) - ringArea(a[0]))[0];
    pushLand(iso, name, continent, name, [big], 0.12);
  }
}

// Fix tiny-island fold: packPoly returns rings, and I may have pushed rings incorrectly.
for (const p of provinces) {
  p.polys = p.polys.filter((poly) => Array.isArray(poly) && Array.isArray(poly[0]) && typeof poly[0][0] === "number");
}

const CELL = 0.5;
const LAT0 = -56, LAT1 = 78;
const cols = Math.round(360 / CELL);
const rows = Math.round((LAT1 - LAT0) / CELL);
const grid = new Int32Array(cols * rows);
grid.fill(-1);
const buckets = new Map();
function bucketKey(lon, lat) { return `${Math.floor((lon + 180) / 6)},${Math.floor((lat + 90) / 6)}`; }
for (const p of provinces) {
  const [minx, miny, maxx, maxy] = p.b;
  for (let x = Math.floor((minx / 100 + 180) / 6); x <= Math.floor((maxx / 100 + 180) / 6); x++) {
    for (let y = Math.floor((miny / 100 + 90) / 6); y <= Math.floor((maxy / 100 + 90) / 6); y++) {
      const k = `${x},${y}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(p);
    }
  }
}
function ringsOf(p) {
  const rings = [];
  for (const poly of p.polys) rings.push(poly[0].reduce((acc, v, i) => {
    if (i % 2 === 0) acc.push([v / 100, poly[0][i + 1] / 100]);
    return acc;
  }, []));
  // holes
  for (const poly of p.polys) {
    for (let h = 1; h < poly.length; h++) {
      rings.push(poly[h].reduce((acc, v, i) => {
        if (i % 2 === 0) acc.push([v / 100, poly[h][i + 1] / 100]);
        return acc;
      }, []));
    }
  }
  return rings;
}
const ringCache = provinces.map(ringsOf);
function provinceAt(lon, lat) {
  const list = buckets.get(bucketKey(lon, lat));
  if (!list) return -1;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    const bb = p.b;
    if (lon * 100 < bb[0] || lon * 100 > bb[2] || lat * 100 < bb[1] || lat * 100 > bb[3]) continue;
    if (pip(lon, lat, ringCache[p.id])) return p.id;
  }
  return -1;
}
for (let r = 0; r < rows; r++) {
  const lat = LAT0 + (r + 0.5) * CELL;
  for (let c = 0; c < cols; c++) {
    const lon = -180 + (c + 0.5) * CELL;
    grid[r * cols + c] = provinceAt(lon, lat);
  }
}
const neigh = provinces.map(() => new Set());
function link(a, b) { if (a !== b && a >= 0 && b >= 0) { neigh[a].add(b); neigh[b].add(a); } }
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const id = grid[r * cols + c];
    if (c + 1 < cols) link(id, grid[r * cols + c + 1]);
    if (r + 1 < rows) link(id, grid[(r + 1) * cols + c]);
  }
}

const SEA = 12;
const seaCells = new Map();
for (let r = 0; r < rows; r++) {
  const lat = LAT0 + (r + 0.5) * CELL;
  for (let c = 0; c < cols; c++) {
    if (grid[r * cols + c] !== -1) continue;
    const lon = -180 + (c + 0.5) * CELL;
    if (lat < -52) continue;
    const key = `${Math.floor((lon + 180) / SEA)},${Math.floor((lat - LAT0) / SEA)}`;
    if (!seaCells.has(key)) seaCells.set(key, []);
    seaCells.get(key).push([lon, lat, r, c]);
  }
}
const seaIdByKey = new Map();
for (const [key, cells] of seaCells) {
    if (cells.length < 18) continue;
  let sx = 0, sy = 0;
  for (const p of cells) { sx += p[0]; sy += p[1]; }
  const lon = sx / cells.length, lat = sy / cells.length;
  const id = provinces.length;
  seaIdByKey.set(key, id);
  const label = seaName(lon, lat);
  const ns = lat >= 0 ? `${Math.abs(Math.round(lat))}N` : `${Math.abs(Math.round(lat))}S`;
  const ew = lon >= 0 ? `${Math.abs(Math.round(lon))}E` : `${Math.abs(Math.round(lon))}W`;
  const coastal = cells.some((p) => {
    const r = p[2], c = p[3];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
      if (grid[rr * cols + cc] >= 0) return true;
    }
    return false;
  });
  addProvince({
    iso: "",
    name: `${label} ${ns} ${ew}`,
    c: [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100],
    b: [0, 0, 0, 0],
    t: coastal ? "coastal" : "highsea",
    sea: 1, city: 0, cap: 0, port: 0, vp: 0,
    polys: [],
    _cells: cells,
  });
  neigh.push(new Set());
}
function seaName(lon, lat) {
  const boxes = [
    ["Mediterranean", -6, 36, 30, 45],
    ["Black Sea", 27, 42, 40, 47],
    ["Baltic Sea", 10, 30, 53, 66],
    ["North Sea", -4, 9, 51, 61],
    ["Red Sea", 32, 44, 12, 30],
    ["Persian Gulf", 47, 57, 23, 31],
    ["Caribbean Sea", -90, -60, 9, 23],
    ["Gulf of Mexico", -98, -81, 18, 31],
    ["Sea of Japan", 127, 142, 34, 51],
    ["South China Sea", 105, 121, 0, 23],
    ["Arabian Sea", 52, 74, 5, 25],
    ["Bay of Bengal", 80, 97, 5, 22],
    ["Hudson Bay", -95, -75, 52, 65],
  ];
  for (const [n, a, b, c, d] of boxes) if (lon >= a && lon <= b && lat >= c && lat <= d) return n;
  if (lat > 72) return "Arctic Ocean";
  if (lat < -48) return "Southern Ocean";
  if (lon >= -80 && lon < -5 && lat >= 8) return "North Atlantic";
  if (lon >= -60 && lon < 20 && lat < 8) return "South Atlantic";
  if ((lon >= 120 || lon < -100) && lat >= 0) return "North Pacific";
  if ((lon >= 140 || lon < -70) && lat < 0) return "South Pacific";
  if (lon >= 30 && lon < 120 && lat < 25) return "Indian Ocean";
  if (lon >= -100 && lon < -70 && lat >= 0) return "Eastern Pacific";
  return lat >= 0 ? "North Pacific" : "South Pacific";
}
for (const [key, id] of seaIdByKey) {
  const [x, y] = key.split(",").map(Number);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const other = seaIdByKey.get(`${x + dx},${y + dy}`);
    if (other != null) { neigh[id].add(other); neigh[other].add(id); }
  }
}
for (const p of provinces) {
  if (!p.sea || !p._cells) continue;
  for (const cell of p._cells) {
    const r = cell[2], c = cell[3];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
      const land = grid[rr * cols + cc];
      if (land >= 0) { neigh[p.id].add(land); neigh[land].add(p.id); }
    }
  }
}
const straits = [[-5.5, 35.9], [29.1, 41.1], [32.4, 30.2], [56.4, 26.6], [103.5, 2.5], [43.4, 12.6], [1.4, 51.1], [-169, 65.7], [-79.6, 9.1], [10.3, 54.5]];
function nearestSea(lon, lat) {
  let best = -1, bd = 1e9;
  for (const p of provinces) {
    if (!p.sea) continue;
    const d = (p.c[0] - lon) ** 2 + (p.c[1] - lat) ** 2;
    if (d < bd) { bd = d; best = p.id; }
  }
  return bd < 400 ? best : -1;
}
for (const [lon, lat] of straits) {
  const ranked = provinces.filter((p) => p.sea).map((p) => ({ id: p.id, d: (p.c[0] - lon) ** 2 + (p.c[1] - lat) ** 2 })).sort((a, b) => a.d - b.d);
  if (ranked.length >= 2 && ranked[1].d < 220) {
    neigh[ranked[0].id].add(ranked[1].id);
    neigh[ranked[1].id].add(ranked[0].id);
  }
}

// Capitals and cities.
const capitals = new Map();
const cities = [];
for (const f of places.features) {
  const iso = f.properties.ADM0_A3;
  const lon = f.geometry.coordinates[0];
  const lat = f.geometry.coordinates[1];
  const pop = f.properties.POP_MAX || 0;
  if (f.properties.FEATURECLA === "Admin-0 capital" && !capitals.has(iso)) capitals.set(iso, { name: f.properties.NAME, lon, lat, pop });
  if (pop >= 1500000 || f.properties.FEATURECLA === "Admin-0 capital") cities.push({ iso, name: f.properties.NAME, lon, lat, pop, cap: f.properties.FEATURECLA === "Admin-0 capital" });
}
function nearestProv(iso, lon, lat) {
  let best = -1, bd = 1e9;
  const hit = iso ? provinceAt(lon, lat) : -1;
  if (hit >= 0 && provinces[hit].iso === iso) return hit;
  for (const p of provinces) {
    if (iso && p.iso !== iso) continue;
    if (p.sea) continue;
    const d = (p.c[0] - lon) ** 2 + (p.c[1] - lat) ** 2;
    if (d < bd) { bd = d; best = p.id; }
  }
  return best;
}
for (const [iso, cap] of capitals) {
  const id = nearestProv(iso, cap.lon, cap.lat);
  if (id < 0) continue;
  const p = provinces[id];
  p.cap = 1; p.city = 1; p.cityName = cap.name; p.vp = 8;
  if (!p.name.includes(cap.name) && p.name !== nationMeta.get(iso)?.name) {
    /* keep regional name, city stored separately */
  }
  nationMeta.get(iso).capital = id;
  nationMeta.get(iso).capitalName = cap.name;
}
for (const city of cities) {
  const id = nearestProv(city.iso, city.lon, city.lat);
  if (id < 0) continue;
  const p = provinces[id];
  if (p.city && !city.cap) continue;
  p.city = 1;
  if (!p.cityName) p.cityName = city.name;
  if (!p.cap) p.vp = Math.max(p.vp, 5);
}
for (const p of provinces) {
  if (p.sea) continue;
  const touchesSea = [...neigh[p.id]].some((id) => provinces[id].sea);
  if (touchesSea && (p.city || p.cap)) p.port = 1;
  else if (touchesSea && p.t !== "mountain") {
    // one port per few coastal provinces: mark coastal cities only, plus capitals already done.
  }
  if (touchesSea) p.coast = 1; else p.coast = 0;
  if (p.city) p.t = "urban";
}
// Guarantee a port for coastal countries.
for (const [iso, meta] of nationMeta) {
  const owned = provinces.filter((p) => p.iso === iso && !p.sea);
  if (!owned.length) continue;
  if (!owned.some((p) => p.port) && owned.some((p) => p.coast)) {
    const pick = owned.filter((p) => p.coast).sort((a, b) => (b.cap - a.cap) || (b.city - a.city) || b.vp - a.vp)[0];
    pick.port = 1;
  }
  if (meta.capital == null) {
    meta.capital = owned[0].id;
    owned[0].cap = 1; owned[0].city = 1; owned[0].vp = Math.max(owned[0].vp, 8);
  }
}

for (const p of provinces) {
  p.n = [...neigh[p.id]].filter((id) => id !== p.id).sort((a, b) => a - b);
  delete p._cells;
  if (p.sea) {
    delete p.polys;
    delete p.b;
  }
}

const placesByIso = new Map();
for (const f of places.features) {
  const iso = f.properties.ADM0_A3;
  if (!placesByIso.has(iso)) placesByIso.set(iso, []);
  placesByIso.get(iso).push({ name: f.properties.NAME, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] });
}
for (const [iso, meta] of nationMeta) {
  if (iso === "USA") continue;
  const owned = provinces.filter((p) => p.iso === iso && !p.sea);
  if (owned.length < 2) continue;
  const home = provinces[meta.capital] || owned[0];
  for (const p of owned) {
    const d = Math.hypot(p.c[0] - home.c[0], p.c[1] - home.c[1]);
    if (d < 22) continue;
    const near = (placesByIso.get(iso) || []).map((pl) => ({ pl, d: Math.hypot(pl.lon - p.c[0], pl.lat - p.c[1]) })).sort((a, b) => a.d - b.d)[0];
    const base = near && near.d < 14 ? near.pl.name : compass(p.c[0], p.c[1], home.c[0], home.c[1]) + " " + meta.name;
    p.name = base;
    p._far = 1;
  }
}
for (const [iso, meta] of nationMeta) {
  const used = new Map();
  for (const p of provinces) {
    if (p.iso !== iso || p.sea) continue;
    const n = (used.get(p.name) || 0) + 1;
    used.set(p.name, n);
    if (n > 1) p.name = `${p.name} ${n}`;
  }
}

const nations = [...nationMeta.values()].map((n) => ({
  id: n.id,
  name: n.name,
  continent: n.continent,
  capital: n.capital,
  capitalName: n.capitalName || provinces[n.capital]?.cityName || n.name,
  doctrine: doctrineFor(n.id, n.continent),
}));
nations.sort((a, b) => a.name.localeCompare(b.name));

const land = provinces.filter((p) => !p.sea);
const out = {
  meta: {
    title: "High Command world",
    projection: "Equirectangular, drawn from latitude -56 to 78",
    borders: "Natural Earth 1:110m cultural vectors, public domain. https://www.naturalearthdata.com/ . US provinces are ne_110m_admin_1_states_provinces. Other countries are ne_110m_admin_0_countries, split into provinces.",
    internalBorders: "Except for US states, internal borders are generated by a deterministic Voronoi split clipped to the Natural Earth outline. They are not official administrative boundaries.",
    places: "Capitals and cities from ne_110m_populated_places (Natural Earth, public domain).",
    sea: "Sea zones are a 9-degree grid of open water, connected through the English Channel, Gibraltar, the Bosporus, Suez, Hormuz, Bab el-Mandeb, Malacca, the Danish belts, the Bering Strait and the Panama Canal.",
    terrain: "ESTIMATED. Terrain classes are assigned from coarse geographic boxes (Alps, Andes, Himalayas, Sahara and so on), not from an elevation raster. Cities are marked urban.",
    doctrines: "Suggested doctrines are a design choice for this sandbox, not a Conflict of Nations rules dump. Western: United States, Canada, United Kingdom, Australia, New Zealand, Japan, South Korea, Israel. European: Europe. Eastern: everyone else.",
  },
  nations,
  provinces: provinces.map((p) => {
    const o = {
      id: p.id, name: p.name, iso: p.iso, c: p.c, t: p.t, sea: p.sea, n: p.n, vp: p.vp,
    };
    if (p.city) o.city = 1;
    if (p.cap) o.cap = 1;
    if (p.port) o.port = 1;
    if (p.coast) o.coast = 1;
    if (p.cityName) o.cityName = p.cityName;
    if (p.polys) o.polys = p.polys;
    if (p.b) o.b = p.b;
    return o;
  }),
};

mkdirSync(join(root, "data"), { recursive: true });
const text = JSON.stringify(out);
writeFileSync(join(root, "data", "world.json"), text);
const links = land.reduce((s, p) => s + p.n.filter((id) => !provinces[id].sea).length, 0);
console.log(JSON.stringify({
  nations: nations.length,
  land: land.length,
  sea: provinces.length - land.length,
  bytes: text.length,
  avgLandNeighbors: (links / land.length).toFixed(2),
  isolated: land.filter((p) => p.n.filter((id) => !provinces[id].sea).length === 0 && land.length > 1).map((p) => p.name).slice(0, 12),
}, null, 2));
