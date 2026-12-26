import { button, element } from '../../dom';
import type { LonLat } from '../../geo';
import type { FoundPlace, PlaceSearch } from '../../routing/placeSearch';
import { strings } from '../../strings';

/** Fewer letters fit almost anything. */
const MIN_LETTERS = 3;
const DELAY_MS = 300;

interface Handlers {
  onPick(name: string, position: LonLat): void;
  /** The user would rather click the map. */
  onMap(): void;
}

export interface DestinationSearch {
  readonly element: HTMLElement;
  focus(): void;
  clear(): void;
}

/** Sets a destination by its address, when there is a search, or by a click on the map. */
export function createDestinationSearch(
  search: PlaceSearch | null,
  { onPick, onMap }: Handlers,
): DestinationSearch {
  const input = element('input');
  input.type = 'search';
  input.autocomplete = 'off';
  input.placeholder = strings.searchPlaceholder;
  const hits = element('ul', 'hits');
  const status = element('p', 'note');
  status.setAttribute('role', 'status');
  const onClick = button(search ? strings.clickInstead : strings.chooseOnMap, onMap);
  const own = element(
    'div',
    'destination-search',
    ...(search ? [element('label', '', strings.searchLabel, input), status, hits] : []),
    onClick,
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: AbortController | null = null;
  let asked = '';

  function clear(): void {
    clearTimeout(timer);
    pending?.abort();
    pending = null;
    asked = '';
    hits.replaceChildren();
    status.textContent = '';
  }

  async function ask(text: string): Promise<void> {
    if (!search) return;
    const own = new AbortController();
    pending = own;
    let places: FoundPlace[];
    try {
      places = await search.suggest(text, own.signal);
    } catch (error) {
      if (own.signal.aborted) return;
      console.error(error);
      hits.replaceChildren();
      status.textContent = strings.searchFailed;
      // So that the same text can be tried again.
      asked = '';
      return;
    }
    if (own.signal.aborted) return;
    status.textContent = places.length === 0 ? strings.nothingFound : '';
    hits.replaceChildren(
      ...places.map(({ name, detail, position }) => {
        const pick = button('', () => {
          clear();
          input.value = '';
          onPick(name, position);
        });
        pick.append(element('span', '', name), element('span', 'facts', detail));
        return element('li', '', pick);
      }),
    );
  }

  function type(delay: number): void {
    const text = input.value.trim();
    if (text === asked) return;
    clear();
    if (text.length < MIN_LETTERS) return;
    asked = text;
    timer = setTimeout(() => void ask(text), delay);
  }
  input.addEventListener('input', () => type(DELAY_MS));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) type(0);
    if (event.key === 'Escape' && input.value !== '') {
      event.preventDefault();
      event.stopPropagation();
      input.value = '';
      clear();
    }
  });

  return {
    element: own,
    focus: () => (search ? input : onClick).focus(),
    clear() {
      clear();
      input.value = '';
    },
  };
}
