/**
 * The dependency graph. Nodes are cell keys; an edge runs from what a formula
 * reads to the formula that reads it, so an edge points the way a change
 * travels.
 *
 * Order is produced over strongly connected components rather than over nodes.
 * That reports a circular reference as the set of cells it actually involves,
 * and it keeps the order defined for the rest of the model instead of refusing
 * the whole of it.
 */

import { parseReference, compareAddresses } from '../address.js';
import { dependencyMap } from './dependencies.js';

export class Graph {
  constructor() {
    this.nodes = new Set();
    this.readsOf = new Map();
    this.readBy = new Map();
    this.volatile = new Set();
  }

  add(node) {
    if (!this.nodes.has(node)) {
      this.nodes.add(node);
      this.readsOf.set(node, new Set());
      this.readBy.set(node, new Set());
    }
    return node;
  }

  /** `reader` reads `source`. */
  link(reader, source) {
    this.add(reader);
    this.add(source);
    this.readsOf.get(reader).add(source);
    this.readBy.get(source).add(reader);
  }

  markVolatile(node) {
    this.add(node);
    this.volatile.add(node);
  }

  reads(node) {
    return [...(this.readsOf.get(node) ?? [])].sort(byAddress);
  }

  readers(node) {
    return [...(this.readBy.get(node) ?? [])].sort(byAddress);
  }

  ordered() {
    return [...this.nodes].sort(byAddress);
  }

  get size() {
    return this.nodes.size;
  }

  get edgeCount() {
    let total = 0;
    for (const set of this.readsOf.values()) total += set.size;
    return total;
  }
}

function byAddress(left, right) {
  return compareAddresses(parseReference(left), parseReference(right));
}

export function buildGraph(workbook) {
  const graph = new Graph();
  const dependencies = dependencyMap(workbook);

  for (const cell of workbook.cells()) graph.add(cell.key);

  for (const [key, found] of dependencies) {
    for (const source of found.keys) graph.link(key, source);
    if (found.volatile) graph.markVolatile(key);
  }

  return { graph, dependencies };
}

/**
 * Tarjan, iterative so a deep model does not exhaust the stack. Components come
 * back in an order where every component appears after the ones it reads, which
 * is the evaluation order.
 */
export function components(graph) {
  const index = new Map();
  const low = new Map();
  const onStack = new Set();
  const stack = [];
  const found = [];
  let counter = 0;

  for (const root of graph.ordered()) {
    if (index.has(root)) continue;
    const work = [{ node: root, reads: graph.reads(root), cursor: 0 }];
    index.set(root, counter);
    low.set(root, counter);
    counter += 1;
    stack.push(root);
    onStack.add(root);

    while (work.length > 0) {
      const frame = work[work.length - 1];
      if (frame.cursor < frame.reads.length) {
        const next = frame.reads[frame.cursor];
        frame.cursor += 1;
        if (!index.has(next)) {
          index.set(next, counter);
          low.set(next, counter);
          counter += 1;
          stack.push(next);
          onStack.add(next);
          work.push({ node: next, reads: graph.reads(next), cursor: 0 });
        } else if (onStack.has(next)) {
          low.set(frame.node, Math.min(low.get(frame.node), index.get(next)));
        }
        continue;
      }

      work.pop();
      if (work.length > 0) {
        const parent = work[work.length - 1];
        low.set(parent.node, Math.min(low.get(parent.node), low.get(frame.node)));
      }
      if (low.get(frame.node) === index.get(frame.node)) {
        const member = [];
        for (;;) {
          const popped = stack.pop();
          onStack.delete(popped);
          member.push(popped);
          if (popped === frame.node) break;
        }
        member.sort(byAddress);
        const cyclic = member.length > 1 || graph.readsOf.get(frame.node)?.has(frame.node) === true;
        found.push({ members: member, cyclic });
      }
    }
  }

  return found;
}

/**
 * Evaluation order: the nodes that can be computed, in an order where each
 * comes after everything it reads, plus the cells caught in a circular
 * reference and the component each belongs to.
 */
export function evaluationOrder(graph) {
  const found = components(graph);
  const order = [];
  const cycles = [];
  const inCycle = new Map();

  for (const component of found) {
    if (component.cyclic) {
      cycles.push(component.members);
      for (const member of component.members) inCycle.set(member, component.members);
      continue;
    }
    order.push(component.members[0]);
  }

  return { order, cycles, inCycle, components: found.length };
}
