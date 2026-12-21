// Die vier Hauptbereiche der App (Tab-Leiste unten).

export type TabId = "keller" | "merkliste" | "glas-finder" | "einstellungen";

export const TABS: ReadonlyArray<{ id: TabId; href: string; label: string }> = [
  { id: "keller", href: "/", label: "Keller" },
  { id: "merkliste", href: "/merkliste", label: "Merkliste" },
  { id: "glas-finder", href: "/glas-finder", label: "Glas-Finder" },
  { id: "einstellungen", href: "/einstellungen", label: "Einstellungen" },
];

/** Welcher Tab ist für diese Adresse hervorgehoben? Die Seiten eines Weins gehören zum Keller. */
export function activeTabId(pathname: string): TabId | null {
  if (pathname === "/" || pathname === "/wein" || pathname.startsWith("/wein/")) return "keller";
  const match = TABS.find(
    (tab) =>
      tab.href !== "/" &&
      (pathname === tab.href || pathname.startsWith(`${tab.href}/`)),
  );
  return match?.id ?? null;
}
