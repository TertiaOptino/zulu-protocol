/** Title, dock, spawn sheet and sandbox tools. */
import { CATEGORIES, DOCTRINES, UNITS, estimateLabel, profile, unitType, WARHEADS } from "./units.js";
import { aiTurn } from "./ai.js";
import { downloadScenario, listSlots, loadSlot, saveSlot } from "./save.js";
import {
  armyCount, canSpawn, createGame, defcon, endTurn, exportState, importState, moveUnits,
  nationName, nukeAllowed, paint, queueMissile, queueStrike, redo, relation, removeUnits,
  retreat, rewind, setRelation, spawn, unitsAt, victoryPoints, worldVictory,
} from "./sim.js";

const PERSONALITIES = ["aggressive", "defensive", "cautious", "opportunistic", "isolationist"];
const DIFFICULTIES = ["easy", "normal", "hard", "ruthless"];

export function mount(root, world, view) {
  const ui = new UI(root, world, view);
  ui.bind();
  return ui;
}

class UI {
  constructor(root, world, view) {
    this.root = root;
    this.world = world;
    this.view = view;
    this.state = null;
    this.playerPick = null;
    this.doctrine = "western";
    this.movement = "instant";
    this.mode = "select";
    this.spawnType = "mot-inf";
    this.spawnLevel = 1;
    this.warhead = "conventional";
    this.selected = new Set();
    this.province = null;
    this.timer = 0;
    this.sheet = null;
  }

  bind() {
    this.preview();
    this.renderTitle();
    this.root.querySelector("#rewind").onclick = () => this.doRewind();
    this.root.querySelector("#menu").onclick = () => this.openTools();
    this.root.querySelector("#zin").onclick = () => this.view.zoomBy(1.25);
    this.root.querySelector("#zout").onclick = () => this.view.zoomBy(0.8);
    this.root.querySelector("#zhome").onclick = () => this.state && this.view.focusNation(this.state.player, this.state);
    this.root.querySelector("#load").onchange = (event) => this.readFile(event);
    this.view.onSelect = (id) => this.tap(id);
    addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.closeSheet();
      if (event.key === "e" && this.state && event.target.tagName !== "INPUT" && event.target.tagName !== "TEXTAREA") this.finishTurn();
      if (event.key === "z" && (event.metaKey || event.ctrlKey) && this.state) { event.preventDefault(); this.doRewind(); }
    });
    addEventListener("resize", () => this.view.resize());
  }

  preview() {
    const owners = {};
    for (const province of this.world.provinces) owners[province.id] = province.sea ? "" : province.iso;
    const fake = { owners, rev: 1, player: "", rules: { fog: false }, units: [], nations: {}, fallout: {}, relations: {} };
    this.view.sync(fake);
    const big = this.world.nations.find((nation) => nation.id === "FRA") || this.world.nations[0];
    this.view.focusNation(big.id, fake);
    this.view.cam.z = Math.max(this.view.cam.z, 700);
  }

  renderTitle() {
    const title = this.root.querySelector("#title");
    const by = new Map();
    for (const nation of this.world.nations) {
      const key = nation.continent || "World";
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(nation);
    }
    title.innerHTML = `
      <div class="mast">
        <p class="kicker">World War 3 sandbox</p>
        <h1>High Command</h1>
        <p class="lede">Command any nation on a real-world map. Resources are infinite, production is instant, and the full modern roster is unlocked. Position, supply and air cover decide the fight. End Turn plays one combat round.</p>
      </div>
      <input id="find" placeholder="Search nations" aria-label="Search nations">
      <div id="nations"></div>
      <div class="block"><h3>Doctrine bonus</h3><div class="choices" id="doctrines"></div></div>
      <div class="block"><h3>Movement</h3><div class="choices" id="moves"></div></div>
      <button id="start" type="button" disabled>Choose a nation</button>`;
    const list = title.querySelector("#nations");
    for (const [continent, nations] of by) {
      const head = document.createElement("div");
      head.className = "continent";
      head.textContent = continent;
      const grid = document.createElement("div");
      grid.className = "nationgrid";
      for (const nation of nations) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "nation";
        button.dataset.iso = nation.id;
        button.innerHTML = `<b>${nation.name}</b><small>${nation.capitalName}</small>`;
        button.onclick = () => this.pickNation(nation.id);
        grid.append(button);
      }
      list.append(head, grid);
    }
    const doctrines = title.querySelector("#doctrines");
    for (const [id, info] of Object.entries(DOCTRINES)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice" + (id === this.doctrine ? " on" : "");
      button.dataset.doctrine = id;
      button.innerHTML = `<b>${info.name}</b><small>${info.text}</small>`;
      button.onclick = () => { this.doctrine = id; this.renderTitle(); this.keepSearch(); };
      doctrines.append(button);
    }
    const moves = title.querySelector("#moves");
    for (const [id, label, detail] of [["instant", "Instant", "Arrive immediately. Default."], ["fast", "Fast", "Same orders, short animation."], ["classic", "Classic", "March a few provinces each turn."]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice" + (id === this.movement ? " on" : "");
      button.innerHTML = `<b>${label}</b><small>${detail}</small>`;
      button.onclick = () => { this.movement = id; this.renderTitle(); };
      moves.append(button);
    }
    title.querySelector("#find").oninput = (event) => this.filterNations(event.target.value);
    title.querySelector("#start").onclick = () => this.start();
    if (this.playerPick) this.pickNation(this.playerPick);
  }

  keepSearch() {
    /* renderTitle rebuilds the field; selection is restored by pickNation */
  }

  filterNations(query) {
    const q = query.trim().toLowerCase();
    for (const button of this.root.querySelectorAll(".nation")) {
      const name = button.textContent.toLowerCase();
      button.classList.toggle("hidden", q && !name.includes(q) && !button.dataset.iso.toLowerCase().includes(q));
    }
  }

  pickNation(iso) {
    this.playerPick = iso;
    for (const button of this.root.querySelectorAll(".nation")) button.classList.toggle("on", button.dataset.iso === iso);
    const start = this.root.querySelector("#start");
    const nation = this.world.nations.find((item) => item.id === iso);
    start.disabled = false;
    start.textContent = `Take command of ${nation.name}`;
    this.doctrine = this.doctrine || nation.doctrine;
  }

  start() {
    if (!this.playerPick) return;
    this.state = createGame(this.world, { player: this.playerPick, doctrine: this.doctrine, movement: this.movement });
    this.province = this.world.nations.find((nation) => nation.id === this.playerPick).capital;
    this.view.selected = this.province;
    this.root.querySelector("#title").classList.add("hidden");
    this.root.querySelector("#top").classList.remove("hidden");
    this.root.querySelector("#zoom").classList.remove("hidden");
    this.root.querySelector("#dock").classList.remove("hidden");
    this.view.focusNation(this.playerPick, this.state);
    this.view.resize();
    this.refresh();
    this.toast("Orders are instant. End Turn resolves combat.", "good");
  }

  refresh() {
    const state = this.state;
    if (!state) return;
    this.root.querySelector("#turn").textContent = String(state.turn);
    this.root.querySelector("#defcon").textContent = String(defcon(state.escalation));
    const vp = victoryPoints(state, this.world, state.player);
    const all = worldVictory(this.world) || 1;
    this.root.querySelector("#vp").textContent = Math.round(100 * vp / all) + "%";
    this.root.querySelector("#nation-label").textContent = nationName(this.world, state.player);
    this.view.sync(state);
    this.renderDock();
  }

  renderDock() {
    const state = this.state;
    const province = this.world.provinces[this.province];
    const dock = this.root.querySelector("#dock");
    const owner = province && !province.sea ? nationName(this.world, state.owners[province.id]) : "International waters";
    const bits = [];
    if (province) {
      bits.push(province.t, province.cityName || "", province.cap ? "capital" : "", province.port ? "port" : "");
      if (state.fallout[province.id]) bits.push("fallout");
    }
    const stack = province ? unitsAt(state, province.id) : [];
    dock.innerHTML = `
      <div class="provline"><b>${province ? province.name : "Open sea"}</b><span>${owner}<br>${bits.filter(Boolean).join(" · ")}</span></div>
      <div id="chips"></div>
      <div class="actions">
        <button type="button" data-mode="spawn">Spawn</button>
        <button type="button" data-mode="move">Move</button>
        <button type="button" data-mode="strike">Strike</button>
        <button type="button" data-mode="missile">Missile</button>
      </div>
      <div class="actions">
        <button type="button" id="retreat">Retreat</button>
        <button type="button" id="delete">Delete</button>
        <button type="button" data-mode="paint">Paint</button>
        <button type="button" id="logbtn">Log</button>
      </div>
      <button id="end" type="button">End Turn</button>`;
    const chips = dock.querySelector("#chips");
    if (!stack.length) chips.innerHTML = `<span class="logline">No units here.</span>`;
    for (const unit of stack) {
      const type = unitType(unit.type);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip" + (this.selected.has(unit.id) ? " on" : "");
      button.innerHTML = `<b>${type.name}</b><small>${nationName(this.world, unit.owner)} · L${unit.level} · ${Math.ceil(unit.hp)} hp</small>`;
      button.onclick = () => {
        if (this.selected.has(unit.id)) this.selected.delete(unit.id);
        else this.selected.add(unit.id);
        this.renderDock();
      };
      chips.append(button);
    }
    for (const button of dock.querySelectorAll("[data-mode]")) {
      button.classList.toggle("on", this.mode === button.dataset.mode);
      button.onclick = () => this.setMode(button.dataset.mode);
    }
    dock.querySelector("#end").onclick = () => this.finishTurn();
    dock.querySelector("#retreat").onclick = () => {
      const n = retreat(state, this.world, [...this.selected]);
      if (!n) this.toast("No friendly province to retreat to.", "bad");
      this.refresh();
    };
    dock.querySelector("#delete").onclick = () => {
      if (!this.selected.size) return this.toast("Select units to delete.");
      removeUnits(state, [...this.selected]);
      this.selected.clear();
      this.refresh();
    };
    dock.querySelector("#logbtn").onclick = () => this.openLog();
  }

  setMode(mode) {
    if (this.mode === mode && mode !== "select") {
      this.mode = "select";
      this.renderDock();
      return;
    }
    this.mode = mode;
    if (mode === "spawn") this.openSpawn();
    else if (mode === "missile") this.openMissile();
    else if (mode === "paint") this.openPaint();
    else {
      this.closeSheet();
      this.toast(mode === "move" ? "Tap a destination." : mode === "strike" ? "Tap a province to strike." : "");
      this.renderDock();
    }
  }

  tap(id) {
    if (!this.state) return;
    const state = this.state;
    if (this.mode === "spawn") {
      const why = canSpawn(state, this.world, this.spawnType, state.player, id);
      if (why) { this.toast(why, "bad"); return; }
      const unit = spawn(state, this.world, { type: this.spawnType, owner: state.player, province: id, level: this.spawnLevel });
      if (unit?.error) { this.toast(unit.error, "bad"); return; }
      this.province = id;
      this.view.selected = id;
      this.selected = new Set([unit.id]);
      this.view.flash(id, unitType(this.spawnType).name);
      this.refresh();
      return;
    }
    if (this.mode === "move") {
      if (!this.selected.size) return this.toast("Select units first.", "bad");
      const result = moveUnits(state, this.world, [...this.selected], id);
      if (!result.moved.length) return this.toast("No route for those units.", "bad");
      this.view.animateMoves(result.moved);
      this.province = result.moved[0].to;
      this.view.selected = this.province;
      this.mode = "select";
      this.refresh();
      return;
    }
    if (this.mode === "strike") {
      const n = queueStrike(state, this.world, [...this.selected], id);
      if (!n) return this.toast("No aircraft in range.", "bad");
      this.view.flash(id, "Strike queued");
      this.mode = "select";
      this.refresh();
      return;
    }
    if (this.mode === "missile") {
      const launcher = [...this.selected][0];
      if (launcher == null) return this.toast("Select a launcher.", "bad");
      const why = queueMissile(state, this.world, launcher, id, this.warhead);
      if (why) return this.toast(why, "bad");
      this.view.flash(id, this.warhead);
      this.mode = "select";
      this.refresh();
      return;
    }
    if (this.mode === "paint") {
      paint(state, this.world, id, state.player);
      this.view.flash(id, "Painted");
      this.province = id;
      this.view.selected = id;
      this.refresh();
      return;
    }
    this.province = id;
    this.view.selected = id;
    this.selected = new Set(unitsAt(state, id).filter((unit) => unit.owner === state.player).map((unit) => unit.id));
    this.refresh();
  }

  openSpawn() {
    const sheet = this.root.querySelector("#sheet");
    sheet.classList.remove("hidden");
    sheet.innerHTML = `<div class="sheethead"><h2>Spawn</h2><button class="iconbtn" id="closesh" type="button">×</button></div>
      <div class="block"><h3>Level</h3><div class="seg" id="levels"></div></div>
      <div class="block"><h3>Category</h3><div class="seg" id="cats"></div></div>
      <div class="block" id="unitlist"></div>
      <p class="logline block">Tap the map to field the selected unit. Spawn anywhere is ${this.state.rules.spawnAnywhere ? "on" : "off"}.</p>`;
    sheet.querySelector("#closesh").onclick = () => { this.closeSheet(); this.renderDock(); };
    const levels = sheet.querySelector("#levels");
    for (let level = 1; level <= 7; level++) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = String(level);
      button.className = level === this.spawnLevel ? "on" : "";
      button.onclick = () => { this.spawnLevel = level; this.openSpawn(); };
      levels.append(button);
    }
    const cats = sheet.querySelector("#cats");
    let category = unitType(this.spawnType).category;
    for (const name of CATEGORIES) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.className = name === category ? "on" : "";
      button.onclick = () => {
        category = name;
        const first = UNITS.find((unit) => unit.category === name);
        this.spawnType = first.id;
        this.openSpawn();
      };
      cats.append(button);
    }
    const list = sheet.querySelector("#unitlist");
    for (const unit of UNITS.filter((item) => item.category === category)) {
      const prof = profile(unit.id, this.spawnLevel, this.state.nations[this.state.player].doctrine, this.state.rules.doctrines);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "unitrow" + (unit.id === this.spawnType ? " on" : "");
      const badge = unit.estimate === "table" ? "wiki" : unit.estimate === "partial" ? "mix" : "est";
      button.innerHTML = `<b>${unit.name}</b><span class="badge ${badge}">${estimateLabel(unit)}</span><br><small>${unit.blurb}</small><br><small>HP ${prof.hp} · soft ${prof.ratings.soft[0]}/${prof.ratings.soft[1]} · hard ${prof.ratings.hard[0]}/${prof.ratings.hard[1]} · range ${prof.rangeHops}</small>`;
      button.onclick = () => { this.spawnType = unit.id; this.openSpawn(); this.toast("Tap a province to spawn."); };
      list.append(button);
    }
  }

  openMissile() {
    const sheet = this.root.querySelector("#sheet");
    sheet.classList.remove("hidden");
    const locked = !nukeAllowed(this.state);
    sheet.innerHTML = `<div class="sheethead"><h2>Warhead</h2><button class="iconbtn" id="closesh" type="button">×</button></div>
      <div class="block"><p class="logline">DEFCON ${defcon(this.state.escalation)}. ${locked ? "Nuclear release is locked until DEFCON 2." : "Nuclear release is authorised."} Cruise missiles track a province. Ballistic missiles and ICBMs hit the centre.</p><div class="seg" id="heads"></div></div>`;
    sheet.querySelector("#closesh").onclick = () => { this.closeSheet(); this.renderDock(); };
    const heads = sheet.querySelector("#heads");
    for (const [id, info] of Object.entries(WARHEADS)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = id === this.warhead ? "on" : "";
      button.innerHTML = `<b>${info.name}</b>`;
      button.onclick = () => { this.warhead = id; this.openMissile(); this.toast("Tap a target province."); };
      heads.append(button);
    }
  }

  openPaint() {
    this.toast("Tap provinces to claim them for you.");
    this.renderDock();
  }

  openLog() {
    const sheet = this.root.querySelector("#sheet");
    sheet.classList.remove("hidden");
    sheet.classList.add("tall");
    const lines = this.state.log.slice(0, 24).map((line) => `<p class="logline">${line.turn ? "T" + line.turn + " · " : ""}${line.text}</p>`).join("");
    sheet.innerHTML = `<div class="sheethead"><h2>Battle log</h2><button class="iconbtn" id="closesh" type="button">×</button></div><div class="block">${lines || "<p>No events yet.</p>"}</div>`;
    sheet.querySelector("#closesh").onclick = () => this.closeSheet();
  }

  openTools() {
    if (!this.state) return;
    const state = this.state;
    const sheet = this.root.querySelector("#sheet");
    sheet.classList.remove("hidden");
    sheet.classList.add("tall");
    const rules = state.rules;
    sheet.innerHTML = `
      <div class="sheethead"><h2>Sandbox</h2><button class="iconbtn" id="closesh" type="button">×</button></div>
      <div class="block"><h3>Time</h3>
        <div class="seg" id="autos"></div>
        <div class="seg" style="margin-top:8px">
          <button type="button" id="step">Step one turn</button>
          <button type="button" id="rw">Rewind</button>
          <button type="button" id="ff">Redo</button>
        </div>
      </div>
      <div class="block"><h3>Movement</h3><div class="seg" id="movseg"></div></div>
      <div class="block"><h3>Map overlay</h3><div class="seg" id="over"></div></div>
      <div class="block" id="toggles"></div>
      <div class="block"><h3>This nation</h3>
        <div class="seg">
          <select class="field" id="who"></select>
        </div>
        <div class="seg">
          <select class="field" id="pers"></select>
          <select class="field" id="diff"></select>
          <button type="button" id="switch">Command</button>
        </div>
      </div>
      <div class="block"><h3>Diplomacy</h3><input class="field" id="dipfind" placeholder="Find a nation"><div id="diplist"></div></div>
      <div class="block"><h3>Objective</h3>
        <p class="logline">When a province falls, add victory points. Optional.</p>
        <input class="field" id="objname" placeholder="Province name">
        <input class="field" id="objpts" type="number" value="10">
        <button class="wide" id="objadd" type="button">Add objective</button>
      </div>
      <div class="block"><h3>Briefing</h3><textarea class="field" id="brief" rows="3"></textarea></div>
      <div class="block"><h3>Save</h3>
        <input class="field" id="slotname" placeholder="Slot name" value="sandbox">
        <div class="seg">
          <button type="button" id="save">Save</button>
          <button type="button" id="slots">Load slot</button>
          <button type="button" id="export">Export</button>
          <button type="button" id="import">Import</button>
        </div>
        <div id="slotlist"></div>
      </div>`;
    sheet.querySelector("#closesh").onclick = () => this.closeSheet();
    const autos = sheet.querySelector("#autos");
    for (const [id, label] of [["paused", "Pause"], ["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.className = state.auto === id ? "on" : "";
      button.onclick = () => { state.auto = id; this.schedule(); this.openTools(); };
      autos.append(button);
    }
    sheet.querySelector("#step").onclick = () => this.finishTurn();
    sheet.querySelector("#rw").onclick = () => this.doRewind();
    sheet.querySelector("#ff").onclick = () => { if (redo(state)) { this.toast("Forward."); this.refresh(); } };
    const movseg = sheet.querySelector("#movseg");
    for (const id of ["instant", "fast", "classic"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = id[0].toUpperCase() + id.slice(1);
      button.className = state.movement === id ? "on" : "";
      button.onclick = () => { state.movement = id; this.openTools(); };
      movseg.append(button);
    }
    const over = sheet.querySelector("#over");
    for (const [id, label] of [["none", "Clean"], ["supply", "Supply"], ["air", "Air cover"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.className = this.view.overlay === id ? "on" : "";
      button.onclick = () => { this.view.overlay = id; this.view.fogKey = ""; this.refresh(); this.openTools(); };
      over.append(button);
    }
    const toggles = sheet.querySelector("#toggles");
    const rows = [
      ["fog", "Fog of war"],
      ["spawnAnywhere", "Spawn anywhere"],
      ["stacking", "Stacking penalty"],
      ["nukesFree", "Nukes free of DEFCON"],
      ["fallout", "Nuclear fallout blocks provinces"],
      ["doctrines", "Doctrine bonuses"],
    ];
    for (const [key, label] of rows) {
      const row = document.createElement("label");
      row.className = "toggle";
      row.innerHTML = `<span>${label}</span><input type="checkbox" ${rules[key] ? "checked" : ""}>`;
      row.querySelector("input").onchange = (event) => { rules[key] = event.target.checked; state.rev++; this.refresh(); };
      toggles.append(row);
    }
    const capRow = document.createElement("label");
    capRow.className = "toggle";
    capRow.innerHTML = `<span>Army cap (0 is off)</span><input class="field" id="cap" type="number" min="0" value="${rules.armyCap}" style="width:88px">`;
    toggles.append(capRow);
    capRow.querySelector("input").onchange = (event) => { rules.armyCap = Math.max(0, Number(event.target.value) || 0); };
    const slotRow = document.createElement("label");
    slotRow.className = "toggle";
    slotRow.innerHTML = `<span>Reinforcements per turn (0 is off)</span><input class="field" id="slots" type="number" min="0" value="${rules.slots}" style="width:88px">`;
    toggles.append(slotRow);
    slotRow.querySelector("input").onchange = (event) => { rules.slots = Math.max(0, Number(event.target.value) || 0); };

    const who = sheet.querySelector("#who");
    for (const nation of this.world.nations) {
      const option = document.createElement("option");
      option.value = nation.id;
      option.textContent = nation.name;
      if (nation.id === state.player) option.selected = true;
      who.append(option);
    }
    const fillMind = () => {
      const mind = state.nations[who.value];
      pers.innerHTML = "";
      diff.innerHTML = "";
      for (const name of PERSONALITIES) {
        const option = document.createElement("option");
        option.value = name; option.textContent = name; option.selected = mind.personality === name;
        pers.append(option);
      }
      for (const name of DIFFICULTIES) {
        const option = document.createElement("option");
        option.value = name; option.textContent = name; option.selected = mind.difficulty === name;
        diff.append(option);
      }
    };
    const pers = sheet.querySelector("#pers");
    const diff = sheet.querySelector("#diff");
    who.onchange = fillMind;
    fillMind();
    pers.onchange = () => { state.nations[who.value].personality = pers.value; };
    diff.onchange = () => { state.nations[who.value].difficulty = diff.value; };
    sheet.querySelector("#switch").onclick = () => {
      state.player = who.value;
      state.nations[who.value].ai = false;
      this.view.focusNation(state.player, state);
      this.refresh();
      this.toast(`Now commanding ${nationName(this.world, state.player)}.`);
    };
    const dip = sheet.querySelector("#diplist");
    const renderDip = (query) => {
      dip.innerHTML = "";
      const q = query.trim().toLowerCase();
      for (const nation of this.world.nations) {
        if (nation.id === state.player) continue;
        if (q && !nation.name.toLowerCase().includes(q)) continue;
        if (!q && dip.childElementCount > 18) break;
        const rel = relation(state, state.player, nation.id);
        const row = document.createElement("div");
        row.className = "dip";
        row.innerHTML = `<span>${nation.name}</span>`;
        for (const value of ["neutral", "ally", "war"]) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = value;
          button.className = rel === value ? "on" : "";
          button.onclick = () => { setRelation(state, state.player, nation.id, value); renderDip(sheet.querySelector("#dipfind").value); this.refresh(); };
          row.append(button);
        }
        dip.append(row);
      }
    };
    sheet.querySelector("#dipfind").oninput = (event) => renderDip(event.target.value);
    renderDip("");
    sheet.querySelector("#brief").value = state.briefing;
    sheet.querySelector("#brief").onchange = (event) => { state.briefing = event.target.value; };
    sheet.querySelector("#objadd").onclick = () => {
      const name = sheet.querySelector("#objname").value.trim().toLowerCase();
      const province = this.world.provinces.find((item) => !item.sea && item.name.toLowerCase() === name);
      if (!province) return this.toast("No province with that exact name.", "bad");
      const amount = Number(sheet.querySelector("#objpts").value) || 10;
      state.events.push({ trigger: { type: "capture", province: province.id, by: state.player }, action: { type: "vp", nation: state.player, amount }, text: `${province.name} captured: +${amount} points.` });
      this.toast("Objective added.");
    };
    sheet.querySelector("#save").onclick = async () => {
      const name = sheet.querySelector("#slotname").value.trim() || "sandbox";
      await saveSlot(name, exportState(state));
      this.toast(`Saved “${name}”.`, "good");
    };
    sheet.querySelector("#slots").onclick = () => this.showSlots(sheet.querySelector("#slotlist"));
    sheet.querySelector("#export").onclick = () => downloadScenario(exportState(state), "high-command-scenario.json");
    sheet.querySelector("#import").onclick = () => this.root.querySelector("#load").click();
  }

  async showSlots(host) {
    const names = await listSlots();
    host.innerHTML = "";
    if (!names.length) host.innerHTML = `<p class="logline">No saved slots yet.</p>`;
    for (const name of names) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "unitrow";
      button.textContent = name;
      button.onclick = async () => {
        const data = await loadSlot(name);
        if (!data) return;
        importState(this.state, data);
        this.view.baseRev = -1;
        this.view.fogKey = "";
        this.refresh();
        this.toast(`Loaded “${name}”.`, "good");
      };
      host.append(button);
    }
  }

  readFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file || !this.state) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importState(this.state, JSON.parse(String(reader.result)));
        this.view.baseRev = -1;
        this.view.fogKey = "";
        this.refresh();
        this.toast("Scenario imported.", "good");
      } catch (error) {
        this.toast(error.message || "Could not read that file.", "bad");
      }
    };
    reader.readAsText(file);
  }

  closeSheet() {
    const sheet = this.root.querySelector("#sheet");
    sheet.classList.add("hidden");
    sheet.classList.remove("tall");
  }

  finishTurn() {
    if (!this.state) return;
    const before = this.state.log.length;
    endTurn(this.state, this.world, aiTurn);
    this.schedule();
    this.refresh();
    const fresh = this.state.log.slice(0, Math.min(3, this.state.log.length - before + 3));
    if (fresh[1]) this.toast(fresh[1].text, fresh[1].kind === "bad" ? "bad" : fresh[1].kind === "good" ? "good" : "");
    const battle = this.state.log.find((line) => line.turn === this.state.turn - 1 && /Battle at|captured|missile|struck/.test(line.text));
    if (battle) {
      const province = this.world.provinces.find((item) => battle.text.includes(item.name));
      if (province) this.view.flash(province.id, battle.text.slice(0, 28));
    }
  }

  doRewind() {
    if (!this.state) return;
    if (!rewind(this.state)) return this.toast("Nothing to rewind.");
    this.view.baseRev = -1;
    this.view.fogKey = "";
    this.refresh();
    this.toast(`Rewound to turn ${this.state.turn}.`);
  }

  schedule() {
    clearTimeout(this.timer);
    if (!this.state || this.state.auto === "paused") return;
    const ms = this.state.auto === "slow" ? 4200 : this.state.auto === "fast" ? 800 : 2000;
    this.timer = setTimeout(() => this.finishTurn(), ms);
  }

  toast(text, kind) {
    if (!text) return;
    const host = this.root.querySelector("#toast");
    const node = document.createElement("div");
    node.className = "toast " + (kind || "");
    node.textContent = text;
    host.append(node);
    setTimeout(() => node.remove(), 2400);
  }
}

export { armyCount };
