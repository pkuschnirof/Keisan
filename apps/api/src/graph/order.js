/**
 * Evaluation orders. A dependency graph admits many orders in which every cell
 * comes after everything it reads; the model's value must not depend on which
 * one was taken, so this produces the canonical order and as many other valid
 * ones as asked for.
 */

import { components } from './graph.js';

/** Deterministic 32-bit generator: an order that disagrees is replayed from its seed. */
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

function partition(graph) {
  const found = components(graph);
  const inCycle = new Set();
  const cycles = [];
  for (const component of found) {
    if (!component.cyclic) continue;
    cycles.push(component.members);
    for (const member of component.members) inCycle.add(member);
  }
  const acyclic = graph.ordered().filter((node) => !inCycle.has(node));
  return { acyclic, inCycle, cycles };
}

/**
 * Kahn over the cells a circular reference does not reach. `pick` chooses from
 * the cells whose dependencies are all settled; taking the first gives the
 * canonical order and taking a random one gives another valid order.
 */
function kahn(graph, acyclic, inCycle, pick) {
  const members = new Set(acyclic);
  const remaining = new Map();
  for (const node of acyclic) {
    const reads = graph.reads(node).filter((source) => members.has(source));
    remaining.set(node, reads.length);
  }

  let ready = acyclic.filter((node) => remaining.get(node) === 0);
  const order = [];

  while (ready.length > 0) {
    const index = pick(ready.length);
    const node = ready[index];
    ready = ready.slice(0, index).concat(ready.slice(index + 1));
    order.push(node);
    for (const reader of graph.readers(node)) {
      if (!members.has(reader)) continue;
      const left = remaining.get(reader) - 1;
      remaining.set(reader, left);
      if (left === 0) ready.push(reader);
    }
  }

  if (order.length !== acyclic.length) {
    throw new Error(
      `order covers ${order.length} of ${acyclic.length} cells outside a circular reference`,
    );
  }
  return order;
}

export function canonicalOrder(graph) {
  const { acyclic, inCycle, cycles } = partition(graph);
  return { order: kahn(graph, acyclic, inCycle, () => 0), cycles, inCycle };
}

export function shuffledOrder(graph, random) {
  const { acyclic, inCycle, cycles } = partition(graph);
  return {
    order: kahn(graph, acyclic, inCycle, (length) => Math.floor(random() * length)),
    cycles,
    inCycle,
  };
}

/** True when every cell appears after everything it reads. */
export function isValidOrder(graph, order, inCycle = new Set()) {
  const seen = new Set();
  for (const node of order) {
    for (const source of graph.reads(node)) {
      if (inCycle.has(source)) continue;
      if (!seen.has(source)) return { valid: false, node, missing: source };
    }
    seen.add(node);
  }
  return { valid: true };
}
