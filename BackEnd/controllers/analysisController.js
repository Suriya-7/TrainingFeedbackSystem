import { runQuery } from "../utils/db.js";
import { withTrainerNames } from "../services/trainerLookup.js";

/* ------------------------------------------------------------------ *
 *  ANALYSIS: how employees rated each training.
 *  Read-only, built from TRAININGS + TRAINING_TYPES + TRAINING_FEEDBACK.
 *
 *  HR (ADMIN)   -> always their own plant.
 *  Master (SYSTEM) -> all plants, or one plant with ?plant=PLANT2.
 *  Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD filter on the date the
 *  training was created.
 * ------------------------------------------------------------------ */

const RATINGS = ["Excellent", "Very Good", "Good", "Acceptable", "Poor"];
const PARAMETERS = [
  { key: "content", column: "content_rating", label: "Content" },
  { key: "presentation", column: "presentation_rating", label: "Presentation" },
  { key: "style", column: "style_rating", label: "Style" },
  { key: "material", column: "material_rating", label: "Material" },
  { key: "venue", column: "venue_rating", label: "Venue" },
  { key: "others", column: "others_rating", label: "Others" },
];
const alias = (param, rating) => `${param.key}_${rating.replace(/\s+/g, "_")}`.toUpperCase();
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// HR is locked to their own plant; the Master admin sees all plants or one (?plant=PLANT2).
const scopedPlant = (req) =>
  req.user.role === "SYSTEM"
    ? String(req.query.plant || "").toUpperCase().replace(/[^A-Z0-9]/g, "")
    : req.user.plantCode;

// WHERE parts shared by every analysis query (training alias must be "t").
function buildFilters(req, { withDates = true } = {}) {
  const where = [];
  const binds = {};
  const plant = scopedPlant(req);
  if (plant) {
    where.push("t.plant_code = :plant");
    binds.plant = plant;
  }
  if (withDates) {
    const from = String(req.query.from || "");
    const to = String(req.query.to || "");
    if (DATE_RE.test(from)) {
      where.push("t.created_at >= TO_DATE(:fromDate, 'YYYY-MM-DD')");
      binds.fromDate = from;
    }
    if (DATE_RE.test(to)) {
      where.push("t.created_at < TO_DATE(:toDate, 'YYYY-MM-DD') + 1");
      binds.toDate = to;
    }
  }
  return { where, binds };
}

export const getAnalysis = async (req, res) => {
  const { where, binds } = buildFilters(req);

  // 6 parameters x 5 ratings = 30 counters, generated so the SQL stays in one place.
  const counters = PARAMETERS.flatMap((p) =>
    RATINGS.map(
      (r) => `SUM(CASE WHEN f.${p.column} = '${r}' THEN 1 ELSE 0 END) AS ${alias(p, r)}`
    )
  ).join(",\n            ");

  const result = await runQuery(
    `SELECT t.training_id, tt.training_name, t.plant_code, t.trainer_employee_no, t.created_at,
            COUNT(f.record_id) AS assigned_count,
            SUM(CASE WHEN f.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_count,
            SUM(CASE WHEN f.expectation_met = 'Yes' THEN 1 ELSE 0 END) AS expectation_yes,
            SUM(CASE WHEN f.skills_application = 'Yes' THEN 1 ELSE 0 END) AS skills_yes,
            ${counters}
       FROM trainings t
       JOIN training_types tt ON tt.training_type_id = t.training_type_id
       LEFT JOIN training_feedback f ON f.training_id = t.training_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      GROUP BY t.training_id, tt.training_name, t.plant_code, t.trainer_employee_no, t.created_at
      ORDER BY t.created_at DESC`,
    binds
  );

  const named = await withTrainerNames(result.rows);

  const data = named.map((row) => {
    const parameters = {};
    const overall = Object.fromEntries(RATINGS.map((r) => [r, 0]));
    for (const p of PARAMETERS) {
      parameters[p.key] = {};
      for (const r of RATINGS) {
        const n = Number(row[alias(p, r)] || 0);
        parameters[p.key][r] = n;
        overall[r] += n;
      }
    }
    return {
      trainingId: row.TRAINING_ID,
      trainingName: row.TRAINING_NAME,
      plantCode: row.PLANT_CODE,
      createdAt: row.CREATED_AT,
      trainerNo: row.TRAINER_EMPLOYEE_NO,
      trainerName: row.TRAINER_NAME,
      trainerCompany: row.TRAINER_COMPANY,
      trainerIsExternal: row.TRAINER_IS_EXTERNAL,
      assigned: Number(row.ASSIGNED_COUNT || 0),
      completed: Number(row.COMPLETED_COUNT || 0),
      expectationYes: Number(row.EXPECTATION_YES || 0),
      skillsYes: Number(row.SKILLS_YES || 0),
      parameters,
      overall,
    };
  });

  res.json({
    success: true,
    ratings: RATINGS,
    parameters: PARAMETERS.map(({ key, label }) => ({ key, label })),
    data,
  });
};

/* ------------------------------------------------------------------ *
 *  MONTHLY TREND for one financial year (April -> March).
 *  GET /api/analysis/trend?fy=2026   (fy = the year the FY starts in)
 *  Months are counted by the date the training was created/assigned.
 * ------------------------------------------------------------------ */
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const getTrend = async (req, res) => {
  const fy = Number.parseInt(req.query.fy, 10);
  if (!Number.isInteger(fy) || fy < 2000 || fy > 2100) {
    return res.status(400).json({ success: false, message: "Choose a valid financial year." });
  }

  const { where, binds } = buildFilters(req, { withDates: false });
  where.push("t.created_at >= TO_DATE(:fyStart, 'YYYY-MM-DD')", "t.created_at < TO_DATE(:fyEnd, 'YYYY-MM-DD')");
  binds.fyStart = `${fy}-04-01`;
  binds.fyEnd = `${fy + 1}-04-01`;

  const result = await runQuery(
    `SELECT TO_CHAR(t.created_at, 'YYYY-MM') AS ym,
            COUNT(DISTINCT t.training_id) AS trainings,
            COUNT(f.record_id) AS assigned,
            SUM(CASE WHEN f.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
       FROM trainings t
       LEFT JOIN training_feedback f ON f.training_id = t.training_id
      WHERE ${where.join(" AND ")}
      GROUP BY TO_CHAR(t.created_at, 'YYYY-MM')`,
    binds
  );
  const byMonth = new Map(result.rows.map((r) => [r.YM, r]));

  // Always return all 12 months (Apr..Mar) so the line has no gaps.
  const months = Array.from({ length: 12 }, (_, i) => {
    const monthIndex = (3 + i) % 12; // 0 = Jan
    const year = 3 + i >= 12 ? fy + 1 : fy;
    const key = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    const row = byMonth.get(key);
    return {
      key,
      label: MONTH_NAMES[monthIndex],
      year,
      trainings: Number(row?.TRAININGS || 0),
      assigned: Number(row?.ASSIGNED || 0),
      completed: Number(row?.COMPLETED || 0),
    };
  });

  res.json({ success: true, fy, label: `${fy}-${String(fy + 1).slice(2)}`, months });
};

/* ------------------------------------------------------------------ *
 *  DEPARTMENT participation (who is assigned / who answers).
 *  GET /api/analysis/departments?plant=&from=&to=
 * ------------------------------------------------------------------ */
export const getDepartments = async (req, res) => {
  const { where, binds } = buildFilters(req);

  const result = await runQuery(
    `SELECT NVL(TRIM(f.department), 'Not specified') AS department,
            COUNT(DISTINCT f.employee_no) AS employees,
            COUNT(*) AS assigned,
            SUM(CASE WHEN f.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
       FROM training_feedback f
       JOIN trainings t ON t.training_id = f.training_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      GROUP BY NVL(TRIM(f.department), 'Not specified')
      ORDER BY COUNT(*) DESC`,
    binds
  );

  res.json({
    success: true,
    data: result.rows.map((r) => ({
      department: r.DEPARTMENT,
      employees: Number(r.EMPLOYEES || 0),
      assigned: Number(r.ASSIGNED || 0),
      completed: Number(r.COMPLETED || 0),
    })),
  });
};

/* ------------------------------------------------------------------ *
 *  Written suggestions of one training.   GET /api/analysis/:trainingId/suggestions
 *  HR can only open their own plant's trainings; the Master any.
 * ------------------------------------------------------------------ */
const EMPTY_TEXT = /^(n\/?a|nil|none|no|nothing|-+|\.+)$/i;

export const getSuggestions = async (req, res) => {
  const trainingId = Number(req.params.trainingId);
  if (!Number.isInteger(trainingId) || trainingId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid training id." });
  }

  const binds = { trainingId };
  let plantSql = "";
  if (req.user.role !== "SYSTEM") {
    plantSql = " AND t.plant_code = :plant";
    binds.plant = req.user.plantCode;
  }

  const result = await runQuery(
    `SELECT f.employee_no, f.participant_name, f.department, f.submitted_at, f.suggestions
       FROM training_feedback f
       JOIN trainings t ON t.training_id = f.training_id
      WHERE f.training_id = :trainingId AND f.status = 'COMPLETED'
        AND f.suggestions IS NOT NULL AND DBMS_LOB.GETLENGTH(f.suggestions) > 0${plantSql}
      ORDER BY f.submitted_at DESC`,
    binds
  );

  const data = result.rows
    .map((r) => ({
      employeeNo: r.EMPLOYEE_NO,
      name: r.PARTICIPANT_NAME,
      department: r.DEPARTMENT,
      submittedAt: r.SUBMITTED_AT,
      text: String(r.SUGGESTIONS || "").trim(),
    }))
    .filter((r) => r.text && !EMPTY_TEXT.test(r.text));

  res.json({ success: true, data });
};
