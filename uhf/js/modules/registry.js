/**
 * Module registration for The Federation's Edge.
 * Other work lands in uhf/js/modules/<name>/ and uhf/assets/<name>/.
 * A module file calls registerModule once. The game inits and updates them.
 */

const modules = new Map();

/**
 * @param {{
 *   name: string,
 *   init: (ctx: ModuleContext) => void | Promise<void>,
 *   update?: (dt: number) => void,
 *   dispose?: () => void,
 * }} mod
 */
export function registerModule(mod) {
  if (!mod || typeof mod.name !== "string" || !mod.name) throw new Error("module name required");
  if (typeof mod.init !== "function") throw new Error(mod.name + " needs init(ctx)");
  if (modules.has(mod.name)) throw new Error("module already registered: " + mod.name);
  modules.set(mod.name, { update: null, dispose: null, ...mod, ready: false });
}

export function moduleNames() {
  return [...modules.keys()];
}

/** @param {ModuleContext} ctx */
export async function initModules(ctx) {
  for (const mod of modules.values()) {
    if (mod.ready) continue;
    await mod.init(ctx);
    mod.ready = true;
  }
}

export function updateModules(dt) {
  for (const mod of modules.values()) {
    if (mod.ready && mod.update) mod.update(dt);
  }
}

export function disposeModules() {
  for (const mod of modules.values()) {
    if (mod.ready && mod.dispose) mod.dispose();
    mod.ready = false;
  }
}

/**
 * Stable context passed to every module. Fields may gain helpers; they are not removed.
 * @typedef {Object} ModuleContext
 * @property {import("../../vendor/three.module.js").Scene} scene
 * @property {import("../../vendor/three.module.js").PerspectiveCamera} camera
 * @property {import("../../vendor/three.module.js").WebGLRenderer} renderer
 * @property {object} input  pointer/keyboard state from the game controls
 * @property {object} battle live getters for the ground fight
 * @property {{ CORE: 0, CONSCRIPT: 1, AOTS: 2 }} factions
 * @property {{ detail: number, mid: number, tier: (distance: number) => "detail"|"mid"|"impostor" }} lod
 * @property {{ mount: (el: HTMLElement) => void, setLine: (id: string, text: string) => void }} hud
 * @property {typeof import("../../vendor/three.module.js")} THREE
 */
export const LOD_DISTANCES = Object.freeze({ detail: 46, mid: 130 });

export function lodTier(distance) {
  if (distance < LOD_DISTANCES.detail) return "detail";
  if (distance < LOD_DISTANCES.mid) return "mid";
  return "impostor";
}
