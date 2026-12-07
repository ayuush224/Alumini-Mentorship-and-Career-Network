import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { Resend } from "resend";
import { connectDB, isDatabaseUnavailableError } from "@/lib/db";
import { AuthEmailOtp, User } from "@/lib/models";
import { checkOriginIfPresent, checkRateLimit, rateLimit } from "@/lib/auth-security";
import { storeRedisOtp } from "@/lib/redis";
import { REDIS_OTP_TTL_SECONDS } from "@/lib/config";

export const runtime = "nodejs";

const sendOtpSchema = z
  .object({
    email: z.string().trim().email("Invalid email address"),
    purpose: z.enum(["register", "login", "reset-password"]).optional().default("register"),
  })
  .strict();

export async function POST(request: Request) {
  try {
    if (!checkOriginIfPresent(request)) {
      return NextResponse.json({ error: "Untrusted request origin" }, { status: 403 });
    }
    const ipAllowed = await rateLimit(request, 15, 60);
    if (!ipAllowed) {
      return NextResponse.json(
        { error: "Too many OTP requests from this network. Please wait a moment." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = sendOtpSchema.safeParse(body);

    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || "Invalid email address";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { email, purpose } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Rate limit OTP requests per email
    const allowed = await checkRateLimit(`otp:${normalizedEmail}`);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait a moment before trying again." },
        { status: 429 }
      );
    }

    await connectDB();

    // For login or reset-password, avoid sending emails to unregistered addresses without leaking account existence
    if (purpose === "login" || purpose === "reset-password") {
      const existingUser = await User.findOne({ email: normalizedEmail }).select("_id").lean();
      if (!existingUser) {
        return NextResponse.json({
          message: "If an account exists for this email, a verification code has been sent.",
        });
      }
    }

    // Generate cryptographically secure 6-digit OTP code
    const otp = randomInt(100000, 1000000).toString();

    // 1. Store in Upstash Redis with configured TTL
    const storedInRedis = await storeRedisOtp(
      normalizedEmail,
      otp,
      purpose,
      REDIS_OTP_TTL_SECONDS
    );

    // 2. Fall back to MongoDB AuthEmailOtp if Redis unavailable
    if (!storedInRedis) {
      const expiresAt = new Date(Date.now() + REDIS_OTP_TTL_SECONDS * 1000);
      await AuthEmailOtp.deleteMany({ email: normalizedEmail, purpose });
      await AuthEmailOtp.create({
        email: normalizedEmail,
        purpose,
        otp,
        expiresAt,
        attempts: 0,
      });
    }

    // Determine email messaging based on purpose
    const expiryMinutes = Math.round(REDIS_OTP_TTL_SECONDS / 60);
    let subject = "Your Alma verification code";
    let bodyText = `Your Alma verification code is ${otp}. It expires in ${expiryMinutes} minutes.\n\nIf you did not request this code, you can safely ignore this email.`;

    if (purpose === "login") {
      subject = "Your Alma sign-in code";
      bodyText = `Your single-use sign-in code for Alma is ${otp}. It expires in ${expiryMinutes} minutes.\n\nUse this code to sign in to your Alma account. If you did not request this, please secure your email account.`;
    } else if (purpose === "reset-password") {
      subject = "Your Alma password reset code";
      bodyText = `Your password reset code for Alma is ${otp}. It expires in ${expiryMinutes} minutes.\n\nUse this code to reset your password. If you did not request this, you can safely ignore this message.`;
    }

    // Send email using Resend
    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";

    if (resendApiKey) {
      const resend = new Resend(resendApiKey);
      const { error: resendError } = await resend.emails.send({
        from: fromEmail,
        to: [normalizedEmail],
        subject,
        text: bodyText,
      });

      if (resendError) {
        console.error("Resend dispatch error:", resendError);
        return NextResponse.json(
          { error: "Failed to dispatch verification email. Please try again." },
          { status: 500 }
        );
      }
    } else {
      console.warn("RESEND_API_KEY is not defined. Email dispatch skipped.");
    }

    if (process.env.NODE_ENV !== "production") {
      console.log(`[ALMA AUTH] ${purpose.toUpperCase()} OTP dispatched in dev mode for ${normalizedEmail}: ${otp}`);
    }

    return NextResponse.json({
      message: "Verification code sent to your email",
    });
  } catch (error) {
    console.error("Send OTP error:", error);
    if (isDatabaseUnavailableError(error)) {
      return NextResponse.json(
        { error: "Service temporarily unavailable due to a database connection issue. Please try again shortly." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Internal server error while sending verification code" },
      { status: 500 }
    );
  }
}
