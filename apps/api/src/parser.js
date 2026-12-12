/**
 * Precedence-climbing parser. Binding powers are declared in one table, so the
 * precedence of the language is readable in eight lines rather than inferred
 * from the shape of the recursion.
 */

import { SyntaxErrorAt } from './errors.js';
import { TOKEN, tokenise } from './lexer.js';
import {
  binaryNode,
  booleanNode,
  callNode,
  nameNode,
  numberNode,
  rangeNode,
  referenceNode,
  textNode,
  unaryNode,
} from './ast.js';
import { parseReference } from './address.js';

const BINDING = Object.freeze({
  '=': 1,
  '<>': 1,
  '<': 1,
  '<=': 1,
  '>': 1,
  '>=': 1,
  '&': 2,
  '+': 3,
  '-': 3,
  '*': 4,
  '/': 4,
  '^': 6,
});

const RIGHT_ASSOCIATIVE = new Set(['^']);
const UNARY_BINDING = 5;

export function parseFormula(source, defaultSheet) {
  const tokens = tokenise(source);
  let position = 0;

  const peek = () => tokens[position];
  const next = () => tokens[position++];

  function expect(type, what) {
    const token = peek();
    if (token.type !== type) {
      throw new SyntaxErrorAt(`expected ${what}`, { at: token.at, source, found: token.value });
    }
    return next();
  }

  function parsePrimary() {
    const token = next();
    switch (token.type) {
      case TOKEN.NUMBER:
        return numberNode(token.value);
      case TOKEN.TEXT:
        return textNode(token.value);
      case TOKEN.OPEN: {
        const inner = parseExpression(0);
        expect(TOKEN.CLOSE, 'a closing parenthesis');
        return inner;
      }
      case TOKEN.OPERATOR: {
        if (token.value !== '-' && token.value !== '+') {
          throw new SyntaxErrorAt(`operator ${token.value} needs a left operand`, {
            at: token.at,
            source,
          });
        }
        return unaryNode(token.value, parseExpression(UNARY_BINDING));
      }
      case TOKEN.REFERENCE: {
        const from = parseReference(token.value, defaultSheet);
        if (peek().type === TOKEN.COLON) {
          next();
          const second = expect(TOKEN.REFERENCE, 'the end of a range');
          return rangeNode(from, parseReference(second.value, from.sheet));
        }
        return referenceNode(from);
      }
      case TOKEN.IDENTIFIER: {
        const upper = token.value.toUpperCase();
        if (peek().type === TOKEN.OPEN) {
          next();
          const args = [];
          if (peek().type !== TOKEN.CLOSE) {
            for (;;) {
              args.push(parseExpression(0));
              if (peek().type !== TOKEN.COMMA) break;
              next();
            }
          }
          expect(TOKEN.CLOSE, 'a closing parenthesis');
          return callNode(upper, args);
        }
        if (upper === 'TRUE') return booleanNode(true);
        if (upper === 'FALSE') return booleanNode(false);
        return nameNode(token.value);
      }
      default:
        throw new SyntaxErrorAt('expected a value', { at: token.at, source, found: token.value });
    }
  }

  function parseExpression(minimum) {
    let left = parsePrimary();
    for (;;) {
      const token = peek();
      if (token.type === TOKEN.OPERATOR && token.value === '%') {
        next();
        left = binaryNode('/', left, numberNode('100'));
        continue;
      }
      if (token.type !== TOKEN.OPERATOR) break;
      const binding = BINDING[token.value];
      if (binding === undefined || binding < minimum) break;
      next();
      const nextMinimum = RIGHT_ASSOCIATIVE.has(token.value) ? binding : binding + 1;
      left = binaryNode(token.value, left, parseExpression(nextMinimum));
    }
    return left;
  }

  const expression = parseExpression(0);
  const trailing = peek();
  if (trailing.type !== TOKEN.END) {
    throw new SyntaxErrorAt('unexpected trailing input', {
      at: trailing.at,
      source,
      found: trailing.value,
    });
  }
  return expression;
}

/** A cell holds a formula when its source starts with `=`. */
export function isFormula(source) {
  return typeof source === 'string' && source.trimStart().startsWith('=');
}

export function parseCellSource(source, defaultSheet) {
  const body = source.trimStart().slice(1);
  if (body.trim().length === 0) {
    throw new SyntaxErrorAt('formula is empty', { at: 1, source });
  }
  return parseFormula(body, defaultSheet);
}
