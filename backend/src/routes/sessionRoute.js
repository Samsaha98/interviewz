import express from "express";
import mongoose from "mongoose";
import { protectRoute } from "../middleware/protectRoute.js";
import {
  addFlag,
  analyzeSubmission,
  closeFlag,
  createSession,
  endSession,
  getActiveSessions,
  getMyRecentSessions,
  getSessionById,
  heartbeat,
  joinSession,
  updateSessionSettings,
} from "../controllers/sessionController.js";

const router = express.Router();

// malformed ids get a clean 404 instead of a Mongoose CastError (500)
const validIds = (req, res, next) => {
  const { id, flagId } = req.params;
  if (!mongoose.isValidObjectId(id) || (flagId !== undefined && !mongoose.isValidObjectId(flagId))) {
    return res.status(404).json({ message: "Session not found" });
  }
  next();
};

router.post("/", protectRoute, createSession);
router.get("/active", protectRoute, getActiveSessions);
router.get("/my-recent", protectRoute, getMyRecentSessions);

router.get("/:id", protectRoute, validIds, getSessionById);
router.post("/:id/join", protectRoute, validIds, joinSession);
router.post("/:id/end", protectRoute, validIds, endSession);
router.patch("/:id/settings", protectRoute, validIds, updateSessionSettings);
router.post("/:id/flags", protectRoute, validIds, addFlag);
router.patch("/:id/flags/:flagId", protectRoute, validIds, closeFlag);
router.post("/:id/heartbeat", protectRoute, validIds, heartbeat);
router.post("/:id/analyze", protectRoute, validIds, analyzeSubmission);

export default router;
