/**
 * Addresses. A reference is `Sheet!A1` with each axis independently absolute or
 * relative; the sheet is optional and defaults to the one the formula lives on.
 * Everything downstream works on the parsed form, never on the text.
 */

import { AddressError } from './errors.js';

export const MAX_COLUMN = 16384;
export const MAX_ROW = 1048576;

const REFERENCE = /^(?:(?:'([^']+)'|([A-Za-z_][A-Za-z0-9_]*))!)?(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})$/;

/** `A` is 1. Column letters are base-26 with no zero digit, so `Z` to `AA` carries. */
export function columnToIndex(letters) {
  const upper = letters.toUpperCase();
  let index = 0;
  for (const character of upper) {
    const digit = character.charCodeAt(0) - 64;
    if (digit < 1 || digit > 26) throw new AddressError(`not a column: ${letters}`, { letters });
    index = index * 26 + digit;
  }
  if (index < 1 || index > MAX_COLUMN) {
    throw new AddressError(`column out of range: ${letters}`, { letters, max: MAX_COLUMN });
  }
  return index;
}

export function indexToColumn(index) {
  if (!Number.isSafeInteger(index) || index < 1 || index > MAX_COLUMN) {
    throw new AddressError(`column index out of range: ${index}`, { index, max: MAX_COLUMN });
  }
  let remaining = index;
  let letters = '';
  while (remaining > 0) {
    const digit = (remaining - 1) % 26;
    letters = String.fromCharCode(65 + digit) + letters;
    remaining = Math.floor((remaining - 1) / 26);
  }
  return letters;
}

export function cell(sheet, column, row, { columnAbsolute = false, rowAbsolute = false } = {}) {
  if (!Number.isSafeInteger(row) || row < 1 || row > MAX_ROW) {
    throw new AddressError(`row out of range: ${row}`, { row, max: MAX_ROW });
  }
  if (!Number.isSafeInteger(column) || column < 1 || column > MAX_COLUMN) {
    throw new AddressError(`column out of range: ${column}`, { column, max: MAX_COLUMN });
  }
  return Object.freeze({ sheet, column, row, columnAbsolute, rowAbsolute });
}

export function parseReference(text, defaultSheet = null) {
  const matched = REFERENCE.exec(String(text).trim());
  if (!matched) throw new AddressError(`not a reference: ${text}`, { text });
  const [, quoted, bare, columnDollar, letters, rowDollar, digits] = matched;
  const sheet = quoted ?? bare ?? defaultSheet;
  if (!sheet) throw new AddressError(`reference has no sheet: ${text}`, { text });
  return cell(sheet, columnToIndex(letters), Number(digits), {
    columnAbsolute: columnDollar === '$',
    rowAbsolute: rowDollar === '$',
  });
}

/** `Sheet!A1`, with the dollars the reference carried. Round-trips through `parseReference`. */
export function formatReference(address, { withSheet = true } = {}) {
  const column = `${address.columnAbsolute ? '$' : ''}${indexToColumn(address.column)}`;
  const row = `${address.rowAbsolute ? '$' : ''}${address.row}`;
  if (!withSheet) return `${column}${row}`;
  const needsQuotes = !/^[A-Za-z_][A-Za-z0-9_]*$/.test(address.sheet);
  const sheet = needsQuotes ? `'${address.sheet}'` : address.sheet;
  return `${sheet}!${column}${row}`;
}

/** The identity of a cell in the graph: sheet and position, without the dollars. */
export function cellKey(address) {
  return `${address.sheet}!${indexToColumn(address.column)}${address.row}`;
}

export function keyToAddress(key) {
  return parseReference(key);
}

export function sameCell(left, right) {
  return left.sheet === right.sheet && left.column === right.column && left.row === right.row;
}

export function range(from, to) {
  if (from.sheet !== to.sheet) {
    throw new AddressError('a range cannot span two sheets', { from: from.sheet, to: to.sheet });
  }
  return Object.freeze({
    sheet: from.sheet,
    left: Math.min(from.column, to.column),
    right: Math.max(from.column, to.column),
    top: Math.min(from.row, to.row),
    bottom: Math.max(from.row, to.row),
  });
}

export function rangeSize(span) {
  return (span.right - span.left + 1) * (span.bottom - span.top + 1);
}

/** Row-major, which is the order the aggregate functions see their arguments in. */
export function* rangeCells(span) {
  for (let row = span.top; row <= span.bottom; row += 1) {
    for (let column = span.left; column <= span.right; column += 1) {
      yield cell(span.sheet, column, row);
    }
  }
}

export function formatRange(span) {
  const from = cell(span.sheet, span.left, span.top);
  const to = cell(span.sheet, span.right, span.bottom);
  return `${formatReference(from)}:${formatReference(to, { withSheet: false })}`;
}

export function rangeContains(span, address) {
  return (
    span.sheet === address.sheet &&
    address.column >= span.left &&
    address.column <= span.right &&
    address.row >= span.top &&
    address.row <= span.bottom
  );
}

/** Sheet, then row, then column: the total order the deterministic walk uses. */
export function compareAddresses(left, right) {
  if (left.sheet !== right.sheet) return left.sheet < right.sheet ? -1 : 1;
  if (left.row !== right.row) return left.row - right.row;
  return left.column - right.column;
}
