import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User, StudentProfile, MentorProfile, MentorCapacity } from "@/lib/models";
import { verifyAccess } from "@/lib/app-tokens";
import { matchMentors, type MentorProfileMatchInput } from "@/lib/utils/matching";
import { MAX_MENTEES_PER_MENTOR } from "@/lib/config";

export const runtime = "nodejs";

async function getAuthenticatedUser(request: Request) {
  let token: string | undefined;

  try {
    const cookieStore = await cookies();
    token = cookieStore.get("access_token")?.value;
  } catch {
    const cookieHeader = request.headers.get("cookie") || "";
    token = cookieHeader.match(/(?:^|;\s*)access_token=([^;]+)/)?.[1];
  }

  if (!token) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) return null;

  const payload = await verifyAccess(token);
  if (!payload || typeof payload.sub !== "string") return null;
  return payload;
}

export async function GET(request: Request) {
  try {
    await connectDB();

    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const studentUserId = authUser.sub as string;
    const institutionId = (authUser.institutionId as string) || "INST-001";
    const url = new URL(request.url);
    const searchQuery = (url.searchParams.get("q") || url.searchParams.get("query") || "").trim();

    const [studentUser, studentProfile, verifiedMentors] = await Promise.all([
      User.findById(studentUserId).select("studentProfile").lean(),
      StudentProfile.findOne({ userId: studentUserId }).lean(),
      User.find({
        role: { $in: ["alumni", "alumni_mentor"] },
        isVerified: true,
        verificationStatus: "verified",
        isDeleted: { $ne: true },
        institutionId,
        _id: { $ne: studentUserId },
      })
        .select("_id name institutionId mentorProfile")
        .lean(),
    ]);

    if (!studentProfile && !studentUser?.studentProfile) {
      return NextResponse.json(
        { error: "Student profile not found. Please complete your profile first." },
        { status: 404 }
      );
    }

    const sp = (studentProfile || studentUser?.studentProfile || {}) as Record<string, unknown>;
    const mentorIds = verifiedMentors.map((m) => m._id);

    const [standaloneProfiles, capacityRecords] = await Promise.all([
      MentorProfile.find({ userId: { $in: mentorIds }, isVerified: { $ne: false } }).lean(),
      MentorCapacity.find({
        mentorId: { $in: mentorIds },
        acceptingRequests: { $ne: false },
        status: { $ne: "paused" },
      }).lean(),
    ]);

    const profileMap = new Map(standaloneProfiles.map((p) => [String(p.userId), p]));
    const capacityMap = new Map(capacityRecords.map((c) => [String(c.mentorId), c]));

    const rawMentors: MentorProfileMatchInput[] = verifiedMentors.flatMap((u) => {
      const mentorId = String(u._id);
      const standalone = profileMap.get(mentorId) as Record<string, unknown> | undefined;
      const embedded = (u.mentorProfile || {}) as Record<string, unknown>;
      const capacity = capacityMap.get(mentorId);

      if (capacity?.acceptingRequests === false || capacity?.status === "paused") {
        return [];
      }

      const availability =
        (standalone?.availability as MentorProfileMatchInput["availability"]) ||
        (embedded.availability as MentorProfileMatchInput["availability"]) ||
        "open";
      if (availability === "stopped" || availability === "waitlist") {
        return [];
      }

      const activeMentees = (capacity?.activeMentees as number) ?? 0;
      const maxMentees = (capacity?.maxMentees as number) ?? MAX_MENTEES_PER_MENTOR;

      return [
        {
          mentorId,
          name: (u.name as string) || "Alumni Mentor",
          institutionId: (u.institutionId as string) || institutionId,
          isVerified: true,
          verificationStatus: "verified",
          avatarUrl: (standalone?.avatarUrl as string) || (embedded.avatarUrl as string | undefined),
          headline: (standalone?.headline as string) || (embedded.headline as string) || "",
          bio: (standalone?.bio as string) || (embedded.bio as string) || "",
          company: (standalone?.company as string) || (embedded.company as string) || "",
          jobTitle: (standalone?.jobTitle as string) || (embedded.jobTitle as string) || "",
          industry: (standalone?.industry as string) || (embedded.industry as string) || "",
          department: (standalone?.department as string) || (embedded.department as string) || "",
          graduationYear:
            (standalone?.graduationYear as number) || (embedded.graduationYear as number),
          expertiseTags:
            (standalone?.expertiseTags as string[]) || (embedded.expertiseTags as string[]) || [],
          skills:
            (standalone?.skills as MentorProfileMatchInput["skills"]) ||
            (embedded.skills as MentorProfileMatchInput["skills"]) ||
            [],
          skillsCanTeach:
            (standalone?.skillsCanTeach as string[]) || (embedded.skillsCanTeach as string[]),
          topicsCanMentor:
            (standalone?.topicsCanMentor as string[]) || (embedded.topicsCanMentor as string[]),
          yearsOfExperience:
            (standalone?.yearsOfExperience as number) || (embedded.yearsOfExperience as number) || 0,
          activeMentees,
          maxMentees,
          availability,
          availabilitySchedule:
            (standalone?.availabilitySchedule as MentorProfileMatchInput["availabilitySchedule"]) ||
            (embedded.availabilitySchedule as MentorProfileMatchInput["availabilitySchedule"]),
          reliabilityStats:
            (standalone?.reliabilityStats as MentorProfileMatchInput["reliabilityStats"]) ||
            (embedded.reliabilityStats as MentorProfileMatchInput["reliabilityStats"]),
        },
      ];
    });

    const scoredMentors = await matchMentors(
      {
        studentId: studentUserId,
        institutionId,
        skills: (sp.skills as string[]) || [],
        skillsToDevelop: (sp.skillsToDevelop as string[]) || [],
        targetIndustries: (sp.targetIndustries as string[]) || [],
        major: (sp.major as string) || undefined,
        department: (sp.department as string) || undefined,
        graduationYear: (sp.graduationYear as number) || undefined,
        targetRole: (sp.targetJobRole as string) || undefined,
        careerGoals: (sp.careerGoals as string) || (sp.bio as string) || undefined,
        knowledgeGaps: (sp.knowledgeGaps as string[]) || [],
        rawQuery: searchQuery || undefined,
      },
      rawMentors
    );

    const responseMentors = scoredMentors.map((m) => ({
      id: m.mentorId,
      mentorId: m.mentorId,
      name: m.name,
      company: m.company || "Independent",
      jobTitle: m.jobTitle || "Mentor",
      industry: m.industry || "Technology",
      expertiseTags: m.expertiseTags || [],
      capacity: {
        maxMentees: m.maxMentees,
        activeMentees: m.activeMentees,
        remainingSpots: m.remainingSpots,
      },
      matchScore: m.score,
      matchRationale: m.rationale,
      reasons: m.reasons || [m.rationale],
      sharedSkills: m.sharedSkills || [],
      scoreBreakdown: m.scoreBreakdown,
    }));

    return NextResponse.json({ mentors: responseMentors });
  } catch (error) {
    console.error("Discovery error:", error);
    return NextResponse.json(
      { error: "Internal server error during mentor discovery" },
      { status: 500 }
    );
  }
}
