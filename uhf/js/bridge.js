import * as THREE from "../vendor/three.module.js";
import { makeSoldier, makeVehicle } from "./soldier.js";
import { SECTORS } from "./world.js";

function std(map, color, rough, metal) {
  return new THREE.MeshStandardMaterial({
    map: map || null,
    color: color ?? 0xffffff,
    roughness: rough,
    metalness: metal,
  });
}

function add(parent, mesh, x, y, z, ry = 0, rx = 0) {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, 0);
  parent.add(mesh);
  return mesh;
}

export function createBridge(textures) {
  const root = new THREE.Group();
  const metal = std(textures.wall, 0x9aa3ad, 0.62, 0.55);
  const dark = std(null, 0x14181d, 0.7, 0.4);
  const floor = std(textures.floor, 0xffffff, 0.84, 0.22);
  const paint = std(null, 0x2a3138, 0.55, 0.35);

  const room = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 18), floor);
  room.position.set(0, -0.15, 0);
  room.receiveShadow = true;
  root.add(room);
  const corridorFloor = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 20), floor);
  corridorFloor.position.set(0, -0.15, 18);
  corridorFloor.receiveShadow = true;
  root.add(corridorFloor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(18, 0.25, 18), dark);
  ceiling.position.set(0, 4.55, 0);
  root.add(ceiling);
  const corridorCeil = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 20), dark);
  corridorCeil.position.set(0, 3.35, 18);
  root.add(corridorCeil);

  function wall(w, h, d, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metal);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  }
  wall(0.4, 4.6, 18, -9, 2.3, 0);
  wall(0.4, 4.6, 18, 9, 2.3, 0);
  wall(18, 4.6, 0.4, 0, 2.3, 8.9);
  wall(5.2, 4.6, 0.45, -6.5, 2.3, -9);
  wall(5.2, 4.6, 0.45, 6.5, 2.3, -9);
  wall(8, 1.15, 0.45, 0, 4.0, -9);
  wall(8, 0.9, 0.45, 0, 0.45, -9);
  wall(0.35, 3.2, 20, -2.15, 1.6, 18);
  wall(0.35, 3.2, 20, 2.15, 1.6, 18);
  wall(4.2, 3.2, 0.35, 0, 1.6, 27.8);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9bb4c4,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.5), glassMat);
  glass.position.set(0, 2.35, -8.72);
  root.add(glass);

  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 17.2), paint);
    rib.position.set(i * 2.2, 4.35, 0);
    root.add(rib);
  }

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xb7e6ee });
  for (const z of [-4, 0, 3.5]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.05, 0.1), lampMat);
    bar.position.set(0, 4.28, z);
    root.add(bar);
    const light = new THREE.PointLight(0xb7e4ec, 18, 13, 2);
    light.position.set(0, 4.05, z);
    root.add(light);
  }
  const warm = new THREE.PointLight(0xd8c4a2, 10, 8, 2);
  warm.position.set(0, 2.4, 0);
  root.add(warm);
  const red = new THREE.PointLight(0xff4d3a, 16, 8, 2);
  red.position.set(0.2, 2.6, 22);
  root.add(red);
  const redBulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a4a }));
  redBulb.position.copy(red.position);
  root.add(redBulb);
  const hemi = new THREE.HemisphereLight(0x93a8b8, 0x1a1d22, 0.45);
  root.add(hemi);
  const windowLight = new THREE.DirectionalLight(0xc5d4e4, 0.85);
  windowLight.position.set(0, 3, -12);
  windowLight.target.position.set(0, 1.4, 0);
  root.add(windowLight);
  root.add(windowLight.target);

  const table = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.95, 8), std(null, 0x1a1e24, 0.45, 0.7));
  table.position.set(0, 0.48, 0);
  table.castShadow = true;
  table.receiveShadow = true;
  root.add(table);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(2.16, 0.035, 8, 8), new THREE.MeshBasicMaterial({ color: 0x8ee7f0 }));
  lip.rotation.x = Math.PI / 2;
  lip.position.set(0, 0.98, 0);
  root.add(lip);

  const holo = new THREE.Group();
  holo.position.set(0, 1.02, 0);
  root.add(holo);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 64),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, side: THREE.DoubleSide })
  );
  disc.rotation.x = -Math.PI / 2;
  holo.add(disc);

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 32, 24),
    new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05 })
  );
  planet.position.y = 0.72;
  holo.add(planet);
  const atmos = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xc47a58, transparent: true, opacity: 0.18, depthWrite: false })
  );
  atmos.position.y = 0.72;
  holo.add(atmos);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.008, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0x9ae7f2, transparent: true, opacity: 0.8 })
  );
  ring.position.y = 0.72;
  ring.rotation.x = Math.PI / 2.4;
  holo.add(ring);

  const markers = [];
  for (const sector of SECTORS) {
    const color = sector.id === "spire" ? 0xd4652f : sector.id === "drop" ? 0x8ec8d6 : 0xd9c398;
    const g = new THREE.Group();
    const px = (sector.x / 700) * 1.32;
    const pz = (sector.z / 700) * 1.32;
    g.position.set(px, 0, pz);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
    );
    beam.position.y = 0.38;
    g.add(beam);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color }));
    dot.position.y = 0.06;
    g.add(dot);
    holo.add(g);
    g.userData.sector = sector.id;
    markers.push(g);
  }

  function consoleBank(side) {
    const bank = new THREE.Group();
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.7), paint);
    desk.position.set(0, 0.45, 0);
    desk.castShadow = true;
    bank.add(desk);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), new THREE.MeshBasicMaterial({ map: textures.screen }));
    screen.position.set(0, 1.15, -0.05);
    bank.add(screen);
    const glow = new THREE.PointLight(0x6ec8d4, 2.5, 2.2, 2);
    glow.position.set(0, 1.1, 0.2);
    bank.add(glow);
    bank.position.set(side * 6.7, 0, -1.5);
    bank.rotation.y = side > 0 ? -0.5 : 0.5;
    root.add(bank);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.55), dark);
    chair.position.set(side * 6.2, 0.28, -0.55);
    root.add(chair);
  }
  consoleBank(-1);
  consoleBank(1);
  const fwd = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.6), paint);
  fwd.position.set(0, 0.42, -6.3);
  fwd.castShadow = true;
  root.add(fwd);
  const fwdScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.7), new THREE.MeshBasicMaterial({ map: textures.screen }));
  fwdScreen.position.set(0, 1.15, -6.05);
  root.add(fwdScreen);

  const seal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({ map: textures.seal, transparent: true })
  );
  seal.position.set(0, 3.15, 8.65);
  root.add(seal);

  const plaqueCanvas = document.createElement("canvas");
  plaqueCanvas.width = 512;
  plaqueCanvas.height = 128;
  const pg = plaqueCanvas.getContext("2d");
  pg.fillStyle = "#12151a";
  pg.fillRect(0, 0, 512, 128);
  pg.strokeStyle = "#c4a46a";
  pg.strokeRect(8, 8, 496, 112);
  pg.fillStyle = "#e6e0d4";
  pg.font = "600 36px Inter, sans-serif";
  pg.fillText("UHS RESOLUTION", 28, 58);
  pg.fillStyle = "#c4a46a";
  pg.font = "18px Inter, sans-serif";
  pg.fillText("FLAG BRIDGE  ·  UNITED HUMAN ARMY", 28, 92);
  const plaqueMap = new THREE.CanvasTexture(plaqueCanvas);
  plaqueMap.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: plaqueMap }));
  plaque.position.set(0, 1.15, -8.7);
  root.add(plaque);

  const coreMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  function person(kind, x, y, z, ry) {
    const mesh = new THREE.Mesh(makeSoldier(kind), coreMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  }
  person("officer", 1.7, 0, 0.85, Math.PI);
  person("officer", -6.2, 0.15, -0.7, 0.6);
  person("officer", 6.2, 0.15, -0.7, -0.6);
  person("core", -1.2, 0, 6.4, 0);
  person("core", 0.4, 0.45, 15.2, 1.1);
  person("core", -1.15, 0.15, 15.6, -0.4);
  person("officer", -0.2, 0, 16.4, 1.6);
  person("core", 1.3, 0, 21.5, -1.2);
  person("core", -1.2, 0, 23.4, 0.4);

  const cot = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.7), std(null, 0x6d6758, 0.9, 0));
  cot.position.set(0.15, 0.55, 15.4);
  root.add(cot);
  const crateGeo = new THREE.BoxGeometry(0.7, 0.55, 0.7);
  const crateMat = std(null, 0x3a342c, 0.85, 0.05);
  add(root, new THREE.Mesh(crateGeo, crateMat), -1.3, 0.28, 14.6);
  add(root, new THREE.Mesh(crateGeo, crateMat), -1.45, 0.28, 15.3);
  add(root, new THREE.Mesh(crateGeo, crateMat), 1.35, 0.28, 19.2);
  add(root, new THREE.Mesh(crateGeo, crateMat), 1.2, 0.82, 19.2);

  for (let i = 0; i < 5; i++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 18, 6), dark);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(-1.7 + (i % 2) * 3.3, 3.05, 18);
    root.add(pipe);
  }

  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(70 * 3);
  for (let i = 0; i < 70; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 14;
    dustPos[i * 3 + 1] = 0.4 + Math.random() * 3.4;
    dustPos[i * 3 + 2] = -6 + Math.random() * 12;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xd5e6ee, size: 0.018, transparent: true, opacity: 0.35, depthWrite: false }));
  root.add(dust);

  function blocked(x, z) {
    const inDoor = z >= 8.2 && z <= 9.15 && Math.abs(x) < 0.95;
    const inCorridor = z > 8.7 && z < 27.4 && Math.abs(x) < 1.85;
    const inRoom = Math.abs(x) < 8.55 && z > -8.45 && z < 8.55;
    if (!inRoom && !inCorridor && !inDoor) return true;
    if (z > 8.45 && z < 8.95 && Math.abs(x) >= 0.95 && !inCorridor) return true;
    if (x * x + z * z < 6.4 && z < 2.5 && z > -2.5) return true;
    if (Math.abs(x) > 5.7 && Math.abs(x) < 8.3 && z > -3.2 && z < 0.4) return true;
    if (Math.abs(x) < 1.8 && z > -6.8 && z < -5.6) return true;
    if (z > 14.2 && z < 16.2 && x > -1.75 && x < -0.7) return true;
    if (z > 18.6 && z < 20.2 && x > 0.7 && x < 1.8) return true;
    return false;
  }

  return {
    group: root,
    blocked,
    disc,
    planet,
    ring,
    markers,
    dustPos,
    update(dt) {
      planet.rotation.y += dt * 0.18;
      ring.rotation.z += dt * 0.4;
      const arr = dustPos;
      for (let i = 0; i < 70; i++) {
        arr[i * 3 + 1] += dt * 0.05;
        if (arr[i * 3 + 1] > 3.8) arr[i * 3 + 1] = 0.4;
      }
      dust.geometry.attributes.position.needsUpdate = true;
    },
  };
}

export function createSpace(planetMap) {
  const root = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(8.5, 64, 48),
    new THREE.MeshStandardMaterial({
      map: planetMap,
      roughness: 0.92,
      metalness: 0.04,
      emissive: 0x8a3e22,
      emissiveMap: planetMap,
      emissiveIntensity: 0.55,
    })
  );
  planet.position.set(0, 2.4, -27);
  root.add(planet);
  const atmosGeo = new THREE.SphereGeometry(9.15, 48, 32);
  const atmos = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: { uColor: { value: new THREE.Color("#e0a07a") } },
    vertexShader: "varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "varying vec3 vN; varying vec3 vW; uniform vec3 uColor; void main(){ vec3 view = normalize(cameraPosition - vW); float f = pow(1.0 - clamp(dot(normalize(vN), view), 0.0, 1.0), 3.3); gl_FragColor = vec4(uColor, f * 0.55); }",
  });
  const atmosMesh = new THREE.Mesh(atmosGeo, atmos);
  atmosMesh.position.copy(planet.position);
  root.add(atmosMesh);

  const starPos = [];
  for (let i = 0; i < 1600; i++) {
    const r = 80 + Math.random() * 220;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    const x = planet.position.x + r * Math.sin(ph) * Math.cos(th);
    const y = planet.position.y + r * Math.cos(ph);
    const z = planet.position.z + r * Math.sin(ph) * Math.sin(th);
    if (z > -16 && Math.abs(x) < 30 && y < 20 && y > -5) continue;
    starPos.push(x, y, z);
  }
  const stars = new THREE.BufferGeometry();
  stars.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  root.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xdde6f0, size: 0.55, sizeAttenuation: true })));

  const hull = makeVehicle("cruiser");
  const fleet = new THREE.InstancedMesh(hull, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.68 }), 40);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 40; i++) {
    const ang = (i / 40) * Math.PI * 2;
    const rad = 12.2 + (i % 6) * 0.85;
    const towardBridge = Math.sin(ang) > 0.2;
    dummy.position.set(
      planet.position.x + Math.cos(ang) * rad,
      planet.position.y + Math.sin(ang * 2) * 1.6 + (towardBridge ? 0.4 : 0),
      planet.position.z + Math.sin(ang) * rad * 0.72
    );
    const sc = towardBridge ? 3.4 + (i % 3) * 1.3 : 1.8 + (i % 4) * 0.55;
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.set(0.02 * (i % 3), ang + Math.PI / 2, 0);
    dummy.updateMatrix();
    fleet.setMatrixAt(i, dummy.matrix);
  }
  fleet.instanceMatrix.needsUpdate = true;
  root.add(fleet);

  const sun = new THREE.DirectionalLight(0xffe2c8, 3.4);
  sun.position.copy(planet.position).add(new THREE.Vector3(14, 9, 18));
  sun.target.position.copy(planet.position);
  root.add(sun);
  root.add(sun.target);
  root.add(new THREE.AmbientLight(0x6d7e96, 0.85));
  const rim = new THREE.DirectionalLight(0x9eb6ff, 1.6);
  rim.position.copy(planet.position).add(new THREE.Vector3(-10, 4, -22));
  rim.target.position.copy(planet.position);
  root.add(rim);
  root.add(rim.target);

  return {
    group: root,
    planet,
    center: planet.position.clone(),
    update(dt) {
      planet.rotation.y += dt * 0.03;
    },
  };
}
