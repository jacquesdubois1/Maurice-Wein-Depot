// Glas-Empfehlung (SPEC §7): die sechs Gläser, Riedels Zuordnungsliste und die Regeln,
// nach denen ein Wein sein Glas bekommt. Reine Logik ohne Datenbank und ohne Oberfläche –
// sie läuft im Browser (Empfehlung live beim Erfassen) genauso wie auf dem Server.
//
// Reihenfolge beim Zuordnen (recommendGlass):
//   1. Riedels Liste (matchRiedelList)
//   2. eigene Regel (glass_rules, source = manuell)
//   3. gemerkte KI-Regel (glass_rules, source = ki)
//   4. KI-Abfrage – nicht hier: Wer «standard» zurückbekommt, darf die KI fragen (Phase 4)
//   5. Standard nach Farbe
//
// Regeln füllen nur die Lücken der Liste (Wunsch vom 25.12.2026, vorher ging eine eigene
// Regel vor). Eine Wahl von Hand bei einem einzelnen Wein gilt immer.
//
// Riedels Liste gilt so, wie sie ist. Zuordnungen, die überraschen (Primitivo beim
// Riesling-Glas, Rivaner und Müller-Thurgau bei verschiedenen Gläsern), werden nicht
// «korrigiert». Ergänzt sind nur die Bedingungen (Farbe, Schaumwein, süss, Holz) und
// Synonyme; beides steht beim jeweiligen Eintrag.

import type { Database } from "@/lib/supabase/database.types";

export type GlassKey = Database["public"]["Enums"]["glass_key"];
export type WineColor = Database["public"]["Enums"]["wine_color"];
export type GlassSource = Database["public"]["Enums"]["glass_source"];

// --- Die sechs Gläser --------------------------------------------------------

/** Alle sechs Gläser gehören zu dieser Serie. */
export const GLASS_SERIES = "RIEDEL Performance";

/** Kurzname ohne Serie, in der Reihenfolge der SPEC. */
export const GLASS_SHORT_NAMES: Record<GlassKey, string> = {
  cabernet_merlot: "Cabernet / Merlot",
  pinot_noir: "Pinot Noir",
  syrah_shiraz: "Syrah / Shiraz",
  sauvignon_blanc: "Sauvignon Blanc",
  riesling: "Riesling",
  chardonnay: "Chardonnay",
};

export const GLASS_KEYS = Object.keys(GLASS_SHORT_NAMES) as GlassKey[];

/** Anzeigename laut SPEC, z. B. «RIEDEL Performance Cabernet / Merlot». */
export const GLASS_NAMES = Object.fromEntries(
  GLASS_KEYS.map((key) => [key, `${GLASS_SERIES} ${GLASS_SHORT_NAMES[key]}`]),
) as Record<GlassKey, string>;

// --- Riedels Liste -----------------------------------------------------------

export type EntryType = "appellation" | "region" | "grape" | "style";

export type GlassEntry = {
  /** Wortlaut bei Riedel. So wird der Eintrag angezeigt: «Laut Riedel: passt zu …» */
  label: string;
  glass: GlassKey;
  type: EntryType;
  /** Farb-Sperre: Der Eintrag passt nur zu Weinen dieser Farben. */
  colors: readonly WineColor[];
  /** Echte Synonyme und andere Schreibweisen. */
  aliases: readonly string[];
  /** Schaumwein. Ohne Angabe gilt der Eintrag nur für Stillwein. */
  sparkling?: "only" | "also";
  /** Süsswein. Ohne Angabe gilt der Eintrag nur für trockene Weine. */
  sweet?: "only" | "also";
  /** Für Weine aus dem Eichenfass. Passt auch, wenn über das Holz nichts bekannt ist. */
  oaked?: true;
  /** Bei gleichem Namen entscheidet das Land des Weins (Pinot Noir Alte / Neue Welt). */
  world?: "old" | "new";
  /** Greift ohne Suchwort für jeden Wein seiner Farbe, der keinen genaueren Treffer hat. */
  fallback?: true;
  /** Wendungen, in denen das Wort etwas anderes meint. Dort passt der Eintrag nicht. */
  exclude?: readonly string[];
};

type EntryInput = Pick<GlassEntry, "label" | "type"> &
  Partial<Pick<GlassEntry, "colors" | "aliases" | "sparkling" | "sweet" | "world" | "fallback" | "exclude">>;

/** Zusätze in Klammern, die eine Bedingung sind und nicht zum Namen gehören. */
const QUALIFIER = / \((rot|weiss|süss|trocken|im Eichenfass gelagert)\)$/;

/**
 * Baut die Einträge eines Glases. Standard laut SPEC: Einträge der drei Rotwein-Gläser
 * gelten für Rot, Einträge der drei Weisswein-Gläser für Weiss. Zusätze in Klammern
 * gehen vor: (rot), (weiss), (süss), (im Eichenfass gelagert). Ausnahmen stehen beim
 * Eintrag.
 */
function entriesFor(
  glass: GlassKey,
  defaultColor: WineColor,
  inputs: readonly EntryInput[],
): GlassEntry[] {
  return inputs.map(({ label, type, colors, aliases, ...rest }) => {
    const qualifier = QUALIFIER.exec(label)?.[1];
    return {
      label,
      glass,
      type,
      colors:
        colors ?? [qualifier === "rot" || qualifier === "weiss" ? qualifier : defaultColor],
      aliases: aliases ?? [],
      ...(qualifier === "süss" && { sweet: "only" as const }),
      ...(qualifier === "im Eichenfass gelagert" && { oaked: true as const }),
      ...rest,
    };
  });
}

export const RIEDEL_LIST: readonly GlassEntry[] = [
  ...entriesFor("cabernet_merlot", "rot", [
    { label: "Bordeaux (rot)", type: "region" },
    { label: "Boğazkere", type: "grape" },
    { label: "Brunello di Montalcino", type: "appellation", aliases: ["Brunello"] },
    { label: "Cabernet Franc", type: "grape" },
    { label: "Cabernet Sauvignon", type: "grape" },
    { label: "Carménère", type: "grape" },
    { label: "Fronsac", type: "appellation" },
    { label: "Graves (rot)", type: "appellation" },
    { label: "Listrac", type: "appellation" },
    { label: "Margaux", type: "appellation" },
    { label: "Merlot", type: "grape" },
    // Bei Riedel die Rebsorte (Montepulciano d'Abruzzo). Die Stadt Montepulciano in der
    // Toskana ist etwas anderes: Ihr Vino Nobile steht eigens beim Syrah-Glas, ihr
    // Rosso und ihr Vin Santo stehen nicht auf der Liste.
    {
      label: "Montepulciano",
      type: "grape",
      exclude: ["Rosso di Montepulciano", "Vin Santo di Montepulciano"],
    },
    { label: "Moulis", type: "appellation" },
    { label: "Médoc", type: "appellation" },
    { label: "Pauillac", type: "appellation" },
    { label: "Pessac Leognan (rot)", type: "appellation" },
    { label: "Petit Verdot", type: "grape" },
    { label: "Pomerol", type: "appellation" },
    { label: "St. Emilion", type: "appellation" },
    { label: "St. Estèphe", type: "appellation" },
    { label: "St. Julien", type: "appellation" },
    { label: "Vranec", type: "grape", aliases: ["Vranac"] },
    { label: "Öküzgözü", type: "grape" },
  ]),

  ...entriesFor("pinot_noir", "rot", [
    { label: "Areni", type: "grape" },
    { label: "Barbaresco", type: "appellation" },
    { label: "Barolo", type: "appellation" },
    // Der Begriff steht auf keinem Etikett; gemeint sind die zehn Crus des Beaujolais.
    // Moulin-à-Vent führt Riedel eigens.
    {
      label: "Beaujolais Cru",
      type: "appellation",
      aliases: [
        "Brouilly",
        "Chénas",
        "Chiroubles",
        "Côte de Brouilly",
        "Fleurie",
        "Juliénas",
        "Morgon",
        "Régnié",
        "Saint-Amour",
      ],
    },
    // SPEC: «Blanc de Noirs → Schaumwein». Weisser Schaumwein aus roten Trauben.
    {
      label: "Blanc de Noirs",
      type: "style",
      colors: ["weiss"],
      sparkling: "only",
      aliases: ["Blanc de Noir"],
    },
    // Clevner heisst der Blauburgunder am Zürichsee.
    { label: "Blauburgunder", type: "grape", aliases: ["Blauer Burgunder", "Clevner", "Klevner"] },
    {
      label: "Burgunder (rot)",
      type: "region",
      aliases: ["Burgund", "Bourgogne", "Burgundy", "Borgogna"],
    },
    { label: "Chambolle Musigny", type: "appellation" },
    { label: "Echézeaux", type: "appellation" },
    { label: "Kalecik Karası", type: "grape" },
    { label: "Karasakız", type: "grape" },
    { label: "Mencia", type: "grape" },
    { label: "Moulin à vent", type: "appellation" },
    { label: "Muscat Bailey A", type: "grape" },
    { label: "Musigny", type: "appellation" },
    { label: "Nebbiolo", type: "grape", aliases: ["Spanna", "Chiavennasca"] },
    { label: "Nerello Mascalese", type: "grape" },
    { label: "Nuits Saint Georges", type: "appellation" },
    { label: "Papaskarası", type: "grape" },
    {
      label: "Pinot Noir Alte Welt",
      type: "grape",
      world: "old",
      aliases: ["Pinot Noir", "Spätburgunder", "Pinot Nero"],
    },
    { label: "Pinot Noir Neue Welt", type: "grape", world: "new", aliases: ["Pinot Noir"] },
    { label: "Pommard", type: "appellation" },
    { label: "Romanée Saint Vivant", type: "appellation" },
    // SPEC: «Rosé Champagne → Schaumwein rosé». Champagner gibt es nur als Schaumwein; der
    // Eintrag passt darum auch dann, wenn beim Wein der Schalter «Schaumwein» vergessen
    // ging. Weisser Champagner steht nicht auf der Liste.
    {
      label: "Rosé Champagne",
      type: "appellation",
      colors: ["rose"],
      sparkling: "also",
      aliases: ["Champagne", "Champagner"],
    },
    { label: "Santenay", type: "appellation" },
    { label: "St. Aubin", type: "appellation" },
    { label: "Volnay", type: "appellation" },
    { label: "Vosne-Romanée", type: "appellation" },
    { label: "Vougeot", type: "appellation" },
    { label: "Xinomavro", type: "grape" },
    { label: "Çal Karası", type: "grape" },
  ]),

  ...entriesFor("syrah_shiraz", "rot", [
    { label: "Aglianico", type: "grape" },
    { label: "Alma Valley", type: "region" },
    { label: "Amarone", type: "appellation", aliases: ["Amarone della Valpolicella"] },
    { label: "Barbera", type: "grape" },
    { label: "Blaufränkisch", type: "grape", aliases: ["Lemberger", "Kékfrankos"] },
    { label: "Bobal", type: "grape" },
    { label: "Bonarda", type: "grape" },
    { label: "Cahors", type: "appellation" },
    { label: "Cannonau", type: "grape" },
    { label: "Carignan", type: "grape", aliases: ["Carignano", "Mazuelo", "Samsó"] },
    { label: "Châteauneuf-du-Pape (rot)", type: "appellation" },
    { label: "Cinsault", type: "grape", aliases: ["Cinsaut"] },
    { label: "Cornas", type: "appellation" },
    { label: "Crianza", type: "style" },
    { label: "Crozes Hermitage", type: "appellation" },
    { label: "Côte Rôtie", type: "appellation" },
    // Auf dem Etikett steht nur «Côtes du Rhône»; die Farbe entscheidet (Rosé: Riesling-Glas).
    { label: "Côtes du Rhône Rouge", type: "appellation", aliases: ["Côtes du Rhône"] },
    { label: "Côtes du Roussillon", type: "appellation" },
    { label: "Côtes du Ventoux", type: "appellation", aliases: ["Ventoux"] },
    { label: "Graciano", type: "grape" },
    { label: "Gran Reserva", type: "style" },
    { label: "Grenache/Garnacha", type: "grape", aliases: ["Garnatxa"] },
    { label: "Hermitage (rot)", type: "appellation" },
    { label: "Hermitage (weiss)", type: "appellation" },
    { label: "Kratošija", type: "grape" },
    { label: "Lagrein", type: "grape" },
    { label: "Madiran", type: "appellation" },
    { label: "Malbec", type: "grape", aliases: ["Côt"] },
    { label: "Montagny", type: "appellation", colors: ["weiss"] },
    { label: "Montsant", type: "appellation" },
    { label: "Mourvèdre", type: "grape", aliases: ["Monastrell", "Mataro"] },
    { label: "Nero d'Avola", type: "grape" },
    { label: "Norton", type: "grape" },
    { label: "Petite Sirah", type: "grape", aliases: ["Petite Syrah", "Durif"] },
    { label: "Pinotage", type: "grape" },
    { label: "Priorat", type: "appellation", aliases: ["Priorato"] },
    { label: "Refosco", type: "grape" },
    { label: "Ribera del Duero", type: "appellation" },
    { label: "Rioja", type: "appellation" },
    {
      label: "Sangiovese",
      type: "grape",
      aliases: ["Prugnolo Gentile", "Morellino", "Nielluccio"],
    },
    { label: "Saperavi", type: "grape" },
    { label: "St. Joseph (rot)", type: "appellation" },
    { label: "St. Laurent", type: "grape" },
    // SPEC: Syrah und Shiraz gehören hierher, auch aus der Neuen Welt – das Glas heisst so.
    { label: "Syrah Alte Welt", type: "grape", aliases: ["Syrah", "Shiraz"] },
    {
      label: "Tempranillo",
      type: "grape",
      aliases: [
        "Tinto Fino",
        "Tinta del País",
        "Cencibel",
        "Ull de Llebre",
        "Tinta Roriz",
        "Aragonez",
      ],
    },
    { label: "Teroldego", type: "grape" },
    { label: "Tinta de Toro", type: "grape" },
    { label: "Tinto Reserva", type: "style", aliases: ["Reserva"] },
    { label: "Touriga Nacional", type: "grape" },
    { label: "Valpolicella", type: "appellation" },
    {
      label: "Vino Nobile di Montepulciano",
      type: "appellation",
      aliases: ["Nobile di Montepulciano"],
    },
    { label: "Yamasachi", type: "grape" },
    { label: "Zweigelt", type: "grape", aliases: ["Rotburger"] },
  ]),

  ...entriesFor("sauvignon_blanc", "weiss", [
    { label: "Albariño", type: "grape", aliases: ["Alvarinho"] },
    { label: "Arneis", type: "grape" },
    { label: "Auslese (süss)", type: "style" },
    { label: "Bacchus", type: "grape" },
    // Barsac, Loupiac und Quarts de Chaume gibt es nur süss. Sie passen darum auch dann,
    // wenn beim Wein der Schalter «Süsswein» vergessen ging.
    { label: "Barsac", type: "appellation", sweet: "also" },
    { label: "Blanc du Bois", type: "grape" },
    { label: "Chasselas", type: "grape", aliases: ["Fendant", "Gutedel"] },
    { label: "Chenin Blanc", type: "grape", aliases: ["Chenin"] },
    { label: "Corvina", type: "grape", colors: ["rot"] },
    { label: "Coulée de Serrant", type: "appellation" },
    { label: "Furmint", type: "grape" },
    { label: "Gelber Muskateller", type: "grape" },
    { label: "Gewürztraminer", type: "grape" },
    // SPEC: «Lambrusco → rot, auch Schaumwein».
    { label: "Lambrusco", type: "grape", colors: ["rot"], sparkling: "also" },
    { label: "Loire (weiss)", type: "region" },
    { label: "Loupiac", type: "appellation", sweet: "also" },
    {
      label: "Malvazija Istriana",
      type: "grape",
      aliases: ["Malvasia Istriana", "Istrska Malvazija"],
    },
    { label: "Muskat-Ottonel", type: "grape", aliases: ["Muscat Ottonel"] },
    { label: "Muskateller", type: "grape", aliases: ["Muscat", "Moscato"] },
    // In der Schweiz heisst die Sorte Riesling-Silvaner. Rivaner ist bewusst kein Synonym:
    // Riedel führt ihn beim Riesling-Glas.
    {
      label: "Müller-Thurgau",
      type: "grape",
      aliases: [
        "Riesling-Sylvaner",
        "Riesling-Silvaner",
        "Riesling x Sylvaner",
        "Riesling x Silvaner",
      ],
    },
    { label: "Pouilly Fumé", type: "appellation", aliases: ["Blanc Fumé de Pouilly"] },
    { label: "Quarts de Chaume", type: "appellation", sweet: "also" },
    { label: "Sancerre", type: "appellation" },
    { label: "Sauvignon Blanc", type: "grape", aliases: ["Sauvignon", "Fumé Blanc"] },
    { label: "Sylvaner", type: "grape", aliases: ["Silvaner"] },
    { label: "Sémillon", type: "grape" },
    { label: "Tokaji (süss)", type: "appellation", aliases: ["Tokaj", "Tokajer"] },
    { label: "Tokaji (trocken)", type: "appellation", aliases: ["Tokaj", "Tokajer"] },
    { label: "Traminer", type: "grape" },
    { label: "Vermentino", type: "grape" },
    { label: "Vouvray", type: "appellation" },
  ]),

  ...entriesFor("riesling", "weiss", [
    { label: "Alsace Grand Cru", type: "appellation", aliases: ["Elsass Grand Cru"] },
    { label: "Bardolino", type: "appellation", colors: ["rot", "rose"] },
    { label: "Blauer Portugieser", type: "grape", colors: ["rot"], aliases: ["Portugieser"] },
    { label: "Bordeaux (weiss)", type: "region" },
    { label: "Catarratto", type: "grape" },
    { label: "Châteauneuf-du-Pape (weiss)", type: "appellation" },
    { label: "Côtes de Provence", type: "appellation", colors: ["rose", "weiss"] },
    {
      label: "Côtes du Rhône Rosé",
      type: "appellation",
      colors: ["rose"],
      aliases: ["Côtes du Rhône"],
    },
    { label: "Dolcetto", type: "grape", colors: ["rot"] },
    { label: "Dornfelder", type: "grape", colors: ["rot"] },
    { label: "Emir", type: "grape" },
    { label: "Godello", type: "grape" },
    { label: "Grüner Veltliner", type: "grape" },
    { label: "Jurançon Sec", type: "appellation" },
    { label: "Marsannay rosé", type: "appellation", colors: ["rose"], aliases: ["Marsannay"] },
    { label: "Mosel-Saar-Ruwer", type: "region", aliases: ["Mosel"] },
    { label: "Muscadine", type: "grape", colors: ["rot", "weiss", "rose"] },
    { label: "Narince", type: "grape" },
    { label: "Primitivo", type: "grape", colors: ["rot"] },
    { label: "Riesling", type: "grape", aliases: ["Rheinriesling", "Petit Rhin"] },
    // Eine Spätlese kann trocken oder süss sein; Riedel nennt sie ohne Zusatz.
    { label: "Riesling (Spätlese)", type: "style", sweet: "also" },
    { label: "Riesling Smaragd", type: "style" },
    { label: "Rivaner", type: "grape" },
    // SPEC: Der generische Eintrag greift für jeden Rosé ohne genaueren Treffer, ob trocken
    // oder süss. Schaumwein ist eine eigene Sorte Wein: Dafür nennt Riedel nur den
    // Rosé Champagne (Pinot-Noir-Glas).
    { label: "Rosé", type: "style", colors: ["rose"], sweet: "also", fallback: true },
    { label: "Scheurebe", type: "grape", aliases: ["Sämling 88"] },
    { label: "Schilcher", type: "style", colors: ["rose"] },
    { label: "Smaragd", type: "style" },
    { label: "Soave", type: "appellation" },
    { label: "Sıdalan", type: "grape" },
    { label: "Vernaccia", type: "grape" },
    {
      label: "Welschriesling",
      type: "grape",
      aliases: ["Riesling Italico", "Olaszrizling", "Graševina"],
    },
    { label: "Yapıncak", type: "grape" },
    { label: "Zierfandler", type: "grape", aliases: ["Spätrot"] },
    { label: "Zinfandel", type: "grape", colors: ["rot", "rose"] },
  ]),

  ...entriesFor("chardonnay", "weiss", [
    // «Burgunder» allein fehlt hier bewusst: Weisser und Grauer Burgunder sind Rebsorten.
    { label: "Burgundy (weiss)", type: "region", aliases: ["Burgund", "Bourgogne", "Borgogna"] },
    { label: "Chablis", type: "appellation" },
    { label: "Chardonnay (im Eichenfass gelagert)", type: "grape" },
    { label: "Corton-Charlemagne", type: "appellation" },
    { label: "Garnatxa Blanca", type: "grape", aliases: ["Garnacha Blanca", "Grenache Blanc"] },
    { label: "Meursault", type: "appellation" },
    { label: "Montrachet", type: "appellation" },
    { label: "Morillon (im Eichenfass gelagert)", type: "grape" },
    { label: "Pouilly-Fuissé", type: "appellation" },
  ]),
];

// --- Vergleichen -------------------------------------------------------------

/** Buchstaben, die sich nicht in Grundbuchstabe und Akzent zerlegen lassen. */
const SPECIAL_LETTERS: Record<string, string> = {
  ß: "ss",
  ı: "i",
  ø: "o",
  đ: "d",
  ł: "l",
  æ: "ae",
  œ: "oe",
};

/** «St.» = «Saint» (SPEC); dazu die weibliche und die deutsche Form. */
const SAINT: Record<string, string> = { st: "saint", ste: "sainte", sankt: "saint" };

/**
 * Macht Schreibweisen vergleichbar: Kleinschreibung, ohne Akzente und Sonderzeichen
 * (é→e, ğ→g, ı→i, ß→ss), Bindestriche und Satzzeichen als Leerzeichen, «St.» = «Saint».
 * So werden auch die Schlüssel in glass_rules gebildet.
 */
export function normalizeTerm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ßıøđłæœ]/g, (letter) => SPECIAL_LETTERS[letter])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((word) => SAINT[word] ?? word)
    .join(" ");
}

/** Suchwörter eines Eintrags: sein Name ohne Zusatz in Klammern, dazu die Synonyme. */
export function keysOf(entry: GlassEntry): string[] {
  if (entry.fallback) return [];
  const names = entry.label.replace(QUALIFIER, "").split("/");
  return [...new Set([...names, ...entry.aliases].map(normalizeTerm))].filter(Boolean);
}

type IndexedKey = {
  key: string;
  entry: GlassEntry;
  /** Platz in Riedels Liste */
  order: number;
  excluded: string[];
};

const INDEX: IndexedKey[] = RIEDEL_LIST.flatMap((entry, order) => {
  const excluded = (entry.exclude ?? []).map(normalizeTerm);
  return keysOf(entry).map((key) => ({ key, entry, order, excluded }));
});

const TYPE_RANK: Record<EntryType, number> = { appellation: 0, region: 1, grape: 2, style: 3 };

const NEW_WORLD = new Set(
  [
    "USA",
    "U.S.A.",
    "Vereinigte Staaten",
    "Vereinigte Staaten von Amerika",
    "United States",
    "United States of America",
    "Amerika",
    "Kanada",
    "Canada",
    "Chile",
    "Argentinien",
    "Argentina",
    "Uruguay",
    "Brasilien",
    "Brazil",
    "Südafrika",
    "South Africa",
    "Australien",
    "Australia",
    "Neuseeland",
    "New Zealand",
  ].map(normalizeTerm),
);

// --- Der Wein ----------------------------------------------------------------

/** Was die Zuordnung von einem Wein wissen muss. Zeilen aus `wines` passen direkt. */
export type WineForGlass = {
  name?: string | null;
  appellation?: string | null;
  region?: string | null;
  /** Rebsorten, Hauptsorte zuerst */
  grapes?: readonly string[] | null;
  color: WineColor;
  sparkling?: boolean | null;
  sweet?: boolean | null;
  /** Im Eichenfass ausgebaut; leer = unbekannt. Nur ein klares «nein» schliesst «im Eichenfass gelagert» aus. */
  oaked?: boolean | null;
  /** Nur für die Wahl zwischen Alter und Neuer Welt */
  country?: string | null;
};

function fits(condition: "only" | "also" | undefined, value: boolean): boolean {
  return condition === "also" || (condition === "only") === value;
}

/** Farb-Sperre und die übrigen Bedingungen eines Eintrags. */
function allows(entry: GlassEntry, wine: WineForGlass): boolean {
  return (
    entry.colors.includes(wine.color) &&
    fits(entry.sparkling, Boolean(wine.sparkling)) &&
    fits(entry.sweet, Boolean(wine.sweet)) &&
    (!entry.oaked || wine.oaked !== false)
  );
}

/** Ein Suchwort an einer Stelle im Text (Anfang und Ende als Zeichen). */
type Candidate = { item: IndexedKey; start: number; end: number };

/** Alle Stellen, an denen Suchwörter der Liste als ganze Wörter im Text stehen. */
function occurrences(text: string): Candidate[] {
  const padded = ` ${text} `;
  const found: Candidate[] = [];
  for (const item of INDEX) {
    const needle = ` ${item.key} `;
    for (
      let at = padded.indexOf(needle);
      at >= 0;
      at = padded.indexOf(needle, at + 1)
    ) {
      found.push({ item, start: at, end: at + item.key.length });
    }
  }
  return found;
}

/**
 * Der längste Treffer gewinnt («Vino Nobile di Montepulciano» vor «Montepulciano»).
 * Bei gleicher Länge: was weiter vorn im Text steht, dann Appellation vor Region vor
 * Rebsorte vor Stil, dann die passende Welt, zuletzt Riedels Reihenfolge.
 */
function isBetter(a: Candidate, b: Candidate, world: "old" | "new"): boolean {
  const order: [number, number][] = [
    [b.item.key.length, a.item.key.length],
    [a.start, b.start],
    [TYPE_RANK[a.item.entry.type], TYPE_RANK[b.item.entry.type]],
    [worldRank(a.item.entry, world), worldRank(b.item.entry, world)],
    [a.item.order, b.item.order],
  ];
  for (const [left, right] of order) {
    if (left !== right) return left < right;
  }
  return false;
}

function worldRank(entry: GlassEntry, world: "old" | "new"): number {
  return entry.world === undefined || entry.world === world ? 0 : 1;
}

/**
 * Bester Eintrag für einen Text. Ein Wort gehört dabei immer zum längsten Begriff der
 * Liste, in dem es steht: «Hermitage» in «Crozes-Hermitage» ist kein Hermitage und
 * «Sauvignon» in «Cabernet Sauvignon» kein Sauvignon Blanc – auch dann nicht, wenn der
 * längere Begriff wegen der Farbe nicht passt.
 */
function bestEntry(text: string, wine: WineForGlass, world: "old" | "new"): GlassEntry | null {
  const found = occurrences(text);
  const padded = ` ${text} `;
  let best: Candidate | null = null;
  for (const candidate of found) {
    const { item } = candidate;
    if (!allows(item.entry, wine)) continue;
    if (item.excluded.some((phrase) => padded.includes(` ${phrase} `))) continue;
    const partOfLonger = found.some(
      (other) =>
        other.item.key.length > item.key.length &&
        other.start < candidate.end &&
        candidate.start < other.end,
    );
    if (partOfLonger) continue;
    if (!best || isBetter(candidate, best, world)) best = candidate;
  }
  return best ? best.item.entry : null;
}

export type ListMatch = {
  entry: GlassEntry;
  /** Angabe des Weins, in der der Eintrag gefunden wurde. «fallback» = generischer Eintrag. */
  via: "appellation" | "region" | "grapes" | "name" | "fallback";
};

/**
 * Sucht den Wein in Riedels Liste: zuerst über die Appellation, dann die Region, dann
 * die Rebsorten (Hauptsorte zuerst), dann den Namen. Die erste Angabe mit einem Treffer
 * entscheidet. Kein Treffer: `null`.
 */
export function matchRiedelList(wine: WineForGlass): ListMatch | null {
  const world = wine.country && NEW_WORLD.has(normalizeTerm(wine.country)) ? "new" : "old";
  const fields: [ListMatch["via"], string | null | undefined][] = [
    ["appellation", wine.appellation],
    ["region", wine.region],
    ...(wine.grapes ?? []).map((grape): [ListMatch["via"], string] => ["grapes", grape]),
    ["name", wine.name],
  ];

  for (const [via, value] of fields) {
    const text = value ? normalizeTerm(value) : "";
    if (!text) continue;
    const entry = bestEntry(text, wine, world);
    if (entry) return { entry, via };
  }

  const fallback = RIEDEL_LIST.find((entry) => entry.fallback && allows(entry, wine));
  return fallback ? { entry: fallback, via: "fallback" } : null;
}

// --- Gelernte Regeln ---------------------------------------------------------

/** Eine Zeile aus `glass_rules`: eigene Regel («manuell») oder gemerkte KI-Antwort («ki»). */
export type GlassRule = Pick<
  Database["public"]["Tables"]["glass_rules"]["Row"],
  | "key_type"
  | "key"
  | "label"
  | "color"
  | "sparkling"
  | "sweet"
  | "glass"
  | "source"
  | "matched_entry"
  | "reason"
>;

/**
 * In dieser Reihenfolge werden die Angaben eines Weins mit den Regeln verglichen: die
 * Hauptrebsorte zuerst – sie sagt mehr über das Glas als eine weite Appellation
 * («Valais» reicht von Fendant bis Cornalin).
 */
const RULE_KEY_ORDER: readonly GlassRule["key_type"][] = ["grape", "appellation", "region"];

/**
 * Der Eintrag der Liste zu einem Namen, wie ihn die KI nennt: im Wortlaut der Liste oder
 * über ein Suchwort («Pinot Noir»). Passen mehrere Einträge mit verschiedenen Gläsern
 * («Bordeaux»), ist der Name nicht eindeutig: `null`.
 */
export function entryByName(name: string | null | undefined): GlassEntry | null {
  const wanted = normalizeTerm(name ?? "");
  if (!wanted) return null;
  const exact = RIEDEL_LIST.find((entry) => normalizeTerm(entry.label) === wanted);
  if (exact) return exact;
  const similar = RIEDEL_LIST.filter((entry) => keysOf(entry).includes(wanted));
  return similar.length > 0 && similar.every((entry) => entry.glass === similar[0].glass) ? similar[0] : null;
}

/**
 * Eine gemerkte Antwort der KI stützt sich auf einen Eintrag der Liste. Dann gilt dessen
 * Glas – auch bei älteren Antworten, in denen Eintrag und Glas nicht zusammenpassten.
 */
export function alignRule<T extends GlassRule>(rule: T): T {
  const entry = rule.source === "ki" ? entryByName(rule.matched_entry) : null;
  return entry && entry.glass !== rule.glass ? { ...rule, glass: entry.glass } : rule;
}

/** Steht im Text, dass es ein Rosé ist? */
export function namesRose(text: string): boolean {
  return /\b(rose|rosado|rosato)\b/.test(normalizeTerm(text));
}

/**
 * Ist es Champagner? Der ist immer Schaumwein und nie rot. «Coteaux Champenois» heissen die
 * stillen Weine der Gegend.
 */
export function namesChampagne(text: string): boolean {
  const term = normalizeTerm(text);
  return /\bchampagn(e|er)\b/.test(term) && !/\bchampenois\b/.test(term);
}

/** Verrät der Text einen Schaumwein? Für den Glas-Finder, der nur einen Namen kennt. */
export function namesSparkling(text: string): boolean {
  return (
    namesChampagne(text) ||
    /\b(cremant|prosecco|cava|sekt|franciacorta|spumante|schaumwein|sparkling|mousseux)\b/.test(normalizeTerm(text))
  );
}

/**
 * Welche Gläser die KI für einen Wein wählen darf, der nicht auf der Liste steht. Ein weisser
 * Wein bekommt nie ein Rotweinglas, ein weisser oder rosé Schaumwein immer das Riesling-
 * oder das Chardonnay-Glas (Rückmeldung vom 26.12.2026: «je nach Champagner»). Was Riedel
 * selbst nennt – Rosé Champagne und Blanc de Noirs im Pinot-Noir-Glas – bleibt davon unberührt.
 */
export function glassChoices(wine: Pick<WineForGlass, "color" | "sparkling">): readonly GlassKey[] {
  if (wine.color === "rot") return GLASS_KEYS;
  return wine.sparkling ? ["riesling", "chardonnay"] : ["sauvignon_blanc", "riesling", "chardonnay"];
}

/**
 * Zählt eine Regel noch? Eine eigene immer. Eine gemerkte Antwort der KI nur mit einem
 * erlaubten Glas und nie für Schaumwein: Dort entscheidet der Stil des Hauses, nicht die Rebsorte.
 */
export function ruleCounts(rule: Pick<GlassRule, "source" | "color" | "sparkling" | "glass">): boolean {
  return rule.source === "manuell" || (!rule.sparkling && glassChoices(rule).includes(rule.glass));
}

/** Der Eintrag der Liste, der einer Regel vorgeht. `null`: Die Regel füllt eine Lücke und zählt. */
export function listedInstead(rule: GlassRule): GlassEntry | null {
  const wine: WineForGlass = { color: rule.color, sparkling: rule.sparkling, sweet: rule.sweet };
  if (rule.key_type === "grape") wine.grapes = [rule.label];
  else wine[rule.key_type] = rule.label;
  return matchRiedelList(wine)?.entry ?? null;
}

/**
 * Sucht eine Regel für die Hauptrebsorte, die Appellation oder die Region des Weins.
 * Die Region zählt nur, wenn Rebsorte und Appellation fehlen: Für sich allein sagt sie
 * wenig über das Glas («Toskana» reicht vom Sangiovese bis zum Merlot).
 * Anders als bei Riedels Liste muss die Angabe genau übereinstimmen. Wie dort gilt eine
 * Regel nur für ihre Farbe, getrennt nach Still- und Schaumwein und nach trocken und süss.
 */
export function findRule(
  wine: WineForGlass,
  rules: readonly GlassRule[],
  source: GlassRule["source"],
): GlassRule | null {
  const values: Record<GlassRule["key_type"], string | null | undefined> = {
    appellation: wine.appellation,
    region: wine.appellation?.trim() || wine.grapes?.[0]?.trim() ? null : wine.region,
    grape: wine.grapes?.[0],
  };

  for (const keyType of RULE_KEY_ORDER) {
    const value = values[keyType];
    const key = value ? normalizeTerm(value) : "";
    if (!key) continue;
    const rule = rules.find(
      (candidate) =>
        candidate.source === source &&
        ruleCounts(candidate) &&
        candidate.key_type === keyType &&
        normalizeTerm(candidate.key) === key &&
        candidate.color === wine.color &&
        candidate.sparkling === Boolean(wine.sparkling) &&
        candidate.sweet === Boolean(wine.sweet),
    );
    if (rule) return rule;
  }
  return null;
}

// --- Die Empfehlung ----------------------------------------------------------

export type GlassRecommendation = {
  glass: GlassKey;
  /** «manuell» kommt hier nie heraus: Das ist die Wahl von Hand bei einem einzelnen Wein. */
  source: Exclude<GlassSource, "manuell">;
  /** Eintrag oder Regel, über die das Glas gefunden wurde (→ `glass_match`) */
  match: string | null;
  /** Begründung der KI (→ `glass_reason`) */
  reason: string | null;
};

/**
 * Standard ohne KI (SPEC §7): Schaumwein → Chardonnay; rot → Cabernet / Merlot;
 * weiss → Sauvignon Blanc, mit Holz → Chardonnay; rosé → Riesling.
 */
export function standardGlass(wine: WineForGlass): GlassKey {
  if (wine.sparkling) return "chardonnay";
  if (wine.color === "rot") return "cabernet_merlot";
  if (wine.color === "rose") return "riesling";
  return wine.oaked ? "chardonnay" : "sauvignon_blanc";
}

/**
 * Das Glas für einen Wein, ohne die KI zu fragen. Kommt «standard» zurück, steht der
 * Wein weder in einer Regel noch auf Riedels Liste – dann darf die KI gefragt werden.
 */
export function recommendGlass(
  wine: WineForGlass,
  rules: readonly GlassRule[] = [],
): GlassRecommendation {
  const listed = matchRiedelList(wine);
  if (listed) {
    return {
      glass: listed.entry.glass,
      source: "riedel_liste",
      match: listed.entry.label,
      reason: null,
    };
  }

  const own = findRule(wine, rules, "manuell");
  if (own) {
    return { glass: own.glass, source: "eigene_regel", match: own.label, reason: null };
  }

  const learned = findRule(wine, rules, "ki");
  if (learned) {
    return {
      glass: learned.glass,
      source: "ki",
      match: learned.matched_entry,
      reason: learned.reason,
    };
  }

  return { glass: standardGlass(wine), source: "standard", match: null, reason: null };
}

/**
 * Ehrliche Anzeige (SPEC §7): woher die Empfehlung kommt. Die Begründung der KI zeigt
 * die Oberfläche zusätzlich an.
 */
export function describeGlassSource(source: GlassSource, match?: string | null): string {
  switch (source) {
    case "riedel_liste":
      return match ? `Laut Riedel: passt zu ${match}` : "Laut Riedel";
    case "eigene_regel":
    case "manuell":
      return "Deine Wahl";
    case "ki":
      return match
        ? `Nicht auf Riedels Liste. Am ähnlichsten: ${match}`
        : "Nicht auf Riedels Liste";
    case "standard":
      return "Standard-Empfehlung";
  }
}
