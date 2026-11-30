import { Column } from "./column.js";
import { ForeignKey } from "./foreign-key.js";

function validateLength(value, name = "length", max = 65535) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}.`);
  }
}

export class Table {
  constructor(name) {
    if (
      typeof name !== "string" ||
      !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name) ||
      name.length > 64
    ) {
      throw new Error(
        `Invalid table identifier: ${name}. Must be 1-64 characters.`,
      );
    }

    this.name = name;
    this.columns = [];
    this.foreignKeys = [];
    this.primaryKey = null;
    this.operations = [];
  }

  addColumn(name, type) {
    const column = new Column(name, type);
    this.columns.push(column);
    return column;
  }

  // Numeric types

  id() {
    return this.addColumn("id", "BIGINT").unsigned().autoIncrement().primary();
  }

  tinyInteger(name) {
    return this.addColumn(name, "TINYINT");
  }

  smallInteger(name) {
    return this.addColumn(name, "SMALLINT");
  }

  mediumInteger(name) {
    return this.addColumn(name, "MEDIUMINT");
  }

  integer(name) {
    return this.addColumn(name, "INT");
  }

  bigInteger(name) {
    return this.addColumn(name, "BIGINT");
  }

  float(name) {
    return this.addColumn(name, "FLOAT");
  }

  double(name) {
    return this.addColumn(name, "DOUBLE");
  }

  decimal(name, precision = 8, scale = 2) {
    if (!Number.isInteger(precision) || precision < 1 || precision > 65) {
      throw new Error("Decimal precision must be between 1 and 65.");
    }

    if (
      !Number.isInteger(scale) ||
      scale < 0 ||
      scale > 30 ||
      scale > precision
    ) {
      throw new Error("Invalid decimal scale.");
    }

    return this.addColumn(name, `DECIMAL(${precision}, ${scale})`);
  }

  // String types

  string(name, length = 255) {
    validateLength(length, "String length");
    return this.addColumn(name, `VARCHAR(${length})`);
  }

  char(name, length = 1) {
    validateLength(length, "Char length", 255);
    return this.addColumn(name, `CHAR(${length})`);
  }

  text(name) {
    return this.addColumn(name, "TEXT");
  }

  mediumText(name) {
    return this.addColumn(name, "MEDIUMTEXT");
  }

  longText(name) {
    return this.addColumn(name, "LONGTEXT");
  }

  // Other types

  boolean(name) {
    return this.addColumn(name, "TINYINT(1)");
  }

  date(name) {
    return this.addColumn(name, "DATE");
  }

  dateTime(name) {
    return this.addColumn(name, "DATETIME");
  }

  timestamp(name) {
    return this.addColumn(name, "TIMESTAMP");
  }

  time(name) {
    return this.addColumn(name, "TIME");
  }

  year(name) {
    return this.addColumn(name, "YEAR");
  }

  json(name) {
    return this.addColumn(name, "JSON");
  }

  // Primary key

  primary(columns) {
    if (this.primaryKey !== null) {
      throw new Error("Primary key has already been defined.");
    }

    if (!Array.isArray(columns) || columns.length === 0) {
      throw new Error("Primary key requires an array of columns.");
    }

    if (!columns.every((column) => typeof column === "string")) {
      throw new Error("Primary key columns must be strings.");
    }

    this.primaryKey = [...columns];

    return this;
  }

  // Foreign key

  foreign(column) {
    const foreignKey = new ForeignKey(column);
    this.foreignKeys.push(foreignKey);
    return foreignKey;
  }

  // Schema modification

  dropColumn(name) {
    this.operations.push({
      type: "dropColumn",
      name,
    });

    return this;
  }

  renameColumn(from, to) {
    this.operations.push({
      type: "renameColumn",
      from,
      to,
    });

    return this;
  }

  dropForeign(name) {
    this.operations.push({
      type: "dropForeign",
      name,
    });

    return this;
  }

  // Timestamp helpers

  timestamps() {
    this.timestamp("created_at").nullable();
    this.timestamp("updated_at").nullable();

    return this;
  }
}
