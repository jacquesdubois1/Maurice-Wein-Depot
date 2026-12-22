"use client";

import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";

import { Bottle } from "@/components/drawings/bottle";
import { ChevronDownIcon, ChevronRightIcon, GlassIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { DrinkBadge } from "@/components/wine/drink-badge";
import { LabelPhoto } from "@/components/wine/label-photo";
import {
  NO_FILTER,
  bottleCount,
  cellarHeadline,
  filterCellar,
  filterSummary,
  isNarrowed,
  quickFilters,
  stockLine,
  wineDrinkStatus,
  type CellarFilter,
  type CellarLocation,
  type CellarWine,
} from "@/lib/cellar";
import { DRINK_STATUSES, DRINK_STATUS_NAMES, type DrinkStatus } from "@/lib/drinking";
import { GLASS_KEYS, GLASS_SHORT_NAMES, type GlassKey, type WineColor } from "@/lib/glasses";
import { thumbPath } from "@/lib/photos";
import { COLOR_NAMES, wineKind, wineTitle } from "@/lib/wine-text";

const COLORS: WineColor[] = ["rot", "weiss", "rose"];

/**
 * Die Liste im Keller mit Suche und Filtern. Gefiltert wird im Browser: Die Liste ist
 * schon da, beim Tippen entsteht keine Wartezeit. Suche und Filter bleiben stehen, wenn
 * man einen Wein öffnet und zurückkommt.
 */
export function CellarView({
  wines,
  locations,
  thumbs,
  year,
}: {
  wines: CellarWine[];
  locations: CellarLocation[];
  /** Signierte Adressen der kleinen Etikett-Bilder (Pfad → Adresse) */
  thumbs: Record<string, string>;
  /** Das laufende Jahr, für die Trinkreife */
  year: number;
}) {
  const [chosen, setChosen] = useState<CellarFilter>(NO_FILTER);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const panelId = useId();

  // Ein Lagerort, den es nicht mehr gibt, filtert nichts.
  const filter = useMemo(
    () =>
      locations.some((location) => location.id === chosen.locationId)
        ? chosen
        : { ...chosen, locationId: "" },
    [chosen, locations],
  );
  const shown = useMemo(() => filterCellar(wines, filter, year), [wines, filter, year]);
  // Sobald ein Wein ein Foto hat, ist die Spalte links bei allen gleich breit:
  // So beginnt der Text auf jeder Karte an derselben Stelle.
  const withPhotos = useMemo(() => wines.some((wine) => wine.label_photo_path), [wines]);
  const headline = cellarHeadline(shown, filter, locations);
  const summary = filterSummary(filter, locations);
  const quick = quickFilters(wines, filter, locations, year);
  const anythingSet = isNarrowed(filter) || filter.showEmpty;
  // Gilt nur ein einziger der runden Knöpfe, löst ihn ein zweiter Tipp: Es braucht kein «zurücksetzen».
  const oneTapAway =
    !filtersOpen && shown.length > 0 && filter.search === "" && summary.length === 1 && quick.some((item) => item.active);

  const set = (change: Partial<CellarFilter>) => setChosen((current) => ({ ...current, ...change }));

  function closeKeyboard(event: FormEvent) {
    // «Suchen» auf der Tastatur: Es gibt nichts abzuschicken, die Tastatur geht zu.
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  return (
    <>
      <p role="status" className="text-lg tabular-nums">
        {headline.bottles} <span className="text-ink-muted">· {headline.wines}</span>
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
            placeholder="Name, Region, Rebsorte"
            value={filter.search}
            onChange={(event) => set({ search: event.target.value })}
            className="[&::-webkit-search-cancel-button]:hidden"
          />
        </form>

        {quick.length > 0 ? (
          <div role="group" aria-label="Schnell filtern" className="flex flex-wrap gap-2">
            {quick.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={item.active}
                onClick={() => set(item.change)}
                className={`min-h-12 select-none rounded-full border px-4 py-2 font-medium transition-colors ${
                  item.active
                    ? "border-ink bg-ink text-white active:bg-ink-soft"
                    : "border-line-strong bg-surface text-ink active:bg-raised"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls={panelId}
          onClick={() => setFiltersOpen((open) => !open)}
          className="flex min-h-14 w-full select-none items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface px-4 py-2 text-left text-lg font-medium text-ink transition-colors active:bg-raised"
        >
          <span className="min-w-0">
            {summary.length > 0 ? `Filter: ${summary.join(", ")}` : "Filter"}
          </span>
          <ChevronDownIcon
            className={`size-6 shrink-0 transition-transform ${filtersOpen ? "rotate-180" : ""}`}
          />
        </button>

        {filtersOpen ? (
          <div id={panelId} className="space-y-4 rounded-2xl border border-line bg-surface p-4">
            <SelectField
              label="Lagerort"
              value={filter.locationId}
              onChange={(event) => set({ locationId: event.target.value })}
            >
              <option value="">Alle Lagerorte</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Farbe"
              value={filter.color}
              onChange={(event) => set({ color: event.target.value as WineColor | "" })}
            >
              <option value="">Alle Farben</option>
              {COLORS.map((color) => (
                <option key={color} value={color}>
                  {COLOR_NAMES[color]}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Glas"
              value={filter.glass}
              onChange={(event) => set({ glass: event.target.value as GlassKey | "" })}
            >
              <option value="">Alle Gläser</option>
              {GLASS_KEYS.map((glass) => (
                <option key={glass} value={glass}>
                  {GLASS_SHORT_NAMES[glass]}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Trinkreife"
              value={filter.drink}
              onChange={(event) => set({ drink: event.target.value as DrinkStatus | "" })}
            >
              <option value="">Alle</option>
              {DRINK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {DRINK_STATUS_NAMES[status]}
                </option>
              ))}
            </SelectField>
            <CheckboxField
              label="Ausgetrunkene anzeigen"
              checked={filter.showEmpty}
              onChange={(event) => set({ showEmpty: event.target.checked })}
            />
          </div>
        ) : null}

        {anythingSet && !oneTapAway ? (
          <Button variant="secondary" className="w-full" onClick={() => setChosen(NO_FILTER)}>
            Suche und Filter zurücksetzen
          </Button>
        ) : null}
      </div>

      {shown.length > 0 ? (
        <ul className="mt-5 space-y-3">
          {shown.map((wine) => (
            <li key={wine.id}>
              <WineCard
                wine={wine}
                locations={locations}
                thumbs={thumbs}
                year={year}
                photoColumn={withPhotos}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-lg font-medium">
            {anythingSet ? "Kein Wein passt dazu" : "Alle Flaschen sind ausgetrunken"}
          </h2>
          <p className="mt-1 text-ink-muted">
            {anythingSet
              ? "Ändere die Suche oder setze die Filter zurück"
              : "Mit «Ausgetrunkene anzeigen» im Filter siehst du die Weine wieder"}
          </p>
        </div>
      )}
    </>
  );
}

/** Ein Wein in der Liste. Die ganze Karte führt zum Wein. */
function WineCard({
  wine,
  locations,
  thumbs,
  year,
  photoColumn,
}: {
  wine: CellarWine;
  locations: CellarLocation[];
  thumbs: Record<string, string>;
  year: number;
  photoColumn: boolean;
}) {
  const empty = bottleCount(wine) === 0;
  const status = wineDrinkStatus(wine, year);
  const thumb = wine.label_photo_path ? thumbPath(wine.label_photo_path) : null;
  const bottle = <Bottle color={wine.color} label={wineKind(wine)} className="h-28" />;
  return (
    <Link
      href={`/wein/${wine.id}`}
      className="flex gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors active:bg-raised"
    >
      {photoColumn ? (
        <div className="flex w-20 shrink-0 justify-center">
          {thumb ? (
            // Das Bild schmückt nur: Der Name des Weins steht daneben.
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
        {wine.producer ? <p className="text-ink-muted">{wine.producer}</p> : null}
        <h2 className="text-xl font-medium">{wineTitle(wine)}</h2>
        <p className={`mt-1 tabular-nums ${empty ? "text-ink-muted" : ""}`}>
          {stockLine(wine, locations)}
        </p>
        <p className="mt-1 flex gap-2 text-ink-muted">
          <GlassIcon className="h-7 w-6 shrink-0" />
          <span className="min-w-0">{GLASS_SHORT_NAMES[wine.glass]}</span>
        </p>
        {status ? (
          // «Bald trinken» ist die Zeile, die zum Handeln auffordert: Sie steht in Tinte.
          <p className={status === "bald" ? "font-medium" : "text-ink-muted"}>
            <DrinkBadge status={status} />
          </p>
        ) : null}
      </div>
      {/* Die Karte führt weiter zur Ansicht des Weins. */}
      <ChevronRightIcon className="-mr-2 -ml-2 size-6 shrink-0 self-center text-ink-muted" />
    </Link>
  );
}
