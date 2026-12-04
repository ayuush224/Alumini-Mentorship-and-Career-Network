import { connectDB } from "@/lib/db";
import { User, MentorProfile, MentorCapacity } from "@/lib/models";
import { syncMentorsWithMlService } from "./embedding";
import type { MentorCandidate } from "./types";

/**
 * Best-effort synchronization of a single mentor's sanitized profile & capacity
 * from MongoDB to the FastAPI + SQLite BGE embedding store.
 *
 * Triggered on registration, profile edits, verification decisions, and capacity changes
 * so search queries never recompute mentor embeddings.
 */
export async function syncMentorProfileToMlService(mentorUserId: string): Promise<void> {
  if (!mentorUserId) return;

  try {
    await connectDB();
    const [userDoc, standalone, capacity] = await Promise.all([
      User.findById(mentorUserId)
        .select("_id name role institutionId isVerified verificationStatus isDeleted mentorProfile")
        .lean(),
      MentorProfile.findOne({ userId: mentorUserId }).lean(),
      MentorCapacity.findOne({ mentorId: mentorUserId }).lean(),
    ]);

    if (!userDoc || (userDoc.role !== "alumni" && userDoc.role !== "alumni_mentor")) {
      return;
    }

    const standaloneObj = (standalone || {}) as Record<string, unknown>;
    const embedded = (userDoc.mentorProfile || {}) as Record<string, unknown>;

    const rawSkills = (standaloneObj.skills as unknown[])?.length
      ? (standaloneObj.skills as unknown[])
      : (embedded.skills as unknown[]) || [];
    const extractedSkills = rawSkills
      .map((s) => (typeof s === "string" ? s : (s as { name?: string })?.name))
      .filter((s): s is string => Boolean(s));
    const expertiseTags =
      (standaloneObj.expertiseTags as string[]) || (embedded.expertiseTags as string[]) || [];
    const mergedSkills = Array.from(new Set([...extractedSkills, ...expertiseTags]));

    const candidate: MentorCandidate = {
      mentorId: String(userDoc._id),
      name: (userDoc.name as string) || "Alumni Mentor",
      institutionId: (userDoc.institutionId as string) || "INST-001",
      isVerified: Boolean(userDoc.isVerified) && userDoc.verificationStatus === "verified",
      verificationStatus: userDoc.verificationStatus || "pending",
      isDeleted: Boolean(userDoc.isDeleted),
      department: (standaloneObj.department as string) || (embedded.department as string) || "",
      graduationYear:
        (standaloneObj.graduationYear as number) || (embedded.graduationYear as number),
      company: (standaloneObj.company as string) || (embedded.company as string) || "",
      jobTitle: (standaloneObj.jobTitle as string) || (embedded.jobTitle as string) || "",
      industry: (standaloneObj.industry as string) || (embedded.industry as string) || "",
      yearsOfExperience:
        (standaloneObj.yearsOfExperience as number) ||
        (embedded.yearsOfExperience as number) ||
        0,
      skills: mergedSkills,
      skillsCanTeach:
        (standaloneObj.skillsCanTeach as string[]) ||
        (embedded.skillsCanTeach as string[]) ||
        mergedSkills,
      topicsCanMentor:
        (standaloneObj.topicsCanMentor as string[]) ||
        (embedded.topicsCanMentor as string[]) ||
        expertiseTags,
      interests:
        (standaloneObj.topicsCanMentor as string[]) ||
        (embedded.topicsCanMentor as string[]) ||
        expertiseTags,
      bio: (standaloneObj.bio as string) || (embedded.bio as string) || "",
      headline: (standaloneObj.headline as string) || (embedded.headline as string) || "",
      preferredMentoringStyle:
        (standaloneObj.preferredMentoringStyle as string) ||
        (embedded.preferredMentoringStyle as string) ||
        "any",
      meetingPreference:
        (standaloneObj.meetingPreference as MentorCandidate["meetingPreference"]) ||
        (embedded.meetingPreference as MentorCandidate["meetingPreference"]) ||
        "remote",
      maxMentees: (capacity?.maxMentees as number) ?? 5,
      activeMentees: (capacity?.activeMentees as number) ?? 0,
      pendingReservations: (capacity?.pendingReservations as number) ?? 0,
      acceptingRequests: capacity?.acceptingRequests ?? true,
      status: capacity?.status ?? "available",
      availability:
        (standaloneObj.availability as MentorCandidate["availability"]) ||
        (embedded.availability as MentorCandidate["availability"]) ||
        "open",
      availabilitySchedule:
        (standaloneObj.availabilitySchedule as MentorCandidate["availabilitySchedule"]) ||
        (embedded.availabilitySchedule as MentorCandidate["availabilitySchedule"]) ||
        [],
      reliabilityStats:
        (standaloneObj.reliabilityStats as MentorCandidate["reliabilityStats"]) ||
        (embedded.reliabilityStats as MentorCandidate["reliabilityStats"]) ||
        undefined,
      averageRating: embedded.averageRating as number | undefined,
      reviewCount: embedded.reviewCount as number | undefined,
      expertiseTags,
    };

    await syncMentorsWithMlService([candidate]);
  } catch (err) {
    console.warn(
      `[Recommendation Sync] Best-effort sync skipped for mentor ${mentorUserId}:`,
      err instanceof Error ? err.message : String(err)
    );
  }
}
