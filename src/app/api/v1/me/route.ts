import { getUserById, verifyAccess } from "@/lib/app-tokens";
import { shouldUseSecureCookies } from "@/lib/token-verify";
import { csrfToken } from "@/lib/auth-security";
import { isDatabaseUnavailableError } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const token = request.headers.get("cookie")?.match(/(?:^|;\s*)access_token=([^;]+)/)?.[1];
    const payload = token ? await verifyAccess(token) : null;
    if (typeof payload?.sub !== "string") {
      return Response.json({ error: "Authentication required" }, { status: 401 });
    }
    const user = await getUserById(payload.sub);
    if (!user) {
      return Response.json({ error: "Authentication required" }, { status: 401 });
    }
    const response = Response.json({
      id: String(user._id),
      role: user.role || "student",
      institutionId: user.institutionId,
    });
    const csrf = csrfToken();
    response.headers.append(
      "Set-Cookie",
      `csrf_token=${csrf}; Path=/; SameSite=Lax${shouldUseSecureCookies(request) ? "; Secure" : ""}`
    );
    response.headers.set("X-CSRF-Token", csrf);
    return response;
  } catch (err) {
    console.error("GET /api/v1/me error:", err);
    if (isDatabaseUnavailableError(err)) {
      return Response.json(
        { error: "Service temporarily unavailable due to a database connection issue." },
        { status: 503 }
      );
    }
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
