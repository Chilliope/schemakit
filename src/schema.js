import { Table } from "./table.js";
import { validateColumnType } from "./column.js";
import { createHash } from "node:crypto";

function validateIdentifier(name) {
  if (
    typeof name !== "string" ||
    !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name) ||
    name.length > 64
  ) {
    throw new Error(
      `Invalid SQL identifier: ${name}. Identifiers must be 1–64 characters.`,
    );
  }
}

function isNumericType(type) {
  return (
    [
      "TINYINT",
      "SMALLINT",
      "MEDIUMINT",
      "INT",
      "BIGINT",
      "FLOAT",
      "DOUBLE",
    ].includes(type) || type.startsWith("DECIMAL(")
  );
}

function isIntegerType(type) {
  return ["TINYINT", "SMALLINT", "MEDIUMINT", "INT", "BIGINT"].includes(type);
}

function isTextType(type) {
  return ["TEXT", "MEDIUMTEXT", "LONGTEXT", "JSON"].includes(type);
}

function formatDefault(value) {
  if (value === null) return "NULL";

  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("Invalid default number.");
    }

    return String(value);
  }

  if (typeof value === "string") {
    const escaped = value.replace(/\\/g, "\\\\").replace(/'/g, "''");

    return `'${escaped}'`;
  }

  throw new Error("Unsupported default value.");
}

function validateDefault(column) {
  const { default: value, nullable } = column.modifiers;

  if (value === undefined) return;

  if (value === null) {
    if (nullable === false) {
      throw new Error(
        `Column "${column.name}" cannot have DEFAULT NULL and NOT NULL.`,
      );
    }

    return;
  }

  const type = column.type;

  if (isNumericType(type)) {
    if (typeof value !== "number" && typeof value !== "boolean") {
      throw new Error(
        `Column "${column.name}" requires a numeric default value.`,
      );
    }

    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new Error(`Column "${column.name}" has an invalid default number.`);
    }

    if (column.modifiers.unsigned && typeof value === "number" && value < 0) {
      throw new Error(
        `Column "${column.name}" cannot have a negative default because it is UNSIGNED.`,
      );
    }

    return;
  }

  if (type === "TINYINT(1)") {
    if (typeof value !== "boolean" && typeof value !== "number") {
      throw new Error(
        `Column "${column.name}" requires a boolean or numeric default value.`,
      );
    }

    return;
  }

  if (isTextType(type)) {
    throw new Error(`DEFAULT is not currently supported for ${type} columns.`);
  }

  if (typeof value !== "string") {
    throw new Error(`Column "${column.name}" requires a string default value.`);
  }
}

function validateReferentialAction(action, method) {
  if (action === null) return;

  const allowedActions = ["CASCADE", "RESTRICT", "SET NULL", "NO ACTION"];

  if (!allowedActions.includes(action)) {
    throw new Error(`Invalid ${method} action: "${action}".`);
  }
}

function validateTable(table, options = {}) {
  const columnNames = new Set();

  let primaryCount = 0;
  let autoIncrementCount = 0;

  for (const column of table.columns) {
    validateIdentifier(column.name);
    validateColumnType(column.type);

    const normalizedName = column.name.toLowerCase();

    if (columnNames.has(normalizedName)) {
      throw new Error(`Duplicate column name: "${column.name}".`);
    }

    columnNames.add(normalizedName);

    const modifiers = column.modifiers;
    const type = column.type;

    if (modifiers.unsigned && !isNumericType(type)) {
      throw new Error(
        `UNSIGNED is not supported for column "${column.name}" (${type}).`,
      );
    }

    if (modifiers.autoIncrement) {
      autoIncrementCount++;

      if (!isIntegerType(type)) {
        throw new Error(
          `AUTO_INCREMENT requires an integer type. Column: "${column.name}".`,
        );
      }

      if (!modifiers.primary && !modifiers.unique) {
        throw new Error(
          `AUTO_INCREMENT column "${column.name}" must be PRIMARY or UNIQUE.`,
        );
      }
    }

    if (modifiers.primary) {
      primaryCount++;

      if (modifiers.nullable === true) {
        throw new Error(
          `PRIMARY KEY column "${column.name}" cannot be nullable.`,
        );
      }

      if (isTextType(type)) {
        throw new Error(
          `PRIMARY KEY is not supported for ${type} column "${column.name}".`,
        );
      }
    }

    if (modifiers.unique && isTextType(type)) {
      throw new Error(
        `UNIQUE is not currently supported for ${type} column "${column.name}".`,
      );
    }

    validateDefault(column);
  }

  // Composite primary key validation
  if (table.primaryKey !== null) {
    if (primaryCount > 0) {
      throw new Error(
        "Cannot combine inline PRIMARY KEY with table-level PRIMARY KEY.",
      );
    }

    const primaryNames = new Set();

    for (const name of table.primaryKey) {
      validateIdentifier(name);

      if (primaryNames.has(name.toLowerCase())) {
        throw new Error(`Duplicate column "${name}" in composite primary key.`);
      }

      primaryNames.add(name.toLowerCase());

      const column = table.columns.find(
        (item) => item.name.toLowerCase() === name.toLowerCase(),
      );

      if (!column) {
        throw new Error(`Primary key column "${name}" does not exist.`);
      }

      if (column.modifiers.nullable === true) {
        throw new Error(`Primary key column "${name}" cannot be nullable.`);
      }

      if (isTextType(column.type)) {
        throw new Error(
          `PRIMARY KEY is not supported for ${column.type} column "${name}".`,
        );
      }
    }
  }

  if (primaryCount > 1) {
    throw new Error("Multiple inline PRIMARY KEY columns are not supported.");
  }

  if (autoIncrementCount > 1) {
    throw new Error("Only one AUTO_INCREMENT column is allowed per table.");
  }

  // Foreign key validation
  for (const foreignKey of table.foreignKeys) {
    validateIdentifier(foreignKey.column);
    validateIdentifier(foreignKey.referenceColumn);
    validateIdentifier(foreignKey.referenceTable);

    const localColumn = table.columns.find(
      (column) => column.name.toLowerCase() === foreignKey.column.toLowerCase(),
    );

    if (!localColumn && !options.allowExistingForeignColumns) {
      throw new Error(
        `Foreign key column "${foreignKey.column}" does not exist.`,
      );
    }

    if (
      foreignKey.deleteAction === "SET NULL" &&
      localColumn?.modifiers.nullable === false
    ) {
      throw new Error(
        `Foreign key column "${foreignKey.column}" cannot use ON DELETE SET NULL because it is NOT NULL.`,
      );
    }

    if (
      foreignKey.updateAction === "SET NULL" &&
      localColumn?.modifiers.nullable === false
    ) {
      throw new Error(
        `Foreign key column "${foreignKey.column}" cannot use ON UPDATE SET NULL because it is NOT NULL.`,
      );
    }

    validateReferentialAction(foreignKey.deleteAction, "ON DELETE");

    validateReferentialAction(foreignKey.updateAction, "ON UPDATE");
  }
}

function generateColumnDefinition(column) {
  validateColumnType(column.type);

  const modifiers = column.modifiers;

  let definition = `\`${column.name}\` ${column.type}`;

  if (modifiers.unsigned) {
    definition += " UNSIGNED";
  }

  if (modifiers.autoIncrement) {
    definition += " AUTO_INCREMENT";
  }

  if (modifiers.primary) {
    definition += " PRIMARY KEY";
  }

  if (modifiers.nullable === false) {
    definition += " NOT NULL";
  }

  if (modifiers.unique) {
    definition += " UNIQUE";
  }

  if (modifiers.default !== undefined) {
    definition += ` DEFAULT ${formatDefault(modifiers.default)}`;
  }

  return definition;
}

function generatePrimaryKey(table) {
  if (table.primaryKey === null) {
    return null;
  }

  const columns = table.primaryKey.map((name) => `\`${name}\``).join(", ");

  return `PRIMARY KEY (${columns})`;
}

function generateConstraintName(tableName, foreignKey) {
    const baseName = `fk_${tableName}_${foreignKey.column}`;

    // Pertahankan nama lama jika masih memenuhi batas MySQL.
    if (baseName.length <= 64) {
        return baseName;
    }

    // Nama panjang dipersingkat dengan hash deterministik.
    const hash = createHash("sha256")
        .update(`${tableName}.${foreignKey.column}`)
        .digest("hex")
        .slice(0, 16);

    const prefix = baseName.slice(0, 47);

    return `${prefix}_${hash}`;
}

function generateForeignKeys(table) {
    const constraintNames = new Set();

    return table.foreignKeys.map((foreignKey) => {
        const constraintName = generateConstraintName(
            table.name,
            foreignKey
        );

        if (constraintNames.has(constraintName)) {
            throw new Error(
                `Duplicate foreign key constraint name: ${constraintName}`
            );
        }

        constraintNames.add(constraintName);

        let definition =
            `CONSTRAINT \`${constraintName}\` ` +
            `FOREIGN KEY (\`${foreignKey.column}\`) ` +
            `REFERENCES \`${foreignKey.referenceTable}\` ` +
            `(\`${foreignKey.referenceColumn}\`)`;

        if (foreignKey.deleteAction) {
            definition += ` ON DELETE ${foreignKey.deleteAction}`;
        }

        if (foreignKey.updateAction) {
            definition += ` ON UPDATE ${foreignKey.updateAction}`;
        }

        return definition;
    });
}
function generateCreateTable(table) {
  validateIdentifier(table.name);

  if (table.columns.length === 0) {
    throw new Error("A table must have at least one column.");
  }

  validateTable(table);

  const definitions = table.columns.map(generateColumnDefinition);

  const primaryKey = generatePrimaryKey(table);

  if (primaryKey) {
    definitions.push(primaryKey);
  }

  definitions.push(...generateForeignKeys(table));

  return `CREATE TABLE \`${table.name}\` (\n    ${definitions.join(",\n    ")}\n);`;
}

function generateAlterTable(table) {
  const allowedOperations = ["dropColumn", "renameColumn", "dropForeign"];

  validateIdentifier(table.name);

  const definitions = [];

  // Tambahkan kolom baru.
  for (const column of table.columns) {
    definitions.push(`ADD COLUMN ${generateColumnDefinition(column)}`);
  }

  // Tambahkan operasi ALTER.
  for (const operation of table.operations) {
    if (!allowedOperations.includes(operation.type)) {
      throw new Error(`Unsupported schema operation: ${operation.type}`);
    }

    if (operation.type === "dropColumn") {
      validateIdentifier(operation.name);

      definitions.push(`DROP COLUMN \`${operation.name}\``);
    }

    if (operation.type === "renameColumn") {
      validateIdentifier(operation.from);
      validateIdentifier(operation.to);

      definitions.push(
        `RENAME COLUMN \`${operation.from}\` TO \`${operation.to}\``,
      );
    }

    if (operation.type === "dropForeign") {
      validateIdentifier(operation.name);

      definitions.push(`DROP FOREIGN KEY \`${operation.name}\``);
    }
  }

  if (definitions.length === 0 && table.foreignKeys.length === 0) {
    throw new Error("Schema modification requires at least one operation.");
  }

  validateTable(table, {
    allowExistingForeignColumns: true,
  });

  // Tambahkan foreign key baru.
  for (const foreignKey of generateForeignKeys(table)) {
    definitions.push(`ADD ${foreignKey}`);
  }

  return `ALTER TABLE \`${table.name}\`\n    ${definitions.join(",\n    ")};`;
}

export class Schema {
  static create(name, callback) {
    if (typeof callback !== "function") {
      throw new Error("Schema.create() requires a callback.");
    }

    const table = new Table(name);

    callback(table);

    return generateCreateTable(table);
  }

  static table(name, callback) {
    if (typeof callback !== "function") {
      throw new Error("Schema.table() requires a callback.");
    }

    const table = new Table(name);

    callback(table);

    return generateAlterTable(table);
  }

  static drop(name) {
    validateIdentifier(name);

    return `DROP TABLE IF EXISTS \`${name}\`;`;
  }

  static rename(from, to) {
    validateIdentifier(from);
    validateIdentifier(to);

    return `RENAME TABLE \`${from}\` TO \`${to}\`;`;
  }
}
