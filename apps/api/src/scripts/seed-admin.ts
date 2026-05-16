import bcrypt from "bcryptjs";
import { connectDb } from "../db.js";
import { Admin } from "../models/Admin.js";
import { logger } from "../logger.js";

interface Args {
  email: string;
  password: string;
  name: string;
}

function parseArgs(): Args {
  const args = process.argv.slice(2);
  const get = (flag: string): string | undefined => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const email = get("--email") ?? process.env.SEED_ADMIN_EMAIL;
  const password = get("--password") ?? process.env.SEED_ADMIN_PASSWORD;
  const name = get("--name") ?? process.env.SEED_ADMIN_NAME ?? "Admin";
  if (!email || !password) {
    throw new Error("Missing email/password (use --email --password or SEED_ADMIN_* env)");
  }
  if (password.length < 12) {
    throw new Error("Password must be at least 12 characters");
  }
  return { email, password, name };
}

async function main(): Promise<void> {
  const { email, password, name } = parseArgs();
  await connectDb();
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await Admin.findOneAndUpdate(
    { email: email.toLowerCase() },
    {
      $set: { displayName: name, isActive: true },
      $setOnInsert: { passwordHash, email: email.toLowerCase() },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  logger.info({ id: String(result._id), email: result.email }, "admin seeded");
  process.exit(0);
}

main().catch((err) => {
  logger.error({ err }, "seed failed");
  process.exit(1);
});
