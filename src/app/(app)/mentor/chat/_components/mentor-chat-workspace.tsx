"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  MessageSquare,
  ShieldCheck,
  Send,
  ArrowRight,
  Wifi,
  WifiOff,
  Search,
  CheckCircle2,
  Paperclip,
  FileText,
  Download,
  ExternalLink,
  X,
  Crop,
  ArrowUp,
  Volume2,
} from "lucide-react";
import { MentorBroadcastFeed } from "./mentor-broadcast-feed";
import {
  sendMessageAction,
  fetchMessagesAction,
  uploadChatAttachmentAction,
  ChatMessageItem,
} from "@/actions/chat";
import { getPusherClient } from "@/lib/pusher-client";
import {
  getAttachmentDownloadUrl,
  getAttachmentViewUrl,
  getFileTypeInfo,
  formatAttachmentBytes,
  isImageFile,
} from "@/lib/chat-attachments";
import { compressChatImageFile } from "@/lib/client-image-compression";
import { ChatImageCropModal } from "@/components/shared/chat-image-crop-modal";

export interface MenteeConversationItem {
  mentorshipId: string;
  studentId: string;
  name: string;
  major: string;
  avatarUrl?: string;
  lastMessage?: string;
  lastMessageTime?: string;
}

interface MentorChatWorkspaceProps {
  initialMentees: MenteeConversationItem[];
  currentUserId: string;
  initialSelectedMentorshipId?: string;
  initialSelectedStudentId?: string;
}

export function MentorChatWorkspace({
  initialMentees,
  currentUserId,
  initialSelectedMentorshipId,
  initialSelectedStudentId,
}: MentorChatWorkspaceProps) {
  const [selectedMentee, setSelectedMentee] = useState<MenteeConversationItem | null>(() => {
    if (initialSelectedMentorshipId) {
      const match = initialMentees.find((m) => m.mentorshipId === initialSelectedMentorshipId);
      if (match) return match;
    }
    if (initialSelectedStudentId) {
      const match = initialMentees.find((m) => m.studentId === initialSelectedStudentId);
      if (match) return match;
    }
    return initialMentees[0] || null;
  });

  // Keep selected mentee in sync if URL query params change
  useEffect(() => {
    if (initialSelectedMentorshipId) {
      const match = initialMentees.find((m) => m.mentorshipId === initialSelectedMentorshipId);
      if (match) {
        setSelectedMentee(match);
        return;
      }
    }
    if (initialSelectedStudentId) {
      const match = initialMentees.find((m) => m.studentId === initialSelectedStudentId);
      if (match) {
        setSelectedMentee(match);
        return;
      }
    }
  }, [initialSelectedMentorshipId, initialSelectedStudentId, initialMentees]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isBroadcastMode, setIsBroadcastMode] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  const [pendingAttachment, setPendingAttachment] = useState<{
    file: File;
    previewUrl?: string;
    isImage: boolean;
  } | null>(null);
  const [showCropModal, setShowCropModal] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore saved draft from localStorage when switching mentees
  useEffect(() => {
    if (typeof window !== "undefined" && selectedMentee?.mentorshipId) {
      try {
        const saved = localStorage.getItem(`alma_chat_draft_${selectedMentee.mentorshipId}`);
        setInputValue(saved || "");
      } catch {
        // Ignore localStorage read errors
      }
    }
  }, [selectedMentee?.mentorshipId]);

  const handleInputChange = (val: string) => {
    setInputValue(val);
    if (typeof window !== "undefined" && selectedMentee?.mentorshipId) {
      try {
        const key = `alma_chat_draft_${selectedMentee.mentorshipId}`;
        if (val.trim()) {
          localStorage.setItem(key, val);
        } else {
          localStorage.removeItem(key);
        }
      } catch {
        // Ignore quota
      }
    }
  };

  // Auto-scroll to bottom of message thread
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load message history when selectedMentee changes
  useEffect(() => {
    if (!selectedMentee) return;

    let isMounted = true;
    setIsLoadingMessages(true);
    setPendingAttachment(null);

    fetchMessagesAction(selectedMentee.mentorshipId)
      .then((res) => {
        if (isMounted && res.success && res.messages) {
          setMessages(res.messages);
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingMessages(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedMentee?.mentorshipId]);

  // =========================================================================
  // PUSHER REAL-TIME WEBSOCKET SUBSCRIPTION & MEMORY LEAK CLEANUP
  // =========================================================================
  useEffect(() => {
    if (!selectedMentee) return;

    const mentorshipId = selectedMentee.mentorshipId;
    const channelName = `private-chat-${mentorshipId}`;
    const pusher = getPusherClient();

    if (!pusher) {
      setIsConnected(false);
      return;
    }

    // Subscribe to private channel
    const channel = pusher.subscribe(channelName);

    channel.bind("pusher:subscription_succeeded", () => {
      setIsConnected(true);
    });

    channel.bind("pusher:subscription_error", () => {
      setIsConnected(false);
    });

    // Listen for new-message broadcast
    channel.bind("new-message", (incoming: ChatMessageItem) => {
      setMessages((prev) => {
        // Prevent duplicate append if message was optimistically added
        if (prev.some((m) => m.id === incoming.id)) {
          return prev;
        }
        return [...prev, incoming];
      });
    });

    // MEMORY LEAK PREVENTION: Cleanup subscription on unmount or mentorshipId switch
    return () => {
      channel.unbind_all();
      pusher.unsubscribe(channelName);
      setIsConnected(false);
    };
  }, [selectedMentee?.mentorshipId]);

  // =========================================================================
  // AUTO-SYNC POLLING FALLBACK (Ensures instant sync when websocket is offline)
  // =========================================================================
  useEffect(() => {
    if (!selectedMentee) return;
    const mentorshipId = selectedMentee.mentorshipId;
    let isMounted = true;
    const pollInterval = isConnected ? 12000 : 3500;

    const interval = setInterval(() => {
      fetchMessagesAction(mentorshipId)
        .then((res) => {
          if (isMounted && res.success && res.messages) {
            const incomingMessages = res.messages;
            setMessages((prev) => {
              if (
                incomingMessages.length !== prev.length ||
                incomingMessages[incomingMessages.length - 1]?.id !== prev[prev.length - 1]?.id ||
                Boolean(incomingMessages[incomingMessages.length - 1]?.fileUrl) !== Boolean(prev[prev.length - 1]?.fileUrl)
              ) {
                return incomingMessages;
              }
              return prev;
            });
          }
        })
        .catch(() => {});
    }, pollInterval);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [selectedMentee?.mentorshipId, isConnected]);

  // =========================================================================
  // FILE ATTACHMENT SELECTION (Local first, upload on send)
  // =========================================================================
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedMentee) return;

    e.target.value = "";

    if (file.size > 10 * 1024 * 1024) {
      alert("File size exceeds 10MB limit.");
      return;
    }

    const isImage = file.type.startsWith("image/");
    const previewUrl = isImage ? URL.createObjectURL(file) : undefined;

    setPendingAttachment({
      file,
      previewUrl,
      isImage,
    });
  };

  const handleApplyCrop = (croppedFile: File, previewUrl: string) => {
    setPendingAttachment({
      file: croppedFile,
      previewUrl,
      isImage: true,
    });
  };

  // =========================================================================
  // OPTIMISTIC MESSAGE TRANSMISSION + WHATSAPP-STYLE UPLOAD
  // =========================================================================
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedMentee || isSending) return;

    const content = inputValue.trim();
    const attachment = pendingAttachment;

    if (!content && !attachment) return;

    const tempId = `temp-${Date.now()}`;
    const mentorshipId = selectedMentee.mentorshipId;

    // 1. Instant Optimistic UI Update (Shows local preview immediately)
    const optimisticMessage: ChatMessageItem = {
      id: tempId,
      mentorshipId,
      senderId: currentUserId,
      senderRole: "mentor",
      content,
      fileUrl: attachment?.previewUrl,
      fileName: attachment?.file.name,
      fileType: attachment?.file.type,
      fileSize: attachment?.file.size,
      createdAt: new Date().toISOString(),
      isUploading: Boolean(attachment),
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setInputValue("");
    if (typeof window !== "undefined" && selectedMentee?.mentorshipId) {
      try {
        localStorage.removeItem(`alma_chat_draft_mentor_${selectedMentee.mentorshipId}`);
      } catch {}
    }
    setPendingAttachment(null);
    setIsSending(true);

    try {
      let uploadedAttachmentData = undefined;

      // 2. Upload to Cloudinary when Mentor clicks Send
      if (attachment) {
        // Automatically compress image client-side if oversized to prevent 413 / Next.js payload crashes
        const fileToUpload = attachment.isImage
          ? await compressChatImageFile(attachment.file)
          : attachment.file;

        const formData = new FormData();
        formData.append("file", fileToUpload);
        const uploadRes = await uploadChatAttachmentAction(mentorshipId, formData);

        if (!uploadRes.success || !uploadRes.fileUrl) {
          throw new Error(uploadRes.error || "Failed to upload file to Cloudinary.");
        }

        uploadedAttachmentData = {
          fileUrl: uploadRes.fileUrl,
          fileName: uploadRes.fileName || fileToUpload.name,
          fileType: uploadRes.fileType || fileToUpload.type,
          fileSize: uploadRes.fileSize || fileToUpload.size,
        };
      }

      // 3. Transmit authoritative message to server database + Pusher broadcast
      const res = await sendMessageAction(mentorshipId, content, {
        fileAttachment: uploadedAttachmentData,
      });

      if (res.success && res.message) {
        // Replace temporary optimistic message with authoritative MongoDB document
        const authoritative = res.message;
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...authoritative, isUploading: false } : m))
        );
      } else {
        // Rollback on server failure
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        alert(res.error || "Failed to send message. Please try again.");
      }
    } catch (err: unknown) {
      // Rollback on network failure
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      let msg = err instanceof Error ? err.message : "Network exception. Please check your connection.";
      if (msg.includes("441") || msg.includes("Server Components") || msg.includes("body")) {
        msg = "The image could not be uploaded (exceeded server payload limit or timed out). Please try selecting a smaller image.";
      }
      alert(msg);
    } finally {
      setIsSending(false);
    }
  };

  const filteredMentees = initialMentees.filter((m) =>
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.major.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="h-[calc(100vh-6.5rem)] flex flex-col bg-stone-50 rounded-3xl border border-stone-200/90 overflow-hidden shadow-xs">
      {/* Top Banner Notice */}
      <div className="bg-white border-b border-stone-200/80 px-6 py-2.5 flex items-center justify-between text-xs text-stone-600">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Privacy Protected:</strong> Direct messaging is encrypted and restricted to verified active pairings.
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          {isConnected ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Wifi className="w-3 h-3 text-emerald-600" />
              <span>Real-Time Connected</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-500 border border-stone-200">
              <WifiOff className="w-3 h-3 text-stone-400" />
              <span>Connecting Pusher...</span>
            </span>
          )}
        </div>
      </div>

      {/* Main 2-Pane Chat Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Pane: Active Mentees Master List */}
        <aside className="w-72 sm:w-80 border-r border-stone-200 bg-white flex flex-col shrink-0">
          <div className="p-3.5 border-b border-stone-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">Active Mentees</h2>
              <span className="text-xs font-mono text-stone-400">
                {initialMentees.length} paired
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="Search mentee..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900 focus:outline-hidden focus:border-primary-600"
              />
            </div>
          </div>

          {/* Pinned Broadcast Channel Item */}
          <button
            type="button"
            onClick={() => setIsBroadcastMode(true)}
            className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors border-b border-stone-200/90 ${
              isBroadcastMode
                ? "bg-amber-500/10 border-l-4 border-amber-600"
                : "hover:bg-amber-50/40 border-l-4 border-transparent bg-stone-50/50"
            }`}
          >
            <div className="w-9 h-9 rounded-2xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0 shadow-2xs">
              <Volume2 className="w-4 h-4 text-amber-700" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-0.5">
                <p className="text-xs font-bold text-stone-900 truncate flex items-center gap-1.5">
                  <span>All Mentees</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-semibold border border-amber-200/70">
                    Broadcast
                  </span>
                </p>
              </div>
              <p className="text-[11px] text-stone-500 truncate">
                {initialMentees.length > 0
                  ? `Broadcasting to ${initialMentees.length} ${initialMentees.length === 1 ? "mentee" : "mentees"}`
                  : "No active mentees yet"}
              </p>
              <p className="text-[10px] text-amber-700/80 truncate mt-0.5 font-medium">
                Announcements &amp; Polls &rarr;
              </p>
            </div>
          </button>

          <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
            {filteredMentees.length > 0 ? (
              filteredMentees.map((mentee) => {
                const isSelected = !isBroadcastMode && selectedMentee?.mentorshipId === mentee.mentorshipId;
                const initials = mentee.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <button
                    key={mentee.mentorshipId}
                    type="button"
                    onClick={() => {
                      setSelectedMentee(mentee);
                      setIsBroadcastMode(false);
                    }}
                    className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors ${
                      isSelected
                        ? "bg-primary-600/5 border-l-4 border-primary-600"
                        : "hover:bg-stone-50 border-l-4 border-transparent"
                    }`}
                  >
                    {mentee.avatarUrl ? (
                      <div className="relative w-9 h-9 rounded-full overflow-hidden border border-stone-200 shrink-0">
                        <Image src={mentee.avatarUrl} alt={mentee.name} fill className="object-cover" sizes="36px" />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center font-bold text-stone-700 text-xs shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <p className="text-xs font-bold text-stone-900 truncate">
                          {mentee.name}
                        </p>
                        <span className="text-[10px] text-stone-400 font-mono">
                          {mentee.lastMessageTime || "Active"}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 truncate">
                        {mentee.major}
                      </p>
                      {mentee.lastMessage && (
                        <p className="text-[11px] text-stone-400 truncate mt-0.5 italic">
                          {mentee.lastMessage}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-stone-400 space-y-1">
                <p className="font-semibold text-stone-600">No active conversations</p>
                <p className="text-[11px]">Accept intro requests from students to start chatting.</p>
              </div>
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat Room or Broadcast Feed */}
        <section className="flex-1 flex flex-col bg-stone-50/70 overflow-hidden">
          {isBroadcastMode ? (
            <MentorBroadcastFeed
              mentorId={currentUserId}
              activeMenteesCount={initialMentees.length}
            />
          ) : selectedMentee ? (
            <>
              {/* Mentee Header */}
              <div className="p-4 bg-white border-b border-stone-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {selectedMentee.avatarUrl ? (
                    <div className="relative w-9 h-9 rounded-full overflow-hidden border border-stone-200">
                      <Image src={selectedMentee.avatarUrl} alt={selectedMentee.name} fill className="object-cover" sizes="36px" />
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-primary-600/10 text-primary-600 font-bold text-xs flex items-center justify-center">
                      {selectedMentee.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 leading-tight">
                      {selectedMentee.name}
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      {selectedMentee.major}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Verified Mentorship</span>
                  </span>
                </div>
              </div>

              {/* Messages Thread Container */}
              <div className="flex-1 p-6 overflow-y-auto space-y-3.5">
                <div className="flex justify-center my-2">
                  <span className="px-3 py-1 rounded-full bg-white border border-stone-200 text-[11px] text-stone-500 font-mono shadow-2xs">
                    Mentorship initiated &bull; Encrypted Alma Channel
                  </span>
                </div>

                {isLoadingMessages ? (
                  <div className="py-8 text-center text-xs text-stone-400">
                    Loading conversation history...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center text-stone-400 space-y-2">
                    <MessageSquare className="w-8 h-8 mx-auto text-stone-300" />
                    <p className="text-xs">No messages yet. Send an opening greeting to {selectedMentee.name}!</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isFromMe = msg.senderRole === "mentor";
                    const timeFormatted = new Date(msg.createdAt).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    });
                    const isImage = isImageFile(msg.fileType, msg.fileName, msg.fileUrl);

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isFromMe ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-md px-4 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-2xs ${
                            isFromMe
                              ? "bg-primary-600 text-white rounded-tr-none"
                              : "bg-white border border-stone-200 text-stone-900 rounded-tl-none"
                          }`}
                        >
                          {msg.content && (
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          )}

                          {/* Cloudinary File Attachment Preview */}
                          {msg.fileUrl && (
                            <div
                              className={
                                msg.content
                                  ? `mt-2 pt-2 border-t ${isFromMe ? "border-white/20" : "border-stone-100"}`
                                  : ""
                              }
                            >
                              {isImage ? (
                                <div className="relative group rounded-xl overflow-hidden border border-stone-200/80 bg-stone-900/5">
                                  <a
                                    href={msg.fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block hover:opacity-95 transition-opacity"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={msg.fileUrl}
                                      alt={msg.fileName || "Image attachment"}
                                      className="max-h-60 max-w-full rounded-xl object-contain mx-auto"
                                      loading="lazy"
                                    />
                                  </a>

                                  {/* WhatsApp-Style Round Uploading Overlay */}
                                  {msg.isUploading && (
                                    <div className="absolute inset-0 bg-black/55 backdrop-blur-2xs flex flex-col items-center justify-center transition-all z-10">
                                      <div className="relative w-12 h-12 rounded-full bg-black/80 border border-white/40 flex items-center justify-center text-white shadow-2xl">
                                        <svg className="w-12 h-12 -rotate-90 animate-spin text-primary-400" viewBox="0 0 48 48">
                                          <circle
                                            cx="24"
                                            cy="24"
                                            r="18"
                                            stroke="currentColor"
                                            strokeWidth="3.5"
                                            fill="none"
                                            strokeDasharray="113.1"
                                            strokeDashoffset="38"
                                            strokeLinecap="round"
                                          />
                                        </svg>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                          <ArrowUp className="w-4.5 h-4.5 text-white animate-bounce" />
                                        </div>
                                      </div>
                                      <span className="text-[10px] font-semibold text-white/95 mt-2 bg-black/70 px-2.5 py-0.5 rounded-full border border-white/20 shadow-sm">
                                        Uploading...
                                      </span>
                                    </div>
                                  )}

                                  {/* Quick download button for images */}
                                  {!msg.isUploading && (
                                    <a
                                      href={getAttachmentDownloadUrl(msg.fileUrl, msg.fileName)}
                                      download={msg.fileName || "image"}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-stone-900/70 hover:bg-stone-900 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                                      title="Download full image"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </div>
                              ) : (
                                (() => {
                                  const fileInfo = getFileTypeInfo(msg.fileName, msg.fileType);
                                  const downloadUrl = getAttachmentDownloadUrl(msg.fileUrl, msg.fileName);

                                  return (
                                    <div
                                      className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
                                        isFromMe
                                          ? "bg-white/15 border-white/25 text-white"
                                          : "bg-stone-50 border-stone-200 text-stone-800"
                                      }`}
                                    >
                                      <div
                                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border text-[10px] font-black tracking-wider ${
                                          isFromMe
                                            ? "bg-white/20 border-white/30 text-white"
                                            : `${fileInfo.badgeBg} ${fileInfo.badgeText}`
                                        }`}
                                      >
                                        {fileInfo.badge}
                                      </div>
                                      <div className="flex-1 min-w-0 pr-2">
                                        <p className="text-xs font-semibold truncate leading-tight">
                                          {msg.fileName || "Attached Document"}
                                        </p>
                                        <p
                                          className={`text-[10px] mt-0.5 font-mono ${
                                            isFromMe ? "text-white/80" : "text-stone-400"
                                          }`}
                                        >
                                          {fileInfo.label} &bull; {formatAttachmentBytes(msg.fileSize) || "Download"}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <a
                                          href={getAttachmentViewUrl(msg.fileUrl, msg.fileName)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                            isFromMe
                                              ? "hover:bg-white/20 text-white/90 hover:text-white"
                                              : "hover:bg-stone-200 text-stone-500 hover:text-stone-800"
                                          }`}
                                          title="Open / View document"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                        <a
                                          href={downloadUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          download={msg.fileName || "document"}
                                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                            isFromMe
                                              ? "hover:bg-white/20 text-white/90 hover:text-white"
                                              : "hover:bg-stone-200 text-stone-500 hover:text-stone-800"
                                          }`}
                                          title="Download to computer"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </a>
                                      </div>
                                    </div>
                                  );
                                })()
                              )}
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] text-stone-400 mt-1 font-mono px-1">
                          {timeFormatted}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input Bar */}
              <div className="p-4 bg-white border-t border-stone-200">
                {/* Pending Attachment Preview Bar */}
                {pendingAttachment && (
                  <div className="max-w-4xl mx-auto mb-2.5 p-2.5 bg-stone-50 rounded-xl border border-stone-200 flex items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in slide-in-from-bottom-1 duration-150">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {pendingAttachment.previewUrl ? (
                        <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-stone-200 shrink-0 bg-stone-950/10">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={pendingAttachment.previewUrl}
                            alt={pendingAttachment.file.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-stone-200 text-stone-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-800 truncate text-xs">
                          {pendingAttachment.file.name}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-stone-500 font-mono">
                            {formatAttachmentBytes(pendingAttachment.file.size)}
                          </span>
                          <span className="text-[10px] text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded font-medium">
                            Ready to send
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {pendingAttachment.isImage && (
                        <button
                          type="button"
                          onClick={() => setShowCropModal(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-semibold text-[11px] shadow-2xs transition-colors cursor-pointer"
                          title="Crop image before sending"
                        >
                          <Crop className="w-3.5 h-3.5 text-primary-600" />
                          <span>Crop Image</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingAttachment(null)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition-colors cursor-pointer"
                        title="Remove attachment"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleSendMessage}
                  className="max-w-4xl mx-auto flex items-center gap-2"
                >
                  {/* Hidden File Input for Attachment */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.zip"
                    className="hidden"
                  />

                  {/* Attachment Button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSending}
                    className="p-2.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-500 hover:text-stone-800 transition-colors disabled:opacity-50"
                    title="Attach image or document"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => handleInputChange(e.target.value)}
                    placeholder={
                      pendingAttachment
                        ? "Add an optional caption..."
                        : `Type message to ${selectedMentee.name}...`
                    }
                    disabled={isSending}
                    className="flex-1 bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-primary-600/30 focus:border-primary-600 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={
                      isSending ||
                      (!inputValue.trim() && !pendingAttachment)
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs sm:text-sm transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>

              {/* Interactive Crop Modal for Chat Images */}
              <ChatImageCropModal
                isOpen={showCropModal}
                file={pendingAttachment?.isImage ? pendingAttachment.file : null}
                onClose={() => setShowCropModal(false)}
                onApplyCrop={handleApplyCrop}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mb-4">
                <MessageSquare className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold font-serif text-stone-900 mb-1">
                No active mentee conversations
              </h3>
              <p className="text-xs text-stone-500 max-w-sm mb-6 leading-relaxed">
                When you accept an intro request from a student, your direct, privacy-protected communication channel will appear here.
              </p>
              <Link
                href="/mentor/requests"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-2xs transition-colors"
              >
                <span>View Pending Requests</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
