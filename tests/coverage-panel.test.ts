import { expect, it, vi } from 'vitest';
import { gradientColor, gradientTicks } from '../src/coverage/gradient';
import { renderCoveragePanel } from '../src/coverage/panel';
import { describe as describeTime } from '../src/coverage/describe';
import { initialSettings } from '../src/coverage/settings';

function setUp({ canSample = true, typical = false } = {}) {
  const container = document.createElement('div');
  const handlers = { onShading: vi.fn(), onDeparture: vi.fn(), onRetry: vi.fn() };
  const dates = { min: '2026-12-25', max: '2027-04-11' };
  const initial = initialSettings({ typical }, dates, '2026-12-25');
  const panel = renderCoveragePanel(container, dates, initial, 'From a test', canSample, handlers);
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

it('says which departures or arrivals the typical time is of', () => {
  const { container, handlers, panel, input } = setUp({ typical: true });
  expect(panel.settings.typical).toBe(true);
  expect(container.textContent).toContain('13 times, leaving between 08:00 and 09:00');
  const direction = container.querySelector('select');
  if (!direction) throw new Error('no direction');
  direction.value = 'arrive';
  direction.dispatchEvent(new Event('input'));
  expect(container.textContent).toContain('arriving between 07:00 and 08:00');
  input('time', '23:30');
  expect(container.textContent).toContain('arriving between 22:30 and 23:30');
  expect(handlers.onDeparture).toHaveBeenCalledTimes(2);
});

it('does not offer the typical time on the hosted service, also when an address asks for it', () => {
  const { container, panel } = setUp({ typical: true, canSample: false });
  expect(panel.settings.typical).toBe(false);
  expect(container.textContent).toContain('needs a routing engine of your own');
});

it('marks minutes along the colour scale, which always ends at the limit', () => {
  const { container, input } = setUp();
  const ticks = () =>
    [...container.querySelectorAll('.gradient-ticks span')].map((tick) => tick.textContent);
  expect(ticks()).toEqual(['0', '10', '20', '30']);
  input('range', '40');
  expect(ticks()).toEqual(['0', '15', '30', '40']);
  expect(gradientTicks(5)).toEqual([0, 5]);
  expect(gradientTicks(35)).toEqual([0, 15, 35]);
  expect(gradientTicks(60)).toEqual([0, 15, 30, 45, 60]);
});

it('spreads the colours from the place to the limit', () => {
  const seconds = gradientColor(30)
    .slice(3)
    .filter((part) => typeof part === 'number');
  expect(seconds).toEqual([0, 300, 600, 900, 1200, 1500, 1800]);
});

it('reports when the transfer outlines are switched off', () => {
  const { container, handlers, panel } = setUp();
  const box = container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1];
  expect(panel.settings.transfers).toBe(true);
  if (!box) throw new Error('no box');
  box.checked = false;
  box.dispatchEvent(new Event('input'));
  expect(panel.settings.transfers).toBe(false);
  expect(handlers.onShading).toHaveBeenCalled();
});

it('describes travel times in whole minutes, rounded up', () => {
  expect(describeTime({ seconds: 61, transfers: null })).toBe('2 min on foot');
  expect(describeTime({ seconds: 900, transfers: 0 })).toBe('15 min, no transfers');
  expect(describeTime({ seconds: 901, transfers: 1 })).toBe('16 min, 1 transfer');
  expect(describeTime({ seconds: 901, transfers: 2 })).toBe('16 min, 2 transfers');
});

it('keeps given settings, except a date that is not available', () => {
  const dates = { min: '2026-12-25', max: '2027-04-11' };
  const given = {
    maxMinutes: 45,
    time: '23:30',
    arriveBy: true,
    bands: false,
    transfers: true,
    typical: true,
  };
  expect(initialSettings({ ...given, date: '2027-01-12' }, dates, '2026-12-25')).toEqual({
    ...given,
    date: '2027-01-12',
  });
  expect(initialSettings({ date: '2026-12-01' }, dates, '2026-12-25').date).toBe('2026-12-28');
});
