/** Node constructors and a walk. The AST is frozen: a formula is parsed once. */

export const NODE = Object.freeze({
  NUMBER: 'number',
  TEXT: 'text',
  BOOLEAN: 'boolean',
  REFERENCE: 'reference',
  RANGE: 'range',
  NAME: 'name',
  CALL: 'call',
  BINARY: 'binary',
  UNARY: 'unary',
});

export const numberNode = (text) => Object.freeze({ type: NODE.NUMBER, text });
export const textNode = (value) => Object.freeze({ type: NODE.TEXT, value });
export const booleanNode = (value) => Object.freeze({ type: NODE.BOOLEAN, value });
export const referenceNode = (address) => Object.freeze({ type: NODE.REFERENCE, address });
export const rangeNode = (from, to) => Object.freeze({ type: NODE.RANGE, from, to });
export const nameNode = (name) => Object.freeze({ type: NODE.NAME, name });
export const callNode = (name, args) =>
  Object.freeze({ type: NODE.CALL, name, args: Object.freeze([...args]) });
export const binaryNode = (operator, left, right) =>
  Object.freeze({ type: NODE.BINARY, operator, left, right });
export const unaryNode = (operator, operand) =>
  Object.freeze({ type: NODE.UNARY, operator, operand });

export function children(node) {
  switch (node.type) {
    case NODE.CALL:
      return node.args;
    case NODE.BINARY:
      return [node.left, node.right];
    case NODE.UNARY:
      return [node.operand];
    default:
      return [];
  }
}

/** Pre-order, left to right: the order arguments are written in. */
export function walk(node, visit) {
  visit(node);
  for (const child of children(node)) walk(child, visit);
}

/** The formula text this AST came from, rebuilt. A round trip reparses to the same tree. */
export function format(node, formatReference, formatRange) {
  switch (node.type) {
    case NODE.NUMBER:
      return node.text;
    case NODE.TEXT:
      return `"${node.value.replace(/"/g, '""')}"`;
    case NODE.BOOLEAN:
      return node.value ? 'TRUE' : 'FALSE';
    case NODE.REFERENCE:
      return formatReference(node.address);
    case NODE.RANGE:
      return formatRange(node.from, node.to);
    case NODE.NAME:
      return node.name;
    case NODE.CALL:
      return `${node.name}(${node.args.map((a) => format(a, formatReference, formatRange)).join(', ')})`;
    case NODE.BINARY:
      return `(${format(node.left, formatReference, formatRange)} ${node.operator} ${format(node.right, formatReference, formatRange)})`;
    default:
      return `${node.operator}${format(node.operand, formatReference, formatRange)}`;
  }
}
