import { WorldView } from "./world3d.js";
import { mount } from "./ui.js";

const world = await fetch(new URL("../data/world.json", import.meta.url)).then((res) => {
  if (!res.ok) throw new Error("Map failed to load");
  return res.json();
});

const canvas = document.querySelector("#map");
const view = new WorldView(canvas, world);
const ui = mount(document.querySelector("#app"), world, view);

addEventListener("resize", () => view.resize());
if (window.visualViewport) visualViewport.addEventListener("resize", () => view.resize());

window.__HC = { world, view, ui };
void ui;
