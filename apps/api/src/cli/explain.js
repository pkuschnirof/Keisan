/** Prints why a cell holds the value it holds, and what an edit to it reaches. */

import { evaluateWorkbook } from '../evaluate/evaluator.js';
import { affected, explain, hotspots, upstream } from '../evaluate/provenance.js';
import { flag, profileFromArgv } from '../config/profile.js';

const argv = process.argv.slice(2);
const profile = profileFromArgv(argv);
const workbook = profile.workbook();
const result = evaluateWorkbook(workbook, { generation: 1 });
const target = flag(argv, 'cell', null);
const depth = Number(flag(argv, 'depth', 3));

if (!target) {
  const spots = hotspots(result, 8);
  process.stdout.write(`${workbook.name}: pass --cell=Sheet!A1 to explain one cell\n\n`);
  process.stdout.write('widest fan-in (cells that read the most)\n');
  for (const row of spots.widestFanIn) {
    process.stdout.write(`  ${row.cell.padEnd(18)} reads ${row.reads}\n`);
  }
  process.stdout.write('\nwidest fan-out (cells the most others read)\n');
  for (const row of spots.widestFanOut) {
    process.stdout.write(`  ${row.cell.padEnd(18)} read by ${row.readBy}\n`);
  }
  process.exit(0);
}

const key = String(target);
if (!result.values.has(key)) {
  process.stderr.write(`no cell ${key} in ${workbook.name}\n`);
  process.exit(1);
}

function print(node, indent) {
  const prefix = ' '.repeat(indent);
  const detail = node.formula ?? (node.literal === null ? 'blank' : JSON.stringify(node.literal));
  const marks = [node.volatile ? 'volatile' : null, node.cycle ? `cycle ${node.cycle}` : null, node.revisited ? 'already shown' : null]
    .filter(Boolean)
    .join(', ');
  process.stdout.write(`${prefix}${node.cell} = ${node.value}  ${detail}${marks ? `  [${marks}]` : ''}\n`);
  for (const child of node.from ?? []) print(child, indent + 2);
}

process.stdout.write(`${workbook.name}\n\n`);
print(explain(result, workbook, key, { depth }), 0);

const downstream = affected(result, key);
const sources = upstream(result, key);
process.stdout.write(`\n  reads, transitively      ${sources.length}\n`);
process.stdout.write(`  would be recomputed      ${downstream.length}\n`);
process.stdout.write(`  first few downstream     ${downstream.slice(0, 8).join(', ') || 'none'}\n`);
