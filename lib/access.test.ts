import { describe, expect, it } from "vitest";

import { decideAccess, isPublicPath } from "./access";

const base = {
  signedIn: false,
  authUnreachable: false,
  isServerAction: false,
};

describe("decideAccess – ohne Login", () => {
  it("leitet geschützte Seiten auf die Login-Seite um", () => {
    for (const pathname of ["/", "/merkliste", "/glas-finder", "/einstellungen", "/wein/123"]) {
      expect(decideAccess({ ...base, pathname })).toBe("zum-login");
    }
  });

  it("lässt die Login-Seite durch", () => {
    expect(decideAccess({ ...base, pathname: "/login" })).toBe("weiter");
  });

  it("lässt Keep-alive, Manifest und Service Worker durch", () => {
    for (const pathname of ["/api/keepalive", "/manifest.webmanifest", "/sw.js"]) {
      expect(isPublicPath(pathname), pathname).toBe(true);
      expect(decideAccess({ ...base, pathname })).toBe("weiter");
      expect(decideAccess({ ...base, pathname, authUnreachable: true })).toBe("weiter");
    }
  });

  it("öffnet damit keine andere API-Route", () => {
    for (const pathname of ["/api/keepalive-2", "/api/export/keller", "/api/export/merkliste", "/api/scan", "/sw.js.map", "/manifest.json"]) {
      expect(isPublicPath(pathname), pathname).toBe(false);
      expect(decideAccess({ ...base, pathname })).not.toBe("weiter");
    }
  });

  it("weist API-Aufrufe ab, statt sie umzuleiten", () => {
    for (const pathname of ["/api", "/api/scan", "/api/glass"]) {
      expect(decideAccess({ ...base, pathname })).toBe("api-abweisen");
    }
  });

  it("weist API-Aufrufe auch ab, wenn Supabase nicht erreichbar ist", () => {
    expect(
      decideAccess({ ...base, pathname: "/api/scan", authUnreachable: true }),
    ).toBe("api-abweisen");
  });

  it("weist API-Aufrufe auch ab, wenn sie sich als Server Action ausgeben", () => {
    expect(
      decideAccess({ ...base, pathname: "/api/scan", isServerAction: true }),
    ).toBe("api-abweisen");
  });

  it("schickt bei einer Störung niemanden auf die Login-Seite", () => {
    expect(
      decideAccess({ ...base, pathname: "/", authUnreachable: true }),
    ).toBe("weiter");
  });

  it("überlässt Server Actions ihrer eigenen Prüfung", () => {
    expect(
      decideAccess({ ...base, pathname: "/einstellungen", isServerAction: true }),
    ).toBe("weiter");
  });

  it("hält Pfade, die nur ähnlich heissen, nicht für öffentlich", () => {
    expect(decideAccess({ ...base, pathname: "/login-hilfe" })).toBe("zum-login");
    expect(decideAccess({ ...base, pathname: "/apix" })).toBe("zum-login");
  });
});

describe("decideAccess – mit Login", () => {
  const signedIn = { ...base, signedIn: true };

  it("lässt alle Seiten und API-Aufrufe durch", () => {
    for (const pathname of ["/", "/merkliste", "/einstellungen", "/api/scan"]) {
      expect(decideAccess({ ...signedIn, pathname })).toBe("weiter");
    }
  });

  it("leitet von der Login-Seite in den Keller um", () => {
    expect(decideAccess({ ...signedIn, pathname: "/login" })).toBe("zum-keller");
  });

  it("lässt die Anmelde-Aktion auf der Login-Seite durch", () => {
    expect(
      decideAccess({ ...signedIn, pathname: "/login", isServerAction: true }),
    ).toBe("weiter");
  });
});

describe("isPublicPath", () => {
  it("kennt die Login-Seite und sonst nur Keep-alive, Manifest und Service Worker", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/api/keepalive")).toBe(true);
    expect(isPublicPath("/api")).toBe(false);
    expect(isPublicPath("/einstellungen")).toBe(false);
  });
});
