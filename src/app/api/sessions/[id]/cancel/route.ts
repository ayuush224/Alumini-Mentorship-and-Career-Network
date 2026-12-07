import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { MentorSession, MentorSessionSlot } from "@/lib/models/MentorSession";
import { Session } from "@/lib/models/Mentorship";
import { extractAuthenticatedUser } from "@/lib/app-tokens";
import { checkOriginIfPresent } from "@/lib/auth-security";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/sessions/[id]/cancel
 * Cancels a scheduled session and frees up its time slots for rebooking.
 * Only the mentor who scheduled the session can cancel it.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!checkOriginIfPresent(request)) {
      return NextResponse.json({ error: "Untrusted request origin" }, { status: 403 });
    }

    await connectDB();

    const authUser = await extractAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
    }

    const session = await MentorSession.findById(id);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Authorization: Only the creator mentor (or same-institution admin) can cancel
    const isOwner = String(session.mentorId) === authUser.sub;
    let isTenantAdmin = false;
    if (!isOwner && (authUser.role === "administrator" || authUser.role === "admin")) {
      const { User } = await import("@/lib/models/User");
      const mentorUser = await User.findById(session.mentorId).select("institutionId").lean();
      const adminInst = (authUser.institutionId as string) || "INST-001";
      isTenantAdmin = !mentorUser?.institutionId || mentorUser.institutionId === adminInst;
    }
    if (!isOwner && !isTenantAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Only the mentor who scheduled this session can cancel it" },
        { status: 403 }
      );
    }

    if (session.status === "completed") {
      return NextResponse.json(
        { error: "Cannot cancel a session that has already been completed" },
        { status: 400 }
      );
    }

    if (session.status === "cancelled") {
      return NextResponse.json(
        { success: true, message: "Session is already cancelled" },
        { status: 200 }
      );
    }

    // 1. Mark session cancelled
    session.status = "cancelled";
    await session.save();

    // 2. Free up 5-minute slots so mentor can book another session during this time
    await MentorSessionSlot.deleteMany({ sessionId: session._id });

    // 3. Synchronize any mirrored legacy Session document
    if (session.meetingLink) {
      await Session.updateMany(
        {
          mentorId: session.mentorId,
          location: session.meetingLink,
          status: "scheduled",
        },
        { $set: { status: "cancelled" } }
      );
    }

    revalidatePath("/mentor/sessions");
    revalidatePath("/mentor/dashboard");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/mentorship");

    return NextResponse.json({
      success: true,
      message: "Session cancelled successfully and time slot freed.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("[PATCH /api/sessions/[id]/cancel] Error:", message);
    return NextResponse.json({ error: "Failed to cancel session" }, { status: 500 });
  }
}
