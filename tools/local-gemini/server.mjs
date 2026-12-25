// Stellvertreter für die Gemini-API – nur für lokale Prüfläufe. KEIN Gemini: Hier liest
// niemand ein Etikett. Der Dienst nimmt Aufrufe in der Form der Interactions API an
// (POST /v1/interactions) und antwortet mit festen Texten. Damit lässt sich prüfen, was
// die App aus einer Antwort macht und wie sie mit Störungen umgeht – nicht, wie gut die
// KI liest.
//
//   node tools/local-gemini/server.mjs            (Port 54340, änderbar mit GEMINI_PORT)
//
// In .env.local:  GEMINI_API_URL=http://127.0.0.1:54340/v1/interactions
//                 GEMINI_API_KEY=lokal-kein-echter-schluessel
//
// Steuerung für die Prüfläufe (nur von diesem Rechner erreichbar):
//   POST /__mode   { "scan": "ok" | "many" | "none" | "error" | "quota" | "garbage" | "cut" | "hang",
//                    "search": wie scan, "info": "ok" | "none" | "error" | "hang", "glass": "ok" | "error" | "hang",
//                    "glassWeb": wie glass, dazu "garbage",
//                    "delayMs": 0, "answers": { "scan": {…}, "info": {…}, "glass": {…} } }
//   POST /__reset  alles zurück auf «ok», Protokoll leeren
//   GET  /__log    die Aufrufe seit dem letzten Zurücksetzen (ohne Bilddaten)

import http from "node:http";

const port = Number(process.env.GEMINI_PORT ?? 54340);

const INFO = {
  description:
    "Kräftiger, lange haltbarer Rotwein aus Nebbiolo. In der Jugend streng und tanninreich, mit der Reife kommen Rosen, Teer und Trüffel dazu.",
  serving_temp: "16–18 °C",
  decant: "1 bis 2 Stunden dekantieren",
  food: ["Brasato", "Trüffel-Risotto", "Wild", "Hartkäse"],
  taste: [4, 1, 5, 4],
  drink_from: 2024,
  drink_until: 2040,
};

const EMPTY_INFO = {
  description: null,
  serving_temp: null,
  decant: null,
  food: [],
  taste: [0, 0, 0, 0],
  drink_from: null,
  drink_until: null,
};

const wine = (fields) => ({
  producer: null,
  name: null,
  vintage: null,
  country: null,
  region: null,
  appellation: null,
  grapes: [],
  color: "unbekannt",
  sparkling: null,
  sweet: null,
  oaked: null,
  info: EMPTY_INFO,
  ...fields,
});

const DEFAULTS = {
  scan: {
    wines: [
      wine({
        producer: "Tenuta Montebello",
        name: "Barolo Riserva",
        vintage: 2016,
        country: "Italien",
        region: "Piemont",
        appellation: "Barolo",
        grapes: ["Nebbiolo"],
        color: "rot",
        sparkling: false,
        sweet: false,
        oaked: true,
        info: INFO,
      }),
    ],
  },
  many: {
    wines: [
      wine({ producer: "Domaine du Lac", name: "Fendant", vintage: 2023, country: "Schweiz", region: "Wallis", grapes: ["Chasselas"], color: "weiss" }),
      wine({ producer: "Domaine du Lac", name: "Dôle", vintage: 2022, country: "Schweiz", region: "Wallis", grapes: ["Pinot Noir", "Gamay"], color: "rot" }),
      wine({ producer: "Cave des Alpes", name: "Cornalin", vintage: 2021, country: "Schweiz", region: "Wallis", grapes: ["Cornalin"], color: "rot" }),
    ],
  },
  search: {
    wines: [
      wine({
        producer: "Marchesi Antinori",
        name: "Tignanello",
        vintage: 2019,
        country: "Italien",
        region: "Toskana",
        grapes: ["Sangiovese", "Cabernet Sauvignon", "Cabernet Franc"],
        color: "rot",
        sparkling: false,
        sweet: false,
        oaked: true,
        info: INFO,
      }),
    ],
  },
  info: INFO,
  glass: {
    glass: "syrah_shiraz",
    matched_entry: "Syrah Alte Welt",
    reason: "Würzig, dunkelfruchtig und kräftig wie ein Syrah aus dem Rhonetal.",
  },
  // Die Frage nach dem Glas mit Google-Suche.
  glassWeb: {
    glass: "syrah_shiraz",
    matched_entry: "Syrah Alte Welt",
    reason: "Laut Winzer ein kräftiger, würziger Rotwein mit dunkler Frucht.",
  },
};

let state;
let log;
function reset() {
  state = { scan: "ok", search: "ok", info: "ok", glass: "ok", glassWeb: "ok", delayMs: 0, answers: {} };
  log = [];
}
reset();

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        resolve(null);
      }
    });
  });
}

/** Welche der Fragen der App ist das? Erkennbar an der verlangten Form der Antwort. */
function kindOf(body) {
  if (body?.tools?.some((tool) => tool?.type === "google_search")) {
    return /matched_entry/.test(`${JSON.stringify(body.response_format ?? "")}${body.system_instruction}`) ? "glassWeb" : "market";
  }
  const properties = body?.response_format?.schema?.properties ?? {};
  // Dieselbe Form wie beim Etikett, aber ohne Bild: die Suche nach einem eingetippten Wein.
  if ("wines" in properties) return Array.isArray(body.input) ? "scan" : "search";
  if ("glass" in properties) return "glass";
  if ("description" in properties) return "info";
  return "unknown";
}

function interaction(model, text, status = "completed") {
  return {
    id: `lokal-${Date.now()}`,
    object: "interaction",
    model,
    status,
    steps: [{ type: "model_output", content: [{ type: "text", text }] }],
    usage: { total_input_tokens: 0, total_output_tokens: 0, total_tokens: 0 },
  };
}

const error = (code, message) => ({ error: { code, message } });

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname === "/status") return send(res, 200, { ok: true, stand_in: true });
    if (url.pathname === "/__reset" && req.method === "POST") {
      reset();
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/__mode" && req.method === "POST") {
      const body = (await readBody(req)) ?? {};
      state = { ...state, ...body, answers: { ...state.answers, ...(body.answers ?? {}) } };
      return send(res, 200, { ok: true, state });
    }
    if (url.pathname === "/__log") return send(res, 200, log);

    if (req.method !== "POST" || !/^\/v1(beta)?\/interactions$/.test(url.pathname)) {
      return send(res, 404, error("not_found", "Diesen Weg kennt der Stellvertreter nicht."));
    }

    const body = await readBody(req);
    if (!req.headers["x-goog-api-key"]) return send(res, 401, error("authentication", "API key missing."));
    if (!body || typeof body.model !== "string") return send(res, 400, error("invalid_request", "Invalid request."));

    const kind = kindOf(body);
    const input = Array.isArray(body.input) ? body.input : [{ type: "text", text: String(body.input ?? "") }];
    const image = input.find((part) => part?.type === "image");
    // Was ankam – ohne die Bilddaten selbst.
    log.push({
      kind,
      model: body.model,
      store: body.store,
      thinking_level: body.generation_config?.thinking_level,
      max_output_tokens: body.generation_config?.max_output_tokens,
      mime_type: body.response_format?.mime_type,
      has_schema: Boolean(body.response_format?.schema),
      api_revision: req.headers["api-revision"] ?? null,
      parts: input.map((part) => part?.type),
      text: input.filter((part) => part?.type === "text").map((part) => part.text).join("\n"),
      system_instruction: body.system_instruction ?? null,
      image: image ? { mime_type: image.mime_type, base64_length: String(image.data ?? "").length } : null,
    });

    const mode = state[kind] ?? "ok";
    if (mode === "hang") return; // Antwortet nie: Die App muss von selbst aufgeben.
    if (state.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, state.delayMs));

    if (mode === "error") return send(res, 500, error("api_error", "Internal error."));
    if (mode === "quota") return send(res, 429, error("quota_exceeded", "Quota exceeded."));
    if (mode === "garbage") return send(res, 200, interaction(body.model, "Das ist ein Barolo, glaube ich."));

    if (kind === "market") {
      const found = interaction(body.model, "Preis: CHF 48.00 (Beispielhandel, 2016)\nBewertung: 4.2 von 5 (Vivino)");
      found.steps[0].content[0].annotations = [{ type: "url_citation", url: "https://example.com/barolo", title: "example.com", start_index: 0, end_index: 10 }];
      found.steps.unshift({ type: "google_search_result", call_id: "x", result: [{ search_suggestions: "<a href='https://www.google.com/search?q=barolo'>Barolo Preis</a>" }] });
      return send(res, 200, mode === "none" ? interaction(body.model, "Preis: unbekannt\nBewertung: unbekannt") : found);
    }

    if (kind === "glassWeb") {
      const found = interaction(body.model, JSON.stringify(state.answers.glassWeb ?? DEFAULTS.glassWeb));
      found.steps[0].content[0].annotations = [{ type: "url_citation", url: "https://example.com/wein", title: "example.com", start_index: 0, end_index: 10 }];
      found.steps.unshift({ type: "google_search_result", call_id: "x", result: [{ search_suggestions: "<a href='https://www.google.com/search?q=wein'>Wein Glas</a>" }] });
      return send(res, 200, found);
    }

    let answer = state.answers[kind] ?? DEFAULTS[kind] ?? {};
    if ((kind === "scan" || kind === "search") && mode === "many") answer = DEFAULTS.many;
    if ((kind === "scan" || kind === "search") && mode === "none") answer = { wines: [] };
    if (kind === "info" && mode === "none") answer = EMPTY_INFO;

    const text = JSON.stringify(answer);
    // «cut»: Die Antwort bricht mitten im Text ab (Obergrenze der Ausgabe erreicht).
    if (mode === "cut") return send(res, 200, interaction(body.model, text.slice(0, Math.floor(text.length / 2)), "incomplete"));
    return send(res, 200, interaction(body.model, text));
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`Gemini-Stellvertreter (kein echtes Gemini) läuft auf http://127.0.0.1:${port}`);
  });
