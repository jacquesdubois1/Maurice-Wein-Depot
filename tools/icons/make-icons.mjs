// Erzeugt die App-Icons für die installierte App aus app/icon.svg:
//   public/icons/icon-192.png, icon-512.png   – mit runden Ecken, für «any»
//   public/icons/maskable-512.png             – randlos; das Zeichen liegt in der sicheren Mitte,
//                                               weil Android die Form selbst zuschneidet
//   app/apple-icon.png (180 px)               – randlos ohne Transparenz; das iPhone rundet selbst
//
// Aufruf (nur nötig, wenn sich app/icon.svg ändert):
//   NODE_PATH=<Ordner mit playwright> node tools/icons/make-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = readFileSync(path.join(root, "app/icon.svg"), "utf8");
const mark = source.match(/<path[\s\S]*?\/>/g)?.join("") ?? "";
const red = source.match(/<rect[^>]*fill="(#[0-9a-fA-F]{6})"/)?.[1];
if (!mark || !red) throw new Error("app/icon.svg hat nicht die erwartete Form (ein <rect> mit Farbe, dann das Zeichen).");

/** Randloses Quadrat in Rot, das Zeichen um `scale` verkleinert in der Mitte. */
const bleed = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${red}"/><g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${mark}</g></svg>`;

const playwright = createRequire(import.meta.url)("playwright");
const browser = await playwright.chromium.launch();

async function render(svg, size, file, transparent) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  writeFileSync(path.join(root, file), await page.screenshot({ type: "png", omitBackground: transparent }));
  await page.close();
  console.log(file);
}

await render(source, 192, "public/icons/icon-192.png", true);
await render(source, 512, "public/icons/icon-512.png", true);
// Sichere Zone eines maskierbaren Icons: ein Kreis mit 80 % der Breite.
await render(bleed(0.85), 512, "public/icons/maskable-512.png", false);
await render(bleed(1), 180, "app/apple-icon.png", false);
await browser.close();
