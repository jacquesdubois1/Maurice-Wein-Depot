import { describe, expect, it } from "vitest";

import { duplicateKey, findDuplicate } from "./duplicates";

const pichon = { id: "1", producer: "Château Pichon-Baron", name: "Pauillac", vintage: 2015 };
const fendant = { id: "2", producer: null, name: "Fendant", vintage: null };

describe("findDuplicate", () => {
  it("findet denselben Wein trotz anderer Schreibweise", () => {
    expect(
      findDuplicate({ producer: "  chateau PICHON baron ", name: "pauillac", vintage: 2015 }, [fendant, pichon]),
    ).toBe(pichon);
  });

  it("ein anderer Jahrgang ist ein anderer Wein", () => {
    expect(findDuplicate({ producer: "Château Pichon-Baron", name: "Pauillac", vintage: 2016 }, [pichon])).toBeNull();
    expect(findDuplicate({ producer: "Château Pichon-Baron", name: "Pauillac", vintage: null }, [pichon])).toBeNull();
  });

  it("ein anderer Produzent oder Name ist ein anderer Wein", () => {
    expect(findDuplicate({ producer: "Château Latour", name: "Pauillac", vintage: 2015 }, [pichon])).toBeNull();
    expect(findDuplicate({ producer: "Château Pichon-Baron", name: "Les Tourelles", vintage: 2015 }, [pichon])).toBeNull();
  });

  it("ohne Produzent und ohne Jahrgang zählt der Name allein", () => {
    expect(findDuplicate({ producer: "", name: "FENDANT", vintage: null }, [pichon, fendant])).toBe(fendant);
    expect(findDuplicate({ producer: "Provins", name: "Fendant", vintage: null }, [fendant])).toBeNull();
  });

  it("«St.» und «Saint» sind dasselbe", () => {
    expect(duplicateKey({ producer: null, name: "St. Saphorin", vintage: 2022 })).toBe(
      duplicateKey({ producer: null, name: "Saint-Saphorin", vintage: 2022 }),
    );
  });
});
