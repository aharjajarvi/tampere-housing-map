import { expect, it, vi } from 'vitest';
import type { LonLat } from '../src/geo';
import { Origins, renderOriginPanel } from '../src/origin';

// The panel does not need a map, and MapLibre does not load in the test DOM.
vi.mock('maplibre-gl', () => ({ Marker: vi.fn() }));

const centre: LonLat = [23.761, 61.4981];
const hervanta: LonLat = [23.8505, 61.4505];

function setUp() {
  const origins = new Origins();
  const container = document.createElement('div');
  renderOriginPanel(container, origins);
  const visible = () =>
    [...container.querySelectorAll('button')].filter((button) => !button.closest('[hidden]'));
  const press = (label: string) => {
    const button = visible().find(
      (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === label,
    );
    if (!button) throw new Error(`no "${label}" button`);
    button.click();
  };
  const labels = () => visible().map((button) => button.textContent);
  return { origins, container, press, labels };
}

it('shows the origin as latitude and longitude, and removes it', () => {
  const { origins, container, press, labels } = setUp();
  const none = container.querySelector('p');
  expect(none?.textContent).toContain('Click an empty spot');
  expect(none?.hidden).toBe(false);
  expect(labels()).toEqual([]);

  origins.first.set(centre);
  expect(none?.hidden).toBe(true);
  expect(container.textContent).toContain('61.4981, 23.7610');
  expect(labels()).toEqual(['Remove', 'Add a second place']);

  press('Remove');
  expect(origins.first.position).toBeNull();
  expect(none?.hidden).toBe(false);
});

it('waits for a click to add a second place, until cancelled', () => {
  const { origins, press, labels } = setUp();
  origins.first.set(centre);
  press('Add a second place');
  expect(origins.isAdding).toBe(true);
  press('Cancel');
  expect(origins.isAdding).toBe(false);
  origins.second.set(hervanta);
  expect(labels()).toEqual(['Remove', 'Remove']);
});

it('makes the second place the first when the first is removed', () => {
  const { origins, press } = setUp();
  origins.first.set(centre);
  origins.second.set(hervanta);
  press('Remove place 1');
  expect(origins.first.position).toEqual(hervanta);
  expect(origins.second.position).toBeNull();
});
