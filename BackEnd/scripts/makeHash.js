// Makes the .env line for an admin password hash.   Run inside BackEnd:  node scripts/makeHash.js
import bcrypt from "bcryptjs";
import { ask } from "./_prompt.js";

const who = (await ask('Which account? Type "master" or the plant, e.g. plant1: ')).trim();
if (!who) process.exit(1);

const password = await ask("New password (hidden): ", { hidden: true });
if (password.length < 8) {
  console.error("Use at least 8 characters.");
  process.exit(1);
}
if (password !== (await ask("Type it again (hidden): ", { hidden: true }))) {
  console.error("The two passwords are different. Nothing was made.");
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 12);
const name = who.toLowerCase() === "master" ? "SYS_PASSWORD_HASH" : `ADMIN_PASSWORD_HASH_${who.toLowerCase()}`;

console.log("\nPaste this line into .env (keep the single quotes), then delete the old plain-text password line:\n");
console.log(`${name}='${hash}'\n`);
console.log("Restart the server afterwards: .env is only read at startup.");
