import { describe, expect, it } from "vitest";

import { activeTabId, TABS } from "./navigation";

describe("Tab-Leiste", () => {
  it("hat genau die vier Bereiche aus der Spezifikation, in dieser Reihenfolge", () => {
    expect(TABS.map((tab) => tab.label)).toEqual([
      "Keller",
      "Merkliste",
      "Glas-Finder",
      "Einstellungen",
    ]);
  });

  it("hebt den passenden Tab hervor", () => {
    expect(activeTabId("/")).toBe("keller");
    expect(activeTabId("/merkliste")).toBe("merkliste");
    expect(activeTabId("/merkliste/neu")).toBe("merkliste");
    expect(activeTabId("/glas-finder")).toBe("glas-finder");
    expect(activeTabId("/einstellungen")).toBe("einstellungen");
  });

  it("zählt die Seiten eines Weins zum Keller", () => {
    expect(activeTabId("/wein/neu")).toBe("keller");
    expect(activeTabId("/wein/0b0e7a52-6f0c-4c1e-9d2a-3f1b2c4d5e6f")).toBe("keller");
    expect(activeTabId("/wein/0b0e7a52-6f0c-4c1e-9d2a-3f1b2c4d5e6f/bearbeiten")).toBe("keller");
  });

  it("hebt bei unbekannten oder nur ähnlichen Adressen nichts hervor", () => {
    expect(activeTabId("/login")).toBeNull();
    expect(activeTabId("/weinkarte")).toBeNull();
    expect(activeTabId("/merkliste-alt")).toBeNull();
    expect(activeTabId("/gibt-es-nicht")).toBeNull();
  });
});
