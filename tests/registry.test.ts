import { describe, expect, it, vi } from 'vitest';
import { LayerRegistry } from '../src/layers/registry';
import { fakeMap, testOverlay } from './helpers';

describe('LayerRegistry', () => {
  it('adds overlays registered before and after the map is attached', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    registry.register(testOverlay());
    expect(map.addSource).not.toHaveBeenCalled();
    registry.attach(map.asMap);
    registry.register(
      testOverlay({ id: 'stops', sources: {}, layers: [{ id: 'bg', type: 'background' }] }),
    );
    expect(map.addLayer.mock.calls.map(([layer]) => layer.id)).toEqual([
      'parks-fill',
      'parks-line',
      'bg',
    ]);
  });

  it('places an overlay below a base map layer only if that layer exists', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    map.getLayer.mockImplementation((id: string) => (id === 'water' ? {} : undefined));
    registry.register(testOverlay({ beforeId: 'water' }));
    registry.register(testOverlay({ id: 'b', sources: {}, beforeId: 'missing' }));
    registry.attach(map.asMap);
    expect(map.addLayer.mock.calls.map((call) => call[1])).toEqual([
      'water',
      'water',
      undefined,
      undefined,
    ]);
  });

  it('can place single layers elsewhere', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    map.getLayer.mockReturnValue({});
    const layerBeforeIds = { 'parks-line': null };
    registry.register(testOverlay({ beforeId: 'water', layerBeforeIds }));
    registry.attach(map.asMap);
    expect(map.addLayer.mock.calls.map((call) => call[1])).toEqual(['water', undefined]);
  });

  it('puts the overlay attribution on its sources', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    registry.register(testOverlay());
    registry.attach(map.asMap);
    expect(map.addSource).toHaveBeenCalledWith(
      'parks',
      expect.objectContaining({ attribution: '© Test' }),
    );
  });

  it('applies state that was changed before the map was attached', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    registry.register(testOverlay());
    registry.setVisible('parks', false);
    registry.setOpacity('parks', 0.5);
    registry.attach(map.asMap);
    expect(map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'parks-fill',
        layout: { visibility: 'none' },
        paint: { 'fill-opacity': 0.25 },
      }),
      undefined,
    );
  });

  it('toggles and fades every layer of an attached overlay', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    registry.register(testOverlay());
    registry.attach(map.asMap);
    registry.setVisible('parks', false);
    registry.setOpacity('parks', 0.4);
    expect(map.setLayoutProperty.mock.calls).toEqual([
      ['parks-fill', 'visibility', 'none'],
      ['parks-line', 'visibility', 'none'],
    ]);
    expect(map.setPaintProperty.mock.calls).toEqual([
      ['parks-fill', 'fill-opacity', 0.2],
      ['parks-line', 'line-opacity', 0.4],
    ]);
  });

  it('lets an overlay step back without changing its opacity', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    registry.register(testOverlay({}));
    registry.attach(map.asMap);
    registry.setFaded('parks', 0.5);
    registry.setFaded('parks', 0.5);
    expect(map.setPaintProperty).toHaveBeenCalledTimes(2);
    expect(map.setPaintProperty).toHaveBeenLastCalledWith('parks-line', 'line-opacity', 0.5);
    expect(registry.states[0]?.opacity).toBe(1);
    registry.setOpacity('parks', 0.4);
    expect(map.setPaintProperty).toHaveBeenLastCalledWith('parks-line', 'line-opacity', 0.2);
    registry.setFaded('parks', 1);
    expect(map.setPaintProperty).toHaveBeenLastCalledWith('parks-line', 'line-opacity', 0.4);
  });

  it('wires the click handler to the overlay layers', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    const onClick = vi.fn();
    registry.register(testOverlay({ onClick }));
    registry.attach(map.asMap);
    expect(map.on).toHaveBeenCalledWith(
      'click',
      ['parks-fill', 'parks-line'],
      expect.any(Function),
    );
    const click = map.on.mock.calls.find(([type]) => type === 'click')?.[2];
    click({ point: [1, 2] });
    expect(onClick).toHaveBeenCalledOnce();

    // Another clickable overlay on top takes the click when it is hit.
    registry.register(testOverlay({ id: 'b', sources: {}, onClick: vi.fn() }));
    map.queryRenderedFeatures.mockReturnValue([{}]);
    click({ point: [1, 2] });
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('shows a pointer until every clickable overlay has been left', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    const canvas = document.createElement('canvas');
    map.getCanvas.mockReturnValue(canvas);
    registry.register(testOverlay({ onClick: vi.fn() }));
    registry.register(testOverlay({ id: 'b', sources: {}, onClick: vi.fn() }));
    registry.attach(map.asMap);
    const handlers = (type: string): (() => void)[] =>
      map.on.mock.calls.filter(([name]) => name === type).map((call) => call[2]);

    for (const enter of handlers('mouseenter')) enter();
    handlers('mouseleave')[0]?.();
    expect(canvas.style.cursor).toBe('pointer');
    handlers('mouseleave')[1]?.();
    expect(canvas.style.cursor).toBe('');
  });

  it('counts only overlays with a click handler as clickable', () => {
    const registry = new LayerRegistry();
    const map = fakeMap();
    map.queryRenderedFeatures.mockReturnValue([{}]);
    registry.register(testOverlay());
    registry.attach(map.asMap);
    expect(registry.isClickable([1, 2])).toBe(false);
    registry.register(
      testOverlay({
        id: 'b',
        sources: {},
        layers: [{ id: 'bg', type: 'background' }],
        onClick: vi.fn(),
      }),
    );
    expect(registry.isClickable([1, 2])).toBe(true);
    expect(map.queryRenderedFeatures).toHaveBeenCalledWith([1, 2], { layers: ['bg'] });
  });

  it('starts with the given overlays switched on, and reports changes', () => {
    const registry = new LayerRegistry(['b']);
    registry.register(testOverlay());
    registry.register(testOverlay({ id: 'b', initiallyVisible: false }));
    expect(registry.isVisible('parks')).toBe(false);
    expect(registry.isVisible('b')).toBe(true);
    expect(registry.isVisible('unknown')).toBe(false);
    const listener = vi.fn();
    registry.onChange(listener);
    registry.setVisible('parks', true);
    expect(listener).toHaveBeenCalledOnce();
  });

  it('rejects duplicate ids, unknown ids and bad opacity', () => {
    const registry = new LayerRegistry();
    registry.register(testOverlay());
    expect(() => registry.register(testOverlay())).toThrow(/already registered/);
    expect(() => registry.setVisible('nope', true)).toThrow(/Unknown overlay/);
    expect(() => registry.setOpacity('parks', 1.5)).toThrow(RangeError);
    expect(() => registry.setOpacity('parks', NaN)).toThrow(RangeError);
  });
});
