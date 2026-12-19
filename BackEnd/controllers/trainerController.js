import { runQuery, insertRow, getNextId, withTransaction, withIdRetry, insertOne, raw, isDuplicateError } from "../utils/db.js";
import { fetchAllEmployees, fetchEmployeeByNo, fetchEmployeeAnyStatus } from "../services/employeeApiService.js";
import {
  TYPE_INTERNAL,
  TYPE_EXTERNAL,
  EXTERNAL_PREFIX,
  isExternalType,
  packExternal,
  unpackExternal,
  describeTrainers,
} from "../services/trainerLookup.js";
import { logAudit, actorOf } from "../utils/audit.js";

/* ------------------------------------------------------------------ *
 *  TRAINERS (managed by HR / plant admins, shared by all 3 plants)
 *
 *  - ONE trainer list for every plant. Two kinds of trainer:
 *      INTERNAL  an employee of any plant (picked from the employee list)
 *      EXTERNAL  an outside person: HR types a name + company, saved in the
 *                COMPANY_NAME column as "Name, Company" (see trainerLookup.js)
 *  - "Remove" never deletes a row (the app has no DELETE right): it sets
 *    IS_ACTIVE = 0. Adding the same person again just switches it back on.
 *  - Old trainings keep working after a trainer is removed.
 * ------------------------------------------------------------------ */

const pageSize = 50;
const MAX_NAME = 60;
const MAX_COMPANY = 80;

// If the DB team has not created the table / columns yet, say so clearly.
const tableMissing = (error) => /ORA-00942|ORA-00904/.test(String(error?.message));
const sendTableMissing = (res) =>
  res.status(500).json({
    success: false,
    message: "The TRAINERS table (with TRAINER_TYPE and COMPANY_NAME columns) is not ready yet. Ask the DB team.",
  });

// Run a handler body; turn a missing table into a clear message.
const guarded = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (tableMissing(error)) return sendTableMissing(res);
    if (/ORA-12899/.test(String(error?.message))) {
      return res.status(400).json({ success: false, message: "That name or company is too long. Please shorten it." });
    }
    throw error; // Express 5 forwards async errors to the JSON error handler
  }
};

const activeTrainerNos = async () => {
  const result = await runQuery(`SELECT employee_no FROM trainers WHERE is_active = 1`);
  return new Set(result.rows.map((r) => String(r.EMPLOYEE_NO).trim().toUpperCase()));
};

const publicEmployee = (e) => ({
  employeeNo: e.employeeNo,
  fullName: e.fullName,
  department: e.department,
  plantCode: e.plantCode,
});

// Current trainers of ALL plants (internal + external), newest first.
export const listTrainers = guarded(async (req, res) => {
  const result = await runQuery(
    `SELECT employee_no, added_by_plant, created_at, trainer_type, company_name
       FROM trainers WHERE is_active = 1 ORDER BY created_at DESC`
  );

  const data = await Promise.all(
    result.rows.map(async (row) => {
      const base = { employeeNo: row.EMPLOYEE_NO, addedByPlant: row.ADDED_BY_PLANT, createdAt: row.CREATED_AT };

      if (isExternalType(row.TRAINER_TYPE)) {
        const { name, company } = unpackExternal(row.COMPANY_NAME);
        return { ...base, trainerType: TYPE_EXTERNAL, fullName: name, company, department: null, plantCode: null };
      }

      let e = null;
      try {
        e = await fetchEmployeeAnyStatus(row.EMPLOYEE_NO);
      } catch {
        /* employee API down: show the number only */
      }
      return {
        ...base,
        trainerType: TYPE_INTERNAL,
        fullName: e?.fullName || null,
        company: "",
        department: e?.department || null,
        plantCode: e?.plantCode || null,
      };
    })
  );

  res.json({ success: true, data });
});

// Employees of every plant that can be made trainers (search + plant filter).
export const searchEmployees = guarded(async (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase();
  const plant = String(req.query.plant || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  const [all, trainers] = await Promise.all([fetchAllEmployees(), activeTrainerNos()]);

  const matches = all.filter((e) => {
    if (plant && e.plantCode !== plant) return false;
    if (!q) return true;
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.employeeNo.toLowerCase().includes(q) ||
      String(e.department || "").toLowerCase().includes(q)
    );
  });

  res.json({
    success: true,
    total: matches.length,
    data: matches
      .slice(0, pageSize)
      .map((e) => ({ ...publicEmployee(e), isTrainer: trainers.has(e.employeeNo.toUpperCase()) })),
  });
});

// ---- INTERNAL trainer (an employee) ----
export const addTrainer = guarded(async (req, res) => {
  const employeeNo = String(req.body?.employeeNo || "").trim();
  if (!employeeNo) {
    return res.status(400).json({ success: false, message: "Employee number is required." });
  }

  // Must be a real employee (of any plant).
  const employee = await fetchEmployeeByNo(employeeNo);
  if (!employee) {
    return res.status(404).json({ success: false, message: "Employee not found." });
  }

  const existing = await runQuery(
    `SELECT is_active FROM trainers WHERE UPPER(employee_no) = :employeeNo`,
    { employeeNo: employee.employeeNo.toUpperCase() }
  );

  if (existing.rows.length > 0) {
    if (Number(existing.rows[0].IS_ACTIVE) === 1) {
      return res.status(409).json({ success: false, message: `${employee.fullName} is already a trainer.` });
    }
    // Was removed earlier: switch the same row back on.
    await runQuery(
      `UPDATE trainers SET is_active = 1, added_by_plant = :plant, updated_at = SYSTIMESTAMP
        WHERE UPPER(employee_no) = :employeeNo`,
      { plant: req.user.plantCode, employeeNo: employee.employeeNo.toUpperCase() }
    );
    await logAudit(actorOf(req), "TRAINER_ADDED", { table: "TRAINERS" }, {
      type: TYPE_INTERNAL, employeeNo: employee.employeeNo, name: employee.fullName, reactivated: true,
    });
    return res.status(201).json({ success: true, data: publicEmployee(employee) });
  }

  let trainerId;
  try {
    trainerId = await insertOne("trainers", "trainer_id", {
      employee_no: employee.employeeNo,
      added_by_plant: req.user.plantCode,
      is_active: 1,
      trainer_type: TYPE_INTERNAL,
      created_at: raw("SYSTIMESTAMP"),
      updated_at: raw("SYSTIMESTAMP"),
    });
  } catch (error) {
    // Two HRs added the same person at the same moment.
    if (isDuplicateError(error)) {
      return res.status(409).json({ success: false, message: `${employee.fullName} is already a trainer.` });
    }
    throw error;
  }

  await logAudit(actorOf(req), "TRAINER_ADDED", { table: "TRAINERS", id: trainerId }, {
    type: TYPE_INTERNAL, employeeNo: employee.employeeNo, name: employee.fullName,
  });
  res.status(201).json({ success: true, data: publicEmployee(employee) });
});

// ---- EXTERNAL trainer (outside person: name + company) ----
export const addExternalTrainer = guarded(async (req, res) => {
  const name = String(req.body?.name || "").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const company = String(req.body?.company || "").replace(/\s+/g, " ").trim();

  if (name.length < 2) {
    return res.status(400).json({ success: false, message: "Trainer name is required." });
  }
  if (name.length > MAX_NAME) {
    return res.status(400).json({ success: false, message: `Trainer name can be at most ${MAX_NAME} characters.` });
  }
  if (company.length > MAX_COMPANY) {
    return res.status(400).json({ success: false, message: `Company name can be at most ${MAX_COMPANY} characters.` });
  }

  const stored = packExternal(name, company); // "Name, Company"
  const label = company ? `${name} (${company})` : name;

  const existing = await runQuery(
    `SELECT trainer_id, employee_no, is_active FROM trainers
      WHERE UPPER(trainer_type) = :type AND UPPER(company_name) = :stored`,
    { type: TYPE_EXTERNAL, stored: stored.toUpperCase() }
  );

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    if (Number(row.IS_ACTIVE) === 1) {
      return res.status(409).json({ success: false, message: `${label} is already a trainer.` });
    }
    await runQuery(
      `UPDATE trainers SET is_active = 1, added_by_plant = :plant, updated_at = SYSTIMESTAMP WHERE trainer_id = :id`,
      { plant: req.user.plantCode, id: row.TRAINER_ID }
    );
    await logAudit(actorOf(req), "TRAINER_ADDED", { table: "TRAINERS", id: row.TRAINER_ID }, {
      type: TYPE_EXTERNAL, name, company, reactivated: true,
    });
    return res.status(201).json({ success: true, data: { employeeNo: row.EMPLOYEE_NO, fullName: name, company } });
  }

  // EMPLOYEE_NO for an outside person is "EXT" + their TRAINER_ID, so it is unique and stays valid forever.
  const { id, employeeNo } = await withIdRetry(() =>
    withTransaction(async (exec) => {
      const newId = await getNextId(exec, "trainers", "trainer_id");
      const no = `${EXTERNAL_PREFIX}${newId}`;
      await insertRow(
        exec,
        "trainers",
        "trainer_id",
        {
          employee_no: no,
          added_by_plant: req.user.plantCode,
          is_active: 1,
          trainer_type: TYPE_EXTERNAL,
          company_name: stored,
          created_at: raw("SYSTIMESTAMP"),
          updated_at: raw("SYSTIMESTAMP"),
        },
        newId
      );
      return { id: newId, employeeNo: no };
    })
  );

  await logAudit(actorOf(req), "TRAINER_ADDED", { table: "TRAINERS", id }, { type: TYPE_EXTERNAL, name, company });
  res.status(201).json({ success: true, data: { employeeNo, fullName: name, company } });
});

// Works for both kinds: internal trainers by employee number, external ones by their EXT number.
export const removeTrainer = guarded(async (req, res) => {
  const employeeNo = String(req.params.employeeNo || "").trim().toUpperCase();

  const found = await runQuery(
    `SELECT trainer_id, trainer_type FROM trainers WHERE UPPER(employee_no) = :employeeNo AND is_active = 1`,
    { employeeNo }
  );
  if (found.rows.length === 0) {
    return res.status(404).json({ success: false, message: "Trainer not found." });
  }

  const info = (await describeTrainers([employeeNo])).get(employeeNo);

  const result = await runQuery(
    `UPDATE trainers SET is_active = 0, updated_at = SYSTIMESTAMP
      WHERE UPPER(employee_no) = :employeeNo AND is_active = 1`,
    { employeeNo }
  );
  if (!result.rowsAffected) {
    return res.status(404).json({ success: false, message: "Trainer not found." });
  }

  await logAudit(actorOf(req), "TRAINER_REMOVED", { table: "TRAINERS", id: found.rows[0].TRAINER_ID }, {
    type: isExternalType(found.rows[0].TRAINER_TYPE) ? TYPE_EXTERNAL : TYPE_INTERNAL,
    employeeNo,
    name: info?.fullName || null,
    company: info?.company || null,
  });
  res.json({ success: true });
});

// One-time helper: turn everyone the employee system already flags as a trainer into TRAINERS rows.
export const importFlaggedTrainers = guarded(async (req, res) => {
  const [all, current] = await Promise.all([fetchAllEmployees(), runQuery(`SELECT employee_no, is_active FROM trainers`)]);
  const known = new Map(current.rows.map((r) => [String(r.EMPLOYEE_NO).toUpperCase(), Number(r.IS_ACTIVE)]));

  let added = 0;
  for (const e of all.filter((x) => x.isTrainer)) {
    const key = e.employeeNo.toUpperCase();
    if (known.has(key)) continue; // already there (active, or removed on purpose) — leave it alone
    try {
      await insertOne("trainers", "trainer_id", {
        employee_no: e.employeeNo,
        added_by_plant: req.user.plantCode,
        is_active: 1,
        trainer_type: TYPE_INTERNAL,
        created_at: raw("SYSTIMESTAMP"),
        updated_at: raw("SYSTIMESTAMP"),
      });
      added++;
    } catch (error) {
      if (!isDuplicateError(error)) throw error;
    }
  }
  if (added > 0) await logAudit(actorOf(req), "TRAINERS_IMPORTED", { table: "TRAINERS" }, { added });
  res.json({ success: true, added });
});
