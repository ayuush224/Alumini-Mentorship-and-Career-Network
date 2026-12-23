"use server";

import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { verifySessionUser } from "@/lib/dal";
import { isMentorRole, isStudentRole } from "@/lib/token-verify";
import { getOfficerBroadcastsForRecipient } from "@/actions/governance";
import {
  Mentorship,
  MentorshipRequest,
  Session,
} from "@/lib/models/Mentorship";
import { JobPost, JobReferralRequest } from "@/lib/models/JobPost";
import { Action } from "@/lib/models/Tasks";
import { isSessionUpcoming } from "@/lib/utils/session-time";

export type NavNotificationKind =
  | "request"
  | "session"
  | "task"
  | "referral"
  | "announcement";

export interface NavNotificationItem {
  id: string;
  kind: NavNotificationKind;
  title: string;
  detail: string;
  href: string;
  timestamp: string;
  unread: boolean;
  fullContent?: string;
  authorName?: string;
  priority?: string;
  broadcastId?: string;
}

export interface NavNotificationsResponse {
  success: boolean;
  items: NavNotificationItem[];
}

export async function getNavNotificationsAction(): Promise<NavNotificationsResponse> {
  try {
    await connectDB();
    const session = await verifySessionUser();
    if (!session) {
      return { success: false, items: [] };
    }

    const userId = session.userId;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return { success: false, items: [] };
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const items: NavNotificationItem[] = [];
    const broadcastsRes = await getOfficerBroadcastsForRecipient().catch(() => ({
      success: false,
      broadcasts: [],
    }));
    const officeNoticeHref = isMentorRole(session.role)
      ? "/mentor/dashboard"
      : "/student/dashboard";

    for (const notice of (broadcastsRes.broadcasts || []).slice(0, 8)) {
      const isUnread = notice.isRead === false;
      const authorLabel = notice.authorName?.trim() || "Alumni Office";
      items.push({
        id: `notice:${notice.id}`,
        kind: "announcement",
        title: notice.title,
        detail: notice.content.trim().slice(0, 95) || `From ${authorLabel}`,
        href: officeNoticeHref,
        timestamp: notice.createdAt,
        unread: isUnread,
        fullContent: notice.content,
        authorName: authorLabel,
        priority: notice.priority,
        broadcastId: notice.id,
      });
    }

    if (isMentorRole(session.role)) {
      const [pendingReqs, upcomingRaw, postedJobs] = await Promise.all([
        MentorshipRequest.find({
          mentorId: userObjectId,
          status: "pending",
        })
          .populate("studentId", "name")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
        Session.find({
          mentorId: userObjectId,
          status: "scheduled",
        })
          .sort({ date: 1 })
          .limit(8)
          .lean(),
        JobPost.find({ mentorId: userObjectId, isActive: true })
          .select("_id title company")
          .lean(),
      ]);

      for (const req of pendingReqs) {
        const studentName =
          ((req.studentId as unknown as { name?: string })?.name || "Student").trim();
        items.push({
          id: `req:${String(req._id)}`,
          kind: "request",
          title: `Intro request from ${studentName}`,
          detail: req.message?.trim()
            ? req.message.trim().slice(0, 80)
            : "Awaiting your response",
          href: "/mentor/dashboard?tab=requests",
          timestamp: req.createdAt
            ? new Date(req.createdAt).toISOString()
            : new Date().toISOString(),
          unread: true,
        });
      }

      const nextSessions = upcomingRaw
        .filter((s) =>
          isSessionUpcoming({
            status: s.status,
            date: s.date ? new Date(s.date).toISOString() : "",
            time: s.time,
            durationMinutes: s.durationMinutes,
          })
        )
        .slice(0, 3);

      for (const s of nextSessions) {
        const dateLabel = s.date
          ? new Date(s.date).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "Upcoming";
        items.push({
          id: `sess:${String(s._id)}`,
          kind: "session",
          title: s.title || "Mentorship session",
          detail: `${dateLabel} at ${s.time}`,
          href: "/mentor/dashboard?tab=sessions",
          timestamp: s.createdAt
            ? new Date(s.createdAt).toISOString()
            : new Date().toISOString(),
          unread: false,
        });
      }

      if (postedJobs.length > 0) {
        const jobTitleMap = new Map(
          postedJobs.map((j) => [String(j._id), `${j.title} · ${j.company}`])
        );
        const pendingReferrals = await JobReferralRequest.find({
          jobPostId: { $in: postedJobs.map((j) => j._id) },
          status: "pending",
        })
          .sort({ createdAt: -1 })
          .limit(4)
          .lean();

        for (const refReq of pendingReferrals) {
          items.push({
            id: `ref:${String(refReq._id)}`,
            kind: "referral",
            title: "Pending referral request",
            detail: jobTitleMap.get(String(refReq.jobPostId)) || "Job opportunity",
            href: "/mentor/jobs",
            timestamp: refReq.createdAt
              ? new Date(refReq.createdAt).toISOString()
              : new Date().toISOString(),
            unread: true,
          });
        }
      }
    } else if (isStudentRole(session.role)) {
      const [activeMentorships, upcomingRaw, mentorAssignedTasks] = await Promise.all([
        Mentorship.find({
          studentId: userObjectId,
          status: "active",
          isDeleted: { $ne: true },
        })
          .populate("mentorId", "name")
          .sort({ startDate: -1 })
          .limit(4)
          .lean(),
        Session.find({
          $or: [{ menteeId: userObjectId }, { isAllMentees: true }],
          status: "scheduled",
        })
          .sort({ date: 1 })
          .limit(8)
          .lean(),
        Action.find({
          assignedToId: userObjectId,
          addedBy: "mentor",
          completed: false,
        })
          .sort({ createdAt: -1 })
          .limit(4)
          .lean(),
      ]);

      const activeMentorIds = new Set(
        activeMentorships.map((m) => {
          const mentor = m.mentorId as unknown as { _id?: unknown } | undefined;
          return mentor?._id ? String(mentor._id) : String(m.mentorId);
        })
      );

      for (const s of upcomingRaw) {
        if (!activeMentorIds.has(String(s.mentorId))) continue;
        const upcoming = isSessionUpcoming({
          status: s.status,
          date: s.date ? new Date(s.date).toISOString() : "",
          time: s.time,
          durationMinutes: s.durationMinutes,
        });
        if (!upcoming) continue;

        const dateLabel = s.date
          ? new Date(s.date).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "Upcoming";

        items.push({
          id: `sess:${String(s._id)}`,
          kind: "session",
          title: s.title || "Upcoming mentorship session",
          detail: `${dateLabel} at ${s.time}`,
          href: "/student/dashboard?tab=mentorship",
          timestamp: s.createdAt
            ? new Date(s.createdAt).toISOString()
            : new Date().toISOString(),
          unread: true,
        });
      }

      for (const task of mentorAssignedTasks) {
        items.push({
          id: `task:${String(task._id)}`,
          kind: "task",
          title: task.title,
          detail: "New milestone assigned by your mentor",
          href: "/student/dashboard",
          timestamp: task.createdAt
            ? new Date(task.createdAt).toISOString()
            : new Date().toISOString(),
          unread: true,
        });
      }

      for (const pairing of activeMentorships.slice(0, 2)) {
        const mentorName =
          ((pairing.mentorId as unknown as { name?: string })?.name || "Alumni Mentor").trim();
        items.push({
          id: `pairing:${String(pairing._id)}`,
          kind: "request",
          title: `Paired with ${mentorName}`,
          detail: "Open My Mentorship to manage sessions and notes",
          href: "/student/dashboard?tab=mentorship",
          timestamp: pairing.startDate
            ? new Date(pairing.startDate).toISOString()
            : new Date().toISOString(),
          unread: false,
        });
      }
    }

    items.sort((a, b) => {
      if (a.unread !== b.unread) return a.unread ? -1 : 1;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });

    return {
      success: true,
      items: items.slice(0, 16),
    };
  } catch (err) {
    console.error("getNavNotificationsAction error:", err);
    return { success: false, items: [] };
  }
}
