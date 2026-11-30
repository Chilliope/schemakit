const ALLOWED_TYPES = [
  "TINYINT",
  "SMALLINT",
  "MEDIUMINT",
  "INT",
  "BIGINT",
  "FLOAT",
  "DOUBLE",
  "TINYINT(1)",
  "TEXT",
  "MEDIUMTEXT",
  "LONGTEXT",
  "JSON",
  "DATE",
  "DATETIME",
  "TIMESTAMP",
  "TIME",
  "YEAR",
];

export function validateColumnType(type) {
  if (typeof type !== "string") {
    throw new Error("Column type must be a string.");
  }

  if (ALLOWED_TYPES.includes(type)) {
    return;
  }

  const decimalMatch = type.match(/^DECIMAL\((\d+),\s*(\d+)\)$/);

  if (decimalMatch) {
    const precision = Number(decimalMatch[1]);
    const scale = Number(decimalMatch[2]);

    if (
      precision >= 1 &&
      precision <= 65 &&
      scale >= 0 &&
      scale <= 30 &&
      scale <= precision
    ) {
      return;
    }
  }

  const varcharMatch = type.match(/^VARCHAR\((\d+)\)$/);

  if (varcharMatch) {
    const length = Number(varcharMatch[1]);

    if (length >= 1 && length <= 65535) {
      return;
    }
  }

  const charMatch = type.match(/^CHAR\((\d+)\)$/);

  if (charMatch) {
    const length = Number(charMatch[1]);

    if (length >= 1 && length <= 255) {
      return;
    }
  }

  throw new Error(`Unsupported or invalid column type: ${type}`);
}

export class Column {
  constructor(name, type) {
    if (
      typeof name !== "string" ||
      !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name) ||
      name.length > 64
    ) {
      throw new Error(
        `Invalid column identifier: ${name}. Must be 1–64 characters.`,
      );
    }

    validateColumnType(type);

    this.name = name;
    this.type = type;

    this.modifiers = {
      nullable: null,
      unique: false,
      primary: false,
      autoIncrement: false,
      unsigned: false,
      default: undefined,
    };
  }

  nullable() {
    this.modifiers.nullable = true;
    return this;
  }

  notNullable() {
    this.modifiers.nullable = false;
    return this;
  }

  unique() {
    this.modifiers.unique = true;
    return this;
  }

  primary() {
    this.modifiers.primary = true;
    return this;
  }

  autoIncrement() {
    this.modifiers.autoIncrement = true;
    return this;
  }

  unsigned() {
    this.modifiers.unsigned = true;
    return this;
  }

  default(value) {
    this.modifiers.default = value;
    return this;
  }
}
