/** Painted world map: cached political layer, fog, unit icons, pinch and pan. */
import { unitType } from "./units.js";
import { atWar, contactAt, nationName, relation, supplyProvinces, visionMap } from "./sim.js";

const LAT0 = -56;
const LAT1 = 78;
const SPAN = LAT1 - LAT0;
const BW = 2400;
const BH = Math.round(BW * (SPAN / 360));

const TERRAIN_COLOR = {
  plains: [125, 154, 106],
  forest: [63, 107, 69],
  jungle: [44, 107, 74],
  mountain: [138, 129, 118],
  desert: [196, 163, 106],
  tundra: [183, 198, 196],
  urban: [141, 146, 132],
  coastal: [29, 78, 111],
  highsea: [20, 50, 77],
};

export function nationColor(iso) {
  if (!iso) return "hsl(40, 8%, 62%)";
  let h = 0;
  for (let i = 0; i < iso.length; i++) h = (h * 33 + iso.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} ${42 + (h % 18)}% ${38 + (h % 12)}%)`;
}

function hslParts(iso) {
  let h = 0;
  for (let i = 0; i < iso.length; i++) h = (h * 33 + iso.charCodeAt(i)) >>> 0;
  return [h % 360, 42 + (h % 18), 38 + (h % 12)];
}

function mix(terrain, iso) {
  const base = TERRAIN_COLOR[terrain] || TERRAIN_COLOR.plains;
  if (!iso) return `rgb(${base[0]},${base[1]},${base[2]})`;
  const [hue, sat, light] = hslParts(iso);
  const c = (1 - Math.abs(2 * light / 100 - 1)) * sat / 100;
  const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = light / 100 - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const R = (r + m) * 255, G = (g + m) * 255, B = (b + m) * 255;
  const t = 0.46;
  return `rgb(${Math.round(base[0] * (1 - t) + R * t)},${Math.round(base[1] * (1 - t) + G * t)},${Math.round(base[2] * (1 - t) + B * t)})`;
}

function project(lon, lat) {
  return [(lon + 180) / 360, (LAT1 - lat) / SPAN];
}

export class MapView {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.world = world;
    this.land = world.provinces.filter((province) => !province.sea && province.polys);
    this.byId = world.provinces;
    this.cam = { x: 0.5, y: 0.42, z: 900 };
    this.selected = null;
    this.overlay = "none";
    this.floats = [];
    this.anims = [];
    this.onSelect = () => {};
    this.base = document.createElement("canvas");
    this.base.width = BW;
    this.base.height = BH;
    this.fog = document.createElement("canvas");
    this.fog.width = BW;
    this.fog.height = BH;
    this.baseRev = -1;
    this.fogKey = "";
    this.pointers = new Map();
    this.dragged = false;
    this.running = false;
    canvas.addEventListener("pointerdown", (event) => this.down(event));
    canvas.addEventListener("pointermove", (event) => this.move(event));
    canvas.addEventListener("pointerup", (event) => this.up(event));
    canvas.addEventListener("pointercancel", (event) => this.up(event));
    canvas.addEventListener("wheel", (event) => this.wheel(event), { passive: false });
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, rect.width);
    this.cssH = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.cssW * dpr);
    this.canvas.height = Math.round(this.cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.kick();
  }

  focusNation(iso, state) {
    const nation = this.world.nations.find((item) => item.id === iso);
    const home = nation ? this.byId[nation.capital] : null;
    const owned = this.land.filter((province) => {
      if (state.owners[province.id] !== iso) return false;
      if (!home) return true;
      return Math.hypot(province.c[0] - home.c[0], province.c[1] - home.c[1]) < 28;
    });
    if (!owned.length) return;
    let minx = 1, miny = 1, maxx = 0, maxy = 0;
    for (const province of owned) {
      const [x, y] = project(province.c[0], province.c[1]);
      minx = Math.min(minx, x); maxx = Math.max(maxx, x);
      miny = Math.min(miny, y); maxy = Math.max(maxy, y);
    }
    this.cam.x = (minx + maxx) / 2;
    this.cam.y = (miny + maxy) / 2;
    const pad = 1.35;
    const zx = this.cssW / Math.max(0.04, (maxx - minx) * pad);
    const zy = this.cssH / Math.max(0.04, (maxy - miny) * pad * (BH / BW));
    this.cam.z = Math.max(420, Math.min(7000, Math.min(zx, zy)));
    const capital = owned.find((province) => province.cap) || owned[0];
    this.selected = capital.id;
    this.kick();
  }

  zoomBy(factor) {
    this.cam.z = Math.max(280, Math.min(9000, this.cam.z * factor));
    this.kick();
  }

  animateMoves(moves) {
    const now = performance.now();
    for (const move of moves) {
      if (move.from === move.to) continue;
      const a = this.byId[move.from];
      const b = this.byId[move.to];
      if (!a || !b) continue;
      this.anims.push({ id: move.id, a: project(a.c[0], a.c[1]), b: project(b.c[0], b.c[1]), t0: now, dur: 420 });
    }
    this.kick();
  }

  flash(provinceId, text) {
    const province = this.byId[provinceId];
    if (!province) return;
    this.floats.push({ p: project(province.c[0], province.c[1]), text, t0: performance.now() });
    this.kick();
  }

  kick() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      this.draw();
      const now = performance.now();
      this.anims = this.anims.filter((anim) => now - anim.t0 < anim.dur);
      this.floats = this.floats.filter((item) => now - item.t0 < 1100);
      if (this.anims.length || this.floats.length || this.pointers.size) requestAnimationFrame(loop);
      else this.running = false;
    };
    requestAnimationFrame(loop);
  }

  sync(state) {
    this.state = state;
    const key = `${state.rev}:${state.player}:${state.rules.fog}:${this.overlay}`;
    if (this.baseRev !== state.rev) {
      this.paintBase(state);
      this.baseRev = state.rev;
    }
    if (this.fogKey !== key) {
      this.sight = visionMap(state, this.world, state.player);
      this.paintFog(state);
      this.fogKey = key;
    }
    this.kick();
  }

  paintBase(state) {
    const ctx = this.base.getContext("2d");
    ctx.clearRect(0, 0, BW, BH);
    for (const province of this.land) {
      this.trace(ctx, province);
      ctx.fillStyle = mix(province.t, state.owners[province.id]);
      ctx.fill();
    }
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "rgba(18, 16, 14, 0.45)";
    for (const province of this.land) {
      this.trace(ctx, province);
      ctx.stroke();
    }
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "rgba(12, 10, 8, 0.72)";
    for (const province of this.land) {
      const owner = state.owners[province.id];
      const border = province.n.some((id) => {
        const next = this.byId[id];
        return next && !next.sea && state.owners[id] !== owner;
      });
      if (!border) continue;
      this.trace(ctx, province);
      ctx.stroke();
    }
  }

  paintFog(state) {
    const ctx = this.fog.getContext("2d");
    ctx.clearRect(0, 0, BW, BH);
    if (!state.rules.fog && this.overlay !== "air" && this.overlay !== "supply") return;
    const sight = this.sight || visionMap(state, this.world, state.player);
    const supply = this.overlay === "supply" ? supplyProvinces(state, this.world, state.player) : null;
    let air = null;
    if (this.overlay === "air") {
      air = new Set();
      for (const unit of state.units) {
        if (unit.hp <= 0 || unit.owner !== state.player) continue;
        const type = unitType(unit.type);
        if (!type.aa) continue;
        const queue = [[unit.province, 0]];
        const seen = new Set([unit.province]);
        while (queue.length) {
          const [id, dist] = queue.shift();
          air.add(id);
          if (dist >= type.aa) continue;
          for (const next of this.byId[id].n) {
            if (seen.has(next)) continue;
            seen.add(next);
            queue.push([next, dist + 1]);
          }
        }
      }
    }
    for (const province of this.land) {
      const vis = sight.get(province.id) || 0;
      if (state.rules.fog && vis === 0) {
        this.trace(ctx, province);
        ctx.fillStyle = "rgba(5, 12, 22, 0.62)";
        ctx.fill();
      } else if (state.rules.fog && vis === 1) {
        this.trace(ctx, province);
        ctx.fillStyle = "rgba(8, 24, 38, 0.28)";
        ctx.fill();
      }
      if (supply && state.owners[province.id] === state.player && !supply.land.has(province.id)) {
        this.trace(ctx, province);
        ctx.fillStyle = "rgba(160, 48, 32, 0.28)";
        ctx.fill();
      }
      if (air && air.has(province.id)) {
        this.trace(ctx, province);
        ctx.fillStyle = "rgba(80, 170, 190, 0.18)";
        ctx.fill();
      }
      if (state.fallout[province.id] > 0) {
        this.trace(ctx, province);
        ctx.fillStyle = "rgba(110, 130, 50, 0.35)";
        ctx.fill();
      }
    }
  }

  trace(ctx, province) {
    ctx.beginPath();
    for (const poly of province.polys) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length; i += 2) {
          const x = ((ring[i] / 100 + 180) / 360) * BW;
          const y = ((LAT1 - ring[i + 1] / 100) / SPAN) * BH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      }
    }
  }

  toScreen(wx, wy) {
    const scaleY = BH / BW;
    return [
      this.cssW / 2 + (wx - this.cam.x) * this.cam.z,
      this.cssH / 2 + (wy - this.cam.y) * this.cam.z * scaleY,
    ];
  }

  toWorld(sx, sy) {
    const scaleY = BH / BW;
    const wx = this.cam.x + (sx - this.cssW / 2) / this.cam.z;
    const wy = this.cam.y + (sy - this.cssH / 2) / (this.cam.z * scaleY);
    return [wx * 360 - 180, LAT1 - wy * SPAN];
  }

  hit(sx, sy) {
    const [lon, lat] = this.toWorld(sx, sy);
    let best = null;
    let bestD = 2.2;
    for (const province of this.land) {
      const box = province.b;
      if (!box || lon * 100 < box[0] - 30 || lon * 100 > box[2] + 30 || lat * 100 < box[1] - 30 || lat * 100 > box[3] + 30) continue;
      if (this.contains(province, lon, lat)) return province.id;
      const d = (province.c[0] - lon) ** 2 + (province.c[1] - lat) ** 2;
      if (d < bestD) { bestD = d; best = province; }
    }
    let sea = null;
    let seaD = 36;
    for (const province of this.byId) {
      if (!province.sea) continue;
      const d = (province.c[0] - lon) ** 2 + (province.c[1] - lat) ** 2;
      if (d < seaD) { seaD = d; sea = province.id; }
    }
    if (best && bestD < 1.2) return best.id;
    return sea;
  }

  contains(province, lon, lat) {
    let inside = false;
    for (const poly of province.polys) {
      let hit = false;
      for (const ring of poly) {
        let on = false;
        for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
          const xi = ring[i] / 100, yi = ring[i + 1] / 100;
          const xj = ring[j] / 100, yj = ring[j + 1] / 100;
          if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi) on = !on;
        }
        if (on) hit = !hit;
      }
      if (hit) inside = !inside;
    }
    return inside;
  }

  down(event) {
    this.canvas.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY, ox: event.offsetX, oy: event.offsetY });
    this.dragged = false;
    this.pinch = null;
  }

  move(event) {
    const point = this.pointers.get(event.pointerId);
    if (!point) return;
    point.x = event.offsetX;
    point.y = event.offsetY;
    const pts = [...this.pointers.values()];
    if (pts.length >= 2) {
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      if (!this.pinch) this.pinch = { dist, z: this.cam.z, x: this.cam.x, y: this.cam.y, midX, midY };
      const factor = dist / this.pinch.dist;
      this.cam.z = Math.max(280, Math.min(9000, this.pinch.z * factor));
      this.dragged = true;
    } else if (Math.hypot(point.x - point.ox, point.y - point.oy) > 8) {
      const scaleY = BH / BW;
      this.cam.x -= (point.x - point.ox) / this.cam.z;
      this.cam.y -= (point.y - point.oy) / (this.cam.z * scaleY);
      point.ox = point.x;
      point.oy = point.y;
      this.dragged = true;
    }
    this.kick();
  }

  up(event) {
    const point = this.pointers.get(event.pointerId);
    this.pointers.delete(event.pointerId);
    this.pinch = null;
    if (!point || this.dragged || this.pointers.size) return;
    const id = this.hit(point.x, point.y);
    if (id != null) this.onSelect(id);
  }

  wheel(event) {
    event.preventDefault();
    const factor = event.deltaY > 0 ? 0.9 : 1.11;
    this.zoomBy(factor);
  }

  draw() {
    const ctx = this.ctx;
    const w = this.cssW;
    const h = this.cssH;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#12324c");
    sky.addColorStop(0.45, "#1a5678");
    sky.addColorStop(1, "#0d3148");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const scaleY = BH / BW;
    const dw = this.cam.z;
    const dh = this.cam.z * scaleY;
    const left = w / 2 - this.cam.x * dw;
    const top = h / 2 - this.cam.y * dh;
    ctx.drawImage(this.base, left, top, dw, dh);
    ctx.drawImage(this.fog, left, top, dw, dh);
    this.drawFronts(ctx);
    this.drawPlaces(ctx);
    this.drawUnits(ctx);
    this.drawSelection(ctx);
    for (const item of this.floats) {
      const age = (performance.now() - item.t0) / 1100;
      const [x, y] = this.toScreen(item.p[0], item.p[1]);
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = "#ffe1a8";
      ctx.font = "700 14px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(item.text, x, y - 18 - age * 26);
      ctx.globalAlpha = 1;
    }
  }

  screenOfProvince(id) {
    const province = this.byId[id];
    return this.toScreen(...project(province.c[0], province.c[1]));
  }

  drawSelection(ctx) {
    if (this.selected == null) return;
    const province = this.byId[this.selected];
    if (!province) return;
    if (province.sea || !province.polys) {
      const [x, y] = this.screenOfProvince(province.id);
      ctx.strokeStyle = "#f2d48a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }
    const scaleY = BH / BW;
    const dw = this.cam.z;
    const left = this.cssW / 2 - this.cam.x * dw;
    const top = this.cssH / 2 - this.cam.y * dw * scaleY;
    ctx.save();
    ctx.beginPath();
    ctx.translate(left, top);
    ctx.scale(dw / BW, (dw * scaleY) / BH);
    this.trace(ctx, province);
    ctx.lineWidth = 3 / (dw / BW);
    ctx.strokeStyle = "#f2d48a";
    ctx.stroke();
    ctx.restore();
  }

  drawPlaces(ctx) {
    if (this.cam.z < 700) return;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labels = [];
    for (const province of this.land) {
      if (!province.cap && !(province.city && this.cam.z > 2400)) continue;
      const [x, y] = this.screenOfProvince(province.id);
      if (x < -20 || y < -20 || x > this.cssW + 20 || y > this.cssH + 20) continue;
      ctx.fillStyle = province.cap ? "#f4e2b0" : "#d7e4ee";
      ctx.beginPath();
      if (province.cap) {
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 4.2, y + 3.6);
        ctx.lineTo(x - 4.2, y + 3.6);
      } else {
        ctx.rect(x - 2.2, y - 2.2, 4.4, 4.4);
      }
      ctx.fill();
      if (province.cityName && this.cam.z > 1600 && labels.every((label) => Math.hypot(label.x - x, label.y - y) > 28)) {
        labels.push({ x, y });
        ctx.fillStyle = "rgba(244, 248, 252, 0.92)";
        ctx.font = "600 11px Segoe UI, sans-serif";
        ctx.fillText(province.cityName, x, y - 12);
      }
    }
  }

  drawFronts(ctx) {
    if (!this.state) return;
    ctx.strokeStyle = "rgba(226, 92, 70, 0.85)";
    ctx.lineWidth = 2;
    const seen = new Set();
    for (const province of this.land) {
      const owner = this.state.owners[province.id];
      for (const id of province.n) {
        const next = this.byId[id];
        if (!next || next.sea || next.id < province.id) continue;
        const other = this.state.owners[id];
        if (!owner || !other || !atWar(this.state, owner, other)) continue;
        const key = province.id + ":" + id;
        if (seen.has(key)) continue;
        seen.add(key);
        const [x1, y1] = this.screenOfProvince(province.id);
        const [x2, y2] = this.screenOfProvince(id);
        ctx.beginPath();
        ctx.moveTo((x1 * 2 + x2) / 3, (y1 * 2 + y2) / 3);
        ctx.lineTo((x1 + x2 * 2) / 3, (y1 + y2 * 2) / 3);
        ctx.stroke();
      }
    }
  }

  drawUnits(ctx) {
    if (!this.state) return;
    const sight = this.sight || visionMap(this.state, this.world, this.state.player);
    const groups = new Map();
    const animHere = new Map();
    const now = performance.now();
    for (const anim of this.anims) {
      const t = Math.min(1, (now - anim.t0) / anim.dur);
      const e = t * t * (3 - 2 * t);
      animHere.set(anim.id, [anim.a[0] + (anim.b[0] - anim.a[0]) * e, anim.a[1] + (anim.b[1] - anim.a[1]) * e]);
    }
    for (const unit of this.state.units) {
      if (unit.hp <= 0) continue;
      const own = unit.owner === this.state.player || relation(this.state, this.state.player, unit.owner) === "ally";
      if (!own) {
        const contact = contactAt(this.state, this.world, this.state.player, unit.province, sight);
        if (!contact) continue;
        if (contact.kind === "blip") {
          const key = "blip:" + unit.province;
          if (!groups.has(key)) groups.set(key, { blip: true, province: unit.province, units: [] });
          groups.get(key).units.push(unit);
          continue;
        }
        if (!contact.units.includes(unit)) continue;
      }
      const key = (animHere.has(unit.id) ? "a" + unit.id : unit.province + ":" + unit.owner + ":" + unitType(unit.type).domain);
      if (!groups.has(key)) groups.set(key, { blip: false, province: unit.province, owner: unit.owner, units: [], anim: animHere.get(unit.id) || null });
      const group = groups.get(key);
      group.units.push(unit);
      if (animHere.has(unit.id)) group.anim = animHere.get(unit.id);
    }
    let slot = 0;
    for (const group of groups.values()) {
      const province = this.byId[group.province];
      let x, y;
      if (group.anim) [x, y] = this.toScreen(group.anim[0], group.anim[1]);
      else {
        const jitter = group.blip ? 0 : (slot % 5) - 2;
        slot++;
        const [sx, sy] = this.screenOfProvince(group.province);
        x = sx + jitter * 7;
        y = sy + (province.sea ? 0 : 8);
      }
      if (x < -30 || y < -30 || x > this.cssW + 30 || y > this.cssH + 30) continue;
      if (group.blip) {
        ctx.fillStyle = "#9fd7c8";
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 6, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 6, y);
        ctx.fill();
        continue;
      }
      const type = unitType(group.units[0].type);
      const color = nationColor(group.owner);
      drawIcon(ctx, type, x, y, color);
      if (group.units.length > 1) {
        ctx.fillStyle = "#0d1218";
        ctx.beginPath();
        ctx.arc(x + 9, y - 9, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f4f7fb";
        ctx.font = "700 9px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(group.units.length), x + 9, y - 8);
      }
      const hp = group.units.reduce((sum, unit) => sum + unit.hp, 0);
      const max = group.units.reduce((sum, unit) => sum + unit.max, 0);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(x - 10, y + 10, 20, 3);
      ctx.fillStyle = hp / max > 0.4 ? "#8fd18a" : "#e07a62";
      ctx.fillRect(x - 10, y + 10, 20 * (hp / max), 3);
    }
  }
}

function drawIcon(ctx, type, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(6, 10, 16, 0.55)";
  ctx.beginPath();
  ctx.arc(0, 1, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.strokeStyle = "#f7f4ea";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const kind = type.domain;
  if (type.category === "Officers") {
    star(ctx, 0, 0, 7);
    ctx.fill();
  } else if (kind === "air") {
    ctx.moveTo(0, -8);
    ctx.lineTo(8, 4);
    ctx.lineTo(0, 1);
    ctx.lineTo(-8, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === "heli") {
    ctx.arc(0, 1, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, -2);
    ctx.lineTo(9, -2);
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 6);
    ctx.stroke();
  } else if (kind === "naval") {
    ctx.moveTo(-8, 2);
    ctx.lineTo(-5, 6);
    ctx.lineTo(6, 6);
    ctx.lineTo(8, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, -7);
    ctx.lineTo(5, -2);
    ctx.stroke();
  } else if (kind === "sub") {
    ctx.ellipse(0, 1, 8, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === "missile" || type.category === "Season elite" && type.id.includes("loiter")) {
    ctx.moveTo(0, -8);
    ctx.lineTo(4, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();
  } else if (type.category === "Support") {
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, 5);
    ctx.lineTo(7, -6);
    ctx.stroke();
  } else if (type.category === "Armoured" || type.category === "Season elite" && type.domain === "land") {
    ctx.fillRect(-8, -3, 16, 7);
    ctx.fillRect(-3, -7, 6, 5);
    ctx.strokeRect(-8, -3, 16, 7);
  } else {
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.moveTo(x, y - r);
  for (let i = 1; i < 10; i++) {
    const rad = (Math.PI / 5) * i - Math.PI / 2;
    const len = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(rad) * len, y + Math.sin(rad) * len);
  }
  ctx.closePath();
}

export { nationName };
