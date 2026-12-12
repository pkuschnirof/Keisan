/**
 * Evaluates the model under many valid orders and reports any that produced a
 * different value set. Exits non-zero on a disagreement, with the cell that
 * differed and the order that produced it.
 */

import { evaluateInEveryOrder } from '../evaluate/conformance.js';
import { flag, profileFromArgv } from '../config/profile.js';
import { generateWorkbook } from '../generator/model.js';

const argv = process.argv.slice(2);
const profile = profileFromArgv(argv);
const orders = Number(flag(argv, 'orders', profile.conformance.orders));
const seed = Number(flag(argv, 'seed', profile.conformance.seed));
const includeGenerated = flag(argv, 'generated', 'yes') !== 'no';

const subjects = [{ label: 'declared', workbook: profile.workbook() }];
if (includeGenerated) {
  subjects.push({
    label: 'generated',
    workbook: generateWorkbook({ name: 'generated', ...profile.generated }),
  });
}

let failed = 0;

for (const subject of subjects) {
  const report = evaluateInEveryOrder(subject.workbook, { orders, seed });
  process.stdout.write(`${subject.label}: ${report.model}\n`);
  process.stdout.write(`  cells              ${report.cells}\n`);
  process.stdout.write(`  edges              ${report.counters.edges}\n`);
  process.stdout.write(`  orders evaluated   ${report.orders}\n`);
  process.stdout.write(`  circular refs      ${report.cycles.length}\n`);
  process.stdout.write(`  value fingerprint  ${report.fingerprint}\n`);
  process.stdout.write(`  orders that disagreed ${report.divergences.length}\n`);

  if (report.invalid.length > 0) {
    failed += 1;
    process.stdout.write(`  ORDERS THAT WERE NOT VALID: ${report.invalid.length}\n`);
    const first = report.invalid[0];
    process.stdout.write(`    ${first.node} came before ${first.missing}\n`);
  }

  for (const divergence of report.divergences.slice(0, 3)) {
    failed += 1;
    process.stdout.write(`\n  order ${divergence.order}: ${divergence.expected} -> ${divergence.actual}\n`);
    for (const difference of divergence.differences) {
      process.stdout.write(`    ${difference.cell}: expected ${difference.expected}, got ${difference.actual}\n`);
    }
    process.stdout.write(`    order: ${divergence.sequence.slice(0, 24).join(' ')}\n`);
  }
  process.stdout.write('\n');
}

process.exitCode = failed === 0 ? 0 : 1;
