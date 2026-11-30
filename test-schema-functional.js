import { Schema } from "./src/schema.js";

function testPass(name, callback) {
    try {
        callback();
        console.log(`PASS: ${name}`);
    } catch (error) {
        console.log(`FAIL: ${name} - ${error.message}`);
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

function assert(condition, message) {
    if (!condition) throw new Error(message);
}

console.log("\nSCHEMAKIT FUNCTIONAL TESTS\n");

// CREATE TABLE
testPass("Create table with inline primary key", () => {
    const sql = Schema.create("users", (table) => {
        table.id();
        table.string("name", 100).notNullable();
    });

    assert(sql.includes("PRIMARY KEY"), "Primary key missing.");
});

testPass("Create table with composite primary key", () => {
    const sql = Schema.create("enrollments", (table) => {
        table.integer("student_id");
        table.integer("course_id");
        table.primary(["student_id", "course_id"]);
    });

    assert(
        sql.includes("PRIMARY KEY (`student_id`, `course_id`)"),
        "Composite primary key missing."
    );
});

testReject("Reject duplicate column names", () => {
    Schema.create("users", (table) => {
        table.string("email");
        table.string("EMAIL");
    });
});

testReject("Reject missing primary key column", () => {
    Schema.create("users", (table) => {
        table.integer("id");
        table.primary(["unknown_id"]);
    });
});

// ALTER TABLE
testPass("Add column", () => {
    const sql = Schema.table("users", (table) => {
        table.string("phone", 20);
    });

    assert(sql.includes("ADD COLUMN"), "ADD COLUMN missing.");
});

testPass("Drop column", () => {
    const sql = Schema.table("users", (table) => {
        table.dropColumn("phone");
    });

    assert(sql.includes("DROP COLUMN `phone`"), "DROP COLUMN missing.");
});

testPass("Rename column", () => {
    const sql = Schema.table("users", (table) => {
        table.renameColumn("name", "full_name");
    });

    assert(
        sql.includes("RENAME COLUMN `name` TO `full_name`"),
        "RENAME COLUMN missing."
    );
});

testPass("Drop foreign key", () => {
    const sql = Schema.table("orders", (table) => {
        table.dropForeign("fk_orders_user_id");
    });

    assert(
        sql.includes("DROP FOREIGN KEY `fk_orders_user_id`"),
        "DROP FOREIGN KEY missing."
    );
});

// FOREIGN KEY
testPass("Create foreign key with cascade", () => {
    const sql = Schema.create("orders", (table) => {
        table.id();
        table.integer("user_id");

        table.foreign("user_id")
            .references("id")
            .on("users")
            .onDelete("CASCADE");
    });

    assert(sql.includes("ON DELETE CASCADE"), "CASCADE missing.");
});

testPass("Add foreign key through ALTER TABLE", () => {
    const sql = Schema.table("orders", (table) => {
        table.foreign("user_id")
            .references("id")
            .on("users")
            .onDelete("CASCADE");
    });

    assert(
        sql.includes("ADD CONSTRAINT"),
        "ALTER TABLE foreign key constraint missing."
    );

    assert(
        sql.includes("REFERENCES `users` (`id`)"),
        "Foreign key reference missing."
    );
});

testReject("Reject SET NULL on NOT NULL foreign key column", () => {
    Schema.create("orders", (table) => {
        table.id();

        table.integer("user_id").notNullable();

        table.foreign("user_id")
            .references("id")
            .on("users")
            .onDelete("SET NULL");
    });
});

testPass("Generate foreign key constraint within 64 characters", () => {
    const tableName = "a".repeat(40);
    const columnName = "b".repeat(40);

    const sql = Schema.create(tableName, (table) => {
        table.bigInteger(columnName);

        table.foreign(columnName)
            .references("id")
            .on("users");
    });

    const match = sql.match(/CONSTRAINT `([^`]+)`/);

    assert(match, "Constraint name was not generated.");
    assert(
        match[1].length <= 64,
        `Constraint name exceeds 64 characters: ${match[1].length}`
    );
});

testReject("Reject duplicate foreign key constraint names", () => {
    Schema.create("orders", (table) => {
        table.integer("user_id");

        table.foreign("user_id")
            .references("id")
            .on("users");

        table.foreign("user_id")
            .references("id")
            .on("customers");
    });
});

console.log("\nFunctional tests completed!");