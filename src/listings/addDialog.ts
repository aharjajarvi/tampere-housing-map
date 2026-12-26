import { button, dialog, element, note } from '../dom';
import { strings } from '../strings';

interface Handlers {
  onPaste(text: string, html: string): void;
  onFile(file: File): void;
  /** Goes on in the table. */
  onType(): void;
}

export interface AddDialog {
  readonly element: HTMLDialogElement;
  open(): void;
  /** Closes when something came of it, as the result is told elsewhere. */
  showResult(message: string, isDone: boolean): void;
}

/** The ways to add homes: from copied ads, from a file, or by typing. */
export function createAddDialog(handlers: Handlers): AddDialog {
  const { box } = dialog(strings.addHomes, 'small-dialog', strings.close);
  const input = element('textarea');
  input.rows = 6;
  input.setAttribute('aria-label', strings.importLabel);
  // The text box keeps only plain text, but links to the ads are in the rest.
  let html = '';
  input.addEventListener('paste', (event) => {
    html += event.clipboardData?.getData('text/html') ?? '';
  });
  input.addEventListener('input', () => {
    if (input.value.trim() === '') html = '';
  });
  const result = element('p', 'warning');
  result.setAttribute('role', 'status');

  const file = element('input');
  file.type = 'file';
  file.accept = '.csv,text/csv';
  file.hidden = true;
  file.addEventListener('change', () => {
    const [chosen] = file.files ?? [];
    if (chosen) handlers.onFile(chosen);
    // So that the same file can be chosen again.
    file.value = '';
  });
  const importFile = button(strings.importCsv, () => file.click());
  importFile.title = strings.csvHint;
  box.append(
    element('p', '', strings.importHint),
    input,
    button(strings.importButton, () => handlers.onPaste(input.value, html), 'main'),
    result,
    element(
      'div',
      'actions',
      button(strings.typeInTable, () => {
        box.close();
        handlers.onType();
      }),
      importFile,
      file,
    ),
    note(strings.importNote),
  );

  return {
    element: box,
    open() {
      result.textContent = '';
      box.showModal();
      input.focus();
    },
    showResult(message, isDone) {
      result.textContent = message;
      if (!isDone) return;
      input.value = '';
      html = '';
      box.close();
    },
  };
}
