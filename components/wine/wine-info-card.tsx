import type { ReactNode } from "react";

import { Card, CardTitle } from "@/components/ui/card";
import { drinkStatus, drinkWindowText, zurichYear } from "@/lib/drinking";
import type { WineInfoInput } from "@/lib/wine-form";

import { DrinkBadge } from "./drink-badge";
import { WineInfoButton } from "./wine-info-button";

/**
 * Block «Wein-Info» (SPEC §6, §8): Beschreibung, Serviertemperatur, Dekantieren, passende
 * Gerichte und Trinkfenster mit Trinkreife – für einen Wein im Keller (`kind` «wine») und
 * für einen gemerkten Wein («wish»). Geschmack und Gerichte stehen weiter oben auf der Seite. Darunter der Knopf, mit dem die App sie ergänzt.
 */
export function WineInfoCard({ id, kind, info: wine }: { id: string; kind: "wine" | "wish"; info: WineInfoInput }) {
  const drinkWindow = { from: wine.info_drink_from, until: wine.info_drink_until };
  const status = drinkStatus(drinkWindow, zurichYear());
  const windowText = drinkWindowText(drinkWindow);
  const info: [label: string, value: ReactNode][] = [];
  if (status && windowText) {
    info.push([
      "Trinkfenster",
      <span key="window">
        <span className="tabular-nums">{windowText}</span>
        <DrinkBadge status={status} className="font-medium" />
      </span>,
    ]);
  }
  if (wine.info_serving_temp) info.push(["Serviertemperatur", wine.info_serving_temp]);
  if (wine.info_decant) info.push(["Dekantieren", wine.info_decant]);
  const hasInfo =
    Boolean(wine.info_description) || info.length > 0 || wine.info_food.length > 0 || wine.info_taste !== null;

  return (
    <Card>
      <CardTitle>Wein-Info</CardTitle>
      {hasInfo ? (
        <>
          <p className="text-ink-muted">{wine.info_source === "ki" ? "KI-Einschätzung" : "Von dir bearbeitet"}</p>
          {wine.info_description ? (
            <p className="mt-3 text-lg whitespace-pre-line">{wine.info_description}</p>
          ) : null}
          {info.length > 0 ? (
            <dl className="mt-2 divide-y divide-line">
              {info.map(([label, value]) => (
                <div key={label} className="py-2">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="text-lg">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      ) : (
        <p className="text-ink-muted">
          Noch keine Wein-Info. Die App kann Beschreibung, Serviertemperatur, passende Gerichte und
          Trinkfenster als KI-Einschätzung ergänzen.
        </p>
      )}
      <div className="mt-3">
        <WineInfoButton id={id} kind={kind} hasInfo={hasInfo} edited={wine.info_source === "bearbeitet"} />
      </div>
    </Card>
  );
}
