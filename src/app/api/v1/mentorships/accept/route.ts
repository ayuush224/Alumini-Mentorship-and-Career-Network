import { NextResponse } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { connectDB, startSafeTransaction } from "@/lib/db";
import { MentorshipRequest, MentorCapacity, Mentorship } from "@/lib/models";
import { extractAuthenticatedUser } from "@/lib/app-tokens";
import { checkOriginIfPresent, rateLimit } from "@/lib/auth-security";
import { MAX_MENTEES_PER_MENTOR, MAX_MENTORS_PER_STUDENT } from "@/lib/config";
import { invalidateMentorDirectoryCache } from "@/lib/dal";
import { acquireMentorLock, releaseMentorLock } from "@/lib/redis";
import { syncMentorProfileToMlService } from "@/lib/recommendation/sync";

export const runtime = "nodejs";

const acceptBodySchema = z
  .object({
    requestId: z.string().trim().min(1, "requestId is required"),
  })
  .strict();

export async function POST(request: Request) {
  let session: mongoose.ClientSession | null = null;

  try {
    if (!checkOriginIfPresent(request)) {
      return NextResponse.json({ error: "Untrusted request origin" }, { status: 403 });
    }
    const allowed = await rateLimit(request, 20, 60);
    if (!allowed) {
      return NextResponse.json({ error: "Too many accept requests" }, { status: 429 });
    }

    await connectDB();

    const authUser = await extractAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const mentorId = authUser.sub as string;

    const body = await request.json().catch(() => null);
    const parsed = acceptBodySchema.safeParse(body);

    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || "Invalid request payload";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const { requestId } = parsed.data;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ error: "Invalid requestId format" }, { status: 400 });
    }

    // -------------------------------------------------------------------------
    // REDIS CONCURRENCY GUARD: Acquire exclusive lock for this mentor
    // Serializes concurrent acceptance calls and prevents race conditions with requests
    // -------------------------------------------------------------------------
    const lockToken = await acquireMentorLock(mentorId, mentorId);
    if (!lockToken) {
      return NextResponse.json(
        {
          error:
            "Another operation is currently updating this mentor's capacity. Please try again shortly.",
        },
        { status: 409 }
      );
    }

    try {
      // CRITICAL INVARIANT: Execute acceptance atomically inside a transaction if supported
      session = await startSafeTransaction();

      // 1. Find the request inside the transaction (or fallback)
      const mentorshipRequest = session
        ? await MentorshipRequest.findById(requestId).session(session)
        : await MentorshipRequest.findById(requestId);

    if (!mentorshipRequest) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json({ error: "Mentorship request not found" }, { status: 404 });
    }

    if (mentorshipRequest.status !== "pending") {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: `Cannot accept request already marked as '${mentorshipRequest.status}'` },
        { status: 400 }
      );
    }

    // Verify authorized user is the designated mentor
    if (String(mentorshipRequest.mentorId) !== authUser.sub) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: "Forbidden: Only the requested mentor can accept this request" },
        { status: 403 }
      );
    }

    // 2. Find mentor's MentorCapacity, verify intake/limits, and guard duplicate mentorships
    const [capacity, existingActive, studentActiveCount] = await Promise.all([
      session
        ? MentorCapacity.findOne({ mentorId: mentorshipRequest.mentorId }).session(session)
        : MentorCapacity.findOne({ mentorId: mentorshipRequest.mentorId }),
      session
        ? Mentorship.findOne({
            studentId: mentorshipRequest.studentId,
            mentorId: mentorshipRequest.mentorId,
            status: "active",
          }).session(session)
        : Mentorship.findOne({
            studentId: mentorshipRequest.studentId,
            mentorId: mentorshipRequest.mentorId,
            status: "active",
          }),
      session
        ? Mentorship.countDocuments({ studentId: mentorshipRequest.studentId, status: "active" }).session(session)
        : Mentorship.countDocuments({ studentId: mentorshipRequest.studentId, status: "active" }),
    ]);

    if (existingActive) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: "An active mentorship already exists with this student" },
        { status: 409 }
      );
    }

    if (studentActiveCount >= MAX_MENTORS_PER_STUDENT) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: `Student has reached the limit of ${MAX_MENTORS_PER_STUDENT} active mentors` },
        { status: 400 }
      );
    }

    if (!capacity) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: "Mentor capacity record not found" },
        { status: 400 }
      );
    }

    if (capacity.acceptingRequests === false || capacity.status === "paused") {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: "Mentor intake is currently paused" },
        { status: 400 }
      );
    }

    const effectiveLimit = Math.min(capacity.maxMentees ?? MAX_MENTEES_PER_MENTOR, MAX_MENTEES_PER_MENTOR);
    if (effectiveLimit <= 0) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
        session = null;
      }
      return NextResponse.json(
        { error: "Mentor capacity is currently set to zero" },
        { status: 400 }
      );
    }

      // 3. ATOMIC CAPACITY INVARIANT: Atomically increment activeMentees ONLY if activeMentees < maxMentees & effectiveLimit
      const updatedCapacity = await MentorCapacity.findOneAndUpdate(
        {
          mentorId: mentorshipRequest.mentorId,
          acceptingRequests: { $ne: false },
          status: { $ne: "paused" },
          $expr: {
            $and: [
              { $lt: ["$activeMentees", "$maxMentees"] },
              { $lt: ["$activeMentees", effectiveLimit] },
            ],
          },
        },
        { $inc: { activeMentees: 1 } },
        { new: true, ...(session ? { session } : {}) }
      );

      if (!updatedCapacity) {
        if (session) {
          await session.abortTransaction();
          session.endSession();
          session = null;
        }
        return NextResponse.json(
          { error: "Mentor has reached their maximum active mentee capacity" },
          { status: 400 }
        );
      }

      const prevCapStatus = updatedCapacity.status;
      if (
        updatedCapacity.activeMentees >= updatedCapacity.maxMentees &&
        updatedCapacity.status !== "paused"
      ) {
        await MentorCapacity.updateOne(
          { _id: updatedCapacity._id },
          { $set: { status: "at_capacity" } },
          session ? { session } : {}
        );
      }

      let newMentorship;
      try {
        // 4. Atomically transition request status from 'pending' to 'accepted'
        const updatedRequest = await MentorshipRequest.findOneAndUpdate(
          { _id: requestId, mentorId: authUser.sub, status: "pending" },
          { $set: { status: "accepted" } },
          { new: true, ...(session ? { session } : {}) }
        );
        if (!updatedRequest) {
          throw new Error("Request was already processed");
        }

        // 5. Insert new Mentorship document
        [newMentorship] = await Mentorship.create(
          [
            {
              studentId: mentorshipRequest.studentId,
              mentorId: mentorshipRequest.mentorId,
              status: "active",
            },
          ],
          session ? { session } : {}
        );
      } catch (downstreamErr) {
        if (!session) {
          await MentorCapacity.updateOne(
            { mentorId: mentorshipRequest.mentorId, activeMentees: { $gt: 0 } },
            {
              $inc: { activeMentees: -1 },
              $set: { status: prevCapStatus && prevCapStatus !== "at_capacity" ? prevCapStatus : "available" },
            }
          ).catch(() => {});
          await MentorshipRequest.updateOne(
            { _id: requestId, mentorId: authUser.sub, status: "accepted" },
            { $set: { status: "pending" } }
          ).catch(() => {});
        }
        throw downstreamErr;
      }

    // 7. Commit atomic transaction if replica set
    if (session) {
      await session.commitTransaction();
      session.endSession();
      session = null;
    }

    // Invalidate distributed mentor directory cache & sync updated capacity slots (non-fatal post-commit)
    await invalidateMentorDirectoryCache().catch(() => {});
    void syncMentorProfileToMlService(mentorId).catch(() => {});

    return NextResponse.json(
      {
        message: "Mentorship request accepted successfully",
        mentorship: newMentorship,
        request: mentorshipRequest,
      },
      { status: 200 }
    );
    } finally {
      await releaseMentorLock(mentorId, lockToken);
    }
  } catch (error) {
    if (session) {
      try {
        await session.abortTransaction();
        session.endSession();
      } catch {
        // Session already aborted or terminated
      }
    }
    console.error("Mentorship accept error:", error);
    return NextResponse.json(
      { error: "Internal server error accepting mentorship request" },
      { status: 500 }
    );
  }
}
