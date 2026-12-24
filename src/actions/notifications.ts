"use server";

import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { verifySessionUser } from "@/lib/dal";
import { MAX_MENTORS_PER_STUDENT } from "@/lib/config";
import { isMentorRole, isStudentRole } from "@/lib/token-verify";
import { getOfficerBroadcastsForRecipient } from "@/actions/governance";
import {
  Mentorship,
  MentorshipRequest,
  Session,
} from "@/lib/models/Mentorship";
import { MentorSession } from "@/lib/models/MentorSession";
import { JobPost, JobReferralRequest } from "@/lib/models/JobPost";
import { Action } from "@/lib/models/Tasks";
import { isSessionUpcoming, parseSessionInterval } from "@/lib/utils/session-time";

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
    const session = await verifySessionUser();
    if (!session) {
      return { success: false, items: [] };
    }

    const userId = session.userId;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return { success: false, items: [] };
    }

    await connectDB();

    const now = new Date();
    const sessionDateFloor = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const items: NavNotificationItem[] = [];
    const broadcastsRes = await getOfficerBroadcastsForRecipient().catch(() => ({
      success: false,
      broadcasts: [],
    }));
    const officeNoticeHref = isMentorRole(session.role)
      ? "/mentor/dashboard"
      : "/student/dashboard";

    for (const notice of broadcastsRes.broadcasts || []) {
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
      const [pendingReqs, upcomingRaw, upcomingMentorSessions, postedJobs] = await Promise.all([
        MentorshipRequest.find({
          mentorId: userObjectId,
          status: "pending",
        })
          .populate("studentId", "name")
          .sort({ createdAt: -1 })
          .lean(),
        Session.find({
          mentorId: userObjectId,
          status: "scheduled",
          date: { $gte: sessionDateFloor },
        })
          .sort({ date: 1 })
          .lean(),
        MentorSession.find({
          mentorId: userObjectId,
          status: "scheduled",
          endTime: { $gte: now },
        })
          .sort({ startTime: 1 })
          .lean(),
        JobPost.find({
          postedById: userObjectId,
          status: "active",
          expiresAt: { $gt: now },
        })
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

      const seenSessionIds = new Set<string>();
      const seenLinkMinuteKeys = new Set<string>();

      for (const ms of upcomingMentorSessions) {
        const idStr = String(ms._id);
        const startDate = new Date(ms.startTime);
        if (Number.isNaN(startDate.getTime())) continue;

        seenSessionIds.add(idStr);
        if (ms.meetingLink) {
          seenLinkMinuteKeys.add(
            `${ms.meetingLink}::${Math.round(startDate.getTime() / 60_000)}`
          );
        }

        const timeLabel = startDate.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
        const dateLabel = startDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
        items.push({
          id: `sess:${idStr}`,
          kind: "session",
          title: ms.topic || "Mentorship session",
          detail: `${dateLabel} at ${timeLabel}`,
          href: "/mentor/dashboard?tab=sessions",
          timestamp: ms.createdAt
            ? new Date(ms.createdAt).toISOString()
            : new Date().toISOString(),
          unread: false,
        });
      }

      for (const s of upcomingRaw) {
        const idStr = String(s._id);
        if (seenSessionIds.has(idStr)) continue;

        const upcoming = isSessionUpcoming({
          status: s.status,
          date: s.date ? new Date(s.date).toISOString() : "",
          time: s.time,
          durationMinutes: s.durationMinutes,
        });
        if (!upcoming) continue;

        const { start: parsedStart } = parseSessionInterval(
          s.date,
          s.time,
          s.durationMinutes || 45
        );
        const key = `${s.location || ""}::${Math.round(parsedStart.getTime() / 60_000)}`;
        if (s.location && seenLinkMinuteKeys.has(key)) continue;

        seenSessionIds.add(idStr);
        if (s.location) seenLinkMinuteKeys.add(key);

        const dateLabel = s.date
          ? parsedStart.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "Upcoming";
        const timeLabel = parsedStart.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
        items.push({
          id: `sess:${idStr}`,
          kind: "session",
          title: s.title || "Mentorship session",
          detail: `${dateLabel} at ${timeLabel}`,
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
      const activeMentorships = await Mentorship.find({
        studentId: userObjectId,
        status: "active",
        isDeleted: { $ne: true },
      })
        .populate("mentorId", "name")
        .sort({ startDate: -1 })
        .limit(MAX_MENTORS_PER_STUDENT)
        .lean();

      const activeMentorObjectIds = activeMentorships
        .map((m) => {
          const mentor = m.mentorId as unknown as { _id?: unknown } | undefined;
          const rawId = mentor?._id ? String(mentor._id) : String(m.mentorId);
          return mongoose.Types.ObjectId.isValid(rawId)
            ? new mongoose.Types.ObjectId(rawId)
            : null;
        })
        .filter((id): id is mongoose.Types.ObjectId => id !== null);

      const [upcomingRaw, upcomingMentorSessions, mentorAssignedTasks] = await Promise.all([
        activeMentorObjectIds.length > 0
          ? Session.find({
              mentorId: { $in: activeMentorObjectIds },
              $or: [{ menteeId: userObjectId }, { isAllMentees: true }],
              status: "scheduled",
              date: { $gte: sessionDateFloor },
            })
              .sort({ date: 1 })
              .lean()
          : Promise.resolve([]),
        activeMentorObjectIds.length > 0
          ? MentorSession.find({
              mentorId: { $in: activeMentorObjectIds },
              menteeIds: userObjectId,
              status: "scheduled",
              endTime: { $gte: now },
            })
              .sort({ startTime: 1 })
              .lean()
          : Promise.resolve([]),
        Action.find({
          studentId: userObjectId,
          addedBy: "mentor",
          completed: false,
        })
          .sort({ createdAt: -1 })
          .lean(),
      ]);

      const seenSessionIds = new Set<string>();
      const seenLinkMinuteKeys = new Set<string>();

      for (const ms of upcomingMentorSessions) {
        const idStr = String(ms._id);
        const startDate = new Date(ms.startTime);
        if (Number.isNaN(startDate.getTime())) continue;

        seenSessionIds.add(idStr);
        if (ms.meetingLink) {
          seenLinkMinuteKeys.add(
            `${ms.meetingLink}::${Math.round(startDate.getTime() / 60_000)}`
          );
        }

        const timeLabel = startDate.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
        const dateLabel = startDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });

        items.push({
          id: `sess:${idStr}`,
          kind: "session",
          title: ms.topic || "Upcoming mentorship session",
          detail: `${dateLabel} at ${timeLabel}`,
          href: "/student/dashboard?tab=mentorship",
          timestamp: ms.createdAt
            ? new Date(ms.createdAt).toISOString()
            : new Date().toISOString(),
          unread: true,
        });
      }

      for (const s of upcomingRaw) {
        const idStr = String(s._id);
        if (seenSessionIds.has(idStr)) continue;

        const upcoming = isSessionUpcoming({
          status: s.status,
          date: s.date ? new Date(s.date).toISOString() : "",
          time: s.time,
          durationMinutes: s.durationMinutes,
        });
        if (!upcoming) continue;

        const { start: parsedStart } = parseSessionInterval(
          s.date,
          s.time,
          s.durationMinutes || 45
        );
        const key = `${s.location || ""}::${Math.round(parsedStart.getTime() / 60_000)}`;
        if (s.location && seenLinkMinuteKeys.has(key)) continue;

        seenSessionIds.add(idStr);
        if (s.location) seenLinkMinuteKeys.add(key);

        const dateLabel = s.date
          ? parsedStart.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "Upcoming";
        const timeLabel = parsedStart.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });

        items.push({
          id: `sess:${idStr}`,
          kind: "session",
          title: s.title || "Upcoming mentorship session",
          detail: `${dateLabel} at ${timeLabel}`,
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

      for (const pairing of activeMentorships) {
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
      items,
    };
  } catch (err) {
    console.error("getNavNotificationsAction error:", err);
    return { success: false, items: [] };
  }
}
