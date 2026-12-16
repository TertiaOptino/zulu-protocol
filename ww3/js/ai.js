/**
 * AI nations share the player's infinite resources.
 * Difficulty changes planning, not income. Each AI still caps its own
 * army so a phone can run the whole world.
 */
import { unitType } from "./units.js";
import { armyCount, atWar, moveUnits, queueStrike, relation, setRelation, spawn, unitsAt, victoryPoints } from "./sim.js";

const CAP = { easy: 14, normal: 26, hard: 40, ruthless: 56 };
const ACTIONS = { easy: 1, normal: 2, hard: 3, ruthless: 4 };

export function aiTurn(state, world) {
  const leader = leading(state, world);
  for (const nation of world.nations) {
    const mind = state.nations[nation.id];
    if (!mind || !mind.ai) continue;
    try {
      act(state, world, nation, mind, leader);
    } catch {
      /* one nation must not stop the turn */
    }
  }
}

function act(state, world, nation, mind, leader) {
  const cap = CAP[mind.difficulty] || CAP.normal;
  const actions = ACTIONS[mind.difficulty] || ACTIONS.normal;
  const mine = state.units.filter((unit) => unit.owner === nation.id && unit.hp > 0);
  const borders = borderProvinces(state, world, nation.id);
  const threat = biggestThreat(state, world, nation.id, borders);
  if (mind.personality !== "isolationist" && mind.personality !== "defensive") {
    considerWar(state, world, nation, mind, borders, leader);
  } else if (mind.difficulty === "ruthless" && leader && leader !== nation.id && victoryShare(state, world, leader) > 0.28) {
    if (relation(state, nation.id, leader) !== "war" && borders.some((id) => state.owners[id] === leader || neighborOwner(world, id) === leader)) {
      setRelation(state, nation.id, leader, "war");
    }
  }
  if (armyCount(state, nation.id) < cap) {
    const type = pickUnit(state, world, nation.id, threat, mind);
    const where = spawnProvince(state, world, nation.id, type, borders);
    if (where != null) spawn(state, world, { type, owner: nation.id, province: where, level: mind.difficulty === "ruthless" ? 3 : mind.difficulty === "hard" ? 2 : 1, silent: true });
  }
  const fighters = mine.filter((unit) => unitType(unit.type).domain === "air" || unitType(unit.type).domain === "heli");
  if (fighters.length && threat) {
    const target = weakestEnemyProvince(state, world, nation.id, fighters[0]);
    if (target != null) queueStrike(state, world, [fighters[0].id], target);
  }
  const movers = mine.filter((unit) => unitType(unit.type).domain === "land").slice(0, actions);
  for (const unit of movers) {
    const dest = destination(state, world, nation.id, unit, mind, threat);
    if (dest != null && dest !== unit.province) moveUnits(state, world, [unit.id], dest);
  }
  const ships = mine.filter((unit) => {
    const domain = unitType(unit.type).domain;
    return domain === "naval" || domain === "sub";
  }).slice(0, 1);
  for (const ship of ships) {
    const dest = enemyCoast(state, world, nation.id, ship);
    if (dest != null) moveUnits(state, world, [ship.id], dest);
  }
}

function leading(state, world) {
  let best = null;
  let score = -1;
  for (const nation of world.nations) {
    const value = victoryPoints(state, world, nation.id);
    if (value > score) { score = value; best = nation.id; }
  }
  return best;
}

function victoryShare(state, world, iso) {
  const total = world.provinces.reduce((sum, province) => sum + (province.sea ? 0 : (province.vp || 1)), 0) || 1;
  return victoryPoints(state, world, iso) / total;
}

function borderProvinces(state, world, owner) {
  const out = [];
  for (const province of world.provinces) {
    if (province.sea || state.owners[province.id] !== owner) continue;
    if (province.n.some((id) => {
      const next = world.provinces[id];
      return !next.sea && state.owners[id] && state.owners[id] !== owner;
    })) out.push(province.id);
  }
  return out;
}

function neighborOwner(world, provinceId) {
  for (const id of world.provinces[provinceId].n) {
    const next = world.provinces[id];
    if (!next.sea) return next.iso;
  }
  return "";
}

function biggestThreat(state, world, owner, borders) {
  const tally = {};
  for (const id of borders) {
    for (const next of world.provinces[id].n) {
      const holder = state.owners[next];
      if (!holder || holder === owner || world.provinces[next].sea) continue;
      if (!atWar(state, owner, holder) && relation(state, owner, holder) === "ally") continue;
      const stack = unitsAt(state, next).filter((unit) => unit.owner === holder);
      tally[holder] = (tally[holder] || 0) + stack.length + 1;
    }
  }
  let best = null;
  let score = 0;
  for (const [iso, value] of Object.entries(tally)) if (value > score) { score = value; best = iso; }
  return best;
}

function considerWar(state, world, nation, mind, borders, leader) {
  if (mind.personality === "cautious" && mind.difficulty === "easy") return;
  let target = null;
  let best = 0;
  for (const id of borders) {
    for (const next of world.provinces[id].n) {
      const holder = state.owners[next];
      if (!holder || holder === nation.id || world.provinces[next].sea) continue;
      if (relation(state, nation.id, holder) === "ally" || relation(state, nation.id, holder) === "war") continue;
      const enemy = unitsAt(state, next).length;
      const mine = unitsAt(state, id).filter((unit) => unit.owner === nation.id).length;
      let desire = mine + 2 - enemy;
      if (mind.personality === "aggressive") desire += 2;
      if (mind.personality === "opportunistic") desire += enemy === 0 ? 2 : 0;
      if (mind.personality === "cautious") desire -= 2;
      if (holder === leader && (mind.difficulty === "hard" || mind.difficulty === "ruthless")) desire += 2;
      if (desire > best) { best = desire; target = holder; }
    }
  }
  const need = mind.personality === "aggressive" ? 1 : mind.personality === "opportunistic" ? 2 : 3;
  if (target && best >= need) setRelation(state, nation.id, target, "war");
  if ((mind.difficulty === "hard" || mind.difficulty === "ruthless") && leader && leader !== nation.id && victoryShare(state, world, leader) > 0.32) {
    const others = world.nations.filter((item) => item.id !== nation.id && item.id !== leader && state.nations[item.id].ai);
    const friend = others[hashish(nation.id) % Math.max(1, others.length)];
    if (friend && relation(state, nation.id, friend.id) !== "war") setRelation(state, nation.id, friend.id, "ally");
    if (relation(state, nation.id, leader) !== "ally") setRelation(state, nation.id, leader, "war");
  }
}

function hashish(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
  return h;
}

function enemyMix(state, world, owner, threat) {
  const mix = { hard: 0, air: 0, soft: 0 };
  if (!threat) return mix;
  for (const unit of state.units) {
    if (unit.owner !== threat || unit.hp <= 0) continue;
    const type = unitType(unit.type);
    if (type.domain === "air" || type.domain === "heli") mix.air++;
    else if (type.target === "hard") mix.hard++;
    else mix.soft++;
  }
  return mix;
}

function pickUnit(state, world, owner, threat, mind) {
  const mix = enemyMix(state, world, owner, threat);
  if (mind.personality === "defensive" || mind.personality === "isolationist") {
    if (mix.air > mix.hard) return "sam";
    return hashish(owner + state.turn) % 2 ? "nat-grd" : "maa";
  }
  if (mix.air > 2 && hashish(owner) % 2 === 0) return "sam";
  if (mix.hard > mix.soft) return mind.difficulty === "easy" ? "mbt" : "td";
  if (mind.personality === "aggressive" && state.turn % 3 === 0) return "striker";
  return state.turn % 2 === 0 ? "mot-inf" : "mbt";
}

function spawnProvince(state, world, owner, typeId, borders) {
  const type = unitType(typeId);
  if (type.domain === "air") {
    const city = world.provinces.find((province) => !province.sea && state.owners[province.id] === owner && province.city);
    return city ? city.id : world.nations.find((nation) => nation.id === owner)?.capital;
  }
  if (type.domain === "naval" || type.domain === "sub") {
    const port = world.provinces.find((province) => province.port && state.owners[province.id] === owner);
    if (!port) return null;
    const sea = port.n.map((id) => world.provinces[id]).find((province) => province.sea);
    return sea ? sea.id : null;
  }
  const warBorder = borders.find((id) => world.provinces[id].n.some((next) => {
    const holder = state.owners[next];
    return holder && atWar(state, owner, holder);
  }));
  return warBorder ?? world.nations.find((nation) => nation.id === owner)?.capital ?? null;
}

function destination(state, world, owner, unit, mind, threat) {
  const home = world.nations.find((nation) => nation.id === owner)?.capital;
  if (mind.personality === "isolationist" || mind.personality === "defensive") {
    const here = unitsAt(state, unit.province).filter((other) => atWar(state, owner, other.owner)).length;
    if (here) return home;
    return unit.province;
  }
  let best = null;
  let score = -1e9;
  const starts = [unit.province, ...world.provinces[unit.province].n];
  for (const id of starts) {
    const province = world.provinces[id];
    if (province.sea && !unitType(unit.type).amphib) continue;
    const holder = state.owners[id];
    if (!province.sea && holder && holder !== owner && relation(state, owner, holder) === "neutral" && mind.personality !== "aggressive") continue;
    let value = 0;
    if (holder && atWar(state, owner, holder)) {
      const enemy = unitsAt(state, id).filter((other) => other.owner === holder).length;
      const capture = unitType(unit.type).capture ? 3 : 0;
      value = 6 + capture + (province.city ? 3 : 0) - enemy * (mind.difficulty === "easy" ? 0.2 : 1.4);
      if (threat && holder === threat) value += 2;
    } else if (holder === owner) {
      value = 0.2;
    }
    if (mind.personality === "cautious" && value > 0) {
      const support = world.provinces[id].n.filter((next) => state.owners[next] === owner).length;
      if (support < 1) value -= 3;
    }
    if (value > score) { score = value; best = id; }
  }
  return score > 0 ? best : null;
}

function within(world, start, max) {
  const out = [];
  const queue = [[start, 0]];
  const seen = new Set([start]);
  while (queue.length) {
    const [id, dist] = queue.shift();
    out.push([id, dist]);
    if (dist >= max) continue;
    for (const next of world.provinces[id].n) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([next, dist + 1]);
    }
  }
  return out;
}

function weakestEnemyProvince(state, world, owner, unit) {
  const reach = unitType(unit.type).rangeHops || 3;
  let best = null;
  let lowest = 1e9;
  for (const [id, dist] of within(world, unit.province, reach)) {
    if (dist === 0 || world.provinces[id].sea) continue;
    const holder = state.owners[id];
    if (!holder || !atWar(state, owner, holder)) continue;
    const hp = unitsAt(state, id).reduce((sum, other) => sum + other.hp, 0);
    const aa = unitsAt(state, id).some((other) => unitType(other.type).aa);
    const score = hp + (aa ? 80 : 0);
    if (score < lowest) { lowest = score; best = id; }
  }
  return best;
}

function enemyCoast(state, world, owner, ship) {
  let best = null;
  let nearest = 99;
  for (const [id, dist] of within(world, ship.province, 6)) {
    const province = world.provinces[id];
    if (!province.sea) continue;
    const hostile = province.n.some((next) => {
      const land = world.provinces[next];
      return !land.sea && state.owners[next] && atWar(state, owner, state.owners[next]);
    });
    if (hostile && dist < nearest) { nearest = dist; best = id; }
  }
  return best;
}
