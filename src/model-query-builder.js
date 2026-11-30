import { QueryBuilder } from './query-builder.js';

export class ModelQueryBuilder extends QueryBuilder {
    constructor(modelClass) {
        super(modelClass.table);

        this.modelClass = modelClass;
        this.eagerLoads = [];
        this.relation = null;
    }

    hydrate(row) {
        if (!row) return null;

        if (row instanceof this.modelClass) {
            return row;
        }

        return new this.modelClass(row, true);
    }

    with(...relations) {
        this.eagerLoads.push(...relations.flat());
        return this;
    }

    async loadRelations(models) {
        if (models.length === 0 || this.eagerLoads.length === 0) {
            return models;
        }

        for (const relationName of this.eagerLoads) {
            if (typeof relationName !== 'string') {
                throw new Error('Relation name must be a string.');
            }

            const prototype = new this.modelClass({}, false);
            const relationMethod = prototype[relationName];

            if (typeof relationMethod !== 'function') {
                throw new Error(
                    `Relationship "${relationName}" is not defined on ${this.modelClass.name}.`
                );
            }

            const definition = relationMethod.call(prototype).relation;

            if (!definition) {
                throw new Error(
                    `Method "${relationName}" does not define a supported relationship.`
                );
            }

            const {
                type,
                relatedModel,
            } = definition;

            if (type === 'hasMany' || type === 'hasOne') {
                const { foreignKey, localKey } = definition;

                const parentValues = [
                    ...new Set(
                        models
                            .map(model => model.get(localKey))
                            .filter(value => value !== null && value !== undefined)
                    ),
                ];

                const related = parentValues.length > 0
                    ? await relatedModel.query()
                        .whereIn(foreignKey, parentValues)
                        .get()
                    : [];

                const grouped = new Map();

                for (const item of related) {
                    const key = String(item.get(foreignKey));

                    if (!grouped.has(key)) {
                        grouped.set(key, []);
                    }

                    grouped.get(key).push(item);
                }

                for (const model of models) {
                    const value = model.get(localKey);
                    const items = value === null || value === undefined
                        ? []
                        : grouped.get(String(value)) ?? [];

                    model[relationName] = type === 'hasOne'
                        ? items[0] ?? null
                        : items;
                }
            }

            else if (type === 'belongsTo') {
                const { foreignKey, ownerKey } = definition;

                const parentValues = [
                    ...new Set(
                        models
                            .map(model => model.get(foreignKey))
                            .filter(value => value !== null && value !== undefined)
                    ),
                ];

                const related = parentValues.length > 0
                    ? await relatedModel.query()
                        .whereIn(ownerKey, parentValues)
                        .get()
                    : [];

                const grouped = new Map(
                    related.map(item => [
                        String(item.get(ownerKey)),
                        item,
                    ])
                );

                for (const model of models) {
                    const value = model.get(foreignKey);

                    model[relationName] = value === null || value === undefined
                        ? null
                        : grouped.get(String(value)) ?? null;
                }
            }

            else if (type === 'belongsToMany') {
                const {
                    pivotTable,
                    foreignPivotKey,
                    relatedPivotKey,
                    localKey,
                    relatedKey,
                } = definition;

                const parentValues = [
                    ...new Set(
                        models
                            .map(model => model.get(localKey))
                            .filter(value => value !== null && value !== undefined)
                    ),
                ];

                let rows = [];

                if (parentValues.length > 0) {
                    const query = new QueryBuilder(relatedModel.table);

                    rows = await query
                        .join(
                            pivotTable,
                            `${relatedModel.table}.${relatedKey}`,
                            '=',
                            `${pivotTable}.${relatedPivotKey}`
                        )
                        .select(
                            `${relatedModel.table}.*`,
                            `${pivotTable}.${foreignPivotKey}`
                        )
                        .whereIn(
                            `${pivotTable}.${foreignPivotKey}`,
                            parentValues
                        )
                        .get();
                }

                const grouped = new Map();

                for (const row of rows) {
                    const parentId = String(row[foreignPivotKey]);

                    if (!grouped.has(parentId)) {
                        grouped.set(parentId, []);
                    }

                    const attributes = { ...row };
                    delete attributes[foreignPivotKey];

                    grouped.get(parentId).push(
                        relatedModel.hydrate(attributes)
                    );
                }

                for (const model of models) {
                    const value = model.get(localKey);

                    model[relationName] = value === null || value === undefined
                        ? []
                        : grouped.get(String(value)) ?? [];
                }
            }

            else {
                throw new Error(`Unsupported relationship type: ${type}`);
            }
        }

        return models;
    }

    async get() {
        const rows = await super.get();
        const models = rows.map(row => this.hydrate(row));

        return this.loadRelations(models);
    }

    async first() {
        const row = await super.first();

        if (!row) return null;

        const model = this.hydrate(row);
        await this.loadRelations([model]);

        return model;
    }

    async paginate(perPage = 15, page = 1) {
        const result = await super.paginate(perPage, page);

        const models = result.data.map(row => this.hydrate(row));

        return {
            ...result,
            data: await this.loadRelations(models),
        };
    }

    async simplePaginate(perPage = 15, page = 1) {
        const result = await super.simplePaginate(perPage, page);

        const models = result.data.map(row => this.hydrate(row));

        return {
            ...result,
            data: await this.loadRelations(models),
        };
    }
}