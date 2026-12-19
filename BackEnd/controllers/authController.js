import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { runQuery, insertOne, raw, isDuplicateError } from "../utils/db.js";
import { checkEmployeeAccess } from "../services/employeeApiService.js";
import { logAudit } from "../utils/audit.js";
import { verifyAdminLogin, warnAboutPlainPasswords } from "../utils/adminAccounts.js";

function issueToken(payload, expiresIn) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });
}

// STEP 1 — employee types their Employee No.
export const verifyEmployee = async (req, res) => {
  try {
    const { employeeNo } = req.body;
    if (!employeeNo?.trim()) {
      return res.status(400).json({ success: false, message: "Employee number is required." });
    }

    const access = await checkEmployeeAccess(employeeNo.trim());
    if (!access.employee) {
      return res.status(access.status).json({ success: false, message: access.message });
    }
    const employee = access.employee;

    const result = await runQuery(
      `SELECT credential_id FROM employee_credentials WHERE employee_no = :employeeNo`,
      { employeeNo: employee.employeeNo }
    );

    return res.json({
      success: true,
      employeeNo: employee.employeeNo,
      fullName: employee.fullName,
      department: employee.department,
      hasPassword: result.rows.length > 0,
    });
  } catch (error) {
    console.error("verifyEmployee error:", error.message);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status === 502 ? error.message : "Something went wrong. Try again.",
    });
  }
};

// STEP 2a — first login: employee sets a password.
export const setEmployeePassword = async (req, res) => {
  try {
    const { employeeNo, password } = req.body;
    if (!employeeNo?.trim() || !password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Employee number and a password of at least 6 characters are required.",
      });
    }

    // Re-verify server-side — never trust the client's claimed employeeNo alone.
    const access = await checkEmployeeAccess(employeeNo.trim());
    if (!access.employee) {
      return res.status(access.status).json({ success: false, message: access.message });
    }
    const employee = access.employee;

    const existing = await runQuery(
      `SELECT credential_id FROM employee_credentials WHERE employee_no = :employeeNo`,
      { employeeNo: employee.employeeNo }
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ success: false, message: "Password already set. Please log in instead." });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    try {
      await insertOne("employee_credentials", "credential_id", {
        employee_no: employee.employeeNo,
        plant_code: employee.plantCode,
        password_hash: passwordHash,
        created_at: raw("SYSTIMESTAMP"),
        updated_at: raw("SYSTIMESTAMP"),
      });
    } catch (insertError) {
      // Double-click / two tabs: the employee_no is already registered.
      if (isDuplicateError(insertError)) {
        return res.status(409).json({ success: false, message: "Password already set. Please log in instead." });
      }
      throw insertError;
    }

    const token = issueToken(
      { id: employee.employeeNo, role: "EMPLOYEE", plantCode: employee.plantCode },
      "8h"
    );
    await logAudit({ type: "EMPLOYEE", ref: employee.employeeNo }, "EMPLOYEE_REGISTERED", { table: "EMPLOYEE_CREDENTIALS" }, { plant: employee.plantCode });

    return res.status(201).json({ success: true, token, fullName: employee.fullName });
  } catch (error) {
    console.error("setEmployeePassword error:", error.message);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status === 502 ? error.message : "Something went wrong. Try again.",
    });
  }
};

// STEP 2b — returning employee logs in.
export const employeeLogin = async (req, res) => {
  try {
    const { employeeNo, password } = req.body;
    if (!employeeNo?.trim() || !password) {
      return res.status(400).json({ success: false, message: "Employee number and password are required." });
    }

    const result = await runQuery(
      `SELECT password_hash, plant_code FROM employee_credentials WHERE employee_no = :employeeNo`,
      { employeeNo: employeeNo.trim() }
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "No password set yet for this employee." });
    }

    const { PASSWORD_HASH, PLANT_CODE: plantCode } = result.rows[0];
    const match = await bcrypt.compare(password, PASSWORD_HASH);
    if (!match) {
      return res.status(401).json({ success: false, message: "Incorrect password." });
    }

    // Password is right — but only people who are still active (and in an enabled plant)
    // may enter. This also locks out employees who have left since they registered.
    const access = await checkEmployeeAccess(employeeNo.trim());
    if (!access.employee) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    await runQuery(
      `UPDATE employee_credentials SET last_login_at = SYSTIMESTAMP WHERE employee_no = :employeeNo`,
      { employeeNo: employeeNo.trim() }
    );

    // Use the plant from the live employee record (it may have changed since registration).
    const token = issueToken(
      { id: employeeNo.trim(), role: "EMPLOYEE", plantCode: access.employee.plantCode || plantCode },
      "8h"
    );

    return res.json({ success: true, token });
  } catch (error) {
    console.error("employeeLogin error:", error.message);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status === 502 ? error.message : "Something went wrong. Try again.",
    });
  }
};

// ---------------------------------------------------------------------------
// Admin login — Master (all plants) + one HR account PER PLANT.
// Usernames and bcrypt password HASHES come from .env; see utils/adminAccounts.js.
// The matched plant goes into the login token, so every HR page (employees,
// trainers, trainings, PDFs, analysis) automatically shows only that plant's data.
// ---------------------------------------------------------------------------
warnAboutPlainPasswords();

export const adminLogin = async (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(401).json({ success: false, message: "Invalid admin credentials." });
  }

  const account = await verifyAdminLogin(username, password);
  if (!account) {
    return res.status(401).json({ success: false, message: "Invalid admin credentials." });
  }

  if (account.kind === "SYSTEM") {
    const token = issueToken({ id: "SYSTEM", role: "SYSTEM", plantCode: "ALL" }, "8h");
    await logAudit({ type: "ADMIN", ref: "MASTER" }, "LOGIN", {}, {});
    return res.json({ success: true, token, plantCode: "ALL", role: "SYSTEM" });
  }

  const token = issueToken({ id: account.username, role: "ADMIN", plantCode: account.plantCode }, "12h");
  await logAudit({ type: "ADMIN", ref: account.plantCode }, "LOGIN", {}, {});
  return res.json({ success: true, token, plantCode: account.plantCode, role: "ADMIN" });
};
