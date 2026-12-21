// Die sechs Gläser (RIEDEL Performance) als Seitenriss: Kelch, Stiel, Fuss und 1 dl Wein.
//
// Was gemessen ist und was nicht (Stand 18.12.2026):
// - Hersteller (riedel.com): Höhe 245 mm bei allen sechs, Inhalt randvoll und der
//   «grösste Durchmesser» des ganzen Glases.
// - Händler (barstuff.com): grösster Durchmesser des Kelchs und Durchmesser der Öffnung,
//   für Syrah, Sauvignon Blanc, Riesling und Chardonnay. Der Kelch ist dort 3–8 mm
//   schmaler als die Herstellerangabe. Gelesen wird das hier so: Die breiteste Stelle
//   dieser vier Gläser ist der Fuss.
// - Die Höhe des Kelchs gibt niemand an. Sie wird berechnet: so hoch, dass der
//   gezeichnete Kelch randvoll genau den Inhalt laut Hersteller fasst.
// - Geschätzt bleibt: auf welcher Höhe der Kelch am breitesten ist und wie rund sein
//   Boden ist; beim Cabernet und beim Pinot Noir auch Öffnung und Fuss.
//
// Die Umrisse sind damit nachgerechnet, aber nicht mit den echten Gläsern verglichen.
// Wer ein Glas daneben hält und eine Abweichung sieht, ändert nur die Zahlen in GLASSES.

import { GLASS_KEYS, type GlassKey } from "./glasses";

/** Höhe aller sechs Gläser in mm (Hersteller). */
export const GLASS_HEIGHT = 245;

/** In der Zeichnung eingeschenkt: 1 dl. */
export const POUR_ML = 100;

type Measures = {
  /** Artikelnummer der Zweierpackung */
  item: string;
  /** Inhalt randvoll in cm³ (Hersteller) */
  capacity: number;
  /** Grösster Durchmesser des Kelchs in mm */
  bowl: number;
  /** Durchmesser der Öffnung in mm */
  rim: number;
  /** Durchmesser des Fusses in mm */
  foot: number;
  /** Höhe der breitesten Stelle als Anteil der Kelchhöhe (geschätzt) */
  widestAt: number;
  /** Boden des Kelchs: 0.45 läuft spitz zu, 0.8 ist breit und rund (geschätzt) */
  belly: number;
  /** Ausgestellter Rand: um so viele mm zieht sich der Kelch darunter enger zusammen (geschätzt) */
  flare?: number;
};

/** Reihenfolge wie in SPEC §7. */
export const GLASSES: Record<GlassKey, Measures> = {
  // Kelch = Herstellerangabe (kein Händlermass gefunden). Öffnung und Fuss geschätzt.
  cabernet_merlot: {
    item: "6884/0",
    capacity: 834,
    bowl: 105,
    rim: 80,
    foot: 100,
    widestAt: 0.42,
    belly: 0.6,
  },
  // Kelch = Herstellerangabe. Hersteller: «Tulpenform mit leicht ausgestelltem Rand».
  // Öffnung im Verhältnis des Veritas-Glases gleicher Bauart (barstuff: 105 zu 70 mm).
  pinot_noir: {
    item: "6884/67",
    capacity: 830,
    bowl: 108,
    rim: 72,
    foot: 100,
    widestAt: 0.34,
    belly: 0.72,
    flare: 5,
  },
  syrah_shiraz: {
    item: "6884/41",
    capacity: 631,
    bowl: 93,
    rim: 62,
    foot: 100,
    widestAt: 0.38,
    belly: 0.58,
  },
  sauvignon_blanc: {
    item: "6884/33",
    capacity: 440,
    bowl: 82,
    rim: 53,
    foot: 90,
    widestAt: 0.4,
    belly: 0.55,
  },
  riesling: {
    item: "6884/15",
    capacity: 623,
    bowl: 90,
    rim: 60,
    foot: 96,
    widestAt: 0.4,
    belly: 0.55,
  },
  chardonnay: {
    item: "6884/97",
    capacity: 727,
    bowl: 105,
    rim: 74,
    foot: 108,
    widestAt: 0.45,
    belly: 0.72,
  },
};

// --- Rechnen ---------------------------------------------------------------
// Der halbe Kelch als Kurve aus Radius r und Höhe z (beides mm, z = 0 am Boden).

type Point = readonly [r: number, z: number];
type Segment = readonly [Point, Point, Point, Point];

/** Halber Umriss des Kelchs, vom Boden bis zum Rand. */
function profile(glass: Measures, height: number): Segment[] {
  const widest = glass.bowl / 2;
  const rim = glass.rim / 2;
  const zWidest = glass.widestAt * height;
  const rest = height - zWidest;

  // Unten: vom Stiel in einem Bogen hinaus zur breitesten Stelle.
  const lower: Segment = [
    [0, 0],
    [glass.belly * widest, 0],
    [widest, zWidest * 0.45],
    [widest, zWidest],
  ];

  // Oben: ein gleichmässiger Bogen nach innen, zum Rand hin fast gerade.
  // Mit ausgestelltem Rand zieht er erst enger zusammen und öffnet sich wieder.
  const upper: Segment = glass.flare
    ? [
        [widest, zWidest],
        [widest, zWidest + rest * 0.4],
        [rim - glass.flare, height - rest * 0.22],
        [rim, height],
      ]
    : [
        [widest, zWidest],
        [widest, zWidest + rest * 0.4],
        [rim + (widest - rim) * 0.3, height - rest * 0.35],
        [rim, height],
      ];

  return [lower, upper];
}

function pointAt([p0, p1, p2, p3]: Segment, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ];
}

const STEPS = 400;

/**
 * Inhalt des Drehkörpers in mm³, vom Boden bis zur Höhe `upTo`.
 * Jedes Kurvenstück wird in dünne Kegelstümpfe zerlegt.
 */
export function volumeOf(segments: readonly Segment[], upTo = Infinity): number {
  let sum = 0;
  for (const segment of segments) {
    let [r0, z0] = pointAt(segment, 0);
    for (let step = 1; step <= STEPS && z0 < upTo; step++) {
      let [r1, z1] = pointAt(segment, step / STEPS);
      if (z1 > upTo) {
        r1 = r0 + ((r1 - r0) * (upTo - z0)) / (z1 - z0);
        z1 = upTo;
      }
      sum += ((r0 * r0 + r0 * r1 + r1 * r1) / 3) * (z1 - z0);
      r0 = r1;
      z0 = z1;
    }
  }
  return Math.PI * sum;
}

/** Sucht die Stelle, an der eine steigende Funktion den Wert 0 erreicht. */
function solve(rising: (x: number) => number, from: number, to: number): number {
  let low = from;
  let high = to;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (rising(middle) < 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Schneidet den Umriss auf der Höhe `level` ab (für den Wein im Glas). */
function below(segments: readonly Segment[], level: number): Segment[] {
  const kept: Segment[] = [];
  for (const segment of segments) {
    if (segment[3][1] <= level) {
      kept.push(segment);
      continue;
    }
    if (segment[0][1] >= level) break;
    const t = solve((x) => pointAt(segment, x)[1] - level, 0, 1);
    const mix = (a: Point, b: Point): Point => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ];
    const [p0, p1, p2, p3] = segment;
    const q0 = mix(p0, p1);
    const q1 = mix(p1, p2);
    const q2 = mix(p2, p3);
    const r0 = mix(q0, q1);
    const r1 = mix(q1, q2);
    kept.push([p0, q0, r0, mix(r0, r1)]);
    break;
  }
  return kept;
}

// --- Zeichnen --------------------------------------------------------------
// Koordinaten der Zeichnung: x = 0 in der Mitte des Glases, y = 0 am Rand oben,
// y = GLASS_HEIGHT auf dem Tisch. Einheit mm.

const round = (value: number) => String(Math.round(value * 10) / 10);

/** Geschlossene Fläche: rechts hinauf, oben gerade hinüber, links hinunter. */
function closedPath(segments: readonly Segment[], bowlHeight: number): string {
  const x = (r: number, side: 1 | -1) => round(side * r);
  const y = (z: number) => round(bowlHeight - z);
  const point = ([r, z]: Point, side: 1 | -1) => `${x(r, side)} ${y(z)}`;

  const up = segments
    .map(([, c1, c2, end]) => `C${point(c1, 1)} ${point(c2, 1)} ${point(end, 1)}`)
    .join("");
  const down = [...segments]
    .reverse()
    .map(
      ([start, c1, c2]) =>
        `C${point(c2, -1)} ${point(c1, -1)} ${point(start, -1)}`,
    )
    .join("");
  const top = segments[segments.length - 1][3];

  return `M${point(segments[0][0], 1)}${up}L${point(top, -1)}${down}Z`;
}

/** Wie hoch der Fuss zur Mitte hin ansteigt, in mm. */
const FOOT_RISE = 8;

export type GlassShape = {
  /** Höhe des Kelchs in mm, aus dem Inhalt berechnet */
  bowlHeight: number;
  /** Höhe des Weins über dem Kelchboden in mm, bei POUR_ML */
  pourLevel: number;
  /** Breiteste Stelle der ganzen Zeichnung in mm (Kelch oder Fuss) */
  width: number;
  /** Kelch von der Seite */
  bowl: string;
  /** Der eingeschenkte Wein */
  wine: string;
  /** Stiel und Fuss */
  stand: string;
};

function shapeOf(glass: Measures): GlassShape {
  // Der Inhalt wächst gleichmässig mit der Höhe: einmal für 1 mm rechnen genügt.
  const bowlHeight = (glass.capacity * 1000) / volumeOf(profile(glass, 1));
  const segments = profile(glass, bowlHeight);
  const pourLevel = solve(
    (level) => volumeOf(segments, level) - POUR_ML * 1000,
    0,
    bowlHeight,
  );

  const foot = glass.foot / 2;
  const table = GLASS_HEIGHT;
  const stand =
    `M0 ${round(bowlHeight)}L0 ${table - FOOT_RISE}` +
    `M${round(-foot)} ${table}C${round(-foot * 0.4)} ${table} -2 ${table - FOOT_RISE * 0.4} 0 ${table - FOOT_RISE}` +
    `C2 ${table - FOOT_RISE * 0.4} ${round(foot * 0.4)} ${table} ${round(foot)} ${table}Z`;

  return {
    bowlHeight,
    pourLevel,
    width: Math.max(glass.bowl, glass.foot),
    bowl: closedPath(segments, bowlHeight),
    wine: closedPath(below(segments, pourLevel), bowlHeight),
    stand,
  };
}

export const GLASS_SHAPES = Object.fromEntries(
  GLASS_KEYS.map((key) => [key, shapeOf(GLASSES[key])]),
) as Record<GlassKey, GlassShape>;

/** Für die Tests: der halbe Umriss eines Glases in mm. */
export function profileOf(key: GlassKey): Segment[] {
  return profile(GLASSES[key], GLASS_SHAPES[key].bowlHeight);
}
