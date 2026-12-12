/**
 * Conditions and error handling. `IF` and `IFERROR` receive their branches
 * already evaluated: evaluation here has no side effects, so there is nothing
 * to gain from deferring a branch and the dependency set stays the whole
 * formula rather than depending on a value.
 */

import { ERRORS, BLANK, boolean, error, isBlank, isError, toBoolean } from '../values.js';
import { flatten, single } from './arguments.js';

function conditionOf(argument) {
  const only = single(argument);
  if (only.failure) return only;
  if (isError(only.value)) return { failure: only.value };
  return toBoolean(only.value);
}

export const LOGIC = {
  IF: {
    minArgs: 2,
    maxArgs: 3,
    apply([condition, whenTrue, whenFalse]) {
      const decided = conditionOf(condition);
      if (decided.failure) return decided.failure;
      if (decided.value) return single(whenTrue).value ?? BLANK;
      if (whenFalse === undefined) return boolean(false);
      return single(whenFalse).value ?? BLANK;
    },
  },

  AND: {
    minArgs: 1,
    apply(args) {
      let answer = true;
      for (const value of flatten(args)) {
        if (isError(value)) return value;
        if (isBlank(value)) continue;
        const decided = toBoolean(value);
        if (decided.failure) return decided.failure;
        answer = answer && decided.value;
      }
      return boolean(answer);
    },
  },

  OR: {
    minArgs: 1,
    apply(args) {
      let answer = false;
      for (const value of flatten(args)) {
        if (isError(value)) return value;
        if (isBlank(value)) continue;
        const decided = toBoolean(value);
        if (decided.failure) return decided.failure;
        answer = answer || decided.value;
      }
      return boolean(answer);
    },
  },

  NOT: {
    minArgs: 1,
    maxArgs: 1,
    apply([value]) {
      const decided = conditionOf(value);
      if (decided.failure) return decided.failure;
      return boolean(!decided.value);
    },
  },

  IFERROR: {
    minArgs: 2,
    maxArgs: 2,
    apply([value, fallback]) {
      const only = single(value);
      if (only.failure) return single(fallback).value ?? BLANK;
      if (isError(only.value)) return single(fallback).value ?? BLANK;
      return only.value;
    },
  },

  ISERROR: {
    minArgs: 1,
    maxArgs: 1,
    apply([value]) {
      const only = single(value);
      if (only.failure) return boolean(true);
      return boolean(isError(only.value));
    },
  },

  ISBLANK: {
    minArgs: 1,
    maxArgs: 1,
    apply([value]) {
      const only = single(value);
      if (only.failure) return only.failure;
      return boolean(isBlank(only.value));
    },
  },

  ISNUMBER: {
    minArgs: 1,
    maxArgs: 1,
    apply([value]) {
      const only = single(value);
      if (only.failure) return only.failure;
      return boolean(only.value.kind === 'number');
    },
  },

  ISTEXT: {
    minArgs: 1,
    maxArgs: 1,
    apply([value]) {
      const only = single(value);
      if (only.failure) return only.failure;
      return boolean(only.value.kind === 'text');
    },
  },

  NA: {
    minArgs: 0,
    maxArgs: 0,
    apply() {
      return error(ERRORS.VALUE);
    },
  },
};
