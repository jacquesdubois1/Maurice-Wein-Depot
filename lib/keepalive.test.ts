import { describe, expect, it } from "vitest";

import { cronAuthorized } from "./keepalive";

const SECRET = "ein-langes-geheimnis-0123456789";

describe("Keep-alive-Aufruf prüfen", () => {
  it("Der richtige Kopf kommt durch", () => {
    expect(cronAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(cronAuthorized(`Bearer ${SECRET}`, ` ${SECRET}\n`)).toBe(true);
  });

  it("Ohne oder mit falschem Kopf nicht", () => {
    expect(cronAuthorized(null, SECRET)).toBe(false);
    expect(cronAuthorized(undefined, SECRET)).toBe(false);
    expect(cronAuthorized("", SECRET)).toBe(false);
    expect(cronAuthorized(SECRET, SECRET)).toBe(false);
    expect(cronAuthorized(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(cronAuthorized(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(cronAuthorized(`Bearer ${SECRET.slice(0, -1)}`, SECRET)).toBe(false);
  });

  it("Ist kein Geheimnis hinterlegt, kommt niemand durch", () => {
    expect(cronAuthorized("Bearer ", "")).toBe(false);
    expect(cronAuthorized("Bearer undefined", undefined)).toBe(false);
    expect(cronAuthorized("Bearer null", null)).toBe(false);
  });

  it("Ein zu kurzes Geheimnis gilt nicht", () => {
    expect(cronAuthorized("Bearer kurz", "kurz")).toBe(false);
  });
});
