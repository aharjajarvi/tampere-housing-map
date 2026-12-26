import { button, element, note } from '../dom';
import { strings } from '../strings';
import { createField, factFields, fieldName, type Change } from './fields';
import type { Listing } from './types';

export interface HomeEditor {
  readonly element: HTMLElement;
  show(listing: Listing): void;
}

/** All facts of one home as fields, saved one by one like the cells of the table. */
export function createHomeEditor(
  listing: Listing,
  handlers: { onChange(change: Change): void; onDone(): void },
): HomeEditor {
  const problem = element('p', 'warning');
  problem.setAttribute('role', 'alert');
  const fields = factFields.map((id) => {
    const control = createField(id, listing, {
      onChange: handlers.onChange,
      onProblem: (text) => (problem.textContent = text ?? ''),
    });
    const name = element('span', '', fieldName(id, listing.kind));
    const label = element('label', `field-${id}`, name, control.input);
    return { id, control, name, label };
  });
  const own = element(
    'div',
    'home-editor',
    element('div', 'fields', ...fields.map(({ label }) => label)),
    problem,
    note(strings.editHomeNote),
    button(strings.done, handlers.onDone, 'main'),
  );
  return {
    element: own,
    show(next) {
      for (const { id, control, name } of fields) {
        control.show(next);
        name.textContent = fieldName(id, next.kind);
      }
    },
  };
}
