import mysql from "mysql2/promise";

export class Database {
  static pool = null;

  static async connect(config) {
    // Jika pool sudah ada, periksa apakah masih bisa digunakan.
    if (this.pool) {
      try {
        const connection = await this.pool.getConnection();
        await connection.ping();
        connection.release();

        return true;
      } catch {
        const oldPool = this.pool;
        this.pool = null;

        try {
          await oldPool.end();
        } catch {
          // Pool lama sudah tidak dapat digunakan.
        }
      }
    }

    const pool = mysql.createPool({
      host: config.host ?? "localhost",
      port: config.port ?? 3306,
      user: config.user,
      password: config.password ?? "",
      database: config.database,
      // Treat MySQL DATE, DATETIME, and TIMESTAMP values as UTC.
      // The API stores UTC values and the frontend converts them to each
      // user's local timezone.
      timezone: "Z",
      waitForConnections: true,
      connectionLimit: config.connectionLimit ?? 10,
      queueLimit: 0,
    });

    // Keep every MySQL session in UTC so UTC_TIMESTAMP() and TIMESTAMP
    // columns use the same timezone, regardless of the server's local zone.
    pool.on("connection", (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });

    this.pool = pool;

    try {
      const connection = await pool.getConnection();
      await connection.ping();
      connection.release();

      return true;
    } catch (error) {
      this.pool = null;

      try {
        await pool.end();
      } catch {
        // Abaikan error saat membersihkan pool yang gagal.
      }

      throw new Error(`Database connection failed: ${error.message}`);
    }
  }

  static async execute(sql, params = []) {
    if (!this.pool) {
      throw new Error(
        "Database is not connected. Call Database.connect() first.",
      );
    }

    const [result] = await this.pool.execute(sql, params);

    return result;
  }

  static async query(sql, params = []) {
    if (!this.pool) {
      throw new Error(
        "Database is not connected. Call Database.connect() first.",
      );
    }

    const [rows] = await this.pool.execute(sql, params);

    return rows;
  }

  static async close() {
    if (!this.pool) return;

    const pool = this.pool;

    // Reset referensi sebelum menutup pool.
    this.pool = null;

    await pool.end();
  }

  static isConnected() {
    return this.pool !== null;
  }

  // =========================
  // TRANSACTIONS
  // =========================

  static async transaction(callback) {
    if (!this.pool) {
      throw new Error(
        "Database is not connected. Call Database.connect() first.",
      );
    }

    if (typeof callback !== "function") {
      throw new Error("Transaction callback must be a function.");
    }

    const connection = await this.pool.getConnection();

    try {
      await connection.beginTransaction();

      const trx = {
        execute: async (sql, params = []) => {
          const [result] = await connection.execute(sql, params);
          return result;
        },

        query: async (sql, params = []) => {
          const [rows] = await connection.execute(sql, params);
          return rows;
        },
      };

      const result = await callback(trx);

      await connection.commit();

      return result;
    } catch (error) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        error.rollbackError = rollbackError;
      }

      throw error;
    } finally {
      connection.release();
    }
  }

  static async withAdvisoryLock(name, timeout = 10, callback) {
    if (!this.pool) {
      throw new Error(
        "Database is not connected. Call Database.connect() first.",
      );
    }

    if (typeof name !== "string" || name.length === 0 || name.length > 64) {
      throw new Error("Lock name must contain 1–64 characters.");
    }

    if (!Number.isSafeInteger(timeout) || timeout < 0) {
      throw new Error("Lock timeout must be a non-negative safe integer.");
    }

    if (typeof callback !== "function") {
      throw new Error("Lock callback must be a function.");
    }

    const connection = await this.pool.getConnection();

    let lockAcquired = false;
    let connectionDestroyed = false;
    let executorActive = true;
    let result;
    let operationError = null;
    let releaseError = null;

    const destroyConnection = () => {
      if (connectionDestroyed) return;

      connectionDestroyed = true;
      connection.destroy();
    };

    const executor = {
      execute: async (sql, params = []) => {
        if (!executorActive) {
          throw new Error("Lock executor is no longer active.");
        }

        const [result] = await connection.execute(sql, params);
        return result;
      },

      query: async (sql, params = []) => {
        if (!executorActive) {
          throw new Error("Lock executor is no longer active.");
        }

        const [rows] = await connection.execute(sql, params);
        return rows;
      },
    };

    try {
      let rows;

      try {
        [rows] = await connection.execute("SELECT GET_LOCK(?, ?) AS acquired", [
          name,
          timeout,
        ]);
      } catch (error) {
        // Hasil GET_LOCK tidak diketahui. Tutup koneksi agar
        // lock yang mungkin sudah diperoleh tidak tertinggal.
        destroyConnection();
        throw error;
      }

      if (rows[0]?.acquired !== 1) {
        throw new Error(`Could not acquire migration lock: ${name}`);
      }

      lockAcquired = true;

      result = await callback(executor);
    } catch (error) {
      operationError = error;
    } finally {
      executorActive = false;

      if (lockAcquired && !connectionDestroyed) {
        try {
          const [rows] = await connection.execute(
            "SELECT RELEASE_LOCK(?) AS released",
            [name],
          );

          if (rows[0]?.released !== 1) {
            throw new Error(`Failed to release advisory lock: ${name}`);
          }
        } catch (error) {
          releaseError = error;
          destroyConnection();
        }
      }

      if (!connectionDestroyed) {
        connection.release();
      }
    }

    if (operationError) {
      if (releaseError) {
        operationError.releaseError = releaseError;
      }

      throw operationError;
    }

    if (releaseError) {
      throw releaseError;
    }

    return result;
  }
}
