/** Low-poly unit models built from primitives. Own art, not copied from any game. */
import * as THREE from "../vendor/three.module.js";

const matCache = new Map();
function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...extra }));
  return matCache.get(key);
}

function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  return mesh;
}

function cyl(rt, rb, h, color, x, y, z, rx = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 8), mat(color));
  mesh.position.set(x, y, z);
  mesh.rotation.x = rx;
  return mesh;
}

export function unitModel(type) {
  const g = new THREE.Group();
  const hull = 0x6d7358;
  const dark = 0x2c3328;
  const metal = 0x8d9390;
  const kind = type.domain;
  if (type.category === "Officers") {
    g.add(box(0.35, 0.7, 0.28, 0xc4b48a, 0, 0.4, 0));
    g.add(box(0.42, 0.16, 0.32, 0x3d4a38, 0, 0.82, 0));
  } else if (kind === "air") {
    const body = box(1.5, 0.16, 0.28, type.stealth ? 0x3a4148 : 0xb7c0c4, 0, 0.55, 0);
    g.add(body);
    g.add(box(0.7, 0.04, 1.35, type.stealth ? 0x2c3338 : 0x9aa3a8, 0, 0.55, 0));
    g.add(box(0.28, 0.22, 0.08, 0x8b9498, -0.55, 0.68, 0));
    g.add(cyl(0.08, 0.1, 0.3, 0x444, 0.7, 0.55, 0, Math.PI / 2));
  } else if (kind === "heli") {
    g.add(box(0.7, 0.28, 0.32, 0x5d6a4e, 0, 0.4, 0));
    g.add(box(0.55, 0.08, 0.08, dark, -0.5, 0.42, 0));
    const rotor = box(1.3, 0.03, 0.08, 0xd5d2c4, 0, 0.62, 0);
    rotor.name = "rotor";
    g.add(rotor);
    g.add(box(0.08, 0.03, 1.3, 0xd5d2c4, 0, 0.62, 0));
  } else if (kind === "naval") {
    const len = type.id === "carrier" || type.id === "heli-carrier" ? 2.2 : type.id === "cruiser" || type.id === "destroyer" ? 1.7 : 1.25;
    g.add(box(len, 0.22, 0.42, 0x6e787c, 0, 0.16, 0));
    g.add(box(len * 0.35, 0.28, 0.28, 0x8b9490, -0.1, 0.4, 0));
    if (type.id === "carrier" || type.id === "heli-carrier") g.add(box(len * 0.9, 0.04, 0.5, 0x4d5658, 0, 0.3, 0));
    else g.add(cyl(0.04, 0.04, 0.45, metal, 0.35, 0.42, 0, Math.PI / 2));
  } else if (kind === "sub") {
    const hullMesh = cyl(0.16, 0.16, 1.5, 0x3e4a46, 0, 0.12, 0, Math.PI / 2);
    g.add(hullMesh);
    g.add(box(0.22, 0.22, 0.16, 0x2c3834, 0.1, 0.32, 0));
  } else if (kind === "missile" || type.id === "e-rail") {
    g.add(box(0.7, 0.22, 0.4, hull, 0, 0.2, 0));
    const tube = cyl(0.06, 0.06, 0.7, 0xc8c2b0, 0.05, 0.48, 0);
    tube.rotation.z = -0.7;
    g.add(tube);
  } else if (type.category === "Support") {
    g.add(box(0.7, 0.22, 0.4, hull, 0, 0.2, 0));
    g.add(cyl(0.05, 0.05, 0.7, metal, 0.15, 0.42, 0));
    g.children[g.children.length - 1].rotation.z = -0.9;
  } else if (type.category === "Armoured" || type.id === "e-mbt" || type.id === "mech-inf") {
    g.add(box(0.85, 0.22, 0.5, hull, 0, 0.2, 0));
    g.add(box(0.4, 0.18, 0.36, 0x5c644c, -0.05, 0.4, 0));
    g.add(cyl(0.035, 0.035, 0.55, metal, 0.28, 0.42, 0));
    g.children[g.children.length - 1].rotation.z = Math.PI / 2;
    g.add(box(0.7, 0.08, 0.12, dark, 0, 0.1, 0.28));
    g.add(box(0.7, 0.08, 0.12, dark, 0, 0.1, -0.28));
  } else {
    g.add(box(0.28, 0.55, 0.22, 0x6a7058, 0, 0.32, 0));
    g.add(box(0.22, 0.16, 0.22, 0xc2b08a, 0, 0.66, 0));
    g.add(box(0.08, 0.28, 0.08, dark, 0.16, 0.42, 0));
  }
  g.traverse((obj) => { if (obj.isMesh) obj.castShadow = false; });
  return g;
}

export function shadowMesh() {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}
