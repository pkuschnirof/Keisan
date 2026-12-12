/** Text functions. Positions are one-based, which is what a formula writer expects. */

import { fromInteger } from '../decimal.js';
import { ERRORS, error, isError, number, text, toDisplayText } from '../values.js';
import { flatten, integerOf, single } from './arguments.js';

function textOf(argument, scale) {
  const only = single(argument);
  if (only.failure) return only;
  if (isError(only.value)) return { failure: only.value };
  return { text: toDisplayText(only.value, scale) };
}

export const TEXT_FUNCTIONS = {
  CONCAT: {
    minArgs: 1,
    apply(args, { scale }) {
      let joined = '';
      for (const value of flatten(args)) {
        if (isError(value)) return value;
        joined += toDisplayText(value, scale);
      }
      return text(joined);
    },
  },

  LEN: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      return number(fromInteger(read.text.length, scale));
    },
  },

  LEFT: {
    minArgs: 2,
    maxArgs: 2,
    apply([value, count], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      const take = integerOf(count, scale, { min: 0, max: 1_000_000 });
      if (take.failure) return take.failure;
      return text(read.text.slice(0, take.integer));
    },
  },

  RIGHT: {
    minArgs: 2,
    maxArgs: 2,
    apply([value, count], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      const take = integerOf(count, scale, { min: 0, max: 1_000_000 });
      if (take.failure) return take.failure;
      if (take.integer === 0) return text('');
      return text(read.text.slice(-take.integer));
    },
  },

  MID: {
    minArgs: 3,
    maxArgs: 3,
    apply([value, start, count], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      const from = integerOf(start, scale, { min: 1, max: 1_000_000 });
      if (from.failure) return from.failure;
      const take = integerOf(count, scale, { min: 0, max: 1_000_000 });
      if (take.failure) return take.failure;
      return text(read.text.slice(from.integer - 1, from.integer - 1 + take.integer));
    },
  },

  UPPER: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      return text(read.text.toUpperCase());
    },
  },

  LOWER: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      return text(read.text.toLowerCase());
    },
  },

  TRIM: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const read = textOf(value, scale);
      if (read.failure) return read.failure;
      return text(read.text.trim().replace(/\s+/g, ' '));
    },
  },

  FIND: {
    minArgs: 2,
    maxArgs: 2,
    apply([needle, haystack], { scale }) {
      const what = textOf(needle, scale);
      if (what.failure) return what.failure;
      const where = textOf(haystack, scale);
      if (where.failure) return where.failure;
      const at = where.text.indexOf(what.text);
      if (at < 0) return error(ERRORS.VALUE);
      return number(fromInteger(at + 1, scale));
    },
  },
};
