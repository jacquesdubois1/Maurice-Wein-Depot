"use client";

import { useId, useMemo, useState } from "react";

import { ChevronDownIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CategoryTitle } from "@/components/ui/category-title";
import { CheckboxField, SearchField, SelectField } from "@/components/ui/field";
import { CHIP, CHIP_OFF, FilterChips } from "@/components/ui/filter-chips";
import { Page } from "@/components/ui/page";
import { DrinkBadge } from "@/components/wine/drink-badge";
import { WINE_ROW, WineRowLink } from "@/components/wine/wine-row";
import {
  NO_FILTER,
  bottleCount,
  categoryCounts,
  cellarHeadline,
  filterCellar,
  filterSummary,
  isNarrowed,
  quickFilters,
  readyNow,
  stockLine,
  wineDrinkStatus,
  type CellarFilter,
  type CellarLocation,
  type CellarWine,
} from "@/lib/cellar";
import { CATEGORIES, CATEGORY_NAMES, groupByCategory, type WineCategory } from "@/lib/category";
import { DRINK_STATUSES, DRINK_STATUS_NAMES, type DrinkStatus } from "@/lib/drinking";
import { GLASS_KEYS, GLASS_SHORT_NAMES, type GlassKey } from "@/lib/glasses";
import { formatBottles, wineKind } from "@/lib/wine-text";

import { CategoryTiles } from "./category-tiles";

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
  const counts = useMemo(() => categoryCounts(wines, filter, year), [wines, filter, year]);
  const headline = cellarHeadline(shown, filter, locations);
  const summary = filterSummary(filter, locations);
  const quick = quickFilters(wines, filter, locations, year);
  const tiles = quick.flatMap((item) => (item.category ? [{ ...item, category: item.category }] : []));
  const chips = quick.filter((item) => !item.category);
  const anythingSet = isNarrowed(filter) || filter.showEmpty;
  // Gilt nur ein einziger der runden Knöpfe, löst ihn ein zweiter Tipp: Es braucht kein «zurücksetzen».
  const oneTapAway =
    !filtersOpen && shown.length > 0 && filter.search === "" && summary.length === 1 && quick.some((item) => item.active);

  const set = (change: Partial<CellarFilter>) => setChosen((current) => ({ ...current, ...change }));

  // Nur solange nichts eingestellt ist: Wer sucht oder filtert, will nur seine Treffer sehen.
  const ready = anythingSet ? [] : readyNow(shown, year);
  const row = (wine: CellarWine, underReady = false) => (
    <li key={wine.id}>
      <CellarRow wine={wine} locations={locations} thumbs={thumbs} year={year} ready={underReady} />
    </li>
  );

  return (
    <Page
      title="Keller"
      line={
        <p role="status" className="tabular-nums">
          {headline.bottles} · {headline.wines}
        </p>
      }
    >
      <div className="space-y-3">
        <SearchField value={filter.search} onSearch={(search) => set({ search })} placeholder="Wein suchen" />

        <CategoryTiles
          tiles={tiles.map((item) => ({
            category: item.category,
            count: counts[item.category],
            active: item.active,
            onClick: () => set(item.change),
          }))}
        />

        <FilterChips
          chips={chips.map((item) => ({
            key: item.key,
            label: item.label,
            active: item.active,
            onClick: () => set(item.change),
          }))}
        >
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls={panelId}
            onClick={() => setFiltersOpen((open) => !open)}
            className={`${CHIP} inline-flex items-center gap-2 text-left ${CHIP_OFF}`}
          >
            <span className="min-w-0">
              {summary.length > 0 ? `Filter: ${summary.join(", ")}` : "Filter"}
            </span>
            <ChevronDownIcon
              className={`size-6 shrink-0 transition-transform ${filtersOpen ? "rotate-180" : ""}`}
            />
          </button>
        </FilterChips>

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
              label="Art"
              value={filter.category}
              onChange={(event) => set({ category: event.target.value as WineCategory | "" })}
            >
              <option value="">Alle Arten</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_NAMES[category]}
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

      {ready.length > 0 ? (
        <section data-ready className="mt-7">
          <h2 className="text-xl font-bold">Jetzt trinkreif</h2>
          <ul className="mt-3 space-y-3">{ready.map((wine) => row(wine, true))}</ul>
        </section>
      ) : null}

      {shown.length > 0 ? (
        groupByCategory(shown).map((group) => (
          <section key={group.category ?? "ohne"} className="mt-7">
            <CategoryTitle title={group.title} count={group.wines.length} />
            <ul className="mt-3 space-y-3">{group.wines.map((wine) => row(wine))}</ul>
          </section>
        ))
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
    </Page>
  );
}

/**
 * Ein Wein in der Liste. Rechts steht die Zahl der Flaschen. Liegt der Wein an mehreren Orten,
 * steht darunter, wie viele wo, dazu die Trinkreife, falls sie bekannt ist.
 */
function CellarRow({
  wine,
  locations,
  thumbs,
  year,
  ready,
}: {
  wine: CellarWine;
  locations: CellarLocation[];
  thumbs: Record<string, string>;
  year: number;
  /** Steht die Zeile unter «Jetzt trinkreif»? Dann sagt es schon der Titel. */
  ready: boolean;
}) {
  const count = bottleCount(wine);
  const status = wineDrinkStatus(wine, year);
  const places = locations.filter((location) => bottleCount(wine, location.id) > 0).length;
  return (
    <div className={`flex ${WINE_ROW}`}>
      <WineRowLink
        href={`/wein/${wine.id}`}
        wine={wine}
        kind={wineKind(wine)}
        thumbs={thumbs}
        aside={
          count > 0 ? (
            <p className="shrink-0 pr-4 font-bold whitespace-nowrap tabular-nums">
              <span aria-hidden>{count} Fl.</span>
              <span className="sr-only">{formatBottles(count)}</span>
            </p>
          ) : null
        }
      >
        {places !== 1 ? (
          <p className="leading-6 text-ink-muted tabular-nums">{stockLine(wine, locations)}</p>
        ) : null}
        {status && !(ready && status === "reif") ? (
          // «Bald trinken» ist die Zeile, die zum Handeln auffordert: Sie steht in Tinte.
          <p className={status === "bald" ? "font-medium" : "text-ink-muted"}>
            <DrinkBadge status={status} />
          </p>
        ) : null}
      </WineRowLink>
    </div>
  );
}
