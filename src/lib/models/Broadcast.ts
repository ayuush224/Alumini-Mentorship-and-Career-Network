import mongoose, { Schema, Document, Model } from "mongoose";

// ============================================================================
// BROADCAST & POLL MODELS AND INTERFACES
// ============================================================================

export interface IPollOption {
  id: string; // Immutable option ID (e.g. "opt-1", "opt-2")
  text: string; // Option label (e.g. "Saturday 5 PM")
}

export interface IPollVote {
  studentId: mongoose.Types.ObjectId;
  optionIds: string[]; // Selected option IDs
  votedAt: Date;
}

export interface IPoll {
  question: string;
  options: IPollOption[];
  allowMultipleAnswers: boolean;
  showVotersToMentees?: boolean; // Default false for student privacy
  isClosed: boolean;
  votes: IPollVote[];
}

export interface IBroadcast extends Document {
  mentorId: mongoose.Types.ObjectId;
  institutionId?: string;
  content: string; // Text body of announcement
  poll?: IPoll | null; // Embedded interactive poll
  pinned?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PollOptionSchema = new Schema<IPollOption>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true, trim: true, maxlength: 200 },
  },
  { _id: false }
);

const PollVoteSchema = new Schema<IPollVote>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    optionIds: [{ type: String, required: true }],
    votedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const PollSchema = new Schema<IPoll>(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    options: { type: [PollOptionSchema], required: true },
    allowMultipleAnswers: { type: Boolean, default: false },
    showVotersToMentees: { type: Boolean, default: false },
    isClosed: { type: Boolean, default: false },
    votes: { type: [PollVoteSchema], default: [] },
  },
  { _id: false }
);

export const BroadcastSchema = new Schema<IBroadcast>(
  {
    mentorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    institutionId: {
      type: String,
      default: "INST-001",
      index: true,
    },
    content: {
      type: String,
      default: "",
      trim: true,
      maxlength: 5000,
    },
    poll: {
      type: PollSchema,
      default: null,
    },
    pinned: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// High-performance compound index for timeline retrieval
BroadcastSchema.index({ mentorId: 1, createdAt: -1 });

export const Broadcast: Model<IBroadcast> =
  mongoose.models.Broadcast || mongoose.model<IBroadcast>("Broadcast", BroadcastSchema);
