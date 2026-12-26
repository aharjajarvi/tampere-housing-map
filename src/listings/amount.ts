/**
 * Reads an amount typed by the user, as in "1 234,50" or "1234.5". Null for anything else, also
 * for "99.000": it is 99 in one country and 99 000 in another.
 */
export function readAmount(text: string): number | null {
  const plain = text.replace(/\s/g, '');
  return /^\d+([.,]\d{1,2})?$/.test(plain) ? Number(plain.replace(',', '.')) : null;
}
