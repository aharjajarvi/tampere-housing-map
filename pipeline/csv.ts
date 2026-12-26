import { parseCsv } from '../src/csv';

/** Yields the named columns of each data row, in the order asked for. */
export function* readColumns<const C extends readonly string[]>(
  text: string,
  columns: C,
): Generator<{ [K in keyof C]: string }> {
  const records = parseCsv(text);
  const header = records.next().value as string[] | undefined;
  const indexes = columns.map((column) => {
    const index = header?.indexOf(column) ?? -1;
    if (index < 0) throw new Error(`CSV: column "${column}" is missing`);
    return index;
  });
  for (const record of records) {
    yield indexes.map((index) => record[index] ?? '') as { [K in keyof C]: string };
  }
}
