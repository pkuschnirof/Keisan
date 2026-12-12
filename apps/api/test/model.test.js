import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadModel } from '../src/model/load.js';
import { evaluateWorkbook } from '../src/evaluate/evaluator.js';
import { displayOf, loadNamedModel, workbookOf } from './_fixture.js';

test('the shipped models load with every cell translated', () => {
  const forecast = loadNamedModel('retail-forecast');
  assert.deepEqual(forecast.size(), { sheets: 3, cells: 95, formulas: 57, names: 8 });
  assert.equal(forecast.scale, 6);

  const capacity = loadNamedModel('capacity-plan');
  assert.deepEqual(capacity.size(), { sheets: 3, cells: 106, formulas: 58, names: 6 });
  assert.equal(capacity.scale, 4, 'a model declares the scale it needs');
});

test('the two shipped models run on the same engine and reach their own figures', () => {
  const forecast = loadNamedModel('retail-forecast');
  const first = evaluateWorkbook(forecast, { generation: 1 });
  assert.equal(displayOf(first, forecast, 'Summary!B5'), '12');
  assert.equal(displayOf(first, forecast, 'Summary!B8'), 'retail_forecast pass 1');

  const capacity = loadNamedModel('capacity-plan');
  const second = evaluateWorkbook(capacity, { generation: 1 });
  assert.equal(displayOf(second, capacity, 'Shifts!F10'), 'short');
  assert.equal(displayOf(second, capacity, 'Plan!B10'), 'plan capacity_plan at headcount 26');
});

test('a literal keeps its exact digits through the load', () => {
  const workbook = workbookOf({ S: { A1: 0.035, A2: 24.5, A3: -0.0001, A4: 'text', A5: true } });
  const result = evaluateWorkbook(workbook);
  assert.equal(displayOf(result, workbook, 'S!A1'), '0.035');
  assert.equal(displayOf(result, workbook, 'S!A2'), '24.5');
  assert.equal(displayOf(result, workbook, 'S!A3'), '-0.0001');
  assert.equal(displayOf(result, workbook, 'S!A4'), 'text');
  assert.equal(displayOf(result, workbook, 'S!A5'), 'TRUE');
});

test('a cell with a formula that does not parse fails the load, naming the cell', () => {
  assert.throws(
    () => workbookOf({ S: { A1: '=1 +' } }),
    (error) => {
      assert.equal(error.code, 'model_invalid');
      assert.equal(error.detail.cell, 'S!A1');
      assert.match(error.message, /does not translate/);
      return true;
    },
  );
});

test('a key that is not a cell fails the load', () => {
  assert.throws(() => workbookOf({ S: { 'not a cell': 1 } }), /has a key that is not a cell/);
});

test('a cell of one sheet cannot be addressed on another', () => {
  assert.throws(
    () => loadModel({ name: 'probe', scale: 2, sheets: { S: { cells: { 'T!A1': 1 } } } }),
    /cannot be addressed on/,
  );
});

test('a model with no sheets, no name or a bad scale does not load', () => {
  assert.throws(() => loadModel({ name: 'probe', scale: 2, sheets: {} }), /declares no sheets/);
  assert.throws(() => loadModel({ scale: 2, sheets: { S: { cells: {} } } }), /model name must match/);
  assert.throws(
    () => loadModel({ name: 'probe', scale: 99, sheets: { S: { cells: {} } } }),
    /scale must be an integer/,
  );
  assert.throws(() => loadModel(null), /model must be an object/);
  assert.throws(() => loadModel({ name: 'probe', sheets: { S: {} } }), /needs a cells object/);
});

test('a declared name resolves to one cell or one range, and nothing else', () => {
  const workbook = workbookOf(
    { S: { A1: 1, A2: 2, A3: 3 } },
    { names: { One: 'S!A1', All: 'S!A1:A3' } },
  );
  assert.equal(workbook.resolveName('One').kind, 'cell');
  assert.equal(workbook.resolveName('All').kind, 'range');
  assert.equal(workbook.resolveName('Missing'), null);
  assert.deepEqual(
    workbook.nameList().map((entry) => entry.name),
    ['All', 'One'],
  );
});

test('a name pointing at a sheet that does not exist fails the load', () => {
  assert.throws(
    () => workbookOf({ S: { A1: 1 } }, { names: { Bad: 'Ghost!A1' } }),
    /does not resolve/,
  );
  assert.throws(
    () => workbookOf({ S: { A1: 1 } }, { names: { Bad: 'S!A1:B2:C3' } }),
    /does not resolve/,
  );
});

test('a formula reading a name that was never declared is a NAME error, not a load failure', () => {
  const workbook = workbookOf({ S: { A1: '=Undeclared + 1' } });
  const result = evaluateWorkbook(workbook);
  assert.equal(displayOf(result, workbook, 'S!A1'), '#NAME?');
});

test('a formula reading a sheet that does not exist is a REF error', () => {
  const workbook = workbookOf({ S: { A1: '=Ghost!A1' } });
  const result = evaluateWorkbook(workbook);
  assert.equal(displayOf(result, workbook, 'S!A1'), '#REF!');
});

test('a cell nobody wrote reads as blank, and blank is zero in arithmetic', () => {
  const workbook = workbookOf({ S: { A1: '=Z50 + 5', A2: '=ISBLANK(Z50)' } });
  const result = evaluateWorkbook(workbook);
  assert.equal(displayOf(result, workbook, 'S!A1'), '5');
  assert.equal(displayOf(result, workbook, 'S!A2'), 'TRUE');
});
