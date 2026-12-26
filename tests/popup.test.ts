// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { isClosingPopup } from '../src/map/popup';

function mapWithPopup(left: number, top: number): HTMLElement {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
  const popup = document.createElement('div');
  popup.className = 'maplibregl-popup';
  popup.getBoundingClientRect = () => new DOMRect(left, top, 200, 100);
  container.append(popup);
  return container;
}

it('lets a click only close a box that is in view', () => {
  expect(isClosingPopup(mapWithPopup(400, 300))).toBe(true);
  expect(isClosingPopup(mapWithPopup(-150, 300))).toBe(true);
});

it('does not lose a click to a box out of view, or to none', () => {
  expect(isClosingPopup(mapWithPopup(-900, 300))).toBe(false);
  expect(isClosingPopup(mapWithPopup(400, 2000))).toBe(false);
  expect(isClosingPopup(document.createElement('div'))).toBe(false);
});
