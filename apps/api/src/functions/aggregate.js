/** Functions over a set of cells. The order a range is read in is row-major and fixed. */

import { add, divide, multiply } from '../decimal.js';
import { ERRORS, error, isBlank, number } from '../values.js';
import { flatten, numbers } from './arguments.js';
import { fromInteger } from '../decimal.js';

export const AGGREGATE = {
  SUM: {
    minArgs: 1,
    apply(args, { scale }) {
      const collected = numbers(args, scale);
      if (collected.failure) return collected.failure;
      return number(collected.units.reduce((total, value) => add(total, value), 0n));
    },
  },

  PRODUCT: {
    minArgs: 1,
    apply(args, { scale }) {
      const collected = numbers(args, scale);
      if (collected.failure) return collected.failure;
      if (collected.units.length === 0) return number(0n);
      return number(
        collected.units.reduce((total, value) => multiply(total, value, scale), fromInteger(1, scale)),
      );
    },
  },

  AVERAGE: {
    minArgs: 1,
    apply(args, { scale }) {
      const collected = numbers(args, scale);
      if (collected.failure) return collected.failure;
      if (collected.units.length === 0) return error(ERRORS.DIVIDE);
      const total = collected.units.reduce((sum, value) => add(sum, value), 0n);
      return number(divide(total, fromInteger(collected.units.length, scale), scale));
    },
  },

  MIN: {
    minArgs: 1,
    apply(args, { scale }) {
      const collected = numbers(args, scale);
      if (collected.failure) return collected.failure;
      if (collected.units.length === 0) return number(0n);
      return number(collected.units.reduce((best, value) => (value < best ? value : best)));
    },
  },

  MAX: {
    minArgs: 1,
    apply(args, { scale }) {
      const collected = numbers(args, scale);
      if (collected.failure) return collected.failure;
      if (collected.units.length === 0) return number(0n);
      return number(collected.units.reduce((best, value) => (value > best ? value : best)));
    },
  },

  COUNT: {
    minArgs: 1,
    apply(args, { scale }) {
      const collected = numbers(args, scale);
      if (collected.failure) return collected.failure;
      return number(fromInteger(collected.units.length, scale));
    },
  },

  COUNTA: {
    minArgs: 1,
    apply(args, { scale }) {
      const values = flatten(args);
      const filled = values.filter((value) => !isBlank(value));
      return number(fromInteger(filled.length, scale));
    },
  },
};
