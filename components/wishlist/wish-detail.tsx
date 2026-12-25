import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Page } from "@/components/ui/page";
import { BuyLinks } from "@/components/wine/buy-links";
import { GlassName } from "@/components/wine/glass-name";
import { Stars } from "@/components/wine/rating";
import { MarketCard } from "@/components/wine/market-card";
import { FoodPairing, TasteProfile } from "@/components/wine/taste-profile";
import { Facts, WineHeading, WineHero, type Fact } from "@/components/wine/wine-hero";
import { WineInfoCard } from "@/components/wine/wine-info-card";
import { buyLinks } from "@/lib/buy-links";
import { categoryOf } from "@/lib/category";
import { drinkShort, zurichYear } from "@/lib/drinking";
import { GLASS_SHORT_NAMES, describeGlassSource } from "@/lib/glasses";
import { signPhotoUrls } from "@/lib/photo-store";
import { formatPrice, originLine, wineFullName, wineTitle } from "@/lib/wine-text";
import { formatDate, wishKind } from "@/lib/wish";
import { getWish } from "@/lib/wishlist";

import { DeleteWish } from "./delete-wish";
import { WishGone } from "./wish-gone";

/**
 * Ein gemerkter Wein mit Glas-Empfehlung, Wein-Info und Kauf-Links (SPEC §8). Liest Daten
 * des Kontos und die Adresse der Seite, gehört darum hinter <Suspense>.
 */
export async function WishDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wish = await getWish(id);
  if (!wish) return <WishGone />;

  const kind = wishKind(wish);
  const kindAndOrigin = [kind, originLine(wish)].filter(Boolean).join(" · ");
  const photo = wish.label_photo_path;
  const photoUrls = photo ? await signPhotoUrls([photo]) : {};

  const seen: [label: string, value: ReactNode][] = [];
  if (wish.seen_at) seen.push(["Wo", wish.seen_at]);
  seen.push(["Wann", <span key="when" className="tabular-nums">{formatDate(wish.seen_on)}</span>]);
  if (wish.price_seen !== null) {
    seen.push(["Preis", <span key="price" className="tabular-nums">{formatPrice(wish.price_seen)}</span>]);
  }
  if (wish.rating) seen.push(["Bewertung", <Stars key="rating" rating={wish.rating} />]);
  if (wish.notes) seen.push(["Notizen", <span key="notes" className="whitespace-pre-line">{wish.notes}</span>]);

  const details: [label: string, value: ReactNode][] = [];
  if (wish.grapes.length > 0) {
    details.push([wish.grapes.length === 1 ? "Rebsorte" : "Rebsorten", wish.grapes.join(", ")]);
  }
  if (wish.oaked !== null) details.push(["Ausbau", wish.oaked ? "Im Eichenfass" : "Ohne Eichenfass"]);

  const links = buyLinks(wish, wish.buy_url);

  const drink = drinkShort({ from: wish.info_drink_from, until: wish.info_drink_until }, zurichYear());
  const facts: Fact[] = [
    ...(wish.glass ? [{ label: "Glas", value: GLASS_SHORT_NAMES[wish.glass] }] : []),
    ...(drink ? [{ label: "Trinken", value: drink }] : []),
  ];

  return (
    <Page
      hero={
        <WineHero
          category={categoryOf(wish)}
          kind={kind}
          photo={photo}
          url={photo ? photoUrls[photo] : null}
          alt={`Etikett von ${wineFullName(wish)}`}
        />
      }
    >
      <div className="space-y-5">
        <WineHeading producer={wish.producer} title={wineTitle(wish)} rating={wish.rating} line={kindAndOrigin} />
        <Facts facts={facts} />

        {/* Der eine Hauptknopf: Aus dem gemerkten Wein wird ein Wein im Keller (SPEC §8). */}
        <Link href={`/wein/neu?merkliste=${wish.id}`} className={buttonClass("primary", "w-full")}>
          Gekauft – in den Keller
        </Link>

        <TasteProfile taste={wish.info_taste} />
        <FoodPairing food={wish.info_food} />

        <Card>
          <CardTitle>Glas</CardTitle>
          {wish.glass && wish.glass_source ? (
            <>
              <p className="text-xl font-medium">
                <GlassName glass={wish.glass} />
              </p>
              <p className="text-ink-muted">{describeGlassSource(wish.glass_source, wish.glass_match)}</p>
              {wish.glass_reason ? <p className="mt-1">{wish.glass_reason}</p> : null}
            </>
          ) : (
            <p className="text-ink-muted">
              {wish.color
                ? "Noch keine Empfehlung. Beim nächsten Speichern sucht die App das Glas."
                : "Für die Empfehlung fehlt die Farbe des Weins. Du kannst sie unter «Bearbeiten» ergänzen."}
            </p>
          )}
        </Card>

        <Card>
          <CardTitle>Entdeckt</CardTitle>
          {/* -mb-2: Die letzte Zeile bringt ihren Abstand selbst mit. */}
          <dl className="-mb-2 divide-y divide-line">
            {seen.map(([label, value]) => (
              <div key={label} className="py-2">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="text-lg">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {links.length > 0 ? (
          <Card>
            <CardTitle>Kaufen</CardTitle>
            <BuyLinks links={links} />
          </Card>
        ) : null}

        <MarketCard
          wine={{ producer: wish.producer, name: wish.name, vintage: wish.vintage, appellation: wish.appellation }}
        />

        <WineInfoCard id={wish.id} kind="wish" info={wish} />

        {details.length > 0 ? (
          <Card>
            <CardTitle>Angaben</CardTitle>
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

        <div className="space-y-3">
          <Link href={`/merkliste/${wish.id}/bearbeiten`} className={buttonClass("secondary", "w-full")}>
            Bearbeiten
          </Link>
          <DeleteWish wishId={wish.id} name={wineFullName(wish)} />
        </div>
      </div>
    </Page>
  );
}
