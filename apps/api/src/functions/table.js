/**
 * The function registry. Arity and volatility are declared here rather than
 * checked inside each implementation, so a call with the wrong number of
 * arguments is refused in one place and the set of volatile functions is a
 * list somebody can read.
 */

import { fromInteger } from '../decimal.js';
import { ERRORS, error, number, text } from '../values.js';
import { AGGREGATE } from './aggregate.js';
import { LOGIC } from './logic.js';
import { MATH } from './math.js';
import { TEXT_FUNCTIONS } from './text.js';

/**
 * A volatile function is re-evaluated on every pass of the whole model. Its
 * value depends on the pass rather than on any cell, so it has no incoming
 * edges in the graph and nothing marks it out of date.
 */
const VOLATILE = {
  GENERATION: {
    minArgs: 0,
    maxArgs: 0,
    volatile: true,
    apply(args, { scale, generation }) {
      return number(fromInteger(generation, scale));
    },
  },

  MODEL: {
    minArgs: 0,
    maxArgs: 0,
    apply(args, { modelName }) {
      return text(modelName);
    },
  },
};

const REGISTRY = new Map(
  Object.entries({ ...AGGREGATE, ...MATH, ...LOGIC, ...TEXT_FUNCTIONS, ...VOLATILE }).map(
    ([name, definition]) => [
      name,
      Object.freeze({
        name,
        minArgs: definition.minArgs ?? 0,
        maxArgs: definition.maxArgs ?? Number.MAX_SAFE_INTEGER,
        volatile: definition.volatile === true,
        apply: definition.apply,
      }),
    ],
  ),
);

export function lookup(name) {
  return REGISTRY.get(name) ?? null;
}

export function isVolatile(name) {
  return REGISTRY.get(name)?.volatile === true;
}

export function names() {
  return [...REGISTRY.keys()].sort();
}

export function volatileNames() {
  return names().filter(isVolatile);
}

export function describe() {
  return names().map((name) => {
    const definition = REGISTRY.get(name);
    return {
      name,
      minArgs: definition.minArgs,
      maxArgs: definition.maxArgs === Number.MAX_SAFE_INTEGER ? null : definition.maxArgs,
      volatile: definition.volatile,
    };
  });
}

/** Applies a call, with arity refused before the implementation sees anything. */
export function call(name, args, context) {
  const definition = REGISTRY.get(name);
  if (!definition) return error(ERRORS.NAME);
  if (args.length < definition.minArgs || args.length > definition.maxArgs) {
    return error(ERRORS.VALUE);
  }
  return definition.apply(args, context);
}
