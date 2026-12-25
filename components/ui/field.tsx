import { useId, type ComponentProps, type ReactNode } from "react";

import { AlertIcon, ChevronDownIcon, SearchIcon } from "@/components/icons";

// Eingabefelder mit Beschriftung, Erläuterung und Fehlermeldung. Alle Felder sind
// 56 px hoch und gleich breit; die Erläuterung steht über dem Feld, damit die
// Bildschirmtastatur sie nicht verdeckt.

const FIELD_BASE =
  "block w-full rounded-xl border border-line-strong bg-surface px-4 text-lg text-ink placeholder:text-ink-muted disabled:bg-raised aria-invalid:border-danger";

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
  /**
   * Die Angabe stammt von der KI und wurde noch nicht angefasst (SPEC §6): Neben der
   * Beschriftung steht leise «bitte prüfen».
   */
  mark?: boolean;
};

/** Der Vermerk an Angaben, die die KI gefüllt hat. */
export const CHECK_MARK = "bitte prüfen";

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
  mark = false,
  children,
}: Frame & { id: string; children: ReactNode }) {
  return (
    <div data-field={field}>
      {/* Hat der Vermerk neben einer langen Beschriftung keinen Platz, rutscht er darunter. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <label htmlFor={id} className="block font-medium">
          {label}
        </label>
        {mark ? (
          <span id={`${id}-mark`} data-mark className="text-ink-muted">
            {CHECK_MARK}
          </span>
        ) : null}
      </div>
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

function describedBy(id: string, hint: ReactNode, error?: string | null, mark?: boolean) {
  return (
    [mark ? `${id}-mark` : "", hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") ||
    undefined
  );
}

export function TextField({
  label,
  hint,
  error,
  field,
  narrow,
  mark,
  className = "",
  ...props
}: Frame & ComponentProps<"input">) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} field={field} narrow={narrow} mark={mark}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, mark)}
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
  mark,
  minLines = 3,
  className = "",
  ...props
}: Frame & { minLines?: number } & Omit<ComponentProps<"textarea">, "rows">) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} field={field} mark={mark}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, mark)}
        className={`${FIELD_BASE} field-sizing-content resize-none py-3 ${className}`}
        // Zeilen zu 28 px, dazu Innenabstand (2 × 12 px) und Rand (2 × 1 px)
        // … aber nie niedriger als ein einzeiliges Feld (56 px)
        style={{ minHeight: `max(3.5rem, calc(${minLines} * 1.75rem + 1.5rem + 2px))` }}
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
      {/* Gleiches Feld wie die Textfelder, auf jedem Handy: eigener Winkel statt dem des Systems. */}
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={`${FIELD_CLASS} appearance-none truncate pr-12 ${className}`}
          {...props}
        >
          {children}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-4 size-6 -translate-y-1/2 text-ink-muted" />
      </div>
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

/** Suche über einer Liste: rund, mit Lupe. Die Beschriftung hören nur Bedienungshilfen. */
export function SearchField({
  value,
  onSearch,
  placeholder,
}: {
  value: string;
  onSearch: (value: string) => void;
  placeholder: string;
}) {
  return (
    <form
      role="search"
      className="relative"
      onSubmit={(event) => {
        // «Suchen» auf der Tastatur: Es gibt nichts abzuschicken, die Tastatur geht zu.
        event.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }}
    >
      <SearchIcon className="pointer-events-none absolute inset-y-0 left-5 my-auto size-6 text-ink-muted" />
      <input
        type="search"
        aria-label="Suche"
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onSearch(event.target.value)}
        className="block min-h-14 w-full appearance-none rounded-full bg-raised pr-5 pl-14 text-lg text-ink placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
      />
    </form>
  );
}
