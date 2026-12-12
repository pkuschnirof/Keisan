import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildGraph, components } from '../src/graph/graph.js';
import { canonicalOrder, generator, isValidOrder, shuffledOrder } from '../src/graph/order.js';
import { dependenciesOf } from '../src/graph/dependencies.js';
import { evaluateWorkbook } from '../src/evaluate/evaluator.js';
import { affected, upstream } from '../src/evaluate/provenance.js';
import { displayOf, workbookOf } from './_fixture.js';

const CHAIN = {
  S: {
    A1: 1,
    A2: '=A1 + 1',
    A3: '=A2 + 1',
    A4: '=A3 + 1',
    B1: '=SUM(A1:A4)',
    C1: '=B1 * 2',
  },
};

test('a range contributes every cell inside it, blank or not', () => {
  const workbook = workbookOf(CHAIN);
  const cell = workbook.cell('S!B1');
  const found = dependenciesOf(cell.ast, workbook);
  assert.deepEqual(found.keys, ['S!A1', 'S!A2', 'S!A3', 'S!A4']);
  assert.equal(found.spans.length, 1);
  assert.equal(found.volatile, false);
});

test('a declared range name contributes its cells too', () => {
  const workbook = workbookOf(
    { S: { A1: 1, A2: 2, B1: '=SUM(Block)' } },
    { names: { Block: 'S!A1:A2' } },
  );
  const found = dependenciesOf(workbook.cell('S!B1').ast, workbook);
  assert.deepEqual(found.keys, ['S!A1', 'S!A2']);
});

test('a call to a volatile function marks the formula, with no incoming edge', () => {
  const workbook = workbookOf({ S: { A1: '=GENERATION()' } });
  const found = dependenciesOf(workbook.cell('S!A1').ast, workbook);
  assert.equal(found.volatile, true);
  assert.deepEqual(found.keys, []);
});

test('an edge points the way a change travels, and readers come back row-major', () => {
  const { graph } = buildGraph(workbookOf(CHAIN));
  assert.deepEqual(graph.reads('S!A2'), ['S!A1']);
  assert.deepEqual(
    graph.readers('S!A1'),
    ['S!B1', 'S!A2'],
    'B1 is on row one and A2 on row two, and the order is sheet, row, column',
  );
  assert.equal(graph.size, 6);
  assert.equal(graph.edgeCount, 8);
});

test('the canonical order puts every cell after everything it reads', () => {
  const { graph } = buildGraph(workbookOf(CHAIN));
  const plan = canonicalOrder(graph);
  assert.equal(plan.order.length, 6);
  assert.deepEqual(isValidOrder(graph, plan.order, plan.inCycle), { valid: true });
  assert.ok(plan.order.indexOf('S!A1') < plan.order.indexOf('S!A2'));
  assert.ok(plan.order.indexOf('S!B1') < plan.order.indexOf('S!C1'));
});

test('a model whose dependencies leave no choice has exactly one valid order', () => {
  const { graph } = buildGraph(workbookOf(CHAIN));
  const random = generator(4242);
  const seen = new Set();
  for (let i = 0; i < 50; i += 1) {
    seen.add(shuffledOrder(graph, random).order.join(' '));
  }
  assert.equal(seen.size, 1, 'every cell but the first has one unsettled dependency at a time');
});

test('two hundred shuffled orders over independent branches are all valid, and they differ', () => {
  const { graph } = buildGraph(
    workbookOf({
      S: {
        A1: 1,
        B1: 2,
        C1: 3,
        A2: '=A1 * 2',
        B2: '=B1 * 2',
        C2: '=C1 * 2',
        A3: '=A2 + B2',
        B3: '=B2 + C2',
        A4: '=A3 + B3',
      },
    }),
  );
  const random = generator(4242);
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    const plan = shuffledOrder(graph, random);
    assert.deepEqual(isValidOrder(graph, plan.order, plan.inCycle), { valid: true }, `order ${i}`);
    seen.add(plan.order.join(' '));
  }
  assert.ok(seen.size > 50, `the branches admit many orders, saw ${seen.size}`);
});

test('a circular reference is reported as the cells it involves and no others', () => {
  const workbook = workbookOf({
    S: { A1: '=A3 + 1', A2: '=A1 * 2', A3: '=A2 - 1', B1: '=A1 + 10', C1: 5 },
  });
  const result = evaluateWorkbook(workbook);
  assert.deepEqual(result.cycles, [['S!A1', 'S!A2', 'S!A3']]);
  assert.equal(result.counters.cycleCells, 3);
  assert.equal(displayOf(result, workbook, 'S!A1'), '#CYCLE!');
  assert.equal(displayOf(result, workbook, 'S!B1'), '#CYCLE!', 'downstream inherits it as a value');
  assert.equal(displayOf(result, workbook, 'S!C1'), '5', 'the rest of the model still evaluates');
});

test('a cell that reads itself is a circular reference of one', () => {
  const workbook = workbookOf({ S: { A1: '=A1 + 1' } });
  const result = evaluateWorkbook(workbook);
  assert.deepEqual(result.cycles, [['S!A1']]);
  assert.equal(displayOf(result, workbook, 'S!A1'), '#CYCLE!');
});

test('two separate circular references are two separate reports', () => {
  const workbook = workbookOf({
    S: { A1: '=A2', A2: '=A1', B1: '=B2', B2: '=B1', C1: 1 },
  });
  const result = evaluateWorkbook(workbook);
  assert.equal(result.cycles.length, 2);
  assert.deepEqual(result.cycles.map((members) => members.length), [2, 2]);
});

test('components come back once per cell', () => {
  const { graph } = buildGraph(workbookOf(CHAIN));
  const found = components(graph);
  const members = found.flatMap((component) => component.members);
  assert.equal(members.length, graph.size);
  assert.equal(new Set(members).size, graph.size);
  assert.equal(found.every((component) => !component.cyclic), true);
});

test('a deep chain does not exhaust the stack', () => {
  const cells = { A1: 1 };
  for (let row = 2; row <= 4000; row += 1) cells[`A${row}`] = `=A${row - 1} + 1`;
  const workbook = workbookOf({ S: cells });
  const result = evaluateWorkbook(workbook);
  assert.equal(result.cycles.length, 0);
  assert.equal(displayOf(result, workbook, 'S!A4000'), '4000');
});

test('the reach of a cell is what an edit to it would recompute', () => {
  const workbook = workbookOf(CHAIN);
  const result = evaluateWorkbook(workbook);
  assert.deepEqual(affected(result, 'S!A1'), ['S!A2', 'S!A3', 'S!A4', 'S!B1', 'S!C1']);
  assert.deepEqual(affected(result, 'S!C1'), []);
  assert.deepEqual(upstream(result, 'S!C1'), ['S!A1', 'S!A2', 'S!A3', 'S!A4', 'S!B1']);
});
