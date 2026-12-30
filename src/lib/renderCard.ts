import { capBrand } from "./capBrand";
import type { Contact } from "./contactCard";
import cap from "../assets/cap/logo_CAP_solo_purple.svg?raw";
import byCap from "../assets/cap/logo-bycap.svg?raw";
import engine from "../assets/cap/logo-engine.svg?raw";

function silver(svg: string) {
  return "data:image/svg+xml," + encodeURIComponent(svg.replace(/#472F74|#28295E/gi, "#FFFFFF"));
}

const marks = { cap: silver(cap), byCap: silver(byCap), engine: silver(engine) };
const images = new Map<string, Promise<HTMLImageElement>>();

function loadMark(src: string) {
  if (!images.has(src)) {
    const image = new Image();
    image.src = src;
    images.set(src, image.decode().then(() => image));
  }
  return images.get(src)!;
}

type Matrix = { size: number; getModule(x: number, y: number): boolean };

export async function renderCard(person: Contact, qr: Matrix, batch: boolean, linked = false) {
  const brand = capBrand(person.entity);
  const [mark, signature] = await Promise.all([
    loadMark(brand.logo === "engine" ? marks.engine : marks.cap),
    loadMark(marks.byCap),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = batch ? 720 : 1080;
  canvas.height = batch ? 1280 : 1920;
  const ctx = canvas.getContext("2d")!;
  const scale = canvas.width / 1080;
  ctx.scale(scale, scale);
  const ink = "#10111D";
  function label(text: string, x: number, y: number, size: number, color: string, bold = false, width = 920) {
    ctx.fillStyle = color;
    ctx.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
    ctx.fillText(text.trim(), x, y, width);
  }
  function block(x: number, y: number, w: number, h: number, color: string, radius = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }
  // Dégradés et gravure restent hors de la zone de lecture du QR.
  const metal = ctx.createLinearGradient(0, 0, 1080, 1920);
  metal.addColorStop(0, "#111421");
  metal.addColorStop(0.45, "#262939");
  metal.addColorStop(0.8, "#0b0d17");
  metal.addColorStop(1, "#202334");
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, 1080, 1920);
  const glow = ctx.createRadialGradient(1030, 1060, 60, 1030, 1060, 920);
  glow.addColorStop(0, brand.accent);
  glow.addColorStop(0.62, brand.accent + "92");
  glow.addColorStop(1, brand.accent + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1920);
  const foil = ctx.createLinearGradient(0, 470, 950, 1410);
  [brand.accent, "#fff1c8", "#93f4fa", "#b993ff", brand.accent, "#ffefd1", brand.accent]
    .forEach((value, i) => foil.addColorStop(i / 6, value));
  ctx.strokeStyle = foil;
  for (let i = 0; i < 114; i++) {
    ctx.globalAlpha = 0.22 + 0.45 * Math.pow(Math.sin(i / 15), 2);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-50, 550 + i * 8);
    ctx.bezierCurveTo(420, 1080 + i * 5, 720, 20 + i * 16, 1200, 450 - i * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-100, 1470 + i * 2);
    ctx.bezierCurveTo(200, 1250 - i * 8, 820, 1890 - i * 6, 1160, 1160 - i * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(mark, 78, 82, 330, 330 * mark.naturalHeight / mark.naturalWidth);
  ctx.drawImage(signature, 784, 92, 216, 216 * signature.naturalHeight / signature.naturalWidth);
  if (brand.logo !== "engine" && brand.name.toUpperCase() !== "CAP") {
    label(brand.name.replace(/^CAP /i, "").toLocaleUpperCase("fr"), 80, 246, 35, "#eaeaf0", true, 660);
  }
  block(80, 292, 92, 10, brand.accent, 5);
  label(person.name, 76, 407, 86, "#ffffff", true);
  label([person.role, person.department].filter(Boolean).join("  ·  "), 80, 479, 43, "#e5e6f4");

  block(92, 573, 896, 896, "#ffffff", 52);
  const count = qr.size;
  ctx.save();
  ctx.resetTransform();
  const size = Math.floor(896 * scale / (count + 8));
  const startX = Math.floor((canvas.width - size * count) / 2);
  const startY = Math.floor(1021 * scale - size * count / 2);
  ctx.fillStyle = "#101020";
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (qr.getModule(x, y)) ctx.fillRect(startX + x * size, startY + y * size, size, size);
    }
  }
  ctx.restore();
  ctx.textAlign = "center";
  block(210, 1492, 660, 82, ink, 41);
  label(linked ? "Scannez pour ouvrir la fiche" : "Scannez pour ajouter le contact", 540, 1547, 37, "#ffffff");
  const both = person.phone && person.email;
  label(person.phone, 540, both ? 1726 : 1760, 64, "#ffffff", true);
  label(person.email, 540, both ? 1810 : 1760, 46, "#e1e4f3");
  return batch ? canvas.toDataURL("image/jpeg", 0.94) : canvas.toDataURL("image/png");
}
