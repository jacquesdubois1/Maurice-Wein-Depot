import { useId, type ReactNode } from "react";

import { FieldError } from "@/components/ui/field";

/**
 * Auswahl aus wenigen Möglichkeiten, nebeneinander als gleich breite Felder
 * (z. B. Rot / Weiss / Rosé). Dahinter stehen gewöhnliche Auswahlknöpfe: Tastatur
 * und Bedienungshilfen funktionieren wie gewohnt. Das gewählte Feld steht in Tinte.
 */
export function ChoiceGroup<T extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
  error,
  field,
  disabled = false,
  legendHidden = false,
}: {
  legend: string;
  /** Die Beschriftung steht schon als Überschrift darüber; hier nur für Bedienungshilfen. */
  legendHidden?: boolean;
  hint?: ReactNode;
  options: readonly { value: T; label: string }[];
  value: T | "";
  onChange: (value: T) => void;
  error?: string | null;
  field?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset
      role="radiogroup"
      aria-invalid={error ? true : undefined}
      data-field={field}
      aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}
      disabled={disabled}
      className="min-w-0"
    >
      <legend className={legendHidden ? "sr-only" : "font-medium"}>{legend}</legend>
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-muted">
          {hint}
        </p>
      ) : null}
      <div
        className={legendHidden && !hint ? "grid gap-2" : "mt-2 grid gap-2"}
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-surface px-2 py-2 text-center text-lg font-medium text-ink transition-colors select-none active:bg-raised has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </fieldset>
  );
}
