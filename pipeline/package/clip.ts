/**
 * Cuts a region out of an OpenStreetMap file (`.osm.pbf`), so that the package need not hold the
 * whole country. Ways that touch the region are kept whole, and so are the outlines of areas
 * that do, such as municipalities. The format: https://wiki.openstreetmap.org/wiki/PBF_Format
 */
import { open, type FileHandle } from 'node:fs/promises';
import { deflateSync, inflateSync } from 'node:zlib';
import {
  packSigned,
  packVarints,
  readFields,
  readSigned,
  readVarints,
  writeFields,
  type Field,
} from './pbf';

/** Field numbers of the format. */
const block = { strings: 1, group: 2, granularity: 17, latOffset: 19, lonOffset: 20 } as const;
const group = { node: 1, dense: 2, way: 3, relation: 4 } as const;
const dense = { id: 1, lat: 8, lon: 9, tags: 10 } as const;
const way = { id: 1, nodes: 8 } as const;
const relation = { id: 1, keys: 2, values: 3, members: 9, types: 10 } as const;
const memberType = { node: 0, way: 1 } as const;

/** Ids are spread over billions, which a Set could not hold. */
class IdSet {
  readonly #pages = new Map<number, Uint8Array>();

  add(id: number): void {
    const key = Math.floor(id / 65_536);
    let page = this.#pages.get(key);
    if (!page) this.#pages.set(key, (page = new Uint8Array(8192)));
    const bit = id % 65_536;
    page[bit >> 3] = (page[bit >> 3] ?? 0) | (1 << (bit & 7));
  }

  has(id: number): boolean {
    const bit = id % 65_536;
    const byte = this.#pages.get(Math.floor(id / 65_536))?.[bit >> 3] ?? 0;
    return (byte & (1 << (bit & 7))) !== 0;
  }
}

type Bounds = readonly [west: number, south: number, east: number, north: number];

interface Blob {
  type: string;
  data: Uint8Array;
}

export async function clipMap(from: string, to: string, bounds: Bounds): Promise<void> {
  const nodes = new IdSet();
  const ways = new IdSet();
  const relations = new IdSet();
  /** Of areas partly in the region. */
  const outlines = new IdSet();

  // The file has nodes first, then ways, then relations.
  for await (const { type, data } of readBlobs(from)) {
    if (type !== 'OSMData') continue;
    for (const [kind, item, fields] of readItems(data)) {
      if (kind === group.dense) {
        for (const node of readDense(item, fields)) if (isInside(node, bounds)) nodes.add(node.id);
      } else if (kind === group.way) {
        const { id, nodeIds } = readWay(item);
        if (nodeIds.some((node) => nodes.has(node))) ways.add(id);
      } else if (kind === group.relation) {
        const { id, members } = readRelation(item);
        const touches = members.some(
          ({ type, id }) =>
            (type === memberType.node && nodes.has(id)) ||
            (type === memberType.way && ways.has(id)),
        );
        if (!touches) continue;
        relations.add(id);
        if (isArea(item, fields))
          for (const member of members) if (member.type === memberType.way) outlines.add(member.id);
      }
    }
  }

  // The rest of the nodes of those ways.
  const isWayKept = (id: number): boolean => ways.has(id) || outlines.has(id);
  for await (const { type, data } of readBlobs(from)) {
    if (type !== 'OSMData') continue;
    for (const [kind, item] of readItems(data)) {
      if (kind !== group.way) continue;
      const { id, nodeIds } = readWay(item);
      if (isWayKept(id)) for (const node of nodeIds) nodes.add(node);
    }
  }

  const output = await open(to, 'w');
  try {
    for await (const { type, data } of readBlobs(from)) {
      if (type !== 'OSMData') {
        await writeBlob(output, { type, data });
        continue;
      }
      const kept: Field[] = [];
      for (const [kind, item] of readItems(data)) {
        if (kind === group.dense) {
          const part = keepDense(item, nodes);
          if (part) kept.push([kind, part]);
        } else if (kind === group.way ? isWayKept(readId(item)) : relations.has(readId(item)))
          kept.push([kind, item]);
      }
      if (kept.length === 0) continue;
      // Everything else stays, such as texts, which items refer to by their place in the list.
      const rest = [...readFields(data)].filter(([number]) => number !== block.group);
      const changed = writeFields([...rest, [block.group, writeFields(kept)]]);
      await writeBlob(output, { type, data: changed });
    }
  } finally {
    await output.close();
  }
}

export async function* readBlobs(path: string): AsyncGenerator<Blob> {
  const file = await open(path);
  try {
    for (;;) {
      const length = await read(file, 4);
      if (!length) return;
      const header = new Map(readFields(await readAll(file, length.readUInt32BE())));
      const content = new Map(readFields(await readAll(file, Number(header.get(3)))));
      const raw = content.get(1);
      const compressed = content.get(3);
      const data =
        raw instanceof Uint8Array
          ? raw
          : compressed instanceof Uint8Array
            ? inflateSync(compressed)
            : null;
      if (!data) throw new Error(`${path} is compressed in a way unknown here`);
      yield { type: toText(header.get(1)), data };
    }
  } finally {
    await file.close();
  }
}

async function read(file: FileHandle, length: number): Promise<Buffer | null> {
  const { bytesRead, buffer } = await file.read(Buffer.alloc(length), 0, length, null);
  if (bytesRead === 0) return null;
  if (bytesRead < length) throw new Error('The map file is cut short');
  return buffer;
}

async function readAll(file: FileHandle, length: number): Promise<Buffer> {
  const bytes = await read(file, length);
  if (!bytes) throw new Error('The map file is cut short');
  return bytes;
}

export async function writeBlob(file: FileHandle, { type, data }: Blob): Promise<void> {
  const content = writeFields([
    [2, data.length],
    [3, deflateSync(data, { level: 1 })],
  ]);
  const header = writeFields([
    [1, Buffer.from(type)],
    [3, content.length],
  ]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);
  await file.writeFile(Buffer.concat([length, header, content]));
}

type BlockFields = ReadonlyMap<number, number | Uint8Array>;

/** Nodes come many at a time, ways and relations one by one. */
function* readItems(data: Uint8Array): Generator<[kind: number, Uint8Array, BlockFields]> {
  const fields = new Map(readFields(data));
  if (fields.get(block.latOffset) || fields.get(block.lonOffset))
    throw new Error('The map file has shifted coordinates, unknown here');
  for (const [number, value] of readFields(data)) {
    if (number !== block.group) continue;
    for (const [kind, item] of readFields(toBytes(value))) {
      if (kind === group.node) throw new Error('The map file has separate nodes, unknown here');
      if (kind === group.dense || kind === group.way || kind === group.relation)
        yield [kind, toBytes(item), fields];
    }
  }
}

interface Node {
  id: number;
  lon: number;
  lat: number;
}

function* readDense(item: Uint8Array, blockFields: BlockFields): Generator<Node> {
  const unit = Number(blockFields.get(block.granularity) ?? 100) * 1e-9;
  const fields = new Map(readFields(item));
  const lats = readSigned(toBytes(fields.get(dense.lat)));
  const lons = readSigned(toBytes(fields.get(dense.lon)));
  // Each number is the difference from the one before.
  let [id, lat, lon] = [0, 0, 0];
  for (const step of readSigned(toBytes(fields.get(dense.id)))) {
    id += step;
    lat += Number(lats.next().value);
    lon += Number(lons.next().value);
    yield { id, lat: lat * unit, lon: lon * unit };
  }
}

/** Null when none is kept. Leaves out who made each node and when. */
function keepDense(item: Uint8Array, wanted: IdSet): Uint8Array | null {
  const fields = new Map(readFields(item));
  const lats = readSigned(toBytes(fields.get(dense.lat)));
  const lons = readSigned(toBytes(fields.get(dense.lon)));
  // Keys and values of each node, with a zero after them. Nothing at all when no node has any.
  const packedTags = toBytes(fields.get(dense.tags));
  const tags = readVarints(packedTags);
  const kept = {
    id: [] as number[],
    lat: [] as number[],
    lon: [] as number[],
    tags: [] as number[],
  };
  const now = { id: 0, lat: 0, lon: 0 };
  const last = { id: 0, lat: 0, lon: 0 };
  for (const step of readSigned(toBytes(fields.get(dense.id)))) {
    now.id += step;
    now.lat += Number(lats.next().value);
    now.lon += Number(lons.next().value);
    const isWanted = wanted.has(now.id);
    if (packedTags.length > 0)
      for (;;) {
        const tag = Number(tags.next().value ?? 0);
        if (isWanted) kept.tags.push(tag);
        if (tag === 0) break;
        const value = Number(tags.next().value);
        if (isWanted) kept.tags.push(value);
      }
    if (!isWanted) continue;
    for (const name of ['id', 'lat', 'lon'] as const) {
      kept[name].push(now[name] - last[name]);
      last[name] = now[name];
    }
  }
  if (kept.id.length === 0) return null;
  return writeFields([
    [dense.id, packSigned(kept.id)],
    [dense.lat, packSigned(kept.lat)],
    [dense.lon, packSigned(kept.lon)],
    [dense.tags, packVarints(kept.tags)],
  ]);
}

function readId(item: Uint8Array): number {
  for (const [number, value] of readFields(item)) if (number === way.id) return Number(value);
  throw new Error('The map file has something without an id');
}

function readWay(item: Uint8Array): { id: number; nodeIds: number[] } {
  const nodeIds: number[] = [];
  let id = 0;
  for (const [number, value] of readFields(item)) {
    if (number === way.id) id = Number(value);
    if (number !== way.nodes) continue;
    let node = 0;
    for (const step of readSigned(toBytes(value))) nodeIds.push((node += step));
  }
  return { id, nodeIds };
}

interface Relation {
  id: number;
  members: { type: number; id: number }[];
}

function readRelation(item: Uint8Array): Relation {
  const fields = new Map(readFields(item));
  const types = [...readVarints(toBytes(fields.get(relation.types)))];
  let member = 0;
  const members = Array.from(readSigned(toBytes(fields.get(relation.members))), (step, i) => ({
    type: types[i] ?? -1,
    id: (member += step),
  }));
  return { id: Number(fields.get(relation.id)), members };
}

/** Whether a relation's ways are the outline of one area, of no use in part. */
function isArea(item: Uint8Array, blockFields: BlockFields): boolean {
  const fields = new Map(readFields(item));
  const texts = readTexts(blockFields);
  const values = [...readVarints(toBytes(fields.get(relation.values)))];
  return [...readVarints(toBytes(fields.get(relation.keys)))].some(
    (key, i) =>
      toText(texts[key]) === 'type' &&
      ['multipolygon', 'boundary'].includes(toText(texts[values[i] ?? 0])),
  );
}

const textsOfBlocks = new WeakMap<BlockFields, (number | Uint8Array)[]>();

/** Once for each block, which can have thousands of texts and relations. */
function readTexts(blockFields: BlockFields): (number | Uint8Array)[] {
  let texts = textsOfBlocks.get(blockFields);
  if (!texts) {
    texts = [...readFields(toBytes(blockFields.get(block.strings)))].map(([, text]) => text);
    textsOfBlocks.set(blockFields, texts);
  }
  return texts;
}

function isInside({ lon, lat }: Node, [west, south, east, north]: Bounds): boolean {
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

function toBytes(value: number | Uint8Array | undefined): Uint8Array {
  return value instanceof Uint8Array ? value : new Uint8Array();
}

function toText(value: number | Uint8Array | undefined): string {
  return Buffer.from(toBytes(value)).toString('utf8');
}
