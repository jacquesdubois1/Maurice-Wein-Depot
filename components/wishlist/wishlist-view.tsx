"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { setWishBought } from "@/app/(app)/merkliste/actions";
import type { ActionResult } from "@/app/(app)/wein/actions";
import { ChevronRightIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CategoryTitle } from "@/components/ui/category-title";
import { ChipChoice } from "@/components/ui/choice";
import { SearchField } from "@/components/ui/field";
import { FilterChips } from "@/components/ui/filter-chips";
import { Notice } from "@/components/ui/notice";
import { Page } from "@/components/ui/page";
import { WINE_ROW, WineRowLink } from "@/components/wine/wine-row";
import { CATEGORIES, CATEGORY_NAMES, categoryOf, groupByCategory, type WineCategory } from "@/lib/category";
import { WINE_MESSAGES } from "@/lib/wine-errors";
import { formatBottles, wineTitle } from "@/lib/wine-text";
import { filterWishes, seenLine, wishHeadline, wishKind, type WishCard } from "@/lib/wish";

import { MoveToCellar } from "./move-to-cellar";

type Tab = "offen" | "gekauft";

const TABS = [
  { value: "offen", label: "Noch kaufen" },
  { value: "gekauft", label: "Gekauft" },
] as const;

/** So lange bleibt die Rückmeldung oben stehen, wie «Rückgängig» beim Entnehmen im Keller. */
const MESSAGE_MS = 10_000;

/**
 * Die Merkliste als To-do-Liste: «Noch kaufen» und «Gekauft», unterteilt nach Rot, Weiss,
 * Rosé und Champagner, je Kategorie das Neueste zuerst. «Gekauft» hakt einen Wein ab; von
 * dort kommt er mit «In den Keller» in den Bestand. Gesucht wird im Browser.
 */
export function WishlistView({
  wishes,
  thumbs,
  locations,
  stored,
}: {
  wishes: WishCard[];
  /** Signierte Adressen der kleinen Etikett-Bilder (Pfad → Adresse) */
  thumbs: Record<string, string>;
  /** Der erste ist die Vorgabe */
  locations: { id: string; name: string }[];
  /** Gekaufte Weine, die schon im Keller liegen (Eintrag → Wein im Keller) */
  stored: Record<string, string>;
}) {
  const [tab, setTab] = useState<Tab>("offen");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<WineCategory | "">("");
  const [movingId, setMovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; undo?: { id: string; bought: boolean } } | null>(null);
  const [pending, startTransition] = useTransition();

  const listed = useMemo(
    () => wishes.filter((wish) => (wish.bought_at !== null) === (tab === "gekauft")),
    [wishes, tab],
  );
  const present = CATEGORIES.filter((category) => listed.some((wish) => categoryOf(wish) === category));
  // Eine Kategorie, die hier keinen Wein mehr hat, filtert nichts.
  const category = chosen && present.includes(chosen) ? chosen : "";
  const shown = useMemo(
    () => filterWishes(listed, search).filter((wish) => !category || categoryOf(wish) === category),
    [listed, search, category],
  );

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  function tick(id: string, bought: boolean, undoable: boolean) {
    setError(null);
    setMessage(null);
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await setWishBought(id, bought);
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, message: WINE_MESSAGES.unreachable };
      }
      startTransition(() => {
        if (!result.ok) setError(result.message);
        else if (undoable) {
          setMessage({ text: bought ? "Als gekauft abgehakt" : "Wieder bei «Noch kaufen»", undo: { id, bought: !bought } });
        }
      });
    });
  }

  return (
    <Page
      title="Merkliste"
      line={
        <p role="status" className="tabular-nums">
          {wishHeadline(shown.length, listed.length, tab === "gekauft")}
        </p>
      }
    >
      <div className="space-y-3">
        <ChipChoice
          legend="Anzeigen"
          options={TABS}
          value={tab}
          onChange={(value) => {
            setTab(value);
            setMovingId(null);
            setError(null);
          }}
        />
        <SearchField value={search} onSearch={setSearch} placeholder="Wein suchen" />
        <FilterChips
          chips={(present.length > 1 ? present : []).map((item) => ({
            key: item,
            label: CATEGORY_NAMES[item],
            active: category === item,
            onClick: () => setChosen(category === item ? "" : item),
          }))}
        />
        {search.trim() !== "" ? (
          <Button variant="secondary" className="w-full" onClick={() => setSearch("")}>
            Suche zurücksetzen
          </Button>
        ) : null}
      </div>

      {error ? (
        <Notice tone="error" className="mt-5">
          {error}
        </Notice>
      ) : null}

      {shown.length > 0 ? (
        groupByCategory(shown).map((group) => (
          <section key={group.category ?? "ohne"} className="mt-7">
            <CategoryTitle title={group.title} count={group.wines.length} />
            <ul className="mt-3 space-y-3">
              {group.wines.map((wish) => (
                <li key={wish.id} className={WINE_ROW}>
                  <div className="flex items-stretch">
                    <WineRowLink href={`/merkliste/${wish.id}`} wine={wish} kind={wishKind(wish)} thumbs={thumbs}>
                      {wish.seen_at || wish.price_seen !== null ? (
                        <p className="leading-6 text-ink-muted tabular-nums">{seenLine(wish)}</p>
                      ) : null}
                    </WineRowLink>
                    <TickButton
                      ticked={tab === "gekauft"}
                      wish={wish}
                      disabled={pending}
                      onClick={() => tick(wish.id, tab !== "gekauft", true)}
                    />
                  </div>
                  {tab === "gekauft" ? (
                    <div className="p-3">
                      {movingId === wish.id ? (
                        <MoveToCellar
                          wish={wish}
                          locations={locations}
                          onCancel={() => setMovingId(null)}
                          onDone={(count, place) => {
                            setMovingId(null);
                            setMessage({ text: `${formatBottles(count)} in ${place} eingelagert` });
                          }}
                          onStale={(text) => {
                            setMovingId(null);
                            setError(text);
                          }}
                        />
                      ) : stored[wish.id] ? (
                        // Kein zweites Einlagern: Die Flaschen würden doppelt gezählt.
                        <Link
                          href={`/wein/${stored[wish.id]}`}
                          className="flex min-h-12 items-center justify-between gap-3 rounded-xl px-2 text-lg font-medium transition-colors active:bg-raised"
                        >
                          Liegt im Keller
                          <ChevronRightIcon className="size-6 shrink-0 text-ink-muted" />
                        </Link>
                      ) : (
                        <Button
                          variant="secondary"
                          className="w-full"
                          disabled={pending}
                          onClick={() => {
                            setMessage(null);
                            setError(null);
                            setMovingId(wish.id);
                          }}
                        >
                          In den Keller
                        </Button>
                      )}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <div className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-lg font-medium">
            {listed.length > 0 ? "Kein Wein passt dazu" : tab === "gekauft" ? "Noch nichts gekauft" : "Alles gekauft"}
          </h2>
          <p className="mt-1 text-ink-muted">
            {listed.length > 0
              ? "Ändere die Suche oder setze sie zurück"
              : tab === "gekauft"
                ? "Tippe bei einem Wein auf «Gekauft», dann erscheint er hier"
                : "Unter «Gekauft» legst du die Weine in den Keller"}
          </p>
        </div>
      )}

      {message ? (
        // Oben unter der Kopfzeile: Unten liegt der Scan-Knopf.
        <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] z-10 short:top-[calc(env(safe-area-inset-top)+0.5rem)]">
          <div className="mx-auto max-w-xl px-safe-4">
            <div
              role="status"
              className="pointer-events-auto flex min-h-16 items-center gap-3 rounded-[2rem] bg-ink p-2 text-white shadow-float"
            >
              <p className="min-w-0 flex-1 px-2">{message.text}</p>
              {message.undo ? (
                <button
                  type="button"
                  onClick={() => message.undo && tick(message.undo.id, message.undo.bought, false)}
                  className="press flex min-h-12 shrink-0 select-none items-center justify-center rounded-full border border-white px-4 font-medium [--press-light:rgb(255_255_255/0.4)] focus-visible:outline-white"
                >
                  Rückgängig
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </Page>
  );
}

/** Der Kreis zum Abhaken mit dem Wort «Gekauft»: leer bei «Noch kaufen», sonst mit Häkchen. */
function TickButton({
  wish,
  ticked = false,
  disabled,
  onClick,
}: {
  wish: WishCard;
  ticked?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={ticked}
      aria-label={`${wineTitle(wish)}: Gekauft`}
      disabled={disabled}
      onClick={onClick}
      className="flex w-22 shrink-0 flex-col items-center justify-center gap-1 rounded-[1.25rem] pr-1 leading-6 font-medium text-action transition-colors select-none active:bg-raised"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="size-9 shrink-0" aria-hidden>
        <circle cx="12" cy="12" r="9.5" />
        {ticked ? <path d="m7.5 12.5 3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" /> : null}
      </svg>
      Gekauft
    </button>
  );
}
