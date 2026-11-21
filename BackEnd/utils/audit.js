import { insertOne, raw } from "./db.js";

/* ------------------------------------------------------------------ *
 *  AUDIT LOG  (writes one row into AUDIT_LOGS)
 *
 *  Best effort: a problem while writing the log is printed to the
 *  server console but NEVER breaks the action the user just did.
 *
 *  ACTOR_TYPE must be 'ADMIN' or 'EMPLOYEE' (table CHECK constraint).
 * ------------------------------------------------------------------ */

const cut = (value, max) => (value == null ? null : String(value).slice(0, max));

// Who is doing this? Built from the login token on the request.
export const actorOf = (req) => {
  const user = req?.user || {};
  if (user.role === "EMPLOYEE") return { type: "EMPLOYEE", ref: String(user.id || "") };
  return { type: "ADMIN", ref: user.role === "SYSTEM" ? "MASTER" : String(user.plantCode || user.id || "") };
};

/**
 * logAudit(actor, action, { table, id }, details)
 *   actor   { type: "ADMIN" | "EMPLOYEE", ref: "PLANT1" | "E1234" }
 *   action  short code, e.g. "TRAINER_ADDED"
 *   target  optional { table: "TRAINERS", id: 12 }  (id must be a number)
 *   details optional object, stored as JSON text
 */
export async function logAudit(actor, action, target = {}, details) {
  try {
    const id = Number(target.id);
    await insertOne("audit_logs", "log_id", {
      actor_type: actor?.type === "EMPLOYEE" ? "EMPLOYEE" : "ADMIN",
      actor_ref: cut(actor?.ref, 50),
      action: cut(action, 100),
      target_table: cut(target.table, 50),
      target_id: Number.isFinite(id) ? id : null,
      details: details === undefined ? null : JSON.stringify(details),
      created_at: raw("SYSTIMESTAMP"),
    });
  } catch (error) {
    console.error("Audit log not written:", String(error.message).split("\n")[0]);
  }
}
