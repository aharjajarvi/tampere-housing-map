import { button } from './dom';
import { strings } from './strings';

/** Below this width there is no room for a panel beside the map (see `style.css`). */
const NARROW = 760;
export const isNarrow = () => window.innerWidth < NARROW;

/** From the lowest. */
const heights = ['strip', 'half', 'full'] as const;
export type SheetHeight = (typeof heights)[number];
/** Shares of the window, as in `style.css`. */
const shares: Readonly<Record<SheetHeight, number>> = { strip: 0.18, half: 0.54, full: 0.93 };
/** A drag shorter than this is a tap. */
const TAP_PX = 6;

export interface Sheet {
  readonly handle: HTMLElement;
  readonly height: SheetHeight;
  set(height: SheetHeight): void;
}

/** In narrow windows, gives a panel at the bottom three heights, by dragging or tapping a handle. */
export function createSheet(panel: HTMLElement, onChange: () => void): Sheet {
  let height: SheetHeight = 'half';
  const handle = button('', () => {
    if (wasDragged) return;
    // Up first, and then around.
    set(height === 'half' ? 'full' : height === 'full' ? 'strip' : 'half');
  });
  handle.className = 'sheet-handle';

  let from: number | null = null;
  let wasDragged = false;
  handle.addEventListener('pointerdown', (event) => {
    from = event.clientY;
    wasDragged = false;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', ({ clientY }) => {
    if (from === null || (!wasDragged && Math.abs(clientY - from) < TAP_PX)) return;
    wasDragged = true;
    const wanted = Math.min(0.95, Math.max(0.1, 1 - clientY / window.innerHeight));
    panel.style.height = `${wanted * 100}%`;
  });
  const stop = ({ clientY }: PointerEvent) => {
    if (from !== null && wasDragged) {
      const wanted = 1 - clientY / window.innerHeight;
      set(
        heights.reduce((best, next) =>
          Math.abs(shares[next] - wanted) < Math.abs(shares[best] - wanted) ? next : best,
        ),
      );
    }
    from = null;
  };
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);

  function set(next: SheetHeight): void {
    const isOther = next !== height;
    height = next;
    panel.style.height = '';
    panel.dataset.sheet = height;
    handle.setAttribute('aria-label', strings.sheetHeight(strings.sheetHeights[height]));
    if (isOther) onChange();
  }
  set('half');
  return {
    handle,
    get height() {
      return height;
    },
    set,
  };
}

/** Tells the style sheet how much of the map the panels at the bottom cover, for its credits. */
export function watchSheets(panels: readonly HTMLElement[]): void {
  const measure = () => {
    const covered = isNarrow() ? Math.max(0, ...panels.map((panel) => panel.offsetHeight)) : 0;
    // With a full sheet hardly anything of the map is left to be credited.
    const shown = Math.min(covered, window.innerHeight * 0.6);
    document.documentElement.style.setProperty('--sheet', `${shown}px`);
  };
  const observer = new ResizeObserver(measure);
  for (const panel of panels) observer.observe(panel);
  window.addEventListener('resize', measure);
}
