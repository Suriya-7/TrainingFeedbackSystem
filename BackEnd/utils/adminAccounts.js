import crypto from "crypto";
import bcrypt from "bcryptjs";

/* ------------------------------------------------------------------ *
 *  ADMIN ACCOUNTS (3 plant HR accounts + 1 Master), read from .env.
 *
 *  Passwords are stored as bcrypt HASHES, never as plain text:
 *
 *    SYS_USERNAME=master
 *    SYS_PASSWORD_HASH='$2b$12$....'
 *
 *    ADMIN_USERNAME_plant1=hr1
 *    ADMIN_PASSWORD_HASH_plant1='$2b$12$....'
 *    (same for plant2, plant3 ... the text after the last "_" picks the plant)
 *
 *  Make a hash with:  node scripts/makeHash.js
 *
 *  Transition help: if an account has no *_HASH line but still has the
 *  old plain ADMIN_PASSWORD_<plant> / SYS_PASSWORD line, it keeps working
 *  and a warning is printed. Delete the plain lines once hashes work.
 * ------------------------------------------------------------------ */

const toPlantCode = (suffix) => suffix.toUpperCase().replace(/[^A-Z0-9]/g, ""); // "plant1" -> "PLANT1"

// Compare secrets without leaking how many characters matched.
export const sameSecret = (a, b) =>
  crypto.timingSafeEqual(
    crypto.createHash("sha256").update(String(a)).digest(),
    crypto.createHash("sha256").update(String(b)).digest()
  );

const findKey = (env, wanted) => Object.keys(env).find((k) => k.toUpperCase() === wanted.toUpperCase());
const valueOf = (env, name) => {
  const key = findKey(env, name);
  return key ? String(env[key]).trim() : "";
};

export function loadSystemAccount(env = process.env) {
  const username = valueOf(env, "SYS_USERNAME");
  const passwordHash = valueOf(env, "SYS_PASSWORD_HASH");
  const password = valueOf(env, "SYS_PASSWORD"); // old plain-text line (transition only)
  if (!username || (!passwordHash && !password)) return null;
  return { kind: "SYSTEM", label: "MASTER", username, passwordHash, password };
}

export function loadAdminAccounts(env = process.env) {
  const accounts = [];
  for (const key of Object.keys(env)) {
    const match = key.match(/^ADMIN_USERNAME_(.+)$/i);
    if (!match) continue;
    const suffix = match[1];
    const username = String(env[key]).trim();
    const passwordHash = valueOf(env, `ADMIN_PASSWORD_HASH_${suffix}`);
    const password = valueOf(env, `ADMIN_PASSWORD_${suffix}`); // old plain-text line (transition only)
    if (!username || (!passwordHash && !password)) continue;
    accounts.push({ kind: "ADMIN", label: toPlantCode(suffix), plantCode: toPlantCode(suffix), username, passwordHash, password });
  }
  return accounts;
}

let warned = false;
export function warnAboutPlainPasswords(env = process.env) {
  if (warned) return;
  const plain = [loadSystemAccount(env), ...loadAdminAccounts(env)].filter((a) => a && !a.passwordHash && a.password);
  if (plain.length) {
    warned = true;
    console.warn(
      `⚠️  Plain-text admin password in .env for: ${plain.map((a) => a.label).join(", ")}. ` +
        `Run "node scripts/makeHash.js", use the *_HASH lines, then delete the plain ones.`
    );
  }
}

// A throw-away hash so a wrong USERNAME costs the same time as a wrong password.
let dummyHash;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 12));

async function passwordMatches(account, password) {
  if (account.passwordHash) {
    try {
      return await bcrypt.compare(String(password), account.passwordHash);
    } catch {
      return false; // malformed hash in .env
    }
  }
  return sameSecret(password, account.password);
}

/**
 * Checks a login attempt. Returns the matching account, or null.
 * The master account is tried first, then the plant accounts.
 */
export async function verifyAdminLogin(username, password, env = process.env) {
  const candidates = [loadSystemAccount(env), ...loadAdminAccounts(env)].filter(Boolean);

  // Several plants may share the same username (each with its own password),
  // so try the password against EVERY account that has this username.
  const sameName = candidates.filter((a) => sameSecret(username, a.username));

  if (sameName.length === 0) {
    await bcrypt.compare(String(password), getDummyHash());
    return null;
  }
  for (const account of sameName) {
    if (await passwordMatches(account, password)) return account;
  }
  return null;
}
