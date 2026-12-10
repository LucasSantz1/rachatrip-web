// Gera os ícones PNG do PWA a partir do desenho do avião (src/app/icon.svg).
// Uso: node scripts/make-icons.mjs
import sharp from "sharp";

const glyph = (scale) => {
  // O traço original ocupa ~48×48; centraliza e reduz para a área segura.
  const offset = (48 - 48 * scale) / 2;
  return `<g transform="translate(${offset} ${offset}) scale(${scale})"><path d="m31 8-7 10-12-1-2 3 11 5-4 6-5 1-1 2 7 3 5-5 2-4 10 5 2-3-8-9 6-10a2.5 2.5 0 0 0-4-3Z" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
};
const gradient = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23955f"/><stop offset="1" stop-color="#156443"/></linearGradient></defs>`;

const svg = ({ rounded, scale }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${gradient}<rect width="48" height="48" ${rounded ? 'rx="11"' : ""} fill="url(#g)"/>${glyph(scale)}</svg>`;

const targets = [
  { file: "public/icon-192.png", size: 192, rounded: true, scale: 1 },
  { file: "public/icon-512.png", size: 512, rounded: true, scale: 1 },
  { file: "public/icon-maskable-512.png", size: 512, rounded: false, scale: 0.72 },
  { file: "public/apple-touch-icon.png", size: 180, rounded: false, scale: 0.86 },
];

for (const target of targets) {
  await sharp(Buffer.from(svg(target)), { density: 1200 }).resize(target.size, target.size).png().toFile(target.file);
  console.log("ok", target.file);
}
