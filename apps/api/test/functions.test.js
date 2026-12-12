import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describe, lookup, names, volatileNames } from '../src/functions/table.js';
import { evaluateFormula } from './_fixture.js';

const CELLS = {
  A1: 10,
  A2: 20,
  A3: 30,
  A4: 'text',
  A5: null,
  B1: true,
  B2: false,
  C1: '=1/0',
  D1: 2.5,
  D2: -4.5,
};

const value = (formula) => evaluateFormula(formula, CELLS).display;

test('aggregates read a range row-major and skip what is not a number', () => {
  assert.equal(value('=SUM(A1:A5)'), '60');
  assert.equal(value('=COUNT(A1:A5)'), '3', 'text and blank are not counted');
  assert.equal(value('=COUNTA(A1:A5)'), '4', 'text is present even though it is not a number');
  assert.equal(value('=AVERAGE(A1:A3)'), '20');
  assert.equal(value('=MIN(A1:A3)'), '10');
  assert.equal(value('=MAX(A1:A3)'), '30');
  assert.equal(value('=PRODUCT(A1:A3)'), '6000');
});

test('an aggregate over nothing numeric answers rather than dividing by zero silently', () => {
  assert.equal(value('=SUM(A4:A5)'), '0');
  assert.equal(value('=AVERAGE(A4:A5)'), '#DIV/0!');
  assert.equal(value('=COUNT(A4:A5)'), '0');
});

test('an error inside a range reaches the aggregate', () => {
  assert.equal(value('=SUM(C1:C1)'), '#DIV/0!');
  assert.equal(value('=SUM(A1, C1)'), '#DIV/0!');
});

test('a range handed to a function expecting one value is refused', () => {
  assert.equal(value('=ROUND(A1:A3, 0)'), '#VALUE!');
  assert.equal(value('=ABS(A1:A2)'), '#VALUE!');
  assert.equal(value('=ABS(A1:A1)'), '10', 'a range of one cell is one value');
});

test('rounding and truncation go the way they are declared to', () => {
  assert.equal(value('=ROUND(D1, 0)'), '2', 'half to even');
  assert.equal(value('=ROUND(3.5, 0)'), '4');
  assert.equal(value('=INT(D1)'), '2');
  assert.equal(value('=INT(D2)'), '-5', 'towards minus infinity');
  assert.equal(value('=CEILING(D1)'), '3');
  assert.equal(value('=FLOOR(D1)'), '2');
  assert.equal(value('=ROUND(1, 9)'), '#NUM!', 'more places than the model scale');
});

test('MOD takes the sign of its divisor and refuses zero', () => {
  assert.equal(value('=MOD(7, 3)'), '1');
  assert.equal(value('=MOD(-7, 3)'), '2');
  assert.equal(value('=MOD(7, -3)'), '-2');
  assert.equal(value('=MOD(7, 0)'), '#DIV/0!');
});

test('POWER handles a negative exponent and refuses an impossible one', () => {
  assert.equal(value('=POWER(2, 10)'), '1024');
  assert.equal(value('=POWER(2, -2)'), '0.25');
  assert.equal(value('=POWER(0, -1)'), '#DIV/0!');
  assert.equal(value('=POWER(2, 0)'), '1');
  assert.equal(value('=POWER(2, 100)'), '#NUM!', 'outside the declared exponent range');
  assert.equal(value('=2 ^ 8'), '256', 'the operator goes through the same function');
});

test('SIGN and ABS agree on zero', () => {
  assert.equal(value('=SIGN(D2)'), '-1');
  assert.equal(value('=SIGN(0)'), '0');
  assert.equal(value('=ABS(D2)'), '4.5');
});

test('IF returns a branch, and omitting the third gives FALSE', () => {
  assert.equal(value('=IF(A1 > 5, "big", "small")'), 'big');
  assert.equal(value('=IF(A1 > 500, "big", "small")'), 'small');
  assert.equal(value('=IF(A1 > 500, "big")'), 'FALSE');
  assert.equal(value('=IF(A4, 1, 2)'), '#VALUE!', 'text that is not TRUE or FALSE is not a condition');
  assert.equal(value('=IF(A5, 1, 2)'), '2', 'a blank condition is false');
});

test('AND and OR skip blanks and surface an error', () => {
  assert.equal(value('=AND(B1, B1)'), 'TRUE');
  assert.equal(value('=AND(B1, B2)'), 'FALSE');
  assert.equal(value('=OR(B1, B2)'), 'TRUE');
  assert.equal(value('=AND(B1, A5)'), 'TRUE', 'the blank is skipped');
  assert.equal(value('=OR(B2, C1)'), '#DIV/0!');
  assert.equal(value('=NOT(B2)'), 'TRUE');
});

test('IFERROR substitutes only for an error', () => {
  assert.equal(value('=IFERROR(C1, 0)'), '0');
  assert.equal(value('=IFERROR(A1, 0)'), '10');
  assert.equal(value('=ISERROR(C1)'), 'TRUE');
  assert.equal(value('=ISERROR(A1)'), 'FALSE');
});

test('the predicates report the kind of a value', () => {
  assert.equal(value('=ISBLANK(A5)'), 'TRUE');
  assert.equal(value('=ISBLANK(A1)'), 'FALSE');
  assert.equal(value('=ISNUMBER(A1)'), 'TRUE');
  assert.equal(value('=ISNUMBER(A4)'), 'FALSE');
  assert.equal(value('=ISTEXT(A4)'), 'TRUE');
});

test('text functions count positions from one', () => {
  assert.equal(value('=LEN("abcd")'), '4');
  assert.equal(value('=LEFT("abcd", 2)'), 'ab');
  assert.equal(value('=RIGHT("abcd", 2)'), 'cd');
  assert.equal(value('=RIGHT("abcd", 0)'), '');
  assert.equal(value('=MID("abcd", 2, 2)'), 'bc');
  assert.equal(value('=UPPER("ab")'), 'AB');
  assert.equal(value('=LOWER("AB")'), 'ab');
  assert.equal(value('=TRIM("  a   b  ")'), 'a b');
  assert.equal(value('=FIND("c", "abcd")'), '3');
  assert.equal(value('=FIND("z", "abcd")'), '#VALUE!');
});

test('CONCAT and the ampersand render a number the way the model displays it', () => {
  assert.equal(value('=CONCAT("n=", A1)'), 'n=10');
  assert.equal(value('="n=" & A1'), 'n=10');
  assert.equal(value('=CONCAT(B1, "/", A5)'), 'TRUE/');
  assert.equal(value('="x" & C1'), '#DIV/0!');
});

test('a call with the wrong number of arguments is refused by the table, not the body', () => {
  assert.equal(value('=ABS()'), '#VALUE!');
  assert.equal(value('=ABS(1, 2)'), '#VALUE!');
  assert.equal(value('=GENERATION(1)'), '#VALUE!');
  assert.equal(value('=INVENTED(1)'), '#NAME?');
});

test('the volatile functions are a declared list, and GENERATION reads the pass', () => {
  assert.deepEqual(volatileNames(), ['GENERATION']);
  assert.equal(evaluateFormula('=GENERATION()', CELLS, { generation: 7 }).display, '7');
  assert.equal(value('=MODEL()'), 'probe');
  assert.equal(lookup('GENERATION').volatile, true);
  assert.equal(lookup('SUM').volatile, false);
  assert.equal(lookup('NOT_A_FUNCTION'), null);
});

test('the registry describes every function once, with its arity', () => {
  const described = describe();
  assert.equal(described.length, names().length);
  assert.equal(new Set(described.map((entry) => entry.name)).size, described.length);
  const round = described.find((entry) => entry.name === 'ROUND');
  assert.deepEqual([round.minArgs, round.maxArgs], [2, 2]);
  const sum = described.find((entry) => entry.name === 'SUM');
  assert.equal(sum.maxArgs, null, 'a variadic function reports no maximum');
});
