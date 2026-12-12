
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: ".env.server", quiet: true });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing");
}

const sql = neon(databaseUrl);

async function main() {
  let input = "";

  for await (const chunk of process.stdin) {
    input += chunk;
  }

  const { email, password } = JSON.parse(input);

  const normalizedEmail = String(email || "")
    .trim()
    .toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Invalid admin email");
  }

  if (
    typeof password !== "string" ||
    password.length < 12 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error(
      "Password must be at least 12 characters and at most 72 UTF-8 bytes"
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await sql`
    INSERT INTO public.si_shop_admin_accounts
      (email, password_hash, is_active)
    VALUES
      (${normalizedEmail}, ${passwordHash}, true)
    ON CONFLICT (email)
    DO UPDATE SET
      password_hash = EXCLUDED.password_hash,
      is_active = true
  `;

  console.log("ADMIN ACCOUNT CREATED SUCCESSFULLY");
}

main().catch((error) => {
  console.error("Admin setup failed:", error.message);
  process.exitCode = 1;
});
