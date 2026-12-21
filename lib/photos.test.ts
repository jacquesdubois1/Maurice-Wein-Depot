import { describe, expect, it } from "vitest";

import { fitWithin, isPhotoPath, isPhotoType, photoPath, photoTypeOf, thumbPath } from "./photos";

const user = "0b0f2f6e-6f0e-4c58-9d9e-0c4a6a7e2a11";
const other = "7a1d7f43-2c9b-4c0e-8a55-3f0d1c2b9e77";
const id = "3d5b8a0c-1e2f-4a6b-8c9d-0e1f2a3b4c5d";

describe("Pfade der Etikett-Fotos", () => {
  it("baut den Pfad aus Konto, ID und Dateityp", () => {
    expect(photoPath(user, id, "image/jpeg")).toBe(`${user}/${id}.jpg`);
    expect(photoPath(user, id, "image/heic")).toBe(`${user}/${id}.heic`);
  });

  it("erkennt Pfade des eigenen Kontos", () => {
    expect(isPhotoPath(`${user}/${id}.jpg`, user)).toBe(true);
    expect(isPhotoPath(`${user}/${id}.webp`, user)).toBe(true);
    expect(isPhotoPath(`${user.toUpperCase()}/${id}.jpg`, user)).toBe(true);
  });

  it("weist alles andere ab", () => {
    expect(isPhotoPath(`${other}/${id}.jpg`, user)).toBe(false);
    expect(isPhotoPath(`${user}/../${other}/${id}.jpg`, user)).toBe(false);
    expect(isPhotoPath(`${user}/${id}.txt`, user)).toBe(false);
    expect(isPhotoPath(`${user}/${id}-klein.jpg`, user)).toBe(false);
    expect(isPhotoPath(`${user}/foto.jpg`, user)).toBe(false);
    expect(isPhotoPath(`/${user}/${id}.jpg`, user)).toBe(false);
    expect(isPhotoPath(`${user}/${id}.jpg?x=1`, user)).toBe(false);
    expect(isPhotoPath("", user)).toBe(false);
    expect(isPhotoPath(null, user)).toBe(false);
    expect(isPhotoPath(42, user)).toBe(false);
  });

  it("das kleine Bild liegt daneben und ist immer ein JPEG", () => {
    expect(thumbPath(`${user}/${id}.jpg`)).toBe(`${user}/${id}-klein.jpg`);
    expect(thumbPath(`${user}/${id}.heic`)).toBe(`${user}/${id}-klein.jpg`);
  });

  it("kennt den Dateityp eines Fotos", () => {
    expect(photoTypeOf(`${user}/${id}.jpg`)).toBe("image/jpeg");
    expect(photoTypeOf(`${user}/${id}.heif`)).toBe("image/heif");
    expect(photoTypeOf(`${user}/${id}.gif`)).toBeNull();
    expect(isPhotoType("image/png")).toBe(true);
    expect(isPhotoType("image/gif")).toBe(false);
    expect(isPhotoType("toString")).toBe(false);
  });
});

describe("fitWithin", () => {
  it("verkleinert auf die lange Seite und behält das Seitenverhältnis", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(9248, 6936, 1600)).toEqual({ width: 1600, height: 1200 });
  });

  it("vergrössert nie", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600 });
  });

  it("lässt auch bei extremen Formaten keine Seite auf null fallen", () => {
    expect(fitWithin(10000, 2, 320)).toEqual({ width: 320, height: 1 });
  });
});
