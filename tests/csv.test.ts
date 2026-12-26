import { expect, it } from 'vitest';
import { readColumns } from '../pipeline/csv';
import { formatCsv, parseCsv } from '../src/csv';

it('handles quotes, line breaks in values, CRLF, a BOM and empty values', () => {
  const text = '\uFEFFa,b,c\r\n"x, ""y""","1\n2",\r\n\r\n,"",z';
  expect([...parseCsv(text)]).toEqual([
    ['a', 'b', 'c'],
    ['x, "y"', '1\n2', ''],
    ['', '', 'z'],
  ]);
  expect([...parseCsv('a,')]).toEqual([['a', '']]);
});

it('picks columns by name and rejects missing ones', () => {
  expect([...readColumns('a,b\n1,2\n3,4\n', ['b', 'a'])]).toEqual([
    ['2', '1'],
    ['4', '3'],
  ]);
  expect(() => [...readColumns('a\n1\n', ['b'])]).toThrow(/"b" is missing/);
});

it('rejects malformed quoting', () => {
  expect(() => [...parseCsv('"abc')]).toThrow(/unterminated/);
  expect(() => [...parseCsv('"a"b,c')]).toThrow(/unexpected/);
});

it('reads back what it writes, with either delimiter', () => {
  const records = [
    ['a;b', 'c,d', 'say "x"'],
    ['', 'two\nlines', 'z'],
  ];
  for (const delimiter of [',', ';'])
    expect([...parseCsv(formatCsv(records, delimiter), delimiter)]).toEqual(records);
  expect(formatCsv([['a,b', 'c']], ';')).toBe('a,b;c\r\n');
});
