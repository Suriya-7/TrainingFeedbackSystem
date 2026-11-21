// BackEnd/services/employeeApiService.js
// Reads employees from the ALL_EMPLOYEE view (TFMS schema). SELECT only.

import 'dotenv/config';
import oracledb from 'oracledb';
import { ACTIVE_STATUSES, PLANT_BY_COMPANY, norm } from '../constants/employeeView.js';

// ---- Oracle connection (self-contained so you can test right away) ----
// If your project already has an Oracle pool/helper, you can replace getPool()
// with it. Env names match the diagnostic script.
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

let poolPromise;
function getPool() {
  if (!poolPromise) {
    poolPromise = oracledb.createPool({
      user: ORACLE_USER,
      password: ORACLE_PASSWORD,
      connectString:
        `(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${ORACLE_HOST})(PORT=${ORACLE_PORT}))` +
        `(CONNECT_DATA=(SID=${ORACLE_SID})))`,
      poolMin: 0,
      poolMax: 4,
      poolTimeout: 60,
    });
  }
  return poolPromise;
}

async function query(sql, binds = {}) {
  const pool = await getPool();
  const conn = await pool.getConnection();
  try {
    const res = await conn.execute(sql, binds);
    return res.rows;
  } finally {
    await conn.close();
  }
}

// ---- Row -> app shape ----
const toEmployee = (r) => {
  const name = (r.EMPNAME ?? '').trim();
  const employeeNo = String(r.EMNO).trim();
  return {
    employeeNo,
    name,
    gender:       r.SEX,
    department:   (r.DEPARTMENT ?? '').trim(),
    designation:  (r.DESIGNATION ?? '').trim(),
    company:      r.COMPANY,
    placeWorking: r.PLACE_WORKING,
    plantCode:    PLANT_BY_COMPANY[norm(r.COMPANY)] ?? null,
    status:       r.STATUS,
    isActive:     ACTIVE_STATUSES.includes(norm(r.STATUS)),

    // Aliases so existing screens/controllers find the name and number
    // under whichever field name they were written against
    employeeName: name,
    empName:      name,
    fullName:     name,
    employee_name: name,
    empNo:        employeeNo,
    employeeNumber: employeeNo,
  };
};

const BASE_SELECT = `
  SELECT EMNO, EMPNAME, SEX, DEPARTMENT, DESIGNATION, COMPANY, PLACE_WORKING, STATUS
    FROM ALL_EMPLOYEE`;

// ---- One employee (login / signup identity check) ----
// Returns null if not found OR not in a mapped plant (AMB, Consultant, etc. for now).
// Check emp.isActive yourself to show an "inactive" message if you want one.
export async function getEmployeeByNo(empNo) {
  const rows = await query(
    `${BASE_SELECT} WHERE TRIM(TO_CHAR(EMNO)) = :empNo`,
    { empNo: String(empNo).trim() }
  );
  if (!rows.length) return null;
  const emp = toEmployee(rows[0]);
  return emp.plantCode ? emp : null;
}

// ---- List (plant filter, assign-training checklist, trainer picker) ----
let cache = { at: 0, data: null };
const TTL_MS = 10 * 60 * 1000;

export async function listEmployees({ plantCode, activeOnly = true, forceRefresh = false } = {}) {
  if (forceRefresh || !cache.data || Date.now() - cache.at > TTL_MS) {
    const rows = await query(`${BASE_SELECT} ORDER BY EMPNAME`);
    cache = { at: Date.now(), data: rows.map(toEmployee) };
  }
  return cache.data.filter(
    (e) =>
      e.plantCode &&                                  // only mapped plants for now
      (!plantCode || e.plantCode === plantCode) &&
      (!activeOnly || e.isActive)
  );
}
// ---- Compatibility layer: old function names used by existing controllers ----

// Accepts "PLANT1", "Plant I", "Plant 1", 1, "I" ... and returns "PLANT1" etc.
function toPlantCode(value) {
  const s = String(value ?? '').trim().toUpperCase().replace(/[\s_-]+/g, '');
  const map = {
    '1': 'PLANT1', 'I': 'PLANT1', 'PLANT1': 'PLANT1', 'PLANTI': 'PLANT1',
    '2': 'PLANT2', 'II': 'PLANT2', 'PLANT2': 'PLANT2', 'PLANTII': 'PLANT2',
    '3': 'PLANT3', 'III': 'PLANT3', 'PLANT3': 'PLANT3', 'PLANTIII': 'PLANT3',
  };
  return map[s] ?? null;
}

export const fetchEmployeeByNo = getEmployeeByNo;

export const fetchAllEmployees = () => listEmployees();

export const fetchEmployeesByPlant = async (plant) => {
  const code = toPlantCode(plant);
  return code ? listEmployees({ plantCode: code }) : []; // unknown plant => nobody, never everyone
};