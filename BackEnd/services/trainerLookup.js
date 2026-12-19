import { runQuery } from "../utils/db.js";
import { fetchEmployeeAnyStatus } from "./employeeApiService.js";

/* ------------------------------------------------------------------ *
 *  TRAINERS: internal (an employee) and external (outside person).
 *
 *  The TRAINERS table cannot be altered, so an external trainer is kept like this:
 *    TRAINER_TYPE = 'EXTERNAL'
 *    COMPANY_NAME = "Name, Company"        e.g. "Suriya, ABC Company"
 *    EMPLOYEE_NO  = "EXT" + TRAINER_ID     e.g. "EXT7"  (stands in for an employee number
 *                                           so trainings, remove, etc. work the same way)
 *  Internal trainers: TRAINER_TYPE = 'INTERNAL', COMPANY_NAME empty.
 * ------------------------------------------------------------------ */

export const TYPE_INTERNAL = "INTERNAL";
export const TYPE_EXTERNAL = "EXTERNAL";
export const EXTERNAL_PREFIX = "EXT";

export const isExternalType = (type) => String(type || "").trim().toUpperCase() === TYPE_EXTERNAL;

// ("Suriya", "ABC Company") -> "Suriya, ABC Company"; no company -> just "Suriya".
export const packExternal = (name, company) => {
  const n = String(name || "").replace(/,/g, " ").replace(/\s+/g, " ").trim(); // a comma in the name would break reading it back
  const c = String(company || "").replace(/\s+/g, " ").trim();
  return c ? `${n}, ${c}` : n;
};

// "Suriya, ABC Company" -> { name: "Suriya", company: "ABC Company" } (split at the FIRST comma).
export const unpackExternal = (stored) => {
  const s = String(stored || "").trim();
  const i = s.indexOf(",");
  if (i < 0) return { name: s, company: "" };
  return { name: s.slice(0, i).trim(), company: s.slice(i + 1).trim() };
};

const key = (no) => String(no || "").trim().toUpperCase();

/**
 * Names for a list of trainer numbers (internal OR external).
 * Returns Map( UPPER(no) -> { employeeNo, fullName, company, department, plantCode, isExternal } ).
 * If the employee API is down, an internal trainer simply has no name (the number is shown).
 */
export async function describeTrainers(employeeNos) {
  const nos = [...new Set((employeeNos || []).map(key).filter(Boolean))];
  const out = new Map();
  if (nos.length === 0) return out;

  const binds = {};
  nos.forEach((n, i) => (binds[`n${i}`] = n));
  let rows = [];
  try {
    const result = await runQuery(
      `SELECT employee_no, trainer_type, company_name FROM trainers
        WHERE UPPER(employee_no) IN (${nos.map((_, i) => `:n${i}`).join(", ")})`,
      binds
    );
    rows = result.rows;
  } catch (error) {
    if (!/ORA-00942|ORA-00904/.test(String(error?.message))) throw error; // table/columns not created yet: treat as none
  }

  const external = new Map(rows.filter((r) => isExternalType(r.TRAINER_TYPE)).map((r) => [key(r.EMPLOYEE_NO), r]));

  await Promise.all(
    nos.map(async (no) => {
      const ext = external.get(no);
      if (ext) {
        const { name, company } = unpackExternal(ext.COMPANY_NAME);
        out.set(no, { employeeNo: ext.EMPLOYEE_NO, fullName: name, company, department: null, plantCode: null, isExternal: true });
        return;
      }
      let e = null;
      try {
        e = await fetchEmployeeAnyStatus(no);
      } catch {
        /* employee API down: show the number only */
      }
      out.set(no, {
        employeeNo: e?.employeeNo || no,
        fullName: e?.fullName || null,
        company: "",
        department: e?.department || null,
        plantCode: e?.plantCode || null,
        isExternal: false,
      });
    })
  );
  return out;
}

// Adds TRAINER_NAME / TRAINER_COMPANY / TRAINER_IS_EXTERNAL to rows that have TRAINER_EMPLOYEE_NO.
export async function withTrainerNames(rows) {
  const info = await describeTrainers(rows.map((r) => r.TRAINER_EMPLOYEE_NO));
  return rows.map((r) => {
    const t = info.get(key(r.TRAINER_EMPLOYEE_NO));
    return {
      ...r,
      TRAINER_NAME: t?.fullName || null,
      TRAINER_COMPANY: t?.company || null,
      TRAINER_IS_EXTERNAL: !!t?.isExternal,
    };
  });
}
