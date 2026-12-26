import { strings } from '../strings';
import { readAmount } from './amount';
import { emptyAd, isWebAddress } from './csvFile';
import { button, option } from './panel';
import { addressKey, combine } from './store';
import { housingTypes, type Ad, type Listing } from './types';

/** Most homes looked at are here. */
const USUAL_MUNICIPALITY = 'Tampere';

interface Handlers {
  /**
   * `id` is that of the home being edited, null for a new one. Returns the home on the list
   * that a new one would repeat, in which case nothing was saved.
   */
  onSave(ad: Ad, id: string | null): Listing | null;
}

export interface HomeForm {
  readonly element: HTMLDialogElement;
  /** Empty, for a new home. */
  add(kind: Ad['kind']): void;
  edit(listing: Listing): void;
}

/** The saved home with what the form says of it. A home at another address has to be looked up. */
export function applyEdit(listing: Listing, ad: Ad): Listing {
  const isMoved = addressKey(listing.address) !== addressKey(ad.address);
  return { ...listing, ...ad, ...(isMoved ? { position: null, accuracy: null } : {}) };
}

/** A box over the map for the details of one home, new or saved. */
export function createHomeForm({ onSave }: Handlers): HomeForm {
  const dialog = document.createElement('dialog');
  dialog.className = 'home-form';
  const title = document.createElement('h2');
  const form = document.createElement('form');
  const note = document.createElement('p');
  note.className = 'note';
  const repeated = document.createElement('div');
  repeated.className = 'warning';
  repeated.setAttribute('role', 'alert');

  const text = (name: keyof typeof strings.homeForm, hint = '') => {
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = hint;
    return labelled(name, input);
  };
  const number = (name: keyof typeof strings.homeForm) => {
    const input = text(name);
    input.inputMode = 'decimal';
    return input;
  };
  const street = text('street', strings.homeForm.streetHint);
  street.required = true;
  const district = text('district');
  const municipality = text('municipality');
  municipality.required = true;
  const kind = labelled('kind', select({ rent: strings.forRent, sale: strings.forSale }));
  const price = number('price');
  const priceLabel = price.previousSibling;
  const area = number('area');
  const rooms = number('rooms');
  const layout = text('layout', '2h + k + s');
  const floor = text('floor', '2/5');
  const type = labelled('type', select(strings.housingTypes));
  const year = number('year');
  const free = labelled(
    'free',
    select({ unknown: strings.unknownDate, now: strings.now, date: strings.fromDate }),
  );
  const freeDate = labelled('freeDate', document.createElement('input'));
  freeDate.type = 'date';
  const url = text('url', 'https://');
  url.inputMode = 'url';

  /** Text fields as they were filled in. What the user leaves alone is not read again. */
  let shown: Ad = { ...emptyAd('rent'), address: '' };
  let filled = new Map<HTMLInputElement, string>();
  let editing: Listing | null = null;

  const save = document.createElement('button');
  save.type = 'submit';
  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(
    save,
    button(strings.cancel, () => dialog.close()),
  );
  const fields = document.createElement('div');
  fields.className = 'fields';
  fields.append(
    ...[
      ...[street, district, municipality, kind, price, area, rooms, layout, floor, type, year],
      ...[free, freeDate, url],
    ].map((field) => field.parentElement ?? field),
  );
  form.append(title, fields, note, repeated, actions);
  dialog.append(form);

  function showChoices(): void {
    if (priceLabel) priceLabel.textContent = strings.homeForm[isSale() ? 'price' : 'rent'];
    const hasDate = free.value === 'date';
    freeDate.required = hasDate;
    if (freeDate.parentElement) freeDate.parentElement.hidden = !hasDate;
  }
  const isSale = () => kind.value === 'sale';
  kind.addEventListener('input', showChoices);
  free.addEventListener('input', showChoices);
  // A field that was wrong may be right now; it is checked again when saved.
  form.addEventListener('input', ({ target }) => {
    if (target instanceof HTMLInputElement) target.setCustomValidity('');
  });

  function fill(ad: Ad): void {
    const parts = ad.address.split(',').map((part) => part.trim());
    shown = ad;
    filled = new Map([
      [street, parts[0] ?? ''],
      [district, parts.slice(1, -1).join(', ')],
      [municipality, parts.length > 1 ? (parts.at(-1) ?? '') : ''],
      [price, ad.priceEur?.toString() ?? ''],
      [area, ad.areaM2?.toString() ?? ''],
      [rooms, ad.rooms?.toString() ?? ''],
      [layout, ad.layout],
      [floor, ad.floor ?? ''],
      [year, ad.buildYear?.toString() ?? ''],
      [url, ad.url ?? ''],
    ]);
    for (const [input, value] of filled) {
      input.value = value;
      input.setCustomValidity('');
    }
    kind.value = ad.kind;
    type.value = ad.housingType;
    free.value = ad.available === null ? 'unknown' : ad.available === 'now' ? 'now' : 'date';
    freeDate.value = free.value === 'date' ? (ad.available ?? '') : '';
    repeated.replaceChildren();
    showChoices();
  }

  /** Null when something is wrong, which the field then tells. */
  function read(): Ad | null {
    /** What the field was filled with if left alone; null when empty; else what `parse` finds. */
    const value = <T>(
      input: HTMLInputElement,
      before: T | null,
      parse: (given: string) => T | null,
      problem: string,
    ): T | null => {
      const given = input.value.trim();
      if (input.value === filled.get(input)) return before;
      const found = given === '' ? null : parse(given);
      input.setCustomValidity(given !== '' && found === null ? problem : '');
      return found;
    };
    const { homeForm: words } = strings;
    const positive = (given: string) => readAmount(given) || null;
    const place = (input: HTMLInputElement) => input.value.replace(/\s+/g, ' ').trim();
    for (const input of [street, municipality])
      input.setCustomValidity(place(input) === '' ? words.needed : '');
    const available =
      free.value === 'now' ? 'now' : free.value === 'date' ? freeDate.value || null : null;
    const ad: Ad = {
      kind: isSale() ? 'sale' : 'rent',
      address: [street, district, municipality]
        .map(place)
        .filter((part) => part !== '')
        .join(', '),
      priceEur: value(price, shown.priceEur, positive, words.badNumber),
      areaM2: value(area, shown.areaM2, positive, words.badNumber),
      rooms: value(rooms, shown.rooms, positive, words.badNumber),
      layout: layout.value.trim(),
      floor: value(
        floor,
        shown.floor,
        (given) => (/^-?\d+(\s*\/\s*\d+)?$/.test(given) ? given.replace(/\s/g, '') : null),
        words.badFloor,
      ),
      housingType: housingTypes.find((known) => known === type.value) ?? 'other',
      buildYear: value(
        year,
        shown.buildYear,
        (given) => (/^(1[5-9]|20)\d\d$/.test(given) ? Number(given) : null),
        words.badYear,
      ),
      available,
      url: value(url, shown.url, (given) => (isWebAddress(given) ? given : null), words.badUrl),
    };
    return form.reportValidity() ? ad : null;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });
  // The browser's own check would stop at messages of the last try, before they are renewed.
  form.noValidate = true;

  function submit(): void {
    const ad = read();
    if (!ad) return;
    const same = onSave(ad, editing?.id ?? null);
    if (!same) {
      dialog.close();
      return;
    }
    const message = document.createElement('p');
    message.textContent = strings.homeRepeated(same.address);
    repeated.replaceChildren(
      message,
      // With what was typed here, so that none of it is lost.
      button(strings.editThatHome, () => open(same, combine(same, ad))),
    );
  }

  function open(listing: Listing | null, ad: Ad): void {
    editing = listing;
    title.textContent = listing ? strings.editHomeTitle : strings.addHomeTitle;
    dialog.setAttribute('aria-label', title.textContent);
    note.textContent = listing ? strings.editHomeNote : strings.addHomeNote;
    save.textContent = listing ? strings.saveHome : strings.addHomeButton;
    fill(ad);
    if (!dialog.open) dialog.showModal();
    street.focus();
  }

  return {
    element: dialog,
    add: (newKind) =>
      open(null, {
        ...emptyAd(newKind),
        address: `, ${USUAL_MUNICIPALITY}`,
        housingType: 'flat',
      }),
    edit: (listing) => open(listing, listing),
  };
}

function labelled<T extends HTMLElement>(name: keyof typeof strings.homeForm, field: T): T {
  const label = document.createElement('label');
  label.className = `field-${name}`;
  label.append(strings.homeForm[name], field);
  return field;
}

function select(options: Readonly<Record<string, string>>): HTMLSelectElement {
  const choice = document.createElement('select');
  choice.append(...Object.entries(options).map(([value, text]) => option(value, text)));
  return choice;
}
