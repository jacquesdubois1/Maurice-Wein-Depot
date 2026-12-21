import { useId } from "react";

import { StarIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ratingText } from "@/lib/wine-text";

const STARS = [1, 2, 3, 4, 5] as const;

/** Bewertung zum Lesen: fünf Sterne und daneben dasselbe in Worten. */
export function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3">
      <span className="flex" aria-hidden="true">
        {STARS.map((star) => (
          <StarIcon key={star} filled={star <= rating} className="size-6" />
        ))}
      </span>
      <span>{ratingText(rating)}</span>
    </span>
  );
}

/**
 * Bewertung zum Eingeben: fünf Sterne zum Antippen, darunter dasselbe in Worten.
 * Jeder Stern ist ein eigenes 48-px-Feld. Entfernt wird über einen Knopf mit Wort,
 * nicht über nochmaliges Antippen.
 */
export function RatingField({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="font-medium">Bewertung</legend>
      {/* -ml-3: Der erste Stern steht auf der Linie der Beschriftungen, nicht 12 px daneben. */}
      <div className="mt-1 -ml-3 flex">
        {STARS.map((star) => (
          <label
            key={star}
            className="flex size-12 cursor-pointer items-center justify-center rounded-xl transition-colors active:bg-raised has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={id}
              checked={value === star}
              onChange={() => onChange(star)}
              aria-label={ratingText(star)}
              className="sr-only"
            />
            {/* Grösser als die übrigen Symbole: Die Sterne sind hier die Bedienung selbst. */}
            <StarIcon filled={star <= value} className="size-8" />
          </label>
        ))}
      </div>
      <p className="text-ink-muted">{value > 0 ? ratingText(value) : "Noch keine Bewertung"}</p>
      {value > 0 ? (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => onChange(0)}>
          Bewertung entfernen
        </Button>
      ) : null}
    </fieldset>
  );
}
