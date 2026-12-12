/** Error classes carrying a stable `code` for the HTTP edge to map. */

export class KeisanError extends Error {
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'KeisanError';
    this.code = code;
    this.detail = detail;
  }
}

export class ArithmeticError extends KeisanError {
  constructor(message, detail) {
    super('arithmetic', message, detail);
    this.name = 'ArithmeticError';
  }
}

export class SyntaxErrorAt extends KeisanError {
  constructor(message, detail) {
    super('formula_syntax', message, detail);
    this.name = 'SyntaxErrorAt';
  }
}

export class ModelError extends KeisanError {
  constructor(message, detail) {
    super('model_invalid', message, detail);
    this.name = 'ModelError';
  }
}

export class AddressError extends KeisanError {
  constructor(message, detail) {
    super('address_invalid', message, detail);
    this.name = 'AddressError';
  }
}

export const HTTP_STATUS_BY_CODE = {
  arithmetic: 422,
  formula_syntax: 422,
  model_invalid: 422,
  address_invalid: 422,
  unknown_cell: 404,
  unknown_sheet: 404,
  unknown_model: 404,
  unknown_name: 404,
};
