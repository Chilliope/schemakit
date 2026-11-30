import { Database, DB } from "./src/index.js";

async function main() {
  try {
    await Database.connect({
      host: "localhost",
      user: "root",
      password: "",
      database: "schemakit_test",
    });

    console.log("MySQL connected!\n");

    // 1. WHERE
    console.log("TEST 1: WHERE");

    const test1 = await DB.table("users").where("age", ">", 18).get();

    console.log(test1);

    // 2. OR WHERE
    console.log("\nTEST 2: OR WHERE");

    const test2 = await DB.table("users")
      .where("age", ">", 25)
      .orWhere("name", "Budi")
      .get();

    console.log(test2);

    // 3. WHERE IN
    console.log("\nTEST 3: WHERE IN");

    const test3 = await DB.table("users").whereIn("id", [1, 2, 3]).get();

    console.log(test3);

    // 4. WHERE NOT IN
    console.log("\nTEST 4: WHERE NOT IN");

    const test4 = await DB.table("users").whereNotIn("id", [1, 2, 3]).get();

    console.log(test4);

    // 5. WHERE BETWEEN
    console.log("\nTEST 5: WHERE BETWEEN");

    const test5 = await DB.table("users").whereBetween("age", [18, 25]).get();

    console.log(test5);

    // 6. WHERE NOT BETWEEN
    console.log("\nTEST 6: WHERE NOT BETWEEN");

    const test6 = await DB.table("users")
      .whereNotBetween("age", [18, 25])
      .get();

    console.log(test6);

    // 7. WHERE NULL
    console.log("\nTEST 7: WHERE NULL");

    const test7 = await DB.table("users").whereNull("email").get();

    console.log(test7);

    // 8. WHERE NOT NULL
    console.log("\nTEST 8: WHERE NOT NULL");

    const test8 = await DB.table("users").whereNotNull("email").get();

    console.log(test8);

    // 9. WHERE LIKE
    console.log("\nTEST 9: WHERE LIKE");

    const test9 = await DB.table("users").whereLike("name", "%bud%").get();

    console.log(test9);

    // 10. INNER JOIN
    console.log("\nTEST 10: INNER JOIN");

    const test10 = await DB.table("users")
      .join("orders", "users.id", "=", "orders.user_id")
      .select("users.name", "orders.total")
      .get();

    console.log(test10);

    // 11. LEFT JOIN
    console.log("\nTEST 11: LEFT JOIN");

    const test11 = await DB.table("users")
      .leftJoin("orders", "users.id", "=", "orders.user_id")
      .select("users.name", "orders.total")
      .get();

    console.log(test11);

    // 12. RIGHT JOIN
    console.log("\nTEST 12: RIGHT JOIN");

    const test12 = await DB.table("users")
      .rightJoin("orders", "users.id", "=", "orders.user_id")
      .select("users.name", "orders.total")
      .get();

    console.log(test12);

    // 13. JOIN + WHERE
    console.log("\nTEST 13: JOIN + WHERE");

    const test13 = await DB.table("users")
      .join("orders", "users.id", "=", "orders.user_id")
      .select("users.name", "orders.total")
      .where("orders.total", ">", 200000)
      .get();

    console.log(test13);

    // 14. GROUP BY + SUM
    console.log("\nTEST 14: GROUP BY + SUM");

    const test14 = await DB.table("orders")
      .select("user_id")
      .sum("total", "total_spent")
      .groupBy("user_id")
      .get();

    console.log(test14);

    // 15. GROUP BY + COUNT
    console.log("\nTEST 15: GROUP BY + COUNT");

    const test15 = await DB.table("orders")
      .select("user_id")
      .count("id", "total_orders")
      .groupBy("user_id")
      .get();

    console.log(test15);

    // 16. GROUP BY + HAVING
    console.log("\nTEST 16: GROUP BY + HAVING");

    const test16 = await DB.table("orders")
      .select("user_id")
      .sum("total", "total_spent")
      .groupBy("user_id")
      .having("total_spent", ">", 200000)
      .get();

    console.log(test16);

    // 17. GROUP BY + AVG
    console.log("\nTEST 17: GROUP BY + AVG");

    const test17 = await DB.table("orders")
      .select("user_id")
      .avg("total", "average_order")
      .groupBy("user_id")
      .get();

    console.log(test17);

    // 18. GROUP BY + MIN + MAX
    console.log("\nTEST 18: GROUP BY + MIN + MAX");

    const test18 = await DB.table("orders")
      .select("user_id")
      .min("total", "minimum_order")
      .max("total", "maximum_order")
      .groupBy("user_id")
      .get();

    console.log(test18);

    // 19. GROUP BY + HAVING + ORDER BY
    console.log("\nTEST 19: GROUP BY + HAVING + ORDER BY");

    const test19 = await DB.table("orders")
      .select("user_id")
      .sum("total", "total_spent")
      .count("id", "total_orders")
      .groupBy("user_id")
      .having("total_spent", ">", 200000)
      .orderBy("total_spent", "DESC")
      .get();

    console.log(test19);

    // 20. PAGINATE PAGE 1
    console.log("\nTEST 20: PAGINATE PAGE 1");

    const test20 = await DB.table("users")
      .select("id", "name", "age")
      .orderBy("id", "ASC")
      .paginate(2, 1);

    console.log(test20);

    // 21. PAGINATE PAGE 2
    console.log("\nTEST 21: PAGINATE PAGE 2");

    const test21 = await DB.table("users")
      .select("id", "name", "age")
      .orderBy("id", "ASC")
      .paginate(2, 2);

    console.log(test21);

    // 22. PAGINATE WITH WHERE
    console.log("\nTEST 22: PAGINATE WITH WHERE");

    const test22 = await DB.table("users")
      .where("age", ">", 18)
      .orderBy("id", "ASC")
      .paginate(2, 1);

    console.log(test22);

    // 23. SIMPLE PAGINATE
    console.log("\nTEST 23: SIMPLE PAGINATE");

    const test23 = await DB.table("users")
      .orderBy("id", "ASC")
      .simplePaginate(2, 1);

    console.log(test23);

    // 24. PAGINATE WITH JOIN
    console.log("\nTEST 24: PAGINATE WITH JOIN");

    const test24 = await DB.table("users")
      .join("orders", "users.id", "=", "orders.user_id")
      .select("users.name", "orders.total")
      .orderBy("orders.id", "ASC")
      .paginate(2, 1);

    console.log(test24);

    // 25. PAGINATE WITH GROUP BY
    console.log("\nTEST 25: PAGINATE WITH GROUP BY");

    const test25 = await DB.table("orders")
      .select("user_id")
      .sum("total", "total_spent")
      .groupBy("user_id")
      .orderBy("user_id", "ASC")
      .paginate(2, 1);

    console.log(test25);

    console.log("\nAll tests completed!");
  } catch (error) {
    console.error("Test failed:", error.message);
  } finally {
    await Database.close();
  }
}

main();
