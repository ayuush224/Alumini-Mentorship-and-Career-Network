import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { StudentProfile } from "@/lib/models";
import { extractAuthenticatedUser } from "@/lib/app-tokens";
import { calculateMatchScore } from "@/lib/matching";
import { getBaseMentorDirectory } from "@/lib/dal";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await connectDB();

    const authUser = await extractAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const studentUserId = authUser.sub as string;

    // 1. Fetch student career profile and cached mentor directory in parallel
    const [studentProfile, baseMentors] = await Promise.all([
      StudentProfile.findOne({ userId: studentUserId }),
      getBaseMentorDirectory(),
    ]);

    if (!studentProfile) {
      return NextResponse.json(
        { error: "Student profile not found. Please complete your profile first." },
        { status: 404 }
      );
    }

    // 2. Filter out student themselves if registered as an alumni mentor
    const eligibleMentors = baseMentors.filter((m) => m.mentorId !== studentUserId);

    // 3. Calculate match scores and rationales
    const scoredMentors = eligibleMentors.map((alumni) => {
      const match = calculateMatchScore(
        {
          targetIndustries: studentProfile.targetIndustries,
          skillsToDevelop: studentProfile.skillsToDevelop,
          skills: studentProfile.skills,
        },
        {
          industry: alumni.industry,
          expertiseTags: alumni.expertiseTags,
          company: alumni.company,
          jobTitle: alumni.jobTitle,
        }
      );

      return {
        id: alumni.id,
        mentorId: alumni.mentorId,
        name: alumni.name || "Alumni Mentor",
        company: alumni.company,
        jobTitle: alumni.jobTitle,
        industry: alumni.industry,
        expertiseTags: alumni.expertiseTags || [],
        capacity: {
          maxMentees: alumni.maxMentees,
          activeMentees: alumni.activeMentees,
          remainingSpots: Math.max(0, alumni.maxMentees - alumni.activeMentees),
        },
        matchScore: match.score,
        matchRationale: match.rationale,
        reasons: (match as { reasons?: string[] }).reasons || [match.rationale],
        sharedSkills: match.matchedSkills || [],
      };
    });

    // 4. Sort from highest match score to lowest
    scoredMentors.sort((a, b) => b.matchScore - a.matchScore);

    return NextResponse.json({ mentors: scoredMentors });
  } catch (error) {
    console.error("Discovery error:", error);
    return NextResponse.json(
      { error: "Internal server error during mentor discovery" },
      { status: 500 }
    );
  }
}
