/**
 * Conflict of Nations roster for High Command.
 * Attack and defence are strength ratings, not flat damage.
 * Keys: soft, hard, fixed, rotary, missile, surface, sub, building, pop.
 * A pair is [attack, defence]. Sources and estimate flags: ../data/sources.js
 */
import { SOURCES } from "../data/sources.js";

export { SOURCES };

export const TARGETS = ["soft", "hard", "fixed", "rotary", "missile", "surface", "sub", "building", "pop"];

export const DOCTRINES = {
  western: { name: "Western", text: "High hit points and the strongest air force. Optional bonus, estimated." },
  european: { name: "European", text: "Balanced forces, with a bonus for strike fighters. Optional, estimated." },
  eastern: { name: "Eastern", text: "Faster armour and artillery, slightly lighter units. Optional, estimated." },
};

const LEVEL_ATK = [0, 1, 1.08, 1.16, 1.28, 1.36, 1.5, 1.62];
const LEVEL_HP = [0, 1, 1.04, 1.08, 1.14, 1.2, 1.28, 1.34];

function R(soft, hard, fixed, rotary, missile, surface, sub, building, pop) {
  return { soft, hard, fixed, rotary, missile, surface, sub, building: [building, 0], pop: [pop, 0] };
}

/** Terrain attack and defence modifiers as fractions. Speed is a multiplier of the unit's open-ground speed. */
export const TERRAIN = {
  infantry: {
    source: "mot",
    estimated: false,
    atk: { plains: 0, forest: 0, mountain: -0.25, urban: 0, jungle: -0.25, desert: 0, tundra: 0, coastal: 0, highsea: 0 },
    def: { plains: 0, forest: 0.25, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: -0.25, coastal: 0, highsea: 0 },
    speed: { plains: 1, forest: 0.66, mountain: 0.33, urban: 0.5, jungle: 0.33, desert: 1, tundra: 0.66, coastal: 0.85, highsea: 0.7 },
  },
  armor: {
    source: "mbt",
    estimated: false,
    atk: { plains: 0.5, forest: 0, mountain: -0.5, urban: -0.25, jungle: -0.5, desert: 0.25, tundra: 0, coastal: 0, highsea: 0 },
    def: { plains: 0.25, forest: 0, mountain: -0.25, urban: -0.25, jungle: -0.25, desert: 0.25, tundra: 0, coastal: 0, highsea: 0 },
    speed: { plains: 1, forest: 0.66, mountain: 0.33, urban: 0.5, jungle: 0.33, desert: 1, tundra: 0.66, coastal: 0.8, highsea: 0.55 },
  },
  arty: {
    source: "combat",
    estimated: true,
    atk: { plains: 0.1, forest: -0.1, mountain: -0.2, urban: -0.15, jungle: -0.25, desert: 0.1, tundra: -0.1, coastal: 0, highsea: 0 },
    def: { plains: 0, forest: 0.1, mountain: -0.15, urban: 0.05, jungle: -0.1, desert: 0, tundra: -0.1, coastal: 0, highsea: 0 },
    speed: { plains: 1, forest: 0.6, mountain: 0.35, urban: 0.55, jungle: 0.4, desert: 0.95, tundra: 0.7, coastal: 0.7, highsea: 0.5 },
  },
  air: {
    source: "asf",
    estimated: true,
    atk: { plains: 0, forest: 0, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: 0, highsea: 0 },
    def: { plains: 0, forest: 0, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: 0, highsea: 0 },
    speed: { plains: 1, forest: 1, mountain: 1, urban: 1, jungle: 1, desert: 1, tundra: 1, coastal: 1, highsea: 1 },
  },
  heli: {
    source: "heli",
    estimated: true,
    atk: { plains: 0.1, forest: -0.05, mountain: -0.2, urban: -0.1, jungle: -0.15, desert: 0.1, tundra: 0, coastal: 0, highsea: -0.2 },
    def: { plains: 0, forest: 0, mountain: -0.1, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: 0, highsea: -0.15 },
    speed: { plains: 1, forest: 0.9, mountain: 0.75, urban: 0.85, jungle: 0.8, desert: 1, tundra: 0.9, coastal: 1, highsea: 0.85 },
  },
  ship: {
    source: "frig",
    estimated: true,
    atk: { plains: 0, forest: 0, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: -0.1, highsea: 0.1 },
    def: { plains: 0, forest: 0, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: 0, highsea: 0.05 },
    speed: { plains: 1, forest: 1, mountain: 1, urban: 1, jungle: 1, desert: 1, tundra: 0.8, coastal: 0.9, highsea: 1 },
  },
  sub: {
    source: "sub",
    estimated: false,
    atk: { plains: 0, forest: 0, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: -0.25, highsea: 0.25 },
    def: { plains: 0, forest: 0, mountain: 0, urban: 0, jungle: 0, desert: 0, tundra: 0, coastal: -0.25, highsea: 0 },
    speed: { plains: 1, forest: 1, mountain: 1, urban: 1, jungle: 1, desert: 1, tundra: 0.85, coastal: 0.9, highsea: 1 },
  },
};

function u(partial) {
  return {
    capture: false,
    amphib: false,
    echelon: 2,
    stealth: null,
    reveals: false,
    radar: 0,
    sight: 25,
    sightHops: 2,
    rangeHops: 1,
    aa: 0,
    speed: 1,
    hp: 20,
    hpSea: null,
    seaHp: 1,
    nbc: 0,
    officer: null,
    branch: "infantry",
    missile: null,
    airfield: false,
    estimate: "full",
    sources: [],
    levels: null,
    terrain: "infantry",
    blurb: "",
    ...partial,
  };
}

/** European MBT table copied from the wiki.gg page. */
const MBT_LEVELS = {
  1: { hp: 45, speed: 1.3, soft: [9, 9], hard: [8, 8], rotary: [0, 1], building: [0.3, 0], pop: [3, 0] },
  2: { hp: 47, speed: 1.3, soft: [9, 9], hard: [9, 9], rotary: [0, 1], building: [0.3, 0] },
  3: { hp: 47, speed: 1.5, soft: [9, 9], hard: [9, 9], rotary: [0, 1] },
  4: { hp: 50, speed: 1.5, soft: [11, 11], hard: [10, 10], rotary: [0, 1.5], nbc: 0.5 },
  5: { hp: 52, speed: 1.5, soft: [11, 11], hard: [10, 10], rotary: [0, 1.5], nbc: 0.5 },
  6: { hp: 55, speed: 1.5, soft: [13, 13], hard: [12, 12], rotary: [0, 2], building: [0.4, 0], nbc: 0.5 },
  7: { hp: 55, speed: 1.5, soft: [13, 13], hard: [13, 13], rotary: [0, 2], building: [0.4, 0], nbc: 0.5, urbanFlat: true },
};

/** Eastern and European motorized tables match on the wiki.gg page. */
const MOT_LEVELS = {
  1: { hp: 15, speed: 1, soft: [3, 3.8], hard: [2, 2.5], fixed: [0, 0.3], rotary: [0, 0.6], building: [0.1, 0], pop: [2, 0] },
  2: { hp: 15, speed: 1.3, soft: [4, 5], hard: [2, 2.5], fixed: [0, 0.3], rotary: [0, 0.6] },
  3: { hp: 17, speed: 1.3, soft: [4, 5], hard: [2, 2.5], fixed: [0, 1], rotary: [0, 1.3], nbc: 0.35 },
  4: { hp: 20, speed: 1.3, soft: [5, 6.3], hard: [3, 3.8], fixed: [0, 1.3], rotary: [0, 1.3], building: [0.2, 0] },
  5: { hp: 20, speed: 1.5, soft: [5, 6.3], hard: [3.5, 4.4], fixed: [0, 1.3], rotary: [0, 1.9] },
  6: { hp: 22, speed: 1.5, soft: [6, 7.5], hard: [4.5, 5.6], fixed: [0, 1.6], rotary: [0, 1.9], rangeHops: 2 },
  7: { hp: 24, speed: 1.5, soft: [6.5, 8.1], hard: [4.5, 5.6], fixed: [0, 1.6], rotary: [0, 1.9], rangeHops: 2 },
};

const MECH_LEVELS = {
  3: { soft: [6, 7.5], hard: [7, 8.8], fixed: [0, 1.9], rotary: [0, 2.5], building: [0.2, 0], pop: [2, 0] },
  4: { soft: [6, 7.5], hard: [8, 10], fixed: [0, 1.9], rotary: [0, 2.5], nbc: 0.4 },
  5: { soft: [6, 7.5], hard: [8, 10], fixed: [0, 1.9], rotary: [0, 3.1], nbc: 0.4 },
};

export const UNITS = [
  u({ id: "mot-inf", name: "Motorized Infantry", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: true, amphib: true, echelon: 3, hp: 15, hpSea: 12, speed: 1, rangeHops: 1, estimate: "partial", sources: ["mot", "combat"], levels: MOT_LEVELS, terrain: "infantry", blurb: "Holds cities and conquers provinces. Light on the attack." }),
  u({ id: "mech-inf", name: "Mechanized Infantry", category: "Infantry", domain: "land", target: "hard", branch: "infantry", capture: true, echelon: 1, hp: 28, speed: 1.15, ratings: R([4.5, 5.5], [5.5, 6.5], [0, 1.2], [0, 1.6], [0, 0.2], [0, 0], [0, 0], 0.2, 2), estimate: "partial", sources: ["mech", "combat"], levels: MECH_LEVELS, terrain: "armor", blurb: "Armoured infantry that accompanies tanks. European tier-2 ratings are from the wiki; other levels are estimated." }),
  u({ id: "nav-inf", name: "Naval Infantry", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: true, amphib: true, echelon: 2, hp: 18, hpSea: 16, speed: 1.05, ratings: R([3.6, 4.2], [2.4, 3], [0, 0.4], [0, 0.7], [0, 0.2], [1.2, 1.5], [0.4, 0.4], 0.15, 1.6), estimate: "full", sources: ["combat", "roster"], blurb: "Marines. They cross sea zones and still capture ground. Stats estimated." }),
  u({ id: "air-inf", name: "Airmobile Infantry", category: "Infantry", domain: "land", target: "soft", branch: "airborne", capture: true, airAssault: 4, echelon: 2, hp: 16, speed: 1.2, ratings: R([3.4, 3.6], [2.2, 2.6], [0, 0.5], [0, 0.8], [0, 0.2], [0, 0], [0, 0], 0.12, 1.8), estimate: "full", sources: ["roster"], blurb: "Air-assaults up to four provinces, ignoring sea. Stats estimated." }),
  u({ id: "spec-for", name: "Special Forces", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: false, stealth: "full", reveals: true, airAssault: 3, echelon: 3, hp: 22, speed: 1.25, sightHops: 3, ratings: R([4.2, 4.5], [2.8, 3.2], [0, 0.6], [0, 0.9], [0, 0.2], [0, 0], [0, 0], 0.25, 1), estimate: "partial", sources: ["sf"], blurb: "Stealthed. They do not capture provinces. Hit points are estimated; the no-capture and stealth rules are from the wiki." }),
  u({ id: "nat-grd", name: "National Guard", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: true, echelon: 2, hp: 20, speed: 0.85, ratings: R([2.4, 5.2], [1.6, 3.4], [0, 0.8], [0, 1.1], [0, 0.3], [0, 0], [0, 0], 0.1, 1.2), estimate: "full", sources: ["roster"], blurb: "Defensive infantry. Stats estimated from the home-defence role." }),
  u({ id: "insurg", name: "Insurgents", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: true, stealth: "low", echelon: 3, hp: 12, speed: 1.1, ratings: R([3.2, 2.8], [1.2, 1.4], [0, 0.2], [0, 0.4], [0, 0], [0, 0], [0, 0], 0.2, 2.4), estimate: "full", sources: ["roster"], blurb: "Irregulars. Cheap pressure and a high cost in civilian morale. Stats estimated." }),
  u({ id: "enforcer", name: "Enforcers", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: true, echelon: 3, hp: 14, speed: 1, ratings: R([2.8, 3.4], [1.4, 1.8], [0, 0.3], [0, 0.5], [0, 0.2], [0, 0], [0, 0], 0.15, 1), estimate: "full", sources: ["roster"], blurb: "Security troops for holding cities. Stats estimated." }),
  u({ id: "mercenary", name: "Mercenaries", category: "Infantry", domain: "land", target: "soft", branch: "infantry", capture: true, echelon: 1, hp: 18, speed: 1.05, ratings: R([4.4, 3.6], [3.2, 2.8], [0, 0.4], [0, 0.7], [0, 0.2], [0, 0], [0, 0], 0.2, 2.2), estimate: "full", sources: ["roster"], blurb: "Contract infantry. The Combat page lists them in the first echelon. Stats estimated." }),

  u({ id: "crv", name: "Combat Recon Vehicle", category: "Armoured", domain: "land", target: "hard", branch: "armor", echelon: 3, hp: 18, speed: 1.7, sightHops: 3, radar: 1, reveals: true, ratings: R([3.5, 3], [3.2, 2.8], [0, 0.4], [0, 0.8], [0, 0], [0, 0], [0, 0], 0.15, 1.5), estimate: "full", sources: ["roster", "fov"], terrain: "armor", blurb: "Scouts. Identifies contacts and reveals stealth nearby. Stats estimated." }),
  u({ id: "afv", name: "Armored Fighting Vehicle", category: "Armoured", domain: "land", target: "hard", branch: "armor", echelon: 1, hp: 26, speed: 1.35, ratings: R([5.5, 5], [5, 4.6], [0, 0.6], [0, 1.2], [0, 0.2], [0, 0], [0, 0], 0.2, 2), estimate: "full", sources: ["combat"], terrain: "armor", blurb: "First-echelon armour between infantry and a tank. Stats estimated." }),
  u({ id: "acv", name: "Amphibious Combat Vehicle", category: "Armoured", domain: "land", target: "hard", branch: "armor", amphib: true, echelon: 2, hp: 24, hpSea: 18, speed: 1.2, ratings: R([4.2, 4], [4.4, 4.2], [0, 0.4], [0, 0.8], [0, 0], [1.5, 1.2], [0.3, 0.3], 0.18, 1.6), estimate: "full", sources: ["roster"], terrain: "armor", blurb: "Crosses sea zones with the marines. Stats estimated." }),
  u({ id: "mbt", name: "Main Battle Tank", category: "Armoured", domain: "land", target: "hard", branch: "armor", echelon: 1, hp: 45, hpSea: 12, speed: 1.3, ratings: R([9, 9], [8, 8], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], 0.3, 3), estimate: "table", sources: ["mbt"], levels: MBT_LEVELS, terrain: "armor", blurb: "European levels 1–7 are copied from the wiki. Other doctrines add the optional bonus on top." }),
  u({ id: "td", name: "Tank Destroyer", category: "Armoured", domain: "land", target: "hard", branch: "armor", echelon: 1, hp: 32, speed: 1.15, rangeHops: 2, ratings: R([4, 4.5], [11, 7], [0, 0.3], [0, 0.8], [0, 0.4], [0, 0], [0, 0], 0.25, 1.5), estimate: "full", sources: ["combat"], terrain: "armor", blurb: "First-echelon anti-tank gun. Hard-target ratings are estimated." }),

  u({ id: "tow-art", name: "Towed Artillery", category: "Support", domain: "land", target: "soft", branch: "armor", echelon: 3, hp: 14, speed: 0.75, rangeHops: 3, ratings: R([8, 2], [6, 1.5], [0, 0], [0, 0.2], [0, 0], [2, 0.4], [0, 0], 1.2, 2.5), estimate: "full", sources: ["roster"], terrain: "arty", blurb: "Bombards from three provinces away. Stats estimated." }),
  u({ id: "mob-art", name: "Mobile Artillery", category: "Support", domain: "land", target: "soft", branch: "armor", echelon: 2, hp: 18, speed: 1.15, rangeHops: 3, ratings: R([7.5, 2.4], [6.5, 2], [0, 0.2], [0, 0.4], [0, 0], [2.2, 0.5], [0, 0], 1.1, 2.2), estimate: "full", sources: ["roster"], terrain: "arty", blurb: "Self-propelled guns. Stats estimated." }),
  u({ id: "mrl", name: "Multiple Rocket Launcher", category: "Support", domain: "land", target: "soft", branch: "armor", echelon: 2, hp: 16, speed: 1.1, rangeHops: 3, ratings: R([10, 1.8], [7, 1.4], [0, 0], [0, 0.3], [0, 0.2], [1.5, 0.3], [0, 0], 1.4, 3.2), estimate: "full", sources: ["roster"], terrain: "arty", blurb: "Area rockets. Hard on soft targets and cities. Stats estimated." }),
  u({ id: "maa", name: "Mobile Anti-Air Vehicle", category: "Support", domain: "land", target: "hard", branch: "armor", echelon: 2, hp: 18, speed: 1.25, aa: 2, ratings: R([2, 2.5], [1.5, 2], [4.5, 6], [6, 7], [2, 3], [0.5, 0.4], [0, 0], 0.1, 0.6), estimate: "full", sources: ["combat"], terrain: "armor", blurb: "Gun air defence. Strongest against helicopters. Envelope of 2 provinces. Stats estimated." }),
  u({ id: "sam", name: "Mobile SAM Launcher", category: "Support", domain: "land", target: "hard", branch: "armor", echelon: 3, hp: 16, speed: 1.15, radar: 2, aa: 3, ratings: R([0.4, 1.5], [0.3, 1.4], [7, 8], [0.3, 0.4], [6, 7], [0, 0], [0, 0], 0.05, 0.4), estimate: "partial", sources: ["sam", "combat"], terrain: "armor", blurb: "Missiles and fixed-wing aircraft. The wiki says it does not engage low-flying helicopters, so rotary attack is token." }),
  u({ id: "tds", name: "Theater Defense System", category: "Support", domain: "land", target: "hard", branch: "armor", echelon: 3, hp: 22, speed: 0.7, radar: 3, aa: 4, reveals: true, ratings: R([0.2, 2], [0.2, 2], [9, 10], [2, 3], [9, 10], [0, 0], [0, 0], 0.05, 0.3), estimate: "partial", sources: ["tds"], terrain: "arty", blurb: "Long-range umbrella. Detects stealth aircraft. Combat numbers estimated; the role is from the wiki." }),
  u({ id: "radar", name: "Mobile Radar", category: "Support", domain: "land", target: "soft", branch: "armor", echelon: 3, hp: 10, speed: 1.3, radar: 4, sightHops: 2, ratings: R([0.2, 0.8], [0.1, 0.6], [0, 0.4], [0, 0.4], [0, 0.6], [0, 0], [0, 0], 0, 0.2), estimate: "full", sources: ["fov"], terrain: "arty", blurb: "Radar blips at long range. Almost no weapons. Stats estimated." }),

  u({ id: "gunship", name: "Helicopter Gunship", category: "Helicopters", domain: "heli", target: "rotary", branch: "rotary", echelon: 1, hp: 18, speed: 1.6, rangeHops: 2, sightHops: 2, ratings: R([7, 3], [4, 2], [1, 2], [2.5, 3], [0, 0.4], [2, 1], [0.4, 0.4], 0.4, 2), estimate: "full", sources: ["roster"], terrain: "heli", blurb: "Low-flying gunship for soft targets. Stats estimated." }),
  u({ id: "atk-heli", name: "Attack Helicopter", category: "Helicopters", domain: "heli", target: "rotary", branch: "rotary", echelon: 1, hp: 20, speed: 1.55, rangeHops: 2, reveals: true, ratings: R([4, 2.5], [9, 3], [1.2, 2], [3, 3.5], [0, 0.5], [2.5, 1.2], [0.6, 0.5], 0.35, 1.4), estimate: "partial", sources: ["heli"], terrain: "heli", blurb: "Hunts tanks and flies low enough that SAMs struggle. Numbers estimated from that role." }),
  u({ id: "asw-heli", name: "ASW Helicopter", category: "Helicopters", domain: "heli", target: "rotary", branch: "rotary", echelon: 2, hp: 16, speed: 1.5, rangeHops: 2, reveals: true, ratings: R([1.5, 1.5], [1, 1.2], [0.5, 1.5], [1, 2], [0, 0.4], [3, 2], [8, 4], 0.1, 0.4), estimate: "full", sources: ["roster"], terrain: "heli", blurb: "Hunts submarines and reveals them. Stats estimated." }),

  u({ id: "asf", name: "Air Superiority Fighter", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 1, hp: 22, speed: 2.4, rangeHops: 4, aa: 2, airfield: true, ratings: R([2, 1.5], [1.5, 1], [10, 9], [7, 6], [2, 3], [0.5, 0.4], [0, 0], 0.2, 0.8), estimate: "partial", sources: ["asf"], terrain: "air", blurb: "Air dominance. The wiki describes the role; the numbers are estimated." }),
  u({ id: "nasf", name: "Naval Air Superiority Fighter", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 1, hp: 20, speed: 2.3, rangeHops: 4, aa: 2, airfield: true, carrier: true, ratings: R([2, 1.4], [1.4, 1], [9, 8], [6.5, 5.5], [2, 2.8], [2.5, 1.5], [0.4, 0.3], 0.15, 0.6), estimate: "full", sources: ["roster"], terrain: "air", blurb: "Carrier fighter. Stats estimated from the air-superiority role." }),
  u({ id: "sasf", name: "Stealth Air Superiority Fighter", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 2, hp: 20, speed: 2.5, rangeHops: 4, aa: 2, stealth: "low", airfield: true, ratings: R([2.2, 1.6], [1.6, 1.1], [11, 9], [7, 6], [1.5, 2.5], [0.4, 0.3], [0, 0], 0.15, 0.5), estimate: "full", sources: ["fov"], terrain: "air", blurb: "Low signature until it fires or a radar catches it. Stats estimated." }),
  u({ id: "striker", name: "Strike Fighter", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 2, hp: 22, speed: 2.1, rangeHops: 4, airfield: true, ratings: R([8, 3], [7, 2.5], [4, 4], [3, 3], [0.5, 1], [3, 1.2], [0.4, 0.3], 1.1, 2.4), estimate: "partial", sources: ["strike"], terrain: "air", blurb: "Air-to-ground. European doctrine adds a small bonus. Numbers estimated." }),
  u({ id: "nstriker", name: "Naval Strike Fighter", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 2, hp: 20, speed: 2.05, rangeHops: 4, airfield: true, carrier: true, ratings: R([6, 2.4], [5, 2], [3.5, 3.5], [2.5, 2.5], [0.4, 0.8], [6, 2], [1.2, 0.8], 0.8, 1.6), estimate: "full", sources: ["roster"], terrain: "air", blurb: "Carrier strike aircraft, better against ships. Stats estimated." }),
  u({ id: "sstriker", name: "Stealth Strike Fighter", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 20, speed: 2.2, rangeHops: 4, stealth: "low", airfield: true, ratings: R([9, 3], [8, 2.6], [3, 4], [2, 2.5], [0.4, 1], [2.5, 1], [0.3, 0.2], 1.3, 2), estimate: "full", sources: ["fov"], terrain: "air", blurb: "A stealth bomber's smaller cousin. Stats estimated." }),
  u({ id: "uav", name: "UAV", category: "Fighters", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 8, speed: 1.8, rangeHops: 3, stealth: "low", radar: 2, sightHops: 3, airfield: true, ratings: R([2.5, 0.8], [2, 0.6], [0.4, 0.6], [0.6, 0.8], [0, 0.2], [1, 0.3], [0.2, 0.1], 0.3, 0.8), estimate: "full", sources: ["fov"], terrain: "air", blurb: "Unmanned scout and light striker. Stats estimated." }),

  u({ id: "npat", name: "Naval Patrol Aircraft", category: "Heavies", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 18, speed: 1.7, rangeHops: 5, radar: 3, reveals: true, airfield: true, ratings: R([1, 1], [0.8, 0.8], [1, 2], [1.5, 2], [0.4, 1], [4, 2], [7, 3], 0.2, 0.5), estimate: "full", sources: ["roster"], terrain: "air", blurb: "Maritime patrol. Finds ships and submarines. Stats estimated." }),
  u({ id: "awacs", name: "AWACS", category: "Heavies", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 16, speed: 1.6, rangeHops: 2, radar: 5, sightHops: 4, reveals: true, airfield: true, ratings: R([0, 1], [0, 0.8], [0, 1.5], [0, 1.2], [0, 1], [0, 0.5], [0, 0.4], 0, 0.2), estimate: "full", sources: ["fov"], terrain: "air", blurb: "Airborne radar. Wide blips and stealth detection. Stats estimated." }),
  u({ id: "nawacs", name: "Naval AWACS", category: "Heavies", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 16, speed: 1.55, rangeHops: 2, radar: 5, sightHops: 4, reveals: true, airfield: true, carrier: true, ratings: R([0, 1], [0, 0.8], [0, 1.4], [0, 1.1], [0, 1], [0, 0.8], [0, 0.6], 0, 0.2), estimate: "full", sources: ["fov"], terrain: "air", blurb: "Carrier radar plane. Stats estimated." }),
  u({ id: "bomber", name: "Heavy Bomber", category: "Heavies", domain: "air", target: "fixed", branch: "fixed", echelon: 2, hp: 28, speed: 1.5, rangeHops: 6, airfield: true, missile: "cruise", ratings: R([12, 2], [10, 1.6], [1, 2], [1, 1.5], [0, 0.5], [6, 1.5], [1, 0.6], 2.2, 4), estimate: "full", sources: ["roster"], terrain: "air", blurb: "City and stack bomber. Can also release a cruise missile. Stats estimated." }),
  u({ id: "sbomber", name: "Stealth Bomber", category: "Heavies", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 24, speed: 1.65, rangeHops: 6, stealth: "low", airfield: true, ratings: R([11, 2], [10, 1.8], [0.8, 2.5], [0.8, 1.5], [0, 0.6], [4, 1.2], [0.6, 0.4], 2, 3), estimate: "full", sources: ["fov"], terrain: "air", blurb: "Penetrates air defences. Stats estimated." }),

  u({ id: "patrol", name: "Patrol Boat", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 3, hp: 16, speed: 1.6, rangeHops: 1, ratings: R([1.2, 0.8], [0.8, 0.6], [0.6, 1.2], [1, 1.4], [0.3, 0.6], [2.4, 2], [1.6, 1.4], 0.3, 0.4), estimate: "full", sources: ["roster"], terrain: "ship", blurb: "Light coastal boat. Stats estimated." }),
  u({ id: "corvette", name: "Corvette", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 2, hp: 22, speed: 1.4, rangeHops: 1, seaHp: 0.5, ratings: R([1.5, 1], [1, 0.8], [1, 2], [1.5, 2], [0.6, 1], [3.5, 3], [2.5, 2], 0.6, 0.8), estimate: "partial", sources: ["corv"], terrain: "ship", blurb: "Coastal escort. Half hit points on the high seas, as the wiki describes. Other numbers estimated." }),
  u({ id: "frigate", name: "Frigate", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 2, hp: 30, speed: 1.3, rangeHops: 2, aa: 3, radar: 2, ratings: R([2, 1.5], [1.5, 1.2], [6, 7], [3, 3], [5, 6], [4, 4], [2, 2], 0.7, 1), estimate: "partial", sources: ["frig"], terrain: "ship", blurb: "The wiki calls it the fleet's anti-air escort, range stated as 150. Attack figures are estimated." }),
  u({ id: "destroyer", name: "Destroyer", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 1, hp: 36, speed: 1.25, rangeHops: 2, radar: 2, reveals: true, ratings: R([3, 2], [2.5, 1.8], [4, 4], [3, 3], [3, 3], [7, 6], [5, 4], 1.2, 1.4), estimate: "full", sources: ["combat"], terrain: "ship", blurb: "First-echelon surface combatant. Reveals submarines. Stats estimated." }),
  u({ id: "cruiser", name: "Cruiser", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 2, hp: 48, speed: 1.15, rangeHops: 3, missile: "cruise", ratings: R([4, 3], [3.5, 2.5], [3, 3.5], [2, 2.5], [4, 4], [8, 7], [3, 3], 1.8, 2), estimate: "full", sources: ["roster"], terrain: "ship", blurb: "Gun and cruise-missile cruiser. Stats estimated." }),
  u({ id: "heli-carrier", name: "Helicopter Carrier", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 3, hp: 42, speed: 1.05, rangeHops: 1, radar: 2, airfield: true, ratings: R([1, 2.4], [0.8, 2], [1.5, 3], [3, 3.5], [1, 2], [2, 4], [1.5, 2], 0.3, 0.5), estimate: "full", sources: ["roster"], terrain: "ship", blurb: "Carries helicopters. Stats estimated." }),
  u({ id: "carrier", name: "Aircraft Carrier", category: "Naval", domain: "naval", target: "surface", branch: "naval", echelon: 3, hp: 55, speed: 1, rangeHops: 1, radar: 2, airfield: true, ratings: R([1, 3], [0.8, 2.5], [1, 4], [2, 3], [1, 3], [2, 6], [0.5, 2], 0.4, 0.6), estimate: "full", sources: ["combat"], terrain: "ship", blurb: "Mobile airfield for naval aircraft. Light weapons of its own. Stats estimated." }),

  u({ id: "ssn", name: "Attack Submarine", category: "Submarines", domain: "sub", target: "sub", branch: "sub", echelon: 2, hp: 28, speed: 1.2, rangeHops: 3, stealth: "low", reveals: true, missile: "cruise", ratings: R([0, 0], [0, 0], [0, 0.4], [0, 0.6], [0, 0.8], [9, 4], [8, 6], 0.3, 0.4), estimate: "partial", sources: ["sub"], terrain: "sub", blurb: "Wiki: attacks ships and submarines only, stealth, sonar, cruise missiles, coastal penalty. Damage numbers estimated." }),
  u({ id: "ssbn", name: "Ballistic Missile Submarine", category: "Submarines", domain: "sub", target: "sub", branch: "sub", echelon: 3, hp: 32, speed: 1, rangeHops: 1, stealth: "low", missile: "ballistic", ratings: R([0, 0], [0, 0], [0, 0.3], [0, 0.4], [0, 1], [2, 3], [3, 4], 0.2, 0.3), estimate: "full", sources: ["combat"], terrain: "sub", blurb: "Hides and fires a ballistic missile. Stats estimated." }),

  u({ id: "cruise-l", name: "Cruise Missile Launcher", category: "Missiles", domain: "missile", target: "soft", branch: "armor", echelon: 3, hp: 12, speed: 0.9, rangeHops: 1, missile: "cruise", ratings: R([0.2, 1], [0.2, 1], [0, 0.2], [0, 0.2], [0, 0.4], [0, 0], [0, 0], 0, 0.2), estimate: "partial", sources: ["combat"], terrain: "arty", blurb: "Fires a cruise missile at a province. The missile itself does the damage. Launcher stats estimated." }),
  u({ id: "bal-l", name: "Ballistic Missile Launcher", category: "Missiles", domain: "missile", target: "soft", branch: "armor", echelon: 3, hp: 14, speed: 0.7, missile: "ballistic", ratings: R([0.1, 1.2], [0.1, 1.2], [0, 0.2], [0, 0.2], [0, 0.5], [0, 0], [0, 0], 0, 0.2), estimate: "partial", sources: ["combat"], terrain: "arty", blurb: "Ballistic missiles hit a province centre, not a moving stack. From the Combat page." }),
  u({ id: "icbm-l", name: "ICBM Launcher", category: "Missiles", domain: "missile", target: "soft", branch: "armor", echelon: 3, hp: 16, speed: 0.55, missile: "icbm", ratings: R([0.1, 1.4], [0.1, 1.4], [0, 0.2], [0, 0.2], [0, 0.6], [0, 0], [0, 0], 0, 0.2), estimate: "partial", sources: ["combat"], terrain: "arty", blurb: "Intercontinental. Any land province. Locked behind DEFCON unless nukes are set free." }),

  u({ id: "off-inf", name: "Infantry Officer", category: "Officers", domain: "land", target: "soft", branch: "infantry", officer: "infantry", echelon: 3, hp: 10, speed: 1.1, capture: false, ratings: R([1, 2], [0.6, 1.2], [0, 0.3], [0, 0.4], [0, 0], [0, 0], [0, 0], 0.05, 0.4), estimate: "full", sources: ["units"], blurb: "Boosts infantry in the same province. One officer of each type counts. The bonus percent is estimated." }),
  u({ id: "off-air", name: "Airborne Officer", category: "Officers", domain: "land", target: "soft", branch: "airborne", officer: "airborne", airAssault: 3, echelon: 3, hp: 10, speed: 1.2, ratings: R([1, 2], [0.6, 1.2], [0, 0.3], [0, 0.5], [0, 0], [0, 0], [0, 0], 0.05, 0.4), estimate: "full", sources: ["units"], blurb: "Boosts airmobile infantry. Stats estimated." }),
  u({ id: "off-arm", name: "Armored Officer", category: "Officers", domain: "land", target: "soft", branch: "armor", officer: "armor", echelon: 3, hp: 10, speed: 1.15, ratings: R([0.8, 1.6], [0.8, 1.6], [0, 0.2], [0, 0.3], [0, 0], [0, 0], [0, 0], 0.05, 0.3), estimate: "full", sources: ["units"], terrain: "armor", blurb: "Boosts armour and artillery. Stats estimated." }),
  u({ id: "off-fw", name: "Fixed Wing Officer", category: "Officers", domain: "air", target: "fixed", branch: "fixed", officer: "fixed", echelon: 3, hp: 12, speed: 2, rangeHops: 3, airfield: true, ratings: R([0.5, 1], [0.4, 0.8], [1.5, 2], [1, 1.5], [0, 0.6], [0, 0], [0, 0], 0, 0.2), estimate: "full", sources: ["units"], terrain: "air", blurb: "Boosts fixed-wing aircraft operating from the same airfield. Stats estimated." }),
  u({ id: "off-rw", name: "Rotary Wing Officer", category: "Officers", domain: "heli", target: "rotary", branch: "rotary", officer: "rotary", echelon: 3, hp: 12, speed: 1.5, rangeHops: 2, ratings: R([0.6, 1], [0.6, 1], [0.4, 0.8], [1.2, 1.8], [0, 0.4], [0.4, 0.4], [0, 0], 0, 0.2), estimate: "full", sources: ["units"], terrain: "heli", blurb: "Boosts helicopters in the same province. Stats estimated." }),
  u({ id: "off-nav", name: "Naval Officer", category: "Officers", domain: "naval", target: "surface", branch: "naval", officer: "naval", echelon: 3, hp: 14, speed: 1.2, rangeHops: 1, ratings: R([0, 0], [0, 0], [0.4, 1], [0.4, 0.8], [0.3, 0.8], [1.2, 2], [0.4, 0.8], 0, 0.2), estimate: "full", sources: ["units"], terrain: "ship", blurb: "Boosts surface ships in the same sea zone. Stats estimated." }),
  u({ id: "off-sub", name: "Submarine Officer", category: "Officers", domain: "sub", target: "sub", branch: "sub", officer: "sub", stealth: "low", echelon: 3, hp: 12, speed: 1.1, ratings: R([0, 0], [0, 0], [0, 0.3], [0, 0.3], [0, 0.4], [0.8, 1], [1.2, 2], 0, 0.1), estimate: "full", sources: ["units"], terrain: "sub", blurb: "Boosts submarines in the same sea zone. Stats estimated." }),

  u({ id: "ugv", name: "Unmanned Ground Vehicle", category: "Deployables", domain: "land", target: "hard", branch: "armor", echelon: 3, hp: 12, speed: 1.1, ratings: R([3, 2], [3.5, 2.2], [0, 0.2], [0, 0.3], [0, 0], [0, 0], [0, 0], 0.15, 0.8), estimate: "full", sources: ["roster"], terrain: "armor", blurb: "Unmanned ground support. Stats estimated." }),
  u({ id: "suav", name: "Swarm UAV", category: "Deployables", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 8, speed: 1.7, rangeHops: 2, stealth: "low", airfield: true, ratings: R([3.5, 0.6], [2, 0.4], [1.5, 0.8], [2, 1], [0.4, 0.3], [0.8, 0.2], [0, 0], 0.25, 1), estimate: "full", sources: ["roster"], terrain: "air", blurb: "A small swarm. Fragile, hard to see. Stats estimated." }),

  u({ id: "e-mbt", name: "Elite Main Battle Tank", category: "Season elite", domain: "land", target: "hard", branch: "armor", echelon: 1, hp: 62, speed: 1.45, ratings: R([12, 12], [12, 12], [0, 0.4], [0, 2.2], [0, 0.4], [0, 0], [0, 0], 0.5, 2.5), estimate: "full", sources: ["roster"], terrain: "armor", nbc: 0.5, blurb: "Season elite tank. Unlocked here from the start. Stats estimated above the wiki MBT." }),
  u({ id: "e-heli", name: "Elite Attack Helicopter", category: "Season elite", domain: "heli", target: "rotary", branch: "rotary", echelon: 2, hp: 24, speed: 1.7, rangeHops: 3, reveals: true, ratings: R([5, 3], [11, 3.5], [1.5, 2.5], [4, 4], [0.4, 0.8], [3, 1.4], [0.8, 0.6], 0.4, 1.2), estimate: "full", sources: ["roster", "combat"], terrain: "heli", blurb: "Season elite helicopter. The Combat page lists it as 2nd echelon. Stats estimated." }),
  u({ id: "e-aip", name: "Elite AIP Submarine", category: "Season elite", domain: "sub", target: "sub", branch: "sub", echelon: 3, hp: 34, speed: 1.15, rangeHops: 3, stealth: "full", reveals: true, missile: "cruise", ratings: R([0, 0], [0, 0], [0, 0.5], [0, 0.6], [0, 1], [10, 5], [9, 7], 0.3, 0.3), estimate: "full", sources: ["roster"], terrain: "sub", blurb: "Air-independent elite submarine. Very quiet. Stats estimated." }),
  u({ id: "e-rail", name: "Elite Railgun", category: "Season elite", domain: "land", target: "hard", branch: "armor", echelon: 1, hp: 26, speed: 0.9, rangeHops: 4, ratings: R([9, 3], [12, 3], [1, 1], [0.5, 0.6], [1, 1], [4, 1], [0, 0], 1.6, 1.5), estimate: "full", sources: ["combat"], terrain: "arty", blurb: "First-echelon railgun, long range. Stats estimated." }),
  u({ id: "e-bomber", name: "Elite Bomber", category: "Season elite", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 30, speed: 1.7, rangeHops: 6, stealth: "low", airfield: true, ratings: R([13, 2.4], [12, 2], [1.2, 3], [1, 2], [0, 0.8], [5, 1.5], [0.8, 0.5], 2.4, 3.5), estimate: "full", sources: ["combat"], terrain: "air", blurb: "Season elite bomber. 3rd echelon on the Combat page. Stats estimated." }),
  u({ id: "e-ugv", name: "Elite UGV", category: "Season elite", domain: "land", target: "hard", branch: "armor", echelon: 3, hp: 16, speed: 1.2, ratings: R([4, 2.5], [5, 3], [0, 0.4], [0, 0.6], [0, 0.2], [0, 0], [0, 0], 0.2, 0.6), estimate: "full", sources: ["roster"], terrain: "armor", blurb: "Armed unmanned vehicle. Stats estimated." }),
  u({ id: "e-loiter", name: "Elite Loitering Munitions", category: "Season elite", domain: "air", target: "fixed", branch: "fixed", echelon: 3, hp: 8, speed: 1.8, rangeHops: 3, stealth: "low", airfield: true, ratings: R([6, 0.4], [7, 0.4], [0.4, 0.4], [0.6, 0.5], [0.2, 0.2], [1, 0.2], [0, 0], 0.5, 1.2), estimate: "full", sources: ["mot"], terrain: "air", blurb: "Loitering munition. Motorized infantry can deploy these in the wiki; here they are their own unit. Stats estimated." }),
  u({ id: "e-atk", name: "Elite Attack Aircraft", category: "Season elite", domain: "air", target: "fixed", branch: "fixed", echelon: 1, hp: 24, speed: 2.2, rangeHops: 4, airfield: true, ratings: R([10, 3.5], [9, 3], [6, 5], [4, 3.5], [0.8, 1.2], [4, 1.5], [0.6, 0.4], 1.3, 2), estimate: "full", sources: ["combat"], terrain: "air", blurb: "The Combat page lists elite attack aircraft with the first-echelon fighters. Stats estimated." }),
  u({ id: "e-frig", name: "Elite Frigate", category: "Season elite", domain: "naval", target: "surface", branch: "naval", echelon: 3, hp: 34, speed: 1.4, rangeHops: 2, aa: 3, radar: 2, ratings: R([2.4, 2], [2, 1.6], [7, 8], [3.5, 3.5], [6, 7], [5, 5], [3, 2.5], 0.8, 1), estimate: "full", sources: ["combat", "frig"], terrain: "ship", blurb: "Season elite frigate. 3rd echelon on the Combat page. Stats estimated from the frigate role." }),
];

const BY_ID = Object.fromEntries(UNITS.map((unit) => [unit.id, unit]));
export function unitType(id) { return BY_ID[id]; }

export const CATEGORIES = [...new Set(UNITS.map((unit) => unit.category))];

export function estimateLabel(unit) {
  if (unit.estimate === "table") return "Wiki table";
  if (unit.estimate === "partial") return "Mixed";
  return "Estimated";
}

function curvePair(pair, level, useCurve) {
  if (!useCurve) return pair;
  const c = LEVEL_ATK[level] || 1;
  return [Math.round(pair[0] * c * 10) / 10, Math.round(pair[1] * c * 10) / 10];
}

export function profile(typeId, level, doctrine, doctrinesOn) {
  const type = BY_ID[typeId];
  const lv = Math.max(1, Math.min(7, level || 1));
  const over = type.levels?.[lv] || {};
  const baseLevel = type.levels?.[1] || {};
  const ratings = {};
  for (const key of TARGETS) {
    if (over[key]) ratings[key] = over[key].slice();
    else if (!type.levels) ratings[key] = curvePair(type.ratings?.[key] || [0, 0], lv, true);
    else ratings[key] = (baseLevel[key] || type.ratings?.[key] || [0, 0]).slice();
  }
  let hp = over.hp || baseLevel.hp || Math.round(type.hp * (type.levels ? 1 : (LEVEL_HP[lv] || 1)));
  let speed = over.speed || baseLevel.speed || type.speed;
  let rangeHops = over.rangeHops || baseLevel.rangeHops || type.rangeHops;
  let nbc = over.nbc != null ? over.nbc : (baseLevel.nbc != null ? baseLevel.nbc : type.nbc);
  if (doctrinesOn) {
    if (doctrine === "western") {
      hp = Math.round(hp * 1.15);
      speed = Math.round(speed * 0.96 * 100) / 100;
      if (type.domain === "air" || type.domain === "heli") {
        for (const key of ["soft", "hard", "fixed", "rotary", "surface", "sub", "building"]) {
          ratings[key] = [Math.round(ratings[key][0] * 1.12 * 10) / 10, ratings[key][1]];
        }
      }
    } else if (doctrine === "eastern") {
      hp = Math.max(1, Math.round(hp * 0.92));
      speed = Math.round(speed * 1.12 * 100) / 100;
      if (type.category === "Armoured" || type.category === "Support" || type.category === "Season elite" && type.domain === "land") {
        ratings.hard = [Math.round(ratings.hard[0] * 1.08 * 10) / 10, ratings.hard[1]];
        ratings.soft = [Math.round(ratings.soft[0] * 1.08 * 10) / 10, ratings.soft[1]];
      }
    } else if (doctrine === "european" && (type.id === "striker" || type.id === "nstriker" || type.id === "e-atk")) {
      ratings.soft = [Math.round(ratings.soft[0] * 1.08 * 10) / 10, ratings.soft[1]];
      ratings.hard = [Math.round(ratings.hard[0] * 1.08 * 10) / 10, ratings.hard[1]];
    }
  }
  return { type, level: lv, ratings, hp, speed, rangeHops, nbc, urbanFlat: !!over.urbanFlat };
}

export function terrainMods(type, terrain, urbanFlat) {
  const table = TERRAIN[type.terrain] || TERRAIN.infantry;
  const key = terrain === "urban" && urbanFlat ? "plains" : terrain;
  return {
    atk: table.atk[key] ?? 0,
    def: table.def[key] ?? 0,
    speed: table.speed[key] ?? 1,
    estimated: table.estimated,
  };
}

export const WARHEADS = {
  conventional: { name: "Conventional Warhead", estimated: true, note: "High explosive. Damage figures are estimated." },
  chemical: { name: "Chemical Warhead", estimated: true, note: "From the Combat page: hurts civilians and morale, and can start unintended wars. Damage figures are estimated." },
  nuclear: { name: "Nuclear Warhead", estimated: true, note: "From the Combat page: damages friendly units, ruins morale, and can start unintended wars. Damage figures are estimated." },
};

export const MISSILE_RANGE = { cruise: 6, ballistic: 10, icbm: 999 };
