// Beispieldaten für lokale Tests (SPEC §10): ein Konto mit elf Weinen – alle Farben,
// Schaumwein und Süsswein, beide Lagerorte, einer ausgetrunken. Das Glas kommt aus
// derselben Logik wie in der App (lib/glasses.ts).
//
//   tools/local-supabase/start.sh
//   npm run seed               # legt an, falls das Konto noch leer ist
//   npm run seed -- --reset    # löscht zuerst alle Weine und Regeln des Kontos
//
// Konto: keller@example.com / nur-lokal-zum-testen (änderbar mit SEED_EMAIL, SEED_PASSWORD).
// Läuft nur gegen die lokale Umgebung. «npm run seed» statt «node …», weil Node die
// TypeScript-Datei lib/glasses.ts direkt lädt (ab Node 22.18) und sonst bei jedem Lauf meldet,
// dass package.json keinen Modultyp nennt.
import { recommendGlass } from "../../lib/glasses.ts";
import { account, fail, wipe } from "./local.mjs";

const email = process.env.SEED_EMAIL ?? "keller@example.com";
const password = process.env.SEED_PASSWORD ?? "nur-lokal-zum-testen";

const { client, place } = await account(email, password);
if (!place.Uetikon || !place.Bern) fail("Lagerorte", "«Uetikon» und «Bern» fehlen in diesem Konto");

if (process.argv.includes("--reset")) await wipe(client);

const existing = await client.from("wines").select("id", { count: "exact", head: true });
if (existing.error) fail("Weine nicht lesbar", existing.error);
if (existing.count > 0) {
  console.log(`${email} hat schon ${existing.count} Weine – nichts geändert. Neu anlegen mit --reset.`);
  process.exit(0);
}

// Trinkfenster hängen am laufenden Jahr, damit die Beispiele jedes Jahr alle drei Stufen
// der Trinkreife zeigen. Die Wein-Info ist von Hand geschrieben (`bearbeitet`), nicht von
// der KI – beim Anlegen der Beispiele wird niemand gefragt.
const YEAR = Number(new Intl.DateTimeFormat("en", { timeZone: "Europe/Zurich", year: "numeric" }).format(new Date()));

/** Wein-Info zu einigen Beispielweinen, nach Name. */
const INFO = {
  Pauillac: {
    info_description:
      "Kräftiger Bordeaux vom linken Ufer mit Cabernet Sauvignon als Hauptsorte. Dunkle Frucht, Zedernholz und feste Tannine, die mit den Jahren weicher werden.",
    info_serving_temp: "17–18 °C",
    info_decant: "1 Stunde dekantieren",
    info_food: ["Lammgigot", "Entrecôte", "Hartkäse"],
    info_taste: [4, 1, 4, 5],
    info_drink_from: YEAR - 3,
    info_drink_until: YEAR + 12,
  },
  "Barolo Bricco delle Viole": {
    info_description:
      "Barolo aus Nebbiolo: hell in der Farbe, aber streng und tanninreich in der Jugend. Mit der Reife kommen Rosen, Teer und Trüffel dazu.",
    info_serving_temp: "16–18 °C",
    info_decant: "2 Stunden dekantieren",
    info_food: ["Brasato", "Risotto mit Pilzen", "Wild"],
    info_drink_from: YEAR + 2,
    info_drink_until: YEAR + 18,
  },
  "Petite Arvine": {
    info_description:
      "Walliser Spezialität: frischer Weisswein mit Grapefruit, Rhabarber und der typischen salzigen Note im Abgang.",
    info_serving_temp: "8–10 °C",
    info_decant: "Nicht nötig",
    info_food: ["Fisch", "Raclette", "Spargeln"],
    info_drink_from: YEAR - 3,
    info_drink_until: YEAR,
  },
  "Chablis 1er Cru Montmains": {
    info_description:
      "Chardonnay aus dem Norden des Burgunds, ohne spürbares Holz: straff, mineralisch, mit Zitrusfrucht.",
    info_serving_temp: "10–12 °C",
    info_food: ["Austern", "Fisch", "Geflügel"],
    info_drink_from: YEAR - 2,
    info_drink_until: YEAR + 4,
  },
};

/** [Wein, Bestand als { Ort: Anzahl oder [Anzahl, wo genau] }] */
const WINES = [
  [
    {
      producer: "Château Lynch-Bages",
      name: "Pauillac",
      vintage: 2015,
      country: "Frankreich",
      region: "Bordeaux",
      appellation: "Pauillac",
      grapes: ["Cabernet Sauvignon", "Merlot", "Cabernet Franc"],
      color: "rot",
      oaked: true,
      purchased_at: "Mövenpick Wein",
      purchase_price: 129,
      rating: 5,
      notes: "Zum 60. Geburtstag aufgehoben.\nMindestens eine Stunde vorher öffnen.",
    },
    { Uetikon: [4, "Keller, Regal 2"], Bern: 2 },
  ],
  [
    {
      producer: "G. D. Vajra",
      name: "Barolo Bricco delle Viole",
      vintage: 2018,
      country: "Italien",
      region: "Piemont",
      appellation: "Barolo",
      grapes: ["Nebbiolo"],
      color: "rot",
      oaked: true,
      purchased_at: "Weinhandlung am Küferweg",
      purchase_price: 78.5,
      rating: 4,
    },
    { Uetikon: [3, "Keller, Regal 1"] },
  ],
  [
    {
      producer: "Gantenbein",
      name: "Pinot Noir",
      vintage: 2020,
      country: "Schweiz",
      region: "Graubünden",
      grapes: ["Pinot Noir"],
      color: "rot",
      oaked: true,
      source_type: "geschenkt",
      gift_from: "Onkel Paul",
      rating: 5,
    },
    { Uetikon: [2, "Keller, Holzkiste"] },
  ],
  [
    {
      producer: "Cave du Rhodan",
      name: "Humagne Rouge",
      vintage: 2021,
      country: "Schweiz",
      region: "Wallis",
      grapes: ["Humagne Rouge"],
      color: "rot",
      purchased_at: "Direkt beim Weingut",
      purchase_price: 24,
    },
    { Uetikon: 2, Bern: 1 },
  ],
  [
    {
      producer: "Penfolds",
      name: "Bin 28 Shiraz",
      vintage: 2019,
      country: "Australien",
      region: "South Australia",
      grapes: ["Shiraz"],
      color: "rot",
      oaked: true,
      purchased_at: "Coop",
      purchase_price: 34.95,
      rating: 3,
      notes: "War gut zum Grillieren. Nachkaufen lohnt sich.",
    },
    // Ausgetrunken: bleibt gespeichert, erscheint nur mit «Ausgetrunkene anzeigen».
    { Uetikon: 0 },
  ],
  [
    {
      producer: "Domaine des Muses",
      name: "Petite Arvine",
      vintage: 2022,
      country: "Schweiz",
      region: "Wallis",
      grapes: ["Petite Arvine"],
      color: "weiss",
      oaked: false,
      purchased_at: "Direkt beim Weingut",
      purchase_price: 32,
      rating: 4,
    },
    { Bern: [3, "Kühlschrank im Keller"] },
  ],
  [
    {
      producer: "Cloudy Bay",
      name: "Sauvignon Blanc",
      vintage: 2023,
      country: "Neuseeland",
      region: "Marlborough",
      grapes: ["Sauvignon Blanc"],
      color: "weiss",
      oaked: false,
      purchased_at: "Coop",
      purchase_price: 29.95,
    },
    { Bern: 6 },
  ],
  [
    {
      producer: "Domaine William Fèvre",
      name: "Chablis 1er Cru Montmains",
      vintage: 2021,
      country: "Frankreich",
      region: "Burgund",
      appellation: "Chablis",
      grapes: ["Chardonnay"],
      color: "weiss",
      purchased_at: "Mövenpick Wein",
      purchase_price: 46,
    },
    { Uetikon: [5, "Keller, Regal 3"] },
  ],
  [
    {
      producer: "Dr. Loosen",
      name: "Wehlener Sonnenuhr Riesling Spätlese",
      vintage: 2019,
      country: "Deutschland",
      region: "Mosel",
      grapes: ["Riesling"],
      color: "weiss",
      sweet: true,
      source_type: "geschenkt",
      gift_from: "Familie Keller",
    },
    { Uetikon: 2 },
  ],
  [
    {
      producer: "Château d’Esclans",
      name: "Whispering Angel",
      vintage: 2023,
      country: "Frankreich",
      region: "Provence",
      appellation: "Côtes de Provence",
      grapes: ["Grenache", "Cinsault", "Rolle"],
      color: "rose",
      purchased_at: "Globus",
      purchase_price: 25.9,
    },
    { Bern: 4 },
  ],
  [
    {
      producer: "Bollinger",
      name: "Special Cuvée Brut",
      vintage: null,
      country: "Frankreich",
      region: "Champagne",
      appellation: "Champagne",
      grapes: ["Pinot Noir", "Chardonnay", "Meunier"],
      color: "weiss",
      sparkling: true,
      source_type: "geschenkt",
      gift_from: null,
      rating: 4,
    },
    { Uetikon: 1 },
  ],
];

for (const [wine, stock] of WINES) {
  const glass = recommendGlass(wine);
  const result = await client.rpc("create_wine", {
    p_wine: {
      ...wine,
      ...(INFO[wine.name] ? { ...INFO[wine.name], info_source: "bearbeitet" } : {}),
      glass: glass.glass,
      glass_source: glass.source,
      glass_match: glass.match,
      glass_reason: glass.reason,
    },
    p_stock: Object.entries(stock).map(([name, entry]) => {
      const [count, detail] = Array.isArray(entry) ? entry : [entry, null];
      return { location_id: place[name], bottle_count: count, location_detail: detail };
    }),
  });
  if (result.error) fail(`«${wine.name}» nicht angelegt`, result.error);
  console.log(`  ${wine.producer} ${wine.name} → ${glass.glass} (${glass.source})`);
}

console.log(`\n${WINES.length} Weine für ${email} angelegt. Passwort: ${password}`);
