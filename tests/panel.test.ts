import { describe, expect, it } from 'vitest';
import { renderLayerPanel } from '../src/layers/panel';
import { LayerRegistry } from '../src/layers/registry';
import { testOverlay } from './helpers';

function setUp(registry: LayerRegistry) {
  const container = document.createElement('div');
  renderLayerPanel(container, registry);
  const toggle = container.querySelector<HTMLInputElement>('input[type=checkbox]');
  const slider = container.querySelector<HTMLInputElement>('input[type=range]');
  return { container, toggle, slider };
}

describe('renderLayerPanel', () => {
  it('says so when there are no layers', () => {
    const { container, toggle } = setUp(new LayerRegistry());
    expect(container.textContent).toContain('No layers yet.');
    expect(toggle).toBeNull();
  });

  it('shows the initial state and passes changes to the registry', () => {
    const registry = new LayerRegistry();
    registry.register(testOverlay({ initialOpacity: 0.6 }));
    const { container, toggle, slider } = setUp(registry);
    if (!toggle || !slider) throw new Error('controls missing');
    expect(container.textContent).toContain('Parks');
    expect(toggle.checked).toBe(true);
    expect(slider.value).toBe('60');

    slider.value = '30';
    slider.dispatchEvent(new Event('input'));
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));

    expect(registry.states[0]).toMatchObject({ visible: false, opacity: 0.3 });
    expect(slider.closest<HTMLElement>('.layer-options')?.hidden).toBe(true);
  });

  it('unfolds the options of one layer at a time, also after filling again', () => {
    const registry = new LayerRegistry();
    registry.register(testOverlay({ id: 'a' }));
    registry.register(testOverlay({ id: 'b' }));
    const { container } = setUp(registry);
    const open = () =>
      [...container.querySelectorAll<HTMLElement>('.layer-options:not([hidden])')].map(
        ({ dataset }) => dataset.overlay,
      );
    const more = () => [...container.querySelectorAll<HTMLButtonElement>('.more')];
    expect(open()).toEqual([]);
    more()[0]?.click();
    expect(open()).toEqual(['a']);
    more()[1]?.click();
    expect(open()).toEqual(['b']);
    renderLayerPanel(container, registry);
    expect(open()).toEqual(['b']);
    more()[1]?.click();
    expect(open()).toEqual([]);
  });
});
