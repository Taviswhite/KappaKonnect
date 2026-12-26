const SAME = 40; // How far a color may be from the background and still count as it.
const SOFT = 150; // Edge pixels closer than this are partly background.

/**
 * Makes a logo's plain background see-through, working in from the edges, so
 * the same color inside the logo stays. Changes nothing when the corners are
 * already clear or differ, as in a photo. Returns whether it changed anything.
 */
export function clearBackground(px: Uint8ClampedArray, width: number, height: number): boolean {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((i) => i * 4);
  if (corners.some((c) => px[c + 3] < 250)) return false;
  const bg = [0, 1, 2].map((k) => corners.reduce((sum, c) => sum + px[c + k], 0) / 4);
  const away = (i: number) => Math.hypot(px[i * 4] - bg[0], px[i * 4 + 1] - bg[1], px[i * 4 + 2] - bg[2]);
  if (corners.some((c) => away(c / 4) > SAME)) return false;

  const clear = new Uint8Array(width * height);
  const queue: number[] = [];
  const edge = new Set<number>();
  const visit = (i: number) => {
    if (clear[i]) return;
    if (away(i) > SAME) return void edge.add(i);
    clear[i] = 1;
    queue.push(i);
  };
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }
  // A blended edge pixel keeps only the logo's share, or it would leave a pale or dark outline.
  for (const i of edge) {
    const share = Math.min(1, away(i) / SOFT);
    for (let k = 0; k < 3; k++) px[i * 4 + k] = (px[i * 4 + k] - bg[k] * (1 - share)) / share;
    px[i * 4 + 3] = share * 255;
  }
  for (let i = 0; i < clear.length; i++) if (clear[i]) px[i * 4 + 3] = 0;
  return true;
}

/** The part of a picture that can be seen, or null when all of it is clear. */
export function visibleBox(px: Uint8ClampedArray, width: number, height: number) {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let i = 0; i < width * height; i++) {
    if (px[i * 4 + 3] < 16) continue;
    const x = i % width, y = (i - x) / width;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}
