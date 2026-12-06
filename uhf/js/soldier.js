import * as THREE from "../vendor/three.module.js";

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

function paint(g, color) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

function box(w, h, d, x, y, z, color, rotX = 0, rotY = 0, rotZ = 0) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  _e.set(rotX, rotY, rotZ);
  _q.setFromEuler(_e);
  _v.set(x, y, z);
  g.applyMatrix4(new THREE.Matrix4().compose(_v, _q, _s));
  return paint(g, color);
}

function sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 8, 6).toNonIndexed();
  _v.set(x, y, z);
  g.applyMatrix4(new THREE.Matrix4().compose(_v, _q.identity(), _s.set(sx, sy, sz)));
  _s.set(1, 1, 1);
  return paint(g, color);
}

function merge(parts) {
  let count = 0;
  for (const g of parts) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nrm = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let o = 0;
  for (const g of parts) {
    const p = g.attributes.position.array;
    pos.set(p, o);
    nrm.set(g.attributes.normal.array, o);
    col.set(g.attributes.color.array, o);
    o += p.length;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

/** Soldiers face +X so a yaw of 0 looks east, into the Alliance line. */
function coreParts() {
  const A = "#313840";
  const Ad = "#23282e";
  const E = "#46505a";
  const G = "#d9c398";
  const V = "#d5f1ff";
  const R = "#14171b";
  return [
    box(0.26, 0.14, 0.14, 0.04, 0.07, -0.11, "#16181c"),
    box(0.26, 0.14, 0.14, 0.04, 0.07, 0.11, "#16181c"),
    box(0.16, 0.42, 0.16, 0, 0.34, -0.11, A),
    box(0.16, 0.42, 0.16, 0, 0.34, 0.11, A),
    box(0.18, 0.1, 0.17, 0.04, 0.24, -0.11, E),
    box(0.18, 0.1, 0.17, 0.04, 0.24, 0.11, E),
    box(0.22, 0.16, 0.34, 0, 0.62, 0, A),
    box(0.24, 0.48, 0.36, 0, 0.98, 0, A),
    box(0.1, 0.34, 0.28, 0.14, 1.02, 0, E),
    box(0.03, 0.12, 0.16, 0.2, 1.12, 0, G),
    box(0.03, 0.07, 0.1, 0.2, 1.02, 0, G),
    sphere(0.11, 0.02, 1.28, -0.28, E, 1.1, 0.7, 1.15),
    sphere(0.11, 0.02, 1.28, 0.28, E, 1.1, 0.7, 1.15),
    box(0.14, 0.28, 0.14, 0.02, 1.08, -0.32, A),
    box(0.22, 0.14, 0.13, 0.16, 0.92, -0.32, Ad),
    box(0.14, 0.28, 0.14, 0.04, 1.08, 0.3, A),
    box(0.28, 0.12, 0.12, 0.28, 1.0, 0.28, Ad),
    sphere(0.15, 0, 1.58, 0, Ad, 1.05, 1.12, 1.08),
    box(0.06, 0.07, 0.18, 0.14, 1.56, 0, V),
    box(0.05, 0.04, 0.16, 0.12, 1.68, 0, G),
    box(0.16, 0.32, 0.26, -0.18, 1.02, 0, "#1c2126"),
    box(0.02, 0.36, 0.02, -0.18, 1.4, -0.08, "#9eb0b8"),
    box(0.62, 0.055, 0.05, 0.62, 1.02, 0.2, R),
    box(0.12, 0.14, 0.045, 0.38, 0.94, 0.2, "#2c3136"),
    box(0.08, 0.06, 0.03, 0.86, 1.06, 0.2, "#555c64"),
  ];
}

function conscriptParts() {
  const C = "#5e6446";
  const Cd = "#3d422f";
  const S = "#8a6a52";
  const H = "#6b6248";
  const W = "#5a4632";
  const G = "#b3a78a";
  return [
    box(0.24, 0.12, 0.13, 0.02, 0.06, -0.1, "#2a261f"),
    box(0.24, 0.12, 0.13, 0.02, 0.06, 0.1, "#2a261f"),
    box(0.15, 0.4, 0.15, 0, 0.32, -0.1, Cd),
    box(0.15, 0.4, 0.15, 0, 0.32, 0.1, Cd),
    box(0.28, 0.46, 0.32, 0, 0.7, 0, Cd),
    box(0.34, 0.42, 0.4, 0.02, 0.78, 0, C),
    box(0.3, 0.34, 0.36, 0, 1.12, 0, C),
    box(0.06, 0.1, 0.12, 0.16, 1.16, 0, G),
    box(0.12, 0.26, 0.12, 0, 1.05, -0.26, C),
    box(0.12, 0.24, 0.12, 0.08, 0.84, -0.28, Cd),
    box(0.12, 0.26, 0.12, 0.02, 1.05, 0.26, C),
    box(0.2, 0.1, 0.11, 0.2, 0.96, 0.24, Cd),
    sphere(0.1, 0.04, 1.48, 0, S, 0.9, 1.05, 0.85),
    sphere(0.13, -0.02, 1.6, 0, H, 1.05, 0.7, 1.05),
    box(0.16, 0.025, 0.16, 0.1, 1.56, 0, H),
    box(0.12, 0.16, 0.18, -0.14, 0.95, 0.02, "#4a4638"),
    box(0.46, 0.05, 0.05, 0.46, 1.0, 0.16, "#2a241c"),
    box(0.16, 0.07, 0.05, 0.22, 0.96, 0.16, W),
  ];
}

function aotsParts() {
  const K = "#2a241f";
  const Kd = "#1a1614";
  const P = "#3a312b";
  const R = "#c45b2c";
  const A = "#e0a24a";
  const Cloth = "#cfc3b0";
  return [
    box(0.24, 0.12, 0.13, 0.03, 0.06, -0.1, Kd),
    box(0.24, 0.12, 0.13, 0.03, 0.06, 0.1, Kd),
    box(0.14, 0.38, 0.14, 0, 0.32, -0.1, K),
    box(0.14, 0.38, 0.14, 0, 0.32, 0.1, K),
    box(0.26, 0.55, 0.34, -0.02, 0.78, 0, K),
    box(0.16, 0.5, 0.22, -0.08, 0.7, 0, Kd),
    box(0.22, 0.36, 0.3, 0.02, 1.12, 0, P),
    box(0.05, 0.05, 0.05, 0.14, 1.16, 0, R),
    box(0.035, 0.09, 0.035, 0.14, 1.2, 0.045, R),
    box(0.035, 0.09, 0.035, 0.14, 1.2, -0.045, R),
    box(0.035, 0.035, 0.09, 0.14, 1.16, 0, R),
    box(0.12, 0.28, 0.11, 0.02, 1.08, -0.24, K),
    box(0.18, 0.1, 0.1, 0.16, 0.92, -0.24, Kd),
    box(0.12, 0.28, 0.11, 0.04, 1.08, 0.24, K),
    box(0.26, 0.1, 0.1, 0.26, 1.0, 0.22, Kd),
    sphere(0.12, 0, 1.56, 0, Kd, 0.95, 1.25, 0.95),
    box(0.04, 0.2, 0.025, 0, 1.78, 0, R),
    box(0.05, 0.045, 0.14, 0.1, 1.58, 0, A),
    box(0.08, 0.16, 0.1, 0.06, 1.4, 0.1, Cloth),
    box(0.78, 0.045, 0.04, 0.66, 1.02, 0.16, "#1c1816"),
    box(0.1, 0.1, 0.04, 0.34, 0.96, 0.16, "#2a2420"),
  ];
}

function officerParts() {
  const C = "#2c3138";
  const G = "#d9c398";
  const S = "#9a7b62";
  return [
    box(0.22, 0.12, 0.12, 0.02, 0.06, -0.1, "#1a1c20"),
    box(0.22, 0.12, 0.12, 0.02, 0.06, 0.1, "#1a1c20"),
    box(0.14, 0.42, 0.14, 0, 0.32, -0.1, "#23272d"),
    box(0.14, 0.42, 0.14, 0, 0.32, 0.1, "#23272d"),
    box(0.26, 0.7, 0.32, 0, 0.85, 0, C),
    box(0.2, 0.28, 0.26, 0.04, 1.15, 0, "#3a4048"),
    box(0.03, 0.08, 0.1, 0.15, 1.2, 0, G),
    box(0.12, 0.26, 0.12, 0, 1.08, -0.24, C),
    box(0.12, 0.24, 0.12, 0.04, 0.88, -0.24, "#23272d"),
    box(0.12, 0.26, 0.12, 0.02, 1.08, 0.24, C),
    box(0.16, 0.1, 0.1, 0.12, 0.92, 0.24, "#23272d"),
    sphere(0.1, 0.03, 1.5, 0, S, 0.9, 1.05, 0.86),
    box(0.2, 0.08, 0.2, 0, 1.62, 0, "#1c2026"),
    box(0.16, 0.03, 0.16, 0.06, 1.6, 0, "#14181c"),
  ];
}

const KINDS = {
  core: coreParts,
  conscript: conscriptParts,
  aots: aotsParts,
  officer: officerParts,
};

export function makeSoldier(kind) {
  const build = KINDS[kind];
  if (!build) throw new Error("unknown soldier " + kind);
  return merge(build());
}

export function makeMid(kind) {
  if (kind === "core") {
    return merge([
      box(0.28, 0.9, 0.32, 0, 0.7, 0, "#313840"),
      sphere(0.14, 0, 1.5, 0, "#23282e"),
      box(0.4, 0.05, 0.05, 0.4, 1.05, 0.1, "#14171b"),
      box(0.04, 0.1, 0.12, 0.16, 1.05, 0, "#d9c398"),
    ]);
  }
  if (kind === "conscript") {
    return merge([
      box(0.32, 0.95, 0.34, 0, 0.7, 0, "#5e6446"),
      sphere(0.12, 0, 1.5, 0, "#6b6248"),
      box(0.36, 0.05, 0.05, 0.34, 1.0, 0.08, "#3a3228"),
    ]);
  }
  if (kind === "aots") {
    return merge([
      box(0.26, 1.0, 0.3, 0, 0.72, 0, "#2a241f"),
      sphere(0.12, 0, 1.55, 0, "#1a1614", 0.9, 1.3, 0.9),
      box(0.03, 0.16, 0.02, 0, 1.75, 0, "#c45b2c"),
      box(0.5, 0.04, 0.04, 0.46, 1.02, 0.08, "#1c1816"),
    ]);
  }
  throw new Error("unknown mid " + kind);
}

export function makeFar() {
  const g = new THREE.BoxGeometry(0.5, 1.75, 0.4).toNonIndexed();
  g.translate(0, 0.88, 0);
  return paint(g, "#ffffff");
}

export function makeVehicle(kind) {
  if (kind === "ifv") {
    return merge([
      box(6.2, 1.15, 2.7, 0, 0.85, 0, "#2e353c"),
      box(2.2, 0.7, 1.7, 0.4, 1.7, 0, "#3a424b"),
      box(2.4, 0.35, 2.9, 0, 0.4, 0, "#1c2126"),
      box(1.6, 0.12, 0.12, 1.8, 1.85, 0, "#14171b"),
      box(0.8, 0.5, 2.5, -2.5, 0.9, 0, "#d9c398"),
    ]);
  }
  if (kind === "truck") {
    return merge([
      box(2.2, 1.5, 2.2, -1.8, 1.15, 0, "#4e5538"),
      box(3.6, 1.1, 2.15, 1.1, 1.15, 0, "#5e6446"),
      box(0.7, 0.7, 0.25, -2.5, 1.35, 0.9, "#222"),
      box(0.7, 0.7, 0.25, -2.5, 1.35, -0.9, "#222"),
      box(0.7, 0.7, 0.25, 2.2, 0.7, 0.95, "#222"),
      box(0.7, 0.7, 0.25, 2.2, 0.7, -0.95, "#222"),
      box(1.2, 0.5, 2.0, -1.7, 1.7, 0, "#2a2e24"),
    ]);
  }
  if (kind === "tank") {
    return merge([
      box(6.4, 1.05, 2.9, 0, 0.75, 0, "#2a241f"),
      box(2.4, 0.7, 2.0, -0.2, 1.5, 0, "#3a312b"),
      box(3.4, 0.16, 0.16, 2.6, 1.7, 0, "#1a1614"),
      box(0.9, 0.45, 3.05, -2.4, 0.85, 0, "#c45b2c"),
      box(5.6, 0.35, 0.45, 0, 0.35, 1.35, "#1a1614"),
      box(5.6, 0.35, 0.45, 0, 0.35, -1.35, "#1a1614"),
    ]);
  }
  if (kind === "arty") {
    return merge([
      box(4.2, 0.8, 2.2, -0.4, 0.7, 0, "#3a4046"),
      box(3.2, 0.18, 0.18, 1.5, 1.5, 0, "#1a1d21", -0.45, 0, 0),
      box(1.4, 0.3, 1.6, -2.2, 0.55, 0, "#2a2e33"),
      box(0.15, 0.9, 0.15, -2.6, 0.5, 0.7, "#222"),
      box(0.15, 0.9, 0.15, -2.6, 0.5, -0.7, "#222"),
    ]);
  }
  if (kind === "gunship") {
    return merge([
      box(8.5, 0.7, 2.4, 0, 0, 0, "#2c333a"),
      box(3.2, 0.45, 6.2, -0.6, 0.15, 0, "#242a30"),
      box(1.4, 0.7, 1.2, 1.2, 0.45, 0, "#3a424a"),
      box(0.4, 0.3, 0.8, -3.8, 0, 0.6, "#ffb068"),
      box(0.4, 0.3, 0.8, -3.8, 0, -0.6, "#ffb068"),
    ]);
  }
  if (kind === "dropship") {
    return merge([
      box(16, 4.2, 7.5, -8, 3.2, 0, "#2a3036"),
      box(6, 3.2, 6.4, -2, 2.4, 0, "#343b44"),
      box(7, 0.35, 5.2, 4.2, 1.4, 0, "#1c2126", -0.18, 0, 0),
      box(1.2, 0.5, 1.4, -15.2, 3.4, 2.2, "#9ecfff"),
      box(1.2, 0.5, 1.4, -15.2, 3.4, -2.2, "#9ecfff"),
      box(2, 1.2, 6, -4, 5.2, 0, "#242a31"),
    ]);
  }
  if (kind === "cruiser") {
    return merge([
      box(1, 0.12, 0.22, 0, 0, 0, "#8b97a3"),
      box(0.42, 0.16, 0.14, 0.05, 0.1, 0, "#c5ced6"),
      box(0.16, 0.18, 0.08, 0.12, 0.18, 0, "#e7eef3"),
      box(0.55, 0.035, 0.34, -0.05, 0.02, 0, "#6d7884"),
      box(0.06, 0.05, 0.08, -0.48, 0.02, 0.08, "#ffb068"),
      box(0.06, 0.05, 0.08, -0.48, 0.02, -0.08, "#ffb068"),
    ]);
  }
  throw new Error("unknown vehicle " + kind);
}

export function makeViewRifle() {
  const g = merge([
    box(0.05, 0.055, 0.78, 0.02, 0.02, -0.42, "#1a1e22"),
    box(0.055, 0.09, 0.22, 0, -0.02, -0.12, "#2a241c"),
    box(0.04, 0.14, 0.05, 0.01, -0.08, -0.18, "#121416"),
    box(0.03, 0.05, 0.1, 0, 0.06, -0.72, "#3a4148"),
    box(0.02, 0.04, 0.04, 0, 0.03, -0.8, "#d9c398"),
    box(0.07, 0.08, 0.1, 0, -0.01, 0.02, "#16191c"),
  ]);
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.42 })
  );
  mesh.frustumCulled = false;
  const flash = new THREE.Sprite(
    new THREE.SpriteMaterial({ color: 0xffe1b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  flash.position.set(0, 0.03, -0.86);
  flash.scale.set(0.35, 0.35, 0.35);
  mesh.add(flash);
  mesh.userData.flash = flash;
  return mesh;
}
