import { describe, expect, it } from "vitest";

import { buyLinks, normalizeShopUrl, searchTerms, shopName } from "./buy-links";

describe("Suchwörter", () => {
  it("nimmt Produzent und Name", () => {
    expect(searchTerms({ producer: "Château Lynch-Bages", name: "Pauillac" })).toEqual([
      "Château",
      "Lynch-Bages",
      "Pauillac",
    ]);
  });

  it("wiederholt kein Wort, wenn der Produzent im Namen steht", () => {
    expect(searchTerms({ producer: "Gantenbein", name: "Gantenbein Pinot Noir" })).toEqual([
      "Gantenbein",
      "Pinot",
      "Noir",
    ]);
  });

  it("kommt ohne Produzent aus", () => {
    expect(searchTerms({ producer: null, name: "  Tignanello " })).toEqual(["Tignanello"]);
  });
});

describe("Kauf-Links (SPEC §8)", () => {
  const wine = { producer: "Château Lynch-Bages", name: "Pauillac", vintage: 2015 };

  it("baut Vivino, Google Shopping und Wine-Searcher aus Produzent, Name und Jahrgang", () => {
    const links = buyLinks(wine);
    expect(links.map((link) => link.id)).toEqual(["vivino", "google", "wine-searcher"]);
    expect(links[0].href).toBe(
      "https://www.vivino.com/search/wines?q=Ch%C3%A2teau%20Lynch-Bages%20Pauillac%202015",
    );
    expect(links[2].href).toBe("https://www.wine-searcher.com/find/ch%C3%A2teau+lynch-bages+pauillac/2015");
  });

  it("sucht bei Google Shopping mit dem Zusatz «kaufen Schweiz»", () => {
    const google = buyLinks(wine).find((link) => link.id === "google");
    const url = new URL(google?.href ?? "");
    expect(url.origin + url.pathname).toBe("https://www.google.com/search");
    expect(url.searchParams.get("udm")).toBe("28");
    expect(url.searchParams.get("q")).toBe("Château Lynch-Bages Pauillac 2015 kaufen Schweiz");
  });

  it("lässt den Jahrgang weg, wenn keiner da ist", () => {
    const links = buyLinks({ producer: null, name: "Fendant" });
    expect(links[0].href).toBe("https://www.vivino.com/search/wines?q=Fendant");
    expect(links[2].href).toBe("https://www.wine-searcher.com/find/fendant");
  });

  it("stellt den eigenen Shop-Link voran, falls hinterlegt", () => {
    const links = buyLinks(wine, "www.weinhandlung.ch/pauillac-2015");
    expect(links[0]).toMatchObject({
      id: "shop",
      label: "weinhandlung.ch",
      href: "https://www.weinhandlung.ch/pauillac-2015",
    });
    expect(links).toHaveLength(4);
  });

  it("verschlüsselt Sonderzeichen, damit nichts aus der Adresse ausbricht", () => {
    const links = buyLinks({ producer: "A&B", name: "Cuvée #1 / Réserve?", vintage: null });
    for (const link of links) {
      expect(() => new URL(link.href)).not.toThrow();
      expect(link.href).not.toContain("#");
      expect(link.href).not.toContain(" ");
    }
    expect(links[2].href).toBe("https://www.wine-searcher.com/find/a%26b+cuv%C3%A9e+%231+%2F+r%C3%A9serve%3F");
  });
});

describe("Eigener Shop-Link", () => {
  it("nimmt gewöhnliche Adressen und ergänzt «https://»", () => {
    expect(normalizeShopUrl("https://shop.example.ch/wein?id=3")).toBe("https://shop.example.ch/wein?id=3");
    expect(normalizeShopUrl(" weinhandlung.ch ")).toBe("https://weinhandlung.ch/");
    expect(normalizeShopUrl("http://alt.example.ch")).toBe("http://alt.example.ch/");
  });

  it("weist alles andere ab", () => {
    expect(normalizeShopUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeShopUrl("data:text/html,x")).toBeNull();
    expect(normalizeShopUrl("mailto:jemand@example.ch")).toBeNull();
    expect(normalizeShopUrl("nur ein wort mit leerzeichen")).toBeNull();
    expect(normalizeShopUrl("weinhandlung")).toBeNull();
    expect(normalizeShopUrl("")).toBeNull();
    expect(normalizeShopUrl(null)).toBeNull();
  });

  it("zeigt den Namen des Shops ohne «www.»", () => {
    expect(shopName("https://www.weinhandlung.ch/pauillac")).toBe("weinhandlung.ch");
  });
});
