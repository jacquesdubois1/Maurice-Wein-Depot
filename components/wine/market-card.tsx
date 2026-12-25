"use client";

import { useEffect, useRef, useState } from "react";

import { ExternalIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { MARKET_MESSAGES, type Market, type MarketFacts, type MarketResponse } from "@/lib/market";

type State =
  | { phase: "idle" }
  | { phase: "searching" }
  | { phase: "found"; market: Market }
  | { phase: "nothing" }
  | { phase: "error"; message: string };

/**
 * Preis und Bewertung aus der Google-Suche, mit Quellen. Nach einem Scan sucht die Karte
 * von selbst (`auto`), sonst auf Knopfdruck: Jede Suche zählt zum Tageslimit. Das Ergebnis
 * wird nicht gespeichert, das verlangt Google.
 */
export function MarketCard({ wine, auto = false }: { wine: MarketFacts; auto?: boolean }) {
  const [state, setState] = useState<State>({ phase: auto ? "searching" : "idle" });
  const running = useRef<AbortController | null>(null);

  async function search() {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    let next: State;
    try {
      const response = await fetch("/api/market", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(wine),
        signal: controller.signal,
      });
      const result = (await response.json()) as MarketResponse;
      if (!result.ok) next = { phase: "error", message: result.message };
      else next = result.market ? { phase: "found", market: result.market } : { phase: "nothing" };
    } catch {
      next = { phase: "error", message: MARKET_MESSAGES.unreachable };
    }
    if (!controller.signal.aborted) setState(next);
  }

  // Nur einmal beim Erscheinen: Eine neue Karte je Scan erhält einen eigenen `key`.
  const start = useRef(search);
  useEffect(() => {
    if (!auto) return;
    // Der kleine Aufschub verhindert in der Entwicklung eine doppelte, gezählte Abfrage.
    const timer = setTimeout(() => void start.current(), 0);
    return () => clearTimeout(timer);
  }, [auto]);
  useEffect(() => () => running.current?.abort(), []);

  const again = (label: string) => (
    <Button
      variant="secondary"
      className="mt-3 w-full"
      onClick={() => {
        setState({ phase: "searching" });
        void search();
      }}
    >
      {label}
    </Button>
  );

  return (
    <Card>
      <CardTitle>Preis und Bewertung</CardTitle>
      <div aria-live="polite">
        {state.phase === "idle" ? (
          <>
            <p className="text-ink-muted">Die App sucht im Internet nach dem aktuellen Preis und der Bewertung</p>
            {again("Preis suchen")}
          </>
        ) : state.phase === "searching" ? (
          <p className="flex items-center gap-3 text-ink-muted">
            <SpinnerIcon className="size-6 shrink-0" />
            Preis und Bewertung werden gesucht …
          </p>
        ) : state.phase === "found" ? (
          <Found market={state.market} />
        ) : state.phase === "nothing" ? (
          <p className="text-ink-muted">Zu diesem Wein war nichts Verlässliches zu finden</p>
        ) : (
          <>
            <p className="text-ink-muted">{state.message}</p>
            {again("Nochmals suchen")}
          </>
        )}
      </div>
    </Card>
  );
}

function Found({ market }: { market: Market }) {
  return (
    <>
      <dl className="divide-y divide-line">
        <div className="py-2">
          <dt className="text-ink-muted">Preis</dt>
          <dd className="text-lg">{market.price ?? "Nicht gefunden"}</dd>
        </div>
        <div className="py-2">
          <dt className="text-ink-muted">Bewertung</dt>
          <dd className="text-lg">{market.rating ?? "Nicht gefunden"}</dd>
        </div>
      </dl>
      <p className="mt-1 text-ink-muted">Von der KI in der Google-Suche gefunden, heute. Jahrgang und Händler bitte prüfen.</p>
      <ul className="mt-1 divide-y divide-line">
        {market.sources.map((source) => (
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
      {market.suggestions ? (
        // Fremdes HTML: ohne Skripte und ohne Zugriff auf die App, Links öffnen ein neues Fenster.
        <iframe
          title="Suchvorschläge von Google"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={`<base target="_blank">${market.suggestions}`}
          className="mt-2 h-16 w-full border-0"
        />
      ) : null}
    </>
  );
}
