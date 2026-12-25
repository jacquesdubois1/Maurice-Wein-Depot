import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Geprüft wird, was die App tut, wenn der KI-Dienst eine Anfrage ablehnt. Der Dienst und
// die Datenbank sind hier Attrappen.

const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

type Body = { model: string; system_instruction: string; response_format: { schema?: unknown; mime_type: string } };

const sent: Body[] = [];
const refuse = (status: number) => Response.json({ error: { code: "x", message: "abgelehnt" } }, { status });
const accept = (text = '{"wines":[]}') =>
  Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text }] }] });

function service(reply: (body: Body) => Response) {
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Body;
    sent.push(body);
    return reply(body);
  });
}

const scan = async () => {
  const { scanLabel } = await import("@/lib/ai");
  return () => scanLabel({ data: "AAAA", mimeType: "image/jpeg" }, { currentYear: 2026 });
};

beforeEach(() => {
  vi.resetModules();
  sent.length = 0;
  rpc.mockReset().mockResolvedValue({ data: 1, error: null });
  vi.stubEnv("GEMINI_API_KEY", "kein-echter-schluessel");
  vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("KI-Abfrage mit Umwegen", () => {
  it("fragt im Normalfall einmal, mit Schema und dem gewählten Modell", async () => {
    service(() => accept());
    expect(await (await scan())()).toEqual({ ok: true, value: [] });
    expect(sent).toHaveLength(1);
    expect(sent[0].model).toBe("gemini-3.5-flash-lite");
    expect(sent[0].response_format.schema).toBeTruthy();
  });

  it("nennt das Schema nur im Text, wenn der Dienst es ablehnt, und merkt sich das", async () => {
    service((body) => (body.response_format.schema ? refuse(400) : accept('```json\n{"wines":[]}\n```')));
    const run = await scan();
    expect((await run()).ok).toBe(true);
    expect(sent).toHaveLength(2);
    expect(sent[1].response_format).toEqual({ type: "text", mime_type: "application/json" });
    expect(sent[1].system_instruction).toContain('"wines"');
    expect(rpc).toHaveBeenCalledTimes(2);

    expect((await run()).ok).toBe(true);
    expect(sent).toHaveLength(3);
  });

  it("nimmt das Modell der App, wenn es das gewählte nicht gibt", async () => {
    service((body) => (body.model === "gemini-helium" ? accept() : refuse(404)));
    expect((await (await scan())()).ok).toBe(true);
    expect(sent.map((body) => body.model)).toEqual(["gemini-3.5-flash-lite", "gemini-helium"]);
  });

  it("findet auch heraus, wenn beides nicht passt", async () => {
    service((body) => (body.model !== "gemini-helium" ? refuse(404) : body.response_format.schema ? refuse(400) : accept()));
    expect((await (await scan())()).ok).toBe(true);
    expect(sent).toHaveLength(3);
  });

  it.each([400, 404])("gibt bei HTTP %i irgendwann auf", async (status) => {
    service(() => refuse(status));
    expect(await (await scan())()).toEqual({ ok: false, reason: "failed" });
    expect(sent).toHaveLength(2);
  });

  it.each([401, 402, 403, 429, 500])("versucht es bei HTTP %i nicht nochmals", async (status) => {
    service(() => refuse(status));
    expect(await (await scan())()).toEqual({ ok: false, reason: "failed" });
    expect(sent).toHaveLength(1);
  });

  it("hält das Tageslimit auch beim zweiten Versuch ein", async () => {
    rpc.mockResolvedValueOnce({ data: 40, error: null }).mockResolvedValue({ data: null, error: null });
    service(() => refuse(400));
    expect(await (await scan())()).toEqual({ ok: false, reason: "limit" });
    expect(sent).toHaveLength(1);
  });
});

describe("Glas mit Google-Suche", () => {
  const wine = { producer: null, name: "Gamaret", vintage: null, country: null, region: null, appellation: null, grapes: ["Gamaret"], color: "rot" as const };
  const reply = (text: string) =>
    Response.json({
      status: "completed",
      steps: [
        { type: "google_search_result", result: [{ search_suggestions: "<a>Gamaret</a>" }] },
        { type: "model_output", content: [{ type: "text", text, annotations: [{ type: "url_citation", url: "https://weingut.ch/", title: "weingut.ch" }] }] },
      ],
    });
  const json = '{"glass":"syrah_shiraz","matched_entry":"Syrah Alte Welt","reason":"Würzig."}';

  it("fragt mit Suche und Schema und nennt Quellen", async () => {
    service(() => reply(json));
    const { searchGlass } = await import("@/lib/ai");
    expect(await searchGlass(wine)).toEqual({
      ok: true,
      value: {
        glass: "syrah_shiraz",
        matchedEntry: "Syrah Alte Welt",
        reason: "Würzig.",
        sources: [{ url: "https://weingut.ch/", title: "weingut.ch" }],
        suggestions: "<a>Gamaret</a>",
      },
    });
    expect(sent[0]).toMatchObject({ tools: [{ type: "google_search" }], store: false });
    expect(sent[0].response_format.schema).toBeTruthy();
  });

  it("nennt das Schema im Text, wenn es mit der Suche nicht geht – nur für solche Fragen", async () => {
    service((body) => ("tools" in body && body.response_format.schema ? refuse(400) : reply("```json\n" + json + "\n```")));
    const { chooseGlass, searchGlass } = await import("@/lib/ai");
    expect((await searchGlass(wine)).ok).toBe(true);
    expect(sent).toHaveLength(2);
    expect((await chooseGlass(wine)).ok).toBe(true);
    expect(sent[2].response_format.schema).toBeTruthy();
  });

  it("gibt bei einer Antwort ohne JSON auf", async () => {
    service(() => reply("Ich empfehle ein grosses Glas."));
    const { searchGlass } = await import("@/lib/ai");
    expect(await searchGlass(wine)).toEqual({ ok: false, reason: "failed" });
  });
});
