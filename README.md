# SchemaKit

A lightweight MySQL schema builder, migration runner, query builder, and model layer for Node.js.

SchemaKit provides a Laravel-inspired API for defining MySQL tables, managing migrations, building parameterized queries, and working with model classes. It uses `mysql2/promise` and native JavaScript ES modules.

> **Current scope:** SchemaKit targets MySQL. It is an early-stage package (v1.0.0); review the API and test it against your own database before using it in production.

## Features

- Fluent MySQL schema definitions and table alterations
- Migration generation, execution, status inspection, and rollback
- MySQL connection pooling and parameterized query execution
- Transactions and MySQL advisory locks
- Query builder with filters, joins, aggregates, grouping, and pagination
- Model hydration, CRUD helpers, relationships, and eager loading
- Identifier and schema-definition validation

## Requirements

- Node.js 20 or newer
- MySQL
- npm

## Installation

Install SchemaKit from npm (after it is published):

```bash
npm install schemakit
```

Or install it directly from this repository:

```bash
npm install git+https://github.com/Chilliope/schemakit.git
```

Install the package in an existing Node.js project. SchemaKit uses ES modules, so the consuming project should use `"type": "module"` in its `package.json`, or use an `.mjs` entry file.

## Quick start

Create a MySQL database, for example:

```sql
CREATE DATABASE example_app;
```

Create `schemakit.config.js` in the consuming project's root:

```js
import 'dotenv/config';

export default {
    database: {
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD ?? '',
        database: process.env.DB_NAME,
        connectionLimit: 10,
    },
    migrations: {
        directory: 'migrations',
    },
};
```

Create a `.env` file (do not commit credentials):

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=example_app
```

Connect to MySQL and run a query:

```js
import 'dotenv/config';
import { Database, DB } from 'schemakit';
import config from './schemakit.config.js';

try {
    await Database.connect(config.database);

    const users = await DB.table('users')
        .select('id', 'name', 'email')
        .where('active', 1)
        .orderBy('name')
        .get();

    console.log(users);
} finally {
    if (Database.isConnected()) {
        await Database.close();
    }
}
```

The table must exist before the query runs. Use migrations (below) to create it.

## Schema Builder

Import `Schema` and use it inside migration files. Schema methods return SQL strings; the migration runner executes those strings against the configured database.

### Create a table

```js
export async function up(Schema) {
    return Schema.create('users', table => {
        table.id();
        table.string('name', 100).notNullable();
        table.string('email', 150).notNullable().unique();
        table.boolean('active').default(true);
        table.timestamps();
    });
}

export async function down(Schema) {
    return Schema.drop('users');
}
```

### Supported column definitions

| Method | MySQL column type |
| --- | --- |
| `id()` | Unsigned BIGINT, AUTO_INCREMENT, PRIMARY KEY |
| `tinyInteger(name)` | TINYINT |
| `smallInteger(name)` | SMALLINT |
| `mediumInteger(name)` | MEDIUMINT |
| `integer(name)` | INT |
| `bigInteger(name)` | BIGINT |
| `float(name)` | FLOAT |
| `double(name)` | DOUBLE |
| `decimal(name, precision = 8, scale = 2)` | DECIMAL |
| `string(name, length = 255)` | VARCHAR |
| `char(name, length = 1)` | CHAR |
| `text(name)` | TEXT |
| `mediumText(name)` | MEDIUMTEXT |
| `longText(name)` | LONGTEXT |
| `boolean(name)` | TINYINT(1) |
| `date(name)` | DATE |
| `dateTime(name)` | DATETIME |
| `timestamp(name)` | TIMESTAMP |
| `time(name)` | TIME |
| `year(name)` | YEAR |
| `json(name)` | JSON |

Column modifiers available on a column definition:

- `.nullable()`
- `.notNullable()`
- `.unique()`
- `.primary()`
- `.autoIncrement()`
- `.unsigned()`
- `.default(value)`

The `timestamps()` helper adds nullable `created_at` and `updated_at` TIMESTAMP columns.

### Primary and foreign keys

Inline primary key:

```js
return Schema.create('posts', table => {
    table.id();
    table.string('title', 200).notNullable();
});
```

Composite primary key:

```js
return Schema.create('role_user', table => {
    table.bigInteger('role_id').unsigned().notNullable();
    table.bigInteger('user_id').unsigned().notNullable();
    table.primary(['role_id', 'user_id']);
});
```

Foreign key:

```js
return Schema.create('posts', table => {
    table.id();
    table.bigInteger('user_id').unsigned().notNullable();

    table.foreign('user_id')
        .references('id')
        .on('users')
        .onDelete('CASCADE')
        .onUpdate('CASCADE');
});
```

Supported referential actions are `CASCADE`, `RESTRICT`, `SET NULL`, and `NO ACTION`.

### Alter a table

`Schema.table()` currently supports adding columns (by declaring them in the callback), dropping columns, renaming columns, dropping foreign keys, and adding foreign keys.

```js
export async function up(Schema) {
    return Schema.table('users', table => {
        table.string('phone', 30).nullable();
    });
}

export async function down(Schema) {
    return Schema.table('users', table => {
        table.dropColumn('phone');
    });
}
```

Rename a column:

```js
return Schema.table('users', table => {
    table.renameColumn('name', 'full_name');
});
```

Drop a foreign key by its MySQL constraint name:

```js
return Schema.table('posts', table => {
    table.dropForeign('fk_posts_user_id');
});
```

Other table operations:

- `Schema.drop('table_name')` — returns `DROP TABLE IF EXISTS`.
- `Schema.rename('old_name', 'new_name')` — returns `RENAME TABLE`.

## Migrations

A migration is an ES module that exports `up(Schema)` and `down(Schema)`. Each method must return either one SQL string or an array of SQL strings. Schema methods return SQL; return their result from the migration.

Example `migrations/001_create_users.js`:

```js
export async function up(Schema) {
    return Schema.create('users', table => {
        table.id();
        table.string('name', 100).notNullable();
        table.string('email', 150).notNullable().unique();
        table.timestamps();
    });
}

export async function down(Schema) {
    return Schema.drop('users');
}
```

### CLI commands

The package registers the `schemakit` executable:

```bash
npx schemakit
npx schemakit make:migration create_users
npx schemakit migrate
npx schemakit rollback
npx schemakit status
```

When running from a project with SchemaKit installed locally, the same commands can be run with `npx`. The repository's development script is also available as `npm run schemakit -- status`.

- `make:migration <name>` creates a timestamp-prefixed JavaScript migration in the configured migration directory.
- `migrate` runs pending migrations in filename order.
- `rollback` runs the most recently applied batch in reverse order.
- `status` lists migrations as `Ran`, `Pending`, or `Missing`.

The CLI reads `schemakit.config.js` from the current working directory. If no config file exists, it defaults to an empty database configuration and the `migrations` directory. Database commands require a valid configuration and a reachable MySQL server.

### Migration behavior and cautions

- SchemaKit records applied migration filenames and batch numbers in `schema_migrations`.
- Migrations are serialized using a MySQL advisory lock.
- Rollback operates on the latest batch, not on an individual migration.
- MySQL DDL statements can cause implicit commits. A migration containing multiple DDL statements may be only partially applied if a later statement fails. Inspect the database before retrying a failed DDL migration.
- Do not delete or rename already-applied migration files casually. The status command reports database records whose source files are missing as `Missing`; rollback cannot run when a migration in the latest batch is missing.

## Query Builder

Use `DB.table(tableName)` to create a query builder:

```js
import { Database, DB } from 'schemakit';

await Database.connect(databaseConfig);

try {
    const rows = await DB.table('users')
        .select('id', 'name', 'email')
        .where('active', 1)
        .orderBy('name', 'ASC')
        .limit(20)
        .get();

    console.log(rows);
} finally {
    await Database.close();
}
```

### Select and filtering

```js
const user = await DB.table('users')
    .where('id', 10)
    .first();

const matchingUsers = await DB.table('users')
    .whereLike('name', '%erlang%')
    .orWhere('email', 'LIKE', '%@example.com')
    .get();

const selected = await DB.table('users')
    .whereIn('status', ['active', 'pending'])
    .whereBetween('age', [18, 30])
    .whereNotNull('email')
    .get();
```

Available filtering methods include:

- `where(column, value)` and `where(column, operator, value)`
- `orWhere(column, value)` and `orWhere(column, operator, value)`
- `whereLike(column, value)`
- `whereNull(column)`, `whereNotNull(column)`
- `orWhereNull(column)`, `orWhereNotNull(column)`
- `whereIn(column, values)`, `whereNotIn(column, values)`
- `whereBetween(column, [from, to])`, `whereNotBetween(column, [from, to])`

Supported comparison operators: `=`, `!=`, `<>`, `>`, `<`, `>=`, `<=`, `LIKE`, `NOT LIKE`.

### Joins, aggregates, grouping

```js
const results = await DB.table('orders')
    .join('users', 'orders.user_id', '=', 'users.id')
    .select('orders.id', 'users.name')
    .where('orders.status', 'paid')
    .get();

const totals = await DB.table('orders')
    .select('user_id')
    .sum('total', 'total_amount')
    .groupBy('user_id')
    .having('total_amount', '>', 100)
    .orderBy('total_amount', 'DESC')
    .get();
```

Join methods: `join()` (INNER), `leftJoin()`, `rightJoin()`.

Aggregate methods: `sum()`, `avg()`, `min()`, `max()`. `count(column)` executes a count query and returns a number; `count(column, alias)` adds COUNT to the SELECT projection.

Grouping methods: `groupBy()`, `having()`, `orHaving()`.

### Insert, update, delete

```js
const inserted = await DB.table('users').insert({
    name: 'Erlang',
    email: 'erlang@example.com',
});

const updated = await DB.table('users')
    .where('id', inserted.insertId)
    .update({ name: 'Erlang A.' });

const deleted = await DB.table('users')
    .where('id', inserted.insertId)
    .delete();
```

For safety, `update()` and `delete()` require at least one WHERE condition. Values are passed through mysql2 parameter binding.

### Pagination

```js
const page = await DB.table('users')
    .orderBy('id')
    .paginate(15, 1);
```

`paginate(perPage, page)` returns `data`, `total`, `per_page`, `current_page`, `last_page`, `from`, and `to`.

```js
const page = await DB.table('users')
    .orderBy('id')
    .simplePaginate(15, 1);
```

`simplePaginate(perPage, page)` returns `data`, `per_page`, `current_page`, `has_more_pages`, `next_page`, and `prev_page`.

## Models

Extend `Model`, define its table name, and use the provided query and persistence helpers:

```js
import { Model } from 'schemakit';

export class User extends Model {
    static table = 'users';
}
```

Examples:

```js
const users = await User.all();
const user = await User.find(1);

const created = await User.create({
    name: 'Erlang',
    email: 'erlang@example.com',
});

created.set('name', 'Erlang A.');
await created.save();

await created.delete();
```

Model query methods include `query()`, `with()`, `all()`, `find()`, `first()`, `where()`, `orderBy()`, `limit()`, `select()`, `paginate()`, and `simplePaginate()`.

Instances provide `get()`, `set()`, `fill()`, `toJSON()`, `save()`, and `delete()`.

### Relationships and eager loading

Define relationship methods on the model:

```js
import { Model } from 'schemakit';
import { Post } from './post.js';

export class User extends Model {
    static table = 'users';

    posts() {
        return this.hasMany(Post);
    }
}
```

Supported relationship helpers:

- `hasMany(RelatedModel, foreignKey?, localKey?)`
- `hasOne(RelatedModel, foreignKey?, localKey?)`
- `belongsTo(RelatedModel, foreignKey?, ownerKey?)`
- `belongsToMany(RelatedModel, pivotTable, foreignPivotKey, relatedPivotKey, parentKey?, relatedKey?)`

Eager load relationships with `with()`:

```js
const usersWithPosts = await User.with('posts').get();
```

For `belongsToMany`, provide the pivot table and both pivot-key column names explicitly.

## Database API

### Connection lifecycle

```js
import { Database } from 'schemakit';

await Database.connect({
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: 'example_app',
    connectionLimit: 10,
});

const rows = await Database.query('SELECT * FROM users WHERE id = ?', [1]);
const result = await Database.execute(
    'UPDATE users SET name = ? WHERE id = ?',
    ['Updated name', 1],
);

await Database.close();
```

- `Database.query(sql, params = [])` returns rows.
- `Database.execute(sql, params = [])` returns the mysql2 result header (for example, `insertId` and `affectedRows`).
- `Database.isConnected()` reports whether a pool is initialized.
- `Database.close()` closes the pool.

### Transactions

```js
await Database.transaction(async trx => {
    const user = await trx.execute(
        'INSERT INTO users (name, email) VALUES (?, ?)',
        ['Erlang', 'erlang@example.com'],
    );

    await trx.execute(
        'INSERT INTO audit_logs (user_id, action) VALUES (?, ?)',
        [user.insertId, 'created'],
    );
});
```

The transaction callback receives a connection-bound executor with `trx.execute()` and `trx.query()`. An error rolls the transaction back and is rethrown.

## Express.js example

SchemaKit is independent of Express. Connect once during application startup, then use `DB` or `Model` in route handlers.

```js
// src/app.js
import express from 'express';
import { Database, DB } from 'schemakit';
import config from '../schemakit.config.js';

const app = express();
app.use(express.json());

await Database.connect(config.database);

app.get('/api/users', async (req, res, next) => {
    try {
        const users = await DB.table('users')
            .select('id', 'name', 'email')
            .orderBy('id', 'DESC')
            .get();

        res.json(users);
    } catch (error) {
        next(error);
    }
});

app.post('/api/users', async (req, res, next) => {
    try {
        const { name, email } = req.body;

        if (!name || !email) {
            return res.status(400).json({
                message: 'name and email are required',
            });
        }

        const result = await DB.table('users').insert({ name, email });

        res.status(201).json({
            id: result.insertId,
            name,
            email,
        });
    } catch (error) {
        next(error);
    }
});

const server = app.listen(3000, () => {
    console.log('API listening on http://localhost:3000');
});

async function shutdown() {
    server.close(async () => {
        if (Database.isConnected()) {
            await Database.close();
        }
        process.exit(0);
    });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
```

Before starting the server, run the migrations with `npx schemakit migrate`.

## Security and operational notes

- Use placeholders (`?`) for values in raw SQL passed to `Database.query()` and `Database.execute()`.
- Query Builder binds values for conditions and data writes. Identifiers (table names, column names, aliases, and join identifiers) are validated; do not accept arbitrary user-supplied identifiers.
- Keep database credentials in environment variables and out of source control.
- Use a database account with only the permissions the application needs.
- Back up important data before applying migrations or rollbacks.
- `Schema.drop()` generates a destructive DROP TABLE statement. Use it only when intended.
- SchemaKit does not replace application-level validation, authorization, or access control.

## Development

Clone the repository and install dependencies:

```bash
git clone https://github.com/Chilliope/schemakit.git
cd schemakit
npm install
```

The package's test scripts are listed in `package.json`. Several tests require a reachable MySQL database and the test configuration/data expected by the individual test files.

## License

No license file is currently included in this repository. Check the repository owner for licensing and reuse terms before redistributing SchemaKit.

## Author

**Erlang Andriyanputra**

- Instagram: [@almostnovember.wav](https://www.instagram.com/almostnovember.wav/)
- Email: [chilliope48@gmail.com](mailto:chilliope48@gmail.com)
