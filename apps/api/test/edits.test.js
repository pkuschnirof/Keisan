import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyEdit, applyEdits } from '../src/edit/cellEdit.js';
import { evaluateWorkbook } from '../src/evaluate/evaluator.js';
import { WorkbookStore } from '../src/store/workbookStore.js';
import { displayOf, loadNamedModel, workbookOf } from './_fixture.js';

const MODEL = {
  Inputs: { A1: 'rate', B1: 0.1, A2: 'base', B2: 100 },
  Chain: {
    A1: '=Inputs!B2',
    A2: '=A1 * (1 + Inputs!B1)',
    A3: '=A2 * (1 + Inputs!B1)',
    B1: '=SUM(A1:A3)',
    C1: '=B1 / 3',
  },
  Aside: { A1: 5, A2: '=A1 * 2', A3: '=A2 + 1' },
};

function store() {
  return new WorkbookStore(workbookOf(MODEL));
}

test('an edit reports the cells that moved, not only that something did', () => {
  const held = store();
  const step = held.edit('Inputs!B1', 0.2);
  assert.equal(step.cell, 'Inputs!B1');
  assert.equal(step.from, 0.1);
  assert.equal(step.to, 0.2);
  assert.deepEqual(
    step.changed.map((entry) => entry.cell),
    ['Chain!A2', 'Chain!A3', 'Chain!B1', 'Chain!C1', 'Inputs!B1'],
  );
  assert.equal(displayOf(held.result, held.workbook, 'Chain!A2'), '120');
});

test('a cell no part of the model reads changes only itself', () => {
  const held = store();
  const step = held.edit('Aside!A1', 50);
  assert.deepEqual(
    step.changed.map((entry) => entry.cell),
    ['Aside!A1', 'Aside!A2', 'Aside!A3'],
  );
  assert.equal(displayOf(held.result, held.workbook, 'Chain!C1'), '110.333333', 'the rest held still');
});

test('the two figures an edit costs are reported apart from each other', () => {
  const held = store();
  const step = held.edit('Aside!A1', 51);
  assert.equal(step.evaluated, held.result.counters.evaluated);
  assert.ok(step.evaluated > step.changed.length, 'a pass evaluates more than an edit moves');
  assert.equal(step.ratio, step.evaluated / step.changed.length);
});

test('an edit that changes nothing reports no changed cells', () => {
  const held = store();
  const step = held.edit('Inputs!B1', 0.1);
  assert.deepEqual(step.changed, []);
  assert.equal(step.ratio, null);
});

test('replacing a literal with a formula rewires the graph', () => {
  const held = store();
  const before = held.result.graph.readers('Inputs!B2').length;
  held.edit('Inputs!B2', '=Aside!A3 * 10');
  assert.equal(displayOf(held.result, held.workbook, 'Inputs!B2'), '110');
  assert.equal(displayOf(held.result, held.workbook, 'Chain!A1'), '110');
  assert.deepEqual(held.result.provenance.get('Inputs!B2').reads, ['Aside!A3']);
  assert.equal(held.result.graph.readers('Inputs!B2').length, before);
});

test('an edit that creates a circular reference reports it rather than hanging', () => {
  const held = store();
  held.edit('Inputs!B2', '=Chain!C1');
  assert.equal(held.result.cycles.length, 1);
  assert.equal(displayOf(held.result, held.workbook, 'Chain!A1'), '#CYCLE!');
  assert.equal(displayOf(held.result, held.workbook, 'Aside!A3'), '11', 'the rest still evaluates');
});

test('an edit that breaks a circular reference clears it', () => {
  const held = store();
  held.edit('Inputs!B2', '=Chain!C1');
  assert.equal(held.result.cycles.length, 1);
  held.edit('Inputs!B2', 100);
  assert.equal(held.result.cycles.length, 0);
  assert.equal(displayOf(held.result, held.workbook, 'Chain!C1'), '110.333333');
});

test('an edit whose formula does not parse leaves the model as it was', () => {
  const held = store();
  const before = displayOf(held.result, held.workbook, 'Chain!C1');
  assert.throws(() => held.edit('Inputs!B1', '=1 +'), /formula_syntax|expected a value/);
  assert.equal(displayOf(held.result, held.workbook, 'Chain!C1'), before);
});

test('an edit on a sheet that does not exist is refused', () => {
  const held = store();
  assert.throws(
    () => held.edit('Ghost!A1', 1),
    (error) => {
      assert.equal(error.code, 'unknown_sheet');
      return true;
    },
  );
});

test('a sequence of edits is measured against the state the one before left', () => {
  const workbook = workbookOf(MODEL);
  const applied = applyEdits(workbook, [
    { cell: 'Inputs!B1', source: 0.15 },
    { cell: 'Inputs!B2', source: 200 },
    { cell: 'Aside!A1', source: 7 },
  ]);
  assert.equal(applied.applied.length, 3);
  assert.equal(applied.totals.edits, 3);
  assert.ok(applied.totals.evaluated > 0);
  assert.deepEqual(applied.applied[2].changedCells, ['Aside!A1', 'Aside!A2', 'Aside!A3']);
});

test('each pass takes the generation it was given, and the history records them', () => {
  const held = store();
  assert.equal(held.generation, 1);
  held.edit('Aside!A1', 6);
  held.edit('Aside!A1', 7);
  assert.equal(held.generation, 3);
  assert.deepEqual(
    held.history.map((entry) => [entry.generation, entry.cell]),
    [
      [2, 'Aside!A1'],
      [3, 'Aside!A1'],
    ],
  );
  const after = held.recompute();
  assert.equal(held.generation, 4);
  assert.equal(after.counters.evaluated, held.result.counters.evaluated);
});

test('an edit to a shipped model moves the figures it should and nothing else', () => {
  const workbook = loadNamedModel('retail-forecast');
  const first = evaluateWorkbook(workbook, { generation: 1 });
  assert.equal(displayOf(first, workbook, 'Summary!B5'), '12');

  const step = applyEdit(workbook, first.values, 'Assumptions!B3', 30, { generation: 2 });
  const moved = new Set(step.changed.map((entry) => entry.cell));
  assert.equal(moved.has('Summary!B1'), true, 'net revenue follows the price');
  assert.equal(moved.has('Summary!B5'), false, 'the count of months does not');
  assert.equal(moved.has('Forecast!B13'), false, 'nor do the unit counts');
  assert.equal(moved.has('Forecast!C13'), true, 'but the gross figures do');
});
