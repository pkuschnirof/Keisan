/**
 * Evaluation. One pass over the whole graph in an order where every cell comes
 * after everything it reads, which is what makes the result a property of the
 * model rather than of the traversal.
 *
 * The figures the pass reports -- cells visited, cells evaluated, how many of
 * them a formula -- are counters rather than timings, so they mean the same
 * thing on any machine.
 */

import { add, divide, fromText, multiply, negate, subtract } from '../decimal.js';
import { cellKey, formatRange, range, rangeCells, rangeSize } from '../address.js';
import { NODE } from '../ast.js';
import { call } from '../functions/table.js';
import { rangeArgument, scalarArgument, single } from '../functions/arguments.js';
import { buildGraph } from '../graph/graph.js';
import { canonicalOrder } from '../graph/order.js';
import {
  BLANK,
  ERRORS,
  boolean,
  compareValues,
  error,
  number,
  text,
  toDisplayText,
  toUnits,
} from '../values.js';

const MAX_RANGE_CELLS = 262144;

/**
 * `built` and `plan` are accepted so a caller evaluating the same model many
 * times does not rebuild the graph, and so a conformance run can hand in
 * another valid order.
 */
export function evaluateWorkbook(workbook, { generation = 1, built = null, plan = null } = {}) {
  const { graph, dependencies } = built ?? buildGraph(workbook);
  const settled = plan ?? canonicalOrder(graph);
  const values = new Map();
  const provenance = new Map();
  const counters = { visited: 0, evaluated: 0, formulas: 0, cycleCells: 0 };

  for (const members of settled.cycles) {
    for (const member of members) {
      values.set(member, error(ERRORS.CYCLE, members[0]));
      counters.cycleCells += 1;
      provenance.set(member, { reads: members.filter((m) => m !== member), cycle: members[0] });
    }
  }

  const context = {
    scale: workbook.scale,
    generation,
    modelName: workbook.name,
    read(address) {
      const key = cellKey(address);
      if (values.has(key)) return values.get(key);
      const source = workbook.valueSource(address);
      if (source.missingSheet) return error(ERRORS.REFERENCE);
      return source.cell ? (source.cell.isFormula ? BLANK : source.cell.literal) : BLANK;
    },
    workbook,
  };

  for (const key of settled.order) {
    counters.visited += 1;
    const cell = workbook.cell(key);
    if (!cell) {
      // A cell nobody wrote is blank; a cell on a sheet nobody declared is not.
      const sheet = key.slice(0, key.indexOf('!'));
      values.set(key, workbook.sheets.has(sheet) ? BLANK : error(ERRORS.REFERENCE));
      continue;
    }
    if (!cell.isFormula) {
      values.set(key, cell.literal);
      continue;
    }
    counters.evaluated += 1;
    counters.formulas += 1;
    const produced = single(evaluateNode(cell.ast, context));
    values.set(key, produced.failure ?? produced.value ?? BLANK);
    const found = dependencies.get(key);
    provenance.set(key, { reads: found?.keys ?? [], volatile: found?.volatile === true });
  }

  for (const cell of workbook.cells()) {
    if (!values.has(cell.key)) values.set(cell.key, cell.isFormula ? BLANK : cell.literal);
  }

  return {
    values,
    provenance,
    graph,
    dependencies,
    cycles: settled.cycles,
    order: settled.order,
    counters: { ...counters, nodes: graph.size, edges: graph.edgeCount },
  };
}

export function evaluateNode(node, context) {
  switch (node.type) {
    case NODE.NUMBER:
      return scalarArgument(number(fromText(node.text, context.scale)));
    case NODE.TEXT:
      return scalarArgument(text(node.value));
    case NODE.BOOLEAN:
      return scalarArgument(boolean(node.value));
    case NODE.REFERENCE:
      return scalarArgument(context.read(node.address));
    case NODE.RANGE:
      return readRange(range(node.from, node.to), context);
    case NODE.NAME: {
      const target = context.workbook.resolveName(node.name);
      if (!target) return scalarArgument(error(ERRORS.NAME));
      if (target.kind === 'cell') return scalarArgument(context.read(target.address));
      return readRange(target.span, context);
    }
    case NODE.CALL: {
      const args = node.args.map((argument) => evaluateNode(argument, context));
      return scalarArgument(call(node.name, args, context));
    }
    case NODE.UNARY: {
      const operand = single(evaluateNode(node.operand, context));
      if (operand.failure) return scalarArgument(operand.failure);
      if (operand.value.kind === 'error') return scalarArgument(operand.value);
      const coerced = toUnits(operand.value, context.scale);
      if (coerced.failure) return scalarArgument(coerced.failure);
      return scalarArgument(number(node.operator === '-' ? negate(coerced.units) : coerced.units));
    }
    default:
      return scalarArgument(applyBinary(node, context));
  }
}

function readRange(span, context) {
  if (rangeSize(span) > MAX_RANGE_CELLS) {
    return scalarArgument(error(ERRORS.REFERENCE));
  }
  const cells = [];
  for (const address of rangeCells(span)) {
    cells.push({ key: cellKey(address), value: context.read(address) });
  }
  return rangeArgument({ ...span, text: formatRange(span) }, cells);
}

const COMPARISONS = {
  '=': (order) => order === 0,
  '<>': (order) => order !== 0,
  '<': (order) => order < 0,
  '<=': (order) => order <= 0,
  '>': (order) => order > 0,
  '>=': (order) => order >= 0,
};

function applyBinary(node, context) {
  const left = single(evaluateNode(node.left, context));
  if (left.failure) return left.failure;
  const right = single(evaluateNode(node.right, context));
  if (right.failure) return right.failure;
  if (left.value.kind === 'error') return left.value;
  if (right.value.kind === 'error') return right.value;

  if (node.operator === '&') {
    return text(
      toDisplayText(left.value, context.scale) + toDisplayText(right.value, context.scale),
    );
  }

  const comparison = COMPARISONS[node.operator];
  if (comparison) {
    const compared = compareValues(left.value, right.value, context.scale);
    if (compared.failure) return compared.failure;
    return boolean(comparison(compared.order));
  }

  const a = toUnits(left.value, context.scale);
  if (a.failure) return a.failure;
  const b = toUnits(right.value, context.scale);
  if (b.failure) return b.failure;

  switch (node.operator) {
    case '+':
      return number(add(a.units, b.units));
    case '-':
      return number(subtract(a.units, b.units));
    case '*':
      return number(multiply(a.units, b.units, context.scale));
    case '/':
      if (b.units === 0n) return error(ERRORS.DIVIDE);
      return number(divide(a.units, b.units, context.scale));
    case '^':
      return call('POWER', [scalarArgument(left.value), scalarArgument(right.value)], context);
    default:
      return error(ERRORS.VALUE);
  }
}
