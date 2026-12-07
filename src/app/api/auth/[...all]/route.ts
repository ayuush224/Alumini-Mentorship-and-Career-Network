import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { isDatabaseUnavailableError } from "@/lib/db";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    return await toNextJsHandler(getAuth()).GET(request);
  } catch (err) {
    console.error("Better Auth GET error:", err);
    return Response.json(
      { error: "Authentication service unavailable" },
      { status: isDatabaseUnavailableError(err) ? 503 : 500 }
    );
  }
}
export async function POST(request: Request) {
  try {
    return await toNextJsHandler(getAuth()).POST(request);
  } catch (err) {
    console.error("Better Auth POST error:", err);
    return Response.json(
      { error: "Authentication service unavailable" },
      { status: isDatabaseUnavailableError(err) ? 503 : 500 }
    );
  }
}
