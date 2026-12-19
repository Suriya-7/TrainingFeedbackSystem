// Checks the admin lines in .env and tests a login.   Run inside BackEnd:  node scripts/checkAdmin.js
import "dotenv/config";
import { loadSystemAccount, loadAdminAccounts, verifyAdminLogin } from "../utils/adminAccounts.js";
import { ask } from "./_prompt.js";

const accounts = [loadSystemAccount(), ...loadAdminAccounts()].filter(Boolean);
if (!accounts.length) {
  console.log("No admin accounts found in .env (need SYS_USERNAME + SYS_PASSWORD_HASH, ADMIN_USERNAME_<plant> + ADMIN_PASSWORD_HASH_<plant>).");
  process.exit(1);
}

console.log("Accounts found in .env:");
for (const a of accounts) {
  const state = a.passwordHash
    ? a.passwordHash.length === 60 && a.passwordHash.startsWith("$2")
      ? "hash OK"
      : `HASH LOOKS BROKEN (length ${a.passwordHash.length}, should be 60)`
    : "PLAIN TEXT password (make a hash!)";
  console.log(`  ${a.label.padEnd(8)} username "${a.username}"  ->  ${state}`);
}

// Problems that make an account silently disappear or never match.
const names = accounts.map((a) => a.username);
const dupes = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
if (dupes.length) console.log(`\nNote: the username "${dupes.join('", "')}" is used by more than one account. That works: the password decides which plant you enter.`);

const suffixes = (re) => Object.keys(process.env).map((k) => k.match(re)?.[1]?.toLowerCase()).filter(Boolean);
const userSuffixes = suffixes(/^ADMIN_USERNAME_(.+)$/i);
const passSuffixes = [...suffixes(/^ADMIN_PASSWORD_HASH_(.+)$/i), ...suffixes(/^ADMIN_PASSWORD_(?!HASH_)(.+)$/i)];
for (const s of userSuffixes) if (!passSuffixes.includes(s)) console.log(`\nPROBLEM: ADMIN_USERNAME_${s} has no matching ADMIN_PASSWORD_HASH_${s} line (the part after the last underscore must be spelled the same).`);
for (const s of passSuffixes) if (!userSuffixes.includes(s)) console.log(`\nPROBLEM: a password line ends with "_${s}" but there is no ADMIN_USERNAME_${s} line.`);

const username = await ask("\nTest a login. Username (Enter to stop): ");
if (username.trim()) {
  const password = await ask("Password (hidden): ", { hidden: true });
  const account = await verifyAdminLogin(username.trim(), password);
  console.log(account ? `Login OK -> ${account.label}` : "Login FAILED (wrong username or password)");
}
