export interface ColorCategory {
  readonly color: string;
  /** Colours in the source image that belong to this category. */
  readonly sourceColors: readonly string[];
}

/**
 * Replaces each known colour with its category's, in place, and makes every other
 * pixel transparent. `pixels` holds RGBA bytes.
 */
export function recolor(pixels: Uint8ClampedArray, categories: readonly ColorCategory[]): void {
  const replacements = new Map(
    categories.flatMap(({ color, sourceColors }) =>
      sourceColors.map((source) => [toNumber(source), toNumber(color)] as const),
    ),
  );
  for (let i = 0; i < pixels.length; i += 4) {
    const source = ((pixels[i] ?? 0) << 16) | ((pixels[i + 1] ?? 0) << 8) | (pixels[i + 2] ?? 0);
    const target = replacements.get(source);
    if (target === undefined || pixels[i + 3] === 0) {
      pixels[i + 3] = 0;
      continue;
    }
    pixels[i] = target >> 16;
    pixels[i + 1] = (target >> 8) & 0xff;
    pixels[i + 2] = target & 0xff;
  }
}

function toNumber(color: string): number {
  return Number.parseInt(color.slice(1), 16);
}
