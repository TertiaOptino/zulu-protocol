import * as THREE from "../vendor/three.module.js";
import { makeMid, makeSoldier, makeVehicle } from "./soldier.js";
import { makeGlowTexture, makeSoldierSprite, makeWindowEmissive, terrainColor } from "./materials.js";
import { CITY, DROP, heightAt } from "./world.js";
import { VEHICLE } from "./sim.js";

const FACTION_NAME = ["core", "conscript", "aots"];

function mobileShadowOff() {
  return matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 540;
}

function makeImpostor(texture, max) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, alphaTest: 0.15 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       float sx = length(instanceMatrix[0].xyz);
       float sy = length(instanceMatrix[1].xyz);
       mvPosition.xy += position.xy * vec2(sx, sy);
       gl_Position = projectionMatrix * mvPosition;`
    );
  };
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  return mesh;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rayBox(ox, oy, oz, dx, dy, dz, b) {
  let tmin = 0;
  let tmax = Infinity;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const mn = [b.minx, b.base, b.minz];
  const mx = [b.maxx, b.base + b.h, b.maxz];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-8) {
      if (o[a] < mn[a] || o[a] > mx[a]) return null;
    } else {
      let t1 = (mn[a] - o[a]) / d[a];
      let t2 = (mx[a] - o[a]) / d[a];
      if (t1 > t2) {
        const s = t1;
        t1 = t2;
        t2 = s;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  if (tmin < 0) return null;
  return tmin;
}

export function createBattleView(sim) {
  const root = new THREE.Group();
  const rand = mulberry32(9);
  const blocks = [];
  const cover = [];

  const seg = 170;
  const span = 1440;
  const groundGeo = new THREE.PlaneGeometry(span, span, seg, seg);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  const gcol = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    const h = heightAt(x, z);
    gp.setY(i, h);
    const c = terrainColor(x, z, h);
    gcol[i * 3] = c[0];
    gcol[i * 3 + 1] = c[1];
    gcol[i * 3 + 2] = c[2];
  }
  groundGeo.setAttribute("color", new THREE.BufferAttribute(gcol, 3));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 }));
  ground.receiveShadow = true;
  root.add(ground);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1700, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color("#241e22") },
        uHor: { value: new THREE.Color("#c48962") },
        uBot: { value: new THREE.Color("#5c4a42") },
      },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "varying vec3 vP; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uBot; void main(){ float h = normalize(vP).y; vec3 c = mix(uHor, uTop, smoothstep(0.02, 0.55, h)); c = mix(uBot, c, smoothstep(-0.15, 0.08, h)); gl_FragColor = vec4(c, 1.0); }",
    })
  );
  root.add(sky);

  const hemi = new THREE.HemisphereLight(0xe4d2c2, 0x4a3b32, 1.15);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc49a, 3.1);
  sun.position.set(-80, 140, 40);
  sun.castShadow = !mobileShadowOff();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 8;
  sun.shadow.camera.far = 280;
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.bias = -0.0004;
  root.add(sun);
  root.add(sun.target);
  const fill = new THREE.DirectionalLight(0x8ea4c8, 0.35);
  fill.position.set(200, 80, -300);
  root.add(fill);

  const windows = makeWindowEmissive();
  windows.repeat.set(2, 3);
  const bmat = new THREE.MeshLambertMaterial({
    color: 0x6a645e,
    emissive: 0xffc2a0,
    emissiveMap: windows,
    emissiveIntensity: 0.55,
  });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  cube.translate(0, 0.5, 0);
  const buildingSlots = [];
  for (let gz = -5; gz <= 5; gz++) {
    for (let gx = -5; gx <= 5; gx++) {
      if (Math.abs(gx) + Math.abs(gz) === 0) continue;
      if (rand() < 0.16) continue;
      const cx = CITY.x + gx * 46;
      const cz = CITY.z + gz * 46;
      const bw = 13 + rand() * 10;
      const bd = 12 + rand() * 10;
      const tall = rand() > 0.7;
      const bh = tall ? 16 + rand() * 52 : 5 + rand() * 14;
      const base = heightAt(cx, cz);
      blocks.push({ minx: cx - bw / 2, maxx: cx + bw / 2, minz: cz - bd / 2, maxz: cz + bd / 2, base, h: bh });
      buildingSlots.push({ cx, cz, bw, bd, bh, base });
    }
  }
  const buildings = new THREE.InstancedMesh(cube, bmat, buildingSlots.length);
  const dummy = new THREE.Object3D();
  buildingSlots.forEach((b, i) => {
    dummy.position.set(b.cx, b.base, b.cz);
    dummy.scale.set(b.bw, b.bh, b.bd);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);
    const shade = 0.55 + rand() * 0.5;
    buildings.setColorAt(i, new THREE.Color(shade, shade * 0.96, shade * 0.9));
  });
  buildings.instanceMatrix.needsUpdate = true;
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  root.add(buildings);

  const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const rubble = new THREE.InstancedMesh(rubbleGeo, new THREE.MeshLambertMaterial({ color: 0x4a453f }), 220);
  for (let i = 0; i < 220; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 30 + rand() * 520;
    const x = Math.cos(a) * rad * 0.3 + (rand() - 0.5) * 200;
    const z = -200 + rand() * 700;
    const s = 0.35 + rand() * 1.4;
    dummy.position.set(x, heightAt(x, z), z);
    dummy.scale.set(s, s * (0.4 + rand() * 0.5), s);
    dummy.rotation.set(rand(), rand(), rand());
    dummy.updateMatrix();
    rubble.setMatrixAt(i, dummy.matrix);
  }
  rubble.instanceMatrix.needsUpdate = true;
  root.add(rubble);

  for (let i = 0; i < 28; i++) {
    const x = -80 + rand() * 260;
    const z = -180 + rand() * 360;
    const w = 1.2 + rand() * 1.6;
    const d = 0.5 + rand();
    const h = 0.7 + rand() * 0.6;
    cover.push({ minx: x - w / 2, maxx: x + w / 2, minz: z - d / 2, maxz: z + d / 2, base: heightAt(x, z), h });
  }
  if (cover.length) {
    const coverMesh = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial({ color: 0x3e3a36 }), cover.length);
    cover.forEach((b, i) => {
      dummy.position.set((b.minx + b.maxx) / 2, b.base, (b.minz + b.maxz) / 2);
      dummy.scale.set(b.maxx - b.minx, b.h, b.maxz - b.minz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      coverMesh.setMatrixAt(i, dummy.matrix);
    });
    coverMesh.instanceMatrix.needsUpdate = true;
    root.add(coverMesh);
  }

  const lambert = () => new THREE.MeshLambertMaterial({ vertexColors: true });
  const plate = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.42 });
  const detail = FACTION_NAME.map((k) => new THREE.InstancedMesh(makeSoldier(k), plate, 110));
  const mid = FACTION_NAME.map((k) => new THREE.InstancedMesh(makeMid(k), lambert(), 520));
  const far = FACTION_NAME.map((k) => makeImpostor(makeSoldierSprite(k), sim.n));
  for (const list of [detail, mid, far]) {
    for (const mesh of list) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      root.add(mesh);
    }
  }

  const vehGeo = {
    [VEHICLE.IFV]: makeVehicle("ifv"),
    [VEHICLE.TRUCK]: makeVehicle("truck"),
    [VEHICLE.TANK]: makeVehicle("tank"),
    [VEHICLE.ARTY]: makeVehicle("arty"),
    [VEHICLE.GUNSHIP]: makeVehicle("gunship"),
  };
  const vehMesh = {};
  for (const key of Object.keys(vehGeo)) {
    const mesh = new THREE.InstancedMesh(vehGeo[key], lambert(), sim.vn);
    mesh.count = sim.vn;
    mesh.frustumCulled = false;
    vehMesh[key] = mesh;
    root.add(mesh);
  }

  const drop = new THREE.Mesh(makeVehicle("dropship"), lambert());
  drop.position.set(-536, 0, DROP.z);
  root.add(drop);
  const transport = new THREE.Mesh(makeVehicle("gunship"), lambert());
  transport.scale.set(3.2, 3.2, 3.2);
  root.add(transport);

  const wreckMat = new THREE.MeshLambertMaterial({ color: 0x221e1c });
  for (let i = 0; i < 10; i++) {
    const w = new THREE.Mesh(i % 2 ? vehGeo[VEHICLE.TANK] : vehGeo[VEHICLE.IFV], wreckMat);
    const x = -120 + rand() * 280;
    const z = -300 + rand() * 600;
    w.position.set(x, heightAt(x, z) - 0.2, z);
    w.rotation.y = rand() * 6;
    w.rotation.z = (rand() - 0.5) * 0.4;
    root.add(w);
  }

  const ribbonGeo = new THREE.PlaneGeometry(10, 68);
  ribbonGeo.rotateX(-Math.PI / 2);
  const ribbon = new THREE.InstancedMesh(
    ribbonGeo,
    new THREE.MeshBasicMaterial({ color: 0xe7d7b0, transparent: true, opacity: 0.28, depthWrite: false }),
    sim.lanes
  );
  ribbon.frustumCulled = false;
  root.add(ribbon);

  const dustPos = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 900;
    dustPos[i * 3 + 1] = 1 + Math.random() * 18;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 900;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xc4b4a4, size: 0.35, transparent: true, opacity: 0.35, depthWrite: false }));
  root.add(dust);

  const glowTex = makeGlowTexture();
  const flashes = [];
  for (let i = 0; i < 28; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    }));
    s.visible = false;
    s.userData.life = 0;
    root.add(s);
    flashes.push(s);
  }
  const fires = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
      color: 0xff8844,
    }));
    const x = CITY.x + (rand() - 0.5) * 120;
    const z = CITY.z + (rand() - 0.5) * 120;
    s.position.set(x, heightAt(x, z) + 6 + rand() * 10, z);
    s.scale.set(8, 18, 1);
    root.add(s);
    fires.push(s);
  }
  const shellMesh = [];
  for (let i = 0; i < sim.shells.length; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
    m.visible = false;
    root.add(m);
    shellMesh.push(m);
  }

  const tracerGeo = new THREE.BufferGeometry();
  const tracerPos = new Float32Array(80 * 2 * 3);
  const tracerCol = new Float32Array(80 * 2 * 3);
  tracerGeo.setAttribute("position", new THREE.BufferAttribute(tracerPos, 3));
  tracerGeo.setAttribute("color", new THREE.BufferAttribute(tracerCol, 3));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 }));
  root.add(tracers);
  const tracerLife = new Float32Array(80);
  let tracerN = 0;

  const m = new THREE.Matrix4();
  const e = m.elements;
  const tint = new THREE.Color();
  const fwd = new THREE.Vector3();

  function write(mesh, index, x, y, z, yaw, s = 1, sy = 1) {
    const c = Math.cos(yaw) * s;
    const sn = Math.sin(yaw) * s;
    e[0] = c; e[1] = 0; e[2] = -sn; e[3] = 0;
    e[4] = 0; e[5] = sy; e[6] = 0; e[7] = 0;
    e[8] = sn; e[9] = 0; e[10] = c; e[11] = 0;
    e[12] = x; e[13] = y; e[14] = z; e[15] = 1;
    mesh.setMatrixAt(index, m);
  }

  function spawnFlash(x, y, z, scale, color) {
    const s = flashes[spawnFlash.i % flashes.length];
    spawnFlash.i++;
    s.visible = true;
    s.position.set(x, y, z);
    s.scale.set(scale, scale, scale);
    s.material.opacity = 0.95;
    s.material.color.set(color);
    s.userData.life = 0.45;
  }
  spawnFlash.i = 0;

  let time = 0;
  function update(dt, camera, origin) {
    time += dt;
    const cx = camera.position.x - origin.x;
    const cy = camera.position.y - origin.y;
    const cz = camera.position.z - origin.z;
    camera.getWorldDirection(fwd);
    if (sun.castShadow) {
      sun.target.position.set(cx, 0, cz);
      sun.position.set(cx - 70, 130, cz + 36);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.camera.updateProjectionMatrix();
    }
    const dc = [0, 0, 0];
    const mc = [0, 0, 0];
    const fc = [0, 0, 0];
    for (let i = 0; i < sim.n; i++) {
      const fac = sim.faction[i];
      const px = sim.x[i];
      const py = sim.y[i];
      const pz = sim.z[i];
      const dx = px - cx;
      const dy = py + 1 - cy;
      const dz = pz - cz;
      const dist = Math.hypot(dx, dy, dz);
      const ahead = dx * fwd.x + dy * fwd.y + dz * fwd.z;
      if (ahead < -6 && dist > 14) continue;
      const alive = sim.alive[i] === 1;
      if (!alive) {
        if (dist > 160 || fc[fac] >= far[fac].instanceMatrix.count) continue;
        const slot = fc[fac]++;
        write(far[fac], slot, px, py + 0.05, pz, sim.yaw[i], 0.85, 0.32);
        far[fac].setColorAt(slot, tint.setRGB(0.35, 0.32, 0.3));
        continue;
      }
      const low = sim.suppress[i] > 0.25;
      if (dist < 36 && dc[fac] < detail[fac].instanceMatrix.count) {
        const bob = low ? 0 : Math.sin(time * 7 + i) * 0.035;
        write(detail[fac], dc[fac]++, px, py + bob, pz, sim.yaw[i], 1, low ? 0.72 : 1);
      } else if (dist < 140 && mc[fac] < mid[fac].instanceMatrix.count) {
        write(mid[fac], mc[fac]++, px, py, pz, sim.yaw[i], 1, low ? 0.72 : 1);
      } else if (fc[fac] < far[fac].instanceMatrix.count) {
        const slot = fc[fac]++;
        write(far[fac], slot, px, py, pz, sim.yaw[i], low ? 0.7 : 0.78, low ? 1.2 : 1.9);
        const k = 0.86 + ((i * 17) % 11) * 0.012;
        tint.setRGB(k, k, k);
        far[fac].setColorAt(slot, tint);
      }
    }
    for (let f = 0; f < 3; f++) {
      detail[f].count = dc[f];
      detail[f].instanceMatrix.needsUpdate = true;
      mid[f].count = mc[f];
      mid[f].instanceMatrix.needsUpdate = true;
      far[f].count = fc[f];
      far[f].instanceMatrix.needsUpdate = true;
      if (far[f].instanceColor) far[f].instanceColor.needsUpdate = true;
    }

    const buckets = [[], [], [], [], []];
    for (let i = 0; i < sim.vn; i++) {
      buckets[sim.vkind[i]].push(i);
    }
    for (let kind = 0; kind < 5; kind++) {
      const mesh = vehMesh[kind];
      const ids = buckets[kind];
      let slot = 0;
      for (const i of ids) {
        const dead = sim.valive[i] === 0;
        const yy = sim.vkind[i] === VEHICLE.GUNSHIP && !dead ? sim.vy[i] : sim.vy[i] + (dead ? 0.2 : 0);
        write(mesh, slot++, sim.vx[i], yy, sim.vz[i], sim.vyaw[i], 1, dead ? 0.45 : 1);
      }
      mesh.count = slot;
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (let L = 0; L < sim.lanes; L++) {
      const z = -560 + ((L + 0.5) / sim.lanes) * 1120;
      dummy.position.set(sim.frontX[L], heightAt(sim.frontX[L], z) + 0.4, z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      ribbon.setMatrixAt(L, dummy.matrix);
    }
    ribbon.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < sim.shells.length; i++) {
      const s = sim.shells[i];
      const mesh = shellMesh[i];
      if (!s.on) {
        mesh.visible = false;
        continue;
      }
      const u = s.t / s.dur;
      mesh.visible = true;
      mesh.position.set(
        s.x + (s.tx - s.x) * u,
        s.y + (s.ty - s.y) * u + Math.sin(Math.PI * u) * 70,
        s.z + (s.tz - s.z) * u
      );
    }

    const evN = sim.eventCount;
    const ev = sim.events;
    for (let i = 0; i < evN; i++) {
      const o = i * 8;
      const type = ev[o];
      if (type === 2) spawnFlash(ev[o + 1], ev[o + 2] + 2, ev[o + 3], 10 + ev[o + 4], 0xffc48a);
      if (type === 1 && tracerN < 80) {
        const slot = tracerN++;
        tracerLife[slot] = 0.09;
        const b = slot * 6;
        tracerPos[b] = ev[o + 1];
        tracerPos[b + 1] = ev[o + 2];
        tracerPos[b + 2] = ev[o + 3];
        tracerPos[b + 3] = ev[o + 4];
        tracerPos[b + 4] = ev[o + 5];
        tracerPos[b + 5] = ev[o + 6];
        const rust = ev[o + 7] === 2;
        for (let k = 0; k < 2; k++) {
          tracerCol[b + k * 3] = rust ? 1 : 0.85;
          tracerCol[b + k * 3 + 1] = rust ? 0.55 : 0.9;
          tracerCol[b + k * 3 + 2] = rust ? 0.3 : 1;
        }
      }
    }
    let writeT = 0;
    for (let i = 0; i < tracerN; i++) {
      tracerLife[i] -= dt;
      if (tracerLife[i] <= 0) continue;
      const src = i * 6;
      const dst = writeT * 6;
      for (let k = 0; k < 6; k++) {
        tracerPos[dst + k] = tracerPos[src + k];
        tracerCol[dst + k] = tracerCol[src + k];
      }
      tracerLife[writeT] = tracerLife[i];
      writeT++;
    }
    tracerN = writeT;
    tracerGeo.setDrawRange(0, tracerN * 2);
    tracerGeo.attributes.position.needsUpdate = true;
    tracerGeo.attributes.color.needsUpdate = true;

    for (const s of flashes) {
      if (!s.visible) continue;
      s.userData.life -= dt;
      s.material.opacity = Math.max(0, s.userData.life * 2);
      s.position.y += dt * 4;
      if (s.userData.life <= 0) s.visible = false;
    }
    const dustArr = dust.geometry.attributes.position.array;
    for (let i = 1; i < dustArr.length; i += 3) {
      dustArr[i] += dt * 0.4;
      if (dustArr[i] > 22) dustArr[i] = 1;
    }
    dust.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < fires.length; i++) {
      const s = fires[i];
      const f = 0.85 + Math.sin(time * 5 + i) * 0.15;
      s.scale.set(7 * f, 16 + Math.sin(time * 3 + i) * 3, 1);
    }
    transport.position.set(-80 + Math.cos(time * 0.07) * 220, 54, Math.sin(time * 0.06) * 160);
    transport.rotation.y = time * 0.07 + Math.PI;
  }

  function solidAt(x, z) {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (x > b.minx - 0.35 && x < b.maxx + 0.35 && z > b.minz - 0.35 && z < b.maxz + 0.35) return true;
    }
    for (let i = 0; i < cover.length; i++) {
      const b = cover[i];
      if (x > b.minx && x < b.maxx && z > b.minz && z < b.maxz) return true;
    }
    return false;
  }

  function occlude(ox, oy, oz, dx, dy, dz, maxT) {
    let best = maxT;
    for (let i = 0; i < blocks.length; i++) {
      const t = rayBox(ox, oy, oz, dx, dy, dz, blocks[i]);
      if (t !== null && t < best) best = t;
    }
    for (let i = 0; i < cover.length; i++) {
      const t = rayBox(ox, oy, oz, dx, dy, dz, cover[i]);
      if (t !== null && t < best) best = t;
    }
    return best;
  }

  sim.shoveOut(blocks);
  sim.markBlocked(blocks);

  return { group: root, update, solidAt, occlude, blocks };
}
