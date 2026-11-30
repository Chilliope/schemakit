#!/usr/bin/env node

import { access, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";


import { Database, Migrator } from "../src/index.js";

async function loadConfig() {
    const configPath = resolve(process.cwd(), 'schemakit.config.js');

    try {
        await access(configPath);
    } catch (error) {
        if (error.code === 'ENOENT') {
            return {
                database: {},
                migrations: {
                    directory: 'migrations',
                },
            };
        }

        throw error;
    }

    const config = await import(pathToFileURL(configPath).href);

    return config.default;
}

async function makeMigration(name, directory) {
  if (!name) {
    throw new Error("Migration name is required.");
  }

  const safeName = name
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();

  if (safeName.length > 235) {
    throw new Error(
      "Migration name is too long. Maximum length is 235 characters.",
    );
  }

  if (!safeName) {
    throw new Error("Invalid migration name.");
  }

  const timestamp = new Date()
    .toISOString()
    .replace(/[-:T.Z]/g, "")
    .slice(0, 14);

  const filename = `${timestamp}_${safeName}.js`;
  const migrationDirectory = resolve(process.cwd(), directory);

  await mkdir(migrationDirectory, { recursive: true });

  const filePath = resolve(migrationDirectory, filename);

  const template = `export async function up(Schema) {
    // Define your database changes here.
}

export async function down(Schema) {
    // Reverse your database changes here.
}
`;

  await writeFile(filePath, template, {
    encoding: "utf-8",
    flag: "wx",
  });

  console.log(`Migration created: ${filename}`);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);

  try {
    // Migration generator tidak membutuhkan database config.
    if (command === "make:migration") {
      const config = await loadConfig();
      const directory = config.migrations?.directory ?? "migrations";

      await makeMigration(args[0], directory);
      return;
    }

    const config = await loadConfig();

    const migrationDirectory = config.migrations?.directory ?? "migrations";

    if (!["migrate", "rollback", "status"].includes(command)) {
      console.log("SchemaKit CLI");
      console.log("");
      console.log("Available commands:");
      console.log("  make:migration <name>");
      console.log("  migrate");
      console.log("  rollback");
      console.log("  status");
      return;
    }

    await Database.connect(config.database);

    const migrator = new Migrator({
      directory: migrationDirectory,
    });

    if (command === "migrate") {
      console.log(await migrator.migrate());
    } else if (command === "rollback") {
      console.log(await migrator.rollback());
    } else if (command === "status") {
      console.table(await migrator.status());
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  } finally {
    if (Database.isConnected()) {
      await Database.close();
    }
  }
}

main();
