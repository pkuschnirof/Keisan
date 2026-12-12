import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  conformanceVerdict,
  countKinds,
  editRows,
  flattenTree,
  formatRatio,
  graphRows,
  grid,
  summariseModel,
} from '../src/viewModel.js';

const SHEET = {
  sheet: 'Summary',
  cells: [
    { cell: 'Summary!A1', reference: 'A1', source: 'net', isFormula: false, display: 'net', kind: 'text' },
    { cell: 'Summary!B1', reference: 'B1', source: '=SUM(X)', isFormula: true, display: '10', kind: 'number' },
    { cell: 'Summary!A2', reference: 'A2', source: 'count', isFormula: false, display: 'count', kind: 'text' },
    { cell: 'Summary!AA2', reference: 'AA2', source: '=1/0', isFormula: true, display: '#DIV/0!', kind: 'error' },
  ],
};

test('the model summary carries the density of the graph', () => {
  const summary = summariseModel({
    model: 'retail_forecast',
    scale: 6,
    generation: 1,
    sheets: 3,
    cells: 100,
    formulas: 57,
    names: 8,
    edges: 250,
    evaluated: 57,
    cycles: 0,
    cycleCells: 0,
    errors: 0,
  });
  assert.equal(summary.model, 'retail_forecast');
  assert.equal(summary.density, 2.5);
});

test('an empty response summarises to zeroes rather than throwing', () => {
  assert.deepEqual(summariseModel(null), {
    model: null,
    cells: 0,
    formulas: 0,
    edges: 0,
    cycles: 0,
    errors: 0,
    density: 0,
  });
});

test('a sheet becomes a grid with columns ordered by length then letters', () => {
  const laid = grid(SHEET);
  assert.deepEqual(laid.columns, ['A', 'B', 'AA']);
  assert.deepEqual(
    laid.rows.map((row) => row.row),
    [1, 2],
  );
  assert.equal(laid.rows[0].cells[0].reference, 'A1');
  assert.equal(laid.rows[0].cells[2], null, 'a column with no cell on this row is a hole');
  assert.equal(laid.rows[1].cells[2].display, '#DIV/0!');
});

test('an empty sheet lays out as nothing rather than throwing', () => {
  assert.deepEqual(grid(null), { columns: [], rows: [] });
  assert.deepEqual(grid({ cells: [] }), { columns: [], rows: [] });
});

test('the kinds of a sheet are counted, most common first', () => {
  assert.deepEqual(countKinds(SHEET), [
    { kind: 'text', count: 2 },
    { kind: 'error', count: 1 },
    { kind: 'number', count: 1 },
  ]);
});

test('the explain tree flattens to indented rows in reading order', () => {
  const rows = flattenTree({
    cell: 'S!C1',
    value: '3',
    kind: 'number',
    formula: '=A1+B1',
    reads: 2,
    from: [
      { cell: 'S!A1', value: '1', kind: 'number', literal: 1, reads: 0 },
      {
        cell: 'S!B1',
        value: '2',
        kind: 'number',
        formula: '=GENERATION()',
        volatile: true,
        reads: 0,
      },
    ],
  });
  assert.deepEqual(
    rows.map((row) => [row.cell, row.depth]),
    [
      ['S!C1', 0],
      ['S!A1', 1],
      ['S!B1', 1],
    ],
  );
  assert.equal(rows[1].detail, '1');
  assert.equal(rows[2].volatile, true);
  assert.deepEqual(flattenTree(null), []);
});

test('a cell already shown deeper in the tree is marked rather than followed', () => {
  const rows = flattenTree({
    cell: 'S!A1',
    value: '#CYCLE!',
    kind: 'error',
    cycle: 'S!A1',
    reads: 1,
    from: [{ cell: 'S!A1', value: '#CYCLE!', kind: 'error', revisited: true }],
  });
  assert.equal(rows[0].cycle, 'S!A1');
  assert.equal(rows[1].revisited, true);
});

test('the edit log reads newest first and formats the ratio', () => {
  const rows = editRows({
    edits: [
      { generation: 2, cell: 'S!A1', evaluated: 100, changed: 4, ratio: 25 },
      { generation: 3, cell: 'S!B1', evaluated: 100, changed: 0, ratio: null },
    ],
  });
  assert.deepEqual(
    rows.map((row) => [row.generation, row.ratioText]),
    [
      [3, '--'],
      [2, '25.00'],
    ],
  );
  assert.deepEqual(editRows(null), []);
  assert.equal(formatRatio(1.234), '1.23');
  assert.equal(formatRatio(null), '--');
});

test('the conformance verdict distinguishes an invalid order from a disagreement', () => {
  assert.deepEqual(conformanceVerdict(null), { state: 'unknown', detail: 'not run' });
  assert.equal(
    conformanceVerdict({ orders: 61, cells: 95, fingerprint: 'abc', divergences: [], invalid: [] }).state,
    'agreed',
  );
  assert.equal(
    conformanceVerdict({ orders: 61, divergences: [], invalid: [{ node: 'S!A1' }] }).state,
    'invalid',
  );
  const diverged = conformanceVerdict({
    orders: 61,
    divergences: [{ differences: [{ cell: 'S!A1', expected: 'n:1', actual: 'n:2' }] }],
    invalid: [],
  });
  assert.equal(diverged.state, 'diverged');
  assert.deepEqual(diverged.differences, [{ cell: 'S!A1', expected: 'n:1', actual: 'n:2' }]);
});

test('the graph rows carry each cell share of the widest in that column', () => {
  const payload = {
    widestFanIn: [
      { cell: 'S!B1', reads: 12, readBy: 1 },
      { cell: 'S!C1', reads: 3, readBy: 0 },
    ],
    widestFanOut: [{ cell: 'S!A1', reads: 0, readBy: 4 }],
  };
  assert.deepEqual(graphRows(payload, 'widestFanIn'), [
    { cell: 'S!B1', value: 12, share: 1 },
    { cell: 'S!C1', value: 3, share: 0.25 },
  ]);
  assert.deepEqual(graphRows(payload, 'widestFanOut'), [{ cell: 'S!A1', value: 4, share: 1 }]);
  assert.deepEqual(graphRows(null, 'widestFanIn'), []);
});
