// Generates the app icons (PWA, Apple touch, favicon) from one SVG. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const svg = (size, { pad = 0, radius = 0 } = {}) => {
  const s = 512;
  const lines = Array.from({ length: 9 }, (_, i) => 56 + i * 50).map((x) => `<rect x="${x}" y="0" width="3" height="${s}" fill="#ffffff" opacity="0.05"/>`).join("");
  const scale = (s - pad * 2) / s;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${radius}" fill="#0c0c0d"/>
  ${lines}
  <g transform="translate(${pad} ${pad}) scale(${scale})">
    <text x="256" y="338" text-anchor="middle" font-family="Impact, 'Haettenschweiler', 'Arial Narrow Bold', sans-serif" font-size="300" fill="#ffb81c" letter-spacing="-6">75</text>
    <rect x="136" y="378" width="240" height="14" rx="7" fill="#ffb81c"/>
  </g>
</svg>`);
};

mkdirSync("public/icons", { recursive: true });
const out = [
  ["public/icons/icon-192.png", 192, {}],
  ["public/icons/icon-512.png", 512, {}],
  ["public/icons/maskable-512.png", 512, { pad: 72 }],
  ["src/app/apple-icon.png", 180, {}],
  ["src/app/icon.png", 64, { radius: 96 }],
];
for (const [file, size, opts] of out) await sharp(svg(size, opts)).png().toFile(file);
console.log("wrote", out.map((o) => o[0]).join(", "));
