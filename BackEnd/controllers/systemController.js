import { runQuery, withTransaction } from "../utils/db.js";
import { withTrainerNames } from "../services/trainerLookup.js";
import { logAudit, actorOf } from "../utils/audit.js";

/* ------------------------------------------------------------------ *
 *  Cross-plant view (all 3 plants): current trainings, removing a
 *  training, and the audit log.
 * ------------------------------------------------------------------ */

const asId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Every training of every plant with live pending / completed counts.
export const listAllTrainings = async (req, res) => {
  const result = await runQuery(
    `SELECT t.training_id, t.plant_code, tt.training_name, t.trainer_employee_no, t.created_at,
            SUM(CASE WHEN f.status = 'PENDING' THEN 1 ELSE 0 END) AS pending_count,
            SUM(CASE WHEN f.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_count
       FROM trainings t
       JOIN training_types tt ON tt.training_type_id = t.training_type_id
       LEFT JOIN training_feedback f ON f.training_id = t.training_id
      GROUP BY t.training_id, t.plant_code, tt.training_name, t.trainer_employee_no, t.created_at
      ORDER BY t.created_at DESC`
  );
  res.json({ success: true, data: await withTrainerNames(result.rows) });
};

// Remove one training together with its assignments / feedback.
export const deleteTraining = async (req, res) => {
  const trainingId = asId(req.params.id);
  if (!trainingId) {
    return res.status(400).json({ success: false, message: "Invalid training id." });
  }

  const found = await runQuery(
    `SELECT t.training_id, t.plant_code, t.trainer_employee_no, tt.training_name
       FROM trainings t
       JOIN training_types tt ON tt.training_type_id = t.training_type_id
      WHERE t.training_id = :trainingId`,
    { trainingId }
  );
  if (found.rows.length === 0) {
    return res.status(404).json({ success: false, message: "Training not found." });
  }
  const training = found.rows[0];

  const counts = await runQuery(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
       FROM training_feedback WHERE training_id = :trainingId`,
    { trainingId }
  );

  try {
    // Both deletes succeed together or neither happens.
    await withTransaction(async (exec) => {
      await exec(`DELETE FROM training_feedback WHERE training_id = :trainingId`, { trainingId });
      await exec(`DELETE FROM trainings WHERE training_id = :trainingId`, { trainingId });
    });
  } catch (error) {
    const text = String(error?.message);
    if (/ORA-01031/.test(text)) {
      return res.status(403).json({
        success: false,
        message: "The database user has no DELETE permission on TRAININGS / TRAINING_FEEDBACK. Ask the DB team to grant it.",
      });
    }
    if (/ORA-02292/.test(text)) {
      return res.status(409).json({ success: false, message: "This training is still referenced by other records, so it cannot be removed." });
    }
    throw error;
  }

  await logAudit(actorOf(req), "TRAINING_DELETED", { table: "TRAININGS", id: trainingId }, {
    plant: training.PLANT_CODE,
    training: training.TRAINING_NAME,
    trainer: training.TRAINER_EMPLOYEE_NO,
    assignments: Number(counts.rows[0].TOTAL || 0),
    completedFeedback: Number(counts.rows[0].COMPLETED || 0),
  });

  res.json({ success: true });
};

// Audit log, newest first. Filters: actorType, action, q (text). Paged with ROWNUM (works on Oracle 11g).
export const listAudit = async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const size = Math.min(100, Math.max(5, parseInt(req.query.pageSize, 10) || 25));

  const where = [];
  const binds = {};

  const actorType = String(req.query.actorType || "").toUpperCase();
  if (actorType === "ADMIN" || actorType === "EMPLOYEE") {
    where.push("actor_type = :actorType");
    binds.actorType = actorType;
  }

  const action = String(req.query.action || "").trim();
  if (action) {
    where.push("action = :action");
    binds.action = action;
  }

  const q = String(req.query.q || "").trim().toUpperCase().replace(/[%_\\]/g, "");
  if (q) {
    where.push(
      `(UPPER(actor_ref) LIKE :q1 OR UPPER(action) LIKE :q2 OR UPPER(target_table) LIKE :q3 OR UPPER(DBMS_LOB.SUBSTR(details, 4000, 1)) LIKE :q4)`
    );
    binds.q1 = binds.q2 = binds.q3 = binds.q4 = `%${q}%`;
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const total = await runQuery(`SELECT COUNT(*) AS TOTAL FROM audit_logs ${whereSql}`, binds);

  const rows = await runQuery(
    `SELECT * FROM (
       SELECT x.*, ROWNUM AS rn FROM (
         SELECT log_id, actor_type, actor_ref, action, target_table, target_id, details, created_at
           FROM audit_logs ${whereSql}
          ORDER BY created_at DESC, log_id DESC
       ) x WHERE ROWNUM <= :maxRow
     ) WHERE rn > :minRow`,
    { ...binds, maxRow: page * size, minRow: (page - 1) * size }
  );

  const actions = await runQuery(`SELECT DISTINCT action FROM audit_logs ORDER BY action`);

  res.json({
    success: true,
    page,
    pageSize: size,
    total: Number(total.rows[0].TOTAL || 0),
    actions: actions.rows.map((r) => r.ACTION),
    data: rows.rows.map(({ RN, ...row }) => row), // eslint-disable-line no-unused-vars
  });
};
