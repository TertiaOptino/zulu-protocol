import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profile, unitType } from "./units.js";
import { aiTurn } from "./ai.js";
import {
  canSpawn, createGame, defcon, endTurn, exportState, importState, moveUnits,
  nukeAllowed, queueMissile, rewind, setRelation, spawn, supplyProvinces, unitsAt, visionMap,
} from "./sim.js";

const world = JSON.parse(readFileSync(new URL("../data/world.json", import.meta.url), "utf8"));

const mbt = profile("mbt", 1, "european", false);
assert.equal(mbt.ratings.soft[0], 9);
assert.equal(mbt.ratings.hard[0], 8);
assert.equal(mbt.hp, 45);
const mbt7 = profile("mbt", 7, "european", false);
assert.equal(mbt7.ratings.hard[0], 13);
assert.equal(mbt7.hp, 55);
const mot = profile("mot-inf", 1, "eastern", false);
assert.equal(mot.ratings.soft[0], 3);
assert.equal(mot.ratings.soft[1], 3.8);
assert.equal(mot.hp, 15);
assert.equal(unitType("spec-for").capture, false);
assert.equal(unitType("mot-inf").capture, true);
assert.equal(unitType("sam").ratings.rotary[0] < 1, true);

const france = world.nations.find((nation) => nation.id === "FRA");
const game = createGame(world, { player: "FRA", doctrine: "european", movement: "instant" });
assert.equal(game.movement, "instant");
assert.ok(game.units.length > 100);
const capital = world.provinces[france.capital];
assert.equal(game.owners[capital.id], "FRA");
const supply = supplyProvinces(game, world, "FRA");
assert.equal(supply.land.has(capital.id), true);

const neighbor = capital.n.map((id) => world.provinces[id]).find((province) => !province.sea && game.owners[province.id] !== "FRA");
assert.ok(neighbor, "France has a land neighbour");
const before = game.owners[neighbor.id];
setRelation(game, "FRA", before, "war");
const infantry = spawn(game, world, { type: "mot-inf", owner: "FRA", province: capital.id, level: 1 });
const tanks = [];
for (let i = 0; i < 4; i++) tanks.push(spawn(game, world, { type: "mbt", owner: "FRA", province: capital.id, level: 3 }));
assert.equal(canSpawn(game, world, "asf", "FRA", capital.id), "");
const fighter = spawn(game, world, { type: "asf", owner: "FRA", province: capital.id, level: 1 });
assert.equal(fighter.error, undefined);
const sea = capital.n.map((id) => world.provinces[id]).find((province) => province.sea)
  || world.provinces.find((province) => province.port && province.iso === "FRA").n.map((id) => world.provinces[id]).find((province) => province.sea);
if (sea) {
  const ship = spawn(game, world, { type: "destroyer", owner: "FRA", province: sea.id, level: 1 });
  assert.ok(ship.hp > 0);
}
const moved = moveUnits(game, world, [infantry.id, ...tanks.map((unit) => unit.id)], neighbor.id);
assert.ok(moved.moved.length >= 1);
assert.equal(game.units.find((unit) => unit.id === infantry.id).province, moved.moved[0].to);

const nuke = queueMissile(game, world, spawn(game, world, { type: "icbm-l", owner: "FRA", province: capital.id, level: 1 }).id, neighbor.id, "nuclear");
assert.match(nuke, /DEFCON/);
game.rules.nukesFree = true;
assert.equal(nukeAllowed(game), true);
const launcher = game.units.find((unit) => unit.type === "icbm-l");
assert.equal(queueMissile(game, world, launcher.id, neighbor.id, "nuclear"), "");

const turn = game.turn;
endTurn(game, world, aiTurn);
assert.equal(game.turn, turn + 1);
assert.ok(game.log.some((line) => /war|Battle|captured|Turn|fields|missile|struck|Destroyed/i.test(line.text)));
const snapTurn = game.turn;
assert.equal(rewind(game), true);
assert.ok(game.turn < snapTurn);

const dumped = exportState(game);
const again = createGame(world, { player: "FRA", empty: true });
importState(again, dumped);
assert.equal(again.turn, game.turn);
assert.equal(again.units.length, game.units.length);

const sight = visionMap(game, world, "FRA");
assert.equal(sight.get(capital.id), 2);
const far = world.provinces.find((province) => province.iso === "NZL" && !province.sea);
assert.ok(far);
assert.ok((sight.get(far.id) || 0) < 2);

const tiny = {
  nations: [
    { id: "A", name: "Alpha", capital: 0, doctrine: "european", capitalName: "A" },
    { id: "B", name: "Beta", capital: 2, doctrine: "eastern", capitalName: "B" },
  ],
  provinces: [
    { id: 0, name: "Alpha City", iso: "A", c: [0, 0], t: "urban", sea: 0, n: [1], vp: 8, city: 1, cap: 1, port: 1, polys: [[[0, 0, 1, 0, 1, 1, 0, 1]]] },
    { id: 1, name: "Border", iso: "B", c: [2, 0], t: "plains", sea: 0, n: [0, 2], vp: 5, city: 1, polys: [[[1, 0, 2, 0, 2, 1, 1, 1]]] },
    { id: 2, name: "Beta City", iso: "B", c: [4, 0], t: "urban", sea: 0, n: [1, 3], vp: 8, city: 1, cap: 1, polys: [[[3, 0, 4, 0, 4, 1, 3, 1]]] },
    { id: 3, name: "Pocket", iso: "A", c: [8, 0], t: "plains", sea: 0, n: [], vp: 1, polys: [[[8, 0, 9, 0, 9, 1, 8, 1]]] },
  ],
};
const skirmish = createGame(tiny, { player: "A", movement: "instant", empty: true });
const cut = spawn(skirmish, tiny, { type: "mot-inf", owner: "A", province: 3, level: 1, free: true });
const hp = cut.hp;
endTurn(skirmish, tiny, () => {});
const after = skirmish.units.find((unit) => unit.id === cut.id);
assert.ok(after.hp < hp, "out of supply loses hit points");
spawn(skirmish, tiny, { type: "mbt", owner: "A", province: 0, level: 7, free: true });
spawn(skirmish, tiny, { type: "mot-inf", owner: "A", province: 0, level: 1, free: true });
setRelation(skirmish, "A", "B", "war");
const ids = unitsAt(skirmish, 0).filter((unit) => unit.owner === "A").map((unit) => unit.id);
moveUnits(skirmish, tiny, ids, 1);
endTurn(skirmish, tiny, () => {});
endTurn(skirmish, tiny, () => {});
endTurn(skirmish, tiny, () => {});
const held = unitsAt(skirmish, 1).some((unit) => unit.owner === "A" && unitType(unit.type).capture);
assert.equal(skirmish.owners[1] === "A" || held || skirmish.log.some((line) => line.text.includes("Battle")), true);

assert.equal(defcon(0), 5);
assert.equal(defcon(80), 1);
console.log("sim tests passed", { units: UNITS_COUNT(game), nations: world.nations.length, provinces: world.provinces.length });

function UNITS_COUNT(state) { return state.units.length; }
