// Erfundene Etiketten als Fotos für die Prüfläufe – gezeichnet im Browser, kein echtes
// Etikett und kein echter Wein. Gross genug, dass die App sie verkleinern muss.

const esc = (text) => String(text).replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]);

function labelHtml({ producer, name, vintage, origin, paper = "#f6f1e6", ink = "#2a211c" }) {
  return `<!doctype html><meta charset="utf-8"><style>
    html, body { margin: 0; height: 100%; }
    body { background: #3b2f2a; display: grid; place-items: center; font-family: Georgia, "Times New Roman", serif; }
    .glass { width: 62%; height: 88%; background: linear-gradient(90deg, #17120f, #3a2c26 45%, #17120f); display: grid; place-items: center; }
    .label { width: 82%; padding: 9% 6%; box-sizing: border-box; background: ${paper}; color: ${ink}; text-align: center; border: 3px solid ${ink}; outline: 1px solid ${ink}; outline-offset: -14px; }
    .producer { font-size: 54px; letter-spacing: 0.06em; text-transform: uppercase; }
    .rule { width: 30%; height: 2px; background: ${ink}; margin: 44px auto; }
    .name { font-size: 96px; line-height: 1.1; }
    .vintage { font-size: 72px; margin-top: 40px; }
    .origin { font-size: 40px; margin-top: 56px; letter-spacing: 0.04em; }
  </style>
  <div class="glass"><div class="label">
    <div class="producer">${esc(producer)}</div><div class="rule"></div>
    <div class="name">${esc(name)}</div>
    ${vintage ? `<div class="vintage">${esc(vintage)}</div>` : ""}
    ${origin ? `<div class="origin">${esc(origin)}</div>` : ""}
  </div></div>`;
}

/**
 * Ein Etikett-Foto als Datei für `setInputFiles`. Standard: Hochformat 1800 × 2400 px,
 * JPEG – wie ein Handy-Foto, nur kleiner.
 */
export async function labelPhoto(browser, label, { width = 1800, height = 2400, type = "jpeg" } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    await page.setContent(labelHtml(label));
    const buffer = await page.screenshot({ type, ...(type === "jpeg" ? { quality: 90 } : {}) });
    return { name: `etikett.${type === "jpeg" ? "jpg" : type}`, mimeType: `image/${type}`, buffer };
  } finally {
    await context.close();
  }
}

/** Eine Weinkarte mit mehreren Weinen (für «Welchen Wein meinst du?»). */
export async function wineListPhoto(browser, lines) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 2000 }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      body { margin: 0; padding: 140px 120px; background: #f6f1e6; color: #2a211c; font-family: Georgia, serif; }
      h1 { font-size: 88px; font-weight: normal; margin: 0 0 80px; }
      p { font-size: 56px; margin: 0 0 56px; border-bottom: 2px dotted #2a211c; padding-bottom: 24px; }
    </style><h1>Weinkarte</h1>${lines.map((line) => `<p>${esc(line)}</p>`).join("")}`);
    const buffer = await page.screenshot({ type: "jpeg", quality: 90 });
    return { name: "weinkarte.jpg", mimeType: "image/jpeg", buffer };
  } finally {
    await context.close();
  }
}

export const BAROLO_LABEL = {
  producer: "Tenuta Montebello",
  name: "Barolo Riserva",
  vintage: "2016",
  origin: "Piemonte · Italia",
};
