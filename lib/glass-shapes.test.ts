import { describe, expect, it } from "vitest";

import {
  GLASSES,
  GLASS_HEIGHT,
  GLASS_SHAPES,
  POUR_ML,
  profileOf,
  volumeOf,
} from "./glass-shapes";
import { GLASS_KEYS } from "./glasses";

/** Alle Zahlenpaare eines Pfads: x in der Breite, y von oben nach unten. */
function points(path: string): { x: number; y: number }[] {
  const numbers = (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const pairs = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    pairs.push({ x: numbers[i], y: numbers[i + 1] });
  }
  return pairs;
}

describe("Glasumrisse", () => {
  it("hat Masse für genau die sechs Gläser, in der Reihenfolge der Spezifikation", () => {
    expect(Object.keys(GLASSES)).toEqual(GLASS_KEYS);
  });

  it("rechnet den Inhalt eines Drehkörpers richtig", () => {
    // Zylinder: Radius 10 mm, Höhe 30 mm
    const cylinder = [
      [
        [10, 0],
        [10, 10],
        [10, 20],
        [10, 30],
      ],
    ] as const;
    expect(volumeOf(cylinder)).toBeCloseTo(Math.PI * 100 * 30, 3);

    // Kegel auf der Spitze: Radius 30 mm, Höhe 60 mm
    const cone = [
      [
        [0, 0],
        [10, 20],
        [20, 40],
        [30, 60],
      ],
    ] as const;
    const full = (Math.PI * 900 * 60) / 3;
    expect(volumeOf(cone)).toBeCloseTo(full, 3);
    // Bis zur halben Höhe gefüllt, fasst er einen Achtel.
    expect(volumeOf(cone, 30)).toBeCloseTo(full / 8, 3);
  });

  describe.each(GLASS_KEYS)("%s", (key) => {
    const glass = GLASSES[key];
    const shape = GLASS_SHAPES[key];
    const profile = profileOf(key);

    it("fasst randvoll den Inhalt laut Hersteller", () => {
      expect(volumeOf(profile) / 1000).toBeCloseTo(glass.capacity, 1);
    });

    it("ist mit 1 dl eingeschenkt", () => {
      expect(volumeOf(profile, shape.pourLevel) / 1000).toBeCloseTo(POUR_ML, 1);
      expect(shape.pourLevel).toBeGreaterThan(0);
      expect(shape.pourLevel).toBeLessThan(shape.bowlHeight / 2);
    });

    it("hat Kelch, Öffnung und Fuss in den angegebenen Massen", () => {
      const bowl = points(shape.bowl);
      const widest = Math.max(...bowl.map((point) => Math.abs(point.x)));
      expect(widest * 2).toBeCloseTo(glass.bowl, 1);

      // Der Rand ist die oberste Linie der Zeichnung.
      const rim = bowl.filter((point) => point.y === 0);
      expect(Math.max(...rim.map((point) => point.x)) * 2).toBeCloseTo(glass.rim, 1);

      const stand = points(shape.stand);
      expect(Math.max(...stand.map((point) => point.x)) * 2).toBeCloseTo(glass.foot, 1);
      expect(shape.width).toBe(Math.max(glass.bowl, glass.foot));
    });

    it("ist vom Tisch bis zum Rand 245 mm hoch und hat einen Stiel", () => {
      const all = [...points(shape.bowl), ...points(shape.stand)];
      expect(Math.min(...all.map((point) => point.y))).toBe(0);
      expect(Math.max(...all.map((point) => point.y))).toBe(GLASS_HEIGHT);
      // Der Kelch lässt Platz für Stiel und Fuss.
      expect(shape.bowlHeight).toBeGreaterThan(80);
      expect(shape.bowlHeight).toBeLessThan(GLASS_HEIGHT - 60);
    });

    it("zeichnet den Wein innerhalb des Kelchs", () => {
      const wine = points(shape.wine);
      const surface = shape.bowlHeight - shape.pourLevel;
      for (const point of wine) {
        expect(Math.abs(point.x)).toBeLessThanOrEqual(glass.bowl / 2);
        expect(point.y).toBeGreaterThanOrEqual(Math.floor(surface * 10) / 10 - 0.1);
        expect(point.y).toBeLessThanOrEqual(Math.round(shape.bowlHeight * 10) / 10);
      }
    });
  });

  it("zeichnet sechs verschiedene Kelche", () => {
    const bowls = GLASS_KEYS.map((key) => GLASS_SHAPES[key].bowl);
    expect(new Set(bowls).size).toBe(6);
  });
});
