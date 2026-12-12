/**
 * Fixed-point decimal on BigInt at a scale the model declares. Arithmetic is
 * exact up to the scale and rounds half to even at one declared place, so two
 * evaluations of the same graph produce the same digits whatever order the
 * nodes were visited in.
 */

import { ArithmeticError } from './errors.js';

export const MAX_SCALE = 18;
const TEN = 10n;

function pow10(exponent) {
  let out = 1n;
  for (let i = 0; i < exponent; i += 1) out *= TEN;
  return out;
}

const POW = Array.from({ length: MAX_SCALE + 1 }, (_, i) => pow10(i));

export function assertScale(scale) {
  if (!Number.isSafeInteger(scale) || scale < 0 || scale > MAX_SCALE) {
    throw new ArithmeticError(`scale must be an integer in 0..${MAX_SCALE}`, { scale });
  }
  return scale;
}

export function unit(scale) {
  return POW[assertScale(scale)];
}

/** Rounds half to even: the tie goes to the even digit, so it does not drift upward. */
function divideRounded(numerator, denominator) {
  if (denominator === 0n) throw new ArithmeticError('division by zero');
  const negative = numerator < 0n !== denominator < 0n;
  const absNumerator = numerator < 0n ? -numerator : numerator;
  const absDenominator = denominator < 0n ? -denominator : denominator;
  const quotient = absNumerator / absDenominator;
  const remainder = absNumerator % absDenominator;
  const twice = remainder * 2n;
  let rounded = quotient;
  if (twice > absDenominator) rounded = quotient + 1n;
  else if (twice === absDenominator && quotient % 2n === 1n) rounded = quotient + 1n;
  return negative ? -rounded : rounded;
}

export function fromInteger(value, scale) {
  if (!Number.isSafeInteger(value)) {
    throw new ArithmeticError('only safe integers convert without a scale', { value });
  }
  return BigInt(value) * unit(scale);
}

/** Parses a decimal literal exactly: no float ever stands between the text and the units. */
export function fromText(text, scale) {
  assertScale(scale);
  const trimmed = String(text).trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) {
    throw new ArithmeticError(`not a decimal literal: ${text}`, { text });
  }
  const negative = trimmed.startsWith('-');
  const body = trimmed.replace(/^[+-]/, '');
  const [whole, fraction = ''] = body.split('.');
  const padded = (fraction + '0'.repeat(scale)).slice(0, scale);
  const dropped = fraction.slice(scale);
  let units = BigInt(whole || '0') * unit(scale) + BigInt(padded || '0');
  if (dropped.length > 0) {
    units = divideRounded(units * pow10(dropped.length) + BigInt(dropped), pow10(dropped.length));
  }
  return negative ? -units : units;
}

export function toText(units, scale) {
  assertScale(scale);
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const whole = absolute / unit(scale);
  if (scale === 0) return `${negative ? '-' : ''}${whole}`;
  const fraction = (absolute % unit(scale)).toString().padStart(scale, '0').replace(/0+$/, '');
  const sign = negative && (whole !== 0n || fraction.length > 0) ? '-' : '';
  return fraction.length === 0 ? `${sign}${whole}` : `${sign}${whole}.${fraction}`;
}

export function add(left, right) {
  return left + right;
}

export function subtract(left, right) {
  return left - right;
}

export function multiply(left, right, scale) {
  return divideRounded(left * right, unit(scale));
}

export function divide(left, right, scale) {
  if (right === 0n) throw new ArithmeticError('division by zero');
  return divideRounded(left * unit(scale), right);
}

export function negate(value) {
  return -value;
}

export function absolute(value) {
  return value < 0n ? -value : value;
}

export function compare(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** Rounds to `places` decimal digits, keeping the value at the model scale. */
export function roundTo(units, places, scale) {
  assertScale(scale);
  if (!Number.isSafeInteger(places) || places < 0 || places > scale) {
    throw new ArithmeticError(`places must be an integer in 0..${scale}`, { places });
  }
  const factor = POW[scale - places];
  return divideRounded(units, factor) * factor;
}

export function isZero(units) {
  return units === 0n;
}

/** Only for display in reports; nothing on the evaluation path reads this. */
export function toNumber(units, scale) {
  return Number(toText(units, scale));
}
