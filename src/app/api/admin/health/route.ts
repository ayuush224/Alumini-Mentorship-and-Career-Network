import { NextResponse } from "next/server";
import { requireAuthenticatedDbUser } from "@/lib/app-tokens";
import { isAdminRole } from "@/lib/token-verify";
import { collectAdminHealthSnapshot } from "@/lib/admin-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/health
 * Detailed live infrastructure and runtime telemetry strictly restricted to System Administrators.
 */
export async function GET(request: Request) {
  const user = await requireAuthenticatedDbUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminRole(user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Access restricted to System Administrators." },
      { status: 403 }
    );
  }

  const snapshot = await collectAdminHealthSnapshot();
  const statusCode = snapshot.overallStatus === "critical" ? 503 : 200;
  return NextResponse.json(snapshot, { status: statusCode });
}
