/**
 * Economy, research, buildings, market and the real-time clock.
 * Sandbox mode keeps infinite resources. Conflict mode spends them.
 * Research unlocks spend research points. Day numbers only order the tree.
 */
import { unitType } from "./units.js";
import { RESEARCH, researchLine, startingTier } from "./research.js";
import { armyCount, note, spawn, touch } from "./sim.js";

export const RESOURCES = ["manpower", "money", "supplies", "components", "fuel", "electronics", "rare"];

export const BUILDINGS = {
  armyBase: { name: "Army Base", cost: { supplies: 800, components: 400, money: 600 }, hours: 8 },
  airBase: { name: "Air Base", cost: { supplies: 700, components: 600, electronics: 200, money: 800 }, hours: 10 },
  navalBase: { name: "Naval Base", cost: { supplies: 900, components: 700, money: 900 }, hours: 12 },
  armsIndustry: { name: "Arms Industry", cost: { supplies: 1000, components: 800, money: 1200 }, hours: 14 },
  recruiting: { name: "Recruiting Office", cost: { supplies: 400, manpower: 200, money: 400 }, hours: 6 },
  outpost: { name: "Combat Outpost", cost: { supplies: 300, components: 150, money: 250 }, hours: 5 },
  airfield: { name: "Airfield", cost: { supplies: 500, components: 300, money: 400 }, hours: 7 },
  hospital: { name: "Field Hospital", cost: { supplies: 350, money: 300 }, hours: 6 },
  industry: { name: "Local Industry", cost: { supplies: 450, components: 200, money: 500 }, hours: 8 },
  logistics: { name: "Military Logistics", cost: { supplies: 400, fuel: 150, money: 350 }, hours: 6 },
  pontoon: { name: "Pontoon", cost: { supplies: 250, components: 150, money: 200 }, hours: 4 },
};

export function initPlay(state, world, mode) {
  state.mode = mode || "sandbox";
  state.minutes = 6 * 60;
  state.speed = 1;
  state.paused = false;
  state.researchPoints = {};
  state.unlocked = {};
  state.researchQueue = {};
  state.stock = {};
  state.income = {};
  state.buildings = {};
  state.buildQueue = [];
  state.mobilizeQueue = [];
  state.market = { offers: [], trades: [], next: 1 };
  state.news = [];
  state.coalitions = [];
  for (const nation of world.nations) {
    state.researchPoints[nation.id] = state.mode === "sandbox" ? 99999 : 80;
    state.unlocked[nation.id] = {};
    state.researchQueue[nation.id] = [];
    state.stock[nation.id] = blankStock(state.mode === "sandbox");
    state.income[nation.id] = blankStock(false);
    const doctrine = state.nations[nation.id].doctrine;
    for (const line of RESEARCH) {
      const tier = state.mode === "sandbox" ? line.tiers[doctrine].length : startingTier(line, doctrine);
      state.unlocked[nation.id][line.id] = tier;
    }
  }
  for (const province of world.provinces) {
    if (province.sea) continue;
    const city = !!(province.city || province.cap);
    state.buildings[province.id] = {
      armyBase: city ? 1 : 0,
      airBase: city ? 1 : 0,
      navalBase: province.port ? 1 : 0,
      armsIndustry: province.cap ? 1 : 0,
      recruiting: city ? 1 : 0,
      outpost: 0, airfield: city ? 1 : 0, hospital: city ? 1 : 0,
      industry: 0, logistics: 0, pontoon: 0,
      hp: 100,
    };
  }
  seedMarket(state);
  note(state, state.mode === "sandbox"
    ? "Sandbox: infinite resources, instant building, full roster."
    : "Conflict rules: resources, research points and mobilization.");
}

function blankStock(infinite) {
  const stock = {};
  for (const key of RESOURCES) stock[key] = infinite ? 999999 : key === "money" ? 12000 : 4000;
  stock.gold = infinite ? 9999 : 50;
  return stock;
}

function seedMarket(state) {
  const goods = ["supplies", "components", "fuel", "electronics", "rare", "manpower"];
  for (const good of goods) {
    state.market.offers.push({ id: state.market.next++, side: "sell", resource: good, amount: 400, price: 1.2 + (good.length % 5) * 0.3, owner: "AI", held: false });
    state.market.offers.push({ id: state.market.next++, side: "buy", resource: good, amount: 250, price: 1.0 + (good.length % 4) * 0.25, owner: "AI", held: false });
  }
}

export function gameDay(state) {
  return Math.floor((state.minutes || 0) / 1440) + 1;
}

export function gameClock(state) {
  const m = Math.floor(state.minutes || 0) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function unitUnlocked(state, owner, typeId) {
  if (state.mode === "sandbox") return true;
  const line = researchLine(typeId);
  if (!line) return true;
  return (state.unlocked[owner]?.[typeId] || 0) > 0;
}

export function unlockedLevel(state, owner, typeId) {
  if (state.mode === "sandbox") return 7;
  const tier = state.unlocked[owner]?.[typeId] || 0;
  if (tier <= 0) return 0;
  return Math.min(7, tier * 2 + 1);
}

export function queueResearch(state, owner, typeId) {
  const line = researchLine(typeId);
  if (!line) return "That unit has no research line.";
  const doctrine = state.nations[owner].doctrine;
  const have = state.unlocked[owner][typeId] || 0;
  const costs = line.tiers[doctrine];
  if (have >= costs.length) return "Already at the last tier.";
  if (state.researchQueue[owner].some((job) => job.id === typeId)) return "Already in the queue.";
  const cost = costs[have];
  if (state.mode !== "sandbox" && state.researchPoints[owner] < cost) return `Needs ${cost} research points.`;
  if (state.mode !== "sandbox") state.researchPoints[owner] -= cost;
  const hours = state.mode === "sandbox" ? 0 : 2 + have * 2;
  state.researchQueue[owner].push({ id: typeId, tier: have + 1, left: hours, cost });
  if (hours === 0) finishResearch(state, owner);
  touch(state);
  return "";
}

function finishResearch(state, owner) {
  const queue = state.researchQueue[owner];
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].left > 0) continue;
    state.unlocked[owner][queue[i].id] = queue[i].tier;
    note(state, `${unitType(queue[i].id)?.name || queue[i].id} reached tier ${queue[i].tier}.`, "good");
    queue.splice(i, 1);
  }
}

export function queueBuilding(state, world, owner, provinceId, key) {
  const province = world.provinces[provinceId];
  const spec = BUILDINGS[key];
  if (!province || province.sea || !spec) return "Unknown building.";
  if (state.owners[provinceId] !== owner) return "You do not own that province.";
  if (key === "pontoon" && !province.coast) return "Pontoons need a coast.";
  if (key === "navalBase" && !province.port && !province.coast) return "A naval base needs a port.";
  const buildings = state.buildings[provinceId];
  if ((buildings[key] || 0) >= 5) return "Already at level 5.";
  if (state.mode !== "sandbox" && !pay(state, owner, spec.cost)) return "Not enough resources.";
  const hours = state.mode === "sandbox" ? 0 : spec.hours;
  state.buildQueue.push({ owner, provinceId, key, left: hours });
  if (hours === 0) finishBuilds(state);
  touch(state);
  return "";
}

function pay(state, owner, cost) {
  const stock = state.stock[owner];
  for (const [key, value] of Object.entries(cost)) if ((stock[key] || 0) < value) return false;
  for (const [key, value] of Object.entries(cost)) stock[key] -= value;
  return true;
}

function finishBuilds(state) {
  for (let i = state.buildQueue.length - 1; i >= 0; i--) {
    const job = state.buildQueue[i];
    if (job.left > 0) continue;
    state.buildings[job.provinceId][job.key] = (state.buildings[job.provinceId][job.key] || 0) + 1;
    state.buildQueue.splice(i, 1);
  }
}

export function mobilize(state, world, owner, provinceId, typeId, level) {
  const type = unitType(typeId);
  const province = world.provinces[provinceId];
  if (!type || !province) return "Unknown unit.";
  if (!unitUnlocked(state, owner, typeId)) return "Research that unit first.";
  const maxLevel = unlockedLevel(state, owner, typeId);
  if ((level || 1) > maxLevel) return `Research only allows level ${maxLevel}.`;
  if (state.owners[provinceId] !== owner && type.domain !== "naval" && type.domain !== "sub") return "Mobilize in a province you own.";
  if (state.mode !== "sandbox") {
    const buildings = state.buildings[provinceId] || {};
    if (type.domain === "land" && !(buildings.armyBase > 0) && !province.city) return "Needs an Army Base.";
    if (type.domain === "air" && !(buildings.airBase > 0) && !(buildings.airfield > 0)) return "Needs an Air Base or Airfield.";
    if ((type.domain === "naval" || type.domain === "sub") && !province.sea) return "Ships mobilize into a sea zone beside a Naval Base.";
    const cost = { manpower: 400, supplies: 300, components: 200, money: 500 };
    if (!pay(state, owner, cost)) return "Not enough resources.";
    state.mobilizeQueue.push({ owner, provinceId, typeId, level: level || 1, left: 3 });
    touch(state);
    return "";
  }
  const unit = spawn(state, world, { type: typeId, owner, province: provinceId, level: level || 1, free: true });
  return unit?.error || "";
}

export function postOffer(state, owner, side, resource, amount, price) {
  amount = Math.max(1, Math.floor(amount));
  price = Math.max(0.1, Number(price) || 0);
  if (!RESOURCES.includes(resource)) return "Unknown resource.";
  if (state.mode !== "sandbox") {
    if (side === "sell") {
      if (state.stock[owner][resource] < amount) return "Not enough of that resource.";
      state.stock[owner][resource] -= amount;
    } else if (state.stock[owner].money < amount * price) return "Not enough money to back that buy offer.";
  }
  state.market.offers.push({ id: state.market.next++, side, resource, amount, price, owner, held: side === "sell" });
  matchMarket(state);
  touch(state);
  return "";
}

export function abortOffer(state, owner, id) {
  const index = state.market.offers.findIndex((offer) => offer.id === id && offer.owner === owner);
  if (index < 0) return;
  const offer = state.market.offers[index];
  if (offer.held && state.mode !== "sandbox") state.stock[owner][offer.resource] += offer.amount;
  state.market.offers.splice(index, 1);
  touch(state);
}

function matchMarket(state) {
  const sells = state.market.offers.filter((offer) => offer.side === "sell").sort((a, b) => a.price - b.price);
  for (const sell of sells) {
    const buys = state.market.offers.filter((offer) => offer.side === "buy" && offer.resource === sell.resource && offer.price >= sell.price && offer.owner !== sell.owner)
      .sort((a, b) => b.price - a.price);
    const buy = buys[0];
    if (!buy) continue;
    const amount = Math.min(sell.amount, buy.amount);
    const price = buy.price;
    if (state.mode !== "sandbox") {
      if (sell.owner !== "AI") state.stock[sell.owner].money += amount * price;
      if (buy.owner !== "AI") {
        state.stock[buy.owner][sell.resource] += amount;
        state.stock[buy.owner].money -= amount * price;
      }
    }
    sell.amount -= amount;
    buy.amount -= amount;
    state.market.trades.unshift({ resource: sell.resource, amount, price, seller: sell.owner, buyer: buy.owner });
    if (state.market.trades.length > 40) state.market.trades.length = 40;
  }
  state.market.offers = state.market.offers.filter((offer) => offer.amount > 0);
}

export function produce(state, world, hours) {
  for (const nation of world.nations) {
    const income = blankStock(false);
    for (const key of RESOURCES) income[key] = 0;
    for (const province of world.provinces) {
      if (province.sea || state.owners[province.id] !== nation.id) continue;
      const city = province.city || province.cap;
      const homeland = province.iso === nation.id;
      const cap = city ? (homeland ? 1 : 0.5) : 0.5;
      const pop = province.vp || 1;
      const morale = (state.nations[nation.id].morale || 100) / 100;
      const rate = pop * cap * morale * hours / 24;
      income.manpower += 18 * rate;
      income.money += 22 * rate;
      income.supplies += 16 * rate;
      income.components += 12 * rate;
      income.fuel += 8 * rate;
      income.electronics += 6 * rate;
      income.rare += (province.cap ? 4 : 1) * rate;
      if (state.buildings[province.id]?.industry) income.components += 4 * rate;
    }
    state.income[nation.id] = income;
    if (state.mode === "sandbox") {
      state.stock[nation.id] = blankStock(true);
      state.researchPoints[nation.id] = 99999;
    } else {
      for (const key of RESOURCES) state.stock[nation.id][key] += income[key];
      state.researchPoints[nation.id] += (4 + income.rare * 0.15) * hours;
    }
  }
}

export function advanceHours(state, world, hours) {
  if (hours <= 0) return;
  produce(state, world, hours);
  for (const nation of world.nations) {
    for (const job of state.researchQueue[nation.id] || []) job.left -= hours;
    finishResearch(state, nation.id);
  }
  for (const job of state.buildQueue) job.left -= hours;
  finishBuilds(state);
  for (let i = state.mobilizeQueue.length - 1; i >= 0; i--) {
    const job = state.mobilizeQueue[i];
    job.left -= hours;
    if (job.left > 0) continue;
    spawn(state, world, { type: job.typeId, owner: job.owner, province: job.provinceId, level: job.level, free: true, silent: true });
    state.mobilizeQueue.splice(i, 1);
  }
  matchMarket(state);
}

export function topOffers(state, side) {
  return state.market.offers.filter((offer) => offer.side === side).sort((a, b) => side === "sell" ? a.price - b.price : b.price - a.price).slice(0, 8);
}

void armyCount;
