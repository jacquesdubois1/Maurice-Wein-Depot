import { describe, expect, it } from "vitest";

import { activeTabId, backTarget, isScanStep, SCAN_GOALS, TABS } from "./navigation";

describe("Tab-Leiste", () => {
  it("hat genau die vier Bereiche aus der Spezifikation, die Merkliste zuerst", () => {
    expect(TABS.map((tab) => tab.label)).toEqual([
      "Merkliste",
      "Keller",
      "Gläser",
      "Mehr",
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

  it("fragt beim Scan zuerst nach dem Ziel", () => {
    expect(SCAN_GOALS.map((goal) => goal.href)).toEqual(["/wein/neu", "/merkliste/neu", "/glas-finder"]);
  });

  it("ersetzt beim erneuten Wählen die falsche Seite, sonst nicht", () => {
    for (const path of ["/scan", "/wein/neu", "/merkliste/neu"]) expect(isScanStep(path)).toBe(true);
    for (const path of ["/", "/merkliste", "/wein/0b0e7a52", "/glas-finder"]) expect(isScanStep(path)).toBe(false);
  });
});

describe("Weg zurück im Kopf", () => {
  it("steht nur auf der Seite eines Weins", () => {
    expect(backTarget("/wein/0b0e7a52")).toMatchObject({ href: "/", name: "Zum Keller" });
    expect(backTarget("/merkliste/0b0e7a52")).toMatchObject({ href: "/merkliste", name: "Zur Merkliste" });
    for (const path of ["/", "/merkliste", "/wein/neu", "/merkliste/neu", "/wein/0b0e7a52/bearbeiten", "/einstellungen"]) {
      expect(backTarget(path)).toBeNull();
    }
  });
});
