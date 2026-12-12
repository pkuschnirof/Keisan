import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cell,
  cellKey,
  columnToIndex,
  compareAddresses,
  formatRange,
  formatReference,
  indexToColumn,
  parseReference,
  range,
  rangeCells,
  rangeContains,
  rangeSize,
} from '../src/address.js';

test('column letters are base-26 with no zero digit', () => {
  assert.equal(columnToIndex('A'), 1);
  assert.equal(columnToIndex('Z'), 26);
  assert.equal(columnToIndex('AA'), 27);
  assert.equal(columnToIndex('AZ'), 52);
  assert.equal(columnToIndex('BA'), 53);
  assert.equal(indexToColumn(1), 'A');
  assert.equal(indexToColumn(26), 'Z');
  assert.equal(indexToColumn(27), 'AA');
  assert.equal(indexToColumn(703), 'AAA');
});

test('every column index round-trips through its letters', () => {
  for (const index of [1, 2, 25, 26, 27, 28, 52, 53, 701, 702, 703, 16384]) {
    assert.equal(columnToIndex(indexToColumn(index)), index, `index ${index}`);
  }
});

test('a reference keeps which axes were absolute', () => {
  const plain = parseReference('Sales!B7');
  assert.deepEqual(
    [plain.sheet, plain.column, plain.row, plain.columnAbsolute, plain.rowAbsolute],
    ['Sales', 2, 7, false, false],
  );
  const pinned = parseReference('Sales!$B$7');
  assert.equal(pinned.columnAbsolute, true);
  assert.equal(pinned.rowAbsolute, true);
  const mixed = parseReference('Sales!$B7');
  assert.equal(mixed.columnAbsolute, true);
  assert.equal(mixed.rowAbsolute, false);
});

test('a reference round-trips through its text, dollars included', () => {
  for (const text of ['Sales!B7', 'Sales!$B7', 'Sales!B$7', 'Sales!$B$7', "'Second quarter'!AA1024"]) {
    assert.equal(formatReference(parseReference(text)), text, text);
  }
});

test('the key of a cell drops the dollars, because position is the identity', () => {
  assert.equal(cellKey(parseReference('Sales!$B$7')), 'Sales!B7');
  assert.equal(cellKey(parseReference('Sales!B7')), 'Sales!B7');
});

test('a reference with no sheet takes the one it was read on', () => {
  assert.equal(formatReference(parseReference('C3', 'Forecast')), 'Forecast!C3');
  assert.throws(() => parseReference('C3'), /reference has no sheet/);
});

test('a sheet name that needs quoting gets them back', () => {
  const address = cell('Second quarter', 1, 1);
  assert.equal(formatReference(address), "'Second quarter'!A1");
  assert.equal(formatReference(parseReference("'Second quarter'!A1")), "'Second quarter'!A1");
});

test('what is not a reference is refused', () => {
  for (const bad of ['', 'Sales!', '!A1', 'Sales!1A', 'Sales!A0', 'Sales!AAAA1', '7']) {
    assert.throws(() => parseReference(bad, 'S'), /not a reference|row out of range|column out of range/, bad);
  }
});

test('a range is normalised whichever corner it was written from', () => {
  const forward = range(parseReference('S!B2'), parseReference('S!D5'));
  const backward = range(parseReference('S!D5'), parseReference('S!B2'));
  assert.deepEqual(forward, backward);
  assert.equal(formatRange(forward), 'S!B2:D5');
  assert.equal(rangeSize(forward), 12);
});

test('a range cannot span two sheets', () => {
  assert.throws(
    () => range(parseReference('S!A1'), parseReference('T!A2')),
    /cannot span two sheets/,
  );
});

test('a range yields its cells row-major, which is the order aggregates read', () => {
  const span = range(parseReference('S!A1'), parseReference('S!B2'));
  assert.deepEqual([...rangeCells(span)].map(cellKey), ['S!A1', 'S!B1', 'S!A2', 'S!B2']);
});

test('containment is tested on the sheet as well as the box', () => {
  const span = range(parseReference('S!B2'), parseReference('S!D5'));
  assert.equal(rangeContains(span, parseReference('S!C3')), true);
  assert.equal(rangeContains(span, parseReference('S!A3')), false);
  assert.equal(rangeContains(span, parseReference('T!C3')), false);
});

test('addresses order by sheet, then row, then column', () => {
  const keys = ['S!B1', 'S!A2', 'S!A1', 'R!Z9'].map((key) => parseReference(key));
  assert.deepEqual(
    [...keys].sort(compareAddresses).map(cellKey),
    ['R!Z9', 'S!A1', 'S!B1', 'S!A2'],
  );
});
