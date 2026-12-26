/** Small helpers for building the interface. */

type Content = string | Node;

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...content: readonly Content[]
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  if (className !== '') created.className = className;
  created.append(...content);
  return created;
}

export function button(text: string, onClick: () => void, className = ''): HTMLButtonElement {
  const created = element('button', className, text);
  created.type = 'button';
  created.addEventListener('click', onClick);
  return created;
}

/** A button with a sign, and its meaning for those who cannot tell from it. */
export function iconButton(sign: string, name: string, onClick: () => void): HTMLButtonElement {
  const created = button(sign, onClick, 'close');
  created.setAttribute('aria-label', name);
  return created;
}

export function note(text: string): HTMLElement {
  return element('p', 'note', text);
}

/** Can take the focus when what it is the title of comes into view. */
export function title(tag: 'h2' | 'h3', text = ''): HTMLHeadingElement {
  const created = element(tag, '', text);
  created.tabIndex = -1;
  return created;
}

export function labelled(text: string, control: HTMLElement): HTMLLabelElement {
  return element('label', '', text, control);
}

export function checkbox(checked: boolean, text: string) {
  const input = element('input');
  input.type = 'checkbox';
  input.checked = checked;
  const words = element('span', '', text);
  return { input, words, label: element('label', 'check', input, words) };
}

export function option(value: string, text: string): HTMLOptionElement {
  const created = element('option', '', text);
  created.value = value;
  return created;
}

export function select(
  label: string,
  options: readonly (readonly [value: string, text: string])[],
): HTMLSelectElement {
  const created = element('select', '', ...options.map(([value, text]) => option(value, text)));
  if (label !== '') created.setAttribute('aria-label', label);
  return created;
}

/** A box over the page with a title and a button to close it. A click outside closes it too. */
export function dialog(name: string, className: string, closeName: string) {
  const heading = element('h2', '', name);
  const box = element('dialog', className);
  box.setAttribute('aria-label', name);
  const header = element(
    'header',
    '',
    heading,
    iconButton('×', closeName, () => box.close()),
  );
  box.append(header);
  // A click outside the box lands on the dialog itself.
  box.addEventListener('mousedown', (event) => {
    if (event.target === box) box.close();
  });
  return { box, header, heading };
}
