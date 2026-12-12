/**
 * Editing a cell. The edit is applied to the model and the model is evaluated,
 * then the two value sets are compared so the result says which cells moved
 * rather than only that something did.
 *
 * `evaluated` and `changed` are reported separately on purpose: they are the
 * two figures that describe what an edit costs, and the ratio between them is
 * the one worth watching as a model grows.
 */

import { parseReference } from '../address.js';
import { KeisanError } from '../errors.js';
import { canonical } from '../values.js';
import { evaluateWorkbook } from '../evaluate/evaluator.js';

export function applyEdit(workbook, previous, key, source, { generation = 1 } = {}) {
  const address = parseReference(key);
  if (!workbook.sheets.has(address.sheet)) {
    throw new KeisanError('unknown_sheet', `no sheet ${address.sheet}`, { sheet: address.sheet });
  }

  const cell = workbook.cell(key);
  const before = cell ? cell.source : null;
  workbook.put(address, source);

  const result = evaluateWorkbook(workbook, { generation });
  const changed = [];

  for (const [cellKey, value] of result.values) {
    const was = previous?.get(cellKey);
    const now = canonical(value, workbook.scale);
    if (was === undefined) {
      changed.push({ cell: cellKey, from: null, to: now });
      continue;
    }
    if (canonical(was, workbook.scale) !== now) {
      changed.push({ cell: cellKey, from: canonical(was, workbook.scale), to: now });
    }
  }

  changed.sort((a, b) => (a.cell < b.cell ? -1 : 1));

  return {
    cell: key,
    from: before,
    to: source,
    evaluated: result.counters.evaluated,
    changed,
    result,
    ratio: changed.length === 0 ? null : result.counters.evaluated / changed.length,
  };
}

/** A sequence of edits, each measured against the state the one before left. */
export function applyEdits(workbook, edits, { generation = 1 } = {}) {
  let current = evaluateWorkbook(workbook, { generation });
  const applied = [];

  for (const [index, edit] of edits.entries()) {
    const step = applyEdit(workbook, current.values, edit.cell, edit.source, {
      generation: generation + index + 1,
    });
    current = step.result;
    applied.push({
      cell: step.cell,
      from: step.from,
      to: step.to,
      evaluated: step.evaluated,
      changed: step.changed.length,
      ratio: step.ratio,
      changedCells: step.changed.map((entry) => entry.cell),
    });
  }

  const totals = applied.reduce(
    (acc, step) => ({ evaluated: acc.evaluated + step.evaluated, changed: acc.changed + step.changed }),
    { evaluated: 0, changed: 0 },
  );

  return {
    applied,
    final: current,
    totals: {
      ...totals,
      edits: applied.length,
      ratio: totals.changed === 0 ? null : totals.evaluated / totals.changed,
    },
  };
}
