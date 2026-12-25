"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";

import { forgetPhotoUrl, photoUrl } from "@/lib/photo-urls";
import { useHydrated } from "@/lib/use-hydrated";

/**
 * Etikett-Foto aus dem privaten Speicher des Kontos, über eine signierte Adresse.
 *
 * Die Fläche hat ihre Grösse von aussen (`className`) und steht von Anfang an da: Das
 * Bild erscheint darin, ohne dass sich etwas verschiebt. Es wird erst im Browser
 * eingesetzt, weil erst der weiss, ob er das Foto schon hat (lib/photo-urls.ts) – so
 * lädt er es nicht bei jedem Aufruf neu. Fehlt das Foto oder lässt es sich nicht laden,
 * steht `fallback` da.
 *
 * Für ein anderes Foto neu einhängen (`key` = Pfad).
 */
export function LabelPhoto({
  path,
  url,
  alt,
  sizes,
  fit = "contain",
  fallback = null,
  background = "bg-raised",
  className = "",
}: {
  path: string;
  /** Neue signierte Adresse vom Server, falls er eine ausstellen konnte */
  url?: string | null;
  alt: string;
  /** Breite des Bilds auf dem Bildschirm, z. B. «96px» */
  sizes: string;
  fit?: "contain" | "cover";
  fallback?: ReactNode;
  /** Farbe hinter dem Foto, solange es lädt und wo es die Fläche nicht füllt */
  background?: string;
  className?: string;
}) {
  const hydrated = useHydrated();
  const [src, setSrc] = useState(() => (typeof window === "undefined" ? null : photoUrl(path, url)));

  if (hydrated && !src) return <>{fallback}</>;

  return (
    <div className={`relative overflow-hidden ${background} ${className}`}>
      {hydrated && src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          // Die Adresse ist signiert und nur kurz gültig: Das Bild kommt direkt aus dem
          // Speicher, nicht über die Bildverkleinerung von Next (Fotos sind schon klein).
          unoptimized
          className={fit === "cover" ? "object-cover" : "object-contain"}
          onError={() => {
            // Die gemerkte Adresse gilt nicht mehr: einmal mit der neuen versuchen.
            forgetPhotoUrl(path);
            setSrc(url && url !== src ? photoUrl(path, url) : null);
          }}
        />
      ) : null}
    </div>
  );
}
