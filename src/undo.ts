import { button, element } from './dom';
import { strings } from './strings';

/** How long a message stays at least. */
const SHOWN_MS = 10_000;
/** That the change was taken back is also seen. */
const UNDONE_MS = 3_000;

export interface Undo {
  /** Tells what was done, and offers to take it back. Takes the place of the offer before. */
  offer(text: string, takeBack: () => void): void;
  /** Withdraws the offer, as taking it back would no longer make sense. */
  clear(): void;
  /** Shows messages in `host`, until the next one, for as long as it is held. Null for the page. */
  hold(host: HTMLElement | null): void;
}

/** Remembers the last change only: there is no history (spec section 6.10). */
export function createUndo(page: HTMLElement): Undo {
  const text = element('span');
  text.setAttribute('role', 'status');
  const take = button(strings.undo, () => {
    clearTimeout(timer);
    const use = takeBack;
    takeBack = null;
    take.hidden = true;
    // The button goes away, and the focus must not go with it.
    box.focus();
    use?.();
    text.textContent = strings.undone;
    timer = setTimeout(clear, UNDONE_MS);
  });
  const box = element('div', 'undo', text, take);
  box.tabIndex = -1;
  box.hidden = true;
  page.append(box);

  let takeBack: (() => void) | null = null;
  let isHeld = false;
  let isDue = false;
  let isPointed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear(): void {
    clearTimeout(timer);
    takeBack = null;
    box.hidden = true;
    text.textContent = '';
  }
  function wait(): void {
    clearTimeout(timer);
    isDue = false;
    if (isHeld) return;
    timer = setTimeout(() => {
      isDue = true;
      leave();
    }, SHOWN_MS);
  }
  /** Not while it is being read or about to be pressed. */
  function leave(): void {
    if (isDue && !isPointed && !box.contains(document.activeElement)) clear();
  }
  box.addEventListener('mouseenter', () => (isPointed = true));
  box.addEventListener('mouseleave', () => {
    isPointed = false;
    leave();
  });
  // The next element has the focus only after this event.
  box.addEventListener('focusout', () => setTimeout(leave));

  return {
    offer(what, use) {
      takeBack = use;
      text.textContent = what;
      take.hidden = false;
      box.hidden = false;
      wait();
    },
    clear,
    hold(host) {
      isHeld = host !== null;
      isPointed = false;
      (host ?? page).append(box);
      if (!box.hidden) wait();
    },
  };
}
