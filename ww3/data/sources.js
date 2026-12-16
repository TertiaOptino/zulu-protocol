/** Citations for High Command. Numbers in units.js point at these ids. */

export const SOURCES = {
  ne: {
    title: "Natural Earth 1:110m cultural vectors",
    url: "https://www.naturalearthdata.com/",
    note: "Public domain. Country outlines, US state outlines, and populated places.",
  },
  units: {
    title: "Conflict of Nations Wiki — Units",
    url: "https://wiki.conflictnations.com/Units",
    note: "Official categories and the meaning of attack, defence, range, radar, sight and hit points. Ratings are estimates of strength, not flat damage.",
  },
  combat: {
    title: "Conflict of Nations Wiki — Combat",
    url: "https://wiki.conflictnations.com/Combat",
    note: "Stacking penalty (diminishing, then no added strength, then the stack gets weaker), province-centre entrenchment, city damage, point defence versus AA envelope, cruise missiles track units while ballistic missiles and ICBMs hit province centres, nukes and chemicals damage friendly units and can start unintended wars, infantry capture, echelons.",
  },
  provinces: {
    title: "Conflict of Nations Wiki — Provinces",
    url: "https://wiki.conflictnations.com/Provinces",
    note: "Only units that can conquer occupy a province. Special Forces do not hold ground. Cities are worth the most.",
  },
  fov: {
    title: "Conflict of Nations Wiki — Field of View",
    url: "https://wiki.conflictnations.com/Field_of_View",
    note: "Sight and radar are separate. Radar shows a blip, not the stack. Own land and coalition land are visible. Stealth stays hidden until revealed.",
  },
  mbt: {
    title: "Conflict of Nations Wiki (wiki.gg) — Main Battle Tank",
    url: "https://conflictofnations.wiki.gg/wiki/Main_Battle_Tank",
    note: "European doctrine attack/defence table for levels 1–7, terrain modifiers, and hit points. Fetched 16 Dec 2026. Western and Eastern numeric tables were not on this page.",
  },
  mot: {
    title: "Conflict of Nations Wiki (wiki.gg) — Motorized Infantry",
    url: "https://conflictofnations.wiki.gg/wiki/Motorized_Infantry",
    note: "Eastern and European level ratings, terrain modifiers, hit points and sight. The two doctrines publish the same tier numbers on this page. Fetched 16 Dec 2026.",
  },
  mech: {
    title: "Conflict of Nations Wiki (wiki.gg) — Mechanized Infantry",
    url: "https://conflictofnations.wiki.gg/wiki/Mechanized_Infantry",
    note: "European tier-2 ratings (soft 6.0/7.5, hard 7.0/8.8 at level 3 and 8.0/10.0 at levels 4–5). Hit points on that page were not numeric. Fetched 16 Dec 2026.",
  },
  sub: {
    title: "Conflict of Nations Wiki (wiki.gg) — Attack Submarine",
    url: "https://conflictofnations.wiki.gg/wiki/Attack_Submarine",
    note: "Attacks surface ships and submarines, range stated as 100, stealth, sonar 100, cruise missiles, +25% attack on the high seas, −25% attack and defence in coastal waters, cannot capture.",
  },
  frig: {
    title: "Conflict of Nations Wiki (wiki.gg) — Frigate",
    url: "https://conflictofnations.wiki.gg/wiki/Frigate",
    note: "Anti-air escort. The page states a ranged anti-air reach of 150 and calls it the strongest naval unit against fixed-wing aircraft and cruise missiles, and weak against other ships, submarines and helicopters.",
  },
  sam: {
    title: "Conflict of Nations Wiki (wiki.gg) — Mobile SAM Launcher",
    url: "https://conflictofnations.wiki.gg/wiki/Mobile_SAM_Launcher",
    note: "The in-game description on the page: medium-range air cover, detects and engages aircraft and missiles, does not engage low-flying helicopters.",
  },
  sf: {
    title: "Conflict of Nations Wiki (wiki.gg) — Special Forces",
    url: "https://conflictofnations.wiki.gg/wiki/Special_Forces",
    note: "Do not occupy territory. Stealth with no radar signature. Reveal other stealth units.",
  },
  asf: {
    title: "Conflict of Nations Wiki (wiki.gg) — Air Superiority Fighter",
    url: "https://conflictofnations.wiki.gg/wiki/Air_Superiority_Fighter",
    note: "Role text only: built to kill fixed-wing and rotary aircraft, and can also be sent against ground targets. No numeric table on the page.",
  },
  strike: {
    title: "Conflict of Nations Wiki (wiki.gg) — Strike Fighter",
    url: "https://conflictofnations.wiki.gg/wiki/Strike_Fighter",
    note: "Role text: air-to-ground first, with some ability against air threats. No numeric table on the page.",
  },
  heli: {
    title: "Conflict of Nations Wiki (wiki.gg) — Attack Helicopter",
    url: "https://conflictofnations.wiki.gg/wiki/Attack_Helicopter",
    note: "Role text: hunts hard targets, flies nap-of-the-earth to evade missile radar, can reveal stealth and launch from carriers. No numeric table on the page.",
  },
  tds: {
    title: "Conflict of Nations Wiki (wiki.gg) — Theater Defense System",
    url: "https://conflictofnations.wiki.gg/wiki/Theater_Defense_System",
    note: "Long-range air defence that detects fixed-wing aircraft, including stealth aircraft, and missiles.",
  },
  corv: {
    title: "Conflict of Nations Wiki (wiki.gg) — Corvette",
    url: "https://conflictofnations.wiki.gg/wiki/Corvette",
    note: "Smallest warship. The page says it is extremely vulnerable on the high seas and keeps only half its health there.",
  },
  roster: {
    title: "Conflict of Nations Wiki — unit categories",
    url: "https://wiki.conflictnations.com/Units",
    note: "Infantry, Armored, Support, Helicopters, Fighters, Heavies, Naval, Submarines, Missiles, Officers, Deployables. Season elites are named from the design roster (Elite Main Battle Tank, Elite Attack Helicopter, Elite AIP Submarine, Elite Railgun, Elite Bomber, Elite UGV, Elite Loitering Munitions, Elite Attack Aircraft, Elite Frigate).",
  },
};

/**
 * Rules that are implemented, and whether the numbers are copied or estimated.
 * Hop distances are estimated for every unit: the wikis publish sight and range
 * in the game's own map units, not in provinces.
 */
export const RULE_NOTES = [
  { id: "stack", source: "combat", estimated: true, text: "Land stacks are at full strength up to 5 units, then diminish, then stop adding strength, then weaken. Air, helicopter, naval and submarine stacks use lower caps. The wiki describes the three bands and does not publish the counts, so the counts are estimated. The stacking toggle turns this off." },
  { id: "echelon", source: "combat", estimated: true, text: "Incoming damage prefers 1st echelon, then 2nd, then 3rd. The 3:2:1 split is estimated. Which unit sits in which echelon follows the Combat page lists." },
  { id: "city", source: "combat", estimated: false, text: "Units in a city take 25% less damage." },
  { id: "entrench", source: "combat", estimated: true, text: "A stack that holds a province centre does not counterattack that round; it only defends. Each turn of holding adds defence. The +12% per level (max 3) is estimated. The wiki describes the bonus and does not give the percent." },
  { id: "aa", source: "combat", estimated: true, text: "Anti-air in the same province always fires (point defence). Anti-air covering a neighbour fires once per turn and then cools down (envelope). The damage-reduction curve is estimated." },
  { id: "supply", source: "combat", estimated: true, text: "Land units must trace a path of friendly provinces to a capital, city or port. Cut off, they fight at 55% and lose 8% of their hit points each round. Both figures are estimated. The requirement to trace supply is from the design, which follows the usual Conflict of Nations supply line." },
  { id: "doctrine", source: "mbt", estimated: true, text: "Western, European and Eastern are optional bonuses and never lock units. Western: +15% hit points, −4% speed, +12% air attack. European: +8% strike-fighter attack. Eastern: −8% hit points, +12% speed, +8% armour and artillery attack. These multipliers are estimated. Where a wiki table names a doctrine, that table is the base before the bonus." },
  { id: "hops", source: "units", estimated: true, text: "A wiki range of about 25 becomes 1 province, 50 becomes 2, 100 becomes 3, 150 becomes 4. Sight 25 becomes 2 provinces of identification. This conversion is estimated." },
  { id: "nuke", source: "combat", estimated: true, text: "Nuclear and chemical warheads damage every unit in the province, including friendly ones, cut morale, and can pull neighbours into the war. Fallout blocking a province is a toggle. Exact damage figures are estimated. Nukes stay locked until DEFCON 2 unless the sandbox sets them free." },
  { id: "terrain-boxes", source: "ne", estimated: true, text: "Province terrain (mountain, desert, jungle, forest, tundra, plains) is estimated from geographic boxes, not from an elevation raster. US state borders and country coastlines are Natural Earth." },
];
