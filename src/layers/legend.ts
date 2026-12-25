export interface LegendEntry {
  readonly color: string;
  readonly label: string;
}

/** Coloured swatches with labels. */
export function colorLegend(entries: readonly LegendEntry[]): HTMLElement {
  const list = document.createElement('div');
  list.className = 'legend';
  for (const { color, label } of entries) {
    const swatch = document.createElement('span');
    swatch.className = 'legend-swatch';
    swatch.style.background = color;
    const item = document.createElement('span');
    item.append(swatch, label);
    list.append(item);
  }
  return list;
}
