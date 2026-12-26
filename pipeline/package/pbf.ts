/** The little of the Protocol Buffers format that OpenStreetMap files need. */

/** A number, or the bytes of a text, a message or packed numbers. */
export type Field = readonly [number: number, value: number | Uint8Array];

export class Reader {
  #at = 0;
  readonly #bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  get isAtEnd(): boolean {
    return this.#at >= this.#bytes.length;
  }

  varint(): number {
    let value = 0;
    let scale = 1;
    for (;;) {
      const byte = this.#bytes[this.#at++];
      if (byte === undefined) throw new Error('The file ends in the middle of a number');
      value += (byte & 127) * scale;
      if (byte < 128) return value;
      scale *= 128;
    }
  }

  /** Numbers that can be negative are stored as 0, -1, 1, -2, … */
  signed(): number {
    const value = this.varint();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  }

  bytes(length: number): Uint8Array {
    const end = this.#at + length;
    if (end > this.#bytes.length) throw new Error('The file ends in the middle of a field');
    const part = this.#bytes.subarray(this.#at, end);
    this.#at = end;
    return part;
  }
}

export function* readFields(message: Uint8Array): Generator<Field> {
  const reader = new Reader(message);
  while (!reader.isAtEnd) {
    const tag = reader.varint();
    const type = tag % 8;
    const number = Math.floor(tag / 8);
    if (type === 0) yield [number, reader.varint()];
    else if (type === 2) yield [number, reader.bytes(reader.varint())];
    else throw new Error(`Field ${number} has an unexpected type (${type})`);
  }
}

export function* readSigned(packed: Uint8Array): Generator<number> {
  const reader = new Reader(packed);
  while (!reader.isAtEnd) yield reader.signed();
}

export function* readVarints(packed: Uint8Array): Generator<number> {
  const reader = new Reader(packed);
  while (!reader.isAtEnd) yield reader.varint();
}

function pushVarint(out: number[], value: number): void {
  while (value >= 128) {
    out.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  out.push(value);
}

export function packVarints(values: Iterable<number>): Uint8Array {
  const out: number[] = [];
  for (const value of values) pushVarint(out, value);
  return Uint8Array.from(out);
}

export function packSigned(values: readonly number[]): Uint8Array {
  return packVarints(values.map((value) => (value < 0 ? -value * 2 - 1 : value * 2)));
}

export function writeFields(fields: readonly Field[]): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const [number, value] of fields) {
    if (typeof value === 'number') parts.push(packVarints([number * 8, value]));
    else parts.push(packVarints([number * 8 + 2, value.length]), value);
  }
  return Buffer.concat(parts);
}
