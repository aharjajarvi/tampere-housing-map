import { describe, expect, it } from 'vitest';
import { bestPlaces } from '../src/score/best';
import { scorePlace } from '../src/score/scoring';
import {
  rankRanges,
  ranksOf,
  rescore,
  unsettlingCriteria,
  weightVariants,
} from '../src/score/stability';

const criterion = (id: string, weight: number, enabled = true) => ({
  id,
  settings: { enabled, weight, ideal: 0, unacceptable: 100, ruleOut: false },
});

/** With a limit from 0 to 100, points are 100 less the value. */
function place(cell: string, lat: number, criteria: ReturnType<typeof criterion>[], own: number[]) {
  const result = scorePlace(criteria.map((c, index) => ({ ...c, value: 100 - (own[index] ?? 0) })));
  if (result?.status !== 'scored') throw new Error('no score');
  return { cell, position: [23.7, lat] as [number, number], score: result.score, result };
}

describe('weightVariants', () => {
  it('moves each weight in use a step both ways, within the slider', () => {
    const variants = weightVariants([
      criterion('low', 1),
      criterion('middle', 3),
      criterion('high', 5),
      criterion('off', 3, false),
    ]);
    expect(variants.map(({ moved, weights }) => [moved, ...weights.values()])).toEqual([
      ['low', 2, 3, 5],
      ['middle', 1, 2, 5],
      ['middle', 1, 4, 5],
      ['high', 1, 3, 4],
    ]);
  });

  it('has nothing to try with one criterion, whose weight changes nothing', () => {
    expect(weightVariants([criterion('only', 3), criterion('off', 3, false)])).toEqual([]);
  });
});

describe('rescore', () => {
  it('gives what scoring with those weights would', () => {
    const criteria = [criterion('a', 3), criterion('b', 2)];
    const [variant] = weightVariants(criteria);
    if (!variant) throw new Error('no variant');
    const { result } = place('x', 61.5, criteria, [70, 20]);
    const again = place('x', 61.5, [criterion('a', 2), criterion('b', 2)], [70, 20]);
    expect(rescore(result, variant)).toBe(again.score);
    expect(rescore({ status: 'ruled-out', parts: result.parts }, variant)).toBeNull();
  });
});

describe('unsettlingCriteria', () => {
  const criteria = [criterion('lake', 2), criterion('shop', 2)];
  // The first is good all round; the second and third each by one criterion only.
  const places = [
    place('a', 61.5, criteria, [90, 90]),
    place('b', 61.6, criteria, [100, 30]),
    place('c', 61.7, criteria, [28, 100]),
  ];

  it('names what moves a place off the list, and nothing for one that stays', () => {
    const best = bestPlaces(places, 2, 1000);
    expect(best.map(({ cell }) => cell)).toEqual(['a', 'b']);
    const found = unsettlingCriteria(places, best, criteria, 2, 1000);
    expect([...(found ?? [])]).toEqual([
      ['a', []],
      ['b', ['lake', 'shop']],
    ]);
  });

  it('takes a best place nearby for the same', () => {
    const near = [...places.slice(0, 2), place('d', 61.605, criteria, [28, 100])];
    const best = bestPlaces(near, 2, 1000);
    expect(unsettlingCriteria(near, best, criteria, 2, 1000)?.get('b')).toEqual([]);
  });

  it('gives no verdict when there is nothing to try', () => {
    const one = criteria.slice(0, 1);
    expect(unsettlingCriteria(places, places, one, 2, 1000)).toBeNull();
  });
});

describe('ranks', () => {
  it('are shared by equal whole points', () => {
    expect(ranksOf([50.4, null, 80, 49.6, 20])).toEqual([2, null, 1, 2, 4]);
  });

  it('range from the best to the worst of all tries', () => {
    const criteria = [criterion('lake', 2), criterion('shop', 2)];
    const results = [
      place('a', 0, criteria, [90, 30]),
      place('b', 0, criteria, [30, 85]),
      place('c', 0, criteria, [10, 10]),
    ].map(({ result }) => result);
    expect(rankRanges([...results, null], criteria)).toEqual([
      { from: 1, to: 2 },
      { from: 1, to: 2 },
      { from: 3, to: 3 },
      null,
    ]);
    expect(rankRanges(results, criteria.slice(0, 1))).toEqual([null, null, null]);
  });
});
