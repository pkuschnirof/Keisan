/**
 * A model generator, committed as code rather than captured as a file: the same
 * seed produces the same model, so a figure is reproduced without shipping a
 * workbook. It generates the awkward shapes from the start -- long chains,
 * wide fan-in over ranges, cross-sheet reads, branches whose condition depends
 * on a computed cell, and a circular reference when asked for one.
 */

import { indexToColumn } from '../address.js';
import { loadModel } from '../model/load.js';

export function generator(seed) {
  let state = seed >>> 0 || 1;
  return function next() {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x100000000;
  };
}

export function generateDocument({
  name = 'generated',
  seed = 1,
  scale = 6,
  sheets = 4,
  rows = 40,
  columns = 6,
  cycles = 0,
} = {}) {
  const random = generator(seed);
  const document = { name, scale, names: {}, sheets: {} };

  document.sheets.Inputs = {
    cells: {
      A1: 'rate',
      B1: Number((0.01 + random() * 0.08).toFixed(4)),
      A2: 'base',
      B2: 100 + Math.floor(random() * 900),
      A3: 'cap',
      B3: 1000 + Math.floor(random() * 9000),
      A4: 'floor',
      B4: Math.floor(random() * 50),
    },
  };
  document.names.Rate = 'Inputs!B1';
  document.names.Base = 'Inputs!B2';
  document.names.Cap = 'Inputs!B3';
  document.names.Floor = 'Inputs!B4';

  const sheetNames = Array.from({ length: sheets }, (_, i) => `Layer${i + 1}`);

  for (const [index, sheetName] of sheetNames.entries()) {
    const cells = {};
    const previousSheet = index === 0 ? null : sheetNames[index - 1];

    for (let row = 1; row <= rows; row += 1) {
      for (let column = 1; column <= columns; column += 1) {
        const letter = indexToColumn(column);
        const reference = `${letter}${row}`;

        if (column === 1) {
          cells[reference] =
            row === 1
              ? index === 0
                ? '=Base'
                : `=${previousSheet}!A${rows} + Floor`
              : `=ROUND(A${row - 1} * (1 + Rate), 2)`;
          continue;
        }

        if (column === 2) {
          cells[reference] = `=IF(A${row} > Cap, Cap, A${row})`;
          continue;
        }

        if (column === 3) {
          const from = Math.max(1, row - 4);
          cells[reference] = `=SUM(B${from}:B${row})`;
          continue;
        }

        if (column === 4) {
          cells[reference] = `=C${row} / ${1 + Math.floor(random() * 9)}`;
          continue;
        }

        if (column === 5) {
          cells[reference] =
            index === 0
              ? `=D${row} - Floor`
              : `=D${row} + ${previousSheet}!E${row}`;
          continue;
        }

        cells[reference] = `=IFERROR(E${row} / A${row}, 0)`;
      }
    }

    document.sheets[sheetName] = { cells };
  }

  document.sheets.Totals = {
    cells: Object.fromEntries(
      sheetNames.flatMap((sheetName, index) => [
        [`A${index + 1}`, sheetName],
        [`B${index + 1}`, `=SUM(${sheetName}!E1:E${rows})`],
        [`C${index + 1}`, `=AVERAGE(${sheetName}!F1:F${rows})`],
        [`D${index + 1}`, `=MAX(${sheetName}!C1:C${rows})`],
      ]),
    ),
  };
  document.sheets.Totals.cells[`B${sheets + 2}`] = `=SUM(B1:B${sheets})`;
  document.sheets.Totals.cells[`C${sheets + 2}`] = `=CONCAT(MODEL(), " pass ", GENERATION())`;

  for (let i = 0; i < cycles; i += 1) {
    const sheetName = `Loop${i + 1}`;
    document.sheets[sheetName] = {
      cells: {
        A1: '=A3 + 1',
        A2: '=A1 * 2',
        A3: '=A2 - 1',
        B1: '=A1 + 10',
        B2: 'downstream of the loop',
      },
    };
  }

  return document;
}

export function generateWorkbook(options) {
  return loadModel(generateDocument(options));
}
