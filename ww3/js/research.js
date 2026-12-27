/**
 * Research lines. Tier timing is ordered from the Conflict of Nations live-client
 * research table (DTG community board, fetched for the design notes).
 * Unlocks spend research points. The old day numbers are only the order and the
 * relative cost. They are not a day gate.
 */
export const RESEARCH_TABS = ["infantry", "armored", "support", "helicopter", "fighters", "heavies", "naval", "submarine", "missile", "officer", "season"];

/** unit id -> { tab, tiers: { western:[cost...], european, eastern } } costs in research points. */
function costs(days) {
  return days.map((day, i) => Math.round(40 + day * 18 + i * 25));
}

const LINES = [
  ["mot-inf", "infantry", [1, 13, 24], [1, 12, 22], [1, 11, 20]],
  ["mech-inf", "infantry", [1, 13, 24], [1, 13, 24], [1, 11, 22]],
  ["air-inf", "infantry", [1, 12, 23], [1, 14, 25], [1, 16, 28]],
  ["spec-for", "infantry", [4, 17, 30], [4, 15, 27], [4, 13, 24]],
  ["nat-grd", "infantry", [1, 12, 23], [1, 12, 23], [1, 12, 23]],
  ["mercenary", "infantry", [1, 12, 22], [1, 12, 22], [1, 12, 22]],
  ["nav-inf", "infantry", [1, 12, 23], [1, 12, 23], [1, 12, 23]],
  ["crv", "armored", [1, 12, 23], [1, 12, 23], [1, 12, 23]],
  ["afv", "armored", [1, 10, 19], [1, 14, 25], [1, 12, 22]],
  ["acv", "armored", [2, 8, 19], [3, 14, 25], [2, 12, 23]],
  ["mbt", "armored", [1, 15, 27], [1, 13, 25], [1, 11, 23]],
  ["td", "armored", [1, 15, 24], [1, 13, 22], [1, 17, 26]],
  ["tow-art", "support", [1, 12, 23], [1, 12, 23], [1, 11, 21]],
  ["mob-art", "support", [3, 16, 26], [3, 14, 24], [3, 12, 22]],
  ["mrl", "support", [5, 17, 27], [5, 17, 27], [5, 17, 27]],
  ["maa", "support", [1, 11, 23], [1, 11, 23], [1, 11, 23]],
  ["sam", "support", [2, 16, 24], [2, 16, 24], [2, 14, 21]],
  ["tds", "support", [5, 13, 25], [5, 15, 28], [5, 17, 28]],
  ["radar", "support", [3, 14, 28], [3, 14, 28], [3, 14, 28]],
  ["gunship", "helicopter", [1, 12, 22], [1, 12, 22], [1, 10, 20]],
  ["atk-heli", "helicopter", [2, 11, 22], [2, 15, 26], [2, 15, 26]],
  ["asw-heli", "helicopter", [2, 14, 25], [2, 14, 25], [2, 14, 25]],
  ["asf", "fighters", [1, 9, 20], [1, 11, 22], [1, 13, 24]],
  ["nasf", "fighters", [4, 14, 26], [4, 14, 26], [4, 14, 26]],
  ["sasf", "fighters", [16], [16], [16]],
  ["striker", "fighters", [1, 13, 25], [1, 9, 21], [1, 11, 23]],
  ["nstriker", "fighters", [5, 14, 26], [5, 14, 26], [5, 14, 26]],
  ["sstriker", "fighters", [16], [16], [16]],
  ["uav", "fighters", [1, 12, 28], [1, 12, 28], [1, 12, 28]],
  ["npat", "heavies", [4, 13, 26], [4, 13, 26], [4, 13, 26]],
  ["awacs", "heavies", [5, 15, 27], [5, 17, 30], [5, 17, 30]],
  ["nawacs", "heavies", [5, 17, 30], [5, 17, 30], [5, 17, 30]],
  ["bomber", "heavies", [3, 14, 25], [3, 14, 25], [3, 16, 28]],
  ["sbomber", "heavies", [16], [16], [16]],
  ["patrol", "naval", [1, 8, 22], [1, 8, 22], [1, 8, 22]],
  ["corvette", "naval", [1, 11, 22], [1, 11, 22], [1, 11, 22]],
  ["frigate", "naval", [2, 13, 26], [2, 13, 26], [2, 13, 26]],
  ["destroyer", "naval", [2, 13, 23], [2, 13, 23], [2, 13, 23]],
  ["cruiser", "naval", [3, 15, 26], [3, 15, 26], [3, 15, 26]],
  ["heli-carrier", "naval", [2, 10, 20], [2, 10, 20], [2, 10, 20]],
  ["carrier", "naval", [4, 16, 27], [4, 16, 27], [4, 16, 27]],
  ["ssn", "submarine", [1, 11, 22], [1, 11, 22], [1, 11, 22]],
  ["ssbn", "submarine", [5, 17, 27], [5, 17, 27], [5, 17, 27]],
  ["cruise-l", "missile", [3, 15, 24], [3, 15, 24], [3, 15, 24]],
  ["bal-l", "missile", [2, 13, 23], [2, 13, 23], [2, 13, 23]],
  ["icbm-l", "missile", [6, 25], [6, 25], [6, 25]],
  ["off-inf", "officer", [1, 13, 24], [1, 13, 24], [1, 13, 24]],
  ["off-air", "officer", [1, 13, 24], [1, 13, 24], [1, 13, 24]],
  ["off-arm", "officer", [3, 9, 20], [3, 9, 20], [3, 9, 20]],
  ["off-fw", "officer", [1, 15, 24], [1, 15, 24], [1, 15, 24]],
  ["off-rw", "officer", [3, 10, 19], [3, 10, 19], [3, 10, 19]],
  ["off-nav", "officer", [1, 11, 22], [1, 11, 22], [1, 11, 22]],
  ["off-sub", "officer", [2, 14, 25], [2, 14, 25], [2, 14, 25]],
  ["e-mbt", "season", [3, 16, 25], [3, 16, 25], [3, 16, 25]],
  ["e-heli", "season", [2, 11, 22], [2, 12, 22], [2, 10, 20]],
  ["e-aip", "season", [2, 13, 23], [2, 13, 23], [2, 13, 23]],
  ["e-rail", "season", [3, 16, 28], [3, 16, 28], [3, 16, 28]],
  ["e-bomber", "season", [4, 14, 25], [4, 14, 25], [4, 16, 28]],
  ["e-ugv", "season", [2, 11, 22], [2, 11, 22], [2, 13, 23]],
  ["e-loiter", "season", [1, 12, 21], [1, 12, 21], [1, 12, 21]],
  ["e-atk", "season", [2, 15, 21], [2, 15, 21], [2, 15, 21]],
  ["e-frig", "season", [3, 14, 27], [3, 14, 27], [3, 14, 27]],
];

export const RESEARCH = LINES.map(([id, tab, western, european, eastern]) => ({
  id, tab,
  tiers: { western: costs(western), european: costs(european), eastern: costs(eastern) },
}));

export function researchLine(id) {
  return RESEARCH.find((line) => line.id === id) || null;
}

/** Tier index unlocked at the start of a conflict game: first tier if its old day was 1, else none. */
export function startingTier(line, doctrine) {
  const list = line.tiers[doctrine] || line.tiers.european;
  return list[0] <= costs([1])[0] ? 1 : 0;
}
