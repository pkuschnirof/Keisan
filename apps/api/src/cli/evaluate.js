/** Evaluates the profile model and prints a sheet, or the whole model. */

import { evaluateWorkbook } from '../evaluate/evaluator.js';
import { flag, profileFromArgv } from '../config/profile.js';
import { toDisplayText } from '../values.js';

const argv = process.argv.slice(2);
const profile = profileFromArgv(argv);
const workbook = profile.workbook();
const only = flag(argv, 'sheet', null);
const limit = Number(flag(argv, 'limit', 40));

const result = evaluateWorkbook(workbook, { generation: 1 });

process.stdout.write(`${workbook.name} at scale ${workbook.scale}\n`);
process.stdout.write(
  `  ${result.counters.nodes} cells, ${result.counters.formulas} formulas, ` +
    `${result.counters.edges} edges, ${result.cycles.length} circular references\n\n`,
);

const sheets = only ? [String(only)] : workbook.sheetNames();

for (const name of sheets) {
  const sheet = workbook.sheet(name);
  process.stdout.write(`${name}\n`);
  const cells = sheet.ordered().slice(0, limit);
  const width = Math.max(...cells.map((cell) => cell.key.length), 4);
  for (const cell of cells) {
    const value = toDisplayText(result.values.get(cell.key), workbook.scale);
    const source = cell.isFormula ? cell.source : '';
    process.stdout.write(`  ${cell.key.padEnd(width)}  ${value.padEnd(18)}  ${source}\n`);
  }
  if (sheet.cells.size > cells.length) {
    process.stdout.write(`  ... ${sheet.cells.size - cells.length} more\n`);
  }
  process.stdout.write('\n');
}

for (const members of result.cycles) {
  process.stdout.write(`circular reference: ${members.join(' -> ')} -> ${members[0]}\n`);
}
