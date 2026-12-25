"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";

import { setWishBought } from "@/app/(app)/merkliste/actions";
import type { ActionResult } from "@/app/(app)/wein/actions";
import { Bottle } from "@/components/drawings/bottle";
import { ChevronRightIcon, GlassIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CategoryTitle } from "@/components/ui/category-title";
import { ChoiceGroup } from "@/components/ui/choice";
import { TextField } from "@/components/ui/field";
import { FilterChips } from "@/components/ui/filter-chips";
import { Notice } from "@/components/ui/notice";
import { LabelPhoto } from "@/components/wine/label-photo";
import { CATEGORIES, CATEGORY_NAMES, categoryOf, groupByCategory, type WineCategory } from "@/lib/category";
import { GLASS_SHORT_NAMES } from "@/lib/glasses";
import { thumbPath } from "@/lib/photos";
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
  // Sobald ein Eintrag ein Foto hat, ist die Spalte links bei allen gleich breit.
  const withPhotos = useMemo(() => wishes.some((wish) => wish.label_photo_path), [wishes]);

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

  function closeKeyboard(event: FormEvent) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  return (
    <>
      <p role="status" className="text-lg tabular-nums">
        {wishHeadline(shown.length, listed.length, tab === "gekauft")}
      </p>

      <div className="mt-5 space-y-3">
        <ChoiceGroup
          legend="Anzeigen"
          legendHidden
          options={TABS}
          value={tab}
          onChange={(value) => {
            setTab(value);
            setMovingId(null);
            setError(null);
          }}
        />
        <form role="search" onSubmit={closeKeyboard}>
          <TextField
            label="Suche"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Name, Region, Restaurant"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="[&::-webkit-search-cancel-button]:hidden"
          />
        </form>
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
          <section key={group.category ?? "ohne"} className="mt-6">
            <CategoryTitle title={group.title} count={group.wines.length} />
            <ul className="mt-3 space-y-3">
              {group.wines.map((wish) => (
                <li key={wish.id} className="rounded-2xl border border-line bg-surface shadow-card">
                  <WishRow wish={wish} thumbs={thumbs} photoColumn={withPhotos} />
                  <div className="space-y-3 px-4 pb-4">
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
                    ) : tab === "gekauft" && stored[wish.id] ? (
                      // Kein zweites Einlagern: Die Flaschen würden doppelt gezählt.
                      <Link
                        href={`/wein/${stored[wish.id]}`}
                        className="flex min-h-12 items-center justify-between gap-3 border-t border-line pt-3 text-lg font-medium"
                      >
                        Liegt im Keller
                        <ChevronRightIcon className="size-6 shrink-0 text-ink-muted" />
                      </Link>
                    ) : tab === "gekauft" ? (
                      <>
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
                        <TickButton ticked wish={wish} disabled={pending} onClick={() => tick(wish.id, false, true)} />
                      </>
                    ) : (
                      <TickButton wish={wish} disabled={pending} onClick={() => tick(wish.id, true, true)} />
                    )}
                  </div>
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
        // Oben unter der Kopfzeile: Unten liegt der Knopf «Wein merken».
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
    </>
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
      className="flex min-h-12 w-full select-none items-center gap-3 rounded-full px-1 text-left text-lg font-medium transition-colors active:bg-raised"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="size-8 shrink-0" aria-hidden>
        <circle cx="12" cy="12" r="9.5" />
        {ticked ? <path d="m7.5 12.5 3 3 6-6.5" strokeLinecap="round" strokeLinejoin="round" /> : null}
      </svg>
      Gekauft
    </button>
  );
}

/** Ein gemerkter Wein in der Liste. Der obere Teil der Karte führt zu ihm. */
function WishRow({
  wish,
  thumbs,
  photoColumn,
}: {
  wish: WishCard;
  thumbs: Record<string, string>;
  photoColumn: boolean;
}) {
  const thumb = wish.label_photo_path ? thumbPath(wish.label_photo_path) : null;
  const bottle = <Bottle color={wish.color} label={wishKind(wish) || "Wein"} className="h-28" />;
  return (
    <Link
      href={`/merkliste/${wish.id}`}
      className="flex gap-4 rounded-2xl p-4 transition-colors active:bg-raised"
    >
      {photoColumn ? (
        <div className="flex w-20 shrink-0 justify-center">
          {thumb ? (
            <LabelPhoto
              key={thumb}
              path={thumb}
              url={thumbs[thumb]}
              alt=""
              sizes="80px"
              fit="cover"
              className="h-28 w-20 rounded-xl"
              fallback={bottle}
            />
          ) : (
            bottle
          )}
        </div>
      ) : (
        bottle
      )}
      <div className="min-w-0 flex-1">
        {wish.producer ? <p className="text-ink-muted">{wish.producer}</p> : null}
        <h3 className="text-xl font-medium">{wineTitle(wish)}</h3>
        <p className="mt-1 tabular-nums">{seenLine(wish)}</p>
        {wish.glass ? (
          <p className="mt-1 flex gap-2 text-ink-muted">
            <GlassIcon className="h-7 w-6 shrink-0" />
            <span className="min-w-0">{GLASS_SHORT_NAMES[wish.glass]}</span>
          </p>
        ) : null}
      </div>
      {/* Die Karte führt weiter zur Ansicht des Weins. */}
      <ChevronRightIcon className="-mr-2 -ml-2 size-6 shrink-0 self-center text-ink-muted" />
    </Link>
  );
}
