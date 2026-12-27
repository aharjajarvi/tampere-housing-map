import { serviceStyle, sportStyle } from '../config';
import type { SportType } from '../sports/types';
import type { ServiceType } from './types';

export type PlaceType = ServiceType | SportType;
const colors: Readonly<Record<PlaceType, string>> = {
  ...serviceStyle.colors,
  ...sportStyle.colors,
};

/** Side of the square the shapes are drawn in. */
const SIZE = 24;
/** Drawn this much larger, to stay sharp on dense screens. */
const SCALE = 3;

/** White lines on a disc of the type's colour, as SVG paths. */
const shapes: Readonly<Record<PlaceType, string>> = {
  // Shopping cart.
  grocery: 'M6 7.5h2l1.7 6.5h6.3l1.5-4.7H8.6M10.5 17h.01M15.2 17h.01',
  // Smiling face.
  daycare: 'M9 9.7h.01M15 9.7h.01M7.8 13.4a4.6 4.6 0 0 0 8.4 0',
  // Open book.
  school:
    'M12 8.6C10.2 7.4 8.2 7.2 6.2 7.5v8.6c2-.3 4-.1 5.8 1.1 1.8-1.2 3.8-1.4 5.8-1.1V7.5C15.8 7.2 13.8 7.4 12 8.6zM12 8.6v8.5',
  // Graduation cap.
  college: 'M5.5 10.2 12 7.2l6.5 3-6.5 3zM8.3 11.8v3.2c2.2 1.8 5.2 1.8 7.4 0v-3.2',
  // Cross.
  health: 'M12 7.3v9.4M7.3 12h9.4',
  // Capsule.
  pharmacy: 'M8.2 11.8l3.6-3.6a2.83 2.83 0 0 1 4 4l-3.6 3.6a2.83 2.83 0 0 1-4-4zM10 10l4 4',
  // Parasol.
  beach: 'M6.5 12a5.5 5.5 0 0 1 11 0zM12 12v5M8 17h8',
  // Waves.
  swimmingHall:
    'M6.4 10c1.4 0 1.4 1.3 2.8 1.3S10.6 10 12 10s1.4 1.3 2.8 1.3S16.2 10 17.6 10M6.4 14c1.4 0 1.4 1.3 2.8 1.3S10.6 14 12 14s1.4 1.3 2.8 1.3 1.4-1.3 2.8-1.3',
  // Snowflake.
  winterSwimming: 'M12 7v10M7.7 9.5l8.6 5M7.7 14.5l8.6-5',
  // Dumbbell.
  outdoorGym: 'M9 12h6M9 9v6M15 9v6M6.6 10.5v3M17.4 10.5v3',
  // Running track.
  jogging: 'M9.5 8.5h5a3.5 3.5 0 0 1 0 7h-5a3.5 3.5 0 0 1 0-7z',
  // Skis.
  skiing: 'M7.8 16.5l5.4-9M10.8 16.5l5.4-9',
};
const LINE_WIDTH = 1.8;

/** For `addImage`. Null where the browser has no canvas. */
export function drawIcon(type: PlaceType): { image: ImageData; pixelRatio: number } | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * SCALE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.scale(SCALE, SCALE);
  context.beginPath();
  context.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, 2 * Math.PI);
  context.fillStyle = colors[type];
  context.fill();
  context.strokeStyle = '#fff';
  context.lineWidth = LINE_WIDTH;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke();
  context.stroke(new Path2D(shapes[type]));
  return { image: context.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: SCALE };
}

/** The same icon for the page. */
export function iconElement(type: PlaceType): SVGElement {
  const element = (name: string, attributes: Record<string, string | number>) => {
    const created = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) created.setAttribute(key, String(value));
    return created;
  };
  const icon = element('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, 'aria-hidden': 'true' });
  icon.setAttribute('class', 'service-icon');
  icon.append(
    element('circle', { cx: SIZE / 2, cy: SIZE / 2, r: SIZE / 2 - 1, fill: colors[type] }),
    element('path', {
      d: shapes[type],
      fill: 'none',
      stroke: '#fff',
      'stroke-width': LINE_WIDTH,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
  return icon;
}
