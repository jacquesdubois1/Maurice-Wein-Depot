import { useId, type ComponentProps, type ReactNode } from "react";

import { AlertIcon } from "@/components/icons";

// Eingabefelder mit Beschriftung, Erläuterung und Fehlermeldung. Alle Felder sind
// 56 px hoch und gleich breit; die Erläuterung steht über dem Feld, damit die
// Bildschirmtastatur sie nicht verdeckt.

const FIELD_BASE =
  "block w-full rounded-xl border border-line-strong bg-surface px-4 text-lg text-ink placeholder:text-ink-muted disabled:bg-paper aria-invalid:border-danger";

export const FIELD_CLASS = `${FIELD_BASE} min-h-14`;

type Frame = {
  label: string;
  /** Einzeilige Erläuterung, ohne Schlusspunkt */
  hint?: ReactNode;
  error?: string | null;
  /** Name des Felds im Formular: Damit findet das Formular das erste Feld mit Fehler. */
  field?: string;
  /** Schmales Feld für kurze Angaben wie Jahrgang oder Preis */
  narrow?: boolean;
};

/** Meldung unter einem Feld oder einer Gruppe. */
export function FieldError({ id, message }: { id?: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-2 flex gap-2 font-medium text-danger">
      <AlertIcon className="h-7 w-6 shrink-0" />
      <span className="min-w-0">{message}</span>
    </p>
  );
}

function FieldFrame({
  id,
  label,
  hint,
  error,
  field,
  narrow = false,
  children,
}: Frame & { id: string; children: ReactNode }) {
  return (
    <div data-field={field}>
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-muted">
          {hint}
        </p>
      ) : null}
      <div className={narrow ? "mt-2 max-w-40" : "mt-2"}>{children}</div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

function describedBy(id: string, hint: ReactNode, error?: string | null) {
  return [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
}

export function TextField({
  label,
  hint,
  error,
  field,
  narrow,
  className = "",
  ...props
}: Frame & ComponentProps<"input">) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} field={field} narrow={narrow}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={`${FIELD_CLASS} ${className}`}
        {...props}
      />
    </FieldFrame>
  );
}

/**
 * Mehrzeiliges Feld. Es ist mindestens `minLines` Zeilen hoch und wächst mit dem Text
 * (`field-sizing`), damit beim Schreiben alles zu sehen ist. Browser, die das nicht
 * können, lassen im Feld rollen.
 */
export function TextAreaField({
  label,
  hint,
  error,
  field,
  minLines = 3,
  className = "",
  ...props
}: Frame & { minLines?: number } & Omit<ComponentProps<"textarea">, "rows">) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} field={field}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={`${FIELD_BASE} field-sizing-content resize-none py-3 ${className}`}
        // Zeilen zu 28 px, dazu Innenabstand (2 × 12 px) und Rand (2 × 1 px)
        style={{ minHeight: `calc(${minLines} * 1.75rem + 1.5rem + 2px)` }}
        {...props}
      />
    </FieldFrame>
  );
}

export function SelectField({
  label,
  hint,
  error,
  field,
  className = "",
  children,
  ...props
}: Frame & ComponentProps<"select">) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} field={field}>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={`${FIELD_CLASS} ${className}`}
        {...props}
      >
        {children}
      </select>
    </FieldFrame>
  );
}

/** Kästchen mit Beschriftung; die ganze Zeile lässt sich antippen. */
export function CheckboxField({
  label,
  hint,
  className = "",
  ...props
}: { label: string; hint?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  const id = useId();
  return (
    <div className={className}>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
        <input
          type="checkbox"
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="size-7 shrink-0 accent-ink"
          {...props}
        />
        <span className="min-w-0">{label}</span>
      </label>
      {hint ? (
        // Eingerückt bis unter die Beschriftung: Kästchen 28 px + Abstand 12 px
        <p id={`${id}-hint`} className="-mt-1 pl-10 text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
