/**
 * The installable app's icons (`src/app/manifest.ts`), made from the gold
 * mandala (`src/app/icon.svg`) on the brand indigo. Run by hand after the
 * logo changes: `node scripts/build-app-icons.mjs`.
 *
 * - `icon-192.png`, `icon-512.png`: the mandala filling most of the square.
 * - `icon-maskable-512.png`: smaller, inside the safe circle, for Android's
 *   shaped icons (circles, squircles), which crop the edges.
 * - `badge-96.png`: the mandala in white on nothing, for Android's status bar
 *   when a notification arrives (it shows only the shape).
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const INDIGO = "#16003B";
const svg = await readFile(new URL("../src/app/icon.svg", import.meta.url));

const icon = async (size, share, file) => {
  const inner = Math.round(size * share);
  const mandala = await sharp(svg, { density: 400 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: INDIGO } })
    .composite([{ input: mandala, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(fileURLToPath(new URL(`../public/app/${file}`, import.meta.url)));
  console.log(`public/app/${file}`);
};

await icon(192, 0.84, "icon-192.png");
await icon(512, 0.84, "icon-512.png");
await icon(512, 0.62, "icon-maskable-512.png");

const alpha = await sharp(svg, { density: 400 }).resize(96, 96).extractChannel("alpha").raw().toBuffer();
await sharp({ create: { width: 96, height: 96, channels: 3, background: "#FFFFFF" } })
  .joinChannel(alpha, { raw: { width: 96, height: 96, channels: 1 } })
  .png({ compressionLevel: 9 })
  .toFile(fileURLToPath(new URL("../public/app/badge-96.png", import.meta.url)));
console.log("public/app/badge-96.png");
