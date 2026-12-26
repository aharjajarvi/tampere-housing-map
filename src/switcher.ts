import { button, dialog, element, labelled, note, option } from './dom';
import { fromFile, toFile, type FileKind, type Saved, type Shelf } from './shelf';
import { saveFile } from './saveFile';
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
  /** A dropdown of what is on the shelf, with adding and managing at its end. */
  createChoice(): HTMLElement;
  /** Where all else is done: renaming, deleting, exporting and importing. */
  readonly dialog: HTMLDialogElement;
  /** Tells when the browser refused to save. */
  readonly warning: HTMLElement;
  /** After changes to the shelf that were made elsewhere. */
  refresh(): void;
}

/** Of the dropdown, beside the ids of what is on the shelf. */
const ADD = '+add';
const MANAGE = '+manage';

/** Picks one of the named things on a shelf, and adds, renames, removes, exports and imports. */
export function createSwitcher<T>(options: Options<T>): Switcher {
  const { shelf, kind, parse, start, onSwitch } = options;
  const texts = strings.switchers[kind];
  const choices: HTMLSelectElement[] = [];
  const { box, heading } = dialog(texts.manage, 'small-dialog', strings.close);

  function createChoice(): HTMLElement {
    const choice = element('select');
    choice.setAttribute('aria-label', texts.label);
    choice.addEventListener('input', () => {
      const { value } = choice;
      if (value === ADD || value === MANAGE) {
        // Neither is something to be in use.
        choice.value = shelf.active.id;
        open(value === ADD);
        return;
      }
      shelf.use(value);
      changed('');
    });
    choices.push(choice);
    fill(choice);
    return element('span', 'switcher', choice);
  }

  const name = element('input');
  name.type = 'text';
  name.required = true;
  name.maxLength = 60;
  const submit = element('button');
  submit.type = 'submit';
  const form = element('form', '', labelled(texts.name, name), submit);
  let isAdding = false;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (name.value.trim() === '') return;
    if (isAdding) {
      shelf.add(name.value, start(shelf.active.content));
      changed('');
      box.close();
    } else {
      shelf.rename(name.value);
      refresh();
      name.value = shelf.active.name;
      show(strings.renamed);
    }
  });

  /** For a new one, or for the one in use. */
  function open(isNew: boolean): void {
    isAdding = isNew;
    heading.textContent = isNew ? texts.add : texts.manage;
    box.setAttribute('aria-label', heading.textContent);
    submit.textContent = isNew ? strings.saveName : strings.rename;
    tools.hidden = isNew;
    name.value = isNew ? '' : shelf.active.name;
    show('');
    if (!box.open) box.showModal();
    name.focus();
    name.select();
  }

  const file = element('input');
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
    saveFile(`${of} ${finnishDate()}.json`, toFile(kind, items), 'application/json');
  }

  const remove = button(strings.deleteSaved, () => {
    if (!window.confirm(texts.confirmDelete(shelf.active.name))) return;
    shelf.remove();
    changed('');
  });
  const exportAll = button(strings.exportAll, () => exportFile(shelf.items, texts.all));
  const tools = element(
    'div',
    'actions',
    button(strings.exportOne, () => exportFile([shelf.active], shelf.active.name)),
    exportAll,
    button(strings.importFile, () => file.click()),
    remove,
    file,
  );
  const message = note('');
  message.setAttribute('role', 'status');
  const warning = element('p', 'warning', strings.notSaved);
  box.append(form, tools, message, note(texts.note));

  function show(text: string): void {
    message.textContent = text;
  }

  function changed(text: string): void {
    refresh();
    name.value = shelf.active.name;
    show(text);
    onSwitch();
  }

  function fill(choice: HTMLSelectElement): void {
    const line = element('hr');
    choice.replaceChildren(
      ...shelf.items.map((item) => option(item.id, item.name)),
      line,
      option(ADD, strings.andMore(texts.add)),
      option(MANAGE, strings.andMore(strings.manage)),
    );
    choice.value = shelf.active.id;
  }

  function refresh(): void {
    for (const choice of choices) fill(choice);
    remove.disabled = shelf.items.length < 2;
    exportAll.hidden = shelf.items.length < 2;
    warning.hidden = shelf.isSaved;
  }
  refresh();
  return { createChoice, dialog: box, warning, refresh };
}
