import { strFromU8 } from 'fflate';

export interface FeedFile {
  readonly name: string;
  readonly columns: readonly string[];
  readonly rows: number;
}

/** Lists the files of an unzipped GTFS feed with their columns and row counts. */
export function inspectFeed(files: Readonly<Record<string, Uint8Array>>): FeedFile[] {
  return Object.entries(files)
    .map(([name, bytes]) => {
      const headerEnd = bytes.indexOf(10);
      const header = strFromU8(headerEnd < 0 ? bytes : bytes.subarray(0, headerEnd));
      return {
        name,
        columns: header
          .replace(/^\uFEFF/, '')
          .trim()
          .split(',')
          .map((column) => column.replace(/^"|"$/g, '')),
        rows: Math.max(0, countLines(bytes) - 1),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Non-empty lines. A line break inside a quoted value would count as a row. */
function countLines(bytes: Uint8Array): number {
  let lines = 0;
  let hasContent = false;
  for (const byte of bytes) {
    if (byte === 10) {
      if (hasContent) lines++;
      hasContent = false;
    } else if (byte !== 13) {
      hasContent = true;
    }
  }
  return hasContent ? lines + 1 : lines;
}
