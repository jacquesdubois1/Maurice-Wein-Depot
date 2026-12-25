import Link from "next/link";
import type { ReactNode } from "react";

import { Bottle } from "@/components/drawings/bottle";
import { BackLink } from "@/components/ui/back-link";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { buyLinks } from "@/lib/buy-links";
import { describeGlassSource } from "@/lib/glasses";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { formatPrice, originLine, wineFullName, wineKind, wineTitle } from "@/lib/wine-text";
import { getWine } from "@/lib/wines";

import { BuyLinks } from "./buy-links";
import { DeleteWine } from "./delete-wine";
import { GlassName } from "./glass-name";
import { LabelPhoto } from "./label-photo";
import { Stars } from "./rating";
import { StockPanel } from "./stock-panel";
import { WineGone } from "./wine-gone";
import { MarketCard } from "./market-card";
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

  return (
    <>
      <BackLink href="/">Zum Keller</BackLink>
      {/* pb-12: Auch das Ende der Seite lässt sich am Hinweis «Rückgängig» vorbei nach oben rollen. */}
      <div className="space-y-5 pb-12">
        <header className="flex gap-4">
          {photo ? null : <Bottle color={wine.color} label={wineKind(wine)} className="h-36" />}
          <div className="min-w-0 flex-1">
            {wine.producer ? <p className="text-lg text-ink-muted">{wine.producer}</p> : null}
            <h1 className="font-serif text-3xl font-medium">{wineTitle(wine)}</h1>
            <p className="mt-1 text-ink-muted">{kindAndOrigin}</p>
          </div>
        </header>
        {photo ? (
          // Mit Foto: gross unter dem Namen (SPEC §8) – wer von der Liste kommt, liest zuerst, welcher
          // Wein es ist. Ohne Foto steht die gezeichnete Flasche neben dem Namen.
          <LabelPhoto
            key={photo}
            path={photo}
            url={photoUrls[photo]}
            alt={`Etikett von ${wineFullName(wine)}`}
            sizes="(min-width: 36rem) 34rem, 100vw"
            className="aspect-[4/5] w-full rounded-2xl border border-line short:aspect-auto short:h-[70dvh]"
            fallback={
              <div className="flex aspect-[4/5] w-full items-center justify-center rounded-2xl border border-line bg-raised short:aspect-auto short:h-[70dvh]">
                <Bottle color={wine.color} label={wineKind(wine)} className="h-36" />
              </div>
            }
          />
        ) : null}

        <Card>
          <CardTitle>Glas</CardTitle>
          <p className="text-xl font-medium">
            <GlassName glass={wine.glass} />
          </p>
          <p className="text-ink-muted">{describeGlassSource(wine.glass_source, wine.glass_match)}</p>
          {wine.glass_reason ? <p className="mt-1">{wine.glass_reason}</p> : null}
        </Card>

        <Card>
          <StockPanel wineId={wine.id} rows={rows} />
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
          <DeleteWine wineId={wine.id} name={wineFullName(wine)} />
        </div>
      </div>
    </>
  );
}
