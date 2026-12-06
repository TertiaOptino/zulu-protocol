import * as THREE from "../vendor/three.module.js";
import { CITY, DROP } from "./world.js";

function texOf(canvas, anisotropy = 8) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function noiseCanvas(size, paint) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d", { willReadFrequently: true });
  paint(g, size);
  return c;
}

export function makeBridgeTextures() {
  const floor = noiseCanvas(1024, (g, s) => {
    g.fillStyle = "#2a2e33";
    g.fillRect(0, 0, s, s);
    const img = g.getImageData(0, 0, s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 18;
      img.data[i] = 42 + n;
      img.data[i + 1] = 46 + n;
      img.data[i + 2] = 50 + n;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = "rgba(0,0,0,.35)";
    g.lineWidth = 3;
    for (let y = 0; y <= s; y += 128) {
      g.strokeRect(8, y + 8, s - 16, 112);
    }
    g.strokeStyle = "rgba(196,164,106,.28)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(80, s * 0.72);
    g.lineTo(s / 2 - 40, s * 0.58);
    g.lineTo(s / 2 + 40, s * 0.58);
    g.lineTo(s - 80, s * 0.72);
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,.04)";
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.moveTo(Math.random() * s, Math.random() * s);
      g.lineTo(Math.random() * s, Math.random() * s);
      g.stroke();
    }
  });
  const floorMap = texOf(floor);
  floorMap.wrapS = THREE.ClampToEdgeWrapping;
  floorMap.wrapT = THREE.ClampToEdgeWrapping;

  const wall = noiseCanvas(512, (g, s) => {
    g.fillStyle = "#1c2128";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(255,255,255,.05)";
    g.lineWidth = 2;
    for (let x = 0; x < s; x += 64) g.strokeRect(x + 4, 8, 56, s - 16);
    g.fillStyle = "rgba(0,0,0,.25)";
    for (let y = 40; y < s; y += 90) g.fillRect(0, y, s, 6);
  });

  const screen = document.createElement("canvas");
  screen.width = 512;
  screen.height = 320;
  const sg = screen.getContext("2d");
  sg.fillStyle = "#071016";
  sg.fillRect(0, 0, 512, 320);
  sg.strokeStyle = "rgba(120,190,200,.45)";
  sg.strokeRect(12, 12, 488, 296);
  sg.font = "20px Inter, sans-serif";
  sg.fillStyle = "#9fd0d6";
  sg.fillText("UHS RESOLUTION", 28, 44);
  sg.font = "16px Inter, sans-serif";
  sg.fillStyle = "#c4a46a";
  sg.fillText("VOSS  ·  ASH MARCHES", 28, 72);
  sg.strokeStyle = "rgba(120,190,200,.3)";
  for (let i = 0; i < 6; i++) {
    sg.beginPath();
    sg.moveTo(28, 110 + i * 28);
    sg.lineTo(28 + 80 + Math.random() * 280, 110 + i * 28);
    sg.stroke();
  }
  sg.fillStyle = "#d4652f";
  sg.fillRect(360, 140, 110, 8);
  sg.fillStyle = "#8ec8d6";
  sg.fillRect(360, 160, 76, 8);
  sg.font = "14px Inter, sans-serif";
  sg.fillStyle = "#9aa";
  sg.fillText("CORE  /  CONSCRIPT  /  OATH-HOST", 28, 280);

  const seal = document.createElement("canvas");
  seal.width = 256;
  seal.height = 256;
  const cg = seal.getContext("2d");
  cg.clearRect(0, 0, 256, 256);
  cg.strokeStyle = "#d9c398";
  cg.lineWidth = 6;
  cg.beginPath();
  cg.arc(128, 128, 92, 0, Math.PI * 2);
  cg.stroke();
  cg.beginPath();
  cg.moveTo(128, 52);
  cg.lineTo(78, 168);
  cg.lineTo(178, 168);
  cg.closePath();
  cg.stroke();
  cg.beginPath();
  cg.moveTo(128, 86);
  cg.lineTo(100, 150);
  cg.lineTo(156, 150);
  cg.closePath();
  cg.stroke();

  return {
    floor: floorMap,
    wall: texOf(wall, 4),
    screen: texOf(screen, 4),
    seal: texOf(seal, 4),
  };
}

export function makePlanetTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d", { willReadFrequently: true });
  const img = g.createImageData(1024, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 1024; x++) {
      const n = Math.sin(x * 0.02) * Math.cos(y * 0.03) * 0.5 + (Math.random() - 0.5) * 0.15;
      const i = (y * 1024 + x) * 4;
      const band = Math.abs(y - 256) / 256;
      img.data[i] = 92 + n * 70 - band * 20;
      img.data[i + 1] = 48 + n * 24 - band * 10;
      img.data[i + 2] = 32 + n * 12;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = "rgba(40,24,18,.25)";
  for (let k = 0; k < 18; k++) {
    g.beginPath();
    g.ellipse(80 + Math.random() * 860, 40 + Math.random() * 430, 30 + Math.random() * 70, 10 + Math.random() * 24, Math.random(), 0, 7);
    g.fill();
  }
  const glow = g.createRadialGradient(512, 248, 4, 512, 248, 78);
  glow.addColorStop(0, "rgba(255,210,150,.75)");
  glow.addColorStop(0.45, "rgba(210,90,40,.35)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(512, 248, 78, 0, 7);
  g.fill();
  g.fillStyle = "rgba(255,236,210,.9)";
  for (let k = 0; k < 70; k++) g.fillRect(486 + Math.random() * 52, 226 + Math.random() * 40, 2, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeWarMapTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 1024, 1024);
  g.save();
  g.beginPath();
  g.arc(512, 512, 470, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = "#071018";
  g.fillRect(0, 0, 1024, 1024);
  const west = g.createRadialGradient(280, 520, 20, 300, 520, 380);
  west.addColorStop(0, "rgba(80,140,150,.28)");
  west.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = west;
  g.fillRect(0, 0, 1024, 1024);
  const east = g.createRadialGradient(700, 500, 10, 700, 500, 300);
  east.addColorStop(0, "rgba(160,70,40,.38)");
  east.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = east;
  g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = "rgba(130,210,220,.16)";
  g.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    g.beginPath();
    g.moveTo(80, 512 + i * 48);
    g.lineTo(944, 512 + i * 48);
    g.stroke();
    g.beginPath();
    g.moveTo(512 + i * 48, 80);
    g.lineTo(512 + i * 48, 944);
    g.stroke();
  }
  g.strokeStyle = "rgba(140,220,230,.55)";
  g.lineWidth = 2;
  for (const r of [150, 280, 410]) {
    g.beginPath();
    g.arc(512, 512, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = "rgba(212,168,90,.8)";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(430, 160);
  g.bezierCurveTo(470, 360, 500, 620, 455, 860);
  g.stroke();
  g.setLineDash([10, 8]);
  g.strokeStyle = "rgba(150,210,220,.7)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(180, 540);
  g.lineTo(430, 500);
  g.stroke();
  g.setLineDash([]);
  function mark(px, py, color, label) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(px, py, 8, 0, 7);
    g.fill();
    g.font = "700 28px Inter, sans-serif";
    g.fillStyle = "#e7f6f8";
    g.fillText(label, px + 14, py + 8);
  }
  mark(690, 500, "#d4652f", "GREY SPIRE");
  mark(210, 545, "#8ec8d6", "WEST DROP");
  mark(500, 720, "#d9c398", "SOUTH CUT");
  g.font = "700 42px Inter, sans-serif";
  g.fillStyle = "rgba(220,236,240,.9)";
  g.fillText("VOSS", 70, 120);
  g.font = "22px Inter, sans-serif";
  g.fillStyle = "rgba(180,200,210,.75)";
  g.fillText("ASH MARCHES", 70, 154);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const rad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  rad.addColorStop(0, "rgba(255,255,255,1)");
  rad.addColorStop(0.35, "rgba(255,220,180,.7)");
  rad.addColorStop(1, "rgba(255,120,40,0)");
  g.fillStyle = rad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeWindowEmissive() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 256; y += 18) {
    for (let x = 6; x < 128; x += 16) {
      if (Math.random() > 0.55) {
        g.fillStyle = Math.random() > 0.8 ? "#ffb27a" : "#c9d7e4";
        g.fillRect(x, y, 7, 10);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Side-on soldier used as the distant impostor. Same silhouette as the near mesh, not a stick. */
export function makeSoldierSprite(kind) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 128, 256);
  const plate = kind === "core";
  const aots = kind === "aots";
  const cloth = plate ? "#3a424c" : aots ? "#2a221c" : "#5c6244";
  const clothDark = plate ? "#23282e" : aots ? "#16120f" : "#3c412c";
  const trim = plate ? "#d9c398" : aots ? "#c45b2c" : "#b3a78a";
  const skin = "#8d6a52";
  g.fillStyle = clothDark;
  g.fillRect(46, 168, 14, 70);
  g.fillRect(68, 168, 14, 70);
  g.fillStyle = "#1a1c20";
  g.fillRect(42, 228, 20, 16);
  g.fillRect(66, 228, 20, 16);
  g.fillStyle = cloth;
  g.beginPath();
  g.moveTo(40, 168);
  g.lineTo(88, 168);
  g.lineTo(96, 100);
  g.lineTo(32, 100);
  g.closePath();
  g.fill();
  g.fillStyle = clothDark;
  g.fillRect(34, 108, 18, 46);
  g.fillRect(76, 112, 16, 40);
  g.fillStyle = plate ? "#46505a" : cloth;
  g.fillRect(38, 96, 52, 28);
  if (plate) {
    g.fillStyle = trim;
    g.fillRect(58, 104, 4, 16);
    g.beginPath();
    g.moveTo(64, 100);
    g.lineTo(52, 118);
    g.lineTo(76, 118);
    g.closePath();
    g.strokeStyle = trim;
    g.lineWidth = 2;
    g.stroke();
  } else if (aots) {
    g.strokeStyle = trim;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(64, 112, 8, 0, Math.PI * 2);
    g.stroke();
    g.fillRect(62, 78, 4, 18);
  } else {
    g.fillStyle = trim;
    g.fillRect(58, 108, 12, 4);
  }
  g.fillStyle = plate || aots ? clothDark : skin;
  g.beginPath();
  g.arc(64, 78, plate ? 16 : 14, 0, Math.PI * 2);
  g.fill();
  if (!plate && !aots) {
    g.fillStyle = "#6b6248";
    g.fillRect(48, 62, 32, 12);
    g.fillRect(46, 70, 36, 4);
  }
  if (plate) {
    g.fillStyle = "#d5f1ff";
    g.fillRect(54, 76, 20, 5);
  }
  g.fillStyle = "#14171b";
  g.fillRect(78, 118, 36, 6);
  g.fillRect(108, 112, 8, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.premultiplyAlpha = false;
  return tex;
}

export function terrainColor(x, z, h) {
  const city = Math.hypot(x - CITY.x, z - CITY.z);
  if (city < 240) {
    const lx = Math.abs((((x - CITY.x) % 46) + 46) % 46 - 23);
    const lz = Math.abs((((z - CITY.z) % 46) + 46) % 46 - 23);
    if (lx > 15 || lz > 15) return [0.16, 0.15, 0.14];
    return [0.28, 0.24, 0.21];
  }
  if (Math.hypot(x - DROP.x, z - DROP.z) < 48) return [0.22, 0.22, 0.24];
  if (Math.abs(z - 40) < 7 && x > -540 && x < -20) return [0.32, 0.28, 0.22];
  if (h < -1.5) return [0.18, 0.16, 0.14];
  const n = 0.9 + (Math.abs(Math.sin(x * 0.07) * Math.cos(z * 0.05)) * 0.2);
  return [0.34 * n, 0.3 * n, 0.24 * n];
}
