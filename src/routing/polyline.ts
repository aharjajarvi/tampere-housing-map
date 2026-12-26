import type { LonLat } from '../geo';

/** Reads an encoded polyline: differences of latitude and longitude, as letters. */
export function decodePolyline(encoded: string, digits: number): LonLat[] {
  const factor = 10 ** digits;
  const path: LonLat[] = [];
  let index = 0;
  const next = () => {
    let value = 0;
    let shift = 0;
    let part: number;
    do {
      part = encoded.charCodeAt(index++) - 63;
      // Also when the text ends in the middle of a number.
      if (!(part >= 0 && part < 64)) throw new Error('Not an encoded polyline');
      value |= (part & 31) << shift;
      shift += 5;
    } while (part >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  let lat = 0;
  let lon = 0;
  while (index < encoded.length) {
    lat += next();
    lon += next();
    path.push([lon / factor, lat / factor]);
  }
  return path;
}
