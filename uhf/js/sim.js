import { FACTION, heightAt as defaultHeight } from "./world.js";

const LANES = 16;
const Z0 = -560;
const Z1 = 560;
const MINX = -700;
const MINZ = -620;
const CELL = 25;
const GW = 56;
const GH = 50;
const EV_MAX = 96;
const SHELLS = 16;

const STATS = [
  { hp: 100, range: 42, dmg: 15, rate: 0.46, speed: 2.15, acc: 0.62 },
  { hp: 56, range: 30, dmg: 10, rate: 0.78, speed: 1.62, acc: 0.4 },
  { hp: 80, range: 38, dmg: 13, rate: 0.52, speed: 1.88, acc: 0.55 },
];

export const VEHICLE = Object.freeze({
  IFV: 0,
  TRUCK: 1,
  TANK: 2,
  ARTY: 3,
  GUNSHIP: 4,
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function laneOf(z) {
  let L = Math.floor(((z - Z0) / (Z1 - Z0)) * LANES);
  if (L < 0) L = 0;
  if (L >= LANES) L = LANES - 1;
  return L;
}

function hostile(fa, fb) {
  return (fa === FACTION.AOTS) !== (fb === FACTION.AOTS);
}

/**
 * Infantry and vehicle battle. No rendering. `step` does not allocate.
 * @param {{ seed?: number, mobile?: boolean, heightAt?: (x: number, z: number) => number }} opts
 */
export function createSim(opts = {}) {
  const rand = mulberry32(opts.seed ?? 0x0e4d);
  const heightAt = opts.heightAt || defaultHeight;
  const mobile = !!opts.mobile;
  const counts = mobile
    ? { core: 560, conscript: 1750, aots: 1900 }
    : { core: 980, conscript: 2900, aots: 3200 };
  const n = counts.core + counts.conscript + counts.aots;

  const x = new Float32Array(n);
  const z = new Float32Array(n);
  const y = new Float32Array(n);
  const yaw = new Float32Array(n);
  const hp = new Float32Array(n);
  const hpMax = new Float32Array(n);
  const faction = new Uint8Array(n);
  const alive = new Uint8Array(n);
  const cool = new Float32Array(n);
  const lane = new Uint8Array(n);
  const squad = new Uint8Array(n);
  const squadSlot = new Uint8Array(n);
  const target = new Int32Array(n);
  target.fill(-1);
  const suppress = new Float32Array(n);

  let cursor = 0;
  function spawn(fac, count, x0, x1, z0, z1, squadN) {
    for (let k = 0; k < count; k++) {
      const i = cursor++;
      const xx = x0 + rand() * (x1 - x0);
      const zz = z0 + rand() * (z1 - z0);
      x[i] = xx;
      z[i] = zz;
      y[i] = heightAt(xx, zz);
      faction[i] = fac;
      const st = STATS[fac];
      hpMax[i] = st.hp * (0.86 + rand() * 0.28);
      hp[i] = hpMax[i];
      alive[i] = 1;
      yaw[i] = fac === FACTION.AOTS ? Math.PI : 0;
      lane[i] = laneOf(zz);
      cool[i] = rand() * st.rate;
      if (k < squadN) {
        squad[i] = 1;
        squadSlot[i] = k;
      }
    }
  }

  spawn(FACTION.CORE, counts.core, -100, -6, -180, 210, 8);
  spawn(FACTION.CONSCRIPT, Math.floor(counts.conscript * 0.72), -240, -18, -540, 540, 0);
  spawn(FACTION.CONSCRIPT, counts.conscript - Math.floor(counts.conscript * 0.72), -420, -160, -480, 480, 0);
  spawn(FACTION.AOTS, Math.floor(counts.aots * 0.62), 8, 220, -540, 540, 0);
  spawn(FACTION.AOTS, counts.aots - Math.floor(counts.aots * 0.62), 80, 320, -200, 220, 0);

  const frontX = new Float32Array(LANES);
  const frontTmp = new Float32Array(LANES);
  const uhaP = new Float32Array(LANES);
  const aotsP = new Float32Array(LANES);
  frontX.fill(-4);

  const head = new Int32Array(GW * GH);
  const next = new Int32Array(n);
  const blockedCell = new Uint8Array(GW * GH);

  const VN = 96;
  const vx = new Float32Array(VN);
  const vz = new Float32Array(VN);
  const vy = new Float32Array(VN);
  const vyaw = new Float32Array(VN);
  const vhp = new Float32Array(VN);
  const vkind = new Uint8Array(VN);
  const vfac = new Uint8Array(VN);
  const valive = new Uint8Array(VN);
  const vcool = new Float32Array(VN);
  let vn = 0;

  function addVehicle(kind, fac, px, pz, hp0) {
    const i = vn++;
    vx[i] = px;
    vz[i] = pz;
    vy[i] = kind === VEHICLE.GUNSHIP ? 22 + rand() * 10 : heightAt(px, pz);
    vyaw[i] = fac === FACTION.AOTS ? Math.PI : 0;
    vhp[i] = hp0;
    vkind[i] = kind;
    vfac[i] = fac;
    valive[i] = 1;
    vcool[i] = rand() * 2;
  }

  for (let k = 0; k < 22; k++) addVehicle(VEHICLE.IFV, FACTION.CORE, -70 - rand() * 50, -150 + rand() * 320, 420);
  for (let k = 0; k < 16; k++) addVehicle(VEHICLE.TRUCK, FACTION.CONSCRIPT, -300 - rand() * 80, -400 + rand() * 800, 180);
  for (let k = 0; k < 26; k++) addVehicle(VEHICLE.TANK, FACTION.AOTS, 40 + rand() * 160, -420 + rand() * 840, 520);
  for (let k = 0; k < 8; k++) addVehicle(VEHICLE.ARTY, FACTION.CORE, -360 - rand() * 30, -280 + k * 70, 280);
  for (let k = 0; k < 8; k++) addVehicle(VEHICLE.ARTY, FACTION.AOTS, 430 + rand() * 24, -280 + k * 70, 280);
  for (let k = 0; k < 3; k++) addVehicle(VEHICLE.GUNSHIP, FACTION.CORE, -180 + k * 40, -80 + k * 60, 220);
  for (let k = 0; k < 2; k++) addVehicle(VEHICLE.GUNSHIP, FACTION.AOTS, 200, -40 + k * 90, 200);

  const shells = Array.from({ length: SHELLS }, () => ({
    on: 0, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, t: 0, dur: 1, fac: 0, dmg: 0, rad: 0,
  }));
  let shellCursor = 0;

  const ev = new Float32Array(EV_MAX * 8);
  let evN = 0;

  const killed = [0, 0, 0];
  let order = "push";
  let time = 0;
  let nextReinf = 3;
  let pDmg = 0;
  let shellHits = 0;

  function cellX(px) {
    let c = ((px - MINX) / CELL) | 0;
    if (c < 0) c = 0;
    if (c >= GW) c = GW - 1;
    return c;
  }
  function cellZ(pz) {
    let c = ((pz - MINZ) / CELL) | 0;
    if (c < 0) c = 0;
    if (c >= GH) c = GH - 1;
    return c;
  }
  function cellBlocked(px, pz) {
    return blockedCell[cellZ(pz) * GW + cellX(px)] === 1;
  }

  function emit(type, ax, ay, az, bx, by, bz, fac) {
    if (evN >= EV_MAX) return;
    const o = evN * 8;
    ev[o] = type;
    ev[o + 1] = ax;
    ev[o + 2] = ay;
    ev[o + 3] = az;
    ev[o + 4] = bx;
    ev[o + 5] = by;
    ev[o + 6] = bz;
    ev[o + 7] = fac;
    evN++;
  }

  function splashSuppress(i) {
    const ci = cellZ(z[i]) * GW + cellX(x[i]);
    let j = head[ci];
    let seen = 0;
    while (j >= 0 && seen < 5) {
      if (j !== i && alive[j] && !hostile(faction[i], faction[j])) {
        const nextSup = suppress[j] + 0.55;
        suppress[j] = nextSup > 1.8 ? 1.8 : nextSup;
        seen++;
      }
      j = next[j];
    }
  }

  function hurt(i, amount) {
    if (!alive[i]) return false;
    const armour = faction[i] === FACTION.CORE ? 0.62 : faction[i] === FACTION.CONSCRIPT ? 1.12 : 0.84;
    hp[i] -= amount * armour;
    const nextSup = suppress[i] + 1.05;
    suppress[i] = nextSup > 2.4 ? 2.4 : nextSup;
    splashSuppress(i);
    if (hp[i] <= 0) {
      alive[i] = 0;
      killed[faction[i]]++;
      return true;
    }
    return false;
  }

  function hurtVehicle(i, amount) {
    if (!valive[i]) return false;
    vhp[i] -= amount;
    if (vhp[i] <= 0) {
      valive[i] = 0;
      return true;
    }
    return false;
  }

  function damageRadius(tx, tz, rad, dmg, ownerFac) {
    const r2 = rad * rad;
    const c0 = cellX(tx);
    const r = Math.ceil(rad / CELL) + 1;
    const cz0 = cellZ(tz);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = c0 + dx;
        const cz = cz0 + dz;
        if (cx < 0 || cz < 0 || cx >= GW || cz >= GH) continue;
        let j = head[cz * GW + cx];
        while (j >= 0) {
          if (alive[j] && hostile(ownerFac, faction[j])) {
            const ex = x[j] - tx;
            const ez = z[j] - tz;
            const d2 = ex * ex + ez * ez;
            if (d2 < r2) {
              const fall = 1 - Math.sqrt(d2) / rad;
              hurt(j, dmg * fall);
            }
          }
          j = next[j];
        }
      }
    }
    for (let i = 0; i < vn; i++) {
      if (!valive[i] || !hostile(ownerFac, vfac[i]) || vkind[i] === VEHICLE.GUNSHIP) continue;
      const ex = vx[i] - tx;
      const ez = vz[i] - tz;
      if (ex * ex + ez * ez < (rad + 3) * (rad + 3)) hurtVehicle(i, dmg * 0.45);
    }
  }

  function launchShell(sx, sy, sz, tx, tz, fac, dmg, rad) {
    const s = shells[shellCursor];
    shellCursor = (shellCursor + 1) % SHELLS;
    s.on = 1;
    s.x = sx;
    s.y = sy;
    s.z = sz;
    s.tx = tx;
    s.ty = heightAt(tx, tz);
    s.tz = tz;
    s.t = 0;
    s.dur = 1.15 + rand() * 0.35;
    s.fac = fac;
    s.dmg = dmg;
    s.rad = rad;
  }

  function findEnemyAt(px, pz, fac, range) {
    const cx = cellX(px);
    const cz = cellZ(pz);
    const reach = range > 36 ? 2 : 1;
    let best = -1;
    let bestD = range * range;
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const gx = cx + dx;
        const gz = cz + dz;
        if (gx < 0 || gz < 0 || gx >= GW || gz >= GH) continue;
        let j = head[gz * GW + gx];
        let guard = 0;
        while (j >= 0 && guard++ < 24) {
          if (alive[j] && hostile(fac, faction[j])) {
            const ex = x[j] - px;
            const ez = z[j] - pz;
            const d2 = ex * ex + ez * ez;
            if (d2 < bestD) {
              bestD = d2;
              best = j;
            }
          }
          j = next[j];
        }
      }
    }
    return best;
  }

  function behindCover(px, pz, threatX) {
    if (cellBlocked(px, pz)) return false;
    const dx = threatX - px;
    if (dx > 6) return cellBlocked(px + 10, pz);
    if (dx < -6) return cellBlocked(px - 10, pz);
    return false;
  }

  const seek = { x: 0, z: 0, ok: false };
  function tryCover(nx, nz, threatX) {
    if (nx < -680 || nx > 680 || nz < -580 || nz > 580) return false;
    if (cellBlocked(nx, nz) || !behindCover(nx, nz, threatX)) return false;
    seek.x = nx;
    seek.z = nz;
    seek.ok = true;
    return true;
  }
  function seekCover(px, pz, threatX) {
    seek.ok = false;
    const back = threatX > px ? -10 : 10;
    if (tryCover(px, pz + 12, threatX)) return;
    if (tryCover(px, pz - 12, threatX)) return;
    tryCover(px + back, pz, threatX);
  }

  function losClear(ax, az, bx, bz) {
    for (let s = 1; s <= 3; s++) {
      const u = s / 4;
      if (cellBlocked(ax + (bx - ax) * u, az + (bz - az) * u)) return false;
    }
    return true;
  }

  function clampUnit(i) {
    if (x[i] < -680) x[i] = -680;
    if (x[i] > 680) x[i] = 680;
    if (z[i] < -580) z[i] = -580;
    if (z[i] > 580) z[i] = 580;
  }

  function step(dt, ctx) {
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    time += dt;
    evN = 0;
    const camx = ctx.camx;
    const camz = ctx.camz;
    const near2 = 170 * 170;

    head.fill(-1);
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const ci = cellZ(z[i]) * GW + cellX(x[i]);
      next[i] = head[ci];
      head[ci] = i;
    }

    uhaP.fill(0);
    aotsP.fill(0);
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const L = lane[i];
      if (Math.abs(x[i] - frontX[L]) > 90) continue;
      if (faction[i] === FACTION.AOTS) aotsP[L] += 1;
      else uhaP[L] += faction[i] === FACTION.CORE ? 1.55 : 1;
    }
    const bias = order === "push" ? 1.42 : order === "hold" ? 0.28 : 0.85;
    for (let L = 0; L < LANES; L++) {
      const total = uhaP[L] + aotsP[L] + 6;
      let spd = ((uhaP[L] * bias - aotsP[L]) / total) * 7.2;
      if (spd > 3.4) spd = 3.4;
      if (spd < -3.4) spd = -3.4;
      frontX[L] += spd * dt;
      if (frontX[L] < -220) frontX[L] = -220;
      if (frontX[L] > 260) frontX[L] = 260;
    }
    frontTmp[0] = frontX[0];
    frontTmp[LANES - 1] = frontX[LANES - 1];
    for (let L = 1; L < LANES - 1; L++) {
      frontTmp[L] = frontX[L] * 0.66 + (frontX[L - 1] + frontX[L + 1]) * 0.17;
    }
    frontX.set(frontTmp);

    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const fac = faction[i];
      const st = STATS[fac];
      cool[i] -= dt;
      if (suppress[i] > 0) suppress[i] -= dt;
      if (suppress[i] < 0) suppress[i] = 0;
      const L = lane[i];
      const side = fac === FACTION.AOTS ? 1 : -1;
      const threat = frontX[L] + side * -12;
      const own = fac === FACTION.AOTS ? aotsP[L] : uhaP[L];
      const foeN = fac === FACTION.AOTS ? uhaP[L] : aotsP[L];
      const broken = order !== "push" && own + 8 < foeN * 0.7;
      const covered = behindCover(x[i], z[i], threat);
      let tx = frontX[L] + side * (fac === FACTION.CORE ? 9 : 18);
      let tz = z[i];
      if (!squad[i] && Math.abs(x[i] - tx) > 26) {
        const band = i % 6;
        if (band === 0) tz += 22;
        else if (band === 1) tz -= 22;
      }

      if (squad[i] && ctx.playerActive) {
        const s = squadSlot[i];
        const back = 2.4 + (s % 3) * 1.7;
        const lateral = (s - 3.5) * 1.25;
        tx = ctx.px - ctx.fx * back + ctx.rx * lateral;
        tz = ctx.pz - ctx.fz * back + ctx.rz * lateral;
      } else if (order === "screen" && fac !== FACTION.AOTS) {
        tx = 40;
        tz = z[i] * 0.35;
      } else if (broken) {
        tx = frontX[L] + side * 36;
      } else if (suppress[i] > 0.2) {
        seekCover(x[i], z[i], threat);
        if (seek.ok) {
          tx = seek.x;
          tz = seek.z;
        } else if (!(order === "push" && fac === FACTION.CORE)) {
          tx = x[i];
          tz = z[i];
        }
      } else if (covered && !(order === "push" && fac === FACTION.CORE)) {
        tx = x[i];
        tz = z[i];
      } else if (target[i] >= 0 && alive[target[i]]) {
        const ex = x[target[i]] - x[i];
        const ez = z[target[i]] - z[i];
        const d = Math.hypot(ex, ez);
        const blockedLane = cellBlocked(x[i] + (ex > 0 ? 8 : -8), z[i]);
        if (blockedLane && d < st.range) {
          tz = z[i] + ((i & 1) ? 14 : -14);
          tx = x[i];
        } else if (d < st.range && d > 7) {
          tx = x[i] + ex * 0.35;
          tz = z[i] + ez * 0.35;
        } else if (d <= 7) {
          tx = x[i];
          tz = z[i];
        }
      }

      const ox = x[i];
      const oz = z[i];
      let dx = tx - ox;
      let dz = tz - oz;
      const dist = Math.hypot(dx, dz);
      let speed = st.speed;
      if (suppress[i] > 0.2) speed *= order === "push" && fac === FACTION.CORE ? 0.8 : 0.42;
      if (dist > 0.35) {
        const stepLen = Math.min(speed * dt, dist);
        x[i] = ox + (dx / dist) * stepLen;
        z[i] = oz + (dz / dist) * stepLen;
        if (cellBlocked(x[i], z[i])) {
          if (!cellBlocked(ox + (dx / dist) * stepLen, oz)) {
            x[i] = ox + (dx / dist) * stepLen;
            z[i] = oz;
          } else if (!cellBlocked(ox, oz + (dz / dist) * stepLen)) {
            x[i] = ox;
            z[i] = oz + (dz / dist) * stepLen;
          } else {
            x[i] = ox;
            z[i] = oz;
          }
        }
        yaw[i] = Math.atan2(z[i] - oz, x[i] - ox);
      } else {
        const face = threat - x[i];
        if (face > 1 || face < -1) yaw[i] = Math.atan2(0, face);
      }
      clampUnit(i);

      const ci = cellZ(z[i]) * GW + cellX(x[i]);
      let j = head[ci];
      let pushes = 0;
      while (j >= 0 && pushes < 3) {
        if (j !== i && alive[j]) {
          const sx = x[i] - x[j];
          const sz = z[i] - z[j];
          const d2 = sx * sx + sz * sz;
          if (d2 > 0.0001 && d2 < 1.7) {
            const inv = 0.12 / Math.sqrt(d2);
            x[i] += sx * inv;
            z[i] += sz * inv;
          }
        }
        j = next[j];
        pushes++;
      }

      y[i] = heightAt(x[i], z[i]);

      if (cool[i] <= 0) {
        let shotPlayer = false;
        if (ctx.playerActive && fac === FACTION.AOTS) {
          const px = ctx.px - x[i];
          const pz = ctx.pz - z[i];
          const pd = px * px + pz * pz;
          const accShot = suppress[i] > 0.2 ? st.acc * 0.22 : st.acc * 0.55;
          if (pd < st.range * st.range && pd > 9 && losClear(x[i], z[i], ctx.px, ctx.pz) && rand() < accShot) {
            pDmg += 3.1;
            cool[i] = st.rate;
            shotPlayer = true;
            emit(1, x[i], y[i] + 1.35, z[i], ctx.px, (ctx.py || 0) + 1.2, ctx.pz, fac);
          }
        }
        if (!shotPlayer) {
          const foe = findEnemyAt(x[i], z[i], fac, st.range);
          target[i] = foe;
          if (foe >= 0 && losClear(x[i], z[i], x[foe], z[foe])) {
            const distF = Math.hypot(x[foe] - x[i], z[foe] - z[i]);
            const fall = 0.5 + 0.5 * (1 - distF / st.range);
            let acc = st.acc * fall;
            if (suppress[i] > 0.2) acc *= 0.4;
            if (behindCover(x[foe], z[foe], x[i])) acc *= 0.5;
            if (covered) acc *= 1.12;
            if (rand() < acc) {
              hurt(foe, st.dmg * (0.62 + 0.38 * fall));
              cool[i] = st.rate;
              const cdx = x[i] - camx;
              const cdz = z[i] - camz;
              if (cdx * cdx + cdz * cdz < near2 || rand() < 0.04) {
                emit(1, x[i], y[i] + 1.35, z[i], x[foe], y[foe] + 1.0, z[foe], fac);
              }
            } else {
              cool[i] = 0.18;
            }
          } else if (foe >= 0) {
            cool[i] = 0.18;
          } else {
            cool[i] = 0.35;
          }
        }
      }
    }

    for (let i = 0; i < vn; i++) {
      if (!valive[i]) continue;
      vcool[i] -= dt;
      const fac = vfac[i];
      const kind = vkind[i];
      if (kind === VEHICLE.GUNSHIP) {
        vyaw[i] += dt * 0.25 * (fac === FACTION.AOTS ? -1 : 1);
        const rad = 70 + i * 8;
        const cx = fac === FACTION.AOTS ? 160 : -40;
        vx[i] = cx + Math.cos(time * 0.18 + i) * rad;
        vz[i] = Math.sin(time * 0.16 + i * 1.7) * rad;
        vy[i] = 24 + Math.sin(time * 0.7 + i) * 4;
        if (vcool[i] <= 0) {
          const L = laneOf(vz[i]);
          const dir = fac === FACTION.AOTS ? -1 : 1;
          launchShell(vx[i], vy[i], vz[i], frontX[L] + dir * 24, vz[i] + (rand() - 0.5) * 30, fac, 28, 8);
          vcool[i] = 1.6;
          emit(1, vx[i], vy[i], vz[i], frontX[L] + dir * 24, heightAt(frontX[L], vz[i]) + 1, vz[i], fac);
        }
        continue;
      }
      if (kind === VEHICLE.ARTY) {
        if (vcool[i] <= 0) {
          const L = (rand() * LANES) | 0;
          const dir = fac === FACTION.AOTS ? -1 : 1;
          let tx = frontX[L] + dir * (18 + rand() * 36);
          let tz = Z0 + ((L + rand()) * (Z1 - Z0)) / LANES;
          if (order === "screen" && fac !== FACTION.AOTS) {
            tx = 150 + (rand() - 0.5) * 90;
            tz = 20 + (rand() - 0.5) * 90;
          }
          launchShell(vx[i], vy[i] + 2, vz[i], tx, tz, fac, 78, 16);
          vcool[i] = 3.1 + rand() * 1.4;
        }
        continue;
      }
      const L = laneOf(vz[i]);
      const side = fac === FACTION.AOTS ? 1 : -1;
      const stand = frontX[L] + side * (kind === VEHICLE.TRUCK ? 70 : 22);
      const dx = stand - vx[i];
      const spd = (kind === VEHICLE.TRUCK ? 3.2 : 4.1) * dt;
      if (Math.abs(dx) > 2) {
        const stepLen = Math.min(Math.abs(dx), spd);
        const nx = vx[i] + Math.sign(dx) * stepLen;
        if (!cellBlocked(nx, vz[i])) vx[i] = nx;
        vyaw[i] = dx > 0 ? 0 : Math.PI;
      }
      vy[i] = heightAt(vx[i], vz[i]);
      if (kind !== VEHICLE.TRUCK && vcool[i] <= 0) {
        const foe = findEnemyAt(vx[i], vz[i], fac, kind === VEHICLE.TANK ? 70 : 48);
        const dir = fac === FACTION.AOTS ? -1 : 1;
        const tx = foe >= 0 ? x[foe] : frontX[L] + dir * 16;
        const tz = foe >= 0 ? z[foe] : vz[i];
        if (foe >= 0) hurt(foe, kind === VEHICLE.TANK ? 26 : 16);
        emit(1, vx[i], vy[i] + 1.6, vz[i], tx, heightAt(tx, tz) + 1, tz, fac);
        vcool[i] = kind === VEHICLE.TANK ? 1.35 : 0.7;
      }
    }

    for (let s = 0; s < SHELLS; s++) {
      const sh = shells[s];
      if (!sh.on) continue;
      sh.t += dt;
      if (sh.t >= sh.dur) {
        sh.on = 0;
        damageRadius(sh.tx, sh.tz, sh.rad, sh.dmg, sh.fac);
        shellHits++;
        emit(2, sh.tx, sh.ty, sh.tz, sh.rad, 0, 0, sh.fac);
        if (ctx.playerActive) {
          const dx = ctx.px - sh.tx;
          const dz = ctx.pz - sh.tz;
          if (dx * dx + dz * dz < sh.rad * sh.rad) pDmg += sh.dmg * 0.25;
        }
      }
    }

    if (time >= nextReinf) {
      nextReinf = time + (order === "push" ? 2.1 : 3.4);
      reinforce(FACTION.CORE, counts.core, -180, -80);
      reinforce(FACTION.CONSCRIPT, counts.conscript, -460, -240);
      reinforce(FACTION.AOTS, counts.aots, 240, 420);
    }
  }

  function reinforce(fac, cap, x0, x1) {
    let aliveN = 0;
    for (let i = 0; i < n; i++) if (alive[i] && faction[i] === fac) aliveN++;
    const goal = Math.floor(cap * 0.9);
    if (aliveN >= goal) return;
    let need = Math.min(14, goal - aliveN);
    for (let i = 0; i < n && need > 0; i++) {
      if (alive[i] || faction[i] !== fac || squad[i]) continue;
      const zz = Z0 + rand() * (Z1 - Z0);
      const xx = x0 + rand() * (x1 - x0);
      x[i] = xx;
      z[i] = zz;
      y[i] = heightAt(xx, zz);
      hp[i] = hpMax[i];
      alive[i] = 1;
      lane[i] = laneOf(zz);
      cool[i] = 0.8;
      target[i] = -1;
      suppress[i] = 0;
      yaw[i] = fac === FACTION.AOTS ? Math.PI : 0;
      need--;
    }
  }

  function ray(ox, oy, oz, dx, dy, dz, maxDist) {
    let bestI = -1;
    let bestT = maxDist;
    let bestKind = 0;
    const r2 = 0.5 * 0.5;
    for (let i = 0; i < n; i++) {
      if (!alive[i] || faction[i] !== FACTION.AOTS) continue;
      const px = x[i] - ox;
      const py = y[i] + 0.95 - oy;
      const pz = z[i] - oz;
      const t = px * dx + py * dy + pz * dz;
      if (t < 0.4 || t > bestT) continue;
      const ex = ox + dx * t - x[i];
      const ey = oy + dy * t - (y[i] + 0.95);
      const ez = oz + dz * t - z[i];
      if (ex * ex + ey * ey + ez * ez <= r2) {
        bestT = t;
        bestI = i;
        bestKind = 1;
      }
    }
    for (let i = 0; i < vn; i++) {
      if (!valive[i] || vfac[i] !== FACTION.AOTS || vkind[i] === VEHICLE.GUNSHIP) continue;
      const px = vx[i] - ox;
      const py = vy[i] + 1.2 - oy;
      const pz = vz[i] - oz;
      const t = px * dx + py * dy + pz * dz;
      if (t < 0.4 || t > bestT) continue;
      const ex = ox + dx * t - vx[i];
      const ey = oy + dy * t - (vy[i] + 1.2);
      const ez = oz + dz * t - vz[i];
      if (ex * ex + ey * ey + ez * ez <= 2.2 * 2.2) {
        bestT = t;
        bestI = i;
        bestKind = 2;
      }
    }
    if (bestI < 0) return null;
    return { kind: bestKind, index: bestI, t: bestT };
  }

  function avgFront() {
    let s = 0;
    for (let i = 0; i < LANES; i++) s += frontX[i];
    return s / LANES;
  }

  let cacheTick = -1;
  const cache = { core: 0, conscript: 0, aots: 0, front: 0, order, result: "", killedCore: 0, killedCon: 0, killedAots: 0, shells: 0 };
  function stats() {
    if (cacheTick === time) return cache;
    cacheTick = time;
    let core = 0, conscript = 0, aots = 0;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      if (faction[i] === FACTION.CORE) core++;
      else if (faction[i] === FACTION.CONSCRIPT) conscript++;
      else aots++;
    }
    const front = avgFront();
    cache.core = core;
    cache.conscript = conscript;
    cache.aots = aots;
    cache.front = front;
    cache.order = order;
    cache.killedCore = killed[0];
    cache.killedCon = killed[1];
    cache.killedAots = killed[2];
    cache.shells = shellHits;
    cache.result = front > 145 ? "Grey Spire's line is giving way." : front < -150 ? "The landing is being pushed off the marches." : "";
    return cache;
  }

  function markBlocked(boxes) {
    blockedCell.fill(0);
    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
      if (box.h < 2.2) continue;
      const x0 = cellX(box.minx);
      const x1 = cellX(box.maxx);
      const z0 = cellZ(box.minz);
      const z1 = cellZ(box.maxz);
      for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) blockedCell[cz * GW + cx] = 1;
      }
    }
  }

  function shoveOut(boxes) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        if (!alive[i]) continue;
        for (let b = 0; b < boxes.length; b++) {
          const box = boxes[b];
          if (box.h < 2.2) continue;
          if (x[i] > box.minx && x[i] < box.maxx && z[i] > box.minz && z[i] < box.maxz) {
            const dl = x[i] - box.minx;
            const dr = box.maxx - x[i];
            const dt = z[i] - box.minz;
            const db = box.maxz - z[i];
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) x[i] = box.minx - 1;
            else if (m === dr) x[i] = box.maxx + 1;
            else if (m === dt) z[i] = box.minz - 1;
            else z[i] = box.maxz + 1;
            y[i] = heightAt(x[i], z[i]);
          }
        }
      }
    }
  }

  return {
    n,
    x, z, y, yaw, hp, faction, alive, squad, suppress,
    vn, vx, vz, vy, vyaw, vhp, vkind, vfac, valive,
    frontX,
    lanes: LANES,
    shells,
    events: ev,
    get eventCount() { return evN; },
    step,
    ray,
    hurt,
    hurtVehicle,
    stats,
    markBlocked,
    shoveOut,
    setOrder(next) {
      if (next === "push" || next === "hold" || next === "screen") order = next;
    },
    get order() { return order; },
    consumePlayerDamage() {
      const d = pDmg;
      pDmg = 0;
      return d;
    },
    counts,
  };
}

export function selfCheck() {
  const notes = [];
  function run(ord, seconds) {
    const sim = createSim({ seed: 11, mobile: false, heightAt: () => 0 });
    sim.setOrder(ord);
    const ctx = { playerActive: false, px: 0, py: 0, pz: 0, fx: 1, fz: 0, rx: 0, rz: 1, camx: 0, camz: 0 };
    const f0 = sim.stats().front;
    for (let t = 0; t < seconds; t += 0.05) sim.step(0.05, ctx);
    const st = sim.stats();
    let nan = false;
    for (let i = 0; i < sim.n; i += 50) {
      if (!Number.isFinite(sim.x[i]) || !Number.isFinite(sim.z[i])) nan = true;
    }
    return { f0, front: st.front, st, nan, sim };
  }
  const push = run("push", 12);
  const hold = run("hold", 12);
  notes.push(`push front ${push.f0.toFixed(1)} -> ${push.front.toFixed(1)}`);
  notes.push(`hold front ${hold.front.toFixed(1)}`);
  notes.push(`alive core ${push.st.core} conscript ${push.st.conscript} aots ${push.st.aots}`);
  notes.push(`killed ${push.st.killedCore + push.st.killedCon + push.st.killedAots}`);
  let hitOk = false;
  for (let i = 0; i < push.sim.n; i++) {
    if (!push.sim.alive[i] || push.sim.faction[i] !== FACTION.AOTS) continue;
    const hit = push.sim.ray(push.sim.x[i] - 8, 0.95, push.sim.z[i], 1, 0, 0, 30);
    if (hit && hit.kind === 1) hitOk = true;
    break;
  }
  let supOk = false;
  for (let i = 0; i < push.sim.n; i++) {
    if (!push.sim.alive[i]) continue;
    push.sim.hurt(i, 4);
    supOk = push.sim.suppress[i] > 0 && push.sim.alive[i] === 1;
    break;
  }
  if (!supOk) notes.push("suppress missed");
  const killed = push.st.killedCore + push.st.killedCon + push.st.killedAots;
  const ok = !push.nan && !hold.nan
    && push.st.core > 100 && push.st.conscript > 100 && push.st.aots > 100
    && killed > 8
    && push.front > hold.front + 0.4
    && hitOk
    && supOk
    && push.st.shells > 0;
  if (!hitOk) notes.push("ray missed");
  if (!(push.st.shells > 0)) notes.push("no shells");
  return { ok, notes };
}
