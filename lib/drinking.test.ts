import { describe, expect, it } from "vitest";

import { drinkShort, drinkStatus, drinkWindowText, zurichYear } from "./drinking";

describe("drinkStatus", () => {
  it("ohne Trinkfenster gibt es kein Badge", () => {
    expect(drinkStatus({ from: null, until: null }, 2026)).toBeNull();
  });

  it("vor dem Fenster: noch lagern", () => {
    expect(drinkStatus({ from: 2028, until: 2035 }, 2026)).toBe("lagern");
    expect(drinkStatus({ from: 2027, until: 2035 }, 2026)).toBe("lagern");
  });

  it("im Fenster: trinkreif, vom ersten Jahr an", () => {
    expect(drinkStatus({ from: 2026, until: 2035 }, 2026)).toBe("reif");
    expect(drinkStatus({ from: 2020, until: 2035 }, 2034)).toBe("reif");
  });

  it("im letzten Jahr des Fensters und danach: bald trinken", () => {
    expect(drinkStatus({ from: 2020, until: 2026 }, 2026)).toBe("bald");
    expect(drinkStatus({ from: 2020, until: 2024 }, 2026)).toBe("bald");
  });

  it("ein Fenster von einem einzigen Jahr: in diesem Jahr bald trinken", () => {
    expect(drinkStatus({ from: 2026, until: 2026 }, 2025)).toBe("lagern");
    expect(drinkStatus({ from: 2026, until: 2026 }, 2026)).toBe("bald");
  });

  it("nur ein Ende bekannt", () => {
    expect(drinkStatus({ from: 2028, until: null }, 2026)).toBe("lagern");
    expect(drinkStatus({ from: 2020, until: null }, 2040)).toBe("reif");
    expect(drinkStatus({ from: null, until: 2030 }, 2026)).toBe("reif");
    expect(drinkStatus({ from: null, until: 2026 }, 2026)).toBe("bald");
  });
});

describe("drinkWindowText", () => {
  it("schreibt das Fenster in Worten", () => {
    expect(drinkWindowText({ from: 2026, until: 2034 })).toBe("2026 bis 2034");
    expect(drinkWindowText({ from: 2026, until: null })).toBe("ab 2026");
    expect(drinkWindowText({ from: null, until: 2034 })).toBe("bis 2034");
    expect(drinkWindowText({ from: 2030, until: 2030 })).toBe("2030");
    expect(drinkWindowText({ from: null, until: null })).toBeNull();
  });
});

describe("Das laufende Jahr", () => {
  it("richtet sich nach der Uhr in der Schweiz", () => {
    // 31.12.2026, 23:30 Uhr Weltzeit: In Zürich ist schon Neujahr.
    expect(zurichYear(new Date("2026-12-31T23:30:00Z"))).toBe(2027);
    expect(zurichYear(new Date("2026-12-31T22:30:00Z"))).toBe(2026);
    expect(zurichYear(new Date("2026-06-30T12:00:00Z"))).toBe(2026);
  });
});

describe("drinkShort", () => {
  it("nennt vor dem Fenster den Beginn, danach das Ende", () => {
    expect(drinkShort({ from: 2028, until: 2035 }, 2026)).toBe("ab 2028");
    expect(drinkShort({ from: 2020, until: 2035 }, 2026)).toBe("bis 2035");
    expect(drinkShort({ from: 2020, until: null }, 2026)).toBe("ab 2020");
    expect(drinkShort({ from: null, until: 2030 }, 2026)).toBe("bis 2030");
    expect(drinkShort({ from: null, until: null }, 2026)).toBeNull();
  });
});
