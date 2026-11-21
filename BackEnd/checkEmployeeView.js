// checkEmployeeView2.js
// Run from BackEnd folder:  node checkEmployeeView2.js 1234 5678
// (pass 1-3 employee numbers you KNOW: yourself, someone who resigned, a colleague)
// Read-only: SELECT only.

import 'dotenv/config';
import oracledb from 'oracledb';

const {
  ORACLE_USER, ORACLE_PASSWORD, ORACLE_HOST,
  ORACLE_PORT = '1521', ORACLE_SID, ORACLE_CLIENT_LIB_DIR,
} = process.env;

try {
  oracledb.initOracleClient(ORACLE_CLIENT_LIB_DIR ? { libDir: ORACLE_CLIENT_LIB_DIR } : {});
} catch (e) {
  if (!String(e.message).includes('already been initialized')) throw e;
}
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

const connectString =
  `(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${ORACLE_HOST})(PORT=${ORACLE_PORT}))` +
  `(CONNECT_DATA=(SID=${ORACLE_SID})))`;

const line = (t) => console.log(`\n${'='.repeat(60)}\n${t}\n${'='.repeat(60)}`);

async function run(conn, title, sql, binds = {}) {
  line(title);
  try {
    const res = await conn.execute(sql, binds);
    if (!res.rows.length) return console.log('(no rows)');
    console.table(res.rows);
  } catch (err) {
    console.error('FAILED:', err.message);
  }
}

const empNos = process.argv.slice(2);
let conn;
try {
  conn = await oracledb.getConnection({ user: ORACLE_USER, password: ORACLE_PASSWORD, connectString });

  // A. Known people: what STATUS do they have?
  for (const no of empNos) {
    await run(
      conn,
      `A. Employee ${no}`,
      `SELECT EMNO, EMPNAME, DEPARTMENT, DESIGNATION, COMPANY, PLACE_WORKING, STATUS
         FROM ALL_EMPLOYEE WHERE TRIM(TO_CHAR(EMNO)) = :no`,
      { no }
    );
  }

  // B. The one STATUS = 'R' row
  await run(
    conn,
    "B. The single STATUS = 'R' employee",
    `SELECT EMNO, EMPNAME, DEPARTMENT, DESIGNATION, COMPANY, PLACE_WORKING, STATUS
       FROM ALL_EMPLOYEE WHERE STATUS = 'R'`
  );

  // C. COMPANY x PLACE_WORKING for STATUS = 'A'
  await run(
    conn,
    "C. STATUS = 'A': COMPANY x PLACE_WORKING",
    `SELECT COMPANY, PLACE_WORKING, COUNT(*) AS CNT
       FROM ALL_EMPLOYEE WHERE STATUS = 'A'
      GROUP BY COMPANY, PLACE_WORKING
      ORDER BY COMPANY, CNT DESC`
  );

  // D. Same for STATUS = 'C'
  await run(
    conn,
    "D. STATUS = 'C': COMPANY x PLACE_WORKING",
    `SELECT COMPANY, PLACE_WORKING, COUNT(*) AS CNT
       FROM ALL_EMPLOYEE WHERE STATUS = 'C'
      GROUP BY COMPANY, PLACE_WORKING
      ORDER BY COMPANY, CNT DESC`
  );

  // E. Highest EMNO per status (active people usually have the newest numbers)
  await run(
    conn,
    'E. EMNO range per STATUS',
    `SELECT STATUS, MIN(EMNO) AS MIN_EMNO, MAX(EMNO) AS MAX_EMNO, COUNT(*) AS CNT
       FROM ALL_EMPLOYEE GROUP BY STATUS`
  );

  // F. Consultants: which status and place?
  await run(
    conn,
    "F. COMPANY = 'Consultant' by STATUS and PLACE_WORKING",
    `SELECT STATUS, PLACE_WORKING, COUNT(*) AS CNT
       FROM ALL_EMPLOYEE WHERE COMPANY = 'Consultant'
      GROUP BY STATUS, PLACE_WORKING ORDER BY STATUS, CNT DESC`
  );

  line('DONE - paste the output back');
} catch (err) {
  console.error('Connection failed:', err.message);
  process.exitCode = 1;
} finally {
  if (conn) await conn.close();
}