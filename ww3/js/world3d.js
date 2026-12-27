/** Three.js world: Mercator map plane, painted texture, 3D stacks, effects. */
import * as THREE from "../vendor/three.module.js";
import { MAP_H, MAP_W, project, unproject } from "./proj.js";
import { shadowMesh, unitModel } from "./models.js";
import { unitType } from "./units.js";
import { atWar, contactAt, relation, visionMap } from "./sim.js";

const TERRAIN = {
  plains: [122, 138, 86],
  forest: [62, 92, 58],
  jungle: [46, 92, 62],
  mountain: [132, 124, 110],
  desert: [176, 154, 104],
  tundra: [186, 196, 190],
  urban: [128, 132, 112],
};

export function nationColor(iso) {
  if (!iso) return "#8aa0a4";
  let h = 0;
  for (let i = 0; i < iso.length; i++) h = (h * 33 + iso.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} ${48 + (h % 16)}% ${40 + (h % 10)}%)`;
}

function hslRgb(iso) {
  let h = 0;
  for (let i = 0; i < iso.length; i++) h = (h * 33 + iso.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  const sat = (48 + (h % 16)) / 100;
  const light = (40 + (h % 10)) / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (light - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)));
  };
  return [f(0), f(8), f(4)];
}

export class WorldView {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.world = world;
    this.byId = world.provinces;
    this.land = world.provinces.filter((p) => !p.sea && p.polys);
    this.onSelect = () => {};
    this.selected = null;
    this.overlay = "terrain";
    this.state = null;
    this.sight = null;
    this.texRev = -1;
    this.labels = [];
    this.effects = [];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x0c3c44, 1);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x0c3c44, 900, 2200);
    this.camera = new THREE.PerspectiveCamera(42, 1, 1, 4000);
    this.scene.add(new THREE.HemisphereLight(0xf2f6f4, 0x1a3a40, 1.05));
    const sun = new THREE.DirectionalLight(0xfff4dc, 0.85);
    sun.position.set(-200, 400, 180);
    this.scene.add(sun);
    this.target = new THREE.Vector3(MAP_W * 0.52, 0, MAP_H * 0.38);
    this.dist = 420;
    this.yaw = 0;
    this.unitRoot = new THREE.Group();
    this.scene.add(this.unitRoot);
    this.lineRoot = new THREE.Group();
    this.scene.add(this.lineRoot);
    this.fxRoot = new THREE.Group();
    this.scene.add(this.fxRoot);
    this.texCanvas = document.createElement("canvas");
    this.texture = new THREE.CanvasTexture(this.texCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const geo = new THREE.PlaneGeometry(MAP_W, MAP_H);
    geo.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: this.texture }));
    this.ground.position.set(MAP_W / 2, 0, MAP_H / 2);
    this.scene.add(this.ground);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointers = new Map();
    this.dragged = false;
    this.pinch = 0;
    this.bind();
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  bind() {
    const c = this.canvas;
    c.addEventListener("pointerdown", (e) => this.down(e));
    c.addEventListener("pointermove", (e) => this.move(e));
    c.addEventListener("pointerup", (e) => this.up(e));
    c.addEventListener("pointercancel", (e) => this.up(e));
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.zoomBy(e.deltaY > 0 ? 1.12 : 0.9); }, { passive: false });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const pr = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.4 : 1.75);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cssW = w;
    this.cssH = h;
  }

  zoomBy(factor) {
    this.dist = Math.max(70, Math.min(1600, this.dist * factor));
  }

  focusNation(iso, state) {
    const nation = this.world.nations.find((n) => n.id === iso);
    const home = nation ? this.byId[nation.capital] : null;
    if (!home) return;
    const [x, y] = project(home.c[0], home.c[1]);
    this.target.set(x, 0, y);
    this.dist = 280;
    this.selected = home.id;
  }

  focusProvince(id) {
    const p = this.byId[id];
    if (!p) return;
    const [x, y] = project(p.c[0], p.c[1]);
    this.target.set(x, 0, y);
  }

  sync(state) {
    const changed = this.state !== state;
    this.state = state;
    if (changed || this.texRev !== state.rev || this.overlayDirty) {
      this.sight = visionMap(state, this.world, state.player);
      this.paint(state);
      this.texRev = state.rev;
      this.overlayDirty = false;
      this.rebuildUnits(state);
    }
  }

  setOverlay(name) {
    this.overlay = name;
    this.overlayDirty = true;
    if (this.state) this.sync(this.state);
  }

  paint(state) {
    const mobile = this.cssW < 720;
    const tw = mobile ? 1400 : 2048;
    const th = Math.round(tw * (MAP_H / MAP_W));
    const canvas = this.texCanvas;
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    const sx = tw / MAP_W;
    const sy = th / MAP_H;
    const sea = ctx.createLinearGradient(0, 0, 0, th);
    sea.addColorStop(0, "#1a6d78");
    sea.addColorStop(0.45, "#1f8a86");
    sea.addColorStop(1, "#145860");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, tw, th);
    this.paintWaves(ctx, tw, th);

    const political = this.dist > 620 || this.overlay === "political";
    for (const province of this.land) {
      this.trace(ctx, province, sx, sy);
      if (political) {
        ctx.fillStyle = nationColor(state.owners[province.id] || province.iso);
      } else {
        const base = TERRAIN[province.t] || TERRAIN.plains;
        const owner = state.owners[province.id];
        const tint = owner ? hslRgb(owner) : base;
        const vis = !state.rules.fog || (this.sight.get(province.id) || 0) > 0 || state.owners[province.id] === state.player;
        const shade = vis ? 1 : 0.45;
        ctx.fillStyle = `rgb(${Math.round((base[0] * 0.62 + tint[0] * 0.38) * shade)},${Math.round((base[1] * 0.62 + tint[1] * 0.38) * shade)},${Math.round((base[2] * 0.62 + tint[2] * 0.38) * shade)})`;
      }
      ctx.fill();
    }
    if (!political) this.paintNoise(ctx, tw, th);
    // pale surf
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(236, 246, 242, 0.85)";
    ctx.lineWidth = Math.max(1.2, tw / 900);
    for (const province of this.land) {
      if (!province.coast && !province.n.some((id) => this.byId[id]?.sea)) continue;
      this.trace(ctx, province, sx, sy);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = Math.max(0.6, tw / 1800);
    for (const province of this.land) {
      this.trace(ctx, province, sx, sy);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(18, 22, 20, 0.72)";
    ctx.lineWidth = Math.max(1.6, tw / 700);
    for (const province of this.land) {
      const owner = state.owners[province.id];
      const frontier = province.n.some((id) => {
        const next = this.byId[id];
        return next && !next.sea && (next.iso !== province.iso || state.owners[id] !== owner);
      });
      if (!frontier) continue;
      this.trace(ctx, province, sx, sy);
      ctx.stroke();
    }
    // stripes on contested or foreign-held land
    if (!political) {
      ctx.save();
      for (const province of this.land) {
        const owner = state.owners[province.id];
        if (!owner || owner === province.iso) continue;
        this.trace(ctx, province, sx, sy);
        ctx.clip();
        const [r, g, b] = hslRgb(owner);
        ctx.strokeStyle = `rgba(${r},${g},${b},0.45)`;
        ctx.lineWidth = 2;
        const box = province.b || [0, 0, 0, 0];
        const [x0, y0] = project(box[0] / 100, box[3] / 100);
        const [x1, y1] = project(box[2] / 100, box[1] / 100);
        for (let x = x0 * sx - 40; x < x1 * sx + 40; x += 9) {
          ctx.beginPath();
          ctx.moveTo(x, y0 * sy);
          ctx.lineTo(x + 40, y1 * sy);
          ctx.stroke();
        }
        ctx.restore();
        ctx.save();
      }
      ctx.restore();
    }
    // front ticks
    ctx.strokeStyle = "rgba(196, 42, 36, 0.95)";
    ctx.lineWidth = Math.max(2, tw / 640);
    for (const province of this.land) {
      const owner = state.owners[province.id];
      for (const id of province.n) {
        const next = this.byId[id];
        if (!next || next.sea || next.id < province.id) continue;
        const other = state.owners[id];
        if (!owner || !other || !atWar(state, owner, other)) continue;
        const [x1, y1] = project(province.c[0], province.c[1]);
        const [x2, y2] = project(next.c[0], next.c[1]);
        const mx = ((x1 + x2) / 2) * sx;
        const my = ((y1 + y2) / 2) * sy;
        ctx.beginPath();
        ctx.moveTo(mx - 5, my - 5);
        ctx.lineTo(mx + 5, my + 5);
        ctx.moveTo(mx + 5, my - 5);
        ctx.lineTo(mx - 5, my + 5);
        ctx.stroke();
      }
    }
    if (state.rules.fog) {
      ctx.fillStyle = "rgba(6, 16, 22, 0.38)";
      for (const province of this.land) {
        if ((this.sight.get(province.id) || 0) > 0) continue;
        if (state.owners[province.id] === state.player) continue;
        this.trace(ctx, province, sx, sy);
        ctx.fill();
      }
    }
    if (this.texture) this.texture.dispose();
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.needsUpdate = true;
    this.ground.material.map = this.texture;
    this.ground.material.needsUpdate = true;
    this.buildLabels(state, political);
  }

  paintWaves(ctx, tw, th) {
    ctx.strokeStyle = "rgba(210, 240, 236, 0.08)";
    ctx.lineWidth = 1;
    for (let y = 8; y < th; y += 14) {
      ctx.beginPath();
      for (let x = 0; x < tw; x += 8) {
        const yy = y + Math.sin((x + y) * 0.04) * 2;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  paintNoise(ctx, tw, th) {
    const img = ctx.getImageData(0, 0, tw, th);
    const d = img.data;
    for (let i = 0; i < d.length; i += 16) {
      const n = ((i * 1103515245 + 12345) >>> 16) & 15;
      d[i] = Math.max(0, Math.min(255, d[i] + n - 7));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n - 7));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n - 7));
    }
    ctx.putImageData(img, 0, 0);
  }

  trace(ctx, province, sx, sy) {
    ctx.beginPath();
    for (const poly of province.polys) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length; i += 2) {
          const [x, y] = project(ring[i] / 100, ring[i + 1] / 100);
          if (i === 0) ctx.moveTo(x * sx, y * sy);
          else ctx.lineTo(x * sx, y * sy);
        }
        ctx.closePath();
      }
    }
  }

  buildLabels(state, political) {
    const labels = [];
    if (political) {
      for (const nation of this.world.nations) {
        const home = this.byId[nation.capital];
        if (!home) continue;
        labels.push({ lon: home.c[0], lat: home.c[1], text: nation.name.toUpperCase(), kind: "country" });
      }
    } else if (this.dist < 520) {
      for (const province of this.land) {
        if (!province.city && !province.cap) continue;
        const pop = province.cap ? Math.max(province.vp || 1, 4) : (province.vp || 1);
        const name = province.cityName || province.name;
        labels.push({ lon: province.c[0], lat: province.c[1], text: `${name}(${pop})`, kind: "city", port: !!province.port, air: !!province.city });
      }
    }
    this.labels = labels;
  }

  rebuildUnits(state) {
    while (this.unitRoot.children.length) {
      const child = this.unitRoot.children.pop();
      child.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
    }
    while (this.lineRoot.children.length) this.lineRoot.remove(this.lineRoot.children[0]);
    const groups = new Map();
    for (const unit of state.units) {
      if (unit.hp <= 0) continue;
      const own = unit.owner === state.player || relation(state, state.player, unit.owner) === "ally";
      if (!own) {
        const contact = contactAt(state, this.world, state.player, unit.province, this.sight || new Map());
        if (!contact) continue;
      }
      const key = unit.province + ":" + unit.owner;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(unit);
    }
    for (const stack of groups.values()) {
      const province = this.byId[stack[0].province];
      if (!province) continue;
      const [x, z] = project(province.c[0], province.c[1]);
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const shown = stack.slice(0, 3);
      shown.forEach((unit, i) => {
        const model = unitModel(unitType(unit.type));
        model.scale.setScalar(6.2);
        model.position.set((i - 1) * 3.4, unitType(unit.type).domain === "air" ? 3.2 : 0, (i % 2) * 1.6);
        model.rotation.y = (hashAngle(unit.owner) + i) * 0.4;
        group.add(model);
      });
      const shadow = shadowMesh();
      shadow.scale.setScalar(3.2);
      group.add(shadow);
      const badge = makeBadge(stack.length, nationColor(stack[0].owner));
      badge.position.set(2.4, 3.2, 0);
      group.add(badge);
      const flag = makeFlag(stack[0].owner);
      flag.position.set(-2.2, 2.8, 0);
      group.add(flag);
      this.unitRoot.add(group);
      const lead = stack.find((u) => u.route && u.route.length) || stack.find((u) => u.dest != null);
      if (lead && (lead.route?.length || lead.dest != null)) {
        const destId = lead.route?.length ? lead.route[lead.route.length - 1] : lead.dest;
        const dest = this.byId[destId];
        if (dest) {
          const [x2, z2] = project(dest.c[0], dest.c[1]);
          const hostile = atWar(state, lead.owner, state.owners[destId] || "") || stack.some((u) => u.attacking);
          const color = lead.owner === state.player ? 0x7dce6a : hostile ? 0xe25545 : 0xd5dde2;
          const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0.4, z), new THREE.Vector3(x2, 0.4, z2)]);
          this.lineRoot.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color })));
        }
      }
    }
    const selectedUnits = state.units.filter((u) => u.province === this.selected && u.owner === state.player);
    if (selectedUnits.length) {
      const province = this.byId[this.selected];
      const type = unitType(selectedUnits[0].type);
      const radius = Math.max(8, (type.rangeHops || 1) * 14);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.92, radius, 48),
        new THREE.MeshBasicMaterial({ color: 0xd7f0c8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      const [x, z] = project(province.c[0], province.c[1]);
      ring.position.set(x, 0.2, z);
      this.lineRoot.add(ring);
    }
  }

  burst(provinceId, kind) {
    const province = this.byId[provinceId];
    if (!province) return;
    const [x, z] = project(province.c[0], province.c[1]);
    const color = kind === "nuke" ? 0xffe08a : kind === "missile" ? 0xff8844 : 0xcccccc;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(kind === "nuke" ? 4 : 1.6, 10, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
    );
    mesh.position.set(x, kind === "nuke" ? 6 : 2, z);
    this.fxRoot.add(mesh);
    this.effects.push({ mesh, t: 0, kind });
    if (kind === "missile" || kind === "nuke") {
      const smoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 1.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x666666, transparent: true, opacity: 0.45 }),
      );
      smoke.position.set(x, 4, z);
      this.fxRoot.add(smoke);
      this.effects.push({ mesh: smoke, t: 0, kind: "smoke" });
    }
  }

  screenOf(lon, lat) {
    const [x, z] = project(lon, lat);
    const v = new THREE.Vector3(x, 0.2, z).project(this.camera);
    return [(v.x * 0.5 + 0.5) * this.cssW, (-v.y * 0.5 + 0.5) * this.cssH, v.z < 1];
  }

  hit(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.ground);
    if (!hits.length) return null;
    const p = hits[0].point;
    const [lon, lat] = unproject(p.x, p.z);
    return this.provinceAt(lon, lat);
  }

  provinceAt(lon, lat) {
    let best = null;
    let bestD = 8;
    for (const province of this.land) {
      const box = province.b;
      if (box && (lon * 100 < box[0] - 40 || lon * 100 > box[2] + 40 || lat * 100 < box[1] - 40 || lat * 100 > box[3] + 40)) continue;
      if (this.contains(province, lon, lat)) return province.id;
      const d = (province.c[0] - lon) ** 2 + (province.c[1] - lat) ** 2;
      if (d < bestD) { bestD = d; best = province; }
    }
    let sea = null;
    let seaD = 40;
    for (const province of this.byId) {
      if (!province.sea) continue;
      const d = (province.c[0] - lon) ** 2 + (province.c[1] - lat) ** 2;
      if (d < seaD) { seaD = d; sea = province.id; }
    }
    if (best && bestD < 2.5) return best.id;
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

  down(e) {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
    this.dragged = false;
  }

  move(e) {
    const pt = this.pointers.get(e.pointerId);
    if (!pt) return;
    pt.x = e.clientX;
    pt.y = e.clientY;
    const pts = [...this.pointers.values()];
    if (pts.length >= 2) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      if (!this.pinch) this.pinch = dist;
      this.zoomBy(this.pinch / dist);
      this.pinch = dist;
      this.dragged = true;
    } else if (Math.hypot(pt.x - pt.ox, pt.y - pt.oy) > 6) {
      const scale = this.dist / Math.max(200, this.cssH);
      this.target.x -= (pt.x - pt.ox) * scale;
      this.target.z -= (pt.y - pt.oy) * scale;
      this.target.x = Math.max(-40, Math.min(MAP_W + 40, this.target.x));
      this.target.z = Math.max(-40, Math.min(MAP_H + 40, this.target.z));
      pt.ox = pt.x;
      pt.oy = pt.y;
      this.dragged = true;
    }
  }

  up(e) {
    const pt = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    this.pinch = 0;
    if (!pt || this.dragged || this.pointers.size) return;
    const id = this.hit(pt.x, pt.y);
    if (id != null) this.onSelect(id);
  }

  placeCamera() {
    const pitch = 0.92;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * this.dist * 0.15,
      this.dist * pitch,
      this.target.z + this.dist * 0.55,
    );
    this.camera.lookAt(this.target);
  }

  loop(now) {
    this.placeCamera();
    const t = now / 1000;
    for (const group of this.unitRoot.children) {
      group.traverse((obj) => { if (obj.name === "rotor") obj.rotation.y = t * 8; });
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.t += 0.016;
      fx.mesh.scale.setScalar(1 + fx.t * (fx.kind === "nuke" ? 1.8 : 0.8));
      if (fx.mesh.material) fx.mesh.material.opacity = Math.max(0, 0.85 - fx.t * 0.35);
      if (fx.t > 2.4) {
        this.fxRoot.remove(fx.mesh);
        this.effects.splice(i, 1);
      }
    }
    this.renderer.render(this.scene, this.camera);
    if (this.onFrame) this.onFrame();
    requestAnimationFrame(this.loop);
  }
}

function hashAngle(iso) {
  let h = 0;
  for (let i = 0; i < iso.length; i++) h = (h * 33 + iso.charCodeAt(i)) >>> 0;
  return (h % 360) * Math.PI / 180;
}

function makeBadge(count, color) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(8,14,18,0.82)";
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#f4f7f6";
  ctx.font = "700 28px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(count), 32, 34);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.scale.set(3.2, 3.2, 1);
  return sprite;
}

function makeFlag(iso) {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 32;
  const ctx = c.getContext("2d");
  const [r, g, b] = hslRgb(iso || "xxx");
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 48, 32);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(0, 12, 48, 8);
  ctx.fillStyle = "#111";
  ctx.font = "700 11px sans-serif";
  ctx.fillText((iso || "").slice(0, 3), 6, 22);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.scale.set(3.4, 2.2, 1);
  return sprite;
}
