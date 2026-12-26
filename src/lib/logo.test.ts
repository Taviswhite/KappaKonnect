import { expect, it } from "vitest";
import { clearBackground, visibleBox } from "./logo";

const W = [255, 255, 255, 255], R = [180, 20, 30, 255], P = [236, 196, 199, 255];
const at = (px: Uint8ClampedArray, i: number) => [...px.slice(i * 4, i * 4 + 4)];
// A red ring on white, with white inside it and one blended pixel on its edge.
const ring = () => new Uint8ClampedArray([W, W, W, W, W, W, P, R, R, W, W, R, W, R, W, W, R, R, R, W, W, W, W, W, W].flat());

it("clears the background around a logo and keeps the same color inside it", () => {
  const px = ring();
  expect(clearBackground(px, 5, 5)).toBe(true);
  expect(at(px, 0)[3]).toBe(0);
  expect(at(px, 12)).toEqual(W);
  expect(at(px, 7)).toEqual(R);
  const soft = at(px, 6);
  expect(soft[3]).toBeGreaterThan(0);
  expect(soft[3]).toBeLessThan(255);
  expect(soft[1]).toBeLessThan(P[1]);
  expect(visibleBox(px, 5, 5)).toEqual({ left: 1, top: 1, width: 3, height: 3 });
  // Running it again changes nothing.
  expect(clearBackground(px, 5, 5)).toBe(false);
});

it("leaves a photo alone", () => {
  const px = ring();
  px.set(R, 0);
  const before = [...px];
  expect(clearBackground(px, 5, 5)).toBe(false);
  expect([...px]).toEqual(before);
});
