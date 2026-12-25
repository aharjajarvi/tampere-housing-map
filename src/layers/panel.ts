import { strings } from '../strings';
import type { LayerRegistry } from './registry';
import type { OverlayState } from './types';

/** Fills `container` with one toggle and opacity slider per registered overlay. */
export function renderLayerPanel(container: HTMLElement, registry: LayerRegistry): void {
  const title = document.createElement('h2');
  title.textContent = strings.layerPanelTitle;

  const listed = registry.states.filter(({ overlay }) => overlay.isListed ?? true);
  if (listed.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = strings.noLayers;
    container.replaceChildren(title, empty);
    return;
  }

  const list = document.createElement('ul');
  list.append(...listed.map((state) => renderOverlay(state, registry)));
  container.replaceChildren(title, list);
}

function renderOverlay({ overlay, visible, opacity }: OverlayState, registry: LayerRegistry) {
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
  slider.setAttribute('aria-label', strings.opacityLabel(overlay.label));

  const details = document.createElement('div');
  details.hidden = !visible;
  details.append(slider);
  if (overlay.legend) details.append(overlay.legend());

  toggle.addEventListener('change', () => {
    details.hidden = !toggle.checked;
    registry.setVisible(overlay.id, toggle.checked);
  });
  slider.addEventListener('input', () => {
    registry.setOpacity(overlay.id, Number(slider.value) / 100);
  });

  const item = document.createElement('li');
  item.append(label, details);
  return item;
}
