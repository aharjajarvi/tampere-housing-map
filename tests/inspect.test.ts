// @vitest-environment node
import { strToU8 } from 'fflate';
import { expect, it } from 'vitest';
import { inspectFeed } from '../pipeline/transit/inspect';

it('lists files with columns and row counts', () => {
  const files = {
    'stops.txt': strToU8('\uFEFFstop_id,"stop_name"\r\n1,A\r\n2,B\r\n'),
    'agency.txt': strToU8('agency_id\nx'),
    'empty.txt': strToU8('a,b\n'),
  };
  expect(inspectFeed(files)).toEqual([
    { name: 'agency.txt', columns: ['agency_id'], rows: 1 },
    { name: 'empty.txt', columns: ['a', 'b'], rows: 0 },
    { name: 'stops.txt', columns: ['stop_id', 'stop_name'], rows: 2 },
  ]);
});
