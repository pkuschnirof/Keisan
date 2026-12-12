/**
 * Reads a model document into a workbook. Anything the loader cannot translate
 * fails here with the cell it was reading, rather than loading and leaving a
 * hole to be discovered by whoever writes to it.
 */

import { readFileSync } from 'node:fs';

import { cellKey, parseReference, range } from '../address.js';
import { assertScale } from '../decimal.js';
import { ModelError } from '../errors.js';
import { Workbook } from './workbook.js';

const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const SHEET_PATTERN = /^[A-Za-z_][A-Za-z0-9_ ]{0,63}$/;
const DEFAULT_SCALE = 6;

export function loadModel(document) {
  if (document === null || typeof document !== 'object' || Array.isArray(document)) {
    throw new ModelError('model must be an object');
  }
  if (typeof document.name !== 'string' || !NAME_PATTERN.test(document.name)) {
    throw new ModelError(`model name must match ${NAME_PATTERN}`, { name: document.name });
  }
  const scale = assertScale(document.scale ?? DEFAULT_SCALE);
  if (document.sheets === null || typeof document.sheets !== 'object' || Array.isArray(document.sheets)) {
    throw new ModelError('model.sheets must be an object');
  }

  const workbook = new Workbook({ name: document.name, scale });

  for (const [sheetName, declaration] of Object.entries(document.sheets)) {
    if (!SHEET_PATTERN.test(sheetName)) {
      throw new ModelError(`sheet name must match ${SHEET_PATTERN}`, { sheet: sheetName });
    }
    if (declaration === null || typeof declaration !== 'object' || !declaration.cells) {
      throw new ModelError(`sheets.${sheetName} needs a cells object`, { sheet: sheetName });
    }
    workbook.sheet(sheetName, { create: true });

    for (const [reference, source] of Object.entries(declaration.cells)) {
      let address;
      try {
        address = parseReference(reference, sheetName);
      } catch (cause) {
        throw new ModelError(`sheets.${sheetName}.cells has a key that is not a cell`, {
          sheet: sheetName,
          reference,
          cause: cause.message,
        });
      }
      if (address.sheet !== sheetName) {
        throw new ModelError(`a cell of ${sheetName} cannot be addressed on ${address.sheet}`, {
          sheet: sheetName,
          reference,
        });
      }
      try {
        workbook.put(address, source);
      } catch (cause) {
        throw new ModelError(`sheets.${sheetName}.cells.${reference} does not translate`, {
          sheet: sheetName,
          reference,
          cell: cellKey(address),
          cause: cause.message,
        });
      }
    }
  }

  if (workbook.sheets.size === 0) throw new ModelError('model declares no sheets');

  for (const [name, target] of Object.entries(document.names ?? {})) {
    if (!NAME_PATTERN.test(name)) {
      throw new ModelError(`declared name must match ${NAME_PATTERN}`, { name });
    }
    workbook.defineName(name, parseNameTarget(name, target, workbook));
  }

  return workbook;
}

function parseNameTarget(name, target, workbook) {
  if (typeof target !== 'string') {
    throw new ModelError(`name ${name} must point at a cell or a range`, { name, target });
  }
  const parts = target.split(':');
  try {
    if (parts.length === 1) {
      const address = parseReference(target);
      workbook.sheet(address.sheet);
      return { kind: 'cell', address };
    }
    if (parts.length === 2) {
      const from = parseReference(parts[0]);
      const to = parseReference(parts[1], from.sheet);
      workbook.sheet(from.sheet);
      return { kind: 'range', span: range(from, to) };
    }
  } catch (cause) {
    throw new ModelError(`name ${name} does not resolve`, { name, target, cause: cause.message });
  }
  throw new ModelError(`name ${name} does not resolve`, { name, target });
}

export function loadModelFile(path) {
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (cause) {
    throw new ModelError(`cannot read model at ${path}`, { path, cause: cause.message });
  }
  return loadModel(JSON.parse(raw));
}
