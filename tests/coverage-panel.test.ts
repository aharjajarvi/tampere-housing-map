import { expect, it, vi } from 'vitest';
import { bandColor, bandsWithin } from '../src/coverage/bands';
import { renderCoveragePanel } from '../src/coverage/panel';
import { describe as describeTime } from '../src/coverage/describe';
import { initialSettings } from '../src/coverage/settings';

function setUp() {
  const container = document.createElement('div');
  const handlers = { onShading: vi.fn(), onDeparture: vi.fn(), onRetry: vi.fn() };
  const dates = { min: '2026-12-25', max: '2027-04-11' };
  const initial = initialSettings({}, dates, '2026-12-25');
  const panel = renderCoveragePanel(container, dates, initial, 'From a test', handlers);
  const input = (type: string, value?: string): HTMLInputElement => {
    const found = container.querySelector<HTMLInputElement>(`input[type=${type}]`);
    if (!found) throw new Error(`no ${type} input`);
    if (value !== undefined) {
      found.value = value;
      found.dispatchEvent(new Event('input'));
    }
    return found;
  };
  const button = container.querySelector('button');
  return { container, handlers, panel, input, button };
}

it('offers 5 to 60 minutes in steps of 5 and reports changes', () => {
  const { container, handlers, panel, input } = setUp();
  const { min, max, step } = input('range');
  expect([min, max, step]).toEqual(['5', '60', '5']);
  expect(panel.settings.maxMinutes).toBe(30);
  input('range', '45');
  expect(handlers.onShading).toHaveBeenCalledOnce();
  expect(panel.settings.maxMinutes).toBe(45);
  expect(handlers.onDeparture).not.toHaveBeenCalled();
  expect(container.textContent).toContain('45 min');
});

it('reads the departure in Finnish time, at any time of day', () => {
  const { handlers, panel, input } = setUp();
  expect(panel.instant?.toISOString()).toBe('2026-12-28T06:00:00.000Z');
  input('time', '03:00');
  expect(handlers.onDeparture).toHaveBeenCalledOnce();
  expect(panel.instant?.toISOString()).toBe('2026-12-28T01:00:00.000Z');
});

it('has no departure for a date outside the timetable, and says why', () => {
  const { container, panel, input } = setUp();
  input('date', '2027-04-12');
  expect(panel.instant).toBeNull();
  expect(container.textContent).toContain('a date from 25 Dec 2026 to 11 Apr 2027');
  input('date', '2027-04-11');
  expect(panel.instant).not.toBeNull();
  expect(container.textContent).not.toContain('a date from');
});

it('shows a failure with a way to retry', () => {
  const { container, handlers, panel, button } = setUp();
  expect(button?.hidden).toBe(true);
  panel.update({ status: 'failed' });
  expect(container.textContent).toContain('could not be loaded');
  expect(button?.hidden).toBe(false);
  button?.click();
  expect(handlers.onRetry).toHaveBeenCalledOnce();
});

it('switches between leaving and arriving', () => {
  const { container, handlers, panel } = setUp();
  const direction = container.querySelector('select');
  if (!direction) throw new Error('no direction');
  expect(panel.settings.arriveBy).toBe(false);
  direction.value = 'arrive';
  direction.dispatchEvent(new Event('input'));
  expect(panel.settings.arriveBy).toBe(true);
  expect(handlers.onDeparture).toHaveBeenCalledOnce();
});

it('lists the bands inside the limit', () => {
  const { container, input } = setUp();
  const legend = () =>
    [...(container.querySelector('.legend')?.children ?? [])].map((item) => item.textContent);
  expect(legend()).toEqual(['0–15 min', '15–30 min']);
  input('range', '40');
  expect(legend()).toEqual(['0–15 min', '15–30 min', '30–40 min']);
  expect(bandsWithin(5)).toHaveLength(1);
  expect(bandsWithin(60)).toHaveLength(4);
});

it('counts a band limit as part of the band', () => {
  expect(
    bandColor()
      .slice(3)
      .filter((part) => typeof part === 'number'),
  ).toEqual([901, 1801, 2701]);
});

it('describes travel times in whole minutes, rounded up', () => {
  expect(describeTime({ seconds: 61, transfers: null })).toBe('2 min on foot');
  expect(describeTime({ seconds: 900, transfers: 0 })).toBe('15 min, no transfers');
  expect(describeTime({ seconds: 901, transfers: 1 })).toBe('16 min, 1 transfer');
  expect(describeTime({ seconds: 901, transfers: 2 })).toBe('16 min, 2 transfers');
});

it('keeps given settings, except a date that is not available', () => {
  const dates = { min: '2026-12-25', max: '2027-04-11' };
  const given = { maxMinutes: 45, time: '23:30', arriveBy: true, bands: false };
  expect(initialSettings({ ...given, date: '2027-01-12' }, dates, '2026-12-25')).toEqual({
    ...given,
    date: '2027-01-12',
  });
  expect(initialSettings({ date: '2026-12-01' }, dates, '2026-12-25').date).toBe('2026-12-28');
});
