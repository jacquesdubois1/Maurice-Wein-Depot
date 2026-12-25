import { describe, expect, it } from "vitest";

import { parseTaste, readTaste, tasteRows, tasteText } from "./taste";

describe("Geschmacksprofil", () => {
  it("übernimmt nur ganze Zahlen von 1 bis 5", () => {
    expect(readTaste([4, 1, 4, 5])).toEqual([4, 1, 4, 5]);
    expect(readTaste([4, 9, null, 2.5])).toEqual([4, 0, 0, 0]);
    expect(readTaste([0, 0, 0, 0])).toBeNull();
    expect(readTaste([1, 2, 3])).toBeNull();
    expect(readTaste("4,1,4,5")).toBeNull();
  });

  it("übersteht den Weg durchs Formular", () => {
    expect(tasteText([4, 1, 0, 5])).toBe("4,1,0,5");
    expect(parseTaste("4,1,0,5")).toEqual([4, 1, 0, 5]);
    expect(tasteText(null)).toBe("");
    expect(parseTaste("")).toBeNull();
    expect(parseTaste("kaputt")).toBeNull();
  });

  it("lässt unbekannte Angaben weg", () => {
    expect(tasteRows([3, 1, 0, 2]).map((row) => row.left)).toEqual(["Weich", "Trocken", "Leicht"]);
    expect(tasteRows(null)).toEqual([]);
  });
});
