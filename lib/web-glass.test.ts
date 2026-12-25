import { afterEach, describe, expect, it, vi } from "vitest";

import type { GlassRule } from "@/lib/glasses";
import type { ScannedWine } from "@/lib/scan";

import { fetchWebGlass, needsWebGlass } from "./web-glass";

const wine = (fields: Partial<ScannedWine>): ScannedWine => ({
  producer: null, name: "Wein", vintage: null, country: null, region: null, appellation: null, grapes: [],
  color: null, sparkling: null, sweet: null, oaked: null, info: null, ...fields,
});
const rule = (source: GlassRule["source"]): GlassRule => ({
  key_type: "grape", key: "gamaret", label: "Gamaret", color: "rot", sparkling: false, sweet: false,
  glass: "pinot_noir", source, matched_entry: null, reason: null,
});

describe("Glas im Internet suchen", () => {
  it("nur, wenn weder Riedels Liste noch eine eigene Regel das Glas nennt", () => {
    const gamaret = wine({ grapes: ["Gamaret"] });
    expect(needsWebGlass(gamaret, "rot", [])).toBe(true);
    expect(needsWebGlass(gamaret, "rot", [rule("ki")])).toBe(true);
    expect(needsWebGlass(gamaret, "rot", [rule("manuell")])).toBe(false);
    expect(needsWebGlass(wine({ grapes: ["Merlot"] }), "rot", [])).toBe(false);
    expect(needsWebGlass(wine({ appellation: "Barolo" }), "rot", [])).toBe(false);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("geht ohne Antwort still weiter", async () => {
    const signal = new AbortController().signal;
    for (const reply of [
      async () => Response.json({ ok: false }),
      async () => new Response("<html>", { status: 502 }),
      async () => Promise.reject(new Error("weg")),
    ]) {
      vi.stubGlobal("fetch", reply);
      expect(await fetchWebGlass(wine({}), "rot", signal)).toBeNull();
    }
  });
});
