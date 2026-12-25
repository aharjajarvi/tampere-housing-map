/** WGS84 (EPSG:4326) position, in GeoJSON order. */
export type LonLat = [lon: number, lat: number];

const METRES_PER_DEGREE = 111_195;

/** Flat-earth distance, accurate to well under 1 % over a few kilometres. */
export function distanceMetres([lonA, latA]: LonLat, [lonB, latB]: LonLat): number {
  const x = (lonB - lonA) * Math.cos((latA * Math.PI) / 180);
  return Math.hypot(x, latB - latA) * METRES_PER_DEGREE;
}
