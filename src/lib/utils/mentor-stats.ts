import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Mentorship, Session, MentorCapacity } from "@/lib/models/Mentorship";
import { MentorSession } from "@/lib/models/MentorSession";
import { Feedback } from "@/lib/models/Feedback";

export interface MentorImpactStats {
  totalMentees: number;
  sessionsCompleted: number;
}

/**
 * Computes real-time mentorship impact counters from MongoDB:
 * - `totalMentees`: unique students guided across active/completed mentorships
 * - `sessionsCompleted`: deduplicated completed sessions across `Session` and `MentorSession`
 */
export async function getMentorImpactStats(
  mentorId: string,
  activeMenteesFromCapacity?: number
): Promise<MentorImpactStats> {
  if (!mentorId || !mongoose.Types.ObjectId.isValid(mentorId)) {
    return { totalMentees: 0, sessionsCompleted: 0 };
  }

  await connectDB();
  const mentorObjId = new mongoose.Types.ObjectId(mentorId);

  const [guidedStudentIds, completedSessions, completedMentorSessions, capacityDoc] =
    await Promise.all([
      Mentorship.distinct("studentId", {
        mentorId: mentorObjId,
        status: { $in: ["active", "completed"] },
        isDeleted: { $ne: true },
      }),
      Session.find({
        mentorId: mentorObjId,
        status: "completed",
        isDeleted: { $ne: true },
      })
        .select("_id date location")
        .lean(),
      MentorSession.find({
        mentorId: mentorObjId,
        status: "completed",
      })
        .select("_id startTime meetingLink")
        .lean(),
      activeMenteesFromCapacity === undefined
        ? MentorCapacity.findOne({ mentorId: mentorObjId })
            .select("activeMentees")
            .lean()
        : Promise.resolve(null),
    ]);

  const capacityActive =
    activeMenteesFromCapacity ?? (capacityDoc?.activeMentees ?? 0);
  const totalMentees = Math.max(guidedStudentIds.length, capacityActive);

  // Deduplicate completed sessions stored across both `MentorSession` and `Session`
  // Include hour:minute so two same-day calls reusing a meeting URL both count.
  const seenIds = new Set<string>();
  const seenMentorSessionLinkTimeKeys = new Set<string>();
  let sessionsCompleted = 0;

  for (const ms of completedMentorSessions) {
    const idStr = String(ms._id);
    if (seenIds.has(idStr)) continue;
    seenIds.add(idStr);

    if (ms.meetingLink && ms.startTime) {
      const startDate = new Date(ms.startTime);
      if (!Number.isNaN(startDate.getTime())) {
        seenMentorSessionLinkTimeKeys.add(
          `${ms.meetingLink}::${startDate.toISOString().slice(0, 16)}`
        );
      }
    }
    sessionsCompleted++;
  }

  for (const s of completedSessions) {
    const idStr = String(s._id);
    if (seenIds.has(idStr)) continue;

    if (s.location && s.date) {
      const sDate = new Date(s.date);
      if (!Number.isNaN(sDate.getTime())) {
        if (seenMentorSessionLinkTimeKeys.has(`${s.location}::${sDate.toISOString().slice(0, 16)}`)) {
          continue;
        }
      }
    }

    seenIds.add(idStr);
    sessionsCompleted++;
  }

  return { totalMentees, sessionsCompleted };
}

/**
 * Computes real-time average rating and review count for a mentor.
 * Kept in server-only utilities rather than a "use server" action so it
 * cannot be invoked directly as an unauthenticated RPC endpoint.
 */
export async function getMentorRatingSummary(
  mentorId: string
): Promise<{ averageRating: number | null; reviewCount: number }> {
  try {
    if (!mentorId || !mongoose.Types.ObjectId.isValid(mentorId)) {
      return { averageRating: null, reviewCount: 0 };
    }

    await connectDB();
    const mentorObjectId = new mongoose.Types.ObjectId(mentorId);

    const mentorMentorships = await Mentorship.find({ mentorId: mentorObjectId })
      .select("_id")
      .lean();
    const matchConditions: Array<Record<string, unknown>> = [
      { mentorId: mentorObjectId },
    ];
    if (mentorMentorships.length > 0) {
      matchConditions.push({
        mentorshipId: { $in: mentorMentorships.map((m) => m._id) },
      });
    }

    const feedbackAgg = await Feedback.aggregate<{
      _id: null;
      avgRating: number;
      count: number;
    }>([
      {
        $match: {
          submittedByRole: "student",
          $or: matchConditions,
        },
      },
      {
        $group: {
          _id: null,
          avgRating: { $avg: "$rating" },
          count: { $sum: 1 },
        },
      },
    ]);

    if (feedbackAgg.length > 0 && feedbackAgg[0].count > 0) {
      return {
        averageRating: Math.round(feedbackAgg[0].avgRating * 10) / 10,
        reviewCount: feedbackAgg[0].count,
      };
    }

    return { averageRating: null, reviewCount: 0 };
  } catch (err) {
    console.warn("getMentorRatingSummary fallback error:", err);
    return { averageRating: null, reviewCount: 0 };
  }
}
