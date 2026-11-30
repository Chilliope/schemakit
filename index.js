import { Database, DB } from "./src/index.js";

async function main() {
  try {
    await Database.connect({
      host: "localhost",
      user: "root",
      password: "",
      database: "schemakit_test",
    });

    console.log("MySQL connected!");

    // INSERT
    const inserted = await DB.table("users").insert({
      name: "Budi",
      email: "budi@example.com",
      age: 20,
    });

    console.log("Inserted ID:", inserted.insertId);

    // SELECT
    const users = await DB.table("users")
      .select("id", "name", "email", "age")
      .where("age", ">=", 18)
      .whereIn("id", [1, 2, 3, 4, 5])
      .orWhere("name", "Budi")
      .orderBy("name", "ASC")
      .get();

    console.log("Users:", users);

    // FIRST
    const user = await DB.table("users")
      .where("email", "budi@example.com")
      .first();

    console.log("First user:", user);

    // COUNT
    const total = await DB.table("users").count();

    console.log("Total users:", total);

    // UPDATE
    const updated = await DB.table("users")
      .where("email", "budi@example.com")
      .update({
        age: 21,
      });

    console.log("Updated rows:", updated.affectedRows);

    // DELETE
    // Sengaja tidak dijalankan otomatis agar data pengujian tetap ada.
    // const deleted = await DB.table('users')
    //     .where('email', 'budi@example.com')
    //     .delete();
  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    await Database.close();
  }
}

main();
