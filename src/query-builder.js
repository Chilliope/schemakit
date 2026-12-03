import { Database } from "./database.js";

function wrapIdentifier(identifier) {
  if (typeof identifier !== "string" || !identifier.trim()) {
    throw new Error("SQL identifier must be a non-empty string.");
  }

  if (identifier === "*") {
    return "*";
  }

  const parts = identifier.split(".");

  return parts
    .map((part) => {
      if (part === "*") {
        return "*";
      }

      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(part)) {
        throw new Error(`Invalid SQL identifier: ${identifier}`);
      }

      return `\`${part}\``;
    })
    .join(".");
}

// Supports safe column aliases, e.g. "users.name as author_name".
function wrapSelectColumn(column) {
  if (typeof column !== "string") {
    throw new Error("Selected column must be a string.");
  }

  const match = column.trim().match(/^(.+?)\\s+as\\s+([a-zA-Z_][a-zA-Z0-9_]*)$/i);

  if (!match) {
    return wrapIdentifier(column);
  }

  const sourceColumn = match[1].trim();
  const alias = match[2];

  return `${wrapIdentifier(sourceColumn)} AS ${wrapIdentifier(alias)}`;
}
  if (typeof identifier !== "string" || !identifier.trim()) {
    throw new Error("SQL identifier must be a non-empty string.");
  }

  if (identifier === "*") {
    return "*";
  }

  const parts = identifier.split(".");

  return parts
    .map((part) => {
      if (part === "*") {
        return "*";
      }

      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(part)) {
        throw new Error(`Invalid SQL identifier: ${identifier}`);
      }

      return `\`${part}\``;
    })
    .join(".");
}

const operators = ["=", "!=", "<>", ">", "<", ">=", "<=", "LIKE", "NOT LIKE"];

export class QueryBuilder {
  constructor(table) {
    this.table = table;
    this.columns = ["*"];
    this.conditions = [];
    this.orderings = [];
    this.joins = [];

    this.aggregates = [];
    this.groupings = [];
    this.havingConditions = [];
    this.hasExplicitSelect = false;

    this.limitValue = null;
    this.offsetValue = null;
  }

  select(...columns) {
    if (columns.length === 0) {
      throw new Error("Select requires at least one column.");
    }

    this.columns = columns.flat();
    this.hasExplicitSelect = true;

    return this;
  }

  // =========================
  // AGGREGATE FUNCTIONS
  // =========================

  addAggregate(functionName, column, alias = null) {
    const allowedFunctions = ["COUNT", "SUM", "AVG", "MIN", "MAX"];

    if (!allowedFunctions.includes(functionName)) {
      throw new Error(`Unsupported aggregate: ${functionName}`);
    }

    const target = column === "*" ? "*" : wrapIdentifier(column);

    const aggregateAlias =
      alias ?? `${functionName.toLowerCase()}_${column.replace(/\W/g, "_")}`;

    this.aggregates.push({
      functionName,
      column: target,
      alias: wrapIdentifier(aggregateAlias),
    });

    return this;
  }

  sum(column, alias = null) {
    return this.addAggregate("SUM", column, alias);
  }

  avg(column, alias = null) {
    return this.addAggregate("AVG", column, alias);
  }

  min(column, alias = null) {
    return this.addAggregate("MIN", column, alias);
  }

  max(column, alias = null) {
    return this.addAggregate("MAX", column, alias);
  }

  // =========================
  // JOIN
  // =========================

  addJoin(type, table, first, operator, second) {
    const allowedTypes = ["INNER", "LEFT", "RIGHT"];

    if (!allowedTypes.includes(type)) {
      throw new Error(`Unsupported JOIN type: ${type}`);
    }

    const validOperators = ["=", "!=", "<>", ">", "<", ">=", "<="];

    operator = String(operator).toUpperCase();

    if (!validOperators.includes(operator)) {
      throw new Error(`Unsupported JOIN operator: ${operator}`);
    }

    this.joins.push({
      type,
      table: wrapIdentifier(table),
      first: wrapIdentifier(first),
      operator,
      second: wrapIdentifier(second),
    });

    return this;
  }

  join(table, first, operator, second) {
    return this.addJoin("INNER", table, first, operator, second);
  }

  leftJoin(table, first, operator, second) {
    return this.addJoin("LEFT", table, first, operator, second);
  }

  rightJoin(table, first, operator, second) {
    return this.addJoin("RIGHT", table, first, operator, second);
  }

  // =========================
  // WHERE CONDITIONS
  // =========================

  #addCondition(sql, params = [], boolean = "AND") {
    if (!["AND", "OR"].includes(boolean)) {
      throw new Error("Invalid condition boolean operator.");
    }

    this.conditions.push({
      sql,
      params,
      boolean,
    });

    return this;
  }

  where(column, operator, value) {
    if (arguments.length === 2) {
      value = operator;
      operator = "=";
    }

    operator = String(operator).toUpperCase();

    if (!operators.includes(operator)) {
      throw new Error(`Unsupported operator: ${operator}`);
    }

    const identifier = wrapIdentifier(column);

    if (value === null) {
      if (operator === "=") {
        return this.whereNull(column);
      }

      if (operator === "!=" || operator === "<>") {
        return this.whereNotNull(column);
      }

      throw new Error("NULL only supports =, !=, or <> operators.");
    }

    return this.#addCondition(`${identifier} ${operator} ?`, [value]);
  }

  orWhere(column, operator, value) {
    if (arguments.length === 2) {
      value = operator;
      operator = "=";
    }

    operator = String(operator).toUpperCase();

    if (!operators.includes(operator)) {
      throw new Error(`Unsupported operator: ${operator}`);
    }

    const identifier = wrapIdentifier(column);

    if (value === null) {
      if (operator === "=") {
        return this.orWhereNull(column);
      }

      if (operator === "!=" || operator === "<>") {
        return this.orWhereNotNull(column);
      }

      throw new Error("NULL only supports =, !=, or <> operators.");
    }

    return this.#addCondition(`${identifier} ${operator} ?`, [value], "OR");
  }

  whereLike(column, value) {
    return this.where(column, "LIKE", value);
  }

  whereNull(column) {
    return this.#addCondition(`${wrapIdentifier(column)} IS NULL`);
  }

  whereNotNull(column) {
    return this.#addCondition(`${wrapIdentifier(column)} IS NOT NULL`);
  }

  orWhereNull(column) {
    return this.#addCondition(`${wrapIdentifier(column)} IS NULL`, [], "OR");
  }

  orWhereNotNull(column) {
    return this.#addCondition(
      `${wrapIdentifier(column)} IS NOT NULL`,
      [],
      "OR",
    );
  }

  whereIn(column, values) {
    if (!Array.isArray(values)) {
      throw new Error("whereIn() requires an array of values.");
    }

    if (values.length === 0) {
      return this.#addCondition("1 = 0");
    }

    const placeholders = values.map(() => "?").join(", ");

    return this.#addCondition(
      `${wrapIdentifier(column)} IN (${placeholders})`,
      values,
    );
  }

  whereNotIn(column, values) {
    if (!Array.isArray(values)) {
      throw new Error("whereNotIn() requires an array of values.");
    }

    if (values.length === 0) {
      return this.#addCondition("1 = 1");
    }

    const placeholders = values.map(() => "?").join(", ");

    return this.#addCondition(
      `${wrapIdentifier(column)} NOT IN (${placeholders})`,
      values,
    );
  }

  whereBetween(column, values) {
    if (!Array.isArray(values) || values.length !== 2) {
      throw new Error(
        "whereBetween() requires an array containing exactly two values.",
      );
    }

    return this.#addCondition(
      `${wrapIdentifier(column)} BETWEEN ? AND ?`,
      values,
    );
  }

  whereNotBetween(column, values) {
    if (!Array.isArray(values) || values.length !== 2) {
      throw new Error(
        "whereNotBetween() requires an array containing exactly two values.",
      );
    }

    return this.#addCondition(
      `${wrapIdentifier(column)} NOT BETWEEN ? AND ?`,
      values,
    );
  }

  // =========================
  // ORDER, LIMIT, OFFSET
  // =========================

  orderBy(column, direction = "ASC") {
    direction = String(direction).toUpperCase();

    if (!["ASC", "DESC"].includes(direction)) {
      throw new Error("Order direction must be ASC or DESC.");
    }

    this.orderings.push({
      column: wrapIdentifier(column),
      direction,
    });

    return this;
  }

  limit(value) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error("Limit must be a non-negative safe integer.");
    }

    this.limitValue = value;
    return this;
  }

  offset(value) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error("Offset must be a non-negative safe integer.");
    }

    this.offsetValue = value;
    return this;
  }

  // =========================
  // SQL GENERATOR
  // =========================

  buildWhere() {
    if (this.conditions.length === 0) {
      return {
        sql: "",
        params: [],
      };
    }

    let sql = " WHERE ";
    const params = [];

    this.conditions.forEach((condition, index) => {
      if (!["AND", "OR"].includes(condition.boolean)) {
        throw new Error("Invalid condition boolean operator.");
      }

      if (index > 0) {
        sql += ` ${condition.boolean} `;
      }

      sql += condition.sql;
      params.push(...condition.params);
    });

    return {
      sql,
      params,
    };
  }

  buildSelect() {
    const selectedColumns = this.hasExplicitSelect
      ? this.columns.map((column) => wrapSelectColumn(column))
      : [];

    const aggregateColumns = this.aggregates.map((aggregate) => {
      return `${aggregate.functionName}(${aggregate.column}) AS ${aggregate.alias}`;
    });

    const projection = [...selectedColumns, ...aggregateColumns];

    if (projection.length === 0) {
      projection.push("*");
    }

    let sql = `
        SELECT ${projection.join(", ")}
        FROM ${wrapIdentifier(this.table)}
    `;

    // JOIN
    sql += this.buildJoin();

    // WHERE
    const where = this.buildWhere();
    sql += where.sql;

    // GROUP BY
    if (this.groupings.length > 0) {
      sql += ` GROUP BY ${this.groupings.join(", ")}`;
    }

    // HAVING
    const having = this.buildHaving();
    sql += having.sql;

    // ORDER BY
    if (this.orderings.length > 0) {
      const ordering = this.orderings
        .map((item) => `${item.column} ${item.direction}`)
        .join(", ");

      sql += ` ORDER BY ${ordering}`;
    }

    // LIMIT
    if (this.limitValue !== null) {
      sql += ` LIMIT ${this.limitValue}`;
    }

    // OFFSET
    if (this.offsetValue !== null) {
      if (this.limitValue === null) {
        sql += " LIMIT 18446744073709551615";
      }

      sql += ` OFFSET ${this.offsetValue}`;
    }

    return {
      sql,
      params: [...where.params, ...having.params],
    };
  }

  // =========================
  // PAGINATION COUNT QUERY
  // =========================

  buildCountQuery() {
    const selectedColumns = this.hasExplicitSelect
      ? this.columns.map((column) => wrapSelectColumn(column))
      : [];

    const aggregateColumns = this.aggregates.map((aggregate) => {
      return `${aggregate.functionName}(${aggregate.column}) AS ${aggregate.alias}`;
    });

    const projection = [...selectedColumns, ...aggregateColumns];

    if (projection.length === 0) {
      projection.push("*");
    }

    let innerSql = `
        SELECT ${projection.join(", ")}
        FROM ${wrapIdentifier(this.table)}
    `;

    innerSql += this.buildJoin();

    const where = this.buildWhere();
    innerSql += where.sql;

    if (this.groupings.length > 0) {
      innerSql += ` GROUP BY ${this.groupings.join(", ")}`;
    }

    const having = this.buildHaving();
    innerSql += having.sql;

    const sql = `
        SELECT COUNT(*) AS aggregate
        FROM (${innerSql}) AS pagination_count
    `;

    return {
      sql,
      params: [...where.params, ...having.params],
    };
  }

  // =========================
  // EXECUTION METHODS
  // =========================

  async get() {
    const { sql, params } = this.buildSelect();

    return Database.query(sql, params);
  }

  async first() {
    const previousLimit = this.limitValue;

    try {
      this.limit(1);

      const results = await this.get();

      return results[0] ?? null;
    } finally {
      this.limitValue = previousLimit;
    }
  }

  count(column = "*", alias = null) {
    // COUNT sebagai bagian dari SELECT
    if (alias !== null) {
      return this.addAggregate("COUNT", column, alias);
    }

    // COUNT langsung dieksekusi
    const where = this.buildWhere();

    const target = column === "*" ? "*" : wrapIdentifier(column);

    const sql = `
        SELECT COUNT(${target}) AS aggregate
        FROM ${wrapIdentifier(this.table)}
        ${this.buildJoin()}
        ${where.sql}
    `;

    return Database.query(sql, where.params).then((result) =>
      Number(result[0].aggregate),
    );
  }

  async insert(data) {
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      Object.keys(data).length === 0
    ) {
      throw new Error("Insert data must be a non-empty object.");
    }

    const columns = Object.keys(data);
    const values = Object.values(data);

    const sql = `
            INSERT INTO ${wrapIdentifier(this.table)}
            (${columns.map(wrapIdentifier).join(", ")})
            VALUES (${columns.map(() => "?").join(", ")})
        `;

    return Database.execute(sql, values);
  }

  async update(data) {
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      Object.keys(data).length === 0
    ) {
      throw new Error("Update data must be a non-empty object.");
    }

    if (this.conditions.length === 0) {
      throw new Error("Update requires at least one WHERE condition.");
    }

    const columns = Object.keys(data);
    const values = Object.values(data);

    const assignments = columns
      .map((column) => `${wrapIdentifier(column)} = ?`)
      .join(", ");

    const where = this.buildWhere();

    const sql = `
            UPDATE ${wrapIdentifier(this.table)}
            SET ${assignments}
            ${where.sql}
        `;

    return Database.execute(sql, [...values, ...where.params]);
  }

  async delete() {
    if (this.conditions.length === 0) {
      throw new Error("Delete requires at least one WHERE condition.");
    }

    const where = this.buildWhere();

    const sql = `
            DELETE FROM ${wrapIdentifier(this.table)}
            ${where.sql}
        `;

    return Database.execute(sql, where.params);
  }

  // =========================
  // GROUP BY
  // =========================

  groupBy(...columns) {
    if (columns.length === 0) {
      throw new Error("groupBy() requires at least one column.");
    }

    for (const column of columns.flat()) {
      this.groupings.push(wrapIdentifier(column));
    }

    return this;
  }

  // =========================
  // HAVING
  // =========================

  addHaving(column, operator, value, boolean = "AND") {
    const allowedOperators = [
      "=",
      "!=",
      "<>",
      ">",
      "<",
      ">=",
      "<=",
      "LIKE",
      "NOT LIKE",
    ];

    operator = String(operator).toUpperCase();

    if (!allowedOperators.includes(operator)) {
      throw new Error(`Unsupported HAVING operator: ${operator}`);
    }

    if (value === null) {
      throw new Error(
        "HAVING with NULL is not supported. Use a suitable comparison instead.",
      );
    }

    this.havingConditions.push({
      sql: `${wrapIdentifier(column)} ${operator} ?`,
      params: [value],
      boolean,
    });

    return this;
  }

  having(column, operator, value) {
    if (arguments.length === 2) {
      value = operator;
      operator = "=";
    }

    return this.addHaving(column, operator, value);
  }

  orHaving(column, operator, value) {
    if (arguments.length === 2) {
      value = operator;
      operator = "=";
    }

    return this.addHaving(column, operator, value, "OR");
  }

  buildJoin() {
    return this.joins
      .map((join) => {
        return ` ${join.type} JOIN ${join.table}
            ON ${join.first} ${join.operator} ${join.second}`;
      })
      .join("");
  }

  buildHaving() {
    if (this.havingConditions.length === 0) {
      return {
        sql: "",
        params: [],
      };
    }

    let sql = " HAVING ";
    const params = [];

    this.havingConditions.forEach((condition, index) => {
      if (index > 0) {
        sql += ` ${condition.boolean} `;
      }

      sql += condition.sql;
      params.push(...condition.params);
    });

    return {
      sql,
      params,
    };
  }

  // =========================
  // PAGINATE
  // =========================

  async paginate(perPage = 15, page = 1) {
    if (!Number.isSafeInteger(perPage) || perPage < 1) {
      throw new Error("perPage must be a positive safe integer.");
    }

    if (!Number.isSafeInteger(page) || page < 1) {
      throw new Error("Page must be a positive safe integer.");
    }

    const calculatedOffset = (page - 1) * perPage;

    if (!Number.isSafeInteger(calculatedOffset)) {
      throw new Error("Pagination offset exceeds the safe integer limit.");
    }

    const countQuery = this.buildCountQuery();

    const countResult = await Database.query(countQuery.sql, countQuery.params);

    const total = Number(countResult[0].aggregate);

    const previousLimit = this.limitValue;
    const previousOffset = this.offsetValue;

    try {
      this.limit(perPage);
      this.offset(calculatedOffset);

      const data = await this.get();

      return {
        data,
        total,
        per_page: perPage,
        current_page: page,
        last_page: Math.max(1, Math.ceil(total / perPage)),
        from: data.length > 0 ? calculatedOffset + 1 : null,
        to: data.length > 0 ? calculatedOffset + data.length : null,
      };
    } finally {
      this.limitValue = previousLimit;
      this.offsetValue = previousOffset;
    }
  }

  // =========================
  // SIMPLE PAGINATE
  // =========================

  async simplePaginate(perPage = 15, page = 1) {
    if (!Number.isSafeInteger(perPage) || perPage < 1) {
      throw new Error("perPage must be a positive safe integer.");
    }

    if (!Number.isSafeInteger(page) || page < 1) {
      throw new Error("Page must be a positive safe integer.");
    }

    const calculatedOffset = (page - 1) * perPage;

    if (!Number.isSafeInteger(calculatedOffset)) {
      throw new Error("Pagination offset exceeds the safe integer limit.");
    }

    const previousLimit = this.limitValue;
    const previousOffset = this.offsetValue;

    try {
      this.limit(perPage + 1);
      this.offset(calculatedOffset);

      const results = await this.get();

      const hasMorePages = results.length > perPage;
      const data = results.slice(0, perPage);

      return {
        data,
        per_page: perPage,
        current_page: page,
        has_more_pages: hasMorePages,
        next_page: hasMorePages ? page + 1 : null,
        prev_page: page > 1 ? page - 1 : null,
      };
    } finally {
      this.limitValue = previousLimit;
      this.offsetValue = previousOffset;
    }
  }
}
