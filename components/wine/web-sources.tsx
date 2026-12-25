import { ExternalIcon } from "@/components/icons";
import type { MarketSource } from "@/lib/market";

/** Woher eine Antwort aus der Google-Suche stammt. Googles Suchvorschläge gehören immer dazu. */
export function WebSources({ sources, suggestions }: { sources: MarketSource[]; suggestions: string }) {
  return (
    <>
      {sources.length > 0 ? (
        <ul className="mt-1 divide-y divide-line">
          {sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-between gap-3 py-2 text-lg"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{source.title}</span>
                <ExternalIcon className="size-6 shrink-0 text-ink-muted" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {suggestions ? (
        // Fremdes HTML: ohne Skripte und ohne Zugriff auf die App, Links öffnen ein neues Fenster.
        <iframe
          title="Suchvorschläge von Google"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={`<base target="_blank">${suggestions}`}
          className="mt-2 h-16 w-full border-0"
        />
      ) : null}
    </>
  );
}
