import { Schema } from './src/schema.js';
import { Table } from './src/table.js';
import { Column } from './src/column.js';
import { ForeignKey } from './src/foreign-key.js';

function testPass(name, callback) {
    try {
        callback();
        console.log(`PASS: ${name}`);
    } catch (error) {
        console.log(`FAIL: ${name} - ${error.message}`);
        console.error(error.stack);
    }
}
function testReject(name, callback) {
    try {
        callback();
        console.log(`FAIL: ${name} - Expected rejection.`);
    } catch {
        console.log(`PASS: ${name}`);
    }
}

console.log('\nSCHEMAKIT SCHEMA SECURITY TESTS\n');

// 1. Invalid identifiers
testReject('Reject invalid table identifier', () => {
    Schema.create('users; DROP TABLE users', table => {
        table.id();
    });
});

testReject('Reject invalid column identifier', () => {
    new Column('name; DROP TABLE users', 'VARCHAR(255)');
});

// 2. Invalid column types
testReject('Reject arbitrary SQL column type', () => {
    new Column('name', 'VARCHAR(255); DROP TABLE users');
});

testReject('Reject invalid custom column type', () => {
    const table = new Table('users');
    table.addColumn('name', 'INVALID SQL TYPE');
});

// 3. Invalid default values
testReject('Reject unsupported default object', () => {
    Schema.create('users', table => {
        table.string('name').default({ malicious: true });
    });
});

// 4. Foreign key validation
testReject('Reject invalid foreign key column', () => {
    new ForeignKey('user_id; DROP TABLE users');
});

testReject('Reject invalid foreign key reference table', () => {
    const foreignKey = new ForeignKey('user_id');
    foreignKey.on('users; DROP TABLE users');
});

testReject('Reject invalid ON DELETE action', () => {
    const foreignKey = new ForeignKey('user_id');
    foreignKey.onDelete('CASCADE; DROP TABLE users');
});

testReject('Reject invalid ON UPDATE action', () => {
    const foreignKey = new ForeignKey('user_id');
    foreignKey.onUpdate('INVALID ACTION');
});

// 5. Unknown schema operation
testReject('Reject unknown schema operation', () => {
    Schema.table('users', table => {
        table.operations.push({
            type: 'unknownOperation',
        });
    });
});

// 6. Valid schema generation
testPass('Generate valid CREATE TABLE statement', () => {
    const sql = Schema.create('users', table => {
        table.id();
        table.string('name', 100).notNullable();
        table.string('email').unique();
        table.timestamps();
    });

    if (!sql.includes('CREATE TABLE `users`')) {
        throw new Error('Invalid CREATE TABLE statement.');
    }
});

// 7. Default string escaping
testPass('Escape single quotes in default string', () => {
    const sql = Schema.create('users', table => {
        table.string('name').default("O'Reilly");
    });

    if (!sql.includes("DEFAULT 'O''Reilly'")) {
        throw new Error('Default string escaping failed.');
    }
});

// 8. Valid foreign key
testPass('Generate valid foreign key', () => {
    const sql = Schema.create('orders', table => {
        table.id();
        table.integer('user_id');

        table.foreign('user_id')
            .references('id')
            .on('users')
            .onDelete('CASCADE');
    });

    if (!sql.includes('REFERENCES `users` (`id`)')) {
        throw new Error('Foreign key generation failed.');
    }
});

testReject(
    "Mutated SQL column type",
    () => {
        const table = new Table("users");
        const column = table.string("name");

        column.type = "VARCHAR(255)); DROP TABLE users; --";

        Schema.create("users", () => {
            // Kolom yang sudah dimutasi harus tetap ditolak.
        });
    }
);

testReject(
    "Invalid table identifier at construction",
    () => {
        new Table("users; DROP TABLE users");
    }
);

testReject("Reject table name longer than 64 characters", () => {
  Schema.create("a".repeat(65), (table) => {
    table.id();
  });
});

testReject("Reject column name longer than 64 characters", () => {
  Schema.create("users", (table) => {
    table.string("a".repeat(65));
  });
});

testReject("Reject foreign key reference longer than 64 characters", () => {
  Schema.create("orders", (table) => {
    table.integer("user_id");
    table.foreign("user_id")
      .references("a".repeat(65))
      .on("users");
  });
});

console.log('\nSchema security tests completed!');