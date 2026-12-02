import { chatClient, streamClient } from "../lib/stream.js";
import Session, { FLAG_KINDS, MAX_FLAGS } from "../models/Session.js";
import { analyzeCode } from "../lib/integrity.js";

const USER_FIELDS = "name profileImage email clerkId";
const HOST_TIMEOUT_MS = 5 * 60 * 1000; // interviewer's page gone this long = session over
const MAX_CANDIDATES = 10;

const sameId = (a, b) => Boolean(a && b) && a.toString() === b.toString();
const idOf = (ref) => (ref && ref._id ? ref._id : ref);

// candidate ids, including the legacy single `participant` field
function candidateIds(session) {
  const ids = (session.participants || []).map(idOf);
  const legacy = idOf(session.participant);
  if (legacy && !ids.some((id) => sameId(id, legacy))) ids.unshift(legacy);
  return ids;
}

const isHostOf = (session, userId) => sameId(idOf(session.host), userId);
const isCandidateOf = (session, userId) => candidateIds(session).some((id) => sameId(id, userId));

function populateSession(query) {
  return query
    .populate("host", USER_FIELDS)
    .populate("participants", USER_FIELDS)
    .populate("participant", USER_FIELDS);
}

/*
 * Shape a session for the client: merge the legacy candidate into `participants`, and only show
 * the proctoring flags to the interviewer (candidates get a count of their own flags instead).
 */
function serialize(session, viewerId) {
  const obj = session.toObject ? session.toObject() : session;
  const participants = [...(obj.participants || [])];
  if (obj.participant && !participants.some((p) => sameId(idOf(p), idOf(obj.participant)))) {
    participants.unshift(obj.participant);
  }
  const flags = obj.flags || [];
  const host = isHostOf(obj, viewerId);

  const out = {
    ...obj,
    participants,
    maxParticipants: obj.maxParticipants || 1,
    codeSync: obj.codeSync !== false,
    flagCount: flags.length,
  };
  delete out.participant;
  if (host) {
    out.flags = flags;
  } else {
    delete out.flags;
    out.myFlagCount = flags.filter((f) => sameId(idOf(f.user), viewerId)).length;
  }
  return out;
}

async function cleanupStream(callId) {
  try {
    await streamClient.video.call("default", callId).delete({ hard: true });
  } catch (error) {
    console.error("Video call cleanup failed:", error);
  }
  try {
    await chatClient.channel("messaging", callId).delete();
  } catch (error) {
    console.error("Chat channel cleanup failed:", error);
  }
}

/*
 * Close sessions whose interviewer left without pressing "End" (closed the tab, lost
 * connection). Their page sends a heartbeat every 30s while it's open.
 */
async function expireStaleSessions() {
  const cutoff = new Date(Date.now() - HOST_TIMEOUT_MS);
  const stale = await Session.find({
    status: "active",
    $or: [{ hostLastSeen: { $lt: cutoff } }, { hostLastSeen: null, createdAt: { $lt: cutoff } }],
  }).select("_id callId");
  if (!stale.length) return;
  await Session.updateMany({ _id: { $in: stale.map((s) => s._id) }, status: "active" }, { status: "completed" });
  stale.forEach((s) => cleanupStream(s.callId)); // best effort, in the background
}

function streamConfigured() {
  return Boolean(process.env.STREAM_API_KEY && process.env.STREAM_API_SECRET);
}

export async function createSession(req, res) {
  let session;
  let videoCallCreated = false;

  try {
    const { problem, difficulty } = req.body;
    const userId = req.user._id;
    const clerkId = req.user.clerkId;

    if (!problem || !difficulty) {
      return res.status(400).json({ message: "Problem and difficulty are required" });
    }

    if (!["easy", "medium", "hard"].includes(difficulty)) {
      return res.status(400).json({ message: "Invalid difficulty" });
    }

    const maxParticipants = Number(req.body.maxParticipants ?? 1);
    if (!Number.isInteger(maxParticipants) || maxParticipants < 1 || maxParticipants > MAX_CANDIDATES) {
      return res.status(400).json({ message: `Candidates must be between 1 and ${MAX_CANDIDATES}` });
    }
    const codeSync = req.body.codeSync !== false;

    if (!streamConfigured()) {
      return res.status(503).json({ message: "Video and chat services are not configured" });
    }

    const callId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    // Ensure the host exists in Stream Chat before adding them to a channel.
    await chatClient.upsertUser({
      id: clerkId,
      name: req.user.name,
      image: req.user.profileImage || "",
    });

    session = await Session.create({ problem, difficulty, host: userId, callId, maxParticipants, codeSync });

    await streamClient.video.call("default", callId).getOrCreate({
      data: {
        created_by_id: clerkId,
        custom: { problem, difficulty, sessionId: session._id.toString() },
      },
    });
    videoCallCreated = true;

    const channel = chatClient.channel("messaging", callId, {
      name: `${problem} Session`,
      created_by_id: clerkId,
      members: [clerkId],
    });
    await channel.create();

    return res.status(201).json({ session: serialize(session, userId) });
  } catch (error) {
    console.error("Error in createSession controller:", error);

    // Avoid leaving a dead session or orphaned video call after a partial failure.
    if (session) {
      try {
        if (videoCallCreated) {
          await streamClient.video.call("default", session.callId).delete({ hard: true });
        }
      } catch (cleanupError) {
        console.error("Video call cleanup failed:", cleanupError);
      }
      try {
        await Session.findByIdAndDelete(session._id);
      } catch (cleanupError) {
        console.error("Session cleanup failed:", cleanupError);
      }
    }

    return res.status(500).json({ message: "Unable to create session. Please try again." });
  }
}

export async function getActiveSessions(req, res) {
  try {
    await expireStaleSessions();
    const sessions = await populateSession(
      Session.find({ status: "active" }).select("-flags").sort({ createdAt: -1 }).limit(20)
    );

    return res.status(200).json({ sessions: sessions.map((s) => serialize(s, req.user._id)) });
  } catch (error) {
    console.error("Error in getActiveSessions controller:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getMyRecentSessions(req, res) {
  try {
    const userId = req.user._id;
    const sessions = await Session.find({
      status: "completed",
      $or: [{ host: userId }, { participants: userId }, { participant: userId }],
    })
      .sort({ createdAt: -1 })
      .limit(20);

    return res.status(200).json({ sessions: sessions.map((s) => serialize(s, userId)) });
  } catch (error) {
    console.error("Error in getMyRecentSessions controller:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getSessionById(req, res) {
  try {
    const { id } = req.params;
    await expireStaleSessions();
    const session = await populateSession(Session.findById(id)).populate("flags.user", USER_FIELDS);

    if (!session) return res.status(404).json({ message: "Session not found" });

    return res.status(200).json({ session: serialize(session, req.user._id) });
  } catch (error) {
    console.error("Error in getSessionById controller:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function joinSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const clerkId = req.user.clerkId;

    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (session.status !== "active") {
      return res.status(400).json({ message: "Cannot join a completed session" });
    }
    if (isHostOf(session, userId)) {
      return res.status(400).json({ message: "You are the interviewer of this session" });
    }

    if (!isCandidateOf(session, userId)) {
      const max = session.maxParticipants || 1;
      const seatIndex = max - 1 - (session.participant ? 1 : 0);
      if (seatIndex < 0) return res.status(409).json({ message: "Session is full" });
      // Atomic add: only succeeds while there is still a free seat, so two people
      // joining at the same moment can't both take the last one.
      const updated = await Session.findOneAndUpdate(
        {
          _id: session._id,
          status: "active",
          participants: { $ne: userId },
          [`participants.${seatIndex}`]: { $exists: false },
        },
        { $push: { participants: userId } },
        { returnDocument: "after" }
      );
      if (!updated) return res.status(409).json({ message: "Session is full" });
    }

    await chatClient.upsertUser({
      id: clerkId,
      name: req.user.name,
      image: req.user.profileImage || "",
    });
    const channel = chatClient.channel("messaging", session.callId);
    await channel.addMembers([clerkId]);

    const populated = await populateSession(Session.findById(session._id));
    return res.status(200).json({ session: serialize(populated, userId) });
  } catch (error) {
    console.error("Error in joinSession controller:", error);
    return res.status(500).json({ message: "Unable to join session. Please try again." });
  }
}

// Interviewer-only settings, any time during the session:
//   { codeSync: boolean }                        turn the shared editor on or off
//   { problem: string, difficulty: string }      switch to another problem
export async function updateSessionSettings(req, res) {
  try {
    const { id } = req.params;
    const { codeSync, problem, difficulty } = req.body;
    const session = await Session.findById(id);
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (!isHostOf(session, req.user._id)) {
      return res.status(403).json({ message: "Only the interviewer can change session settings" });
    }
    if (session.status !== "active") {
      return res.status(400).json({ message: "Session has ended" });
    }

    const hasSync = codeSync !== undefined;
    const hasProblem = problem !== undefined || difficulty !== undefined;
    if (!hasSync && !hasProblem) return res.status(400).json({ message: "Nothing to update" });
    if (hasSync && typeof codeSync !== "boolean") {
      return res.status(400).json({ message: "codeSync must be true or false" });
    }
    if (hasProblem) {
      if (typeof problem !== "string" || !problem.trim() || problem.length > 120) {
        return res.status(400).json({ message: "Invalid problem" });
      }
      if (!["easy", "medium", "hard"].includes(String(difficulty).toLowerCase())) {
        return res.status(400).json({ message: "Invalid difficulty" });
      }
    }

    if (hasSync) session.codeSync = codeSync;
    if (hasProblem) {
      session.problem = problem.trim();
      session.difficulty = String(difficulty).toLowerCase();
    }
    await session.save();
    return res.status(200).json({
      codeSync: session.codeSync,
      problem: session.problem,
      difficulty: session.difficulty,
    });
  } catch (error) {
    console.error("Error in updateSessionSettings controller:", error);
    return res.status(500).json({ message: "Unable to update settings" });
  }
}

// A candidate's client reports suspicious activity (tab switch, stopped sharing, big paste...)
export async function addFlag(req, res) {
  try {
    const { id } = req.params;
    const { kind, detail = "" } = req.body;
    const userId = req.user._id;

    if (!FLAG_KINDS.includes(kind)) return res.status(400).json({ message: "Unknown flag type" });

    const session = await Session.findById(id).select("host participants participant status flags");
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (!isCandidateOf(session, userId)) {
      return res.status(403).json({ message: "Only candidates can be flagged" });
    }
    if (session.status !== "active") return res.status(400).json({ message: "Session has ended" });
    if (session.flags.length >= MAX_FLAGS) return res.status(429).json({ message: "Too many flags" });

    const flag = session.flags.create({
      user: userId,
      name: req.user.name,
      kind,
      detail: String(detail).slice(0, 200),
    });
    await Session.updateOne({ _id: session._id }, { $push: { flags: flag } });

    return res.status(201).json({ flag });
  } catch (error) {
    console.error("Error in addFlag controller:", error);
    return res.status(500).json({ message: "Unable to save flag" });
  }
}

// The candidate came back: record how long they were away
export async function closeFlag(req, res) {
  try {
    const { id, flagId } = req.params;
    const durationMs = Number(req.body.durationMs);
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      return res.status(400).json({ message: "Invalid duration" });
    }

    const result = await Session.updateOne(
      { _id: id, status: "active", flags: { $elemMatch: { _id: flagId, user: req.user._id } } },
      { $set: { "flags.$.durationMs": Math.round(durationMs) } }
    );
    if (!result.matchedCount) return res.status(404).json({ message: "Flag not found" });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Error in closeFlag controller:", error);
    return res.status(500).json({ message: "Unable to update flag" });
  }
}

export async function endSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const session = await Session.findById(id);

    if (!session) return res.status(404).json({ message: "Session not found" });
    if (!isHostOf(session, userId)) {
      return res.status(403).json({ message: "Only the interviewer can end the session" });
    }
    if (session.status === "completed") {
      return res.status(400).json({ message: "Session is already completed" });
    }

    // Cleaning up Stream resources is best-effort: a failure there must not
    // leave the session stuck as "active" forever.
    await cleanupStream(session.callId);

    session.status = "completed";
    await session.save();

    return res.status(200).json({ session: serialize(session, userId), message: "Session ended successfully" });
  } catch (error) {
    console.error("Error in endSession controller:", error);
    return res.status(500).json({ message: "Unable to end session. Please try again." });
  }
}

// The interviewer's page checks in every 30s while it's open
export async function heartbeat(req, res) {
  try {
    const result = await Session.updateOne(
      { _id: req.params.id, host: req.user._id, status: "active" },
      { $set: { hostLastSeen: new Date() } }
    );
    if (!result.matchedCount) return res.status(404).json({ message: "No active session to keep alive" });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Error in heartbeat controller:", error);
    return res.status(500).json({ message: "Heartbeat failed" });
  }
}

// Interviewer asks for a plagiarism / AI-authorship check of a candidate's code
export async function analyzeSubmission(req, res) {
  try {
    const { id } = req.params;
    const { code, language, stats } = req.body;
    if (typeof code !== "string" || !code.trim()) return res.status(400).json({ message: "No code to check" });
    if (code.length > 20000) return res.status(400).json({ message: "Code is too long to check" });

    const session = await Session.findById(id).select("host problem status");
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (!isHostOf(session, req.user._id)) {
      return res.status(403).json({ message: "Only the interviewer can run integrity checks" });
    }

    const safeStats = {};
    for (const key of ["typedChars", "pastedChars", "externalPastes", "largestPaste", "bulkInserts", "activeMs"]) {
      const n = Number(stats?.[key]);
      if (Number.isFinite(n) && n >= 0) safeStats[key] = n;
    }

    const result = await analyzeCode({
      code,
      language: typeof language === "string" ? language.slice(0, 20) : "",
      problem: session.problem,
      stats: safeStats,
    });
    return res.status(200).json(result);
  } catch (error) {
    console.error("Error in analyzeSubmission controller:", error);
    return res.status(500).json({ message: "Integrity check failed" });
  }
}
