"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";

import { Bottle } from "@/components/drawings/bottle";
import { ChevronRightIcon, GlassIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { LabelPhoto } from "@/components/wine/label-photo";
import { GLASS_SHORT_NAMES } from "@/lib/glasses";
import { thumbPath } from "@/lib/photos";
import { wineTitle } from "@/lib/wine-text";
import { filterWishes, seenLine, wishHeadline, wishKind, type WishCard } from "@/lib/wish";

/**
 * Die Merkliste, neueste zuerst, mit Suche (SPEC §8). Gesucht wird im Browser: Die Liste
 * ist schon da. Die Suche bleibt stehen, wenn man einen Wein öffnet und zurückkommt.
 */
export function WishlistView({
  wishes,
  thumbs,
}: {
  wishes: WishCard[];
  /** Signierte Adressen der kleinen Etikett-Bilder (Pfad → Adresse) */
  thumbs: Record<string, string>;
}) {
  const [search, setSearch] = useState("");
  const shown = useMemo(() => filterWishes(wishes, search), [wishes, search]);
  // Sobald ein Eintrag ein Foto hat, ist die Spalte links bei allen gleich breit.
  const withPhotos = useMemo(() => wishes.some((wish) => wish.label_photo_path), [wishes]);

  function closeKeyboard(event: FormEvent) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  return (
    <>
      <p role="status" className="text-lg tabular-nums">
        {wishHeadline(shown.length, wishes.length)}
      </p>

      <div className="mt-5 space-y-3">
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
        {search.trim() !== "" ? (
          <Button variant="secondary" className="w-full" onClick={() => setSearch("")}>
            Suche zurücksetzen
          </Button>
        ) : null}
      </div>

      {shown.length > 0 ? (
        <ul className="mt-5 space-y-3">
          {shown.map((wish) => (
            <li key={wish.id}>
              <WishRow wish={wish} thumbs={thumbs} photoColumn={withPhotos} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-lg font-medium">Kein Wein passt dazu</h2>
          <p className="mt-1 text-ink-muted">Ändere die Suche oder setze sie zurück</p>
        </div>
      )}
    </>
  );
}

/** Ein gemerkter Wein in der Liste. Die ganze Karte führt zu ihm. */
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
      className="flex gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors active:bg-raised"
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
        <h2 className="text-xl font-medium">{wineTitle(wish)}</h2>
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
