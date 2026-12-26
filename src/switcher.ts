import { fromFile, toFile, type FileKind, type Saved, type Shelf } from './shelf';
import { strings } from './strings';
import { finnishDate } from './time';

interface Options<T> {
  readonly shelf: Shelf<T>;
  readonly kind: FileKind;
  readonly parse: (value: unknown) => T | null;
  /** Content of a new one, given the one in use. */
  readonly start: (current: T) => T;
  /** Another one is in use now. */
  readonly onSwitch: () => void;
}

export interface Switcher {
  readonly element: HTMLElement;
  /** After changes to the shelf that were made elsewhere. */
  refresh(): void;
}

/** Picks one of the named things on a shelf, and adds, renames, removes, exports and imports. */
export function createSwitcher<T>(options: Options<T>): Switcher {
  const { shelf, kind, parse, start, onSwitch } = options;
  const texts = strings.switchers[kind];

  const choice = document.createElement('select');
  choice.addEventListener('input', () => {
    shelf.use(choice.value);
    changed('');
  });
  const label = document.createElement('label');
  label.append(texts.label, choice);

  const tools = document.createElement('div');
  tools.className = 'switcher-tools';
  tools.id = `switcher-${kind}`;
  tools.hidden = true;
  const manage = button(strings.manage, () => {
    tools.hidden = !tools.hidden;
    manage.setAttribute('aria-expanded', String(!tools.hidden));
    if (tools.hidden) closeForm();
  });
  manage.setAttribute('aria-label', texts.manage);
  manage.setAttribute('aria-controls', tools.id);
  manage.setAttribute('aria-expanded', 'false');

  const form = document.createElement('form');
  form.hidden = true;
  const name = document.createElement('input');
  name.required = true;
  name.maxLength = 60;
  name.setAttribute('aria-label', texts.name);
  const submit = document.createElement('button');
  submit.type = 'submit';
  form.append(name, submit, button(strings.cancel, closeForm));
  let onName: (name: string) => void = () => undefined;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (name.value.trim() === '') return;
    onName(name.value);
    closeForm();
  });
  function ask(action: string, value: string, use: typeof onName): void {
    form.hidden = false;
    submit.textContent = action;
    name.value = value;
    onName = use;
    name.focus();
    name.select();
  }
  function closeForm(): void {
    form.hidden = true;
  }

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.addEventListener('change', () => {
    const [chosen] = file.files ?? [];
    if (chosen) void importFile(chosen);
    // So that the same file can be chosen again.
    file.value = '';
  });

  async function importFile(chosen: File): Promise<void> {
    try {
      const found = fromFile(kind, await chosen.text(), parse);
      if (found.length === 0) {
        show(texts.nothingInFile);
        return;
      }
      const added = shelf.addAll(found);
      changed(texts.imported(added, found.length - added));
    } catch (error) {
      console.error(error);
      show(texts.nothingInFile);
    }
  }

  function exportFile(items: readonly Saved<T>[], of: string): void {
    const url = URL.createObjectURL(new Blob([toFile(kind, items)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${of} ${finnishDate()}.json`.replace(/[\\/:*?"<>|]/g, '-');
    link.click();
    // Not before the browser has started reading it.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const remove = button(strings.deleteSaved, () => {
    if (!window.confirm(texts.confirmDelete(shelf.active.name))) return;
    shelf.remove();
    changed('');
  });
  const exportAll = button(strings.exportAll, () => exportFile(shelf.items, texts.all));
  tools.append(
    button(texts.add, () =>
      ask(strings.saveName, '', (text) => {
        shelf.add(text, start(shelf.active.content));
        changed('');
      }),
    ),
    button(strings.rename, () =>
      ask(strings.rename, shelf.active.name, (text) => {
        shelf.rename(text);
        refresh();
      }),
    ),
    remove,
    button(strings.exportOne, () => exportFile([shelf.active], shelf.active.name)),
    exportAll,
    button(strings.importFile, () => file.click()),
    file,
    form,
    note(texts.note),
  );

  const message = note('');
  message.setAttribute('role', 'status');
  const warning = note(strings.notSaved);
  warning.className = 'warning';

  function show(text: string): void {
    message.textContent = text;
    message.hidden = text === '';
  }

  function changed(text: string): void {
    show(text);
    closeForm();
    refresh();
    onSwitch();
  }

  function refresh(): void {
    const { active, items } = shelf;
    choice.replaceChildren(
      ...items.map((item) => {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = item.name;
        return option;
      }),
    );
    choice.value = active.id;
    remove.disabled = items.length < 2;
    exportAll.hidden = items.length < 2;
    warning.hidden = shelf.isSaved;
  }

  const element = document.createElement('div');
  element.className = 'switcher';
  element.append(label, manage, tools, message, warning);
  show('');
  refresh();
  return { element, refresh };
}

function note(text: string): HTMLElement {
  const created = document.createElement('p');
  created.className = 'note';
  created.textContent = text;
  return created;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const created = document.createElement('button');
  created.type = 'button';
  created.textContent = text;
  created.addEventListener('click', onClick);
  return created;
}
