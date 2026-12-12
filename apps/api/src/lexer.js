/**
 * Tokeniser. Every token carries the offset it started at, so a syntax error
 * can point at the character rather than at the formula.
 */

import { SyntaxErrorAt } from './errors.js';

export const TOKEN = Object.freeze({
  NUMBER: 'number',
  TEXT: 'text',
  IDENTIFIER: 'identifier',
  REFERENCE: 'reference',
  OPERATOR: 'operator',
  OPEN: 'open',
  CLOSE: 'close',
  COMMA: 'comma',
  COLON: 'colon',
  END: 'end',
});

const OPERATORS = ['<=', '>=', '<>', '+', '-', '*', '/', '^', '&', '=', '<', '>', '%'];

const REFERENCE_HEAD = /^(?:'[^']+'|[A-Za-z_][A-Za-z0-9_]*)!\$?[A-Za-z]{1,3}\$?\d{1,7}/;
const LOCAL_REFERENCE = /^\$?[A-Za-z]{1,3}\$?\d{1,7}(?![A-Za-z0-9_(])/;
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_.]*/;
const NUMBER = /^(?:\d+(?:\.\d*)?|\.\d+)/;

function token(type, value, at) {
  return Object.freeze({ type, value, at });
}

export function tokenise(source) {
  const tokens = [];
  let index = 0;

  while (index < source.length) {
    const rest = source.slice(index);
    const character = source[index];

    if (/\s/.test(character)) {
      index += 1;
      continue;
    }

    if (character === '"') {
      let cursor = index + 1;
      let collected = '';
      for (;;) {
        if (cursor >= source.length) {
          throw new SyntaxErrorAt('text literal is not closed', { at: index, source });
        }
        if (source[cursor] === '"') {
          if (source[cursor + 1] === '"') {
            collected += '"';
            cursor += 2;
            continue;
          }
          cursor += 1;
          break;
        }
        collected += source[cursor];
        cursor += 1;
      }
      tokens.push(token(TOKEN.TEXT, collected, index));
      index = cursor;
      continue;
    }

    const qualified = REFERENCE_HEAD.exec(rest);
    if (qualified) {
      tokens.push(token(TOKEN.REFERENCE, qualified[0], index));
      index += qualified[0].length;
      continue;
    }

    const numeric = NUMBER.exec(rest);
    if (numeric) {
      tokens.push(token(TOKEN.NUMBER, numeric[0], index));
      index += numeric[0].length;
      continue;
    }

    const local = LOCAL_REFERENCE.exec(rest);
    if (local) {
      tokens.push(token(TOKEN.REFERENCE, local[0], index));
      index += local[0].length;
      continue;
    }

    const identifier = IDENTIFIER.exec(rest);
    if (identifier) {
      tokens.push(token(TOKEN.IDENTIFIER, identifier[0], index));
      index += identifier[0].length;
      continue;
    }

    const operator = OPERATORS.find((candidate) => rest.startsWith(candidate));
    if (operator) {
      tokens.push(token(TOKEN.OPERATOR, operator, index));
      index += operator.length;
      continue;
    }

    if (character === '(') {
      tokens.push(token(TOKEN.OPEN, '(', index));
      index += 1;
      continue;
    }
    if (character === ')') {
      tokens.push(token(TOKEN.CLOSE, ')', index));
      index += 1;
      continue;
    }
    if (character === ',' || character === ';') {
      tokens.push(token(TOKEN.COMMA, ',', index));
      index += 1;
      continue;
    }
    if (character === ':') {
      tokens.push(token(TOKEN.COLON, ':', index));
      index += 1;
      continue;
    }

    throw new SyntaxErrorAt(`unexpected character ${JSON.stringify(character)}`, {
      at: index,
      source,
    });
  }

  tokens.push(token(TOKEN.END, null, source.length));
  return tokens;
}
