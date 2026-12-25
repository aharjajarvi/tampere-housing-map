import { describe, expect, it } from 'vitest';
import { opacityPaint } from '../src/layers/opacity';

describe('opacityPaint', () => {
  it('covers both opacity properties of a circle layer', () => {
    expect(opacityPaint({ id: 'a', type: 'circle', source: 's' }, 0.5)).toEqual([
      ['circle-opacity', 0.5],
      ['circle-stroke-opacity', 0.5],
    ]);
  });

  it('multiplies an expression', () => {
    const own: ['get', string] = ['get', 'o'];
    expect(
      opacityPaint({ id: 'a', type: 'line', source: 's', paint: { 'line-opacity': own } }, 0.5),
    ).toEqual([['line-opacity', ['*', own, 0.5]]]);
  });

  it('rejects zoom expressions and layer types without opacity', () => {
    expect(() =>
      opacityPaint(
        {
          id: 'a',
          type: 'line',
          source: 's',
          paint: { 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0, 10, 1] },
        },
        0.5,
      ),
    ).toThrow(/zoomless/);
    expect(() => opacityPaint({ id: 'h', type: 'hillshade', source: 's' }, 0.5)).toThrow(
      /not supported/,
    );
  });
});
