/**
 * What a pass over the model costs today, and how that cost moves with the size
 * of the model. Reports counters rather than timings: cells visited, cells
 * evaluated, and for an edit, cells evaluated against cells whose value moved.
 */

import { evaluateWorkbook } from '../evaluate/evaluator.js';
import { applyEdits } from '../edit/cellEdit.js';
import { flag, profileFromArgv } from '../config/profile.js';
import { generateWorkbook } from '../generator/model.js';

const argv = process.argv.slice(2);
const profile = profileFromArgv(argv);
const rows = Number(flag(argv, 'rows', profile.generated.rows));
const columns = Number(flag(argv, 'columns', profile.generated.columns));
const seed = Number(flag(argv, 'seed', profile.generated.seed));

function pad(value, width) {
  return String(value).padStart(width);
}

process.stdout.write(`baseline for profile ${profile.name}\n\n`);

process.stdout.write('the declared model\n');
const declared = profile.workbook();
const declaredResult = evaluateWorkbook(declared, { generation: 1 });
process.stdout.write(
  `  ${declared.name}: ${declaredResult.counters.nodes} cells, ${declaredResult.counters.edges} edges, ` +
    `${declaredResult.counters.evaluated} evaluated, ${declaredResult.cycles.length} circular\n\n`,
);

process.stdout.write('a pass over a generated model, against its size\n');
process.stdout.write('  sheets  cells   edges  evaluated  cycle cells  edges/cell\n');
process.stdout.write('  ------  -----  ------  ---------  -----------  ----------\n');

for (const sheets of [1, 2, 4, 8]) {
  const workbook = generateWorkbook({
    name: 'baseline',
    seed,
    sheets,
    rows,
    columns,
    cycles: profile.generated.cycles,
  });
  const result = evaluateWorkbook(workbook, { generation: 1 });
  const perCell = (result.counters.edges / result.counters.nodes).toFixed(2);
  process.stdout.write(
    `  ${pad(sheets, 6)}  ${pad(result.counters.nodes, 5)}  ${pad(result.counters.edges, 6)}  ` +
      `${pad(result.counters.evaluated, 9)}  ${pad(result.counters.cycleCells, 11)}  ${pad(perCell, 10)}\n`,
  );
}

process.stdout.write('\nwhat one edit costs\n');
const workbook = generateWorkbook({
  name: 'edits',
  seed,
  sheets: 4,
  rows,
  columns,
  cycles: 0,
});
const edits = [
  { cell: 'Inputs!B1', source: 0.044 },
  { cell: 'Inputs!B2', source: 777 },
  { cell: `Layer1!A${Math.min(10, rows)}`, source: '=Base * 2' },
  { cell: `Layer3!D${Math.min(5, rows)}`, source: '=C5 / 2' },
  { cell: 'Inputs!B4', source: 12 },
];

const applied = applyEdits(workbook, edits, { generation: 1 });
process.stdout.write('  cell                evaluated  changed  evaluated/changed\n');
process.stdout.write('  ------------------  ---------  -------  -----------------\n');
for (const step of applied.applied) {
  const ratio = step.ratio === null ? '--' : step.ratio.toFixed(2);
  process.stdout.write(
    `  ${step.cell.padEnd(18)}  ${pad(step.evaluated, 9)}  ${pad(step.changed, 7)}  ${pad(ratio, 17)}\n`,
  );
}
const totals = applied.totals;
process.stdout.write(
  `\n  over ${totals.edits} edits: ${totals.evaluated} evaluated, ${totals.changed} changed, ` +
    `ratio ${totals.ratio === null ? '--' : totals.ratio.toFixed(2)}\n`,
);
