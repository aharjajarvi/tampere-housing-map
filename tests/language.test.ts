import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creditsIn } from '../src/attributions';
import { attributions } from '../src/config';
import { matchLanguage, saveLanguage, savedLanguage } from '../src/language';
import { renderLanguageChoice } from '../src/languageChoice';
import { showFinnishNames } from '../src/map/createMap';
import { en } from '../src/strings/en';
import { fi } from '../src/strings/fi';

vi.mock('maplibre-gl', () => ({ setWorkerUrl: vi.fn() }));

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('matchLanguage', () => {
  it.each([
    [['fi-FI', 'fi', 'en-US'], 'fi'],
    [['FI'], 'fi'],
    [['en-GB', 'fi'], 'en'],
    // Neither the first language nor one that only starts alike.
    [['sv-FI', 'fi'], 'fi'],
    [['fil', 'de'], 'en'],
    [[], 'en'],
  ])('picks for %j the language %s', (preferred, expected) => {
    expect(matchLanguage(preferred)).toBe(expected);
  });
});

describe('the language in use', () => {
  const load = async (...languages: string[]) => {
    vi.stubGlobal('navigator', { languages });
    vi.resetModules();
    const { language } = await import('../src/language');
    const { strings } = await import('../src/strings');
    const { formatDate } = await import('../src/time');
    return { language, title: strings.coverageTitle, date: formatDate('2027-01-12') };
  };

  it('follows the browser, with its dates', async () => {
    expect(await load('fi-FI')).toEqual({
      language: 'fi',
      title: 'Matka-aika',
      date: '12.1.2027',
    });
  });

  it('is English for a browser in another language', async () => {
    expect(await load('de')).toEqual({
      language: 'en',
      title: 'Travel time',
      date: '12 Jan 2027',
    });
  });

  it('is the chosen one before that of the browser', async () => {
    saveLanguage('en');
    expect((await load('fi')).language).toBe('en');
  });

  it('follows the browser when what is saved is no language', async () => {
    localStorage.setItem('language', 'toString');
    expect((await load('fi')).language).toBe('fi');
  });
});

describe('language choice', () => {
  const render = () => {
    const container = document.createElement('section');
    const onSaved = vi.fn();
    renderLanguageChoice(container, onSaved);
    const select = container.querySelector('select');
    if (!select) throw new Error('No choice');
    const choose = (value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    return { container, select, onSaved, choose };
  };

  it('starts from following the browser, and saves a choice', () => {
    const { select, onSaved, choose } = render();
    expect(select.value).toBe('');
    choose('fi');
    expect(savedLanguage()).toBe('fi');
    expect(onSaved).toHaveBeenCalledOnce();
    expect(render().select.value).toBe('fi');
  });

  it('goes back to following the browser', () => {
    saveLanguage('fi');
    render().choose('');
    expect(savedLanguage()).toBeNull();
  });

  it('says so when the browser does not save', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
    });
    const { container, onSaved, choose } = render();
    choose('fi');
    expect(onSaved).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLElement>('.warning')?.hidden).toBe(false);
  });
});

describe('Finnish texts', () => {
  /** Every plain text, by its path. */
  const texts = (value: unknown, path = ''): [string, string][] =>
    typeof value === 'string'
      ? [[path, value]]
      : typeof value === 'object' && value !== null
        ? Object.entries(value).flatMap(([key, each]) => texts(each, `${path}.${key}`))
        : [];

  it('differ from the English ones, but for units, symbols and examples', () => {
    const english = new Map(texts(en));
    const same = texts(fi).flatMap(([path, text]) => (english.get(path) === text ? [path] : []));
    expect(same).toEqual([
      '.fieldHints.floor',
      '.fieldHints.layout',
      '.fieldHints.url',
      '.metresUnit',
      '.minutesUnit',
      '.columns.rank',
      '.columns.price',
      '.columns.area',
      '.columns.perM2',
      '.noValue',
    ]);
  });

  it('write numbers and what is counted as Finnish does', () => {
    expect(fi.transfers(0)).toBe('ei vaihtoja');
    expect(fi.transfers(1)).toBe('1 vaihto');
    expect(fi.transfers(2)).toBe('2 vaihtoa');
    expect(fi.salesAYear(0.5)).toBe('0,5 kauppaa vuodessa');
    expect(fi.briefRent(14.7)).toBe('14,70 €/m²');
    // The thousands are parted by a space that does not break.
    expect(fi.salePriceValue(2345)).toBe('2\u00A0345 €/m²');
  });
});

describe('credits', () => {
  it('are translated around the same links', () => {
    const links = (html: string) => html.match(/<[^>]+>/g);
    const finnish = creditsIn('fi');
    for (const [id, html] of Object.entries(attributions)) {
      const translated = finnish[id as keyof typeof finnish];
      expect(links(translated)).toEqual(links(html));
      expect(translated.replace(/<[^>]+>/g, '')).not.toMatch(
        /\b(and|contributors|converted|simplified|recoloured|own|from|streets|server|data|cover|times|City|Housing|Parks|Trains|Routing)\b/,
      );
    }
    expect(finnish.rail).toContain('Junat: ');
    expect(creditsIn('en')).toBe(attributions);
  });
});

describe('showFinnishNames', () => {
  const fakeStyle = () => ({
    getStyle: () => ({
      layers: [
        { id: 'background', type: 'background' },
        { id: 'towns', type: 'symbol' },
        { id: 'shields', type: 'symbol' },
        { id: 'icons', type: 'symbol' },
      ],
    }),
    getLayoutProperty(id: string) {
      // As MapLibre does.
      if (id === 'background') throw new Error('It has no layout properties');
      return {
        towns: ['coalesce', ['get', 'name_en'], ['get', 'name']],
        shields: ['get', 'ref'],
      }[id];
    },
    setLayoutProperty: vi.fn(),
  });
  type NamedMap = Parameters<typeof showFinnishNames>[0];

  it('leaves the map as it is in English', () => {
    const map = fakeStyle();
    showFinnishNames(map as unknown as NamedMap);
    expect(map.setLayoutProperty).not.toHaveBeenCalled();
  });

  it('replaces English names only, in Finnish', async () => {
    saveLanguage('fi');
    vi.resetModules();
    const inFinnish = await import('../src/map/createMap');
    const map = fakeStyle();
    inFinnish.showFinnishNames(map as unknown as NamedMap);
    expect(map.setLayoutProperty.mock.calls).toEqual([
      ['towns', 'text-field', ['coalesce', ['get', 'name:fi'], ['get', 'name']]],
    ]);
  });
});
