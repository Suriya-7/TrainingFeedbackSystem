// BackEnd/services/employeeApiService.js
// Employee data now comes straight from the ALL_EMPLOYEE view (TFMS schema).
// SELECT only — this file never writes to the view.
//
// It reuses the Oracle pool created by connectDB() in config/oracleDb.js,
// so no extra .env settings or second connection setup are needed.

import { getConnection } from "../config/oracleDb.js";
import { ACTIVE_STATUSES, PLANT_BY_COMPANY, norm } from "../constants/employeeView.js";

async function query(sql, binds = {}) {
  const conn = await getConnection();
  try {
    const res = await conn.execute(sql, binds); // oracleDb.js sets outFormat = OBJECT
    return res.rows;
  } finally {
    await conn.close();
  }
}

// ---- view row -> the shape the rest of the app already uses ----
const toEmployee = (r) => {
  const fullName = String(r.EMPNAME ?? "").trim();
  return {
    employeeNo: String(r.EMNO).trim(),
    fullName,
    name: fullName,
    gender: r.SEX,
    department: String(r.DEPARTMENT ?? "").trim(),
    designation: String(r.DESIGNATION ?? "").trim(),
    company: r.COMPANY,
    placeWorking: r.PLACE_WORKING,
    plantCode: PLANT_BY_COMPANY[norm(r.COMPANY)] ?? null, // null = unit not enabled yet (AMB, Consultant...)
    status: r.STATUS,
    isActive: ACTIVE_STATUSES.includes(norm(r.STATUS)),
  };
};

const BASE_SELECT = `
  SELECT EMNO, EMPNAME, SEX, DEPARTMENT, DESIGNATION, COMPANY, PLACE_WORKING, STATUS
    FROM ALL_EMPLOYEE`;

// ---- raw lookup: whoever is in the view, any status, any company ----
export async function findEmployee(empNo) {
  const no = String(empNo ?? "").trim();
  if (!no) return null;
  const rows = await query(`${BASE_SELECT} WHERE TRIM(TO_CHAR(EMNO)) = :empNo`, { empNo: no });
  return rows.length ? toEmployee(rows[0]) : null;
}

// ---- login / sign-up check with a clear reason when it is refused ----
// Returns { employee } on success, or { status, message } to send to the browser.
export async function checkEmployeeAccess(empNo) {
  const employee = await findEmployee(empNo);
  if (!employee) return { status: 404, message: "Employee not found." };
  if (!employee.isActive) {
    return { status: 403, message: "This employee number is not active. Please contact HR." };
  }
  if (!employee.plantCode) {
    return { status: 403, message: "Your unit is not enabled for the Training Feedback System yet. Please contact HR." };
  }
  return { employee };
}

// ---- strict lookup used when ASSIGNING people (active + enabled plant only) ----
export async function getEmployeeByNo(empNo) {
  const employee = await findEmployee(empNo);
  return employee && employee.isActive && employee.plantCode ? employee : null;
}

// ---- list (assign-training checklist, trainer picker) ----
let cache = { at: 0, data: null };
const TTL_MS = 5 * 60 * 1000;

export async function listEmployees({ plantCode, activeOnly = true, forceRefresh = false } = {}) {
  if (forceRefresh || !cache.data || Date.now() - cache.at > TTL_MS) {
    try {
      const rows = await query(`${BASE_SELECT} ORDER BY EMPNAME`);
      cache = { at: Date.now(), data: rows.map(toEmployee) };
    } catch (error) {
      if (!cache.data) throw error; // nothing to fall back on
      console.error("ALL_EMPLOYEE refresh failed, serving the previous list:", error.message);
    }
  }
  return cache.data.filter(
    (e) => e.plantCode && (!plantCode || e.plantCode === plantCode) && (!activeOnly || e.isActive)
  );
}

// ---- names the rest of the code already imports ----
function toPlantCode(value) {
  const s = String(value ?? "").trim().toUpperCase().replace(/[\s_-]+/g, "");
  const map = {
    "1": "PLANT1", I: "PLANT1", PLANT1: "PLANT1", PLANTI: "PLANT1",
    "2": "PLANT2", II: "PLANT2", PLANT2: "PLANT2", PLANTII: "PLANT2",
    "3": "PLANT3", III: "PLANT3", PLANT3: "PLANT3", PLANTIII: "PLANT3",
  };
  return map[s] ?? null;
}

export const fetchEmployeeByNo = getEmployeeByNo;          // strict: active + enabled plant
export const fetchEmployeeAnyStatus = findEmployee;        // only for showing names (e.g. old trainers)
export const fetchAllEmployees = () => listEmployees();
export const fetchEmployeesByPlant = async (plant) => {
  const code = toPlantCode(plant);
  return code ? listEmployees({ plantCode: code }) : []; // unknown plant => nobody, never everyone
};
