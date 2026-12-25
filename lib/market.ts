// Preis und Bewertung aus der Google-Suche (Wunsch des Auftraggebers vom 25.12.2026,
// abweichend von SPEC §1). Gemini darf nur wiedergeben, was die Suche findet: Ohne
// Quelle zeigt die App nichts.
//
// Googles Bedingungen («Grounding with Google Search»): Das Ergebnis wird nicht
// gespeichert, und die mitgelieferten Suchvorschläge stehen immer dabei.

export type MarketFacts = {
  producer: string | null;
  name: string;
  vintage: number | null;
  appellation: string | null;
};

export type MarketSource = { url: string; title: string };

/** Antwort der KI auf eine Frage mit Websuche. */
export type WebAnswer = {
  text: string;
  sources: MarketSource[];
  suggestions: string;
  /** Die Antwort als JSON, wenn ein Schema verlangt war */
  data?: unknown;
};

export type Market = {
  price: string | null;
  rating: string | null;
  sources: MarketSource[];
  /** HTML von Google. Nur in einem abgeschotteten Rahmen anzeigen */
  suggestions: string;
};

export type MarketResponse = { ok: true; market: Market | null } | { ok: false; message: string };

export const MARKET_MESSAGES = {
  limit: "Für heute sind die KI-Abfragen aufgebraucht. Morgen geht es wieder.",
  timeout: "Die Suche hat zu lange gedauert. Versuche es nochmals.",
  failed: "Preis und Bewertung konnten gerade nicht gesucht werden. Versuche es später nochmals.",
  unreachable: "Die Suche braucht eine Internetverbindung.",
} as const;

export const MARKET_INSTRUCTIONS = `Du suchst für eine private Weinkeller-App mit der Google-Suche den aktuellen Preis und die Bewertung eines Weins.

Antworte auf Deutsch in genau zwei Zeilen, ohne Einleitung und ohne Formatierung:
Preis: <Preis oder Preisspanne pro Flasche zu 75 cl, bevorzugt von Schweizer Händlern in CHF, dahinter in Klammern der Händler und der Jahrgang>
Bewertung: <Note mit Skala und Herkunft, zum Beispiel «4.1 von 5 (Vivino)»>

Regeln:
- Gib nur wieder, was in den Suchergebnissen steht. Nichts schätzen, nichts aus dem Gedächtnis.
- Der Wein muss derselbe sein: gleicher Produzent und gleicher Name. Ist nur ein anderer Jahrgang zu finden, nenne diesen Jahrgang.
- Preise in anderer Währung nicht umrechnen, sondern so angeben.
- Findest du eine Angabe nicht, schreibe dahinter nur: unbekannt
- Schweizer Schreibweise: «ss» statt Eszett.`;

const clean = (value: unknown, max: number): string | null => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
  return text || null;
};

/** Liest die Angaben zum Wein aus einer Anfrage des Browsers. */
export function readMarketFacts(raw: unknown): MarketFacts | null {
  const input = (raw ?? {}) as Record<string, unknown>;
  const name = clean(input.name, 200);
  if (!name) return null;
  const vintage = Number(input.vintage);
  return {
    producer: clean(input.producer, 200),
    name,
    vintage: Number.isInteger(vintage) && vintage >= 1800 && vintage <= 2200 ? vintage : null,
    appellation: clean(input.appellation, 200),
  };
}

export function marketQuestion(facts: MarketFacts): string {
  return [
    facts.producer ? `Produzent: ${facts.producer}` : "",
    `Name: ${facts.name}`,
    facts.vintage ? `Jahrgang: ${facts.vintage}` : "",
    facts.appellation ? `Appellation: ${facts.appellation}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function line(text: string, label: string): string | null {
  const found = new RegExp(`^[\\s*-]*${label}[\\s*]*:[\\s*]*(.+)$`, "im").exec(text)?.[1];
  const value = found?.replace(/\*+/g, "").replaceAll("ß", "ss").trim().slice(0, 300);
  return !value || /^(unbekannt|keine|nicht gefunden)\b/i.test(value) ? null : value;
}

/** Die Quellen, die die App zeigt: nur sichere Adressen, jede Seite einmal, höchstens vier. */
export function shownSources(sources: readonly MarketSource[]): MarketSource[] {
  return sources
    .filter((source, index, all) => /^https:\/\//.test(source.url) && all.findIndex((other) => other.title === source.title) === index)
    .slice(0, 4);
}

/** Macht aus der Antwort, was die App zeigt. `null`: nichts Verlässliches gefunden. */
export function readMarket(answer: WebAnswer): Market | null {
  const sources = shownSources(answer.sources);
  if (sources.length === 0) return null;
  const price = line(answer.text, "Preis");
  const rating = line(answer.text, "Bewertung");
  if (!price && !rating) return null;
  return { price, rating, sources, suggestions: answer.suggestions };
}
