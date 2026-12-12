/**
 * The model in memory. A cell holds its source text and, when the source is a
 * formula, the tree it parsed to; nothing re-parses during evaluation.
 */

import { cellKey, compareAddresses, parseReference, range } from '../address.js';
import { ModelError } from '../errors.js';
import { isFormula, parseCellSource } from '../parser.js';
import { BLANK, fromJson } from '../values.js';

export class Cell {
  constructor(address, source, scale) {
    this.address = address;
    this.key = cellKey(address);
    this.source = source;
    if (isFormula(source)) {
      this.ast = parseCellSource(source, address.sheet);
      this.literal = null;
    } else {
      this.ast = null;
      this.literal = source === null || source === undefined ? BLANK : fromJson(source, scale);
    }
  }

  get isFormula() {
    return this.ast !== null;
  }
}

export class Sheet {
  constructor(name) {
    this.name = name;
    this.cells = new Map();
  }

  put(cell) {
    this.cells.set(cell.key, cell);
    return cell;
  }

  get(key) {
    return this.cells.get(key) ?? null;
  }

  ordered() {
    return [...this.cells.values()].sort((a, b) => compareAddresses(a.address, b.address));
  }
}

export class Workbook {
  constructor({ name, scale }) {
    this.name = name;
    this.scale = scale;
    this.sheets = new Map();
    this.names = new Map();
  }

  sheet(name, { create = false } = {}) {
    let found = this.sheets.get(name);
    if (!found) {
      if (!create) {
        throw new ModelError(`unknown sheet ${JSON.stringify(name)}`, {
          sheet: name,
          known: this.sheetNames(),
        });
      }
      found = new Sheet(name);
      this.sheets.set(name, found);
    }
    return found;
  }

  sheetNames() {
    return [...this.sheets.keys()].sort();
  }

  put(address, source) {
    const sheet = this.sheet(address.sheet, { create: true });
    return sheet.put(new Cell(address, source, this.scale));
  }

  cell(key) {
    const address = parseReference(key);
    return this.sheets.get(address.sheet)?.get(cellKey(address)) ?? null;
  }

  /** A cell nobody wrote reads as blank; a sheet nobody declared does not. */
  valueSource(address) {
    const sheet = this.sheets.get(address.sheet);
    if (!sheet) return { missingSheet: address.sheet };
    return { cell: sheet.get(cellKey(address)) };
  }

  /** Every cell of the model, sheet by sheet, in a fixed order. */
  cells() {
    const out = [];
    for (const name of this.sheetNames()) out.push(...this.sheet(name).ordered());
    return out;
  }

  formulaCells() {
    return this.cells().filter((cell) => cell.isFormula);
  }

  defineName(name, target) {
    if (this.names.has(name)) {
      throw new ModelError(`name ${JSON.stringify(name)} is declared twice`, { name });
    }
    this.names.set(name, target);
  }

  /** A declared name resolves to one cell or to one range, never to a formula. */
  resolveName(name) {
    return this.names.get(name) ?? null;
  }

  nameList() {
    return [...this.names.entries()]
      .map(([name, target]) => ({ name, target }))
      .sort((a, b) => (a.name < b.name ? -1 : 1));
  }

  size() {
    return {
      sheets: this.sheets.size,
      cells: this.cells().length,
      formulas: this.formulaCells().length,
      names: this.names.size,
    };
  }
}

export function namedRange(from, to) {
  return range(from, to);
}
