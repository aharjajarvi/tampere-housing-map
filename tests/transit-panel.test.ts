import { expect, it, vi } from 'vitest';
import { renderTransitPanel } from '../src/transit/panel';
import { stopPopup } from '../src/transit/popup';
import type { LineProperties } from '../src/transit/types';
import { initialView } from '../src/transit/view';

const tram: LineProperties = {
  routeId: 'r3',
  shortName: '3',
  longName: 'Hervanta',
  mode: 'tram',
  color: null,
};
const bus: LineProperties = { ...tram, routeId: 'r8', shortName: '8A', mode: 'bus' };
const lines = new Map([tram, bus].map((line) => [line.routeId, line]));
const meta = { validFrom: '2026-12-13', validTo: '2027-04-11', feedTimestamp: null };

function setUp(today = '2026-12-25') {
  const container = document.createElement('div');
  // Checkboxes only fire change events while they are in the document.
  document.body.append(container);
  const onChange = vi.fn();
  const panel = renderTransitPanel(container, lines, meta, today, onChange);
  return { container, onChange, panel };
}

it('offers only the modes in the feed and reports filter changes', () => {
  const { container, onChange, panel } = setUp();
  const toggles = [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
  expect(toggles).toHaveLength(2);
  toggles[1]?.click();
  expect(onChange).toHaveBeenLastCalledWith({ hiddenModes: new Set(['bus']) });

  panel.clearFilters();
  expect(toggles[1]?.checked).toBe(true);
  expect(onChange).toHaveBeenLastCalledWith({ hiddenModes: new Set(), lineNumbers: new Set() });
});

it('names unknown lines and the selected line', () => {
  const { container, panel } = setUp();
  panel.update({ ...initialView, lineNumbers: new Set(['3', '99x']), selectedLine: 'r3' });
  expect(container.textContent).toContain('No such line: 99X');
  expect(container.textContent).toContain('Line 3: Hervanta');
});

it('shows feed validity and warns when it does not cover today', () => {
  expect(setUp().container.textContent).toContain('valid 13 Dec 2026 to 11 Apr 2027.');
  expect(setUp().container.textContent).not.toContain('does not cover today');
  expect(setUp('2027-04-12').container.textContent).toContain('does not cover today');
});

it('lists the lines of a stop as buttons, without interpreting names as HTML', () => {
  const onSelect = vi.fn();
  const onStart = vi.fn();
  const onTimetable = vi.fn();
  const popup = stopPopup(
    { name: '<b>Koski</b>', code: '0001', zone: 'A' },
    [tram, bus],
    onSelect,
    onStart,
    onTimetable,
  );
  expect(popup.querySelector('b')).toBeNull();
  expect(popup.textContent).toContain('Stop 0001, zone A');
  popup.querySelectorAll('button')[1]?.click();
  expect(onSelect).toHaveBeenCalledWith('r8');
  const [timetable, start] = popup.querySelectorAll<HTMLButtonElement>('.actions button');
  timetable?.click();
  expect(onTimetable).toHaveBeenCalledOnce();
  start?.click();
  expect(onStart).toHaveBeenCalledOnce();
});
