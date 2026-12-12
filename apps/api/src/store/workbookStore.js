/**
 * Holds one model and the last pass over it. Every edit bumps the generation,
 * which is what a volatile function reads, so two passes of the same generation
 * produce the same values and a new pass is visibly a new one.
 */

import { applyEdit } from '../edit/cellEdit.js';
import { evaluateWorkbook } from '../evaluate/evaluator.js';
import { KeisanError } from '../errors.js';
import { toDisplayText, toJson } from '../values.js';

export class WorkbookStore {
  constructor(workbook) {
    this.workbook = workbook;
    this.generation = 1;
    this.result = evaluateWorkbook(workbook, { generation: this.generation });
    this.history = [];
  }

  get scale() {
    return this.workbook.scale;
  }

  recompute() {
    this.generation += 1;
    this.result = evaluateWorkbook(this.workbook, { generation: this.generation });
    return this.result;
  }

  edit(key, source) {
    const previous = this.result.values;
    this.generation += 1;
    const step = applyEdit(this.workbook, previous, key, source, { generation: this.generation });
    this.result = step.result;
    this.history.push({
      generation: this.generation,
      cell: step.cell,
      from: step.from,
      to: step.to,
      evaluated: step.evaluated,
      changed: step.changed.length,
      ratio: step.ratio,
    });
    return step;
  }

  value(key) {
    if (!this.result.values.has(key)) {
      throw new KeisanError('unknown_cell', `no cell ${key}`, { cell: key });
    }
    return this.result.values.get(key);
  }

  cellReport(key) {
    const value = this.value(key);
    const cell = this.workbook.cell(key);
    const found = this.result.provenance.get(key);
    return {
      cell: key,
      source: cell?.source ?? null,
      isFormula: cell?.isFormula ?? false,
      value: toJson(value, this.scale),
      display: toDisplayText(value, this.scale),
      reads: found?.reads ?? [],
      readBy: this.result.graph.readers(key),
      volatile: found?.volatile === true,
      cycle: found?.cycle ?? null,
    };
  }

  sheetReport(name) {
    const sheet = this.workbook.sheet(name);
    return {
      sheet: name,
      cells: sheet.ordered().map((cell) => ({
        cell: cell.key,
        reference: cell.key.slice(cell.key.indexOf('!') + 1),
        source: cell.source,
        isFormula: cell.isFormula,
        display: toDisplayText(this.result.values.get(cell.key), this.scale),
        kind: this.result.values.get(cell.key).kind,
      })),
    };
  }

  summary() {
    const size = this.workbook.size();
    const errors = [...this.result.values.entries()].filter(([, value]) => value.kind === 'error');
    return {
      model: this.workbook.name,
      scale: this.scale,
      generation: this.generation,
      ...size,
      nodes: this.result.counters.nodes,
      edges: this.result.counters.edges,
      evaluated: this.result.counters.evaluated,
      cycleCells: this.result.counters.cycleCells,
      cycles: this.result.cycles.length,
      errors: errors.length,
      errorCells: errors.slice(0, 20).map(([key, value]) => ({ cell: key, code: value.code })),
    };
  }
}
