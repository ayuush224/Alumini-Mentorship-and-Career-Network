import React from "react";
import { redirect } from "next/navigation";
import { verifySessionUser } from "@/lib/dal";
import { getOfficerBroadcastsForRecipient } from "@/actions/governance";
import { isMentorRole } from "@/lib/token-verify";
import { connectDB } from "@/lib/db";
import { Mentorship } from "@/lib/models/Mentorship";
import { Message } from "@/lib/models/Communication";
import { StudentProfile } from "@/lib/models/User";
import {
  MentorChatWorkspace,
  MenteeConversationItem,
} from "./_components/mentor-chat-workspace";
import type { ChatMessageItem } from "@/actions/chat";


export const metadata = {
  title: "Mentor Communications | Alma",
  description: "Real-time bilateral messaging with verified student mentees.",
};

interface MentorChatPageProps {
  searchParams?: Promise<{
    menteeId?: string;
    mentorshipId?: string;
    studentId?: string;
  }>;
}

export default async function MentorChatPage(props: MentorChatPageProps) {
  const session = await verifySessionUser();
  if (!session || !isMentorRole(session.role)) {
    redirect("/api/v1/auth/clear-session?next=%2Fmentor%2Fchat");
  }

  await connectDB();

  const resolvedParams = props.searchParams ? await props.searchParams : undefined;
  const initialMenteeId = resolvedParams?.menteeId || resolvedParams?.studentId;
  const initialMentorshipId = resolvedParams?.mentorshipId;

  const mentorId = session.userId;
  let mentees: MenteeConversationItem[] = [];
  let initialSelectedMessages: ChatMessageItem[] | undefined;
  let initialSelectedMessagesMentorshipId: string | undefined;

  try {
    {
      {

        // Query active mentorships for this mentor
        const activeMentorships = await Mentorship.find({
          mentorId,
          status: "active",
          isDeleted: { $ne: true },
        })
          .populate("studentId")
          .lean();

        // Batch fetch all student profiles for chat roster in 1 query
        const studentUserIds = activeMentorships
          .map((m) => {
            const studentUser = (m.studentId as unknown as Record<string, unknown>) || {};
            return studentUser._id ? String(studentUser._id) : null;
          })
          .filter(Boolean) as string[];

        const studentProfiles =
          studentUserIds.length > 0
            ? await StudentProfile.find({ userId: { $in: studentUserIds } }).lean()
            : [];
        const profileMap = new Map(studentProfiles.map((p) => [String(p.userId), p]));

        // Batch fetch last message preview across all active mentorships in 1 aggregation (avoids N+1)
        const mentorshipObjectIds = activeMentorships.map((m) => m._id);
        const latestMessages =
          mentorshipObjectIds.length > 0
            ? await Message.aggregate<{
                _id: unknown;
                content?: string;
                fileUrl?: string;
                isDeleted?: boolean;
                createdAt: Date;
              }>([
                { $match: { mentorshipId: { $in: mentorshipObjectIds } } },
                { $sort: { createdAt: -1 } },
                {
                  $group: {
                    _id: "$mentorshipId",
                    content: { $first: "$content" },
                    fileUrl: { $first: "$fileUrl" },
                    isDeleted: { $first: "$isDeleted" },
                    createdAt: { $first: "$createdAt" },
                  },
                },
              ])
            : [];
        const lastMsgMap = new Map(latestMessages.map((msg) => [String(msg._id), msg]));

        mentees = activeMentorships.map((m) => {
          const studentUser = (m.studentId as unknown as Record<string, unknown>) || {};
          const studentUserId = studentUser._id ? String(studentUser._id) : "";

          let avatarUrl: string | undefined;
          let major = "Undergraduate Student";

          if (studentUserId) {
            const sp = profileMap.get(studentUserId);
            if (sp) {
              avatarUrl = sp.avatarUrl;
              major = sp.major || major;
            } else {
              const embeddedSp = (studentUser.studentProfile || {}) as Record<string, unknown>;
              avatarUrl = embeddedSp.avatarUrl as string | undefined;
              major = (embeddedSp.major as string) || major;
            }
          }

          const lastMsg = lastMsgMap.get(String(m._id));

          let lastMessageTime: string | undefined;
          if (lastMsg) {
            lastMessageTime = new Date(lastMsg.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            });
          }

          return {
            mentorshipId: String(m._id),
            studentId: studentUserId,
            name: (studentUser.name as string) || "Student Mentee",
            major,
            avatarUrl,
            lastMessage: lastMsg?.isDeleted
              ? "🚫 This message was deleted"
              : lastMsg?.content
              ? lastMsg.content
              : lastMsg?.fileUrl
              ? "📎 Sent an attachment"
              : "Conversation active",
            lastMessageTime,
          };
        });
      }
    }
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err) {
      throw err;
    }
    console.error("Error loading mentor chat:", err);
  }

  if (!mentorId) {
    redirect("/api/v1/auth/clear-session?next=%2Fmentor%2Fchat");
  }

  const initialTargetMentee =
    (initialMentorshipId
      ? mentees.find((m) => m.mentorshipId === initialMentorshipId)
      : undefined) ||
    (initialMenteeId
      ? mentees.find((m) => m.studentId === initialMenteeId)
      : undefined) ||
    mentees[0];

  const [officerBroadcastsRes, rawInitialMessages] = await Promise.all([
    getOfficerBroadcastsForRecipient(),
    initialTargetMentee
      ? Message.find({ mentorshipId: initialTargetMentee.mentorshipId })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  if (initialTargetMentee && Array.isArray(rawInitialMessages)) {
    initialSelectedMessagesMentorshipId = initialTargetMentee.mentorshipId;
    initialSelectedMessages = rawInitialMessages.reverse().map((msg) => ({
      id: String(msg._id),
      mentorshipId: String(msg.mentorshipId),
      senderId: String(msg.senderId),
      senderRole: msg.senderRole as "student" | "mentor",
      content: msg.isDeleted ? "" : msg.content || "",
      fileUrl: msg.isDeleted ? undefined : msg.fileUrl || undefined,
      fileName: msg.isDeleted ? undefined : msg.fileName || undefined,
      fileType: msg.isDeleted ? undefined : msg.fileType || undefined,
      fileSize: msg.isDeleted ? undefined : msg.fileSize || undefined,
      createdAt: msg.createdAt
        ? new Date(msg.createdAt).toISOString()
        : new Date().toISOString(),
      isEdited: Boolean(msg.isEdited),
      editedAt: msg.editedAt ? new Date(msg.editedAt).toISOString() : undefined,
      isDeleted: Boolean(msg.isDeleted),
      deletedAt: msg.deletedAt ? new Date(msg.deletedAt).toISOString() : undefined,
    }));
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <MentorChatWorkspace
        initialMentees={mentees}
        currentUserId={mentorId}
        initialSelectedMentorshipId={initialMentorshipId}
        initialSelectedStudentId={initialMenteeId}
        initialSelectedMessages={initialSelectedMessages}
        initialSelectedMessagesMentorshipId={initialSelectedMessagesMentorshipId}
        initialOfficerBroadcasts={officerBroadcastsRes.broadcasts}
      />
    </div>
  );
}
