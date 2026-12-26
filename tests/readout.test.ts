import { describe, expect, it } from 'vitest';
import { placeBox } from '../src/readout';

describe('placeBox', () => {
  const box = [100, 80] as const;
  const map = [800, 600] as const;
  const middle = { x: 400, y: 300 };

  it('goes below and to the right of the pointer, and inside the map', () => {
    expect(placeBox(middle, box, map, { lines: [], menu: null })).toEqual([414, 314]);
    expect(placeBox({ x: 750, y: 590 }, box, map, { lines: [], menu: null })).toEqual([636, 496]);
    expect(placeBox({ x: 5, y: 5 }, box, map, { lines: [], menu: null })).toEqual([19, 19]);
  });

  it('leaves a line that starts at the pointer in view', () => {
    // Two points far apart, both outside the box.
    const right = [middle, { x: 700, y: 520 }];
    const up = [middle, { x: 700, y: 80 }];
    expect(placeBox(middle, box, map, { lines: [right], menu: null })).toEqual([414, 206]);
    expect(placeBox(middle, box, map, { lines: [right, up], menu: null })).toEqual([286, 314]);
  });

  it('goes as far down as it can rather than under the menu', () => {
    const menu = { right: 280, bottom: 500 };
    const pointer = { x: 300, y: 200 };
    const lines = [[pointer, { x: 700, y: 260 }]];
    const size = [100, 220] as const;
    expect(placeBox(pointer, size, map, { lines, menu: null })).toEqual([186, 214]);
    expect(placeBox(pointer, size, map, { lines, menu })).toEqual([314, 380]);
  });
});
