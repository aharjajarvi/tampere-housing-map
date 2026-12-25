export interface LegendEntry {
  readonly color: string;
  readonly label: string;
  /** Matches the swatch to areas drawn see-through. Defaults to 1. */
  readonly opacity?: number;
}

/** Coloured swatches with labels. */
export function colorLegend(entries: readonly LegendEntry[]): HTMLElement {
  const list = document.createElement('div');
  list.className = 'legend';
  for (const { color, label, opacity } of entries) {
    const swatch = document.createElement('span');
    swatch.className = 'legend-swatch';
    swatch.style.background = color;
    if (opacity !== undefined) swatch.style.opacity = String(opacity);
    const item = document.createElement('span');
    item.append(swatch, label);
    list.append(item);
  }
  return list;
}
