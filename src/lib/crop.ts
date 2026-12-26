export interface Size { width: number; height: number }
/** How a picture sits in its frame: `zoom` 1 just covers it, and `x` and `y` are how far it was moved, in frame pixels. */
export interface Placement { zoom: number; x: number; y: number }

export const MAX_ZOOM = 4;
export const CENTERED: Placement = { zoom: 1, x: 0, y: 0 };
const between = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const scaleFor = (image: Size, frame: Size, zoom: number) => Math.max(frame.width / image.width, frame.height / image.height) * zoom;

/** Size of the picture as shown. */
export const shownSize = (image: Size, frame: Size, zoom: number): Size => {
  const scale = scaleFor(image, frame, zoom);
  return { width: image.width * scale, height: image.height * scale };
};

/** The nearest placement that leaves no empty space in the frame. */
export function fit(image: Size, frame: Size, at: Placement): Placement {
  const zoom = between(at.zoom, 1, MAX_ZOOM);
  const shown = shownSize(image, frame, zoom);
  const [roomX, roomY] = [(shown.width - frame.width) / 2, (shown.height - frame.height) / 2];
  return { zoom, x: between(at.x, -roomX, roomX), y: between(at.y, -roomY, roomY) };
}

/** The part of the original picture that is inside the frame. */
export function cropOf(image: Size, frame: Size, at: Placement) {
  const { zoom, x, y } = fit(image, frame, at);
  const scale = scaleFor(image, frame, zoom);
  const width = frame.width / scale, height = frame.height / scale;
  return { left: (image.width - width) / 2 - x / scale, top: (image.height - height) / 2 - y / scale, width, height };
}
