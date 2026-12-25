import { expect, it, vi } from 'vitest';
import { Origin, renderOriginPanel } from '../src/origin';

// The panel does not need a map, and MapLibre does not load in the test DOM.
vi.mock('maplibre-gl', () => ({ Marker: vi.fn() }));

it('shows the origin as latitude and longitude, and removes it', () => {
  const origin = new Origin();
  const container = document.createElement('div');
  renderOriginPanel(container, origin);
  const button = container.querySelector('button');
  expect(container.textContent).toContain('Click an empty spot');
  expect(button?.hidden).toBe(true);

  origin.set([23.761, 61.4981]);
  expect(container.textContent).toContain('61.4981, 23.7610');
  expect(button?.hidden).toBe(false);

  button?.click();
  expect(origin.position).toBeNull();
  expect(container.textContent).toContain('Click an empty spot');
});
