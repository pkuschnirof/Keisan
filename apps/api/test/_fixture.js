/** Shared helpers. Nothing here is random: a failing run is replayed from its seed. */

import { readFileSync } from 'node:fs';

import { evaluateWorkbook } from '../src/evaluate/evaluator.js';
import { loadModel } from '../src/model/load.js';
import { toDisplayText } from '../src/values.js';

const MODEL_DIR = new URL('../../../models/', import.meta.url);

export function loadNamedModel(name) {
  return loadModel(JSON.parse(readFileSync(new URL(`${name}.json`, MODEL_DIR), 'utf8')));
}

export const SCALE = 6;

/** A workbook from a compact declaration, so a test states only what it is about. */
export function workbookOf(sheets, { names = {}, scale = SCALE, name = 'probe' } = {}) {
  return loadModel({
    name,
    scale,
    names,
    sheets: Object.fromEntries(
      Object.entries(sheets).map(([sheet, cells]) => [sheet, { cells }]),
    ),
  });
}

/** Evaluates one formula on a sheet of supporting cells and returns what it displays. */
export function evaluateFormula(formula, cells = {}, options = {}) {
  const workbook = workbookOf({ S: { ...cells, Z99: formula } }, options);
  const result = evaluateWorkbook(workbook, { generation: options.generation ?? 1 });
  const value = result.values.get('S!Z99');
  return { display: toDisplayText(value, workbook.scale), value, result, workbook };
}

export function displayOf(result, workbook, key) {
  return toDisplayText(result.values.get(key), workbook.scale);
}
