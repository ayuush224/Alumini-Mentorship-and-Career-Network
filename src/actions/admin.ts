"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User, type UserRole } from "@/lib/models/User";
import { Institution } from "@/lib/models/Institution";
import { VerificationRequest } from "@/lib/models/Verification";
import { Mentorship, Session } from "@/lib/models/Mentorship";
import { AuditLog, ProgrammeConfiguration } from "@/lib/models/Analytics";
import { verifyAccess } from "@/lib/app-tokens";

// ============================================================================
// ADMIN CONTEXT & AUTHORIZATION
// ============================================================================

function isAdminRole(role?: string): boolean {
  if (!role) return false;
  const r = role.toLowerCase();
  return r === "administrator" || r === "admin";
}

async function getAdminContext() {
  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;
  if (!token) {
    throw new Error("Unauthorized: No session token found.");
  }

  const payload = await verifyAccess(token);
  if (!payload || !payload.sub) {
    throw new Error("Unauthorized: Invalid session.");
  }

  await connectDB();
  const user = await User.findById(payload.sub).lean();
  if (!user || user.isDeleted) {
    throw new Error("User record not found or suspended.");
  }

  if (!isAdminRole(user.role)) {
    throw new Error("Forbidden: Access restricted to Platform Administrators.");
  }

  return {
    adminId: String(user._id),
    adminName: user.name || "Platform Administrator",
    adminEmail: user.email,
    role: user.role,
    institutionId: user.institutionId || "INST-001",
  };
}

// ============================================================================
// 1. ADMIN OVERVIEW DASHBOARD DATA (Real MongoDB Aggregations)
// ============================================================================

export async function getAdminOverviewData() {
  try {
    const ctx = await getAdminContext();

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [
      roleCountsAgg,
      suspendedUsersCount,
      totalInstitutions,
      activeInstitutions,
      activeMentorships,
      terminatedMentorships,
      completedMentorships,
      pendingVerifications,
      verifiedVerifications,
      totalSessions,
      monthlyUsersAgg,
      monthlyMentorshipsAgg,
      institutionsList,
      recentAudits,
    ] = await Promise.all([
      User.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      User.countDocuments({ isDeleted: true }),
      Institution.countDocuments(),
      Institution.countDocuments({ status: "active" }),
      Mentorship.countDocuments({ status: "active" }),
      Mentorship.countDocuments({ status: "terminated" }),
      Mentorship.countDocuments({ status: "completed" }),
      VerificationRequest.countDocuments({ status: "pending" }),
      VerificationRequest.countDocuments({ status: "verified" }),
      Session.countDocuments(),
      User.aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo }, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),
      Mentorship.aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),
      Institution.find().sort({ createdAt: -1 }).limit(5).lean(),
      AuditLog.find().sort({ timestamp: -1 }).limit(10).lean(),
    ]);

    const roleMap: Record<string, number> = {};
    let totalActiveUsers = 0;
    for (const r of roleCountsAgg) {
      roleMap[String(r._id)] = r.count;
      totalActiveUsers += r.count;
    }

    const studentsCount = roleMap["student"] || 0;
    const mentorsCount = (roleMap["alumni"] || 0) + (roleMap["alumni_mentor"] || 0);
    const officersCount = (roleMap["alumni_relations_officer"] || 0) + (roleMap["placement_officer"] || 0);
    const adminsCount = roleMap["administrator"] || 0;

    // Build 6-month growth timeline
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const growthSeries: Array<{ month: string; users: number; mentorships: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yr = d.getFullYear();
      const mo = d.getMonth() + 1;
      const uMatch = monthlyUsersAgg.find((x) => x._id.year === yr && x._id.month === mo);
      const mMatch = monthlyMentorshipsAgg.find((x) => x._id.year === yr && x._id.month === mo);
      growthSeries.push({
        month: `${monthNames[mo - 1]} ${String(yr).slice(-2)}`,
        users: uMatch?.count || 0,
        mentorships: mMatch?.count || 0,
      });
    }

    const roleDistribution = [
      { name: "Students", count: studentsCount, fill: "#f58220" },
      { name: "Alumni / Mentors", count: mentorsCount, fill: "#4c2a54" },
      { name: "Officers", count: officersCount, fill: "#0ea5e9" },
      { name: "Admins", count: adminsCount, fill: "#10b981" },
    ];

    // Hydrate actor names for recent audits
    const actorIds = recentAudits
      .map((a) => a.actorId)
      .filter((id): id is mongoose.Types.ObjectId => Boolean(id));
    const actors = actorIds.length
      ? await User.find({ _id: { $in: actorIds } }).select("name email").lean()
      : [];
    const actorMap = new Map(actors.map((u) => [String(u._id), u.name || u.email]));

    return {
      success: true as const,
      admin: {
        id: ctx.adminId,
        name: ctx.adminName,
        email: ctx.adminEmail,
      },
      metrics: {
        totalActiveUsers,
        suspendedUsersCount,
        studentsCount,
        mentorsCount,
        officersCount,
        adminsCount,
        totalInstitutions,
        activeInstitutions,
        activeMentorships,
        terminatedMentorships,
        completedMentorships,
        pendingVerifications,
        verifiedVerifications,
        totalSessions,
      },
      roleDistribution,
      growthSeries,
      institutions: institutionsList.map((inst) => ({
        id: String(inst._id),
        name: inst.name,
        code: inst.code,
        domain: inst.domain || "",
        status: inst.status,
      })),
      recentAudits: recentAudits.map((log) => ({
        id: String(log._id),
        action: log.action,
        resource: log.resource,
        resourceId: log.resourceId || "",
        actorName: log.actorId ? actorMap.get(String(log.actorId)) || "System" : "System",
        actorRole: log.actorRole || "system",
        institutionId: log.institutionId || "INST-001",
        timestamp: log.timestamp ? log.timestamp.toISOString() : new Date().toISOString(),
      })),
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Admin overview load error:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to load admin overview.",
    };
  }
}

// ============================================================================
// 2. USER & ROLE MANAGEMENT
// ============================================================================

export async function getAdminUsers(input?: {
  search?: string;
  role?: string;
  institutionId?: string;
  status?: "all" | "active" | "suspended";
  page?: number;
  limit?: number;
}) {
  try {
    await getAdminContext();

    const page = Math.max(1, input?.page || 1);
    const limit = Math.min(50, Math.max(5, input?.limit || 20));
    const skip = (page - 1) * limit;

    const query: Record<string, unknown> = {};

    if (input?.status === "suspended") {
      query.isDeleted = true;
    } else if (input?.status === "active") {
      query.isDeleted = { $ne: true };
    }

    if (input?.role && input.role !== "all") {
      query.role = input.role;
    }

    if (input?.institutionId && input.institutionId !== "all") {
      query.institutionId = input.institutionId;
    }

    if (input?.search && input.search.trim()) {
      const escaped = input.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      query.$or = [{ name: regex }, { email: regex }, { designation: regex }];
    }

    const [users, totalCount, institutions] = await Promise.all([
      User.find(query)
        .select("name email role institutionId designation isVerified verificationStatus twoFactorEnabled isDeleted createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(query),
      Institution.find().select("code name").sort({ code: 1 }).lean(),
    ]);

    return {
      success: true as const,
      users: users.map((u) => ({
        id: String(u._id),
        name: u.name || u.email.split("@")[0],
        email: u.email,
        role: u.role,
        institutionId: u.institutionId || "INST-001",
        designation: u.designation || "",
        isVerified: Boolean(u.isVerified),
        verificationStatus: u.verificationStatus || "pending",
        twoFactorEnabled: Boolean(u.twoFactorEnabled),
        isDeleted: Boolean(u.isDeleted),
        createdAt: u.createdAt ? u.createdAt.toISOString() : new Date().toISOString(),
      })),
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      institutions: institutions.map((i) => ({ code: i.code, name: i.name })),
    };
  } catch (error) {
    console.error("Failed to fetch admin users:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to fetch users.",
    };
  }
}

const ProvisionUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["alumni_relations_officer", "administrator", "placement_officer"]),
  institutionId: z.string().trim().min(2, "Institution code is required").toUpperCase(),
  designation: z.string().trim().optional(),
});

export async function createAdminProvisionedUser(input: z.infer<typeof ProvisionUserSchema>) {
  try {
    const ctx = await getAdminContext();
    const parsed = ProvisionUserSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0]?.message || "Invalid input." };
    }

    const { name, email, password, role, institutionId, designation } = parsed.data;

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return { success: false as const, error: "An account with this email already exists." };
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email,
      password: hashedPassword,
      role,
      institutionId,
      designation:
        designation ||
        (role === "administrator"
          ? "Platform Administrator"
          : role === "placement_officer"
            ? "Placement Officer"
            : "Alumni Relations Officer"),
      isVerified: true,
      verificationStatus: "verified",
      twoFactorEnabled: false,
      isDeleted: false,
    });

    await AuditLog.create({
      institutionId,
      actorId: new mongoose.Types.ObjectId(ctx.adminId),
      actorRole: ctx.role,
      action: "ADMIN_USER_PROVISIONED",
      resource: "User",
      resourceId: String(created._id),
      details: { email, role, institutionId },
      timestamp: new Date(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin");

    return {
      success: true as const,
      message: `Account provisioned for ${email} (${role}).`,
      userId: String(created._id),
    };
  } catch (error) {
    console.error("Failed to provision user:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to create account.",
    };
  }
}

const UpdateUserSchema = z.object({
  userId: z.string().min(1),
  role: z
    .enum([
      "student",
      "alumni",
      "alumni_mentor",
      "alumni_relations_officer",
      "placement_officer",
      "administrator",
    ])
    .optional(),
  institutionId: z.string().trim().min(2).toUpperCase().optional(),
  isVerified: z.boolean().optional(),
  isDeleted: z.boolean().optional(),
  designation: z.string().trim().optional(),
});

export async function updateAdminUser(input: z.infer<typeof UpdateUserSchema>) {
  try {
    const ctx = await getAdminContext();
    const parsed = UpdateUserSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0]?.message || "Invalid update payload." };
    }

    const { userId, role, institutionId, isVerified, isDeleted, designation } = parsed.data;

    if (userId === ctx.adminId) {
      if (isDeleted === true) {
        return { success: false as const, error: "You cannot suspend your own administrator account." };
      }
      if (role && role !== "administrator") {
        return { success: false as const, error: "You cannot demote your own administrator role." };
      }
    }

    const target = await User.findById(userId);
    if (!target) {
      return { success: false as const, error: "User not found." };
    }

    const changes: Record<string, unknown> = {};
    if (role !== undefined && target.role !== role) {
      changes.previousRole = target.role;
      changes.newRole = role;
      target.role = role as UserRole;
    }
    if (institutionId !== undefined && target.institutionId !== institutionId) {
      changes.institutionId = institutionId;
      target.institutionId = institutionId;
    }
    if (isVerified !== undefined && target.isVerified !== isVerified) {
      changes.isVerified = isVerified;
      target.isVerified = isVerified;
      target.verificationStatus = isVerified ? "verified" : "pending";
    }
    if (isDeleted !== undefined && Boolean(target.isDeleted) !== isDeleted) {
      changes.isDeleted = isDeleted;
      target.isDeleted = isDeleted;
    }
    if (designation !== undefined) {
      target.designation = designation;
    }

    await target.save();

    await AuditLog.create({
      institutionId: target.institutionId || ctx.institutionId,
      actorId: new mongoose.Types.ObjectId(ctx.adminId),
      actorRole: ctx.role,
      action: isDeleted === true ? "ADMIN_USER_SUSPENDED" : isDeleted === false ? "ADMIN_USER_RESTORED" : "ADMIN_USER_UPDATED",
      resource: "User",
      resourceId: String(target._id),
      details: { targetEmail: target.email, ...changes },
      timestamp: new Date(),
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin");

    return { success: true as const, message: `Updated ${target.email}.` };
  } catch (error) {
    console.error("Failed to update user:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to update user.",
    };
  }
}

// ============================================================================
// 3. INSTITUTIONS & GOVERNANCE SETTINGS
// ============================================================================

export async function getAdminInstitutions() {
  try {
    await getAdminContext();

    const [institutions, userCountsAgg, mentorshipCountsAgg] = await Promise.all([
      Institution.find().sort({ createdAt: -1 }).lean(),
      User.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: "$institutionId", count: { $sum: 1 } } },
      ]),
      Mentorship.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$institutionId", count: { $sum: 1 } } },
      ]),
    ]);

    const userCountMap = new Map(userCountsAgg.map((x) => [String(x._id || "INST-001"), x.count]));
    const mentorshipCountMap = new Map(mentorshipCountsAgg.map((x) => [String(x._id || "INST-001"), x.count]));

    return {
      success: true as const,
      institutions: institutions.map((inst) => ({
        id: String(inst._id),
        name: inst.name,
        code: inst.code,
        domain: inst.domain || "",
        status: inst.status,
        officeLocation: inst.officeLocation || "Administration Hall, Suite 402",
        officeHours: inst.officeHours || "Mon–Fri, 9:00 AM – 5:00 PM",
        settings: {
          allowStudentScheduling: inst.settings?.allowStudentScheduling ?? true,
          requireAdminVerification: inst.settings?.requireAdminVerification ?? true,
          maxPendingRequestsPerStudent: inst.settings?.maxPendingRequestsPerStudent ?? 3,
          defaultMaxMentees: inst.settings?.defaultMaxMentees ?? 2,
        },
        userCount: userCountMap.get(inst.code) || 0,
        activeMentorshipsCount: mentorshipCountMap.get(inst.code) || 0,
        createdAt: inst.createdAt ? inst.createdAt.toISOString() : new Date().toISOString(),
      })),
    };
  } catch (error) {
    console.error("Failed to fetch institutions:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to load institutions.",
    };
  }
}

const InstitutionUpsertSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Institution name is required"),
  code: z
    .string()
    .trim()
    .min(2, "Institution code is required")
    .max(20)
    .toUpperCase(),
  domain: z.string().trim().toLowerCase().optional(),
  status: z.enum(["active", "inactive"]),
  officeLocation: z.string().trim().optional(),
  officeHours: z.string().trim().optional(),
  settings: z.object({
    allowStudentScheduling: z.boolean(),
    requireAdminVerification: z.boolean(),
    maxPendingRequestsPerStudent: z.number().int().min(1).max(20),
    defaultMaxMentees: z.number().int().min(1).max(50),
  }),
});

export async function upsertInstitution(input: z.infer<typeof InstitutionUpsertSchema>) {
  try {
    const ctx = await getAdminContext();
    const parsed = InstitutionUpsertSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0]?.message || "Invalid institution details." };
    }

    const data = parsed.data;
    let saved;

    if (data.id) {
      saved = await Institution.findByIdAndUpdate(
        data.id,
        {
          $set: {
            name: data.name,
            code: data.code,
            domain: data.domain || undefined,
            status: data.status,
            officeLocation: data.officeLocation || "Administration Hall, Suite 402",
            officeHours: data.officeHours || "Mon–Fri, 9:00 AM – 5:00 PM",
            settings: data.settings,
          },
        },
        { new: true }
      );
      if (!saved) {
        return { success: false as const, error: "Institution not found." };
      }
    } else {
      const existing = await Institution.findOne({ code: data.code }).lean();
      if (existing) {
        return { success: false as const, error: `Institution code ${data.code} already exists.` };
      }
      saved = await Institution.create({
        name: data.name,
        code: data.code,
        domain: data.domain || undefined,
        status: data.status,
        officeLocation: data.officeLocation || "Administration Hall, Suite 402",
        officeHours: data.officeHours || "Mon–Fri, 9:00 AM – 5:00 PM",
        settings: data.settings,
      });
    }

    // Keep ProgrammeConfiguration in sync for this institution
    await ProgrammeConfiguration.findOneAndUpdate(
      { institutionId: data.code },
      {
        $set: {
          institutionId: data.code,
          allowStudentScheduling: data.settings.allowStudentScheduling,
          requireAdminVerification: data.settings.requireAdminVerification,
          maxPendingRequestsPerStudent: data.settings.maxPendingRequestsPerStudent,
          defaultMaxMentees: data.settings.defaultMaxMentees,
          updatedBy: new mongoose.Types.ObjectId(ctx.adminId),
        },
      },
      { upsert: true }
    );

    await AuditLog.create({
      institutionId: data.code,
      actorId: new mongoose.Types.ObjectId(ctx.adminId),
      actorRole: ctx.role,
      action: data.id ? "ADMIN_INSTITUTION_UPDATED" : "ADMIN_INSTITUTION_CREATED",
      resource: "Institution",
      resourceId: String(saved._id),
      details: { code: data.code, name: data.name, status: data.status },
      timestamp: new Date(),
    });

    revalidatePath("/admin/institutions");
    revalidatePath("/admin");

    return {
      success: true as const,
      message: data.id ? `Updated ${data.name}.` : `Created institution ${data.name} (${data.code}).`,
    };
  } catch (error) {
    console.error("Failed to save institution:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to save institution.",
    };
  }
}

// ============================================================================
// 4. SYSTEM AUDIT LOGS (Platform-Wide)
// ============================================================================

export async function getAdminAuditLogs(input?: {
  search?: string;
  action?: string;
  institutionId?: string;
  page?: number;
  limit?: number;
}) {
  try {
    await getAdminContext();

    const page = Math.max(1, input?.page || 1);
    const limit = Math.min(100, Math.max(10, input?.limit || 30));
    const skip = (page - 1) * limit;

    const query: Record<string, unknown> = {};
    if (input?.action && input.action !== "all") {
      query.action = input.action;
    }
    if (input?.institutionId && input.institutionId !== "all") {
      query.institutionId = input.institutionId;
    }
    if (input?.search && input.search.trim()) {
      const escaped = input.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      query.$or = [{ action: regex }, { resource: regex }, { resourceId: regex }];
    }

    const [logs, totalCount, distinctActions, institutions] = await Promise.all([
      AuditLog.find(query).sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(query),
      AuditLog.distinct("action"),
      Institution.find().select("code name").sort({ code: 1 }).lean(),
    ]);

    const actorIds = logs
      .map((l) => l.actorId)
      .filter((id): id is mongoose.Types.ObjectId => Boolean(id));
    const actors = actorIds.length
      ? await User.find({ _id: { $in: actorIds } }).select("name email").lean()
      : [];
    const actorMap = new Map(actors.map((u) => [String(u._id), { name: u.name || u.email, email: u.email }]));

    return {
      success: true as const,
      logs: logs.map((log) => {
        const actor = log.actorId ? actorMap.get(String(log.actorId)) : undefined;
        return {
          id: String(log._id),
          action: log.action,
          resource: log.resource,
          resourceId: log.resourceId || "",
          actorName: actor?.name || "System",
          actorEmail: actor?.email || "",
          actorRole: log.actorRole || "system",
          institutionId: log.institutionId || "INST-001",
          details: log.details || {},
          timestamp: log.timestamp ? log.timestamp.toISOString() : new Date().toISOString(),
        };
      }),
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      actions: distinctActions.sort(),
      institutions: institutions.map((i) => ({ code: i.code, name: i.name })),
    };
  } catch (error) {
    console.error("Failed to load audit logs:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to load audit logs.",
    };
  }
}

// ============================================================================
// 5. ADMIN PROFILE & SECURITY
// ============================================================================

export async function getAdminProfileData() {
  try {
    const ctx = await getAdminContext();

    const [user, recentActions, totalUsersManaged, totalInstitutions] = await Promise.all([
      User.findById(ctx.adminId).lean(),
      AuditLog.find({ actorId: new mongoose.Types.ObjectId(ctx.adminId) })
        .sort({ timestamp: -1 })
        .limit(12)
        .lean(),
      User.countDocuments({ isDeleted: { $ne: true } }),
      Institution.countDocuments(),
    ]);

    if (!user) {
      return { success: false as const, error: "Administrator record not found." };
    }

    return {
      success: true as const,
      admin: {
        id: ctx.adminId,
        name: user.name || "Platform Administrator",
        email: user.email,
        role: user.role,
        designation: user.designation || "Platform Administrator",
        avatarUrl: user.avatarUrl || "",
        institutionId: user.institutionId || "INST-001",
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
        createdAt: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
        stats: {
          totalUsersManaged,
          totalInstitutions,
          actionsLogged: recentActions.length,
        },
      },
      recentActions: recentActions.map((log) => ({
        id: String(log._id),
        action: log.action,
        resource: log.resource,
        resourceId: log.resourceId || "",
        timestamp: log.timestamp ? log.timestamp.toISOString() : new Date().toISOString(),
      })),
    };
  } catch (error) {
    console.error("Failed to load admin profile:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to load profile.",
    };
  }
}

export async function updateAdminProfile(input: { name: string; designation?: string }) {
  try {
    const ctx = await getAdminContext();
    const name = input.name.trim();
    if (name.length < 2) {
      return { success: false as const, error: "Name must be at least 2 characters." };
    }

    await User.findByIdAndUpdate(ctx.adminId, {
      $set: {
        name,
        designation: input.designation?.trim() || "Platform Administrator",
      },
    });

    await AuditLog.create({
      institutionId: ctx.institutionId,
      actorId: new mongoose.Types.ObjectId(ctx.adminId),
      actorRole: ctx.role,
      action: "ADMIN_PROFILE_UPDATED",
      resource: "User",
      resourceId: ctx.adminId,
      timestamp: new Date(),
    });

    revalidatePath("/admin/profile");
    revalidatePath("/admin");

    return { success: true as const, message: "Profile updated successfully." };
  } catch (error) {
    console.error("Failed to update admin profile:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to update profile.",
    };
  }
}

export async function updateAdminPassword(input: { currentPassword: string; newPassword: string }) {
  try {
    const ctx = await getAdminContext();
    if (!input.newPassword || input.newPassword.length < 8) {
      return { success: false as const, error: "New password must be at least 8 characters." };
    }

    const user = await User.findById(ctx.adminId);
    if (!user || !user.password) {
      return { success: false as const, error: "User record not found." };
    }

    const valid = await bcrypt.compare(input.currentPassword, user.password);
    if (!valid) {
      return { success: false as const, error: "Current password is incorrect." };
    }

    user.password = await bcrypt.hash(input.newPassword, 10);
    await user.save();

    await AuditLog.create({
      institutionId: ctx.institutionId,
      actorId: new mongoose.Types.ObjectId(ctx.adminId),
      actorRole: ctx.role,
      action: "ADMIN_PASSWORD_CHANGED",
      resource: "User",
      resourceId: ctx.adminId,
      timestamp: new Date(),
    });

    return { success: true as const, message: "Password updated successfully." };
  } catch (error) {
    console.error("Failed to update password:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to update password.",
    };
  }
}
