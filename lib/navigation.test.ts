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

  it("hebt bei unbekannten oder nur ähnlichen Adressen nichts hervor", () => {
    expect(activeTabId("/login")).toBeNull();
    expect(activeTabId("/merkliste-alt")).toBeNull();
    expect(activeTabId("/gibt-es-nicht")).toBeNull();
  });
});
