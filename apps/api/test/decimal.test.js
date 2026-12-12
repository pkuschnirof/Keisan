import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  add,
  divide,
  fromInteger,
  fromText,
  multiply,
  roundTo,
  subtract,
  toText,
} from '../src/decimal.js';

const S = 6;
const at = (text) => fromText(text, S);
const show = (units) => toText(units, S);

test('a decimal literal reaches units without passing through a float', () => {
  assert.equal(show(at('0.1')), '0.1');
  assert.equal(show(add(at('0.1'), at('0.2'))), '0.3');
  assert.equal(show(at('-12.345')), '-12.345');
  assert.equal(show(at('1000000')), '1000000');
  assert.equal(show(at('.5')), '0.5');
  assert.equal(show(at('0')), '0');
  assert.equal(show(at('-0.0')), '0', 'negative zero displays as zero');
});

test('a literal with more digits than the scale rounds half to even', () => {
  assert.equal(show(at('1.0000005')), '1', 'the tie goes to the even digit, which here is zero');
  assert.equal(show(at('1.0000015')), '1.000002', 'and here the even digit is the one above');
  assert.equal(show(at('1.0000025')), '1.000002');
  assert.equal(show(at('1.00000149')), '1.000001', 'below the tie it rounds down regardless');
  assert.equal(show(at('1.00000151')), '1.000002');
});

test('text that is not a decimal literal is refused rather than coerced', () => {
  for (const bad of ['', 'abc', '1,5', '1.2.3', '1e5', '--1', '0x10', ' ']) {
    assert.throws(() => at(bad), /not a decimal literal/, `accepted ${JSON.stringify(bad)}`);
  }
});

test('multiplication is exact up to the scale and rounds once', () => {
  assert.equal(show(multiply(at('1.5'), at('2.5'), S)), '3.75');
  assert.equal(show(multiply(at('0.000001'), at('0.000001'), S)), '0');
  assert.equal(show(multiply(at('0.0000015'), at('1'), S)), '0.000002');
  assert.equal(show(multiply(at('-3'), at('2.5'), S)), '-7.5');
});

test('a product too large for a double is still exact', () => {
  const big = at('9007199254740993');
  assert.equal(show(multiply(big, at('2'), S)), '18014398509481986');
});

test('division rounds half to even and refuses a zero divisor', () => {
  assert.equal(show(divide(at('1'), at('3'), S)), '0.333333');
  assert.equal(show(divide(at('2'), at('3'), S)), '0.666667');
  assert.equal(show(divide(at('-1'), at('3'), S)), '-0.333333');
  assert.throws(() => divide(at('1'), at('0'), S), /division by zero/);
});

test('rounding to a place keeps the value at the model scale', () => {
  assert.equal(show(roundTo(at('2.5'), 0, S)), '2');
  assert.equal(show(roundTo(at('3.5'), 0, S)), '4');
  assert.equal(show(roundTo(at('-2.5'), 0, S)), '-2');
  assert.equal(show(roundTo(at('1.23456789'), 4, S)), '1.2346');
  assert.throws(() => roundTo(at('1'), 7, S), /places must be an integer in 0\.\.6/);
});

test('subtraction and the integer constructor agree with the text form', () => {
  assert.equal(show(subtract(at('10'), at('0.001'))), '9.999');
  assert.equal(show(fromInteger(42, S)), '42');
  assert.throws(() => fromInteger(1.5, S), /only safe integers/);
});

test('the same arithmetic in a different association gives the same digits', () => {
  const a = at('1.111111');
  const b = at('2.222222');
  const c = at('3.333333');
  assert.equal(show(add(add(a, b), c)), show(add(a, add(b, c))));
  assert.equal(
    show(multiply(multiply(a, b, S), c, S)) === show(multiply(a, multiply(b, c, S), S)),
    false,
    'rounding at each product is not associative, which is why a pass rounds where it is declared to',
  );
});

test('a scale outside the supported range is refused', () => {
  assert.throws(() => fromText('1', 19), /scale must be an integer in 0\.\.18/);
  assert.throws(() => fromText('1', -1), /scale must be an integer/);
  assert.equal(toText(fromText('12', 0), 0), '12', 'a scale of zero is whole numbers');
});
