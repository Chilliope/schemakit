import { QueryBuilder } from './query-builder.js';

export class DB {
    static table(name) {
        return new QueryBuilder(name);
    }
}