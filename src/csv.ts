/** Yields the records of a CSV text (RFC 4180 quoting), skipping empty lines. */
export function* parseCsv(text: string, delimiter = ','): Generator<string[]> {
  const ends = `${delimiter}\r\n`;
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
      while (position < text.length && !ends.includes(text.charAt(position))) position++;
      value = text.slice(start, position);
    }
    record.push(value);

    if (text[position] === delimiter) {
      position++;
      // A delimiter at the very end of the text is followed by one empty value.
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

/** Writes CSV with line ends as spreadsheets expect them. */
export function formatCsv(records: readonly (readonly string[])[], delimiter = ','): string {
  const needsQuotes = new RegExp(`["\\r\\n${delimiter}]`);
  const value = (text: string) =>
    needsQuotes.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  return records.map((record) => `${record.map(value).join(delimiter)}\r\n`).join('');
}
