import { describe, expect, it } from "vitest";

import { WINE_MESSAGES, isGone, isUnreachable, wineErrorMessage } from "./wine-errors";

describe("Fehler beim Speichern", () => {
  it("erkennt, wenn der Server nicht erreichbar ist", () => {
    expect(isUnreachable(new TypeError("Failed to fetch"))).toBe(true);
    expect(isUnreachable({ name: "ServiceUnreachableError" })).toBe(true);
    expect(isUnreachable({ name: "AuthRetryableFetchError", status: 0 })).toBe(true);
    // So meldet supabase-js einen Aufruf, der gar nicht ankam
    expect(isUnreachable({ message: "TypeError: fetch failed", details: "", hint: "", code: "" })).toBe(true);
    // PostgREST ohne Datenbank
    expect(isUnreachable({ code: "PGRST002", message: "Could not query the database for the schema cache" })).toBe(true);
  });

  it("hält andere Fehler nicht für eine Störung der Verbindung", () => {
    expect(isUnreachable({ code: "23503", message: "violates foreign key constraint" })).toBe(false);
    expect(isUnreachable({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isUnreachable(new Error("fetch failed"))).toBe(true);
    expect(isUnreachable(new Error("irgendetwas"))).toBe(false);
    expect(isUnreachable(null)).toBe(false);
    expect(isUnreachable("fetch failed")).toBe(false);
  });

  it("erkennt eine Buchung auf etwas, das inzwischen gelöscht wurde", () => {
    expect(isGone({ code: "23503", message: "violates foreign key constraint" })).toBe(true);
    expect(isGone({ code: "23514" })).toBe(false);
    expect(isGone(new TypeError("Failed to fetch"))).toBe(false);
    expect(isGone(null)).toBe(false);
  });

  it("übersetzt in einen Satz ohne Fachbegriffe", () => {
    expect(wineErrorMessage(new TypeError("Failed to fetch"), WINE_MESSAGES.saveFailed)).toBe(
      WINE_MESSAGES.unreachable,
    );
    expect(wineErrorMessage({ code: "23503" }, WINE_MESSAGES.saveFailed)).toBe(WINE_MESSAGES.locationGone);
    expect(wineErrorMessage({ code: "23514" }, WINE_MESSAGES.saveFailed)).toBe(WINE_MESSAGES.saveFailed);
    expect(wineErrorMessage(undefined, WINE_MESSAGES.stockFailed)).toBe(WINE_MESSAGES.stockFailed);
  });

  it("schreibt jede Meldung als ganzen Satz, ohne Ausrufezeichen und ohne Eszett", () => {
    for (const message of Object.values(WINE_MESSAGES)) {
      expect(message).toMatch(/\.$/);
      expect(message).not.toMatch(/[!ß]/);
    }
  });
});
