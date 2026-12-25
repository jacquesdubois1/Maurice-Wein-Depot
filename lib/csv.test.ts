import { describe, expect, it } from "vitest";

import { cellarCsv, csvCell, exportFileName, toCsv, wishlistCsv, type ExportWine, type ExportWish } from "./csv";

const UETIKON = { id: "u", name: "Uetikon" };
const BERN = { id: "b", name: "Bern" };

const wine: ExportWine = {
  producer: "Tenuta Montebello",
  name: "Barolo Riserva",
  vintage: 2016,
  color: "rot",
  sparkling: false,
  sweet: false,
  oaked: true,
  country: "Italien",
  region: "Piemont",
  appellation: "Barolo",
  grapes: ["Nebbiolo"],
  glass: "pinot_noir",
  rating: 4,
  notes: "Zum Rindsfilet; sehr gut",
  info_description: "Kräftig",
  info_serving_temp: "16–18 °C",
  info_decant: "1 Stunde",
  info_food: ["Wild", "Trüffel"],
  info_drink_from: 2024,
  info_drink_until: 2040,
  created_at: "2026-12-20T23:30:00+00:00",
  source_type: "gekauft",
  purchased_at: "Kronenhalle",
  purchase_price: 48,
  gift_from: null,
  stock: [
    { locationId: "u", count: 3, detail: "Regal 2" },
    { locationId: "b", count: 1, detail: null },
  ],
};

/** Liest die Datei zurück, wie Excel es täte: Zeilen aus Zellen, Einfassungen aufgelöst. */
function read(csv: string): string[][] {
  const text = csv.replace(/^\uFEFF/, "");
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        row[row.length - 1] += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else row[row.length - 1] += char;
    } else if (char === '"') quoted = true;
    else if (char === ";") row.push("");
    else if (char === "\r" && text[i + 1] === "\n") {
      rows.push([""]);
      i += 1;
    } else row[row.length - 1] += char;
  }
  rows.pop();
  return rows;
}

describe("Zellen", () => {
  it("Leeres bleibt leer, Zahlen bleiben Zahlen", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(2016)).toBe("2016");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(Number.NaN)).toBe("");
    expect(csvCell(true)).toBe("ja");
  });

  it("Strichpunkt, Anführungszeichen und Zeilenumbruch werden eingefasst", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('Er sagte "gut"')).toBe('"Er sagte ""gut"""');
    expect(csvCell("erste\nzweite")).toBe('"erste\nzweite"');
    expect(csvCell("Château d'Yquem")).toBe("Château d'Yquem");
  });

  it("Was wie eine Formel aussieht, wird entschärft", () => {
    expect(csvCell("=SUMME(A1:A9)")).toBe("'=SUMME(A1:A9)");
    expect(csvCell("+41 44 123")).toBe("'+41 44 123");
    expect(csvCell("-10 % Rabatt")).toBe("'-10 % Rabatt");
    expect(csvCell("@import")).toBe("'@import");
    expect(csvCell('=HYPERLINK("http://x";"y")')).toBe('"\'=HYPERLINK(""http://x"";""y"")"');
  });

  it("Die Datei beginnt mit dem BOM und endet mit einer Zeilenschaltung", () => {
    const csv = toCsv(["A", "B"], [[1, "x"]]);
    expect(csv).toBe("\uFEFFA;B\r\n1;x\r\n");
  });
});

describe("Keller", () => {
  it("Eine Bestandsspalte pro Lagerort und das Total", () => {
    const [header, row] = read(cellarCsv([wine], [UETIKON, BERN]));
    expect(header.slice(11, 15)).toEqual(["Bestand Uetikon", "Bestand Bern", "Bestand total", "Platz Uetikon"]);
    expect(row.slice(11, 15)).toEqual(["3", "1", "4", "Regal 2"]);
    expect(header).toHaveLength(row.length);
  });

  it("Ein Ort ohne Flaschen dieses Weins steht mit 0 da", () => {
    const csv = cellarCsv([{ ...wine, stock: [{ locationId: "b", count: 2, detail: null }] }], [UETIKON, BERN]);
    const [header, row] = read(csv);
    expect(header).not.toContain("Platz Uetikon");
    expect(row.slice(11, 14)).toEqual(["0", "2", "2"]);
  });

  it("Die Angaben zum Wein stehen in lesbaren Worten da", () => {
    const [header, row] = read(cellarCsv([wine], [UETIKON, BERN]));
    const value = (name: string) => row[header.indexOf(name)];
    expect(value("Farbe")).toBe("Rot");
    expect(value("Im Holz ausgebaut")).toBe("ja");
    expect(value("Glas")).toBe("RIEDEL Performance Pinot Noir");
    expect(value("Preis pro Flasche (CHF)")).toBe("48.00");
    expect(value("Notizen")).toBe("Zum Rindsfilet; sehr gut");
    expect(value("Trinkreif bis")).toBe("2040");
    // 23:30 Uhr UTC ist in Zürich schon der nächste Tag.
    expect(value("Erfasst am")).toBe("21.12.2026");
  });

  it("Ein leerer Keller ergibt nur die Kopfzeile", () => {
    expect(read(cellarCsv([], [UETIKON]))).toHaveLength(1);
  });

  it("Ein Name, der wie eine Formel beginnt, wird entschärft", () => {
    const [, row] = read(cellarCsv([{ ...wine, name: "=cmd|' /C calc'!A0" }], [UETIKON]));
    expect(row[1].startsWith("'=")).toBe(true);
  });
});

describe("Merkliste", () => {
  const wish: ExportWish = {
    ...wine,
    color: null,
    glass: null,
    oaked: null,
    seen_at: "Kronenhalle",
    seen_on: "2026-12-21",
    price_seen: 48.5,
    buy_url: "https://weinhandlung.ch/barolo",
    bought_at: null,
  };

  it("Wo, wann und zu welchem Preis", () => {
    const [header, row] = read(wishlistCsv([wish]));
    const value = (name: string) => row[header.indexOf(name)];
    expect(value("Entdeckt bei")).toBe("Kronenhalle");
    expect(value("Entdeckt am")).toBe("21.12.2026");
    expect(value("Preis (CHF)")).toBe("48.50");
    expect(value("Shop-Link")).toBe("https://weinhandlung.ch/barolo");
    expect(value("Gekauft am")).toBe("");
    expect(value("Farbe")).toBe("");
    expect(value("Glas")).toBe("");
    expect(value("Im Holz ausgebaut")).toBe("");
  });
});

describe("Dateiname", () => {
  it("trägt das Datum in Zürich", () => {
    expect(exportFileName("keller", new Date("2026-12-20T23:30:00Z"))).toBe("wein-depot-keller-2026-12-21.csv");
    expect(exportFileName("merkliste", new Date("2026-06-01T10:00:00Z"))).toBe("wein-depot-merkliste-2026-06-01.csv");
  });
});
