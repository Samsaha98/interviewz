import mongoose from "mongoose";

export const FLAG_KINDS = ["tab_switch", "window_switch", "screen_share_stopped", "paste", "fullscreen_exit"];
export const MAX_FLAGS = 500;

// Something the candidate did during the interview that the interviewer should know about.
const flagSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, default: "" },
    kind: { type: String, enum: FLAG_KINDS, required: true },
    detail: { type: String, default: "", maxlength: 200 },
    durationMs: { type: Number, default: null }, // how long they were away (filled in when they return)
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const sessionSchema = new mongoose.Schema(
  {
    problem: {
      type: String,
      required: true,
    },
    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      required: true,
    },
    // the person who created the session is the interviewer
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // candidates being interviewed
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    // legacy single-candidate field, kept so sessions created before multi-candidate support still load
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    maxParticipants: {
      type: Number,
      min: 1,
      max: 10,
      default: 1,
    },
    // true: one shared editor for everyone; false: every candidate codes privately
    codeSync: {
      type: Boolean,
      default: true,
    },
    flags: {
      type: [flagSchema],
      default: [],
    },
    // last time the interviewer's page checked in; sessions whose interviewer is gone get closed
    hostLastSeen: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ["active", "completed"],
      default: "active",
    },
    // stream video call ID
    callId: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const Session = mongoose.model("Session", sessionSchema);

export default Session;
