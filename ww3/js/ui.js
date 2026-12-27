/** Conflict-style HUD for the 3D sandbox. */
import { DOCTRINES, UNITS, estimateLabel, profile, unitType } from "./units.js";
import { RESEARCH, RESEARCH_TABS } from "./research.js";
import { aiTurn } from "./ai.js";
import { downloadScenario, listSlots, loadSlot, saveSlot } from "./save.js";
import {
  abortOffer, advanceHours, BUILDINGS, gameClock, gameDay, initPlay, mobilize, postOffer,
  queueBuilding, queueResearch, RESOURCES, topOffers, unitUnlocked, unlockedLevel,
} from "./economy.js";
import {
  atWar, createGame, defcon, endTurn, exportState, importState, moveUnits, nationName,
  paint, queueMissile, queueStrike, relation, retreat, setRelation, spawn, unitsAt,
  victoryPoints, worldVictory, rewind,
} from "./sim.js";
import { nationColor } from "./world3d.js";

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
    this.pick = null;
    this.doctrine = "western";
    this.mode = "sandbox";
    this.province = null;
    this.selected = new Set();
    this.order = "select";
    this.panel = null;
    this.last = performance.now();
    this.hourAcc = 0;
    this.researchTab = "infantry";
    this.marketTab = "top";
  }

  bind() {
    this.preview();
    this.renderTitle();
    this.view.onSelect = (id) => this.tap(id);
    this.view.onFrame = () => this.frame();
    this.root.querySelector("#load").onchange = (e) => this.readFile(e);
    addEventListener("resize", () => this.view.resize());
  }

  renderTitle() {
    const title = this.root.querySelector("#title");
    const nations = this.world.nations;
    title.innerHTML = `<div class="mast"><p class="kicker">World War 3</p><h1>High Command</h1>
      <p class="lede">A real-time world war on a tall Mercator map. Sandbox keeps infinite resources, instant building and the full roster. Conflict rules add research points, mobilization and the market.</p></div>
      <div class="choices" id="modes"></div>
      <input id="find" placeholder="Search nations" aria-label="Search nations">
      <div class="nationgrid" id="nations"></div>
      <div class="choices" id="doctrines"></div>
      <button id="start" type="button" disabled>Choose a nation</button>`;
    const modes = title.querySelector("#modes");
    for (const [id, name, text] of [["sandbox", "Sandbox", "Infinite resources, instant build, full roster."], ["conflict", "Conflict rules", "Research points, buildings, mobilization and trade."]]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choice" + (this.mode === id ? " on" : "");
      b.innerHTML = `<b>${name}</b><small>${text}</small>`;
      b.onclick = () => { this.mode = id; this.renderTitle(); };
      modes.append(b);
    }
    const grid = title.querySelector("#nations");
    for (const nation of nations) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "nation" + (this.pick === nation.id ? " on" : "");
      b.dataset.iso = nation.id;
      b.innerHTML = `<b>${nation.name}</b><small>${nation.capitalName}</small>`;
      b.onclick = () => { this.pick = nation.id; this.renderTitle(); };
      grid.append(b);
    }
    const docs = title.querySelector("#doctrines");
    for (const [id, info] of Object.entries(DOCTRINES)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choice" + (this.doctrine === id ? " on" : "");
      b.innerHTML = `<b>${info.name}</b><small>${info.text}</small>`;
      b.onclick = () => { this.doctrine = id; this.renderTitle(); };
      docs.append(b);
    }
    title.querySelector("#find").oninput = (e) => {
      const q = e.target.value.trim().toLowerCase();
      for (const b of grid.children) b.classList.toggle("hidden", q && !b.textContent.toLowerCase().includes(q));
    };
    const start = title.querySelector("#start");
    if (this.pick) {
      start.disabled = false;
      start.textContent = "Take command of " + nationName(this.world, this.pick);
    }
    start.onclick = () => this.start();
  }

  preview() {
    const owners = {};
    for (const province of this.world.provinces) owners[province.id] = province.sea ? "" : province.iso;
    const fake = { owners, rev: 1, player: "", rules: { fog: false }, units: [], nations: {}, fallout: {}, relations: {} };
    this.view.sync(fake);
    this.view.dist = 980;
    this.view.target.set(520, 0, 340);
  }

  start() {
    if (!this.pick) return;
    this.state = createGame(this.world, { player: this.pick, doctrine: this.doctrine, movement: this.mode === "sandbox" ? "instant" : "classic", mode: this.mode });
    initPlay(this.state, this.world, this.mode);
    this.province = this.world.nations.find((n) => n.id === this.pick).capital;
    this.view.selected = this.province;
    this.root.querySelector("#title").classList.add("hidden");
    this.root.querySelector("#hud").classList.remove("hidden");
    this.view.resize();
    this.view.texRev = -1;
    this.view.focusNation(this.pick, this.state);
    this.refresh();
    this.toast(this.mode === "sandbox" ? "Sandbox is live. The clock runs until you pause." : "Conflict rules are live. Research units, then mobilize.");
  }

  frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.state && !this.state.paused) {
      const hours = dt * (this.state.speed || 1) / 20;
      this.state.minutes += hours * 60;
      this.hourAcc += hours;
      if (this.hourAcc >= 1) {
        const steps = Math.min(3, Math.floor(this.hourAcc));
        this.hourAcc -= steps;
        for (let i = 0; i < steps; i++) {
          advanceHours(this.state, this.world, 1);
          endTurn(this.state, this.world, aiTurn);
        }
        this.view.texRev = -1;
        this.refresh();
      } else if (Math.floor(now / 500) !== this.clockTick) {
        this.clockTick = Math.floor(now / 500);
        this.paintClock();
      }
    }
    this.placeLabels();
  }

  paintClock() {
    const day = this.root.querySelector("#day");
    if (day && this.state) day.textContent = `DAY ${gameDay(this.state)}  ${gameClock(this.state)}`;
  }

  refresh() {
    if (!this.state) return;
    this.view.selected = this.province;
    this.view.sync(this.state);
    this.renderHud();
    this.placeLabels();
  }

  placeLabels() {
    const host = this.root.querySelector("#labels");
    if (!this.state || !this.view.labels) return;
    const bits = [];
    for (const label of this.view.labels) {
      const [x, y, ok] = this.view.screenOf(label.lon, label.lat);
      if (!ok || x < -40 || y < -20 || x > this.view.cssW + 40 || y > this.view.cssH + 20) continue;
      bits.push(`<div class="lbl ${label.kind}" style="left:${x}px;top:${y}px">${label.text}</div>`);
    }
    host.innerHTML = bits.join("");
  }

  renderHud() {
    const state = this.state;
    const hud = this.root.querySelector("#hud");
    const nation = nationName(this.world, state.player);
    const vp = victoryPoints(state, this.world, state.player);
    const need = Math.round(worldVictory(this.world) * 0.4);
    const stock = state.stock[state.player];
    const income = state.income[state.player] || {};
    const province = this.world.provinces[this.province];
    hud.innerHTML = `
      <div class="panel profile">
        <div class="who"><i class="flag" style="background:${nationColor(state.player)}"></i>
          <div><b>${nation.toUpperCase()}</b><small id="day">DAY ${gameDay(state)} ${gameClock(state)}</small></div></div>
        <div class="vpbar"><i style="width:${Math.min(100, 100 * vp / Math.max(1, need))}%"></i></div>
        <small>${vp} / ${need} VP · DEFCON ${defcon(state.escalation)} · ${state.mode}</small>
        <div class="iconrow">
          <button data-panel="news" type="button">News</button>
          <button data-panel="research" type="button">Research</button>
          <button data-panel="diplo" type="button">Diplomacy</button>
          <button data-panel="coalition" type="button">Coalition</button>
          <button data-panel="events" type="button">Events</button>
        </div>
      </div>
      <div class="panel resources" id="resbar"></div>
      <button class="panel market-handle" id="marketbtn" type="button">Show market</button>
      <button class="advisor" id="advisor" type="button" title="Advisor"><span>ADV</span></button>
      <div class="lefttabs">
        <button data-panel="intel" type="button">Intel</button>
        <button data-panel="chat" type="button">Chat</button>
      </div>
      <div class="side">
        <button id="pause" type="button">${state.paused ? "Play" : "Pause"}</button>
        <div class="speedbox" role="group" aria-label="Game speed">
          <span>Speed</span>
          <button data-speed="1" type="button" class="${state.speed === 1 ? "on" : ""}">1x</button>
          <button data-speed="2" type="button" class="${state.speed === 2 ? "on" : ""}">2x</button>
          <button data-speed="4" type="button" class="${state.speed === 4 ? "on" : ""}">4x</button>
        </div>
        <button data-panel="cities" type="button">Cities</button>
        <button data-panel="save" type="button">Save</button>
      </div>
      <div class="zoom">
        <button id="zin" type="button">+</button>
        <button id="zout" type="button">−</button>
        <button id="zhome" type="button">⌖</button>
        <button data-overlay="terrain" type="button">Terrain</button>
        <button data-overlay="political" type="button">Political</button>
      </div>
      <div class="panel armybar" id="armybar"></div>`;
    const bar = hud.querySelector("#resbar");
    for (const key of RESOURCES) {
      const cell = document.createElement("div");
      cell.className = "res";
      const delta = Math.round(income[key] || 0);
      cell.innerHTML = `<small>${key}</small><b>${Math.round(stock[key] || 0)}</b><small>${delta >= 0 ? "▲" : "▼"} ${delta}/d</small>`;
      bar.append(cell);
    }
    this.renderArmy(hud.querySelector("#armybar"), province);
    for (const b of hud.querySelectorAll("[data-panel]")) b.onclick = () => this.open(b.dataset.panel);
    hud.querySelector("#marketbtn").onclick = () => this.open("market");
    hud.querySelector("#advisor").onclick = () => this.toast("Advisor: hold cities, keep supply, and do not stack past the penalty.");
    hud.querySelector("#pause").onclick = () => { state.paused = !state.paused; this.refresh(); };
    for (const b of hud.querySelectorAll("[data-speed]")) b.onclick = () => {
      state.speed = Number(b.dataset.speed);
      state.paused = false;
      this.refresh();
      this.toast(`Speed ${state.speed}x`);
    };
    hud.querySelector("#zin").onclick = () => this.view.zoomBy(0.82);
    hud.querySelector("#zout").onclick = () => this.view.zoomBy(1.18);
    hud.querySelector("#zhome").onclick = () => this.view.focusNation(state.player, state);
    for (const b of hud.querySelectorAll("[data-overlay]")) b.onclick = () => this.view.setOverlay(b.dataset.overlay);
  }

  renderArmy(host, province) {
    const state = this.state;
    const stack = province ? unitsAt(state, province.id) : [];
    const owner = province && !province.sea ? nationName(this.world, state.owners[province.id]) : "Sea";
    host.innerHTML = `<div class="cmds">
        <button data-order="move" type="button">Move</button>
        <button data-order="attack" type="button">Attack</button>
        <button data-order="assault" type="button">Air Assault</button>
        <button data-order="fire" type="button">Fire Control</button>
        <button id="split" type="button">Split</button>
        <button data-order="spawn" type="button">Mobilize</button>
        <button id="retreat" type="button">Retreat</button>
      </div>
      <div><b>${province ? province.name : "No province"}</b> · ${owner} · ${province ? province.t : ""} ${province?.cityName ? "· " + province.cityName : ""}</div>
      <div class="chips" id="chips"></div>`;
    const chips = host.querySelector("#chips");
    for (const unit of stack) {
      const type = unitType(unit.type);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (this.selected.has(unit.id) ? " on" : "");
      b.innerHTML = `<b>${type.name}</b><small>${nationName(this.world, unit.owner)} · L${unit.level} · ${Math.ceil(unit.hp)} hp</small>`;
      b.onclick = () => { if (this.selected.has(unit.id)) this.selected.delete(unit.id); else this.selected.add(unit.id); this.refresh(); };
      chips.append(b);
    }
    for (const b of host.querySelectorAll("[data-order]")) b.onclick = () => this.setOrder(b.dataset.order);
    host.querySelector("#split").onclick = () => this.split();
    host.querySelector("#retreat").onclick = () => { retreat(state, this.world, [...this.selected]); this.refresh(); };
  }

  setOrder(order) {
    this.order = order;
    if (order === "spawn") this.open("mobilize");
    else this.toast(order === "move" ? "Tap a destination." : order === "attack" ? "Tap the province to attack." : order === "assault" ? "Tap a province for air assault." : "Tap a target for fire control.");
  }

  tap(id) {
    if (!this.state) return;
    const state = this.state;
    if (this.order === "move" || this.order === "attack" || this.order === "assault") {
      const ids = [...this.selected].filter((uid) => {
        const unit = state.units.find((u) => u.id === uid);
        if (!unit) return false;
        if (this.order === "assault") return !!unitType(unit.type).airAssault || unitType(unit.type).domain === "heli";
        return true;
      });
      const result = moveUnits(state, this.world, ids, id);
      if (!result.moved.length) this.toast("No route.", "bad");
      this.order = "select";
      this.province = id;
      this.refresh();
      return;
    }
    if (this.order === "fire") {
      const ids = [...this.selected];
      const struck = queueStrike(state, this.world, ids, id);
      if (!struck) {
        const launcher = ids.map((uid) => state.units.find((u) => u.id === uid)).find((u) => u && unitType(u.type).missile);
        if (launcher) {
          const why = queueMissile(state, this.world, launcher.id, id, "conventional");
          if (why) this.toast(why, "bad");
        } else this.toast("Nothing in range to fire.", "bad");
      }
      this.view.burst(id, "strike");
      this.order = "select";
      this.refresh();
      return;
    }
    if (this.order === "paint") {
      paint(state, this.world, id, state.player);
      this.refresh();
      return;
    }
    this.province = id;
    this.view.selected = id;
    this.selected = new Set(unitsAt(state, id).filter((u) => u.owner === state.player).map((u) => u.id));
    this.refresh();
  }

  split() {
    const ids = [...this.selected];
    if (ids.length < 2) return this.toast("Select at least two units to split.");
    this.selected = new Set(ids.slice(0, Math.ceil(ids.length / 2)));
    this.toast("Split the stack. The first half stays selected.");
    this.refresh();
  }

  open(name) {
    this.panel = name;
    const modal = this.root.querySelector("#modal");
    modal.classList.remove("hidden");
    if (name === "research") return this.renderResearch(modal);
    if (name === "market") return this.renderMarket(modal);
    if (name === "cities") return this.renderCities(modal);
    if (name === "mobilize") return this.renderMobilize(modal);
    if (name === "diplo") return this.renderDiplo(modal);
    if (name === "news") return this.renderNews(modal);
    if (name === "events") return this.renderEvents(modal);
    if (name === "coalition") return this.renderCoalition(modal);
    if (name === "intel") return this.simple(modal, "Intel", "Agents can be posted to a province. Missions are listed in Events when a stack is revealed. Full sabotage missions are not in this build.");
    if (name === "chat") return this.simple(modal, "Chat", "Local command channel. Messages stay on this device.");
    if (name === "save") return this.renderSave(modal);
  }

  shell(modal, title, body) {
    modal.innerHTML = `<div class="panel sheet"><div class="sheethead"><h2>${title}</h2><button type="button" id="closem">Close</button></div>${body}</div>`;
    modal.querySelector("#closem").onclick = () => modal.classList.add("hidden");
  }

  simple(modal, title, text) { this.shell(modal, title, `<p class="lede">${text}</p>`); }

  renderResearch(modal) {
    const state = this.state;
    const doctrine = state.nations[state.player].doctrine;
    const tabs = RESEARCH_TABS.map((tab) => `<button type="button" data-tab="${tab}" class="${tab === this.researchTab ? "on" : ""}">${tab}</button>`).join("");
    const rows = RESEARCH.filter((line) => line.tab === this.researchTab).map((line) => {
      const unit = unitType(line.id);
      if (!unit) return "";
      const have = state.unlocked[state.player][line.id] || 0;
      const costs = line.tiers[doctrine];
      const diamonds = costs.map((cost, i) => `<i class="diamond ${i < have ? "on" : i === have ? "next" : ""}" title="${cost} points"></i>`).join("");
      return `<div class="research-row"><div class="portrait">${unit.category.slice(0, 3)}</div><div><b>${unit.name}</b><div class="diamonds">${diamonds}</div><small>${estimateLabel(unit)} · tier ${have}/${costs.length}</small></div><button type="button" data-res="${line.id}">Research</button></div>`;
    }).join("");
    const queue = (state.researchQueue[state.player] || []).map((job) => `${unitType(job.id)?.name} tier ${job.tier} · ${Math.ceil(job.left)} h`).join("<br>") || "Queue empty";
    this.shell(modal, `Research | ${DOCTRINES[doctrine].name}`, `<p>Research points: <b>${Math.floor(state.researchPoints[state.player])}</b>. Unlocks spend points. ${state.mode === "sandbox" ? "Sandbox already unlocks the roster; research still raises tiers." : ""}</p><div class="tabs">${tabs}</div>${rows}<h3>Research queue</h3><p>${queue}</p>`);
    for (const b of modal.querySelectorAll("[data-tab]")) b.onclick = () => { this.researchTab = b.dataset.tab; this.renderResearch(modal); };
    for (const b of modal.querySelectorAll("[data-res]")) b.onclick = () => {
      const why = queueResearch(state, state.player, b.dataset.res);
      if (why) this.toast(why, "bad");
      this.renderResearch(modal);
      this.view.texRev = -1;
    };
  }

  renderMarket(modal) {
    const state = this.state;
    const tabs = ["top", "all", "mine"].map((tab) => `<button type="button" data-mt="${tab}" class="${this.marketTab === tab ? "on" : ""}">${tab === "top" ? "Top Offers" : tab === "all" ? "All Offers" : "My Trades"}</button>`).join("");
    let rows = "";
    if (this.marketTab === "mine") {
      rows = state.market.offers.filter((o) => o.owner === state.player).map((o) => `<tr><td>${o.side}</td><td>${o.resource}</td><td>${o.amount}</td><td>${o.price}</td><td><button data-abort="${o.id}" type="button">Abort</button></td></tr>`).join("");
      rows += state.market.trades.slice(0, 8).map((t) => `<tr><td>trade</td><td>${t.resource}</td><td>${t.amount}</td><td>${t.price}</td><td>${t.buyer} ← ${t.seller}</td></tr>`).join("");
    } else {
      const list = this.marketTab === "top" ? [...topOffers(state, "sell"), ...topOffers(state, "buy")] : state.market.offers;
      rows = list.map((o) => `<tr><td>${o.side}</td><td>${o.resource}</td><td>${o.amount}</td><td>${o.price}</td><td>${o.owner}</td></tr>`).join("");
    }
    this.shell(modal, "Market", `<div class="tabs">${tabs}</div>
      <table><thead><tr><th>Side</th><th>Resource</th><th>Amount</th><th>Price</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <p>Your price. A sale goes to the highest bidder.</p>
      <div class="tabs"><select id="mres">${RESOURCES.map((r) => `<option>${r}</option>`).join("")}</select>
      <input id="mamt" class="field" type="number" value="100"><input id="mprice" class="field" type="number" value="1.5" step="0.1">
      <button id="buyoff" type="button">Add buy offer</button><button id="selloff" type="button">Add sell offer</button></div>`);
    for (const b of modal.querySelectorAll("[data-mt]")) b.onclick = () => { this.marketTab = b.dataset.mt; this.renderMarket(modal); };
    for (const b of modal.querySelectorAll("[data-abort]")) b.onclick = () => { abortOffer(state, state.player, Number(b.dataset.abort)); this.renderMarket(modal); };
    const post = (side) => {
      const why = postOffer(state, state.player, side, modal.querySelector("#mres").value, Number(modal.querySelector("#mamt").value), Number(modal.querySelector("#mprice").value));
      if (why) this.toast(why, "bad");
      this.renderMarket(modal);
    };
    modal.querySelector("#buyoff").onclick = () => post("buy");
    modal.querySelector("#selloff").onclick = () => post("sell");
  }

  renderCities(modal) {
    const state = this.state;
    const cities = this.world.provinces.filter((p) => !p.sea && state.owners[p.id] === state.player && (p.city || p.cap));
    const rows = cities.map((p) => {
      const b = state.buildings[p.id] || {};
      return `<tr><td>${p.vp}</td><td>${p.cityName || p.name}</td><td>${p.vp}</td><td>Army ${b.armyBase || 0} · Air ${b.airBase || 0} · Naval ${b.navalBase || 0}</td><td><button data-city="${p.id}" type="button">Open</button></td></tr>`;
    }).join("");
    const queue = state.buildQueue.filter((j) => j.owner === state.player).map((j) => `${BUILDINGS[j.key].name} · ${Math.ceil(j.left)} h`).join("<br>") || "Build queue empty";
    const mob = state.mobilizeQueue.filter((j) => j.owner === state.player).map((j) => `${unitType(j.typeId).name} · ${Math.ceil(j.left)} h`).join("<br>") || "No mobilization";
    this.shell(modal, "Administration", `<div class="tabs"><button class="on" type="button">City List</button></div>
      <table><thead><tr><th>VP</th><th>City</th><th>Pop</th><th>Buildings</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Build queue</h3><p>${queue}</p><h3>Mobilization</h3><p>${mob}</p>
      <div class="tabs">${Object.keys(BUILDINGS).map((key) => `<button type="button" data-build="${key}">${BUILDINGS[key].name}</button>`).join("")}</div>`);
    for (const b of modal.querySelectorAll("[data-city]")) b.onclick = () => { this.province = Number(b.dataset.city); this.view.focusProvince(this.province); modal.classList.add("hidden"); this.refresh(); };
    for (const b of modal.querySelectorAll("[data-build]")) b.onclick = () => {
      const why = queueBuilding(state, this.world, state.player, this.province, b.dataset.build);
      if (why) this.toast(why, "bad");
      else this.toast("Construction queued.");
      this.renderCities(modal);
    };
  }

  renderMobilize(modal) {
    const state = this.state;
    const rows = UNITS.filter((unit) => unitUnlocked(state, state.player, unit.id)).map((unit) => {
      const level = Math.min(7, unlockedLevel(state, state.player, unit.id) || 1);
      const prof = profile(unit.id, Math.max(1, level), state.nations[state.player].doctrine, state.rules.doctrines);
      return `<button class="unitrow" type="button" data-unit="${unit.id}"><b>${unit.name}</b> <small>${unit.category} · HP ${prof.hp} · ${estimateLabel(unit)}</small></button>`;
    }).join("");
    this.shell(modal, "Mobilize", `<p>Units appear in the selected province. Sandbox is instant. Conflict rules take a few hours.</p>${rows}`);
    for (const b of modal.querySelectorAll("[data-unit]")) b.onclick = () => {
      const level = Math.max(1, unlockedLevel(state, state.player, b.dataset.unit) || 1);
      const why = mobilize(state, this.world, state.player, this.province, b.dataset.unit, Math.min(level, 7));
      if (why) this.toast(why, "bad");
      else this.toast("Mobilized " + unitType(b.dataset.unit).name);
      this.view.texRev = -1;
      this.refresh();
    };
  }

  renderDiplo(modal) {
    const state = this.state;
    const rows = this.world.nations.filter((n) => n.id !== state.player).slice(0, 40).map((n) => {
      const rel = relation(state, state.player, n.id);
      return `<tr><td>${n.name}</td><td>${rel}</td><td><button data-rel="${n.id}" data-to="ally" type="button">Ally</button> <button data-rel="${n.id}" data-to="war" type="button">War</button> <button data-rel="${n.id}" data-to="neutral" type="button">Peace</button></td></tr>`;
    }).join("");
    this.shell(modal, "Diplomacy", `<table>${rows}</table><p>Right of Way and Shared Intelligence use the ally standing in this build.</p>`);
    for (const b of modal.querySelectorAll("[data-rel]")) b.onclick = () => { setRelation(state, state.player, b.dataset.rel, b.dataset.to); this.renderDiplo(modal); this.view.texRev = -1; };
  }

  renderNews(modal) {
    const lines = this.state.log.slice(0, 16).map((line) => `<p>${line.text}</p>`).join("");
    const rank = this.world.nations.map((n) => ({ n, vp: victoryPoints(this.state, this.world, n.id) })).sort((a, b) => b.vp - a.vp).slice(0, 8)
      .map((row, i) => `<tr><td>${i + 1}</td><td>${row.n.name}</td><td>${row.vp}</td></tr>`).join("");
    this.shell(modal, "News", `${lines}<h3>Index of Nations</h3><table>${rank}</table>`);
  }

  renderEvents(modal) {
    const lines = this.state.log.slice(0, 24).map((line) => `<p>Day ${gameDay(this.state)} · ${line.text}</p>`).join("");
    this.shell(modal, "Events", lines || "<p>No events yet.</p>");
  }

  renderCoalition(modal) {
    const allies = this.world.nations.filter((n) => relation(this.state, this.state.player, n.id) === "ally");
    this.shell(modal, "Coalition", `<p>Allies share vision and right of way.</p>${allies.map((n) => `<p>${n.name}</p>`).join("") || "<p>No allies yet. Use Diplomacy.</p>"}`);
  }

  renderSave(modal) {
    this.shell(modal, "Save", `<input id="slot" class="field" value="campaign"><div class="tabs">
      <button id="dosave" type="button">Save</button><button id="doslots" type="button">Load</button>
      <button id="export" type="button">Export</button><button id="import" type="button">Import</button>
      <button id="paintbtn" type="button">Paint territory</button><button id="rewind" type="button">Rewind hour</button></div><div id="slots"></div>`);
    modal.querySelector("#dosave").onclick = async () => { await saveSlot(modal.querySelector("#slot").value || "campaign", exportState(this.state)); this.toast("Saved."); };
    modal.querySelector("#doslots").onclick = async () => {
      const names = await listSlots();
      modal.querySelector("#slots").innerHTML = names.map((n) => `<button type="button" data-slot="${n}">${n}</button>`).join("");
      for (const b of modal.querySelectorAll("[data-slot]")) b.onclick = async () => {
        const data = await loadSlot(b.dataset.slot);
        if (!data) return;
        importState(this.state, data);
        this.view.texRev = -1;
        this.refresh();
      };
    };
    modal.querySelector("#export").onclick = () => downloadScenario(exportState(this.state), "high-command-scenario.json");
    modal.querySelector("#import").onclick = () => this.root.querySelector("#load").click();
    modal.querySelector("#paintbtn").onclick = () => { this.order = "paint"; this.toast("Tap provinces to claim them."); modal.classList.add("hidden"); };
    modal.querySelector("#rewind").onclick = () => {
      if (!rewind(this.state)) this.toast("Nothing to rewind yet.");
      this.view.texRev = -1;
      this.refresh();
    };
  }

  readFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file || !this.state) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { importState(this.state, JSON.parse(String(reader.result))); this.view.texRev = -1; this.refresh(); }
      catch (error) { this.toast(error.message, "bad"); }
    };
    reader.readAsText(file);
  }

  toast(text) {
    const host = this.root.querySelector("#toast");
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = text;
    host.append(node);
    setTimeout(() => node.remove(), 2400);
  }
}

void spawn;
void atWar;
