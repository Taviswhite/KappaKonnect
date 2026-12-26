import { expect, it } from "vitest";
import { CENTERED, cropOf, fit } from "./crop";

const image = { width: 2000, height: 1000 }, frame = { width: 400, height: 500 };

it("fills the frame and never leaves a gap, however far it is dragged", () => {
  expect(cropOf(image, frame, CENTERED)).toEqual({ left: 600, top: 0, width: 800, height: 1000 });
  expect(fit(image, frame, { zoom: 0.2, x: 9999, y: 50 })).toEqual({ zoom: 1, x: 300, y: 0 });
  expect(cropOf(image, frame, { zoom: 1, x: 9999, y: 0 }).left).toBe(0);
  expect(cropOf(image, frame, { zoom: 1, x: -9999, y: 0 }).left).toBe(1200);
});

it("zooms into the part that was moved to the middle", () => {
  const crop = cropOf(image, frame, { zoom: 2, x: 100, y: -50 });
  expect(crop).toEqual({ left: 700, top: 300, width: 400, height: 500 });
});
