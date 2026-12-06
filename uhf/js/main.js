import * as THREE from "../vendor/three.module.js";
import { createAudio } from "./audio.js";
import { createBattleView } from "./battleview.js";
import { BUILD } from "./build.js";
import { createBridge, createSpace } from "./bridge.js";
import { createControls } from "./controls.js";
import { makeBridgeTextures, makePlanetTexture, makeWarMapTexture } from "./materials.js";
import { createSim } from "./sim.js";
import { makeViewRifle } from "./soldier.js";
import { GAME_TITLE } from "./title.js";
import { BATTLE_ORIGIN, DROP, FACTION, SECTORS, feetAt, heightAt } from "./world.js";
import { initModules, lodTier, LOD_DISTANCES, updateModules } from "./modules/registry.js";
import { createPresentation } from "./graphics.js";

const canvas = document.getElementById("c");
const titleScreen = document.getElementById("title-screen");
const fadeEl = document.getElementById("fade");
const q = new URLSearchParams(location.search);

const mobile = Math.min(innerWidth, innerHeight) < 540;
const presentation = { current: null };
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !mobile,
  powerPreference: "high-performance",
  alpha: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setClearColor(0x07080c, 1);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07080c);
const sceneFog = new THREE.Fog(0xb08a76, 40, 320);
const camera = new THREE.PerspectiveCamera(68, 1, 0.08, 5000);
scene.add(camera);

const audio = createAudio();
const controls = createControls(canvas);
const textures = makeBridgeTextures();
const planetTex = makePlanetTexture();
const warMap = makeWarMapTexture();
const bridge = createBridge(textures);
const space = createSpace(planetTex);
bridge.disc.material.map = warMap;
bridge.disc.material.needsUpdate = true;
bridge.planet.material.map = planetTex;
bridge.planet.material.needsUpdate = true;

const sim = createSim({ mobile, seed: 0x0e4d });
const view = createBattleView(sim);
scene.add(bridge.group);
scene.add(space.group);
view.group.position.set(BATTLE_ORIGIN.x, BATTLE_ORIGIN.y, BATTLE_ORIGIN.z);
scene.add(view.group);

function paintLayer(obj, layer) {
  obj.traverse((child) => child.layers.set(layer));
}
paintLayer(bridge.group, 1);
paintLayer(space.group, 3);
paintLayer(view.group, 2);

const rifle = makeViewRifle();
rifle.position.set(0.22, -0.22, -0.46);
rifle.layers.set(2);
rifle.traverse((child) => child.layers.set(2));
rifle.visible = false;
camera.add(rifle);

const warmup = { playerActive: false, px: 0, py: 0, pz: 0, fx: 1, fz: 0, rx: 0, rz: 1, camx: 0, camz: 0 };
for (let i = 0; i < 50; i++) sim.step(0.05, warmup);

const feet = { x: 0, z: 5.35 };
const soldier = { x: -30, z: 18, hp: 100 };
let mode = "title";
let yaw = 0;
let pitch = -0.08;
let zoom = 0.8;
let orbitYaw = 0.35;
let orbitPitch = 0;
let focus = { x: SECTORS[0].x, z: SECTORS[0].z };
let sectorId = SECTORS[0].id;
let cineT = 0;
const cineFrom = new THREE.Vector3();
const cineTo = new THREE.Vector3();
const cineFromQ = new THREE.Quaternion();
const cineToQ = new THREE.Quaternion();
let ammo = 30;
let reserve = 150;
let gunCool = 0;
let reloading = 0;
let recoil = 0;
let recoilYaw = 0;
let bob = 0;
let deadT = 0;
let invuln = 0;
let sensMul = 1;
let simTime = 0;
let frames = 0;
let fpsAccum = 0;
let fpsShow = 0;
let ready = false;
let titleT = 0;

const euler = new THREE.Euler(0, 0, 0, "YXZ");
const ahead = new THREE.Vector3();
const right = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function narrow() {
  return innerWidth / innerHeight < 0.9;
}

function readLook() {
  euler.setFromQuaternion(camera.quaternion, "YXZ");
  yaw = euler.y;
  pitch = euler.x;
}

function writeLook() {
  camera.rotation.order = "YXZ";
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
  camera.rotation.z = 0;
}

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, Math.min(w, h) < 540 ? 1.15 : 1.5);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}

function setFov(fov) {
  const next = narrow() ? Math.min(78, fov + 12) : fov;
  if (camera.fov !== next) {
    camera.fov = next;
    camera.updateProjectionMatrix();
  }
}

function placeOrbit() {
  const c = space.center;
  const dist = 32;
  const yawO = orbitYaw;
  camera.position.set(
    c.x + Math.sin(yawO) * dist * 0.45,
    c.y + 7 + orbitPitch * 8,
    c.z - Math.cos(yawO) * dist
  );
  camera.lookAt(c.x, c.y, c.z);
  setFov(46);
}

function placeStrategic() {
  const t = Math.min(1, zoom / 0.92);
  const elev = 0.2 + t * 0.9 + orbitPitch * 0.25;
  const clamped = Math.max(0.16, Math.min(1.25, elev));
  const altitude = Math.exp(Math.log(6.5) + t * (Math.log(980) - Math.log(6.5)));
  const dist = altitude / Math.sin(clamped);
  const back = Math.cos(clamped) * dist;
  const lx = focus.x - Math.cos(orbitYaw) * back;
  const lz = focus.z - Math.sin(orbitYaw) * back;
  const ground = feetAt(focus.x, focus.z);
  camera.position.set(BATTLE_ORIGIN.x + lx, ground + altitude, BATTLE_ORIGIN.z + lz);
  camera.lookAt(BATTLE_ORIGIN.x + focus.x, ground + 1.5, BATTLE_ORIGIN.z + focus.z);
  setFov(zoom < 0.25 ? 62 : 50);
}

function applyVisibility() {
  const orbiting = (mode === "strategic" && zoom >= 0.93) || (mode === "cinematic" && cineT >= 0.58);
  const onBridge = mode === "title" || mode === "bridge" || mode === "holo" || (mode === "cinematic" && cineT < 0.5);
  const onGround = (mode === "strategic" && zoom < 0.93) || mode === "fps" || mode === "dead";
  camera.layers.disableAll();
  if (onBridge) camera.layers.enable(1);
  if (onGround) camera.layers.enable(2);
  if (orbiting || onBridge || mode === "cinematic") camera.layers.enable(3);
  bridge.group.visible = onBridge;
  view.group.visible = onGround;
  space.group.visible = orbiting || onBridge || mode === "cinematic";
  scene.fog = onGround ? sceneFog : null;
  rifle.visible = mode === "fps" || mode === "dead";
  let fade = 0;
  if (mode === "strategic" && zoom > 0.88 && zoom < 0.98) {
    fade = 1 - Math.abs((zoom - 0.88) / 0.1 - 0.5) * 2;
  }
  if (mode === "cinematic" && cineT > 0.4 && cineT < 0.66) {
    fade = 1 - Math.abs((cineT - 0.4) / 0.26 - 0.5) * 2;
  }
  fadeEl.style.opacity = String(Math.max(0, Math.min(0.92, fade)));
}

function tuneFog() {
  if (mode === "fps" || zoom < 0.14) {
    sceneFog.near = 16;
    sceneFog.far = 210;
    sceneFog.color.set(0x8d7368);
  } else if (zoom < 0.42) {
    sceneFog.near = 50;
    sceneFog.far = 520;
    sceneFog.color.set(0xa48474);
  } else {
    sceneFog.near = 140;
    sceneFog.far = 2000;
    sceneFog.color.set(0xc09a84);
  }
}

function bandLabel() {
  if (mode === "fps" || mode === "dead") return "First person";
  if (mode === "bridge" || mode === "holo") return "Flag bridge";
  if (mode === "cinematic") return "Descent";
  if (zoom > 0.93) return "Orbit";
  if (zoom > 0.72) return "Region";
  if (zoom > 0.4) return "City";
  if (zoom > 0.1) return "Squad";
  return "First person";
}

function objective() {
  if (mode === "bridge" || mode === "holo") return "UHS Resolution. Walk to the table and choose where the army goes in.";
  if (mode === "cinematic") return "Leaving the flag bridge for Voss.";
  if (mode === "fps" || mode === "dead") return "Core plate on your shoulders. Conscripts are on the causeway. The Alliance of the Sun holds the blocks.";
  if (zoom > 0.93) return "Voss, in the one galaxy this war covers. Other galaxies are at war, or at peace, on their own.";
  if (zoom > 0.72) return "The Ash Marches. The front, the supply road, and both armies.";
  if (zoom > 0.4) return "Grey Spire. Armor, guns, and the streets between the lines.";
  return "Close enough to tell plate from cloth, and the Alliance of the Sun from either.";
}

function setZoom(next) {
  zoom = Math.max(0, Math.min(1, next));
  if (mode === "fps" && zoom > 0.07) mode = "strategic";
  if (mode === "strategic" && zoom < 0.045) enterFps();
  const slider = document.getElementById("zoom");
  if (slider && document.activeElement !== slider) slider.value = String(Math.round(zoom * 1000));
}

function enterFps() {
  let x = focus.x - Math.cos(orbitYaw) * 8;
  let z = focus.z - Math.sin(orbitYaw) * 8;
  for (let i = 0; i < 10 && view.solidAt(x, z); i++) {
    x -= Math.cos(orbitYaw) * 4;
    z -= Math.sin(orbitYaw) * 4;
  }
  soldier.x = Math.max(-660, Math.min(660, x));
  soldier.z = Math.max(-560, Math.min(560, z));
  soldier.y = feetAt(soldier.x, soldier.z);
  if (soldier.hp <= 0) soldier.hp = 100;
  yaw = Math.atan2(-(focus.x - soldier.x), -(focus.z - soldier.z));
  pitch = -0.04;
  mode = "fps";
  invuln = 0.6;
}

function beginPlay() {
  audio.resume();
  audio.setHum("bridge");
  titleScreen.classList.add("hide");
  document.body.classList.add("playing");
  if (mode === "title") {
    mode = "bridge";
    readLook();
  }
}

function openHolo() {
  mode = "holo";
  controls.unlock();
  document.getElementById("sheet").hidden = false;
  renderSectors();
  audio.blip();
}

function closeHolo() {
  document.getElementById("sheet").hidden = true;
  if (mode === "holo") mode = "bridge";
}

function startCine() {
  readLook();
  cineFrom.copy(camera.position);
  cineFromQ.copy(camera.quaternion);
  const savedYaw = orbitYaw;
  orbitYaw = 0.2;
  placeOrbit();
  cineTo.copy(camera.position);
  cineToQ.copy(camera.quaternion);
  orbitYaw = savedYaw;
  camera.position.copy(cineFrom);
  camera.quaternion.copy(cineFromQ);
  cineT = 0;
  mode = "cinematic";
  zoom = 1;
}

function selectSector(id) {
  const sector = SECTORS.find((s) => s.id === id) || SECTORS[0];
  sectorId = sector.id;
  focus = { x: sector.x, z: sector.z };
  const brief = document.getElementById("sector-brief");
  if (brief) brief.textContent = sector.brief;
  for (const marker of bridge.markers) {
    const on = marker.userData.sector === sector.id;
    marker.scale.setScalar(on ? 1.35 : 1);
  }
  renderSectors();
}

function renderSectors() {
  const list = document.getElementById("sector-list");
  if (!list) return;
  list.replaceChildren();
  for (const sector of SECTORS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sector" + (sector.id === sectorId ? " on" : "");
    const name = document.createElement("b");
    name.textContent = sector.name;
    const small = document.createElement("small");
    small.textContent = sector.brief;
    btn.append(name, small);
    btn.addEventListener("click", () => {
      selectSector(sector.id);
      audio.blip();
    });
    list.append(btn);
  }
}

function lookAtBridge(x, y, z, tx, ty, tz) {
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
  readLook();
  feet.x = x;
  feet.z = z;
}

function applyView(name) {
  beginPlay();
  titleScreen.classList.add("hide");
  if (name === "title") {
    mode = "title";
    document.body.classList.remove("playing");
    titleScreen.classList.remove("hide");
    return;
  }
  if (name === "bridge") {
    mode = "bridge";
    lookAtBridge(0.2, 1.7, 4.8, 0, 1.3, -4);
    return;
  }
  if (name === "corridor") {
    mode = "bridge";
    lookAtBridge(0.2, 1.68, 16.5, 0, 1.4, 24);
    return;
  }
  if (name === "holo") {
    mode = "holo";
    lookAtBridge(0.15, 2.45, 2.55, 0, 1.15, -0.2);
    document.getElementById("sheet").hidden = false;
    renderSectors();
    return;
  }
  selectSector(name === "city" || name === "squad" ? "spire" : name === "drop" ? "drop" : sectorId);
  mode = "strategic";
  if (name === "orbit") zoom = 1;
  else if (name === "region") zoom = 0.8;
  else if (name === "city") zoom = 0.48;
  else if (name === "squad") {
    zoom = 0.11;
    focus = { x: -90, z: 24 };
    orbitYaw = 0.15;
  } else if (name === "battle") {
    zoom = 0.58;
    focus = { x: 20, z: 0 };
    orbitYaw = 0.55;
  } else if (name === "fps") {
    focus = { x: 24, z: 16 };
    zoom = 0.02;
    soldier.x = -8;
    soldier.z = 18;
    soldier.hp = 100;
    enterFps();
    soldier.x = -6;
    soldier.z = 16;
    yaw = -Math.PI / 2;
    pitch = -0.02;
    mode = "fps";
  }
}

function moveYawPitch(dtLookScale) {
  const [mx, my] = controls.consumeLook();
  const s = (narrow() ? 0.0048 : 0.00215) * sensMul * dtLookScale;
  yaw -= mx * s;
  pitch -= my * s;
  const limit = mode === "fps" ? 1.15 : 1.25;
  if (pitch > limit) pitch = limit;
  if (pitch < -limit) pitch = -limit;
  writeLook();
  ahead.set(0, 0, -1).applyQuaternion(camera.quaternion);
  ahead.y = 0;
  if (ahead.lengthSq() > 0.0001) ahead.normalize();
  right.set(1, 0, 0).applyQuaternion(camera.quaternion);
  right.y = 0;
  if (right.lengthSq() > 0.0001) right.normalize();
}

function glide(body, wishX, wishZ, dt, top, accel) {
  if (body.vx === undefined) body.vx = 0;
  if (body.vz === undefined) body.vz = 0;
  const k = 1 - Math.exp(-dt * accel);
  body.vx += (wishX * top - body.vx) * k;
  body.vz += (wishZ * top - body.vz) * k;
  if (body.vx < 0.02 && body.vx > -0.02) body.vx = 0;
  if (body.vz < 0.02 && body.vz > -0.02) body.vz = 0;
}

function tryStep(x, z, nx, nz, blocked) {
  if (blocked(x, z)) return { x: nx, z: nz };
  let ox = x;
  let oz = z;
  if (!blocked(nx, oz)) ox = nx;
  if (!blocked(ox, nz)) oz = nz;
  return { x: ox, z: oz };
}

function fireRifle() {
  if (gunCool > 0 || reloading > 0 || ammo <= 0 || invuln > 0) return;
  gunCool = 0.11;
  ammo -= 1;
  recoil = Math.min(0.12, recoil + 0.028);
  recoilYaw += (Math.random() - 0.5) * 0.018;
  audio.shot();
  const flash = rifle.userData.flash;
  flash.material.opacity = 1;
  ahead.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const speed = Math.hypot(soldier.vx || 0, soldier.vz || 0);
  const spread = speed > 3.2 ? 0.02 : speed > 0.5 ? 0.008 : 0.002;
  ahead.x += (Math.random() - 0.5) * spread;
  ahead.y += (Math.random() - 0.5) * spread * 0.55;
  ahead.z += (Math.random() - 0.5) * spread;
  ahead.normalize();
  const ox = soldier.x;
  const oy = soldier.y + 1.62;
  const oz = soldier.z;
  const wall = view.occlude(ox, oy, oz, ahead.x, ahead.y, ahead.z, 160);
  const hit = sim.ray(ox, oy, oz, ahead.x, ahead.y, ahead.z, wall);
  const cross = document.getElementById("cross");
  if (hit) {
    const fall = hit.t > 36 ? Math.max(0.38, 1 - (hit.t - 36) / 120) : 1;
    if (hit.kind === 1) sim.hurt(hit.index, 34 * fall);
    else sim.hurtVehicle(hit.index, 18 * fall);
    cross?.classList.add("hit");
  }
}

function updateHud(dt) {
  document.body.dataset.mode = mode;
  const st = sim.stats();
  const band = document.getElementById("band");
  if (band) band.textContent = bandLabel();
  const obj = document.getElementById("obj");
  if (obj) obj.textContent = objective();
  const loc = document.getElementById("loc");
  if (loc) {
    const sector = SECTORS.find((s) => s.id === sectorId);
    loc.textContent = mode === "bridge" || mode === "holo" || mode === "title" ? "UHS Resolution" : "Voss · " + (sector ? sector.name : "Ash Marches");
  }
  const uha = st.core + st.conscript;
  const uhaMax = sim.counts.core + sim.counts.conscript;
  const uhaBar = document.getElementById("uha-bar");
  const aotsBar = document.getElementById("aots-bar");
  if (uhaBar) uhaBar.style.width = (100 * uha / uhaMax).toFixed(1) + "%";
  if (aotsBar) aotsBar.style.width = (100 * st.aots / sim.counts.aots).toFixed(1) + "%";
  const split = document.getElementById("split");
  if (split) split.textContent = "Core " + st.core + "  ·  Conscripts " + st.conscript + "  ·  Alliance of the Sun " + st.aots;
  const result = document.getElementById("result");
  if (result) result.textContent = st.result;
  const ammoEl = document.getElementById("ammo");
  if (ammoEl) ammoEl.textContent = reloading > 0 ? "Reloading" : ammo + "  |  " + reserve;
  const hpEl = document.getElementById("hp");
  if (hpEl) hpEl.style.width = Math.max(0, soldier.hp).toFixed(0) + "%";
  const prompt = document.getElementById("prompt");
  const use = document.getElementById("btn-use");
  let promptText = "";
  let useText = "";
  if (mode === "bridge" && Math.hypot(feet.x, feet.z) < 3.25) {
    promptText = "Open the war map";
    useText = "War map";
  } else if (mode === "holo") {
    useText = "Close";
  } else if (mode === "fps" && Math.hypot(soldier.x - DROP.x, soldier.z - DROP.z) < 14) {
    promptText = "Ammunition and a medic at the ramp";
  } else if (mode === "strategic" && zoom < 0.2) {
    promptText = "Zoom in to take the rifle";
    useText = "Take rifle";
  } else if (mode === "cinematic") {
    useText = "Skip";
  }
  if (prompt) prompt.textContent = promptText;
  if (use) {
    use.hidden = !useText;
    use.textContent = useText;
  }
  document.getElementById("btn-skip").hidden = mode !== "cinematic";
  for (const btn of document.querySelectorAll("[data-order]")) {
    btn.classList.toggle("on", btn.dataset.order === sim.order);
  }
  const menu = document.getElementById("menu");
  if (menu && !menu.hidden) menu.querySelector("h2").textContent = GAME_TITLE;
  fpsAccum += dt;
  frames += 1;
  if (fpsAccum >= 0.5) {
    fpsShow = frames / fpsAccum;
    frames = 0;
    fpsAccum = 0;
    const fpsEl = document.getElementById("fps");
    if (fpsEl) fpsEl.textContent = fpsShow.toFixed(0);
  }
}

function frame(now) {
  const t = now * 0.001;
  const dt = Math.min(0.05, t - (frame.last || t));
  frame.last = t;
  if (!ready) {
    ready = true;
    titleScreen.classList.add("ready");
    window.__EDGE.ready = true;
  }
  titleT += dt;
  if (mode === "title") {
    const u = Math.min(1, titleT / 6);
    camera.position.set(Math.sin(titleT * 0.13) * 0.7, 1.74, 7.1 - u * 1.5);
    camera.lookAt(0, 1.2, -3.5);
    setFov(66);
    controls.consumeLook();
    controls.consumeWheel();
  } else if (mode === "cinematic") {
    cineT += dt * 0.16;
    const u = cineT > 1 ? 1 : cineT * cineT * (3 - 2 * cineT);
    camera.position.lerpVectors(cineFrom, cineTo, u);
    camera.quaternion.slerpQuaternions(cineFromQ, cineToQ, u);
    if (cineT >= 1) {
      mode = "strategic";
      zoom = 1;
      readLook();
    }
  } else if (mode === "bridge" || mode === "holo") {
    if (mode === "bridge") {
      moveYawPitch(1);
      const mv = controls.move();
      const moving = mv.x !== 0 || mv.y !== 0;
      glide(feet, ahead.x * mv.y + right.x * mv.x, ahead.z * mv.y + right.z * mv.x, dt, controls.sprint ? 5.4 : 3.25, moving ? 8 : 11);
      const nx = feet.x + feet.vx * dt;
      const nz = feet.z + feet.vz * dt;
      const stepped = tryStep(feet.x, feet.z, nx, nz, bridge.blocked);
      if (stepped.x === feet.x) feet.vx = 0;
      if (stepped.z === feet.z) feet.vz = 0;
      feet.x = stepped.x;
      feet.z = stepped.z;
      const deckBob = moving ? Math.sin(t * 9) * 0.012 : 0;
      camera.position.set(feet.x, 1.68 + deckBob, feet.z);
      writeLook();
      if (controls.consumeInteract() && Math.hypot(feet.x, feet.z) < 3.25) openHolo();
    } else {
      controls.consumeLook();
      if (controls.consumeInteract()) closeHolo();
    }
    setFov(narrow() ? 76 : 66);
  } else if (mode === "strategic") {
    const mv = controls.move();
    const pan = dt * (30 + zoom * 280);
    focus.x += (Math.cos(orbitYaw) * mv.y - Math.sin(orbitYaw) * mv.x) * pan;
    focus.z += (Math.sin(orbitYaw) * mv.y + Math.cos(orbitYaw) * mv.x) * pan;
    focus.x = Math.max(-640, Math.min(640, focus.x));
    focus.z = Math.max(-540, Math.min(540, focus.z));
    const [mx, my] = controls.consumeLook();
    orbitYaw -= mx * 0.005 * sensMul;
    orbitPitch = Math.max(-0.35, Math.min(0.4, orbitPitch - my * 0.0022 * sensMul));
    if (zoom >= 0.93) placeOrbit();
    else placeStrategic();
    if (controls.consumeInteract() && zoom < 0.22) enterFps();
  } else if (mode === "fps" || mode === "dead") {
    if (mode === "dead") {
      deadT += dt;
      pitch = Math.min(1.1, pitch + dt * 0.4);
      writeLook();
      camera.position.set(BATTLE_ORIGIN.x + soldier.x, soldier.y + 1.1, BATTLE_ORIGIN.z + soldier.z);
      controls.consumeLook();
      if (deadT > 2.4) {
        soldier.hp = 100;
        soldier.x = focus.x - 16;
        soldier.z = focus.z;
        mode = "fps";
        invuln = 1.4;
        yaw = -Math.PI / 2;
        pitch = 0;
      }
    } else {
      moveYawPitch(1);
      pitch += recoil;
      yaw += recoilYaw;
      recoil *= Math.exp(-dt * 7);
      recoilYaw *= Math.exp(-dt * 8);
      writeLook();
      const mv = controls.move();
      const moving = mv.x !== 0 || mv.y !== 0;
      glide(soldier, ahead.x * mv.y + right.x * mv.x, ahead.z * mv.y + right.z * mv.x, dt, controls.sprint ? 6.4 : 4.05, moving ? 9 : 12);
      const nx = soldier.x + soldier.vx * dt;
      const nz = soldier.z + soldier.vz * dt;
      const stepped = tryStep(soldier.x, soldier.z, nx, nz, (x, z) => {
        if (x < -670 || x > 670 || z < -560 || z > 560) return true;
        return view.solidAt(x, z);
      });
      if (stepped.x === soldier.x) soldier.vx = 0;
      if (stepped.z === soldier.z) soldier.vz = 0;
      soldier.x = stepped.x;
      soldier.z = stepped.z;
      soldier.y = feetAt(soldier.x, soldier.z);
      const speed = Math.hypot(soldier.vx, soldier.vz);
      bob += dt * speed * 1.7;
      const bobY = speed > 0.35 ? Math.sin(bob * 2) * 0.032 * Math.min(1, speed / 4) : 0;
      camera.position.set(BATTLE_ORIGIN.x + soldier.x, soldier.y + 1.66 + bobY, BATTLE_ORIGIN.z + soldier.z);
      writeLook();
      gunCool = Math.max(0, gunCool - dt);
      if (reloading > 0) {
        reloading -= dt;
        if (reloading <= 0) {
          const need = 30 - ammo;
          const take = Math.min(need, reserve);
          ammo += take;
          reserve -= take;
        }
      } else if (controls.consumeReload() && ammo < 30 && reserve > 0) {
        reloading = 1.45;
      }
      if (controls.fire) fireRifle();
      if (Math.hypot(soldier.x - DROP.x, soldier.z - DROP.z) < 11) {
        reserve = 180;
        if (ammo === 0) ammo = 30;
        soldier.hp = Math.min(100, soldier.hp + 18 * dt);
      }
      invuln = Math.max(0, invuln - dt);
      const narrowGun = innerWidth < 720;
      rifle.position.x = (narrowGun ? 0.04 : 0.22) + Math.cos(bob * 0.5) * 0.006;
      rifle.position.y = (narrowGun ? -0.34 : -0.22) + Math.sin(bob) * 0.012 - (reloading > 0 ? 0.06 : 0);
      rifle.position.z = narrowGun ? -0.36 : -0.46;
      rifle.userData.flash.material.opacity *= Math.exp(-dt * 22);
      const cross = document.getElementById("cross");
      if (cross && !controls.fire) cross.classList.remove("hit");
    }
  }

  const wheel = controls.consumeWheel();
  if (wheel && (mode === "strategic" || mode === "fps")) setZoom(zoom + wheel * 0.04);
  if (controls.zoomHold && (mode === "strategic" || mode === "fps")) setZoom(zoom + controls.zoomHold * dt * 0.28);

  if (controls.consumeMenu()) {
    const menu = document.getElementById("menu");
    menu.hidden = !menu.hidden;
    if (!menu.hidden) controls.unlock();
  }

  const stepping = mode === "strategic" || mode === "fps" || mode === "dead" || mode === "cinematic";
  if (stepping) {
    sim.step(dt, {
      playerActive: mode === "fps" && invuln <= 0,
      px: soldier.x,
      py: soldier.y,
      pz: soldier.z,
      fx: ahead.x,
      fz: ahead.z,
      rx: right.x,
      rz: right.z,
      camx: camera.position.x - BATTLE_ORIGIN.x,
      camz: camera.position.z - BATTLE_ORIGIN.z,
    });
    if (mode === "fps" && invuln <= 0) {
      soldier.hp -= sim.consumePlayerDamage();
      if (soldier.hp <= 0) {
        soldier.hp = 0;
        mode = "dead";
        deadT = 0;
      }
    } else sim.consumePlayerDamage();
    view.update(dt, camera, BATTLE_ORIGIN);
    simTime += dt;
  }
  if (mode === "title" || mode === "bridge" || mode === "holo" || mode === "cinematic") {
    bridge.update(dt);
    space.update(dt);
  }
  applyVisibility();
  tuneFog();
  updateModules(dt);
  updateHud(dt);
  audio.setHum(mode === "fps" || mode === "dead" ? "fps" : mode === "strategic" ? "battle" : "bridge");
  if (!presentation.current) presentation.current = createPresentation(renderer, scene, camera);
  presentation.current.resize(renderer.domElement.width, renderer.domElement.height, !mobile);
  presentation.current.render();
  requestAnimationFrame(frame);
}

function bootDom() {
  for (const el of document.querySelectorAll("[data-title]")) el.textContent = GAME_TITLE;
  document.title = GAME_TITLE;
  document.getElementById("build").textContent = BUILD;
  document.getElementById("hint").textContent = matchMedia("(pointer: coarse)").matches
    ? "Stick to walk. Drag to look. The war map is the table."
    : "WASD to walk. Mouse to look. The war map is the table.";
  document.getElementById("enter").addEventListener("click", () => beginPlay());
  document.getElementById("btn-descend").addEventListener("click", () => {
    closeHolo();
    startCine();
  });
  document.getElementById("btn-close").addEventListener("click", () => closeHolo());
  document.getElementById("btn-skip").addEventListener("click", () => {
    cineT = 1;
    mode = "strategic";
    zoom = 1;
  });
  document.getElementById("btn-use").addEventListener("click", () => {
    if (mode === "holo") closeHolo();
    else if (mode === "bridge") openHolo();
    else if (mode === "cinematic") {
      mode = "strategic";
      zoom = 1;
    } else if (mode === "strategic") enterFps();
  });
  document.getElementById("zoom").addEventListener("input", (e) => {
    if (mode === "title" || mode === "bridge" || mode === "holo") {
      mode = "strategic";
      beginPlay();
    }
    setZoom(Number(e.target.value) / 1000);
  });
  for (const btn of document.querySelectorAll("[data-zoom]")) {
    btn.addEventListener("click", () => {
      if (mode === "bridge" || mode === "holo" || mode === "title") return;
      const z = Number(btn.dataset.zoom);
      if (z <= 0) enterFps();
      else {
        if (mode === "fps") mode = "strategic";
        setZoom(z);
      }
    });
  }
  for (const btn of document.querySelectorAll("[data-order]")) {
    btn.addEventListener("click", () => {
      sim.setOrder(btn.dataset.order);
      audio.blip();
    });
  }
  document.getElementById("btn-resume").addEventListener("click", () => {
    document.getElementById("menu").hidden = true;
  });
  document.getElementById("btn-bridge").addEventListener("click", () => {
    document.getElementById("menu").hidden = true;
    closeHolo();
    mode = "bridge";
    feet.x = 0;
    feet.z = 5.2;
    lookAtBridge(0, 1.68, 5.2, 0, 1.3, -2);
  });
  document.getElementById("btn-audio").addEventListener("click", () => {
    const on = audio.toggle();
    document.getElementById("btn-audio").textContent = on ? "Sound on" : "Sound off";
  });
  document.getElementById("sens").addEventListener("input", (e) => {
    sensMul = Number(e.target.value) / 50;
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.target !== canvas) return;
    if (mode === "bridge" || mode === "fps") controls.requestLock();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (mode !== "holo" || e.target !== canvas) return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(bridge.markers, true);
    if (!hits.length) return;
    let obj = hits[0].object;
    while (obj && !obj.userData.sector) obj = obj.parent;
    if (obj?.userData.sector) selectSector(obj.userData.sector);
  });
  window.addEventListener("resize", resize);
  selectSector(sectorId);
  resize();
  if (q.has("enter") || q.get("view")) {
    titleScreen.classList.add("ready");
    if (q.get("view")) applyView(q.get("view"));
    else beginPlay();
  }
}

const edge = {
  BUILD,
  title: GAME_TITLE,
  ready: false,
  get mode() { return mode; },
  get fps() { return fpsShow; },
  get zoom() { return zoom; },
  get soldier() { return { x: soldier.x, y: soldier.y, z: soldier.z, hp: soldier.hp }; },
  get feet() { return { x: feet.x, z: feet.z }; },
  stats() { return sim.stats(); },
};
window.__EDGE = edge;

bootDom();
applyVisibility();
const moduleHud = document.getElementById("module-hud");
initModules({
  scene,
  camera,
  renderer,
  input: controls,
  battle: {
    stats() { return sim.stats(); },
    origin: BATTLE_ORIGIN,
    heightAt,
  },
  factions: FACTION,
  lod: { detail: LOD_DISTANCES.detail, mid: LOD_DISTANCES.mid, tier: lodTier },
  hud: {
    mount(el) { moduleHud?.append(el); },
    setLine(id, text) {
      if (!moduleHud) return;
      let node = moduleHud.querySelector(`[data-line="${id}"]`);
      if (!text) { node?.remove(); return; }
      if (!node) {
        node = document.createElement("p");
        node.dataset.line = id;
        moduleHud.append(node);
      }
      node.textContent = text;
    },
  },
  THREE,
}).catch((err) => {
  const el = document.getElementById("boot-error");
  if (el) el.textContent = err && err.message ? err.message : "A module failed to start.";
});
requestAnimationFrame(frame);

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).catch(() => {});
  });
}

window.addEventListener("error", (event) => {
  const el = document.getElementById("boot-error");
  if (el) el.textContent = event.message || "The bridge failed to come up.";
});
