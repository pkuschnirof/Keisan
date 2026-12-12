/**
 * The shape a function receives its arguments in. A reference and a range
 * arrive differently on purpose: `SUM` needs every cell of a range, and `ROUND`
 * needs to refuse one rather than silently take its first cell.
 */

import { ERRORS, error, firstError, isBlank, toUnits } from '../values.js';

export function scalarArgument(value) {
  return Object.freeze({ kind: 'scalar', value });
}

export function rangeArgument(span, cells) {
  return Object.freeze({ kind: 'range', span, cells: Object.freeze([...cells]) });
}

/** One value, or `#VALUE!` when a range was handed to a function expecting a scalar. */
export function single(argument) {
  if (argument.kind === 'scalar') return { value: argument.value };
  if (argument.cells.length === 1) return { value: argument.cells[0].value };
  return { failure: error(ERRORS.VALUE) };
}

/** Every scalar an argument list carries, ranges flattened in row-major order. */
export function flatten(args) {
  const out = [];
  for (const argument of args) {
    if (argument.kind === 'scalar') out.push(argument.value);
    else for (const cell of argument.cells) out.push(cell.value);
  }
  return out;
}

export function errorIn(args) {
  return firstError(flatten(args));
}

/** The numeric members of an argument list: blanks and text skipped, errors surfaced. */
export function numbers(args, scale) {
  const out = [];
  for (const argument of args) {
    if (argument.kind === 'scalar') {
      const value = argument.value;
      if (value.kind === 'error') return { failure: value };
      if (isBlank(value)) continue;
      const coerced = toUnits(value, scale);
      if (coerced.failure) return { failure: coerced.failure };
      out.push(coerced.units);
      continue;
    }
    for (const cell of argument.cells) {
      const value = cell.value;
      if (value.kind === 'error') return { failure: value };
      if (isBlank(value) || value.kind === 'text') continue;
      const coerced = toUnits(value, scale);
      if (coerced.failure) return { failure: coerced.failure };
      out.push(coerced.units);
    }
  }
  return { units: out };
}

export function unitsOf(argument, scale) {
  const only = single(argument);
  if (only.failure) return { failure: only.failure };
  if (only.value.kind === 'error') return { failure: only.value };
  return toUnits(only.value, scale);
}

export function integerOf(argument, scale, { min = 0, max = scale } = {}) {
  const coerced = unitsOf(argument, scale);
  if (coerced.failure) return coerced;
  const asText = coerced.units;
  const divisor = 10n ** BigInt(scale);
  if (asText % divisor !== 0n) return { failure: error(ERRORS.NUMBER) };
  const whole = Number(asText / divisor);
  if (!Number.isSafeInteger(whole) || whole < min || whole > max) {
    return { failure: error(ERRORS.NUMBER) };
  }
  return { integer: whole };
}
