/** Scalar arithmetic. Every rounding here is the one declared in `decimal.js`. */

import { absolute, divide, fromInteger, multiply, roundTo, subtract, unit } from '../decimal.js';
import { ERRORS, error, number } from '../values.js';
import { integerOf, unitsOf } from './arguments.js';

function truncateToWhole(units, scale) {
  const divisor = unit(scale);
  const whole = units / divisor;
  const towardZero = whole * divisor;
  return towardZero;
}

export const MATH = {
  ABS: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const coerced = unitsOf(value, scale);
      if (coerced.failure) return coerced.failure;
      return number(absolute(coerced.units));
    },
  },

  SIGN: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const coerced = unitsOf(value, scale);
      if (coerced.failure) return coerced.failure;
      if (coerced.units === 0n) return number(0n);
      return number(fromInteger(coerced.units > 0n ? 1 : -1, scale));
    },
  },

  ROUND: {
    minArgs: 2,
    maxArgs: 2,
    apply([value, places], { scale }) {
      const coerced = unitsOf(value, scale);
      if (coerced.failure) return coerced.failure;
      const digits = integerOf(places, scale, { min: 0, max: scale });
      if (digits.failure) return digits.failure;
      return number(roundTo(coerced.units, digits.integer, scale));
    },
  },

  INT: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const coerced = unitsOf(value, scale);
      if (coerced.failure) return coerced.failure;
      const truncated = truncateToWhole(coerced.units, scale);
      if (coerced.units < 0n && truncated !== coerced.units) {
        return number(subtract(truncated, unit(scale)));
      }
      return number(truncated);
    },
  },

  MOD: {
    minArgs: 2,
    maxArgs: 2,
    apply([left, right], { scale }) {
      const a = unitsOf(left, scale);
      if (a.failure) return a.failure;
      const b = unitsOf(right, scale);
      if (b.failure) return b.failure;
      if (b.units === 0n) return error(ERRORS.DIVIDE);
      const remainder = a.units % b.units;
      if (remainder !== 0n && remainder < 0n !== b.units < 0n) {
        return number(remainder + b.units);
      }
      return number(remainder);
    },
  },

  POWER: {
    minArgs: 2,
    maxArgs: 2,
    apply([base, exponent], { scale }) {
      const a = unitsOf(base, scale);
      if (a.failure) return a.failure;
      const times = integerOf(exponent, scale, { min: -32, max: 32 });
      if (times.failure) return times.failure;
      if (times.integer === 0) return number(fromInteger(1, scale));
      if (a.units === 0n && times.integer < 0) return error(ERRORS.DIVIDE);
      let result = fromInteger(1, scale);
      for (let i = 0; i < Math.abs(times.integer); i += 1) {
        result = multiply(result, a.units, scale);
      }
      if (times.integer < 0) return number(divide(fromInteger(1, scale), result, scale));
      return number(result);
    },
  },

  CEILING: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      const coerced = unitsOf(value, scale);
      if (coerced.failure) return coerced.failure;
      const truncated = truncateToWhole(coerced.units, scale);
      if (coerced.units > 0n && truncated !== coerced.units) {
        return number(truncated + unit(scale));
      }
      return number(truncated);
    },
  },

  FLOOR: {
    minArgs: 1,
    maxArgs: 1,
    apply([value], { scale }) {
      return MATH.INT.apply([value], { scale });
    },
  },
};
