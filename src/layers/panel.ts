import { strings } from '../strings';
import type { LayerRegistry } from './registry';
import type { OverlayState } from './types';

/**
 * Fills `container` with one toggle per registered overlay. Opacity and legend are folded
 * away, and unfold for one overlay at a time: the one switched on last, or opened by hand.
 */
export function renderLayerPanel(container: HTMLElement, registry: LayerRegistry): void {
  const listed = registry.states.filter(({ overlay }) => overlay.isListed ?? true);
  if (listed.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = strings.noLayers;
    container.replaceChildren(empty);
    return;
  }

  // The panel is filled again as overlays arrive, which must not fold what is open.
  const open =
    container.querySelector<HTMLElement>('.layer-options:not([hidden])')?.dataset.overlay ??
    listed.find(({ overlay, visible }) => visible && overlay.legend)?.overlay.id;
  const list = document.createElement('ul');
  const items = listed.map((state) => renderOverlay(state, registry, unfold));
  function unfold(id: string | null): void {
    for (const item of items) item.show(item.id === id);
  }
  unfold(open ?? null);
  list.append(...items.map(({ element }) => element));
  container.replaceChildren(list);
}

function renderOverlay(
  { overlay, visible, opacity }: OverlayState,
  registry: LayerRegistry,
  unfold: (id: string | null) => void,
) {
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.checked = visible;

  const label = document.createElement('label');
  label.append(toggle, ` ${overlay.label}`);

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.value = String(Math.round(opacity * 100));
  const sliderLabel = document.createElement('label');
  sliderLabel.className = 'opacity';
  sliderLabel.append(strings.opacity, slider);
  slider.setAttribute('aria-label', strings.opacityLabel(overlay.label));

  const options = document.createElement('div');
  options.className = 'layer-options';
  options.dataset.overlay = overlay.id;
  options.append(sliderLabel);
  if (overlay.legend) options.append(overlay.legend());

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'more';
  more.textContent = strings.layerOptions;
  more.setAttribute('aria-label', strings.optionsOf(overlay.label));

  function show(isOpen: boolean): void {
    more.hidden = !toggle.checked;
    options.hidden = !(isOpen && toggle.checked);
    more.setAttribute('aria-expanded', String(!options.hidden));
  }

  toggle.addEventListener('change', () => {
    registry.setVisible(overlay.id, toggle.checked);
    if (toggle.checked) unfold(overlay.id);
    else show(false);
  });
  more.addEventListener('click', () => unfold(options.hidden ? overlay.id : null));
  slider.addEventListener('input', () => {
    registry.setOpacity(overlay.id, Number(slider.value) / 100);
  });

  const row = document.createElement('div');
  row.className = 'layer-row';
  row.append(label, more);
  const element = document.createElement('li');
  element.append(row, options);
  return { id: overlay.id, element, show };
}
