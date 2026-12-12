/**
 * Why a cell holds the value it holds. The chain is walked back through the
 * dependency graph rather than reconstructed from the formula text, so what it
 * reports is what the pass actually read.
 */

import { toDisplayText } from '../values.js';

/**
 * The cell, its formula, and the cells it read -- recursively to `depth`. A
 * cell already on the path is reported as a revisit rather than followed, so a
 * circular reference describes itself instead of looping.
 */
export function explain(result, workbook, key, { depth = 3 } = {}) {
  const seen = new Set();

  function node(cellKey, remaining) {
    const cell = workbook.cell(cellKey);
    const value = result.values.get(cellKey);
    const entry = {
      cell: cellKey,
      value: value ? toDisplayText(value, workbook.scale) : null,
      kind: value?.kind ?? 'blank',
      formula: cell?.isFormula ? cell.source : null,
      literal: cell && !cell.isFormula ? cell.source : null,
    };

    if (seen.has(cellKey)) return { ...entry, revisited: true };
    seen.add(cellKey);

    const found = result.provenance.get(cellKey);
    if (found?.cycle) entry.cycle = found.cycle;
    if (found?.volatile) entry.volatile = true;

    const reads = found?.reads ?? [];
    entry.reads = reads.length;
    if (remaining > 0 && reads.length > 0) {
      entry.from = reads.map((source) => node(source, remaining - 1));
    }
    return entry;
  }

  return node(key, depth);
}

/** The cells that would have to be recomputed if this one changed. */
export function affected(result, key) {
  const out = new Set();
  const queue = [key];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const reader of result.graph.readers(current)) {
      if (out.has(reader)) continue;
      out.add(reader);
      queue.push(reader);
    }
  }
  return [...out].sort();
}

/** The cells this one depends on, transitively. */
export function upstream(result, key) {
  const out = new Set();
  const queue = [key];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const source of result.graph.reads(current)) {
      if (out.has(source)) continue;
      out.add(source);
      queue.push(source);
    }
  }
  return [...out].sort();
}

/** The widest fan-in and fan-out of the model: where an edit costs most. */
export function hotspots(result, limit = 10) {
  const rows = result.graph.ordered().map((key) => ({
    cell: key,
    reads: result.graph.reads(key).length,
    readBy: result.graph.readers(key).length,
  }));
  return {
    widestFanIn: [...rows].sort((a, b) => b.reads - a.reads || (a.cell < b.cell ? -1 : 1)).slice(0, limit),
    widestFanOut: [...rows].sort((a, b) => b.readBy - a.readBy || (a.cell < b.cell ? -1 : 1)).slice(0, limit),
  };
}
