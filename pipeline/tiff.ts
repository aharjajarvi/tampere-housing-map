/** A georeferenced grid of whole numbers. Positions are of the first pixel's outer corner. */
export interface Raster {
  readonly width: number;
  readonly height: number;
  readonly west: number;
  readonly north: number;
  /** Size of a pixel, in degrees. */
  readonly stepLon: number;
  readonly stepLat: number;
  valueAt(column: number, row: number): number;
}

const TAG = {
  width: 256,
  height: 257,
  bitsPerSample: 258,
  compression: 259,
  samplesPerPixel: 277,
  tileWidth: 322,
  tileHeight: 323,
  tileOffsets: 324,
  tileByteCounts: 325,
  modelTransformation: 34264,
  geoKeys: 34735,
} as const;

const GEOGRAPHIC_TYPE_KEY = 2048;
const WGS84 = 4326;

/**
 * Reads the one kind of GeoTIFF that the land-cover service sends: uncompressed
 * 16-bit tiles in WGS84. Anything else is an error, so that a change at the
 * source is noticed.
 */
export function readTiff(bytes: Uint8Array): Raster {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const order = view.getUint16(0);
  if (order !== 0x4d4d && order !== 0x4949) throw new Error('Not a TIFF file');
  const little = order === 0x4949;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  if (u16(2) !== 42) throw new Error('Not a TIFF file');

  const tags = new Map<number, number[]>();
  const directory = u32(4);
  for (let i = 0; i < u16(directory); i++) {
    const entry = directory + 2 + i * 12;
    const type = u16(entry + 2);
    const count = u32(entry + 4);
    // Short, long and double; the other types are not needed.
    const size = type === 3 ? 2 : type === 4 ? 4 : type === 12 ? 8 : 0;
    if (size === 0) continue;
    const start = count * size <= 4 ? entry + 8 : u32(entry + 8);
    const read = (at: number) =>
      size === 2 ? u16(at) : size === 4 ? u32(at) : view.getFloat64(at, little);
    tags.set(
      u16(entry),
      Array.from({ length: count }, (_, k) => read(start + k * size)),
    );
  }
  const list = (tag: number) => {
    const values = tags.get(tag);
    if (!values) throw new Error(`TIFF tag ${tag} is missing`);
    return values;
  };
  const one = (tag: number) => list(tag)[0] ?? 0;

  if (one(TAG.bitsPerSample) !== 16 || one(TAG.samplesPerPixel) !== 1)
    throw new Error('Expected one 16-bit value per pixel');
  if (one(TAG.compression) !== 1) throw new Error('Expected an uncompressed TIFF');
  const geoKeys = list(TAG.geoKeys);
  const crsAt = geoKeys.findIndex((key, i) => i >= 4 && i % 4 === 0 && key === GEOGRAPHIC_TYPE_KEY);
  if (geoKeys[crsAt + 3] !== WGS84) throw new Error('Expected WGS84 coordinates');
  const [stepLon = 0, skewX, , west = 0, skewY, stepLat = 0, , north = 0] = list(
    TAG.modelTransformation,
  );
  if (skewX !== 0 || skewY !== 0 || stepLon <= 0 || stepLat >= 0)
    throw new Error('Expected a north-up grid');

  const width = one(TAG.width);
  const height = one(TAG.height);
  const tileWidth = one(TAG.tileWidth);
  const tileHeight = one(TAG.tileHeight);
  const offsets = list(TAG.tileOffsets);
  const tilesAcross = Math.ceil(width / tileWidth);
  if (
    offsets.length !== tilesAcross * Math.ceil(height / tileHeight) ||
    list(TAG.tileByteCounts).some((count) => count !== tileWidth * tileHeight * 2)
  )
    throw new Error('Unexpected tile layout');

  return {
    width,
    height,
    west,
    north,
    stepLon,
    stepLat: -stepLat,
    valueAt(column, row) {
      const tile = Math.floor(row / tileHeight) * tilesAcross + Math.floor(column / tileWidth);
      const pixel = (row % tileHeight) * tileWidth + (column % tileWidth);
      return u16((offsets[tile] ?? NaN) + pixel * 2);
    },
  };
}
