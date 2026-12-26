import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clipMap, readBlobs, writeBlob } from '../pipeline/package/clip';
import {
  packSigned,
  packVarints,
  readFields,
  readSigned,
  readVarints,
  writeFields,
  type Field,
} from '../pipeline/package/pbf';

const steps = (values: number[]) =>
  packSigned(values.map((value, i) => value - (values[i - 1] ?? 0)));
const texts = ['', 'type', 'multipolygon', 'route', 'name', 'Tampere'];
const strings: Field = [
  1,
  writeFields(texts.map((text) => [1, Buffer.from(text)] satisfies Field)),
];
const degrees = (value: number) => Math.round(value * 1e7);

/** Nodes 1 and 2 are inside; 3 to 6 are not. */
const nodes = writeFields([
  [1, steps([1, 2, 3, 4, 5, 13_000_000_000])],
  [8, steps([61.5, 61.6, 62, 63, 64, 65].map(degrees))],
  [9, steps([23.7, 23.8, 23.9, 24, 25, -26].map(degrees))],
  [10, packVarints([0, 4, 5, 0, 4, 5, 0, 0, 0, 0])],
]);
const way = (id: number, nodeIds: number[]): Field => [
  3,
  writeFields([
    [1, id],
    [8, steps(nodeIds)],
  ]),
];
const relation = (id: number, type: number, wayIds: number[]): Field => [
  4,
  writeFields([
    [1, id],
    [2, packVarints([1])],
    [3, packVarints([type])],
    [9, steps(wayIds)],
    [10, packVarints(wayIds.map(() => 1))],
  ]),
];
const block = (...items: Field[]) => writeFields([strings, [2, writeFields(items)]]);

describe('clipMap', () => {
  let folder = '';
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'clip-'));
  });
  afterEach(() => rm(folder, { recursive: true }));

  it('keeps ways and areas that touch the region whole, and nothing else', async () => {
    const [from, to] = [join(folder, 'from.pbf'), join(folder, 'to.pbf')];
    const file = await open(from, 'w');
    await writeBlob(file, { type: 'OSMHeader', data: Buffer.from('header') });
    await writeBlob(file, { type: 'OSMData', data: block([2, nodes]) });
    await writeBlob(file, {
      type: 'OSMData',
      data: block(way(10, [2, 3]), way(11, [4, 13_000_000_000]), way(12, [4, 5])),
    });
    await writeBlob(file, {
      type: 'OSMData',
      data: block(relation(20, 2, [10, 11]), relation(21, 3, [10, 12]), relation(22, 2, [12])),
    });
    await file.close();

    await clipMap(from, to, [23, 61, 24.5, 61.9]);

    const ids: Record<number, number[]> = { 2: [], 3: [], 4: [] };
    const places: number[][] = [];
    let tags: number[] = [];
    let header = '';
    for await (const { type, data } of readBlobs(to)) {
      if (type === 'OSMHeader') {
        header = Buffer.from(data).toString();
        continue;
      }
      for (const [number, group] of readFields(data)) {
        if (number !== 2) continue;
        for (const [kind, item] of readFields(group as Uint8Array)) {
          const fields = new Map(readFields(item as Uint8Array));
          if (kind !== 2) {
            ids[kind]?.push(fields.get(1) as number);
            continue;
          }
          const add = (field: number) => {
            let sum = 0;
            return Array.from(readSigned(fields.get(field) as Uint8Array), (step) => (sum += step));
          };
          ids[2]?.push(...add(1));
          places.push(add(8), add(9));
          tags = [...readVarints(fields.get(10) as Uint8Array)];
        }
      }
    }
    expect(header).toBe('header');
    // Way 11 is of the outline of area 20; route 21 does not bring way 12 with it.
    expect(ids).toEqual({ 2: [1, 2, 3, 4, 13_000_000_000], 3: [10, 11], 4: [20, 21] });
    expect(places).toEqual([
      [61.5, 61.6, 62, 63, 65].map(degrees),
      [23.7, 23.8, 23.9, 24, -26].map(degrees),
    ]);
    expect(tags).toEqual([0, 4, 5, 0, 4, 5, 0, 0, 0]);
  });
});
