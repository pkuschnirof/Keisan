import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatRange, formatReference, parseReference, range } from '../src/address.js';
import { NODE, format } from '../src/ast.js';
import { tokenise, TOKEN } from '../src/lexer.js';
import { isFormula, parseCellSource, parseFormula } from '../src/parser.js';

const show = (node) =>
  format(node, formatReference, (from, to) => formatRange(range(from, to)));

const parse = (source) => parseFormula(source, 'S');

test('precedence is what the table declares', () => {
  assert.equal(show(parse('1 + 2 * 3')), '(1 + (2 * 3))');
  assert.equal(show(parse('(1 + 2) * 3')), '((1 + 2) * 3)');
  assert.equal(show(parse('1 + 2 - 3')), '((1 + 2) - 3)');
  assert.equal(show(parse('2 * 3 / 4')), '((2 * 3) / 4)');
  assert.equal(show(parse('1 < 2 + 3')), '(1 < (2 + 3))');
  assert.equal(show(parse('"a" & "b" & "c"')), '(("a" & "b") & "c")');
});

test('exponentiation groups to the right, the other operators to the left', () => {
  assert.equal(show(parse('2 ^ 3 ^ 2')), '(2 ^ (3 ^ 2))');
  assert.equal(show(parse('2 - 3 - 4')), '((2 - 3) - 4)');
});

test('a unary sign binds tighter than multiplication and looser than a power', () => {
  assert.equal(show(parse('-2 * 3')), '(-2 * 3)');
  assert.equal(show(parse('1 - -2')), '(1 - -2)');
  assert.equal(show(parse('-A1')), '-S!A1');
});

test('a percent sign is a division by one hundred', () => {
  assert.equal(show(parse('5%')), '(5 / 100)');
  assert.equal(show(parse('A1 * 5%')), '(S!A1 * (5 / 100))');
});

test('a reference with no sheet is read on the sheet the formula lives on', () => {
  const node = parse('A1');
  assert.equal(node.type, NODE.REFERENCE);
  assert.equal(formatReference(node.address), 'S!A1');
  assert.equal(formatReference(parseFormula('A1', 'Other').address), 'Other!A1');
});

test('a range takes its sheet from its left end', () => {
  const node = parse('Sales!B2:D5');
  assert.equal(node.type, NODE.RANGE);
  assert.equal(show(node), 'Sales!B2:D5');
  assert.equal(show(parse('B2:D5')), 'S!B2:D5');
});

test('a call keeps its arguments in the order they were written', () => {
  const node = parse('IF(A1 > 0, SUM(B1:B9), -1)');
  assert.equal(node.type, NODE.CALL);
  assert.equal(node.name, 'IF');
  assert.equal(node.args.length, 3);
  assert.equal(show(node), 'IF((S!A1 > 0), SUM(S!B1:B9), -1)');
});

test('a function name is matched without regard to case; a declared name is not', () => {
  assert.equal(parse('sum(A1:A2)').name, 'SUM');
  assert.equal(parse('Rate').name, 'Rate');
  assert.equal(parse('Rate').type, NODE.NAME);
});

test('TRUE and FALSE are literals, not names', () => {
  assert.equal(parse('TRUE').type, NODE.BOOLEAN);
  assert.equal(parse('true').value, true);
  assert.equal(parse('FALSE').value, false);
});

test('a text literal carries a doubled quote through as one', () => {
  assert.equal(parse('"a""b"').value, 'a"b');
  assert.throws(() => parse('"unclosed'), /text literal is not closed/);
});

test('a call with no arguments parses as a call', () => {
  const node = parse('GENERATION()');
  assert.equal(node.type, NODE.CALL);
  assert.deepEqual(node.args, []);
});

test('a semicolon separates arguments the way a comma does', () => {
  assert.equal(show(parse('MAX(1; 2; 3)')), show(parse('MAX(1, 2, 3)')));
});

test('a syntax error points at the character, not at the formula', () => {
  assert.throws(
    () => parse('1 + + '),
    (error) => {
      assert.equal(error.code, 'formula_syntax');
      assert.equal(typeof error.detail.at, 'number');
      return true;
    },
  );
  assert.throws(() => parse('1 2'), /unexpected trailing input/);
  assert.throws(() => parse('SUM(1,'), /expected a value/);
  assert.throws(() => parse('* 2'), /operator \* needs a left operand/);
  assert.throws(() => parse('1 # 2'), /unexpected character "#"/);
});

test('a cell holds a formula only when its source starts with an equals sign', () => {
  assert.equal(isFormula('=A1'), true);
  assert.equal(isFormula('  =A1'), true);
  assert.equal(isFormula('A1'), false);
  assert.equal(isFormula(12), false);
  assert.throws(() => parseCellSource('=  ', 'S'), /formula is empty/);
});

test('the tokeniser records the offset of every token', () => {
  const tokens = tokenise('A1 + 2');
  assert.deepEqual(
    tokens.map((token) => [token.type, token.value, token.at]),
    [
      [TOKEN.REFERENCE, 'A1', 0],
      [TOKEN.OPERATOR, '+', 3],
      [TOKEN.NUMBER, '2', 5],
      [TOKEN.END, null, 6],
    ],
  );
});

test('a formula round-trips: formatted and reparsed gives the same tree', () => {
  for (const source of [
    'IF(A1 > Threshold, ROUND(B1 * 1.5, 2), 0)',
    'SUM(Sales!B2:D5) / COUNT(A1:A9)',
    '-A1 + 2 ^ 3 - "x" & "y"',
  ]) {
    const once = parse(source);
    const twice = parse(show(once));
    assert.deepEqual(twice, once, source);
  }
});
