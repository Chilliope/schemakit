const ALLOWED_ACTIONS = [
    'CASCADE',
    'RESTRICT',
    'SET NULL',
    'NO ACTION',
];

function validateIdentifier(name, label) {
    if (
        typeof name !== 'string' ||
        !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name) ||
        name.length > 64
    ) {
        throw new Error(
            `Invalid ${label}: ${name}. Must be 1-64 characters.`
        );
    }
}

function validateAction(action, method) {
    if (!ALLOWED_ACTIONS.includes(action)) {
        throw new Error(`Invalid ${method} action: ${action}`);
    }
}

export class ForeignKey {
    constructor(column) {
        validateIdentifier(column, 'foreign key column');

        this.column = column;
        this.referenceColumn = null;
        this.referenceTable = null;
        this.deleteAction = null;
        this.updateAction = null;
    }

    references(column) {
        validateIdentifier(column, 'reference column');

        this.referenceColumn = column;
        return this;
    }

    on(table) {
        validateIdentifier(table, 'reference table');

        this.referenceTable = table;
        return this;
    }

    onDelete(action) {
        validateAction(action, 'ON DELETE');

        this.deleteAction = action;
        return this;
    }

    onUpdate(action) {
        validateAction(action, 'ON UPDATE');

        this.updateAction = action;
        return this;
    }
}