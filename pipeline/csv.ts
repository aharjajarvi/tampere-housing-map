/** Yields the records of a CSV text (RFC 4180 quoting), skipping empty lines. */
export function* parseCsv(text: string): Generator<string[]> {
  let position = text.startsWith('\uFEFF') ? 1 : 0;
  let record: string[] = [];
  while (position < text.length) {
    let value: string;
    if (text[position] === '"') {
      let end = text.indexOf('"', position + 1);
      while (end >= 0 && text[end + 1] === '"') end = text.indexOf('"', end + 2);
      if (end < 0) throw new Error('CSV: unterminated quoted value');
      value = text.slice(position + 1, end).replaceAll('""', '"');
      position = end + 1;
    } else {
      const start = position;
      while (position < text.length && !',\r\n'.includes(text.charAt(position))) position++;
      value = text.slice(start, position);
    }
    record.push(value);

    if (text[position] === ',') {
      position++;
      // A comma at the very end of the text is followed by one empty value.
      if (position < text.length) continue;
      record.push('');
    }
    if (text[position] === '\r') position++;
    if (text[position] === '\n') position++;
    else if (position < text.length) throw new Error(`CSV: unexpected text after "${value}"`);
    if (record.length > 1 || record[0] !== '') yield record;
    record = [];
  }
}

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
