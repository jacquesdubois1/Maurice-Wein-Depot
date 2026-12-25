import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Page } from "@/components/ui/page";
import { buyLinks } from "@/lib/buy-links";
import { categoryOf } from "@/lib/category";
import { drinkShort, zurichYear } from "@/lib/drinking";
import { GLASS_SHORT_NAMES, describeGlassSource } from "@/lib/glasses";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { formatBottles, formatPrice, originLine, wineFullName, wineKind, wineTitle } from "@/lib/wine-text";
import { getWine } from "@/lib/wines";

import { BuyLinks } from "./buy-links";
import { DeleteWine } from "./delete-wine";
import { GlassName } from "./glass-name";
import { Stars } from "./rating";
import { StockPanel } from "./stock-panel";
import { FoodPairing, TasteProfile } from "./taste-profile";
import { WineGone } from "./wine-gone";
import { Facts, WineHeading, WineHero, type Fact } from "./wine-hero";
import { MarketCard } from "./market-card";
import { MoveToWishlist } from "./move-to-wishlist";
import { WineInfoCard } from "./wine-info-card";

/**
 * Ein Wein mit allem, was dazu gespeichert ist. Liest Daten des Kontos und die Adresse
 * der Seite, gehört darum hinter <Suspense>. Gibt es den Wein nicht (mehr), steht hier
 * der Hinweis darauf.
 */
export async function WineDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [found, locations] = await Promise.all([getWine(id), getLocations()]);
  if (!found) return <WineGone />;
  const { wine, stock } = found;

  // Jeder Lagerort bekommt eine Zeile, auch wenn dort keine Flasche liegt: So lässt sich
  // überall «+» antippen.
  const rows = locations.map((location) => {
    const row = stock.find((item) => item.locationId === location.id);
    return {
      locationId: location.id,
      name: location.name,
      count: row?.count ?? 0,
      detail: row?.detail ?? null,
    };
  });

  const details: [label: string, value: ReactNode][] = [];
  if (wine.grapes.length > 0) {
    details.push([wine.grapes.length === 1 ? "Rebsorte" : "Rebsorten", wine.grapes.join(", ")]);
  }
  if (wine.oaked !== null) {
    details.push(["Ausbau", wine.oaked ? "Im Eichenfass" : "Ohne Eichenfass"]);
  }
  if (wine.source_type === "geschenkt") {
    details.push(["Erhalten als", wine.gift_from ? `Geschenk von ${wine.gift_from}` : "Geschenk"]);
  } else {
    if (wine.purchased_at) details.push(["Gekauft bei", wine.purchased_at]);
    if (wine.purchase_price !== null) {
      details.push(["Preis pro Flasche", <span key="price" className="tabular-nums">{formatPrice(wine.purchase_price)}</span>]);
    }
  }
  if (wine.rating) details.push(["Bewertung", <Stars key="rating" rating={wine.rating} />]);
  if (wine.notes) {
    details.push(["Notizen", <span key="notes" className="whitespace-pre-line">{wine.notes}</span>]);
  }

  const kindAndOrigin = [wineKind(wine), originLine(wine)].filter(Boolean).join(" · ");

  // Etikett-Foto: privat gespeichert, angezeigt über eine signierte Adresse.
  const photo = wine.label_photo_path;
  const photoUrls = photo ? await signPhotoUrls([photo]) : {};

  const links = buyLinks(wine);

  const bottles = rows.reduce((sum, row) => sum + row.count, 0);
  const drink = drinkShort({ from: wine.info_drink_from, until: wine.info_drink_until }, zurichYear());
  const facts: Fact[] = [
    { label: "Keller", value: formatBottles(bottles) },
    { label: "Glas", value: GLASS_SHORT_NAMES[wine.glass] },
    ...(drink ? [{ label: "Trinken", value: drink }] : []),
  ];

  return (
    <Page
      hero={
        <WineHero
          category={categoryOf(wine)}
          kind={wineKind(wine)}
          photo={photo}
          url={photo ? photoUrls[photo] : null}
          alt={`Etikett von ${wineFullName(wine)}`}
        />
      }
    >
      {/* pb-12: Auch das Ende der Seite lässt sich am Hinweis «Rückgängig» vorbei nach oben rollen. */}
      <div className="space-y-5 pb-12">
        <WineHeading producer={wine.producer} title={wineTitle(wine)} rating={wine.rating} line={kindAndOrigin} />
        <Facts facts={facts} />
        <TasteProfile taste={wine.info_taste} />
        <FoodPairing food={wine.info_food} />

        <Card>
          <StockPanel wineId={wine.id} rows={rows} />
        </Card>

        <Card>
          <CardTitle>Glas</CardTitle>
          <p className="text-xl font-medium">
            <GlassName glass={wine.glass} />
          </p>
          <p className="text-ink-muted">{describeGlassSource(wine.glass_source, wine.glass_match)}</p>
          {wine.glass_reason ? <p className="mt-1">{wine.glass_reason}</p> : null}
        </Card>

        <MarketCard
          wine={{ producer: wine.producer, name: wine.name, vintage: wine.vintage, appellation: wine.appellation }}
        />

        <WineInfoCard id={wine.id} kind="wine" info={wine} />

        {details.length > 0 ? (
          <Card>
            <CardTitle>Angaben</CardTitle>
            {/* -mb-2: Die letzte Zeile bringt ihren Abstand selbst mit. */}
            <dl className="-mb-2 divide-y divide-line">
              {details.map(([label, value]) => (
                <div key={label} className="py-2">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="text-lg">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ) : null}

        {links.length > 0 ? (
          <Card>
            <CardTitle>Nachkaufen</CardTitle>
            <BuyLinks links={links} />
          </Card>
        ) : null}

        <div className="space-y-3">
          <Link href={`/wein/${wine.id}/bearbeiten`} className={buttonClass("secondary", "w-full")}>
            Bearbeiten
          </Link>
          <MoveToWishlist wineId={wine.id} name={wineFullName(wine)} />
          <DeleteWine wineId={wine.id} name={wineFullName(wine)} />
        </div>
      </div>
    </Page>
  );
}
