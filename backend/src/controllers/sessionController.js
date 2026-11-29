import { chatClient, streamClient } from "../lib/stream.js";
import Session from "../models/Session.js";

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

    if (!ENV_STREAM_CONFIGURED()) {
      return res.status(503).json({ message: "Video and chat services are not configured" });
    }

    const callId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    // Ensure the host exists in Stream Chat before adding them to a channel.
    await chatClient.upsertUser({
      id: clerkId,
      name: req.user.name,
      image: req.user.profileImage || "",
    });

    session = await Session.create({ problem, difficulty, host: userId, callId });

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

    return res.status(201).json({ session });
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

function ENV_STREAM_CONFIGURED() {
  return Boolean(process.env.STREAM_API_KEY && process.env.STREAM_API_SECRET);
}

export async function getActiveSessions(_, res) {
  try {
    const sessions = await Session.find({ status: "active" })
      .populate("host", "name profileImage email clerkId")
      .populate("participant", "name profileImage email clerkId")
      .sort({ createdAt: -1 })
      .limit(20);

    return res.status(200).json({ sessions });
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
      $or: [{ host: userId }, { participant: userId }],
    })
      .sort({ createdAt: -1 })
      .limit(20);

    return res.status(200).json({ sessions });
  } catch (error) {
    console.error("Error in getMyRecentSessions controller:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

export async function getSessionById(req, res) {
  try {
    const { id } = req.params;
    const session = await Session.findById(id)
      .populate("host", "name email profileImage clerkId")
      .populate("participant", "name email profileImage clerkId");

    if (!session) return res.status(404).json({ message: "Session not found" });

    return res.status(200).json({ session });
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
    if (session.host.toString() === userId.toString()) {
      return res.status(400).json({ message: "Host cannot join their own session as participant" });
    }
    if (session.participant && session.participant.toString() !== userId.toString()) {
      return res.status(409).json({ message: "Session is full" });
    }

    await chatClient.upsertUser({
      id: clerkId,
      name: req.user.name,
      image: req.user.profileImage || "",
    });

    if (!session.participant) {
      session.participant = userId;
      await session.save();
    }

    const channel = chatClient.channel("messaging", session.callId);
    await channel.addMembers([clerkId]);

    const populatedSession = await Session.findById(session._id)
      .populate("host", "name profileImage email clerkId")
      .populate("participant", "name profileImage email clerkId");

    return res.status(200).json({ session: populatedSession });
  } catch (error) {
    console.error("Error in joinSession controller:", error);
    return res.status(500).json({ message: "Unable to join session. Please try again." });
  }
}

export async function endSession(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const session = await Session.findById(id);

    if (!session) return res.status(404).json({ message: "Session not found" });
    if (session.host.toString() !== userId.toString()) {
      return res.status(403).json({ message: "Only the host can end the session" });
    }
    if (session.status === "completed") {
      return res.status(400).json({ message: "Session is already completed" });
    }

    // Cleaning up Stream resources is best-effort: a failure there must not
    // leave the session stuck as "active" forever.
    try {
      await streamClient.video.call("default", session.callId).delete({ hard: true });
    } catch (cleanupError) {
      console.error("Video call cleanup failed:", cleanupError);
    }
    try {
      await chatClient.channel("messaging", session.callId).delete();
    } catch (cleanupError) {
      console.error("Chat channel cleanup failed:", cleanupError);
    }

    session.status = "completed";
    await session.save();

    return res.status(200).json({ session, message: "Session ended successfully" });
  } catch (error) {
    console.error("Error in endSession controller:", error);
    return res.status(500).json({ message: "Unable to end session. Please try again." });
  }
}
