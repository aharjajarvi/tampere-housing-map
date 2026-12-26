import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revert } from '../src/listings/revert';
import type { Listing } from '../src/listings/types';
import { createUndo } from '../src/undo';
import { listing } from './helpers';

describe('revert', () => {
  const [a, b, c] = [
    listing('a'),
    listing('b', { rating: 'yes', note: 'Nice', position: [23.7, 61.4] }),
    listing('c'),
  ] as [Listing, Listing, Listing];

  it('brings a removed home back whole, in its place', () => {
    expect(revert([a, b, c], [a, c], [a, c])).toEqual([a, b, c]);
    expect(revert([a, b, c], [b, c], [b, c])).toEqual([a, b, c]);
    expect(revert([a, b, c], [], [])).toEqual([a, b, c]);
  });

  it('leaves alone what has changed since', () => {
    const noted = { ...c, note: 'Later' };
    expect(revert([a, b, c], [a, c], [a, noted])).toEqual([a, b, noted]);
    const dearer = { ...a, priceEur: 999 };
    expect(revert([a], [dearer], [{ ...dearer, note: 'Later' }])).toEqual([
      { ...a, note: 'Later' },
    ]);
  });

  it('brings back the position with the address, also when the new one was found', () => {
    const moved = { ...b, address: 'Toinen tie 1, Tampere', position: null, accuracy: null };
    const found = { ...moved, position: [23.9, 61.6] as [number, number], accuracy: 'building' };
    expect(revert([b], [moved], [found as Listing])).toEqual([b]);
  });

  it('takes away what was added, and brings back what an import changed', () => {
    const changed = { ...a, priceEur: 5 };
    expect(revert([a], [changed, b], [changed, b, c])).toEqual([a, c]);
  });
});

describe('createUndo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.replaceChildren();
  });
  afterEach(() => vi.useRealTimers());
  const box = () => document.querySelector<HTMLElement>('.undo');

  it('takes back the last change once', () => {
    const undo = createUndo(document.body);
    const [first, second] = [vi.fn(), vi.fn()];
    undo.offer('One', first);
    undo.offer('Two', second);
    expect(box()?.textContent).toContain('Two');
    const press = box()?.querySelector('button');
    press?.click();
    press?.click();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(box()?.contains(document.activeElement)).toBe(true);
  });

  it('goes away after ten seconds, but not under the pointer or in a table', () => {
    const undo = createUndo(document.body);
    undo.offer('One', () => undefined);
    vi.advanceTimersByTime(9_000);
    expect(box()?.hidden).toBe(false);
    box()?.dispatchEvent(new Event('mouseenter'));
    vi.advanceTimersByTime(5_000);
    expect(box()?.hidden).toBe(false);
    box()?.dispatchEvent(new Event('mouseleave'));
    expect(box()?.hidden).toBe(true);

    const table = document.createElement('div');
    document.body.append(table);
    undo.hold(table);
    undo.offer('Two', () => undefined);
    vi.advanceTimersByTime(60_000);
    expect(table.contains(box())).toBe(true);
    expect(box()?.hidden).toBe(false);
    undo.hold(null);
    vi.advanceTimersByTime(10_000);
    expect(box()?.hidden).toBe(true);
  });
});
