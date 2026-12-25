import Link from "next/link";
import type { ReactNode } from "react";

import { WineBottle } from "@/components/drawings/wine-bottle";
import { categoryOf, type WineCategory } from "@/lib/category";
import type { WineColor } from "@/lib/glasses";
import { thumbPath } from "@/lib/photos";
import { wineTitle } from "@/lib/wine-text";

import { LabelPhoto } from "./label-photo";

const TINT: Record<WineCategory, string> = {
  rot: "bg-tint-rot",
  weiss: "bg-tint-weiss",
  rose: "bg-tint-rose",
  schaum: "bg-tint-schaum",
};

type RowWine = {
  producer: string | null;
  name: string;
  vintage: number | null;
  color: WineColor | null;
  sparkling: boolean;
  appellation: string | null;
  label_photo_path: string | null;
};

/**
 * Ein Wein als kurze Zeile in Keller und Merkliste: links Etikett oder Flasche, daneben Name
 * und Produzent. Der Tipp auf die Zeile führt zum Wein. `children` steht unter dem Produzenten,
 * `aside` rechts innerhalb des Links.
 */
export function WineRowLink({
  href,
  wine,
  kind,
  thumbs,
  aside,
  children,
}: {
  href: string;
  wine: RowWine;
  /** Art des Weins in Worten, für Bedienungshilfen */
  kind: string;
  /** Signierte Adressen der kleinen Etikett-Bilder (Pfad → Adresse) */
  thumbs: Record<string, string>;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const category = categoryOf(wine);
  const thumb = wine.label_photo_path ? thumbPath(wine.label_photo_path) : null;
  const picture = "relative min-h-24 w-18 shrink-0 self-stretch overflow-hidden min-[360px]:w-20";
  const bottle = (
    <div className={`${picture} ${category ? TINT[category] : "bg-raised"}`}>
      <WineBottle
        category={category}
        label={kind || "Wein"}
        className="absolute top-2.5 left-1/2 h-36 -translate-x-1/2"
      />
    </div>
  );
  return (
    <Link
      href={href}
      className="flex min-w-0 flex-1 items-center rounded-[1.25rem] transition-colors active:bg-raised"
    >
      {thumb ? (
        // Das Bild schmückt nur: Der Name des Weins steht daneben.
        <LabelPhoto
          key={thumb}
          path={thumb}
          url={thumbs[thumb]}
          alt=""
          sizes="80px"
          fit="cover"
          className={picture}
          fallback={bottle}
        />
      ) : (
        bottle
      )}
      <div className="min-w-0 flex-1 py-3 pr-2 pl-3 min-[360px]:pl-4">
        <h3 className="text-lg leading-6 font-bold hyphens-auto">{wineTitle(wine)}</h3>
        {wine.producer ? <p className="leading-6 text-ink-muted hyphens-auto">{wine.producer}</p> : null}
        {children}
      </div>
      {aside}
    </Link>
  );
}

/** Rahmen der Zeile. */
export const WINE_ROW = "overflow-hidden rounded-[1.25rem] bg-row";
