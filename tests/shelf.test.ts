import { afterEach, describe, expect, it, vi } from 'vitest';
import { fromFile, Shelf, toFile } from '../src/shelf';
import { createSwitcher } from '../src/switcher';

const parse = (value: unknown) => (typeof value === 'number' ? value : null);

function storage(start: Record<string, string> = {}) {
  const items = new Map(Object.entries(start));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const open = (store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) =>
  new Shelf<number>({
    storage: store,
    key: 'new',
    formerKey: 'old',
    parse,
    firstName: 'Mine',
    empty: () => 0,
  });
const contents = (shelf: Shelf<number>) =>
  shelf.items.map(({ name, content }) => [name, content] as const);

afterEach(() => vi.restoreAllMocks());

describe('Shelf', () => {
  it('starts with what was saved before there were names', () => {
    const store = storage({ old: '5' });
    expect(contents(open(store))).toEqual([['Mine', 5]]);
    expect([...store.items.keys()]).toEqual(['new']);
    expect(contents(open(store))).toEqual([['Mine', 5]]);
  });

  it('keeps what was saved before when it cannot save it anew', () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    const store = storage({ old: '5' });
    const refuse = () => {
      throw new Error('full');
    };
    const shelf = open({ ...store, setItem: refuse });
    expect(shelf.isSaved).toBe(false);
    expect(store.items.get('old')).toBe('5');
    // Still works for this visit.
    shelf.save(6);
    shelf.add('Other', 7);
    expect(contents(shelf)).toEqual([
      ['Mine', 6],
      ['Other', 7],
    ]);
  });

  it('switches, and saves changes to the one in use only', () => {
    const store = storage();
    const shelf = open(store);
    const [mine] = shelf.items;
    shelf.add('  Other   one ', 1);
    shelf.save(2);
    shelf.use(mine?.id ?? '');
    shelf.save(3);
    const reloaded = open(store);
    expect(contents(reloaded)).toEqual([
      ['Mine', 3],
      ['Other one', 2],
    ]);
    expect(reloaded.active.name).toBe('Mine');
  });

  it('gives every one a name of its own', () => {
    const shelf = open(storage());
    shelf.add('Mine', 1);
    shelf.add('Mine', 2);
    shelf.rename('Mine (3)');
    expect(shelf.active.name).toBe('Mine (3)');
    shelf.rename('Mine');
    expect(shelf.items.map(({ name }) => name)).toEqual(['Mine', 'Mine (2)', 'Mine (3)']);
  });

  it('removes the one in use, but never the last', () => {
    const shelf = open(storage());
    shelf.add('Other', 1);
    shelf.remove();
    expect(contents(shelf)).toEqual([['Mine', 0]]);
    shelf.remove();
    expect(contents(shelf)).toEqual([['Mine', 0]]);
  });

  it('keeps what another tab has added', () => {
    const store = storage({ old: '5' });
    const here = open(store);
    const there = open(store);
    there.add('There', 1);
    here.save(6);
    expect(contents(here)).toEqual([
      ['Mine', 6],
      ['There', 1],
    ]);
    // In use here while it is removed there.
    there.use(here.active.id);
    there.remove();
    here.save(7);
    expect(here.active).toMatchObject({ name: 'Mine', content: 7 });
  });

  it('skips damaged ones', () => {
    const good = { id: 'a', name: 'A', content: 1 };
    const items = [good, { id: 'b', name: 'B', content: 'x' }, { id: 'c', content: 1 }, null];
    const shelf = open(storage({ new: JSON.stringify({ active: 'b', items }) }));
    expect(shelf.items).toEqual([good]);
    expect(shelf.active).toEqual(good);
    expect(contents(open(storage({ new: '{oops' })))).toEqual([['Mine', 0]]);
  });

  it('adds from a file only what is not there yet', () => {
    const shelf = open(storage());
    shelf.save(1);
    const file = toFile('profiles', [...shelf.items, { name: 'Mine', content: 9 }]);
    const entries = fromFile('profiles', file, parse);
    expect(shelf.addAll(entries)).toBe(1);
    expect(contents(shelf)).toEqual([
      ['Mine', 1],
      ['Mine (2)', 9],
    ]);
    expect(shelf.addAll(entries)).toBe(0);
  });

  it('puts what a file holds in place of an untouched first one', () => {
    const shelf = open(storage());
    expect(shelf.addAll([{ name: 'Mine', content: 5 }])).toBe(1);
    expect(contents(shelf)).toEqual([['Mine', 5]]);
  });
});

describe('fromFile', () => {
  it('reads nothing from other files', () => {
    const file = toFile('profiles', [{ name: 'A', content: 1 }]);
    expect(file).not.toContain('"id"');
    expect(fromFile('profiles', file, parse)).toEqual([{ name: 'A', content: 1 }]);
    expect(fromFile('homeLists', file, parse)).toEqual([]);
    expect(fromFile('profiles', file.replace('"version": 1', '"version": 2'), parse)).toEqual([]);
    for (const text of ['', 'null', '[]', '{"profiles":[{"name":"A","content":1}]}'])
      expect(fromFile('profiles', text, parse)).toEqual([]);
  });
});

describe('createSwitcher', () => {
  function show() {
    const shelf = open(storage());
    const onSwitch = vi.fn();
    const { dialog: element, createChoice } = createSwitcher({
      shelf,
      kind: 'profiles',
      parse,
      start: (current) => current,
      onSwitch,
    });
    const press = (text: string) =>
      [...element.querySelectorAll('button')].find((each) => each.textContent === text)?.click();
    const select = createChoice().querySelector('select');
    document.body.replaceChildren(element);
    /** Without what adds and manages. */
    const names = () => [...(select?.options ?? [])].map(({ text }) => text).slice(0, -2);
    function choose(value: string): void {
      if (select) select.value = value;
      select?.dispatchEvent(new Event('input'));
    }
    function submitName(name: string): void {
      const input = element.querySelector<HTMLInputElement>('form input');
      if (input) input.value = name;
      element.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    }
    return { shelf, element, onSwitch, press, select, choose, names, submitName };
  }

  it('adds a copy under a new name, and switches back', () => {
    const { shelf, element, onSwitch, select, choose, names, submitName } = show();
    shelf.save(4);
    choose('+add');
    // Nothing else is in use before it has a name.
    expect(select?.value).toBe(shelf.active.id);
    expect(element.open).toBe(true);
    submitName('  ');
    expect(shelf.items).toHaveLength(1);
    submitName('Work');
    expect(names()).toEqual(['Mine', 'Work']);
    expect(shelf.active).toMatchObject({ name: 'Work', content: 4 });
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect(element.open).toBe(false);
    choose(shelf.items[0]?.id ?? '');
    expect(shelf.active.name).toBe('Mine');
    expect(onSwitch).toHaveBeenCalledTimes(2);
  });

  it('renames without switching, and asks before deleting', () => {
    const { shelf, onSwitch, press, choose, names, submitName } = show();
    shelf.add('Work', 1);
    choose('+manage');
    submitName('Office');
    expect(names()).toEqual(['Mine', 'Office']);
    expect(onSwitch).not.toHaveBeenCalled();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    press('Delete');
    expect(shelf.items).toHaveLength(2);
    confirm.mockReturnValue(true);
    press('Delete');
    expect(names()).toEqual(['Mine']);
    vi.unstubAllGlobals();
  });

  it('imports a file, and says what came of it', async () => {
    const { shelf, element, onSwitch } = show();
    const input = element.querySelector<HTMLInputElement>('input[type=file]');
    const message = () => element.querySelector('[role=status]')?.textContent;
    const choose = (text: string) => {
      Object.defineProperty(input, 'files', {
        value: [new File([text], 'a.json')],
        configurable: true,
      });
      input?.dispatchEvent(new Event('change'));
    };
    choose('hello');
    await vi.waitFor(() => expect(message()).toBe('No profiles were found in the file.'));
    expect(onSwitch).not.toHaveBeenCalled();
    choose(toFile('profiles', [{ name: 'Work', content: 2 }]));
    await vi.waitFor(() => expect(message()).toBe('1 profile added.'));
    expect(shelf.active).toMatchObject({ name: 'Work', content: 2 });
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });
});
