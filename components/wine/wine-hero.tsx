import { WineBottle } from "@/components/drawings/wine-bottle";
import { StarIcon } from "@/components/icons";
import type { WineCategory } from "@/lib/category";

import { LabelPhoto } from "./label-photo";

/** Das Bild des Weins im weinroten Kopf: das Foto des Etiketts, ganz und gross, sonst die Flasche. */
export function WineHero({
  category,
  kind,
  photo,
  url,
  alt,
}: {
  category: WineCategory | null;
  kind: string;
  photo: string | null;
  url?: string | null;
  alt: string;
}) {
  const bottle = <WineBottle category={category} label={kind || "Wein"} onWine className="h-52 short:h-40" />;
  return (
    <div className="flex justify-center">
      {photo ? (
        <LabelPhoto
          key={photo}
          path={photo}
          url={url}
          alt={alt}
          sizes="22rem"
          background=""
          className="h-[min(26rem,52dvh)] w-full rounded-2xl short:h-[60dvh]"
          fallback={bottle}
        />
      ) : (
        bottle
      )}
    </div>
  );
}

/** Produzent, Name, Bewertung und Herkunft: das Erste auf dem weissen Blatt. */
export function WineHeading({
  producer,
  title,
  rating,
  line,
}: {
  producer: string | null;
  title: string;
  rating: number | null;
  line: string;
}) {
  return (
    <header>
      {producer ? <p className="text-lg text-ink-muted">{producer}</p> : null}
      <h1 className="text-3xl font-bold">{title}</h1>
      {rating ? (
        <p className="mt-1 flex items-center gap-1 font-medium">
          <StarIcon filled className="size-6 shrink-0 text-star" />
          {rating} von 5
        </p>
      ) : null}
      {line ? <p className="mt-1 text-ink-muted">{line}</p> : null}
    </header>
  );
}

export type Fact = { label: string; value: string };

/** Die drei wichtigsten Angaben nebeneinander: Bestand, Glas, Trinkfenster. */
export function Facts({ facts }: { facts: readonly Fact[] }) {
  if (facts.length === 0) return null;
  return (
    <dl
      className="grid gap-1 rounded-[1.25rem] border border-line px-2 py-3 text-center"
      style={{ gridTemplateColumns: `repeat(${facts.length}, minmax(min-content, 1fr))` }}
    >
      {facts.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="leading-6 text-ink-muted">{label}</dt>
          <dd className="leading-6 font-bold tabular-nums break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
