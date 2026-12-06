# Module contract

Parallel work sits in its own folder and is wired in here. Do not edit Zulu Protocol, and do not edit another module's folder.

## Where files go

- Code: `uhf/js/modules/<name>/` with an `index.js` entry.
- Assets for that module only: `uhf/assets/<name>/`.
- Register from `index.js`. Do not patch `uhf/js/main.js` yourself; the integrator imports the entry.

## Registration

```js
import { registerModule } from "../registry.js";

registerModule({
  name: "example",
  init(ctx) {
    // ctx.scene, ctx.camera, ctx.renderer, ctx.input, ctx.battle,
    // ctx.factions, ctx.lod, ctx.hud, ctx.THREE
  },
  update(dt) {
    // dt is seconds, already clamped
  },
  dispose() {},
});
```

`init` may be async. `update` and `dispose` are optional. `name` matches the folder name. Registering the same name twice throws.

## Context

| Field | What it is |
| --- | --- |
| `scene`, `camera`, `renderer` | The one WebGL scene. Add objects to a `THREE.Group` you own, and remove that group in `dispose`. |
| `THREE` | The vendored three.js module. Do not load another copy. |
| `input` | Shared controls. Read movement and look; do not replace the listeners. |
| `battle` | `{ stats(), origin, heightAt(x, z) }`. `stats()` returns living counts and the front. Coordinates are metres in battle space. |
| `factions` | `{ CORE: 0, CONSCRIPT: 1, AOTS: 2 }`. Alliance of the Sun is `AOTS`. Never label that side "oath-host". |
| `lod` | `{ detail, mid, tier(distance) }`. `tier` returns `"detail"`, `"mid"`, or `"impostor"`. Full meshes only for `detail`. Distant soldiers are impostors of those meshes, not coloured blocks. |
| `hud.mount(el)` | Appends to the module strip. Keep it out of the centre of the screen. |
| `hud.setLine(id, text)` | Sets or clears a status line. Pass `""` to remove it. |

## Rules

- Instancing for repeated meshes. No per-soldier `SkinnedMesh` for the whole army.
- Materials stay in the gritty warm war look: dusty haze, restrained bloom, no flat primary colours standing in for a model.
- A module must still run if it is the only one loaded. Do not import a sibling module unless the README of both says so.
- Paths are relative. The game is served at `/uhf/`.
