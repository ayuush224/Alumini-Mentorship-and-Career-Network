import { existsSync } from "node:fs";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../src/lib/db";
import { User } from "../src/lib/models/User";

function loadEnv() {
  const envPath = resolve(process.cwd(), ".env");
  const envLocalPath = resolve(process.cwd(), ".env.local");
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
  if (existsSync(envLocalPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envLocalPath);
  }
}

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  loadEnv();

  const email = (getArg("--email") || process.argv[2] || "").trim().toLowerCase();
  const password = getArg("--password") || process.argv[3];
  const name = getArg("--name") || "Platform Administrator";
  const institutionId = (getArg("--institution") || "INST-001").toUpperCase();

  if (!email || !email.includes("@")) {
    console.error("Usage: npx tsx scripts/create-admin.ts --email <email> [--password <min-8-chars>] [--name <name>]");
    process.exit(1);
  }

  await connectDB();

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "administrator";
    existing.isVerified = true;
    existing.verificationStatus = "verified";
    existing.isDeleted = false;
    if (password) {
      if (password.length < 8) {
        console.error("Error: Password must be at least 8 characters.");
        process.exit(1);
      }
      existing.password = await bcrypt.hash(password, 10);
    }
    await existing.save();
    console.log(`Promoted existing user "${email}" to administrator.`);
  } else {
    if (!password || password.length < 8) {
      console.error("Error: --password (min 8 characters) is required when creating a new admin account.");
      process.exit(1);
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({
      email,
      password: hashedPassword,
      name,
      role: "administrator",
      institutionId,
      designation: "Platform Administrator",
      isVerified: true,
      verificationStatus: "verified",
      twoFactorEnabled: false,
      isDeleted: false,
    });
    console.log(`Created new administrator account for "${email}".`);
  }

  console.log("You can now sign in at http://localhost:3000/login and you will be redirected to /admin.");
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Failed to create/promote administrator:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
