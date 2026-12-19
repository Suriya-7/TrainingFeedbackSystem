import { runQuery } from "../utils/db.js";
import { listEmployees, findEmployee } from "../services/employeeApiService.js";
import { logAudit, actorOf } from "../utils/audit.js";

/* ------------------------------------------------------------------ *
 *  PASSWORD RESET (HR and Master: employees of every plant)
 *
 *  "Reset" = delete the employee's row from EMPLOYEE_CREDENTIALS.
 *  The next time the employee types their number on the login page,
 *  verifyEmployee() sees "no password yet" and shows the normal
 *  "set a new password" step.
 *
 *  Feedback is NOT touched: TRAINING_FEEDBACK is linked by EMPLOYEE_NO,
 *  never by the credential row.
 * ------------------------------------------------------------------ */


const MAX_RESULTS = 50;

// "A.Suriya", "SURIYA A", "suriya  a" all become comparable: lower case, punctuation -> spaces.
const clean = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Every word the HR typed must appear somewhere in the name or the employee number, in any order.
const matchesQuery = (employee, words) => {
  const haystack = `${clean(employee.fullName)} ${clean(employee.employeeNo)}`;
  return words.every((w) => haystack.includes(w));
};

// GET /api/credentials?q=ravi
export const searchForReset = async (req, res) => {
  const q = clean(req.query.q);
  const words = q.split(" ").filter(Boolean);
  if (q.length < 2) {
    return res.json({ success: true, data: [], total: 0 });
  }

  const plantCode = undefined; // every plant, for HR and Master alike
  const employees = await listEmployees({ plantCode });
  const matches = employees.filter((e) => matchesQuery(e, words));
  console.log(`[reset-password search] "${q}" plant=${plantCode || "ALL"}: ${employees.length} employees checked, ${matches.length} matched`);
  const page = matches.slice(0, MAX_RESULTS);

  const creds = new Map();
  if (page.length) {
    const binds = {};
    page.forEach((e, i) => (binds[`n${i}`] = e.employeeNo));
    const result = await runQuery(
      `SELECT employee_no, last_login_at, created_at FROM employee_credentials
        WHERE employee_no IN (${page.map((_, i) => `:n${i}`).join(", ")})`,
      binds
    );
    result.rows.forEach((r) => creds.set(String(r.EMPLOYEE_NO).trim(), r));
  }

  res.json({
    success: true,
    total: matches.length,
    data: page.map((e) => {
      const c = creds.get(e.employeeNo);
      return {
        employeeNo: e.employeeNo,
        fullName: e.fullName,
        department: e.department,
        plantCode: e.plantCode,
        hasPassword: !!c,
        lastLoginAt: c?.LAST_LOGIN_AT || null,
        passwordSetAt: c?.CREATED_AT || null,
      };
    }),
  });
};

// POST /api/credentials/:employeeNo/reset
export const resetPassword = async (req, res) => {
  const employeeNo = String(req.params.employeeNo || "").trim();
  if (!employeeNo) {
    return res.status(400).json({ success: false, message: "Employee number is required." });
  }

  const cred = await runQuery(
    `SELECT credential_id, plant_code FROM employee_credentials WHERE employee_no = :employeeNo`,
    { employeeNo }
  );
  if (cred.rows.length === 0) {
    return res.status(404).json({ success: false, message: "This employee has no password set, so there is nothing to reset." });
  }

  const employee = await findEmployee(employeeNo);
  const employeePlant = employee?.plantCode || cred.rows[0].PLANT_CODE;

  try {
    await runQuery(`DELETE FROM employee_credentials WHERE employee_no = :employeeNo`, { employeeNo });
  } catch (error) {
    const text = String(error?.message);
    if (/ORA-01031/.test(text)) {
      return res.status(403).json({
        success: false,
        message: "The database user has no DELETE permission on EMPLOYEE_CREDENTIALS. Ask the DB team to grant it.",
      });
    }
    throw error;
  }

  await logAudit(
    actorOf(req),
    "PASSWORD_RESET",
    { table: "EMPLOYEE_CREDENTIALS", id: cred.rows[0].CREDENTIAL_ID },
    { employeeNo, plant: employeePlant }
  );

  res.json({ success: true, message: "Password removed. The employee will set a new one at the next login." });
};
