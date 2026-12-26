import { describe, expect, it } from 'vitest';
import { version } from '../package.json';
import { renderAbout } from '../src/about';
import type { SourceInfo } from '../src/score/sources';

const source = (change: Partial<SourceInfo> = {}): SourceInfo => ({
  what: 'Public transport times',
  place: 'local',
  detail: 'Your own engine',
  ...change,
});

function show(options: Partial<Parameters<typeof renderAbout>[1]> = {}) {
  const container = document.createElement('section');
  document.body.replaceChildren(container);
  const about = renderAbout(container, {
    validTo: '2027-04-11',
    isHosted: false,
    isPackage: false,
    ...options,
  });
  container.querySelector('button')?.click();
  const box = container.querySelector('dialog');
  if (!box) throw new Error('no box');
  return { about, box };
}

describe('renderAbout', () => {
  it('tells the version and how far the timetables reach', () => {
    const { box } = show();
    expect(box.open).toBe(true);
    expect(box.querySelector('.version')?.textContent).toBe(`Tampere housing map ${version}`);
    expect(box.textContent).toContain('Timetables until 11 Apr 2027');
    expect(show({ validTo: null }).box.textContent).not.toContain('Timetables until');
  });

  it('tells of the region’s limits only in the package', () => {
    expect(show().box.textContent).not.toContain('region only');
    expect(show({ isPackage: true }).box.textContent).toContain('region only');
  });

  it('credits the routing in use, and opens links in a new tab', () => {
    const credits = (isHosted: boolean) => show({ isHosted }).box.querySelector('.credits');
    expect(credits(true)?.textContent).toContain('Transitous');
    expect(credits(false)?.textContent).not.toContain('Transitous');
    expect(credits(false)?.textContent).toContain('MOTIS');
    const links = [...show().box.querySelectorAll('a')];
    expect(links.every(({ target, href }) => target === '_blank' && href !== '')).toBe(true);
  });

  it('follows where the data comes from', () => {
    const { about, box } = show();
    about.showSources([source()]);
    expect(box.textContent).toContain('Data: scores use only this computer');
    about.showSources([source({ place: 'online' })]);
    expect(box.textContent).toContain('travel times online');
    about.showSources([source({ isFailing: true })]);
    expect(box.querySelector('.badge-failing')).not.toBeNull();
    expect(box.querySelectorAll('dt')).toHaveLength(1);
  });
});
