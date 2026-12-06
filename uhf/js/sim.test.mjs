import { readFileSync } from "node:fs";
import { selfCheck } from "./sim.js";
import { GAME_TITLE } from "./title.js";

const result = selfCheck();
console.log(result.notes.join("\n"));
if (!result.ok) {
  console.error("sim self-check failed");
  process.exit(1);
}

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const manifest = readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8");
const sw = readFileSync(new URL("../../sw.js", import.meta.url), "utf8");
if (!html.includes("<title>" + GAME_TITLE + "</title>")) {
  console.error("page title does not match GAME_TITLE");
  process.exit(1);
}
if (!html.includes(GAME_TITLE)) {
  console.error("page is missing the title");
  process.exit(1);
}
const man = JSON.parse(manifest);
if (man.name !== GAME_TITLE || man.short_name !== GAME_TITLE) {
  console.error("manifest name does not match GAME_TITLE");
  process.exit(1);
}
if (!sw.includes("/uhf/")) {
  console.error("root service worker does not bypass /uhf/");
  process.exit(1);
}
if (html.includes("Sol Divided") || manifest.includes("Sol Divided")) {
  console.error("retired title still present");
  process.exit(1);
}
console.log("title ok:", GAME_TITLE);
