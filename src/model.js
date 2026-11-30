import { ModelQueryBuilder } from "./model-query-builder.js";

export class Model {
  static table = null;
  static primaryKey = "id";

  constructor(attributes = {}, exists = null) {
    this.attributes = { ...attributes };

    this.exists =
      exists ?? Object.hasOwn(this.attributes, this.constructor.primaryKey);
  }

  // =========================
  // HYDRATION
  // =========================

  static hydrate(row) {
    if (!row) return null;

    if (row instanceof this) {
      return row;
    }

    return new this(row, true);
  }

  static hydrateMany(rows) {
    return rows.map((row) => this.hydrate(row));
  }

  // =========================
  // QUERY
  // =========================

  static query() {
    if (!this.table) {
      throw new Error(`${this.name} must define a static table property.`);
    }

    return new ModelQueryBuilder(this);
  }

  static with(...relations) {
    return this.query().with(...relations);
  }

  static all() {
    return this.query().get();
  }

  static find(id) {
    return this.query().where(this.primaryKey, "=", id).first();
  }

  static first() {
    return this.query().first();
  }

  static where(...args) {
    return this.query().where(...args);
  }

  static orderBy(...args) {
    return this.query().orderBy(...args);
  }

  static limit(...args) {
    return this.query().limit(...args);
  }

  static select(...columns) {
    return this.query().select(...columns);
  }

  static paginate(perPage = 15, page = 1) {
    return this.query().paginate(perPage, page);
  }

  static simplePaginate(perPage = 15, page = 1) {
    return this.query().simplePaginate(perPage, page);
  }

  // =========================
  // CREATE
  // =========================

  static async create(attributes) {
    const model = new this(attributes, false);

    const result = await this.query().insert(model.attributes);

    if (result.insertId) {
      model.attributes[this.primaryKey] = result.insertId;
      model.exists = true;
    }

    return model;
  }

  // =========================
  // UPDATE
  // =========================

  static update(id, attributes) {
    return this.query().where(this.primaryKey, "=", id).update(attributes);
  }

  // =========================
  // DELETE
  // =========================

  static delete(id) {
    return this.query().where(this.primaryKey, "=", id).delete();
  }

  // =========================
  // RELATIONSHIPS
  // =========================

  getForeignKey(modelClass) {
    const modelName = modelClass.name;

    const snakeCase = modelName
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .toLowerCase();

    return `${snakeCase}_id`;
  }

  hasMany(RelatedModel, foreignKey = null, localKey = null) {
    const key = foreignKey ?? this.getForeignKey(this.constructor);
    const ownerKey = localKey ?? this.constructor.primaryKey;

    const query = RelatedModel.query();

    query.relation = {
      type: "hasMany",
      relatedModel: RelatedModel,
      foreignKey: key,
      localKey: ownerKey,
    };

    const value = this.attributes[ownerKey];

    if (value === null || value === undefined) {
      return query.whereNull(key);
    }

    return query.where(key, "=", value);
  }

  hasOne(RelatedModel, foreignKey = null, localKey = null) {
    const key = foreignKey ?? this.getForeignKey(this.constructor);
    const ownerKey = localKey ?? this.constructor.primaryKey;

    const query = RelatedModel.query();

    query.relation = {
      type: "hasOne",
      relatedModel: RelatedModel,
      foreignKey: key,
      localKey: ownerKey,
    };

    const value = this.attributes[ownerKey];

    if (value === null || value === undefined) {
      return query.whereNull(key);
    }

    return query.where(key, "=", value);
  }

  belongsTo(RelatedModel, foreignKey = null, ownerKey = null) {
    const key = foreignKey ?? this.getForeignKey(RelatedModel);
    const relatedKey = ownerKey ?? RelatedModel.primaryKey;

    const query = RelatedModel.query();

    query.relation = {
      type: "belongsTo",
      relatedModel: RelatedModel,
      foreignKey: key,
      ownerKey: relatedKey,
    };

    const value = this.attributes[key];

    if (value === null || value === undefined) {
      return query.whereNull(relatedKey);
    }

    return query.where(relatedKey, "=", value);
  }

  belongsToMany(
    RelatedModel,
    pivotTable,
    foreignPivotKey,
    relatedPivotKey,
    parentKey = null,
    relatedKey = null,
  ) {
    const localKey = parentKey ?? this.constructor.primaryKey;
    const targetKey = relatedKey ?? RelatedModel.primaryKey;

    const parentValue = this.attributes[localKey];

    const query = RelatedModel.query();

    query.relation = {
      type: "belongsToMany",
      relatedModel: RelatedModel,
      pivotTable,
      foreignPivotKey,
      relatedPivotKey,
      localKey,
      relatedKey: targetKey,
    };

    query.join(
      pivotTable,
      `${RelatedModel.table}.${targetKey}`,
      "=",
      `${pivotTable}.${relatedPivotKey}`,
    );

    query.select(`${RelatedModel.table}.*`);

    if (parentValue === null || parentValue === undefined) {
      return query.whereNull(`${pivotTable}.${foreignPivotKey}`);
    }

    return query.where(`${pivotTable}.${foreignPivotKey}`, "=", parentValue);
  }

  // =========================
  // INSTANCE ATTRIBUTES
  // =========================

  get(key) {
    return this.attributes[key];
  }

  set(key, value) {
    this.attributes[key] = value;
    return this;
  }

  fill(attributes) {
    Object.assign(this.attributes, attributes);
    return this;
  }

  toJSON() {
    return { ...this.attributes };
  }

  // =========================
  // INSTANCE SAVE
  // =========================

  async save() {
    const ModelClass = this.constructor;
    const primaryKey = ModelClass.primaryKey;

    if (this.exists) {
      const id = this.attributes[primaryKey];

      const data = { ...this.attributes };
      delete data[primaryKey];

      if (Object.keys(data).length > 0) {
        await ModelClass.query().where(primaryKey, "=", id).update(data);
      }

      return this;
    }

    const result = await ModelClass.query().insert(this.attributes);

    if (result.insertId) {
      this.attributes[primaryKey] = result.insertId;
      this.exists = true;
    }

    return this;
  }

  // =========================
  // INSTANCE DELETE
  // =========================

  async delete() {
    if (!this.exists) {
      throw new Error("Cannot delete a model that has not been saved.");
    }

    const ModelClass = this.constructor;
    const primaryKey = ModelClass.primaryKey;
    const id = this.attributes[primaryKey];

    const result = await ModelClass.query().where(primaryKey, "=", id).delete();

    this.exists = false;

    return result;
  }
}
