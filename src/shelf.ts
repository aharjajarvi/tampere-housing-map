/** Something the user keeps under a name. */
export interface Saved<T> {
  readonly id: string;
  readonly name: string;
  readonly content: T;
}

export type Named<T> = Omit<Saved<T>, 'id'>;

interface Options<T> {
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly key: string;
  /** Where the content was kept before it had a name. */
  readonly formerKey: string;
  /** Content from outside; null when it cannot be used. */
  readonly parse: (value: unknown) => T | null;
  /** What there is at first. */
  readonly firstName: string;
  readonly empty: () => T;
}

interface State<T> {
  readonly active: string;
  readonly items: readonly Saved<T>[];
}

const MAX_NAME_LENGTH = 60;

/**
 * Named things of one kind, of which one is in use. Every change is saved at once, in this
 * browser only. Before a change it reads again what is saved, as the app may be open in
 * another tab too.
 */
export class Shelf<T> {
  readonly #options: Options<T>;
  #active: string;
  #items: readonly Saved<T>[];
  #isSaved = true;

  constructor(options: Options<T>) {
    this.#options = options;
    const saved = this.#read();
    if (saved) {
      this.#items = saved.items;
      this.#active = saved.active;
      return;
    }
    const former = options.parse(this.#readJson(options.formerKey));
    const first = {
      id: crypto.randomUUID(),
      name: options.firstName,
      content: former ?? options.empty(),
    };
    this.#items = [first];
    this.#active = first.id;
    if (former === null) return;
    this.#write();
    if (this.#isSaved) options.storage.removeItem(options.formerKey);
  }

  /** Never empty. */
  get items(): readonly Saved<T>[] {
    return this.#items;
  }

  get active(): Saved<T> {
    const found = this.#items.find(({ id }) => id === this.#active) ?? this.#items[0];
    if (!found) throw new Error('A shelf cannot be empty');
    return found;
  }

  /** False when the browser refused to save the last change. */
  get isSaved(): boolean {
    return this.#isSaved;
  }

  /** Replaces the content of the one in use. */
  save(content: T): void {
    this.#changeActive({ content });
  }

  rename(name: string): void {
    this.#changeActive({ name: this.#freeName(name, this.#active) });
  }

  use(id: string): void {
    this.#refresh();
    if (this.#items.some((item) => item.id === id)) this.#active = id;
    this.#write();
  }

  /** Adds one and starts using it. */
  add(name: string, content: T): void {
    this.#refresh();
    this.#append({ name, content });
    this.#write();
  }

  /** Removes the one in use, unless it is the only one. */
  remove(): void {
    this.#refresh();
    const index = this.#items.findIndex(({ id }) => id === this.#active);
    const left = this.#items.filter(({ id }) => id !== this.#active);
    const next = left[Math.min(Math.max(index, 0), left.length - 1)];
    if (!next) return;
    this.#items = left;
    this.#active = next.id;
    this.#write();
  }

  /**
   * Adds what is not there yet by name and content, and starts using the first of them. They
   * take the place of an untouched first one. Returns how many were added.
   */
  addAll(entries: readonly Named<T>[]): number {
    this.#refresh();
    if (entries.length > 0 && this.#isUntouched()) this.#items = [];
    // It may have been given a number when it was added before.
    const fingerprint = ({ name, content }: Named<T>) =>
      JSON.stringify([cleanName(name).replace(/ \(\d+\)$/, ''), content]);
    const known = new Map(this.#items.map((item) => [fingerprint(item), item.id]));
    let added = 0;
    let first: string | undefined;
    for (const entry of entries) {
      const key = fingerprint(entry);
      let id = known.get(key);
      if (id === undefined) {
        id = this.#append(entry);
        known.set(key, id);
        added++;
      }
      first ??= id;
    }
    if (first !== undefined) this.#active = first;
    this.#write();
    return added;
  }

  #isUntouched(): boolean {
    const [only, ...others] = this.#items;
    const { firstName, empty } = this.#options;
    return (
      others.length === 0 &&
      only?.name === firstName &&
      JSON.stringify(only.content) === JSON.stringify(empty())
    );
  }

  #append({ name, content }: Named<T>): string {
    const id = crypto.randomUUID();
    this.#items = [...this.#items, { id, name: this.#freeName(name), content }];
    this.#active = id;
    return id;
  }

  #changeActive(change: Partial<Named<T>>): void {
    const own = this.active;
    this.#refresh();
    // Removed in another tab, but still in use here.
    if (!this.#items.some(({ id }) => id === own.id)) this.#items = [...this.#items, own];
    this.#active = own.id;
    this.#items = this.#items.map((item) => (item.id === own.id ? { ...item, ...change } : item));
    this.#write();
  }

  /** Two with the same name could not be told apart. */
  #freeName(wanted: string, except?: string): string {
    const name = cleanName(wanted) || this.#options.firstName;
    const taken = new Set(this.#items.filter(({ id }) => id !== except).map((item) => item.name));
    let free = name;
    for (let number = 2; taken.has(free); number++) free = `${name} (${number})`;
    return free;
  }

  /** What another tab may have changed. After a failed save, only this tab is up to date. */
  #refresh(): void {
    const saved = this.#isSaved ? this.#read() : null;
    if (saved) this.#items = saved.items;
  }

  #read(): State<T> | null {
    const saved = this.#readJson(this.#options.key);
    if (!isRecord(saved) || !Array.isArray(saved.items)) return null;
    const items = saved.items.flatMap((item: unknown) => {
      if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string')
        return [];
      const content = this.#options.parse(item.content);
      return content === null ? [] : [{ id: item.id, name: item.name, content }];
    });
    const [first] = items;
    if (!first) return null;
    const active = items.find(({ id }) => id === saved.active) ?? first;
    return { active: active.id, items };
  }

  #readJson(key: string): unknown {
    try {
      return JSON.parse(this.#options.storage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  }

  #write(): void {
    const state: State<T> = { active: this.#active, items: this.#items };
    try {
      this.#options.storage.setItem(this.#options.key, JSON.stringify(state));
      this.#isSaved = true;
    } catch (error) {
      // Storage can be full or blocked; everything still works for this visit.
      console.warn(`${this.#options.key} was not saved`, error);
      this.#isSaved = false;
    }
  }
}

function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
}

const APP = 'tampere-housing-map';
const VERSION = 1;

/** What a file holds. Each kind has a key of its own, so one is not read as the other. */
export type FileKind = 'profiles' | 'homeLists';

export function toFile<T>(kind: FileKind, items: readonly Named<T>[]): string {
  const entries = items.map(({ name, content }) => ({ name, content }));
  return JSON.stringify({ app: APP, version: VERSION, [kind]: entries }, null, 2);
}

/** What can be used of an exported file; empty when it is something else. */
export function fromFile<T>(
  kind: FileKind,
  text: string,
  parse: (value: unknown) => T | null,
): Named<T>[] {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(file) || file.app !== APP || file.version !== VERSION) return [];
  const entries = file[kind];
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.name !== 'string') return [];
    const content = parse(entry.content);
    return content === null ? [] : [{ name: entry.name, content }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
