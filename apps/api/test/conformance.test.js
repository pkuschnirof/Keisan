import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canonicalValues, evaluateInEveryOrder, fingerprint } from '../src/evaluate/conformance.js';
import { evaluateWorkbook } from '../src/evaluate/evaluator.js';
import { generateWorkbook } from '../src/generator/model.js';
import { loadNamedModel, workbookOf } from './_fixture.js';

const BRANCHES = {
  S: {
    A1: 1.5,
    B1: 2.25,
    C1: '=A1 / 3',
    A2: '=A1 * B1',
    B2: '=SUM(A1:C1)',
    C2: '=IF(A2 > 3, B2, A2)',
    A3: '=ROUND(C2 / 7, 4)',
    B3: '=A3 & " done"',
    C3: '=MAX(A1:C2)',
  },
  T: {
    A1: '=S!A3 + S!C3',
    B1: '=AVERAGE(S!A1:C1)',
    C1: '=IFERROR(A1 / B1, 0)',
  },
};

test('the value set of a model does not depend on which valid order was taken', () => {
  const workbook = workbookOf(BRANCHES);
  const report = evaluateInEveryOrder(workbook, { orders: 500, seed: 20261212 });
  assert.equal(report.orders, 501);
  assert.deepEqual(report.invalid, []);
  assert.deepEqual(report.divergences, []);
  assert.match(report.fingerprint, /^[0-9a-f]{16}$/);
});

test('both shipped models agree across orders', () => {
  for (const name of ['retail-forecast', 'capacity-plan']) {
    const report = evaluateInEveryOrder(loadNamedModel(name), { orders: 120, seed: 7 });
    assert.deepEqual(report.divergences, [], `${name} disagreed`);
    assert.deepEqual(report.invalid, [], `${name} produced an order that was not valid`);
    assert.ok(report.cells > 90);
  }
});

test('a generated model with a circular reference still agrees across orders', () => {
  const workbook = generateWorkbook({
    name: 'generated',
    seed: 99,
    sheets: 3,
    rows: 20,
    columns: 6,
    cycles: 2,
  });
  const report = evaluateInEveryOrder(workbook, { orders: 60, seed: 3 });
  assert.equal(report.cycles.length, 2);
  assert.deepEqual(report.divergences, []);
  assert.ok(report.counters.cycleCells > 0);
});

test('the canonical value set is the comparison, and it is stable across passes', () => {
  const workbook = workbookOf(BRANCHES);
  const first = evaluateWorkbook(workbook, { generation: 1 });
  const second = evaluateWorkbook(workbook, { generation: 1 });
  assert.equal(
    canonicalValues(first.values, workbook.scale),
    canonicalValues(second.values, workbook.scale),
  );
});

test('a volatile function moves the value set between passes, and only it', () => {
  const workbook = workbookOf({ ...BRANCHES, U: { A1: '=GENERATION()', B1: '=A1 + 1' } });
  const first = canonicalValues(evaluateWorkbook(workbook, { generation: 1 }).values, workbook.scale);
  const second = canonicalValues(evaluateWorkbook(workbook, { generation: 2 }).values, workbook.scale);
  assert.notEqual(first, second);

  const differing = first
    .split('\n')
    .map((line, index) => [line, second.split('\n')[index]])
    .filter(([a, b]) => a !== b)
    .map(([a]) => a.split('=')[0]);
  assert.deepEqual(differing, ['U!A1', 'U!B1'], 'only the volatile cell and what reads it move');
});

test('a pass within one generation is reproducible whatever order it took', () => {
  const workbook = workbookOf({ U: { A1: '=GENERATION()', B1: '=A1 * 3', C1: '=B1 + A1' } });
  const report = evaluateInEveryOrder(workbook, { orders: 100, seed: 11, generation: 5 });
  assert.deepEqual(report.divergences, []);
});

test('the fingerprint changes when a value changes and not otherwise', () => {
  const workbook = workbookOf(BRANCHES);
  const before = evaluateInEveryOrder(workbook, { orders: 4, seed: 1 }).fingerprint;
  const same = evaluateInEveryOrder(workbook, { orders: 4, seed: 2 }).fingerprint;
  assert.equal(before, same, 'a different seed is a different order, not a different model');

  const edited = workbookOf({ ...BRANCHES, S: { ...BRANCHES.S, A1: 1.6 } });
  const after = evaluateInEveryOrder(edited, { orders: 4, seed: 1 }).fingerprint;
  assert.notEqual(before, after);
  assert.notEqual(fingerprint('a'), fingerprint('b'));
});

test('a model of one thousand cells agrees over sixty orders', () => {
  const workbook = generateWorkbook({
    name: 'wide',
    seed: 20261212,
    sheets: 4,
    rows: 40,
    columns: 6,
    cycles: 0,
  });
  const report = evaluateInEveryOrder(workbook, { orders: 60, seed: 5 });
  assert.ok(report.cells > 950, `only ${report.cells} cells`);
  assert.ok(report.counters.edges > 2000);
  assert.deepEqual(report.divergences, []);
});
