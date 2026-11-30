import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { Database } from "./database.js";
import { Schema } from "./schema.js";

const MIGRATIONS_TABLE = "`schema_migrations`";
const MIGRATION_LOCK = "schemakit:migrations";
const MIGRATION_LOCK_TIMEOUT = 10;

export class Migrator {
  constructor(options = {}) {
    this.directory = resolve(process.cwd(), options.directory ?? "migrations");
  }

  checkConnection() {
    if (!Database.isConnected()) {
      throw new Error(
        "Database is not connected. Call Database.connect() first.",
      );
    }
  }

  async ensureMigrationsTable(db) {
    await db.execute(`
            CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                migration VARCHAR(255)
                    CHARACTER SET ascii
                    COLLATE ascii_bin
                    NOT NULL UNIQUE,
                batch INT UNSIGNED NOT NULL,
                executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
  }

  async getMigrationFiles() {
    const entries = await readdir(this.directory, {
      withFileTypes: true,
    });

    return entries
      .filter(
        (entry) =>
          entry.isFile() && /^[a-zA-Z0-9_-]{1,250}\.js$/.test(entry.name),
      )
      .map((entry) => entry.name)
      .sort();
  }

  async importMigration(filename) {
    if (
      typeof filename !== "string" ||
      !/^[a-zA-Z0-9_-]{1,250}\.js$/.test(filename)
    ) {
      throw new Error(`Invalid migration filename: ${filename}`);
    }

    const filePath = resolve(this.directory, filename);

    return import(pathToFileURL(filePath).href);
  }

  normalizeQueries(result, method, filename) {
    if (typeof result === "string") {
      return [result];
    }

    if (
      Array.isArray(result) &&
      result.every((query) => typeof query === "string")
    ) {
      return result;
    }

    throw new Error(
      `Migration "${filename}" must return a SQL string or an array of SQL strings from ${method}().`,
    );
  }

  async executeMigration(filename, method, db) {
    try {
      const migration = await this.importMigration(filename);

      if (typeof migration[method] !== "function") {
        throw new Error(`Migration "${filename}" does not export ${method}().`);
      }

      const result = await migration[method](Schema);
      const queries = this.normalizeQueries(result, method, filename);

      for (const query of queries) {
        if (!query.trim()) {
          throw new Error(
            `Migration "${filename}" contains an empty SQL query.`,
          );
        }

        await db.execute(query);
      }
    } catch (error) {
      throw new Error(
        `Migration "${filename}" failed during ${method}(): ${error.message}`,
        { cause: error },
      );
    }
  }

  async migrate() {
    this.checkConnection();

    return Database.withAdvisoryLock(
      MIGRATION_LOCK,
      MIGRATION_LOCK_TIMEOUT,
      async (db) => {
        await this.ensureMigrationsTable(db);

        const files = await this.getMigrationFiles();

        const executed = await db.query(`
                    SELECT migration
                    FROM ${MIGRATIONS_TABLE}
                `);

        const executedNames = new Set(executed.map((item) => item.migration));

        const pending = files.filter((file) => !executedNames.has(file));

        if (pending.length === 0) {
          return {
            batch: null,
            applied: [],
            message: "Nothing to migrate.",
          };
        }

        const [batchResult] = await db.query(`
                    SELECT COALESCE(MAX(batch), 0) + 1 AS nextBatch
                    FROM ${MIGRATIONS_TABLE}
                `);

        const batch = batchResult.nextBatch;
        const applied = [];

        for (const filename of pending) {
          console.log(`Migrating: ${filename}`);

          await this.executeMigration(filename, "up", db);

          await db.execute(
            `INSERT INTO ${MIGRATIONS_TABLE} (migration, batch) VALUES (?, ?)`,
            [filename, batch],
          );

          applied.push(filename);

          console.log(`Migrated: ${filename}`);
        }

        return {
          batch,
          applied,
          message: "Migrations completed successfully.",
        };
      },
    );
  }

  async rollback() {
    this.checkConnection();

    return Database.withAdvisoryLock(
      MIGRATION_LOCK,
      MIGRATION_LOCK_TIMEOUT,
      async (db) => {
        await this.ensureMigrationsTable(db);

        const [latestBatch] = await db.query(`
                    SELECT MAX(batch) AS batch
                    FROM ${MIGRATIONS_TABLE}
                `);

        if (latestBatch.batch === null) {
          return {
            rolledBack: [],
            message: "Nothing to rollback.",
          };
        }

        const migrations = await db.query(
          `SELECT migration
                     FROM ${MIGRATIONS_TABLE}
                     WHERE batch = ?
                     ORDER BY id DESC`,
          [latestBatch.batch],
        );

        const files = new Set(await this.getMigrationFiles());

        const missing = migrations
          .map((item) => item.migration)
          .filter((filename) => !files.has(filename));

        if (missing.length > 0) {
          throw new Error(
            `Cannot rollback. Missing migration files: ${missing.join(", ")}`,
          );
        }

        const rolledBack = [];

        for (const item of migrations) {
          const filename = item.migration;

          console.log(`Rolling back: ${filename}`);

          await this.executeMigration(filename, "down", db);

          await db.execute(
            `DELETE FROM ${MIGRATIONS_TABLE} WHERE migration = ?`,
            [filename],
          );

          rolledBack.push(filename);

          console.log(`Rolled back: ${filename}`);
        }

        return {
          batch: latestBatch.batch,
          rolledBack,
          message: "Rollback completed successfully.",
        };
      },
    );
  }

  async status() {
    this.checkConnection();

    return Database.withAdvisoryLock(
      MIGRATION_LOCK,
      MIGRATION_LOCK_TIMEOUT,
      async (db) => {
        await this.ensureMigrationsTable(db);

        const files = await this.getMigrationFiles();

        const executed = await db.query(`
                SELECT migration, batch, executed_at
                FROM ${MIGRATIONS_TABLE}
                ORDER BY id ASC
            `);

        const executedMap = new Map(
          executed.map((item) => [item.migration, item]),
        );

        const fileSet = new Set(files);

        const statuses = files.map((filename) => {
          const record = executedMap.get(filename);

          return {
            migration: filename,
            status: record ? "Ran" : "Pending",
            batch: record?.batch ?? null,
            executedAt: record?.executed_at ?? null,
          };
        });

        // Detect migrations recorded in the database
        // but missing from the migrations directory.
        for (const record of executed) {
          if (!fileSet.has(record.migration)) {
            statuses.push({
              migration: record.migration,
              status: "Missing",
              batch: record.batch,
              executedAt: record.executed_at,
            });
          }
        }

        return statuses.sort((a, b) => a.migration.localeCompare(b.migration));
      },
    );
  }
}
