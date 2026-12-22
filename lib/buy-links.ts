// Kauf-Links (SPEC §8): reine Such-Links aus Produzent, Name und Jahrgang. Die App ruft
// keine Preise und keine Shop-Daten ab – sie baut nur die Adresse, die dann im Browser
// (bei Vivino: in der Vivino-App, falls installiert) aufgeht.
//
// Formate geprüft am 21.12.2026, soweit es aus der Arbeitsumgebung ging (die drei Seiten
// selbst sind dort gesperrt):
// - Vivino: /search/wines?q=… – so von mehreren Werkzeugen als Such-Adresse beschrieben.
// - Google Shopping: /search?udm=28&q=… – «udm=28» ist die heutige Form; «tbm=shop» die alte.
// - Wine-Searcher: /find/<wörter+mit+plus>[/<jahrgang>] – Beispiel auf wine-searcher.com/data.

export type BuyLink = {
  id: "vivino" | "google" | "wine-searcher" | "shop";
  label: string;
  /** Was hinter dem Link steckt, in einer Zeile */
  hint: string;
  href: string;
};

type WineToFind = {
  producer?: string | null;
  name: string;
  vintage?: number | null;
};

const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Die Suchwörter: Produzent und Name, ohne Wiederholung (oft steht der Produzent schon im Namen). */
export function searchTerms(wine: WineToFind): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const word of [...words(wine.producer ?? ""), ...words(wine.name)]) {
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(word);
  }
  return terms;
}

/**
 * Nur gewöhnliche Web-Adressen: «https://…» oder «http://…». Wer «weinhandlung.ch/…»
 * tippt, meint «https://». Alles andere (etwa «javascript:») ergibt `null`.
 */
export function normalizeShopUrl(input: string | null | undefined): string | null {
  const text = (input ?? "").trim();
  if (text === "" || /\s/.test(text)) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname.includes(".")) return null;
  return url.toString();
}

/** Der Name des Shops für die Anzeige: «weinhandlung.ch». */
export function shopName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Shop";
  }
}

/**
 * Die Links zum Kaufen bzw. Nachkaufen. Der eigene Shop-Link (`buy_url`) steht zuerst,
 * falls einer hinterlegt ist.
 */
export function buyLinks(wine: WineToFind, buyUrl?: string | null): BuyLink[] {
  const terms = searchTerms(wine);
  const vintage = wine.vintage ? String(wine.vintage) : null;
  const query = [...terms, ...(vintage ? [vintage] : [])].join(" ");
  const links: BuyLink[] = [];

  const shop = normalizeShopUrl(buyUrl);
  if (shop) {
    links.push({ id: "shop", label: shopName(shop), hint: "Dein Shop-Link", href: shop });
  }
  if (terms.length === 0) return links;

  links.push({
    id: "vivino",
    label: "Vivino",
    hint: "Bewertungen und Angebote",
    href: `https://www.vivino.com/search/wines?q=${encodeURIComponent(query)}`,
  });
  links.push({
    id: "google",
    label: "Google Shopping",
    hint: "Angebote in der Schweiz",
    href: `https://www.google.com/search?udm=28&hl=de&gl=ch&q=${encodeURIComponent(`${query} kaufen Schweiz`)}`,
  });
  const path = terms.map((term) => encodeURIComponent(term.toLowerCase())).join("+");
  links.push({
    id: "wine-searcher",
    label: "Wine-Searcher",
    hint: "Händler und Preise weltweit",
    href: `https://www.wine-searcher.com/find/${path}${vintage ? `/${vintage}` : ""}`,
  });
  return links;
}
