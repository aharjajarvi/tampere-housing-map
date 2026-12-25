/** Diagonal lines on a transparent square that repeats without seams, for `addImage`. */
export function hatching(color: string): {
  width: number;
  height: number;
  data: Uint8ClampedArray;
} {
  const size = 8;
  const rgb = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x + y) % size === 0) data.set([...rgb, 255], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}

/** The same pattern for a legend swatch. */
export function hatchingCss(color: string): string {
  return `repeating-linear-gradient(135deg, ${color} 0 1px, transparent 1px 4px)`;
}
