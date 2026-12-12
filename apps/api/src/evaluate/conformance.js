/**
 * Conformance harness. A dependency graph admits many orders in which every
 * cell comes after everything it reads. Evaluating the model under several of
 * them must produce one set of values; this reports every order that produced
 * something else, with the order that did it.
 */

import { buildGraph } from '../graph/graph.js';
import { generator, isValidOrder, canonicalOrder, shuffledOrder } from '../graph/order.js';
import { canonical } from '../values.js';
import { evaluateWorkbook } from './evaluator.js';

/** The whole value set as one comparable string, cells in a fixed order. */
export function canonicalValues(values, scale) {
  const keys = [...values.keys()].sort();
  return keys.map((key) => `${key}=${canonical(values.get(key), scale)}`).join('\n');
}

export function fingerprint(textValue) {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < textValue.length; i += 1) {
    const code = textValue.charCodeAt(i);
    hash = ((hash ^ BigInt(code & 0xff)) * prime) & mask;
    if (code > 0xff) hash = ((hash ^ BigInt(code >> 8)) * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

/** The first cells whose value differs, so a disagreement names a cell. */
export function differences(left, right, scale, limit = 10) {
  const found = [];
  for (const key of [...left.keys()].sort()) {
    const a = canonical(left.get(key), scale);
    const b = right.has(key) ? canonical(right.get(key), scale) : null;
    if (a !== b) {
      found.push({ cell: key, expected: a, actual: b });
      if (found.length >= limit) break;
    }
  }
  return found;
}

export function evaluateInEveryOrder(workbook, { orders = 64, seed = 1, generation = 1 } = {}) {
  const built = buildGraph(workbook);
  const random = generator(seed);

  const base = canonicalOrder(built.graph);
  const reference = evaluateWorkbook(workbook, { generation, built, plan: base });
  const referenceText = canonicalValues(reference.values, workbook.scale);

  const divergences = [];
  const invalid = [];
  let checked = 1;

  for (let i = 0; i < orders; i += 1) {
    const plan = shuffledOrder(built.graph, random);
    const validity = isValidOrder(built.graph, plan.order, plan.inCycle);
    if (!validity.valid) {
      invalid.push({ order: i, ...validity });
      continue;
    }
    const result = evaluateWorkbook(workbook, { generation, built, plan });
    const producedText = canonicalValues(result.values, workbook.scale);
    checked += 1;
    if (producedText !== referenceText) {
      divergences.push({
        order: i,
        expected: fingerprint(referenceText),
        actual: fingerprint(producedText),
        differences: differences(reference.values, result.values, workbook.scale),
        sequence: plan.order,
      });
    }
  }

  return {
    model: workbook.name,
    orders: checked,
    fingerprint: fingerprint(referenceText),
    cells: reference.values.size,
    cycles: reference.cycles,
    counters: reference.counters,
    divergences,
    invalid,
  };
}
