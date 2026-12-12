import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/http/server.js';
import { WorkbookStore } from '../src/store/workbookStore.js';
import { loadNamedModel } from './_fixture.js';

let app;
let base;

before(async () => {
  app = createApp(new WorkbookStore(loadNamedModel('retail-forecast')));
  await new Promise((resolve) => app.server.listen(0, resolve));
  base = `http://localhost:${app.server.address().port}`;
});

after(() => {
  app.server.close();
});

async function getJson(path) {
  const response = await fetch(`${base}${path}`);
  return { status: response.status, body: await response.json() };
}

async function postJson(path, body) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('health and model report what the instance is running', async () => {
  const health = await getJson('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.model, 'retail_forecast');
  assert.equal(health.body.scale, 6);

  const model = await getJson('/api/model');
  assert.equal(model.body.cells, 95);
  assert.equal(model.body.formulas, 57);
  assert.equal(model.body.edges, 197);
  assert.equal(model.body.cycles, 0);
  assert.equal(model.body.errors, 0);
});

test('the function table and the declared names are served', async () => {
  const functions = await getJson('/api/functions');
  assert.ok(functions.body.functions.some((entry) => entry.name === 'SUM'));
  assert.deepEqual(functions.body.volatile, ['GENERATION']);

  const names = await getJson('/api/names');
  assert.equal(names.body.names.length, 8);
  assert.ok(names.body.names.some((entry) => entry.name === 'NetColumn' && entry.kind === 'range'));
});

test('a sheet reports its cells with the source and what each displays', async () => {
  const sheets = await getJson('/api/sheets');
  assert.deepEqual(
    sheets.body.sheets.map((entry) => entry.sheet),
    ['Assumptions', 'Forecast', 'Summary'],
  );

  const summary = await getJson('/api/sheets/Summary');
  const net = summary.body.cells.find((cell) => cell.cell === 'Summary!B1');
  assert.equal(net.source, '=SUM(NetColumn)');
  assert.equal(net.isFormula, true);
  assert.equal(net.display, '413172.9');
});

test('a cell reports what it reads and what reads it', async () => {
  const { body } = await getJson('/api/cells/Summary!B1');
  assert.equal(body.source, '=SUM(NetColumn)');
  assert.equal(body.value.kind, 'number');
  assert.equal(body.reads.length, 12);
  assert.deepEqual(body.readBy, ['Summary!B4', 'Summary!B6', 'Summary!B7']);
  assert.equal(body.volatile, false);
});

test('explain returns the chain and the reach of a cell', async () => {
  const { body } = await getJson('/api/cells/Summary!B7/explain?depth=2');
  assert.equal(body.tree.cell, 'Summary!B7');
  assert.equal(body.tree.formula, '=ROUND(B4 / B1, 4)');
  assert.equal(body.tree.from.length, 2);
  assert.ok(body.upstream.length > 20);
  assert.deepEqual(body.affected, []);
});

test('a cell that is not in the model answers 404 with a code', async () => {
  const { status, body } = await getJson('/api/cells/Summary!Z99');
  assert.equal(status, 404);
  assert.equal(body.error, 'unknown_cell');
});

test('an edit answers with both figures and the cells that moved', async () => {
  const { status, body } = await postJson('/api/cells/Assumptions!B2', { source: 0.05 });
  assert.equal(status, 200);
  assert.equal(body.from, 0.035);
  assert.equal(body.to, 0.05);
  assert.equal(body.generation, 2);
  assert.ok(body.evaluated > body.changed);
  assert.ok(body.changedCells.some((entry) => entry.cell === 'Summary!B1'));

  const after = await getJson('/api/cells/Summary!B1');
  assert.notEqual(after.body.display, '413172.9');

  const edits = await getJson('/api/edits');
  assert.equal(edits.body.edits.length, 1);
  assert.equal(edits.body.edits[0].cell, 'Assumptions!B2');
});

test('an edit whose formula does not parse answers 422 and leaves the model alone', async () => {
  const before = await getJson('/api/cells/Summary!B1');
  const refused = await postJson('/api/cells/Assumptions!B2', { source: '=1 +' });
  assert.equal(refused.status, 422);
  assert.equal(refused.body.error, 'formula_syntax');
  const after = await getJson('/api/cells/Summary!B1');
  assert.equal(after.body.display, before.body.display);
});

test('an edit with no source is refused', async () => {
  const { status, body } = await postJson('/api/cells/Assumptions!B2', { value: 1 });
  assert.equal(status, 422);
  assert.equal(body.error, 'model_invalid');
});

test('a recompute advances the generation, which a volatile cell reads', async () => {
  const before = await getJson('/api/cells/Summary!B8');
  const recomputed = await postJson('/api/recompute', {});
  assert.equal(recomputed.status, 200);
  const after = await getJson('/api/cells/Summary!B8');
  assert.notEqual(after.body.display, before.body.display);
  assert.match(after.body.display, /^retail_forecast pass \d+$/);
});

test('the conformance endpoint evaluates the model under many orders', async () => {
  const { body } = await getJson('/api/conformance?orders=60&seed=3');
  assert.equal(body.orders, 61);
  assert.deepEqual(body.divergences, []);
  assert.deepEqual(body.invalid, []);
  assert.match(body.fingerprint, /^[0-9a-f]{16}$/);
});

test('the graph endpoint reports where an edit costs most', async () => {
  const { body } = await getJson('/api/graph?limit=5');
  assert.equal(body.nodes, 95);
  assert.equal(body.widestFanIn.length, 5);
  assert.equal(body.widestFanOut.length, 5);
  assert.ok(body.widestFanIn[0].reads >= body.widestFanIn[4].reads);
});

test('an unknown path answers 404 rather than the nearest match', async () => {
  const { status, body } = await getJson('/api/invented');
  assert.equal(status, 404);
  assert.equal(body.error, 'not_found');
});
