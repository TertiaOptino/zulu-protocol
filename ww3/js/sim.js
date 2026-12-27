/**
 * High Command rules. No DOM. Geometry stays in the world file;
 * this state is what saves, rewinds and tests use.
 */
import { unitType, profile, terrainMods, MISSILE_RANGE } from "./units.js";

const STACK = {
  land: [5, 8, 12],
  air: [3, 5, 8],
  heli: [3, 5, 8],
  naval: [4, 7, 10],
  sub: [3, 5, 8],
  missile: [2, 4, 6],
};

export function relationKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const PERSONALITIES = ["aggressive", "defensive", "cautious", "opportunistic", "isolationist"];

export function defaultRules() {
  return {
    stacking: true,
    armyCap: 0,
    slots: 0,
    fog: true,
    spawnAnywhere: false,
    nukesFree: false,
    fallout: true,
    doctrines: true,
  };
}

export function createGame(world, opts = {}) {
  const player = opts.player;
  const nations = {};
  for (const nation of world.nations) {
    const h = hash(nation.id);
    nations[nation.id] = {
      doctrine: nation.id === player && opts.doctrine ? opts.doctrine : nation.doctrine,
      personality: PERSONALITIES[h % PERSONALITIES.length],
      difficulty: "normal",
      ai: nation.id !== player,
      morale: 100,
      score: 0,
    };
  }
  const owners = {};
  for (const province of world.provinces) owners[province.id] = province.sea ? "" : province.iso;
  const state = {
    v: 1,
    turn: 1,
    player,
    movement: opts.movement || "instant",
    auto: "paused",
    escalation: 6,
    rules: { ...defaultRules(), ...(opts.rules || {}) },
    briefing: opts.briefing || "Sandbox. Infinite resources. The full roster is unlocked. End Turn resolves one combat round.",
    events: opts.events || [],
    eventLog: [],
    log: [],
    nations,
    owners,
    fallout: {},
    units: [],
    nextId: 1,
    relations: {},
    slots: {},
    queued: [],
    seen: {},
    snapshots: [],
    future: [],
    winner: null,
    rev: 1,
  };
  for (const nation of world.nations) state.seen[nation.id] = { ...owners };
  if (!opts.empty) seedArmies(state, world);
  state.mode = opts.mode || "sandbox";
  state.minutes = 6 * 60;
  state.speed = 1;
  state.paused = false;
  note(state, "High Command is live. The clock runs until you pause it.");
  return state;
}

function seedArmies(state, world) {
  for (const nation of world.nations) {
    const capital = world.provinces[nation.capital];
    if (!capital) continue;
    spawn(state, world, { type: "mot-inf", owner: nation.id, province: capital.id, level: 1, silent: true, free: true });
    spawn(state, world, { type: "mot-inf", owner: nation.id, province: capital.id, level: 1, silent: true, free: true });
    spawn(state, world, { type: "mbt", owner: nation.id, province: capital.id, level: 1, silent: true, free: true });
    const garrison = world.provinces.find((province) => province.iso === nation.id && !province.sea && province.id !== capital.id && province.n.some((id) => {
      const next = world.provinces[id];
      return next && !next.sea && next.iso && next.iso !== nation.id;
    }));
    if (garrison) spawn(state, world, { type: "mot-inf", owner: nation.id, province: garrison.id, level: 1, silent: true, free: true });
    const port = world.provinces.find((p) => p.iso === nation.id && p.port);
    if (port) {
      const sea = port.n.map((id) => world.provinces[id]).find((p) => p.sea);
      if (sea) spawn(state, world, { type: "corvette", owner: nation.id, province: sea.id, level: 1, silent: true, free: true });
    }
  }
}

export function touch(state) { state.rev++; }

export function note(state, text, kind = "info") {
  state.log.unshift({ turn: state.turn, text, kind });
  if (state.log.length > 80) state.log.length = 80;
}

export function relation(state, a, b) {
  if (!a || !b || a === b) return "self";
  return state.relations[relationKey(a, b)] || "neutral";
}

export function setRelation(state, a, b, value) {
  if (!a || !b || a === b) return;
  const key = relationKey(a, b);
  const prev = state.relations[key] || "neutral";
  if (prev === value) return;
  if (value === "neutral") delete state.relations[key];
  else state.relations[key] = value;
  if (value === "war" && prev !== "war") {
    state.escalation = Math.min(100, state.escalation + 8);
    state.nations[a].morale = Math.max(20, state.nations[a].morale - 3);
    state.nations[b].morale = Math.max(20, state.nations[b].morale - 3);
    note(state, `${nameOf(state, a)} and ${nameOf(state, b)} are at war.`, "war");
  } else if (value === "ally") {
    note(state, `${nameOf(state, a)} and ${nameOf(state, b)} are allies.`, "good");
  }
  touch(state);
}

function nameOf(state, iso) {
  return iso || "neutral";
}

export function nationName(world, iso) {
  return world.nations.find((n) => n.id === iso)?.name || iso || "Neutral";
}

export function defcon(escalation) {
  if (escalation < 16) return 5;
  if (escalation < 36) return 4;
  if (escalation < 56) return 3;
  if (escalation < 76) return 2;
  return 1;
}

export function atWar(state, a, b) {
  return relation(state, a, b) === "war";
}

export function friendly(state, a, b) {
  return a === b || relation(state, a, b) === "ally";
}

export function unitsAt(state, provinceId) {
  return state.units.filter((unit) => unit.province === provinceId && unit.hp > 0);
}

export function armyCount(state, owner) {
  return state.units.filter((unit) => unit.owner === owner && unit.hp > 0).length;
}

function suppliedSet(state, world, owner) {
  const sources = [];
  for (const province of world.provinces) {
    if (province.sea) continue;
    if (state.owners[province.id] !== owner) continue;
    if (province.cap || province.city || province.port) sources.push(province.id);
  }
  const ok = new Set(sources);
  const queue = sources.slice();
  while (queue.length) {
    const id = queue.shift();
    if (state.fallout[id] > 0 && state.rules.fallout) continue;
    for (const next of world.provinces[id].n) {
      const province = world.provinces[next];
      if (province.sea || ok.has(next)) continue;
      if (state.owners[next] !== owner) continue;
      if (state.fallout[next] > 0 && state.rules.fallout) continue;
      ok.add(next);
      queue.push(next);
    }
  }
  const ports = world.provinces.filter((p) => p.port && state.owners[p.id] === owner && ok.has(p.id));
  const seaOk = new Set();
  const seaQ = [];
  for (const port of ports) {
    for (const next of port.n) {
      if (world.provinces[next].sea && !seaOk.has(next)) {
        seaOk.add(next);
        seaQ.push(next);
      }
    }
  }
  while (seaQ.length) {
    const id = seaQ.shift();
    for (const next of world.provinces[id].n) {
      if (!world.provinces[next].sea || seaOk.has(next)) continue;
      seaOk.add(next);
      seaQ.push(next);
    }
  }
  return { land: ok, sea: seaOk };
}

export function supplyProvinces(state, world, owner) {
  return suppliedSet(state, world, owner);
}

export function isSupplied(state, world, unit, cache) {
  const sets = cache || suppliedSet(state, world, unit.owner);
  const province = world.provinces[unit.province];
  if (!province) return false;
  if (province.sea) return sets.sea.has(province.id);
  return sets.land.has(province.id);
}

export function canSpawn(state, world, typeId, owner, provinceId) {
  const type = unitType(typeId);
  const province = world.provinces[provinceId];
  if (!type || !province) return "Unknown unit or province.";
  if (!state.rules.spawnAnywhere) {
    if (state.rules.armyCap > 0 && armyCount(state, owner) >= state.rules.armyCap) return "Army cap reached.";
    const used = state.slots[owner] || 0;
    if (state.rules.slots > 0 && used >= state.rules.slots) return "No reinforcement slots left this turn.";
    const sets = suppliedSet(state, world, owner);
    if (type.domain === "naval" || type.domain === "sub") {
      if (!province.sea || !sets.sea.has(province.id)) return "Naval units spawn in a supplied sea zone off your port.";
    } else if (type.domain === "air") {
      if (state.owners[province.id] !== owner || !province.city || !sets.land.has(province.id)) return "Aircraft spawn at a supplied city.";
      if (type.carrier) {
        /* city is fine; carriers are an extra base */
      }
    } else if (province.sea || state.owners[province.id] !== owner || !sets.land.has(province.id)) {
      return "Spawn in a supplied province you own.";
    }
  } else if ((type.domain === "naval" || type.domain === "sub") && !province.sea) {
    return "Ships and submarines need a sea zone.";
  } else if (type.domain !== "naval" && type.domain !== "sub" && province.sea && !type.amphib) {
    return "That unit cannot spawn at sea.";
  }
  return "";
}

export function spawn(state, world, spec) {
  const type = unitType(spec.type);
  if (!type) return null;
  if (!spec.free && !spec.silent) {
    const why = canSpawn(state, world, spec.type, spec.owner, spec.province);
    if (why) return { error: why };
  }
  const prof = profile(spec.type, spec.level || 1, state.nations[spec.owner]?.doctrine, state.rules.doctrines);
  const province = world.provinces[spec.province];
  let hp = prof.hp;
  if (province?.sea && type.hpSea) hp = type.hpSea;
  if (province?.t === "highsea" && type.seaHp < 1) hp = Math.max(1, Math.round(hp * type.seaHp));
  const unit = {
    id: state.nextId++,
    type: spec.type,
    owner: spec.owner,
    province: spec.province,
    level: prof.level,
    hp,
    max: hp,
    held: 0,
    moved: false,
    home: type.airfield ? spec.province : spec.province,
    aaCool: 0,
    route: null,
  };
  state.units.push(unit);
  if (!spec.free) state.slots[spec.owner] = (state.slots[spec.owner] || 0) + 1;
  if (!spec.silent) {
    note(state, `${nationName(world, spec.owner)} fields ${type.name}.`);
    touch(state);
  }
  return unit;
}

export function removeUnits(state, ids) {
  const drop = new Set(ids);
  state.units = state.units.filter((unit) => !drop.has(unit.id));
  state.queued = state.queued.filter((order) => !drop.has(order.unit));
  touch(state);
}

function passable(state, world, unit, province, from) {
  const type = unitType(unit.type);
  if (state.fallout[province.id] > 0 && state.rules.fallout) return false;
  if (type.domain === "naval" || type.domain === "sub") return !!province.sea;
  if (type.domain === "air") return false;
  if (province.sea) {
    if (type.amphib) return true;
    if (!from) return false;
    if (province.t !== "coastal") return false;
    if (!from.sea && state.owners[from.id] === unit.owner) return true;
    if (from.sea && from.t === "coastal") return true;
    return false;
  }
  return true;
}

function hostileBlock(state, world, unit, province) {
  if (province.sea) {
    return unitsAt(state, province.id).some((other) => other.owner !== unit.owner && atWar(state, unit.owner, other.owner) && (other.type && (unitType(other.type).domain === "naval" || unitType(other.type).domain === "sub")));
  }
  return unitsAt(state, province.id).some((other) => {
    if (other.owner === unit.owner || !atWar(state, unit.owner, other.owner)) return false;
    const domain = unitType(other.type).domain;
    return domain === "land" || domain === "heli";
  });
}

export function findPath(state, world, unit, destId) {
  const type = unitType(unit.type);
  const dest = world.provinces[destId];
  if (!dest || unit.province === destId) return [];
  if (type.airAssault && !dest.sea) {
    const dist = distance(world, unit.province, destId, type.airAssault + 1);
    if (dist >= 0 && dist <= type.airAssault) return [destId];
  }
  if (type.domain === "air") {
    return airPath(state, world, unit, destId);
  }
  const start = unit.province;
  const prev = new Map();
  const queue = [start];
  prev.set(start, -1);
  while (queue.length) {
    const id = queue.shift();
    if (id === destId) break;
    const from = world.provinces[id];
    for (const next of from.n) {
      if (prev.has(next)) continue;
      const province = world.provinces[next];
      if (!passable(state, world, unit, province, from)) continue;
      prev.set(next, id);
      if (next !== destId && hostileBlock(state, world, unit, province)) continue;
      queue.push(next);
    }
  }
  let goal = destId;
  if (!prev.has(destId)) {
    let best = null;
    let bestD = 1e9;
    for (const id of prev.keys()) {
      if (!hostileBlock(state, world, unit, world.provinces[id])) continue;
      const d = (world.provinces[id].c[0] - dest.c[0]) ** 2 + (world.provinces[id].c[1] - dest.c[1]) ** 2;
      if (d < bestD) { bestD = d; best = id; }
    }
    if (best == null) return null;
    goal = best;
  }
  const path = [];
  let cursor = goal;
  while (cursor !== start) {
    path.push(cursor);
    cursor = prev.get(cursor);
  }
  path.reverse();
  return path;
}

function airPath(state, world, unit, destId) {
  const type = unitType(unit.type);
  const dest = world.provinces[destId];
  const range = Math.max(2, profile(unit.type, unit.level, state.nations[unit.owner].doctrine, state.rules.doctrines).rangeHops);
  const legal = (province) => {
    if (province.sea) {
      if (!type.carrier) return false;
      return unitsAt(state, province.id).some((other) => other.owner === unit.owner && other.type === "carrier");
    }
    if (state.owners[province.id] !== unit.owner && relation(state, unit.owner, state.owners[province.id]) !== "ally") return false;
    return !!(province.city || province.cap);
  };
  if (!legal(dest) && !(type.carrier && dest.sea)) return null;
  const jumps = state.movement === "classic" ? 1 : 8;
  let current = unit.province;
  const path = [];
  for (let step = 0; step < jumps; step++) {
    const dist = distance(world, current, destId, range + 1);
    if (dist >= 0 && dist <= range) {
      path.push(destId);
      return path;
    }
    if (state.movement === "classic") return path.length ? path : null;
    // Step toward the destination via the nearest legal airfield that reduces distance.
    let best = null;
    let bestD = distance(world, current, destId, 99);
    for (const province of world.provinces) {
      if (province.id === current || !legal(province)) continue;
      const hop = distance(world, current, province.id, range + 1);
      if (hop < 0 || hop > range) continue;
      const rest = distance(world, province.id, destId, 99);
      if (rest >= 0 && rest < bestD) { bestD = rest; best = province.id; }
    }
    if (best == null) return null;
    path.push(best);
    current = best;
  }
  return path.includes(destId) ? path : null;
}

export function distance(world, from, to, max = 12) {
  if (from === to) return 0;
  const queue = [from];
  const dist = new Map([[from, 0]]);
  while (queue.length) {
    const id = queue.shift();
    const d = dist.get(id);
    if (d >= max) continue;
    for (const next of world.provinces[id].n) {
      if (dist.has(next)) continue;
      dist.set(next, d + 1);
      if (next === to) return d + 1;
      queue.push(next);
    }
  }
  return -1;
}

function declareForEntry(state, world, owner, province) {
  if (province.sea) return;
  const holder = state.owners[province.id];
  if (!holder || holder === owner || relation(state, owner, holder) === "ally") return;
  if (relation(state, owner, holder) !== "war") setRelation(state, owner, holder, "war");
}

export function moveUnits(state, world, ids, destId) {
  const moved = [];
  let stopped = null;
  for (const id of ids) {
    const unit = state.units.find((item) => item.id === id && item.hp > 0);
    if (!unit) continue;
    const type = unitType(unit.type);
    if (type.domain === "missile") continue;
    const from = unit.province;
    const path = findPath(state, world, unit, destId);
    if (!path || !path.length) continue;
    if (state.movement === "classic") {
      unit.route = path.slice();
      moved.push({ id: unit.id, from, to: from, path, classic: true });
      continue;
    }
    const arrive = path[path.length - 1];
    for (const pid of path) declareForEntry(state, world, unit.owner, world.provinces[pid]);
    unit.province = arrive;
    unit.home = type.airfield ? arrive : unit.home;
    unit.moved = true;
    unit.held = 0;
    unit.route = null;
    refreshHull(state, world, unit);
    moved.push({ id: unit.id, from, to: arrive, path });
    if (arrive !== destId) stopped = world.provinces[arrive].name;
  }
  if (moved.length) {
    note(state, stopped ? `Engaged at ${stopped}.` : `Moved ${moved.length} unit${moved.length > 1 ? "s" : ""}.`);
    touch(state);
  }
  return { moved, stopped };
}

function speedOf(state, world, unit) {
  const type = unitType(unit.type);
  const prof = profile(unit.type, unit.level, state.nations[unit.owner].doctrine, state.rules.doctrines);
  const mods = terrainMods(type, world.provinces[unit.province]?.t || "plains", prof.urbanFlat);
  return Math.max(0.4, prof.speed * mods.speed);
}

function refreshHull(state, world, unit) {
  const type = unitType(unit.type);
  const province = world.provinces[unit.province];
  const prof = profile(unit.type, unit.level, state.nations[unit.owner].doctrine, state.rules.doctrines);
  let max = prof.hp;
  if (province?.sea && type.hpSea) max = type.hpSea;
  if (province?.t === "highsea" && type.seaHp < 1) max = Math.max(1, Math.round(prof.hp * type.seaHp));
  const ratio = unit.max > 0 ? unit.hp / unit.max : 1;
  unit.max = max;
  unit.hp = Math.min(max, Math.max(1, ratio * max));
}

export function queueStrike(state, world, ids, destId) {
  let n = 0;
  for (const id of ids) {
    const unit = state.units.find((item) => item.id === id && item.hp > 0);
    if (!unit) continue;
    const type = unitType(unit.type);
    if (type.domain !== "air" && type.domain !== "heli") continue;
    const prof = profile(unit.type, unit.level, state.nations[unit.owner].doctrine, state.rules.doctrines);
    const dist = distance(world, unit.province, destId, prof.rangeHops + 1);
    if (dist < 0 || dist > prof.rangeHops) continue;
    state.queued = state.queued.filter((order) => !(order.unit === id && order.kind === "strike"));
    state.queued.push({ kind: "strike", unit: id, dest: destId });
    n++;
  }
  if (n) {
    note(state, `Strike queued on ${world.provinces[destId].name}.`);
    touch(state);
  }
  return n;
}

export function queueMissile(state, world, unitId, destId, warhead) {
  const unit = state.units.find((item) => item.id === unitId && item.hp > 0);
  if (!unit) return "No launcher.";
  const type = unitType(unit.type);
  const kind = type.missile;
  if (!kind) return "That unit has no missile.";
  if (warhead === "nuclear" && !nukeAllowed(state)) return `Nuclear release is locked until DEFCON 2. Now DEFCON ${defcon(state.escalation)}.`;
  if (warhead === "chemical" && !state.rules.nukesFree && defcon(state.escalation) > 3) return "Chemical weapons unlock at DEFCON 3, or with nukes set free.";
  const dest = world.provinces[destId];
  if (!dest || dest.sea && kind !== "cruise") return "Ballistic missiles and ICBMs strike land.";
  const reach = MISSILE_RANGE[kind];
  if (reach < 900) {
    const dist = distance(world, unit.province, destId, reach + 1);
    if (dist < 0 || dist > reach) return "Target is out of range.";
  }
  state.queued = state.queued.filter((order) => !(order.unit === unitId && order.kind === "missile"));
  state.queued.push({ kind: "missile", unit: unitId, dest: destId, warhead, missile: kind });
  note(state, `${type.name} aimed a ${warhead} ${kind} missile at ${dest.name}.`);
  touch(state);
  return "";
}

export function nukeAllowed(state) {
  return state.rules.nukesFree || defcon(state.escalation) <= 2;
}

export function retreat(state, world, ids) {
  let n = 0;
  for (const id of ids) {
    const unit = state.units.find((item) => item.id === id && item.hp > 0);
    if (!unit) continue;
    const type = unitType(unit.type);
    if (type.domain === "air" || type.domain === "missile") continue;
    const safe = world.provinces[unit.province].n.find((pid) => {
      const province = world.provinces[pid];
      if (type.domain === "naval" || type.domain === "sub") return province.sea && !unitsAt(state, pid).some((other) => atWar(state, unit.owner, other.owner));
      return !province.sea && state.owners[pid] === unit.owner;
    });
    if (safe == null) continue;
    unit.hp = Math.max(1, unit.hp - unit.max * 0.15);
    unit.province = safe;
    unit.held = 0;
    unit.moved = true;
    unit.route = null;
    n++;
  }
  if (n) {
    note(state, `${n} unit${n > 1 ? "s" : ""} retreated, losing hit points.`);
    touch(state);
  }
  return n;
}

export function paint(state, world, provinceId, owner) {
  const province = world.provinces[provinceId];
  if (!province || province.sea) return;
  state.owners[provinceId] = owner || province.iso;
  for (const iso of Object.keys(state.seen)) state.seen[iso][provinceId] = state.owners[provinceId];
  note(state, `${province.name} painted to ${nationName(world, state.owners[provinceId])}.`);
  touch(state);
}

function stackMultiplier(count, domain, on) {
  if (!on) return 1;
  const [full, mid, red] = STACK[domain] || STACK.land;
  if (count <= full) return 1;
  if (count <= mid) return 1 - (count - full) * 0.08;
  if (count <= red) return 0.72;
  return Math.max(0.4, 0.72 - (count - red) * 0.06);
}

function officerBoost(state, unit) {
  const type = unitType(unit.type);
  const present = unitsAt(state, unit.province).filter((other) => other.owner === unit.owner);
  const match = present.some((other) => {
    const officer = unitType(other.type);
    return officer.officer && officer.officer === type.branch && other.id !== unit.id;
  });
  return match ? 1.2 : 1;
}

function shotDamage(state, world, attacker, defender, supply) {
  const aType = unitType(attacker.type);
  const dType = unitType(defender.type);
  const aProf = profile(attacker.type, attacker.level, state.nations[attacker.owner].doctrine, state.rules.doctrines);
  const dProf = profile(defender.type, defender.level, state.nations[defender.owner].doctrine, state.rules.doctrines);
  const terrainA = world.provinces[attacker.province]?.t || "plains";
  const terrainD = world.provinces[defender.province]?.t || "plains";
  const modA = terrainMods(aType, terrainA, aProf.urbanFlat);
  const modD = terrainMods(dType, terrainD, dProf.urbanFlat);
  const key = dType.target;
  const atk = (aProf.ratings[key]?.[0] || 0) * (1 + modA.atk) * officerBoost(state, attacker);
  const def = (dProf.ratings[key]?.[1] || 0) * (1 + modD.def) * officerBoost(state, defender) * (1 + 0.12 * (defender.held || 0));
  if (atk <= 0) return 0;
  let damage = (atk * atk) / (atk + Math.max(0, def) + 1);
  damage *= 0.45 + 0.55 * (attacker.hp / attacker.max);
  if (supply && supply.get(attacker.owner) && !isSupplied(state, world, attacker, supply.get(attacker.owner))) damage *= 0.55;
  const city = world.provinces[defender.province]?.city;
  if (city) damage *= 0.75;
  const mates = unitsAt(state, attacker.province).filter((other) => other.owner === attacker.owner && unitType(other.type).domain === aType.domain);
  damage *= stackMultiplier(mates.length, aType.domain, state.rules.stacking);
  return damage;
}

function deal(defenders, amount, warheadNbc) {
  if (amount <= 0 || !defenders.length) return 0;
  const groups = { 1: [], 2: [], 3: [] };
  for (const unit of defenders) {
    if (unit.hp > 0) groups[unitType(unit.type).echelon || 2].push(unit);
  }
  const weights = { 1: 3, 2: 2, 3: 1 };
  let total = 0;
  for (const key of [1, 2, 3]) if (groups[key].length) total += weights[key];
  if (!total) return 0;
  let dealt = 0;
  for (const key of [1, 2, 3]) {
    if (!groups[key].length) continue;
    const share = amount * (weights[key] / total);
    const each = share / groups[key].length;
    for (const unit of groups[key]) {
      const type = unitType(unit.type);
      const prof = { nbc: type.nbc };
      const resist = warheadNbc ? Math.max(type.nbc || 0, 0) : 0;
      const hit = each * (1 - resist);
      unit.hp -= hit;
      dealt += hit;
      void prof;
    }
  }
  return dealt;
}

function aaReduction(state, world, destId, incoming, attackerOwner) {
  let point = 0;
  let envelope = 0;
  const cooled = [];
  for (const unit of state.units) {
    if (unit.hp <= 0 || unit.owner === attackerOwner || friendly(state, unit.owner, attackerOwner)) continue;
    const type = unitType(unit.type);
    if (!type.aa) continue;
    const hops = distance(world, unit.province, destId, type.aa + 1);
    if (hops < 0 || hops > type.aa) continue;
    const prof = profile(unit.type, unit.level, state.nations[unit.owner].doctrine, state.rules.doctrines);
    const rating = prof.ratings[incoming]?.[0] || 0;
    if (rating <= 0) continue;
    if (hops === 0) point += rating;
    else if (unit.aaCool <= 0) {
      envelope += rating;
      cooled.push(unit);
    }
  }
  for (const unit of cooled) unit.aaCool = 1;
  const raw = point * 1.35 + envelope;
  if (raw <= 0) return 0;
  return Math.min(0.82, raw / (raw + 8));
}

function killDead(state, world) {
  const dead = state.units.filter((unit) => unit.hp <= 0);
  if (!dead.length) return;
  state.units = state.units.filter((unit) => unit.hp > 0);
  const names = [...new Set(dead.map((unit) => unitType(unit.type).name))];
  note(state, `Destroyed: ${names.slice(0, 4).join(", ")}${names.length > 4 ? "…" : ""}.`, "bad");
}

function advanceRoutes(state, world) {
  for (const unit of state.units) {
    if (!unit.route || !unit.route.length || unit.hp <= 0) continue;
    const hops = Math.max(1, Math.round(speedOf(state, world, unit)));
    const step = [];
    while (step.length < hops && unit.route.length) {
      const next = unit.route[0];
      if (!passable(state, world, unit, world.provinces[next], world.provinces[unit.province])) break;
      step.push(unit.route.shift());
      if (hostileBlock(state, world, unit, world.provinces[next])) break;
    }
    if (!step.length) { unit.route = null; continue; }
    const arrive = step[step.length - 1];
    for (const pid of step) declareForEntry(state, world, unit.owner, world.provinces[pid]);
    unit.province = arrive;
    unit.moved = true;
    unit.held = 0;
    if (!unit.route.length) unit.route = null;
    const type = unitType(unit.type);
    if (type.airfield) unit.home = arrive;
    refreshHull(state, world, unit);
  }
}

function resolveMissiles(state, world) {
  const orders = state.queued.filter((order) => order.kind === "missile");
  for (const order of orders) {
    const launcher = state.units.find((unit) => unit.id === order.unit && unit.hp > 0);
    if (!launcher) continue;
    const reduction = aaReduction(state, world, order.dest, "missile", launcher.owner);
    let power = order.warhead === "nuclear" ? 86 : order.warhead === "chemical" ? 28 : order.missile === "cruise" ? 22 : 34;
    if (order.missile === "icbm" && order.warhead === "conventional") power = 40;
    power *= 1 - reduction;
    const dest = world.provinces[order.dest];
    const present = unitsAt(state, order.dest);
    if (order.warhead === "conventional" && order.missile === "cruise") {
      const foes = present.filter((unit) => unit.owner !== launcher.owner);
      deal(foes.length ? foes : present, power, false);
    } else {
      deal(present, power, order.warhead !== "conventional");
      if (order.warhead === "nuclear") {
        for (const next of dest.n) {
          deal(unitsAt(state, next), power * 0.45, true);
          if (state.rules.fallout) state.fallout[next] = Math.max(state.fallout[next] || 0, 1);
        }
        if (state.rules.fallout) state.fallout[dest.id] = Math.max(state.fallout[dest.id] || 0, 3);
        state.escalation = Math.min(100, state.escalation + 25);
        state.nations[launcher.owner].morale = Math.max(5, state.nations[launcher.owner].morale - 18);
        for (const next of dest.n) {
          const holder = state.owners[next];
          if (holder && holder !== launcher.owner && relation(state, launcher.owner, holder) === "neutral") {
            setRelation(state, launcher.owner, holder, "war");
            note(state, `${nationName(world, holder)} enters the war after the nuclear strike.`, "war");
          }
        }
      } else if (order.warhead === "chemical") {
        state.escalation = Math.min(100, state.escalation + 12);
        state.nations[launcher.owner].morale = Math.max(5, state.nations[launcher.owner].morale - 8);
        if (state.rules.fallout) state.fallout[dest.id] = Math.max(state.fallout[dest.id] || 0, 1);
      }
    }
    const where = dest.name;
    note(state, `${order.warhead} ${order.missile} hit ${where}${reduction > 0.2 ? " through air defence" : ""}.`, order.warhead === "nuclear" ? "bad" : "war");
  }
}

function resolveStrikes(state, world, supply) {
  const orders = state.queued.filter((order) => order.kind === "strike");
  for (const order of orders) {
    const unit = state.units.find((item) => item.id === order.unit && item.hp > 0);
    if (!unit) continue;
    const type = unitType(unit.type);
    const incoming = type.domain === "heli" ? "rotary" : "fixed";
    const reduction = aaReduction(state, world, order.dest, incoming, unit.owner);
    const foes = unitsAt(state, order.dest).filter((other) => atWar(state, unit.owner, other.owner));
    if (!foes.length) continue;
    // Strike as if the aircraft were attacking each defender type from its base.
    const ghost = { ...unit, province: order.dest };
    let pool = 0;
    for (const foe of foes) pool += shotDamage(state, world, ghost, foe, supply);
    pool = (pool / Math.max(1, foes.length)) * foes.length * (1 - reduction);
    deal(foes, pool * 0.85, false);
    if (reduction > 0.15) {
      unit.hp -= Math.min(unit.max * 0.45, reduction * unit.max * 0.55);
      note(state, `${type.name} took air-defence fire over ${world.provinces[order.dest].name}.`, "war");
    } else {
      note(state, `${type.name} struck ${world.provinces[order.dest].name}.`, "war");
    }
  }
}

function resolveRanged(state, world, supply) {
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const type = unitType(unit.type);
    const prof = profile(unit.type, unit.level, state.nations[unit.owner].doctrine, state.rules.doctrines);
    if (prof.rangeHops <= 1) continue;
    if (type.domain === "air" || type.domain === "missile") continue;
    for (const other of state.units) {
      if (other.hp <= 0 || other.province === unit.province) continue;
      if (!atWar(state, unit.owner, other.owner)) continue;
      const dist = distance(world, unit.province, other.province, prof.rangeHops + 1);
      if (dist < 0 || dist > prof.rangeHops) continue;
      const damage = shotDamage(state, world, unit, other, supply) * 0.65;
      if (damage <= 0) continue;
      deal([other], damage, false);
    }
  }
}

function resolveMelee(state, world, supply) {
  const provinces = new Map();
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    if (!provinces.has(unit.province)) provinces.set(unit.province, []);
    provinces.get(unit.province).push(unit);
  }
  for (const [pid, stack] of provinces) {
    const owners = [...new Set(stack.map((unit) => unit.owner))];
    const fighting = [];
    for (let i = 0; i < owners.length; i++) {
      for (let j = i + 1; j < owners.length; j++) {
        if (atWar(state, owners[i], owners[j])) fighting.push([owners[i], owners[j]]);
      }
    }
    if (!fighting.length) continue;
    let fought = false;
    for (const [a, b] of fighting) {
      const sideA = stack.filter((unit) => unit.owner === a);
      const sideB = stack.filter((unit) => unit.owner === b);
      const bHolds = sideB.length > 0 && sideB.every((unit) => unit.held > 0 && !unit.moved);
      const aHolds = sideA.length > 0 && sideA.every((unit) => unit.held > 0 && !unit.moved);
      if (!(aHolds && !bHolds)) {
        let pool = 0;
        for (const attacker of sideA) for (const defender of sideB) pool += shotDamage(state, world, attacker, defender, supply);
        if (sideB.length) pool /= sideB.length;
        if (pool > 0) { deal(sideB, pool, false); fought = true; }
      }
      if (!(bHolds && !aHolds)) {
        let pool = 0;
        for (const attacker of sideB) for (const defender of sideA) pool += shotDamage(state, world, attacker, defender, supply);
        if (sideA.length) pool /= sideA.length;
        if (pool > 0) { deal(sideA, pool, false); fought = true; }
      }
    }
    if (fought) note(state, `Battle at ${world.provinces[pid].name}.`, "war");
  }
}

function resolveSupply(state, world) {
  const cache = new Map();
  for (const unit of state.units) {
    if (!cache.has(unit.owner)) cache.set(unit.owner, suppliedSet(state, world, unit.owner));
    if (isSupplied(state, world, unit, cache.get(unit.owner))) continue;
    unit.hp -= unit.max * 0.08;
  }
}

function resolveHealing(state, world) {
  for (const unit of state.units) {
    if (unit.hp <= 0 || unit.hp >= unit.max) continue;
    const province = world.provinces[unit.province];
    const foes = unitsAt(state, unit.province).some((other) => atWar(state, unit.owner, other.owner));
    if (foes) continue;
    let rate = 0;
    if (!province.sea && state.owners[province.id] === unit.owner && province.city) rate = 1;
    if (province.sea && province.t === "coastal") {
      const port = province.n.some((id) => world.provinces[id].port && state.owners[id] === unit.owner);
      if (port) rate = 2;
    }
    if (rate) unit.hp = Math.min(unit.max, unit.hp + rate);
  }
}

function resolveCapture(state, world) {
  const touched = new Set(state.units.map((unit) => unit.province));
  for (const pid of touched) {
    const province = world.provinces[pid];
    if (!province || province.sea) continue;
    const stack = unitsAt(state, pid);
    const land = stack.filter((unit) => {
      const domain = unitType(unit.type).domain;
      return domain === "land" || domain === "heli";
    });
    const captors = land.filter((unit) => unitType(unit.type).capture);
    if (!captors.length) continue;
    const owner = captors[0].owner;
    if (captors.some((unit) => unit.owner !== owner)) continue;
    if (land.some((unit) => unit.owner !== owner && !friendly(state, owner, unit.owner))) continue;
    if (state.owners[pid] === owner) continue;
    const previous = state.owners[pid];
    if (previous && !atWar(state, owner, previous) && relation(state, owner, previous) !== "self") {
      if (relation(state, owner, previous) !== "war") setRelation(state, owner, previous, "war");
    }
    state.owners[pid] = owner;
    note(state, `${nationName(world, owner)} captured ${province.name}.`, "good");
    for (const unit of stack) {
      const type = unitType(unit.type);
      if (unit.owner === previous && (type.domain === "air" || type.airfield)) {
        const city = nearestCity(state, world, unit.owner, pid);
        if (city == null) unit.hp = 0;
        else unit.province = city;
      }
    }
    for (const event of state.events) {
      if (event.trigger?.type === "capture" && event.trigger.province === pid && (!event.trigger.by || event.trigger.by === owner)) {
        if (event.action?.type === "vp") {
          state.nations[event.action.nation || owner].score += event.action.amount || 0;
          state.eventLog.push({ turn: state.turn, text: event.text || `Objective: +${event.action.amount} points.` });
          note(state, event.text || `Objective awarded ${event.action.amount} points.`, "good");
        }
      }
    }
  }
}

function nearestCity(state, world, owner, from) {
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const id = queue.shift();
    const province = world.provinces[id];
    if (id !== from && !province.sea && state.owners[id] === owner && (province.city || province.cap)) return id;
    for (const next of province.n) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return null;
}

function resolveVisionMemory(state, world) {
  for (const iso of Object.keys(state.nations)) {
    const sight = visionMap(state, world, iso);
    state.seen[iso] = state.seen[iso] || {};
    for (const province of world.provinces) {
      if (sight.get(province.id) > 0 && !province.sea) state.seen[iso][province.id] = state.owners[province.id];
    }
  }
}

export function visionMap(state, world, viewer) {
  const map = new Map();
  if (!state.rules.fog) {
    for (const province of world.provinces) map.set(province.id, 2);
    return map;
  }
  for (const province of world.provinces) {
    if (province.sea) continue;
    const owner = state.owners[province.id];
    if (owner && friendly(state, viewer, owner)) map.set(province.id, 2);
  }
  const revealers = [];
  const queue = [];
  for (const unit of state.units) {
    if (unit.hp <= 0 || !friendly(state, viewer, unit.owner)) continue;
    const type = unitType(unit.type);
    const sight = type.sightHops + (unit.level >= 5 ? 1 : 0);
    const radar = sight + (type.radar || 0);
    queue.push([unit.province, 0, sight, radar, true]);
    if (type.reveals) revealers.push(unit);
  }
  const best = new Map();
  while (queue.length) {
    const [id, dist, sight, radar, start] = queue.shift();
    const prev = best.get(id);
    const rank = dist <= sight ? 2 : dist <= radar ? 1 : 0;
    if (prev && prev.dist <= dist && prev.rank >= rank) continue;
    best.set(id, { dist, rank: Math.max(rank, prev?.rank || 0) });
    if (rank) map.set(id, Math.max(map.get(id) || 0, rank));
    const province = world.provinces[id];
    if (!start && province.t === "mountain") continue;
    if (dist >= radar) continue;
    for (const next of province.n) {
      queue.push([next, dist + 1, sight, radar, false]);
    }
  }
  for (const unit of revealers) {
    const reach = unitType(unit.type).sightHops + 1;
    const local = new Set([unit.province]);
    const q = [[unit.province, 0]];
    while (q.length) {
      const [id, dist] = q.shift();
      if (dist >= reach) continue;
      for (const next of world.provinces[id].n) {
        if (local.has(next)) continue;
        local.add(next);
        q.push([next, dist + 1]);
      }
    }
    for (const id of local) map.set(id, 2);
  }
  return map;
}

export function contactAt(state, world, viewer, provinceId, sight) {
  const level = sight.get(provinceId) || 0;
  const stack = unitsAt(state, provinceId).filter((unit) => !friendly(state, viewer, unit.owner));
  if (!stack.length) return null;
  if (level >= 2) {
    const visible = stack.filter((unit) => {
      const stealth = unitType(unit.type).stealth;
      if (!stealth) return true;
      if (stealth === "full") return revealed(state, world, viewer, provinceId);
      return true;
    });
    return visible.length ? { kind: "seen", units: visible } : (stack.some((unit) => unitType(unit.type).stealth === "low") ? { kind: "blip", units: stack } : null);
  }
  if (level === 1) {
    const blips = stack.filter((unit) => unitType(unit.type).stealth !== "full");
    return blips.length ? { kind: "blip", units: blips } : null;
  }
  return null;
}

function revealed(state, world, viewer, provinceId) {
  return state.units.some((unit) => {
    if (unit.hp <= 0 || !friendly(state, viewer, unit.owner) || !unitType(unit.type).reveals) return false;
    const dist = distance(world, unit.province, provinceId, 4);
    return dist >= 0 && dist <= unitType(unit.type).sightHops + 1;
  });
}

function checkWin(state, world) {
  const totals = {};
  let sum = 0;
  for (const province of world.provinces) {
    if (province.sea) continue;
    const owner = state.owners[province.id];
    if (!owner) continue;
    totals[owner] = (totals[owner] || 0) + (province.vp || 1);
    sum += province.vp || 1;
  }
  let leader = null;
  let best = 0;
  for (const [iso, value] of Object.entries(totals)) {
    const score = value + (state.nations[iso]?.score || 0);
    if (score > best) { best = score; leader = iso; }
  }
  if (leader && sum && best / sum >= 0.4 && !state.winner) {
    state.winner = leader;
    note(state, `${nationName(world, leader)} holds 40% of the world's victory points.`, "good");
  }
}

function snapshot(state) {
  const copy = {
    turn: state.turn,
    escalation: state.escalation,
    owners: { ...state.owners },
    fallout: { ...state.fallout },
    units: state.units.map((unit) => ({ ...unit, route: unit.route ? unit.route.slice() : null })),
    nextId: state.nextId,
    relations: { ...state.relations },
    nations: JSON.parse(JSON.stringify(state.nations)),
    rules: { ...state.rules },
    queued: [],
    slots: {},
    winner: state.winner,
    movement: state.movement,
    briefing: state.briefing,
    events: state.events,
    player: state.player,
    seen: JSON.parse(JSON.stringify(state.seen)),
    mode: state.mode,
    minutes: state.minutes,
    speed: state.speed,
    paused: state.paused,
    researchPoints: state.researchPoints ? { ...state.researchPoints } : null,
    unlocked: state.unlocked ? JSON.parse(JSON.stringify(state.unlocked)) : null,
    researchQueue: state.researchQueue ? JSON.parse(JSON.stringify(state.researchQueue)) : null,
    stock: state.stock ? JSON.parse(JSON.stringify(state.stock)) : null,
    buildings: state.buildings ? JSON.parse(JSON.stringify(state.buildings)) : null,
    buildQueue: state.buildQueue ? state.buildQueue.map((job) => ({ ...job })) : null,
    mobilizeQueue: state.mobilizeQueue ? state.mobilizeQueue.map((job) => ({ ...job })) : null,
    market: state.market ? JSON.parse(JSON.stringify(state.market)) : null,
  };
  state.snapshots.push(copy);
  if (state.snapshots.length > 20) state.snapshots.shift();
  state.future = [];
}

function applySnapshot(state, snap) {
  state.turn = snap.turn;
  state.escalation = snap.escalation;
  state.owners = { ...snap.owners };
  state.fallout = { ...snap.fallout };
  state.units = snap.units.map((unit) => ({ ...unit, route: unit.route ? unit.route.slice() : null }));
  state.nextId = snap.nextId;
  state.relations = { ...snap.relations };
  state.nations = JSON.parse(JSON.stringify(snap.nations));
  state.rules = { ...snap.rules };
  state.queued = [];
  state.slots = {};
  state.winner = snap.winner;
  state.movement = snap.movement;
  state.briefing = snap.briefing;
  state.events = snap.events || [];
  state.player = snap.player;
  state.seen = JSON.parse(JSON.stringify(snap.seen));
  state.mode = snap.mode || state.mode;
  state.minutes = snap.minutes ?? state.minutes;
  state.speed = snap.speed ?? state.speed;
  state.paused = snap.paused ?? state.paused;
  state.researchPoints = snap.researchPoints || state.researchPoints;
  state.unlocked = snap.unlocked || state.unlocked;
  state.researchQueue = snap.researchQueue || state.researchQueue;
  state.stock = snap.stock || state.stock;
  state.income = snap.income || state.income;
  state.buildings = snap.buildings || state.buildings;
  state.buildQueue = snap.buildQueue || state.buildQueue;
  state.mobilizeQueue = snap.mobilizeQueue || state.mobilizeQueue;
  state.market = snap.market || state.market;
  state.news = snap.news || state.news;
  state.coalitions = snap.coalitions || state.coalitions;
  touch(state);
}

export function endTurn(state, world, aiAct) {
  snapshot(state);
  if (aiAct) aiAct(state, world);
  advanceRoutes(state, world);
  const supply = new Map();
  for (const iso of Object.keys(state.nations)) supply.set(iso, suppliedSet(state, world, iso));
  resolveMissiles(state, world);
  resolveStrikes(state, world, supply);
  resolveRanged(state, world, supply);
  resolveMelee(state, world, supply);
  killDead(state, world);
  resolveSupply(state, world);
  killDead(state, world);
  resolveHealing(state, world);
  resolveCapture(state, world);
  killDead(state, world);
  for (const unit of state.units) {
    unit.aaCool = Math.max(0, unit.aaCool - 1);
    if (!unit.moved) unit.held = Math.min(3, (unit.held || 0) + 1);
    unit.moved = false;
  }
  for (const id of Object.keys(state.fallout)) {
    state.fallout[id] -= 1;
    if (state.fallout[id] <= 0) delete state.fallout[id];
  }
  for (const nation of Object.values(state.nations)) {
    if (nation.morale < 100) nation.morale = Math.min(100, nation.morale + 1);
  }
  resolveVisionMemory(state, world);
  checkWin(state, world);
  state.queued = [];
  state.slots = {};
  state.turn += 1;
  note(state, `Turn ${state.turn}.`);
  touch(state);
}

export function rewind(state) {
  const snap = state.snapshots.pop();
  if (!snap) return false;
  state.future.push(exportCore(state));
  applySnapshot(state, snap);
  note(state, `Rewound to turn ${state.turn}.`);
  return true;
}

export function redo(state) {
  const snap = state.future.pop();
  if (!snap) return false;
  state.snapshots.push(exportCore(state));
  applySnapshot(state, snap);
  note(state, `Forward to turn ${state.turn}.`);
  return true;
}

function exportCore(state) {
  return {
    turn: state.turn,
    escalation: state.escalation,
    owners: { ...state.owners },
    fallout: { ...state.fallout },
    units: state.units.map((unit) => ({ ...unit, route: unit.route ? unit.route.slice() : null })),
    nextId: state.nextId,
    relations: { ...state.relations },
    nations: JSON.parse(JSON.stringify(state.nations)),
    rules: { ...state.rules },
    queued: state.queued.map((order) => ({ ...order })),
    slots: { ...state.slots },
    winner: state.winner,
    movement: state.movement,
    briefing: state.briefing,
    events: state.events,
    player: state.player,
    seen: JSON.parse(JSON.stringify(state.seen)),
    auto: state.auto,
    mode: state.mode,
    minutes: state.minutes,
    speed: state.speed,
    paused: state.paused,
    researchPoints: state.researchPoints,
    unlocked: state.unlocked,
    researchQueue: state.researchQueue,
    stock: state.stock,
    income: state.income,
    buildings: state.buildings,
    buildQueue: state.buildQueue,
    mobilizeQueue: state.mobilizeQueue,
    market: state.market,
    news: state.news,
    coalitions: state.coalitions,
  };
}

export function exportState(state) {
  return {
    kind: "high-command-scenario",
    version: 1,
    ...exportCore(state),
  };
}

export function importState(state, data) {
  if (!data || data.kind !== "high-command-scenario") throw new Error("That file is not a High Command scenario.");
  applySnapshot(state, data);
  state.auto = data.auto || "paused";
  state.snapshots = [];
  state.future = [];
  note(state, "Scenario loaded.");
}

export function victoryPoints(state, world, owner) {
  let value = state.nations[owner]?.score || 0;
  for (const province of world.provinces) {
    if (!province.sea && state.owners[province.id] === owner) value += province.vp || 1;
  }
  return value;
}

export function worldVictory(world) {
  return world.provinces.reduce((sum, province) => sum + (province.sea ? 0 : (province.vp || 1)), 0);
}
