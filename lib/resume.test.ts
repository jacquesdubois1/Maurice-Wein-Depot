import { describe, expect, it } from "vitest";

import { STALE_AFTER_MS, isFormPath, shouldRefreshOnReturn } from "./resume";
import { TEXT_SIZE_KEY, TEXT_SIZE_SCRIPT, readTextSize } from "./text-size";

describe("Zurück aus dem Hintergrund", () => {
  const long = STALE_AFTER_MS + 1;

  it("Nach einer Pause wird neu geladen", () => {
    expect(shouldRefreshOnReturn({ pathname: "/", hiddenForMs: long, online: true })).toBe(true);
    expect(shouldRefreshOnReturn({ pathname: "/wein/abc", hiddenForMs: long, online: true })).toBe(true);
    expect(shouldRefreshOnReturn({ pathname: "/merkliste", hiddenForMs: long, online: true })).toBe(true);
  });

  it("Nach einem kurzen Blick auf eine andere App nicht", () => {
    expect(shouldRefreshOnReturn({ pathname: "/", hiddenForMs: 5_000, online: true })).toBe(false);
    expect(shouldRefreshOnReturn({ pathname: "/", hiddenForMs: Number.NaN, online: true })).toBe(false);
  });

  it("Ohne Verbindung nicht", () => {
    expect(shouldRefreshOnReturn({ pathname: "/", hiddenForMs: long, online: false })).toBe(false);
  });

  it("In einem Formular nie", () => {
    for (const pathname of ["/wein/neu", "/wein/abc/bearbeiten", "/merkliste/neu", "/merkliste/abc/bearbeiten/", "/login"]) {
      expect(isFormPath(pathname), pathname).toBe(true);
      expect(shouldRefreshOnReturn({ pathname, hiddenForMs: long, online: true }), pathname).toBe(false);
    }
    expect(isFormPath("/wein/neuland")).toBe(false);
  });
});

describe("Schriftgrösse", () => {
  it("Normal ist der Standard", () => {
    expect(readTextSize(null)).toBe("normal");
    expect(readTextSize("")).toBe("normal");
    expect(readTextSize("riesig")).toBe("normal");
    expect(readTextSize("gross")).toBe("gross");
    expect(readTextSize("klein")).toBe("klein");
  });

  it("Das Skript liest denselben Schlüssel und kommt ohne Anführungszeichen-Fallen aus", () => {
    expect(TEXT_SIZE_SCRIPT).toContain(JSON.stringify(TEXT_SIZE_KEY));
    expect(TEXT_SIZE_SCRIPT).not.toContain("</");
    expect(() => new Function(TEXT_SIZE_SCRIPT)).not.toThrow();
  });
});
