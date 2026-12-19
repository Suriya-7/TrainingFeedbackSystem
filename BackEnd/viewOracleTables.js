
import dotenv from "dotenv";
import oracledb from "oracledb";

dotenv.config();

async function viewOracleTables() {
  let connection;

  try {
    // Initialize Oracle Thick Client
    if (process.env.ORACLE_CLIENT_LIB_DIR) {
      oracledb.initOracleClient({
        libDir: process.env.ORACLE_CLIENT_LIB_DIR,
      });
    }

    // Validate environment variables
    const required = [
      "ORACLE_HOST",
      "ORACLE_PORT",
      "ORACLE_SID",
      "ORACLE_USER",
      "ORACLE_PASSWORD",
    ];

    for (const key of required) {
      if (!process.env[key]) {
        throw new Error(`Missing environment variable: ${key}`);
      }
    }

    // Oracle SID connection string
    const connectString =
      `(DESCRIPTION=` +
      `(ADDRESS=(PROTOCOL=TCP)` +
      `(HOST=${process.env.ORACLE_HOST})` +
      `(PORT=${process.env.ORACLE_PORT}))` +
      `(CONNECT_DATA=(SID=${process.env.ORACLE_SID})))`;

    // Connect to database
    connection = await oracledb.getConnection({
      user: process.env.ORACLE_USER,
      password: process.env.ORACLE_PASSWORD,
      connectString,
    });

    console.log("\nConnected to Oracle Database successfully!");

    // Get all tables and columns
    const result = await connection.execute(
      `SELECT
          t.TABLE_NAME,
          c.COLUMN_NAME,
          c.DATA_TYPE,
          c.DATA_LENGTH,
          c.DATA_PRECISION,
          c.DATA_SCALE,
          c.NULLABLE,
          c.COLUMN_ID
       FROM USER_TABLES t
       JOIN USER_TAB_COLUMNS c
         ON t.TABLE_NAME = c.TABLE_NAME
       ORDER BY t.TABLE_NAME, c.COLUMN_ID`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const tables = {};

    for (const row of result.rows) {
      if (!tables[row.TABLE_NAME]) {
        tables[row.TABLE_NAME] = [];
      }

      tables[row.TABLE_NAME].push({
        COLUMN: row.COLUMN_NAME,
        TYPE: row.DATA_TYPE,
        LENGTH: row.DATA_LENGTH,
        PRECISION: row.DATA_PRECISION,
        SCALE: row.DATA_SCALE,
        NULLABLE: row.NULLABLE,
      });
    }

    console.log("\n========== DATABASE STRUCTURE ==========");

    for (const [tableName, columns] of Object.entries(tables)) {
      console.log(`\nTABLE: ${tableName}`);
      console.table(columns);
    }

    console.log("\nTotal tables:", Object.keys(tables).length);

  } catch (error) {
    console.error("\nOracle Error:", error.message);

  } finally {
    if (connection) {
      await connection.close();
      console.log("\nDatabase connection closed.");
    }
  }
}

viewOracleTables();
