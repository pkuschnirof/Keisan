/**
 * What a formula reads. Dependencies come from the tree, not from the text, and
 * a declared name is resolved here so the graph holds cells only.
 */

import { cellKey, rangeCells, range } from '../address.js';
import { NODE, walk } from '../ast.js';
import { isVolatile } from '../functions/table.js';

/**
 * Returns the cell keys a formula reads, the ranges it read them through, and
 * whether it calls anything volatile. A range contributes every cell inside it:
 * a cell that is blank today is still a dependency, because writing to it has
 * to make this formula out of date.
 */
export function dependenciesOf(ast, workbook) {
  const keys = new Set();
  const spans = [];
  const unresolved = [];
  let volatile = false;

  walk(ast, (node) => {
    switch (node.type) {
      case NODE.REFERENCE:
        keys.add(cellKey(node.address));
        break;
      case NODE.RANGE: {
        const span = range(node.from, node.to);
        spans.push(span);
        for (const address of rangeCells(span)) keys.add(cellKey(address));
        break;
      }
      case NODE.NAME: {
        const target = workbook.resolveName(node.name);
        if (!target) {
          unresolved.push(node.name);
          break;
        }
        if (target.kind === 'cell') {
          keys.add(cellKey(target.address));
          break;
        }
        spans.push(target.span);
        for (const address of rangeCells(target.span)) keys.add(cellKey(address));
        break;
      }
      case NODE.CALL:
        if (isVolatile(node.name)) volatile = true;
        break;
      default:
        break;
    }
  });

  return {
    keys: [...keys].sort(),
    spans,
    unresolved: [...new Set(unresolved)].sort(),
    volatile,
  };
}

/** The dependency set of every formula in the workbook, keyed by cell. */
export function dependencyMap(workbook) {
  const map = new Map();
  for (const cell of workbook.formulaCells()) {
    map.set(cell.key, dependenciesOf(cell.ast, workbook));
  }
  return map;
}
