"use server";

import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { toPlainDatabaseError } from "@/lib/db";
import { User, StudentProfile, MentorProfile } from "@/lib/models/User";
import { Mentorship, MentorCapacity } from "@/lib/models/Mentorship";
import { Institution } from "@/lib/models/Institution";
import { AuditLog } from "@/lib/models/Analytics";
import { Grievance } from "@/lib/models/Grievance";
import {
  OfficerBroadcast,
  type OfficerBroadcastAudience,
  type OfficerBroadcastPriority,
} from "@/lib/models/OfficerBroadcast";
import { isMentorRole, isOfficerRole, isStudentRole } from "@/lib/token-verify";
import {
  classifyOfficerError,
  getOfficerContext,
  getTenantInstitutionIds,
  getTenantUserFilter,
  type OfficerActionErrorCode,
} from "@/lib/officer-context";
import { DEFAULT_INSTITUTION_NAME } from "@/lib/config";
import {
  buildAlmaEmailHtml,
  buildEmailUrl,
  escapeHtml,
  sendAlmaEmail,
} from "@/lib/email";
import {
  invalidateMentorDirectoryCache,
  verifySessionUser,
} from "@/lib/dal";
import { invalidateCache } from "@/lib/redis";
import {
  ACCOUNT_TERMINATION_NOTICE_DAYS,
  computeScheduledTerminationDate,
  purgeExpiredTerminatedAccounts,
} from "@/lib/utils/account-termination";

export interface DirectoryAccountItem {
  id: string;
  name: string;
  email: string;
  roleType: "student" | "mentor";
  subtitle: string;
  verificationStatus?: string;
  isVerified?: boolean;
  activeMentorshipsCount: number;
  maxMentees?: number;
  acceptingRequests?: boolean;
  pauseSource?: "officer" | "mentor" | null;
  joinedAt: string;
  terminationStatus: "none" | "pending_termination";
  terminationReason: string | null;
  terminationRequestedAt: string | null;
  terminationScheduledFor: string | null;
  terminationAppealSubmitted: boolean;
  terminationAppealText: string | null;
}

export type GovernanceDirectoryResult =
  | {
      success: true;
      mentees: DirectoryAccountItem[];
      mentors: DirectoryAccountItem[];
      purgedCount: number;
    }
  | {
      success: false;
      error: string;
      errorCode?: OfficerActionErrorCode;
    };

/**
 * Loads the institutional Mentee and Mentor directory sets for the Governance Hub,
 * automatically purging any accounts whose 7-day notice period has elapsed.
 */
export async function getGovernanceDirectoryData(): Promise<GovernanceDirectoryResult> {
  try {
    const { institutionId } = await getOfficerContext();

    const purgedCount = await purgeExpiredTerminatedAccounts(institutionId);

    const tenantFilter = getTenantUserFilter(institutionId);
    const [users, activeMentorships] = await Promise.all([
      User.find({
        ...tenantFilter,
        role: { $in: ["student", "alumni", "alumni_mentor"] },
      })
        .select(
          "name email role verificationStatus isVerified studentProfile mentorProfile createdAt terminationStatus terminationReason terminationRequestedAt terminationScheduledFor terminationAppealSubmitted terminationAppealText"
        )
        .sort({ createdAt: -1 })
        .lean(),
      Mentorship.find({ status: "active", isDeleted: { $ne: true } })
        .select("studentId mentorId")
        .lean(),
    ]);

    const userIds = users.map((u) => u._id);
    const [studentProfiles, mentorProfiles, capacities] = await Promise.all([
      StudentProfile.find({ userId: { $in: userIds } })
        .select("userId major graduationYear")
        .lean(),
      MentorProfile.find({ userId: { $in: userIds } })
        .select("userId jobTitle company")
        .lean(),
      MentorCapacity.find({ mentorId: { $in: userIds } })
        .select("mentorId maxMentees activeMentees acceptingRequests pauseSource")
        .lean(),
    ]);

    const studentMap = new Map(studentProfiles.map((p) => [String(p.userId), p]));
    const mentorMap = new Map(mentorProfiles.map((p) => [String(p.userId), p]));
    const capacityMap = new Map(capacities.map((c) => [String(c.mentorId), c]));

    const studentActiveCounts = new Map<string, number>();
    const mentorActiveCounts = new Map<string, number>();
    for (const m of activeMentorships) {
      const sId = String(m.studentId);
      const mId = String(m.mentorId);
      studentActiveCounts.set(sId, (studentActiveCounts.get(sId) || 0) + 1);
      mentorActiveCounts.set(mId, (mentorActiveCounts.get(mId) || 0) + 1);
    }

    const mentees: DirectoryAccountItem[] = [];
    const mentors: DirectoryAccountItem[] = [];

    for (const u of users) {
      const id = String(u._id);
      const isMentor = isMentorRole(u.role);
      const terminationStatus =
        u.terminationStatus === "pending_termination"
          ? "pending_termination"
          : "none";

      const baseItem: Omit<
        DirectoryAccountItem,
        "roleType" | "subtitle" | "activeMentorshipsCount"
      > = {
        id,
        name: u.name || (isMentor ? "Alumni Mentor" : "Student Mentee"),
        email: u.email,
        joinedAt: u.createdAt
          ? new Date(u.createdAt).toISOString()
          : new Date().toISOString(),
        terminationStatus,
        terminationReason: u.terminationReason || null,
        terminationRequestedAt: u.terminationRequestedAt
          ? new Date(u.terminationRequestedAt).toISOString()
          : null,
        terminationScheduledFor: u.terminationScheduledFor
          ? new Date(u.terminationScheduledFor).toISOString()
          : null,
        terminationAppealSubmitted: Boolean(u.terminationAppealSubmitted),
        terminationAppealText: u.terminationAppealText || null,
      };

      if (isMentor) {
        const mp = mentorMap.get(id);
        const emb = (u.mentorProfile || {}) as Record<string, unknown>;
        const cap = capacityMap.get(id);
        const jobTitle =
          (mp?.jobTitle as string) || (emb.jobTitle as string) || "Alumni Mentor";
        const company =
          (mp?.company as string) || (emb.company as string) || "";

        mentors.push({
          ...baseItem,
          roleType: "mentor",
          subtitle: company ? `${jobTitle} @ ${company}` : jobTitle,
          verificationStatus: u.verificationStatus || "pending",
          isVerified: Boolean(u.isVerified),
          activeMentorshipsCount:
            cap?.activeMentees ?? mentorActiveCounts.get(id) ?? 0,
          maxMentees: cap?.maxMentees ?? 3,
          acceptingRequests: cap?.acceptingRequests ?? true,
          pauseSource: cap?.pauseSource ?? null,
        });
      } else if (isStudentRole(u.role)) {
        const sp = studentMap.get(id);
        const emb = (u.studentProfile || {}) as Record<string, unknown>;
        const major =
          (sp?.major as string) || (emb.major as string) || "Student";
        const gradYear =
          (sp?.graduationYear as number) || (emb.graduationYear as number);

        mentees.push({
          ...baseItem,
          roleType: "student",
          subtitle: gradYear ? `${major} • Class of ${gradYear}` : major,
          activeMentorshipsCount: studentActiveCounts.get(id) ?? 0,
        });
      }
    }

    const sortByPendingFirst = (a: DirectoryAccountItem, b: DirectoryAccountItem) => {
      if (a.terminationStatus !== b.terminationStatus) {
        return a.terminationStatus === "pending_termination" ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    };

    mentees.sort(sortByPendingFirst);
    mentors.sort(sortByPendingFirst);

    return {
      success: true,
      mentees,
      mentors,
      purgedCount,
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) {
      throw error;
    }
    const plainError = toPlainDatabaseError(error);
    console.error("Failed to fetch governance directory:", plainError);
    return {
      success: false,
      errorCode: classifyOfficerError(plainError),
      error: plainError.message || "Error loading account directory.",
    };
  }
}

/**
 * Initiates a 7-day account termination notice with a mandatory officer reason
 * and dispatches a branded Resend notification email to the user.
 */
export async function initiateAccountTermination(input: {
  userId: string;
  reason: string;
}): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  scheduledFor?: string;
}> {
  try {
    const { officerId, officerName, role, institutionId } =
      await getOfficerContext();

    if (!input.userId || !mongoose.Types.ObjectId.isValid(input.userId)) {
      return { success: false, error: "Valid account ID is required." };
    }

    const trimmedReason =
      typeof input.reason === "string" ? input.reason.trim() : "";
    if (trimmedReason.length < 5) {
      return {
        success: false,
        error: "Please state a clear reason (at least 5 characters).",
      };
    }
    if (trimmedReason.length > 1000) {
      return {
        success: false,
        error: "Reason cannot exceed 1000 characters.",
      };
    }

    const [targetUser, instDoc] = await Promise.all([
      User.findById(input.userId),
      Institution.findOne({ code: institutionId }).select("name").lean(),
    ]);

    if (!targetUser || targetUser.isDeleted === true) {
      return { success: false, error: "Target user account not found." };
    }

    if (isOfficerRole(targetUser.role)) {
      return {
        success: false,
        error: "Officer and administrator accounts cannot be terminated from this directory.",
      };
    }

    const allowedInstIds = getTenantInstitutionIds(institutionId);
    if (
      targetUser.institutionId &&
      !allowedInstIds.includes(targetUser.institutionId) &&
      !(institutionId === "INST-001" && !targetUser.institutionId)
    ) {
      return {
        success: false,
        error: "Forbidden: Target user belongs to a different institution.",
      };
    }

    if (targetUser.terminationStatus === "pending_termination") {
      return {
        success: false,
        error: "This account already has an active 7-day termination notice.",
      };
    }

    const roleType = isMentorRole(targetUser.role) ? "mentor" : "student";
    const roleLabel = roleType === "mentor" ? "Mentor" : "Mentee";
    const targetName = targetUser.name || roleLabel;
    const institutionName = instDoc?.name || DEFAULT_INSTITUTION_NAME;

    const now = new Date();
    const scheduledFor = computeScheduledTerminationDate(now);

    targetUser.terminationStatus = "pending_termination";
    targetUser.terminationReason = trimmedReason;
    targetUser.terminationRequestedAt = now;
    targetUser.terminationScheduledFor = scheduledFor;
    targetUser.terminationRequestedBy = new mongoose.Types.ObjectId(officerId);
    targetUser.terminationAppealSubmitted = false;
    targetUser.terminationAppealText = null;
    targetUser.terminationAppealAt = null;
    await targetUser.save();

    let emailSent = false;
    try {
      if (targetUser.email) {
        const portalLoginUrl = buildEmailUrl("/login");
        const formattedDeadline = scheduledFor.toUTCString();
        const subject = `Important Notice: Your ${institutionName} Alma Account Is Scheduled for Termination`;
        const bodyText =
          `Hello ${targetName},\n\n` +
          `An Alumni Relations Officer (${officerName}) has initiated a ${ACCOUNT_TERMINATION_NOTICE_DAYS}-day termination notice on your ${institutionName} Alma (${roleLabel}) account.\n\n` +
          `Reason given by officer:\n"${trimmedReason}"\n\n` +
          `Scheduled permanent deletion date: ${formattedDeadline}\n\n` +
          `What happens during this ${ACCOUNT_TERMINATION_NOTICE_DAYS}-day notice period:\n` +
          `- When you sign in, portal features are restricted to an Account Termination Notice screen showing your remaining time.\n` +
          `- You may submit a one-time formal grievance/appeal from that notice page for officer review.\n` +
          `- If an officer revokes this notice before the deadline, your account returns to normal.\n` +
          `- Otherwise, your account data, login credentials, and password will be permanently deleted after ${ACCOUNT_TERMINATION_NOTICE_DAYS} days.\n\n` +
          `Review notice or appeal: ${portalLoginUrl}\n\n` +
          `Regards,\nAlumni Relations Office\n${institutionName}`;

        const sendResult = await sendAlmaEmail({
          to: targetUser.email,
          subject,
          text: bodyText,
          html: buildAlmaEmailHtml({
            previewText: `Important ${ACCOUNT_TERMINATION_NOTICE_DAYS}-day notice regarding your ${institutionName} Alma account.`,
            institutionName,
            ctaLabel: "Sign In to View Notice & Appeal",
            ctaPath: "/login",
            ctaVariant: "dark",
            bodyHtml: `
              <p style="font-size: 16px; margin: 0 0 14px 0;">Hello ${escapeHtml(targetName)},</p>
              <p style="font-size: 15px; margin: 0 0 16px 0;">
                An Alumni Relations Officer (<strong>${escapeHtml(officerName)}</strong>) has scheduled your <strong>${escapeHtml(institutionName)}</strong> Alma account (${roleLabel}) for termination following a <strong>${ACCOUNT_TERMINATION_NOTICE_DAYS}-day notice period</strong>.
              </p>
              <div style="background-color: #fff1f2; border-left: 4px solid #e11d48; padding: 14px 16px; margin: 18px 0; border-radius: 6px;">
                <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #9f1239;">
                  Reason Given by Officer
                </p>
                <p style="margin: 0; font-size: 14px; color: #881337;">${escapeHtml(trimmedReason).replace(/\n/g, "<br />")}</p>
              </div>
              <p style="font-size: 14px; color: #334155; margin: 0 0 12px 0;">
                <strong>Scheduled permanent deletion:</strong> ${escapeHtml(formattedDeadline)}
              </p>
              <ul style="font-size: 14px; color: #475569; padding-left: 20px; margin: 0 0 10px 0;">
                <li>During these ${ACCOUNT_TERMINATION_NOTICE_DAYS} days, signing in displays only the Account Termination Notice page with your remaining countdown.</li>
                <li>You have a <strong>one-time grievance appeal</strong> option on that notice page if you believe this action requires review.</li>
                <li>Unless revoked by an officer before the deadline, your account data, login email, and password will be permanently deleted.</li>
              </ul>
            `,
          }),
        });
        emailSent = sendResult.sent;
        if (sendResult.error) {
          console.warn(
            `[ALMA EMAIL] Account termination notice error for ${targetUser.email}:`,
            sendResult.error
          );
        }
      }
    } catch (mailErr) {
      console.warn("[ALMA EMAIL] Account termination email failed (non-fatal):", mailErr);
    }

    await AuditLog.create({
      institutionId,
      actorId: new mongoose.Types.ObjectId(officerId),
      actorRole: role,
      action: "ACCOUNT_TERMINATION_INITIATED",
      resource: "User",
      resourceId: String(targetUser._id),
      details: {
        targetUserId: String(targetUser._id),
        targetName,
        targetRole: roleType,
        reason: trimmedReason,
        scheduledFor: scheduledFor.toISOString(),
        initiatedBy: officerName,
        emailSent,
      },
      timestamp: now,
    });

    await Promise.all([
      invalidateCache(`officer:dashboard:${institutionId}`),
      invalidateMentorDirectoryCache(institutionId),
    ]);

    revalidatePath("/officer/governance");
    revalidatePath("/officer");

    return {
      success: true,
      scheduledFor: scheduledFor.toISOString(),
      message: `${ACCOUNT_TERMINATION_NOTICE_DAYS}-day termination notice initiated for ${targetName}.${emailSent ? " Email notification sent." : ""}`,
    };
  } catch (error) {
    console.error("Failed to initiate account termination:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Error scheduling account termination.",
    };
  }
}

/**
 * Revokes an active 7-day termination notice and restores normal account access.
 */
export async function revokeAccountTermination(input: {
  userId: string;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const { officerId, officerName, role, institutionId } =
      await getOfficerContext();

    if (!input.userId || !mongoose.Types.ObjectId.isValid(input.userId)) {
      return { success: false, error: "Valid account ID is required." };
    }

    const [targetUser, instDoc] = await Promise.all([
      User.findById(input.userId),
      Institution.findOne({ code: institutionId }).select("name").lean(),
    ]);

    if (!targetUser || targetUser.isDeleted === true) {
      return { success: false, error: "User account not found." };
    }

    const allowedInstIds = getTenantInstitutionIds(institutionId);
    if (
      targetUser.institutionId &&
      !allowedInstIds.includes(targetUser.institutionId) &&
      !(institutionId === "INST-001" && !targetUser.institutionId)
    ) {
      return {
        success: false,
        error: "Forbidden: Target user belongs to a different institution.",
      };
    }

    if (targetUser.terminationStatus !== "pending_termination") {
      return {
        success: false,
        error: "This account is not currently pending termination.",
      };
    }

    const roleType = isMentorRole(targetUser.role) ? "mentor" : "student";
    const roleLabel = roleType === "mentor" ? "Mentor" : "Mentee";
    const targetName = targetUser.name || roleLabel;
    const institutionName = instDoc?.name || DEFAULT_INSTITUTION_NAME;

    targetUser.terminationStatus = "none";
    targetUser.terminationReason = null;
    targetUser.terminationRequestedAt = null;
    targetUser.terminationScheduledFor = null;
    targetUser.terminationRequestedBy = null;
    targetUser.terminationAppealSubmitted = false;
    targetUser.terminationAppealText = null;
    targetUser.terminationAppealAt = null;
    await targetUser.save();

    let emailSent = false;
    try {
      if (targetUser.email) {
        const portalLoginUrl = buildEmailUrl("/login");
        const subject = `Good News: Your ${institutionName} Alma Account Termination Has Been Revoked`;
        const bodyText =
          `Hello ${targetName},\n\n` +
          `An Alumni Relations Officer (${officerName}) has revoked the scheduled termination notice on your ${institutionName} Alma (${roleLabel}) account.\n\n` +
          `Your account access has been fully restored and you may continue using Alma normally.\n\n` +
          `Sign in to Alma: ${portalLoginUrl}\n\n` +
          `Warm regards,\nAlumni Relations Office\n${institutionName}`;

        const sendResult = await sendAlmaEmail({
          to: targetUser.email,
          subject,
          text: bodyText,
          html: buildAlmaEmailHtml({
            previewText: `Your ${institutionName} Alma account has been restored.`,
            institutionName,
            ctaLabel: "Open Alma Portal",
            ctaPath: "/login",
            ctaVariant: "emerald",
            bodyHtml: `
              <p style="font-size: 16px; margin: 0 0 14px 0;">Hello ${escapeHtml(targetName)},</p>
              <p style="font-size: 15px; margin: 0 0 16px 0;">
                Good news! An Alumni Relations Officer (<strong>${escapeHtml(officerName)}</strong>) has revoked the scheduled termination notice on your <strong>${escapeHtml(institutionName)}</strong> Alma (${roleLabel}) account.
              </p>
              <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 14px 16px; margin: 18px 0; border-radius: 6px;">
                <p style="margin: 0; font-size: 14px; color: #065f46;">
                  Your profile, mentorship data, and portal access are completely restored.
                </p>
              </div>
            `,
          }),
        });
        emailSent = sendResult.sent;
      }
    } catch (mailErr) {
      console.warn("[ALMA EMAIL] Account restoration email failed (non-fatal):", mailErr);
    }

    await AuditLog.create({
      institutionId,
      actorId: new mongoose.Types.ObjectId(officerId),
      actorRole: role,
      action: "ACCOUNT_TERMINATION_REVOKED",
      resource: "User",
      resourceId: String(targetUser._id),
      details: {
        targetUserId: String(targetUser._id),
        targetName,
        targetRole: roleType,
        revokedBy: officerName,
        emailSent,
      },
      timestamp: new Date(),
    });

    await Promise.all([
      invalidateCache(`officer:dashboard:${institutionId}`),
      invalidateMentorDirectoryCache(institutionId),
    ]);

    revalidatePath("/officer/governance");
    revalidatePath("/officer");

    return {
      success: true,
      message: `Account termination revoked for ${targetName}. Access restored.${emailSent ? " Restoration email sent." : ""}`,
    };
  } catch (error) {
    console.error("Failed to revoke account termination:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Error revoking account termination.",
    };
  }
}

/**
 * Allows a blocked mentor or mentee within their 7-day notice period to submit
 * a one-time formal appeal / grievance against scheduled account termination.
 */
export async function submitOneTimeTerminationAppeal(
  appealText: string
): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  submittedAt?: string;
}> {
  try {
    const session = await verifySessionUser({ allowPendingTermination: true });
    if (!session) {
      return { success: false, error: "Authentication required." };
    }

    if (session.terminationStatus !== "pending_termination") {
      return {
        success: false,
        error: "Your account does not have an active termination notice.",
      };
    }

    const trimmedAppeal =
      typeof appealText === "string" ? appealText.trim() : "";
    if (trimmedAppeal.length < 10) {
      return {
        success: false,
        error: "Please write at least 10 characters explaining your appeal.",
      };
    }
    if (trimmedAppeal.length > 1500) {
      return {
        success: false,
        error: "Appeal cannot exceed 1500 characters.",
      };
    }

    const now = new Date();
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(session.userId),
        terminationStatus: "pending_termination",
        terminationAppealSubmitted: { $ne: true },
      },
      {
        $set: {
          terminationAppealSubmitted: true,
          terminationAppealText: trimmedAppeal,
          terminationAppealAt: now,
        },
      },
      { new: true }
    );

    if (!updatedUser) {
      return {
        success: false,
        error:
          "Your one-time appeal has already been submitted during this notice period.",
      };
    }

    const reporterRole = isMentorRole(session.role) ? "mentor" : "student";
    const existingOpenTerminationGrievance = await Grievance.findOne({
      reporterId: new mongoose.Types.ObjectId(session.userId),
      category: "account_termination",
      status: { $ne: "resolved" },
    }).lean();

    if (!existingOpenTerminationGrievance) {
      await Grievance.create({
        institutionId: session.institutionId || "INST-001",
        reporterId: new mongoose.Types.ObjectId(session.userId),
        reporterName: session.name,
        reporterRole,
        category: "account_termination",
        subject: "Account Termination Appeal (7-Day Notice)",
        status: "open",
        userMessagesCount: 1,
        messages: [
          {
            senderId: new mongoose.Types.ObjectId(session.userId),
            senderRole: reporterRole,
            senderName: session.name,
            body: trimmedAppeal,
            createdAt: now,
          },
        ],
      });
    }

    await AuditLog.create({
      institutionId: session.institutionId || "INST-001",
      actorId: new mongoose.Types.ObjectId(session.userId),
      actorRole: session.role,
      action: "TERMINATION_APPEAL_SUBMITTED",
      resource: "User",
      resourceId: session.userId,
      details: {
        targetUserId: session.userId,
        targetName: session.name,
        targetRole: reporterRole,
        appeal: trimmedAppeal,
      },
      timestamp: now,
    });

    revalidatePath("/account-notice");
    revalidatePath("/officer/governance");

    return {
      success: true,
      submittedAt: now.toISOString(),
      message:
        "Your one-time grievance appeal has been submitted to the Alumni Relations Office.",
    };
  } catch (error) {
    console.error("Failed to submit termination appeal:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to submit appeal. Please try again.",
    };
  }
}

// ============================================================================
// OFFICER IN-APP BROADCASTS (Alumni Only / Mentees Only / Both)
// ============================================================================

export interface OfficerBroadcastItem {
  id: string;
  title: string;
  content: string;
  targetAudience: OfficerBroadcastAudience;
  priority: OfficerBroadcastPriority;
  authorName: string;
  createdAt: string;
}

function serializeOfficerBroadcast(doc: {
  _id: unknown;
  title: string;
  content: string;
  targetAudience: OfficerBroadcastAudience;
  priority?: OfficerBroadcastPriority;
  authorName: string;
  createdAt?: Date;
}): OfficerBroadcastItem {
  return {
    id: String(doc._id),
    title: doc.title,
    content: doc.content,
    targetAudience: doc.targetAudience,
    priority: doc.priority || "normal",
    authorName: doc.authorName || "Alumni Relations Office",
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Lists institutional officer broadcasts for the Governance Hub manager.
 */
export async function getOfficerBroadcastsForOfficer(): Promise<{
  success: boolean;
  broadcasts?: OfficerBroadcastItem[];
  error?: string;
}> {
  try {
    const { institutionId } = await getOfficerContext();
    const tenantIds = getTenantInstitutionIds(institutionId);
    const docs = await OfficerBroadcast.find({
      institutionId: { $in: tenantIds },
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    return {
      success: true,
      broadcasts: docs.map(serializeOfficerBroadcast),
    };
  } catch (error) {
    console.error("Failed to fetch officer broadcasts:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Error loading broadcasts.",
    };
  }
}

/**
 * Publishes an in-app institutional broadcast targeted to Alumni only,
 * Mentees only, or Both. Dispatched purely in-app (no bulk email).
 */
export async function createOfficerBroadcast(input: {
  targetAudience: OfficerBroadcastAudience;
  title: string;
  content: string;
  priority?: OfficerBroadcastPriority;
}): Promise<{
  success: boolean;
  broadcast?: OfficerBroadcastItem;
  error?: string;
}> {
  try {
    const { officerId, officerName, role, institutionId } =
      await getOfficerContext();

    if (!["alumni", "mentees", "both"].includes(input.targetAudience)) {
      return { success: false, error: "Invalid target audience selected." };
    }

    const title = typeof input.title === "string" ? input.title.trim() : "";
    const content =
      typeof input.content === "string" ? input.content.trim() : "";
    const priority: OfficerBroadcastPriority =
      input.priority === "important" ? "important" : "normal";

    if (title.length < 3 || title.length > 160) {
      return {
        success: false,
        error: "Broadcast title must be between 3 and 160 characters.",
      };
    }
    if (content.length < 5 || content.length > 4000) {
      return {
        success: false,
        error: "Broadcast message must be between 5 and 4000 characters.",
      };
    }

    const doc = await OfficerBroadcast.create({
      institutionId,
      authorId: new mongoose.Types.ObjectId(officerId),
      authorName: officerName,
      targetAudience: input.targetAudience,
      title,
      content,
      priority,
    });

    await AuditLog.create({
      institutionId,
      actorId: new mongoose.Types.ObjectId(officerId),
      actorRole: role,
      action: "OFFICER_BROADCAST_CREATED",
      resource: "OfficerBroadcast",
      resourceId: String(doc._id),
      details: {
        title,
        targetAudience: input.targetAudience,
        priority,
      },
      timestamp: new Date(),
    });

    revalidatePath("/officer/governance");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/mentorship");
    revalidatePath("/mentor/dashboard");
    revalidatePath("/mentor/chat");

    return {
      success: true,
      broadcast: serializeOfficerBroadcast(doc),
    };
  } catch (error) {
    console.error("Failed to create officer broadcast:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Error publishing broadcast.",
    };
  }
}

/**
 * Soft-deletes an officer institutional broadcast.
 */
export async function deleteOfficerBroadcast(
  broadcastId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { officerId, role, institutionId } = await getOfficerContext();
    if (!broadcastId || !mongoose.Types.ObjectId.isValid(broadcastId)) {
      return { success: false, error: "Invalid broadcast identifier." };
    }

    const tenantIds = getTenantInstitutionIds(institutionId);
    const updated = await OfficerBroadcast.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(broadcastId),
        institutionId: { $in: tenantIds },
        isDeleted: { $ne: true },
      },
      { $set: { isDeleted: true } },
      { new: true }
    );

    if (!updated) {
      return { success: false, error: "Broadcast not found." };
    }

    await AuditLog.create({
      institutionId,
      actorId: new mongoose.Types.ObjectId(officerId),
      actorRole: role,
      action: "OFFICER_BROADCAST_DELETED",
      resource: "OfficerBroadcast",
      resourceId: broadcastId,
      details: { title: updated.title },
      timestamp: new Date(),
    });

    revalidatePath("/officer/governance");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/mentorship");
    revalidatePath("/mentor/dashboard");
    revalidatePath("/mentor/chat");

    return { success: true };
  } catch (error) {
    console.error("Failed to delete officer broadcast:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Error removing broadcast.",
    };
  }
}

/**
 * Returns institutional officer broadcasts targeted to the current mentor or mentee.
 */
export async function getOfficerBroadcastsForRecipient(): Promise<{
  success: boolean;
  broadcasts: OfficerBroadcastItem[];
}> {
  try {
    const session = await verifySessionUser();
    if (!session) {
      return { success: false, broadcasts: [] };
    }

    const isMentor = isMentorRole(session.role);
    const isStudent = isStudentRole(session.role);
    if (!isMentor && !isStudent) {
      return { success: true, broadcasts: [] };
    }

    const allowedAudiences: OfficerBroadcastAudience[] = isMentor
      ? ["alumni", "both"]
      : ["mentees", "both"];
    const tenantIds = getTenantInstitutionIds(session.institutionId || "INST-001");

    const docs = await OfficerBroadcast.find({
      institutionId: { $in: tenantIds },
      targetAudience: { $in: allowedAudiences },
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return {
      success: true,
      broadcasts: docs.map(serializeOfficerBroadcast),
    };
  } catch (error) {
    console.error("Failed to load institutional broadcasts:", error);
    return { success: false, broadcasts: [] };
  }
}
