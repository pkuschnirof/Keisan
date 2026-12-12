/**
 * Cell values. Five kinds and one of them is an error, because an error is a
 * value that propagates rather than an exception that unwinds: a single bad
 * cell must not stop the rest of the model from being evaluated.
 */

import { compare as compareUnits, fromText, toText } from './decimal.js';

export const ERRORS = Object.freeze({
  DIVIDE: '#DIV/0!',
  VALUE: '#VALUE!',
  REFERENCE: '#REF!',
  NAME: '#NAME?',
  CYCLE: '#CYCLE!',
  NUMBER: '#NUM!',
});

const ERROR_CODES = new Set(Object.values(ERRORS));

export const BLANK = Object.freeze({ kind: 'blank' });

export function number(units) {
  if (typeof units !== 'bigint') throw new TypeError('a number value holds scaled units');
  return Object.freeze({ kind: 'number', units });
}

export function text(value) {
  return Object.freeze({ kind: 'text', value: String(value) });
}

export function boolean(value) {
  return Object.freeze({ kind: 'boolean', value: Boolean(value) });
}

export function error(code, from = null) {
  if (!ERROR_CODES.has(code)) throw new TypeError(`unknown error value ${code}`);
  return Object.freeze({ kind: 'error', code, from });
}

export function isError(value) {
  return value.kind === 'error';
}

export function isBlank(value) {
  return value.kind === 'blank';
}

/** The first error among the arguments, so a propagation rule is one call. */
export function firstError(values) {
  for (const value of values) if (isError(value)) return value;
  return null;
}

/**
 * Numeric coercion. Blank is zero, a boolean is one or zero, and text is a
 * number only when it is a decimal literal -- otherwise it is a `#VALUE!`
 * rather than a silent zero.
 */
export function toUnits(value, scale) {
  switch (value.kind) {
    case 'number':
      return { units: value.units };
    case 'blank':
      return { units: 0n };
    case 'boolean':
      return { units: value.value ? fromText('1', scale) : 0n };
    case 'text':
      try {
        return { units: fromText(value.value, scale) };
      } catch {
        return { failure: error(ERRORS.VALUE) };
      }
    default:
      return { failure: value };
  }
}

export function toBoolean(value) {
  switch (value.kind) {
    case 'boolean':
      return { value: value.value };
    case 'number':
      return { value: value.units !== 0n };
    case 'blank':
      return { value: false };
    case 'text': {
      const upper = value.value.trim().toUpperCase();
      if (upper === 'TRUE') return { value: true };
      if (upper === 'FALSE') return { value: false };
      return { failure: error(ERRORS.VALUE) };
    }
    default:
      return { failure: value };
  }
}

export function toDisplayText(value, scale) {
  switch (value.kind) {
    case 'number':
      return toText(value.units, scale);
    case 'text':
      return value.value;
    case 'boolean':
      return value.value ? 'TRUE' : 'FALSE';
    case 'blank':
      return '';
    default:
      return value.code;
  }
}

/** Total order for comparison operators: numbers, then text, then booleans. */
export function compareValues(left, right, scale) {
  if (left.kind === 'text' && right.kind === 'text') {
    if (left.value === right.value) return { order: 0 };
    return { order: left.value < right.value ? -1 : 1 };
  }
  if (left.kind === 'boolean' && right.kind === 'boolean') {
    return { order: Number(left.value) - Number(right.value) };
  }
  const a = toUnits(left, scale);
  if (a.failure) return { failure: a.failure };
  const b = toUnits(right, scale);
  if (b.failure) return { failure: b.failure };
  return { order: compareUnits(a.units, b.units) };
}

/** The form every comparison of two evaluations is made on. */
export function canonical(value, scale) {
  switch (value.kind) {
    case 'number':
      return `n:${toText(value.units, scale)}`;
    case 'text':
      return `t:${JSON.stringify(value.value)}`;
    case 'boolean':
      return `b:${value.value ? 1 : 0}`;
    case 'blank':
      return 'z:';
    default:
      return `e:${value.code}`;
  }
}

export function fromJson(raw, scale) {
  if (raw === null || raw === undefined) return BLANK;
  if (typeof raw === 'boolean') return boolean(raw);
  if (typeof raw === 'number') return number(fromText(String(raw), scale));
  if (typeof raw === 'string') {
    if (ERROR_CODES.has(raw)) return error(raw);
    return text(raw);
  }
  throw new TypeError(`no value for ${typeof raw}`);
}

export function toJson(value, scale) {
  switch (value.kind) {
    case 'number':
      return { kind: 'number', text: toText(value.units, scale) };
    case 'text':
      return { kind: 'text', text: value.value };
    case 'boolean':
      return { kind: 'boolean', value: value.value };
    case 'blank':
      return { kind: 'blank' };
    default:
      return { kind: 'error', code: value.code, from: value.from };
  }
}
