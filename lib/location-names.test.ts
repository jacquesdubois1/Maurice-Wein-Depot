import { describe, expect, it } from "vitest";

import { LOCATION_MESSAGES, MAX_LOCATION_NAME, bottleWord, cleanLocationName, deleteBlocker, locationNameError } from "./location-names";

describe("Name eines Lagerorts", () => {
  it("wird aufgeräumt", () => {
    expect(cleanLocationName("  Keller   Bern ")).toBe("Keller Bern");
    expect(cleanLocationName(undefined)).toBe("");
    expect(cleanLocationName(42)).toBe("");
  });

  it("darf nicht leer sein", () => {
    expect(locationNameError("", [])).toBe(LOCATION_MESSAGES.empty);
  });

  it("darf nicht zu lang sein", () => {
    expect(locationNameError("a".repeat(MAX_LOCATION_NAME), [])).toBeNull();
    expect(locationNameError("a".repeat(MAX_LOCATION_NAME + 1), [])).toBe(LOCATION_MESSAGES.long);
  });

  it("darf es nicht schon geben, Gross- und Kleinschreibung egal", () => {
    expect(locationNameError("bern", ["Uetikon", "Bern"])).toBe(LOCATION_MESSAGES.taken);
    expect(locationNameError("ZÜRICH", ["zürich "])).toBe(LOCATION_MESSAGES.taken);
    expect(locationNameError("Zürich", ["Uetikon", "Bern"])).toBeNull();
  });
});

describe("Lagerort löschen", () => {
  it("geht nur ohne Bestand", () => {
    expect(deleteBlocker({ bottles: 3 }, 2)).toBe("Hier liegen noch 3 Flaschen. Ein Lagerort lässt sich erst löschen, wenn er leer ist.");
    expect(deleteBlocker({ bottles: 1 }, 2)).toBe("Hier liegt noch 1 Flasche. Ein Lagerort lässt sich erst löschen, wenn er leer ist.");
    expect(deleteBlocker({ bottles: 0 }, 2)).toBeNull();
  });

  it("der letzte bleibt", () => {
    expect(deleteBlocker({ bottles: 0 }, 1)).toBe(LOCATION_MESSAGES.last);
  });

  it("zählt Flaschen in Worten", () => {
    expect(bottleWord(0)).toBe("Keine Flaschen");
    expect(bottleWord(1)).toBe("1 Flasche");
    expect(bottleWord(12)).toBe("12 Flaschen");
  });
});
