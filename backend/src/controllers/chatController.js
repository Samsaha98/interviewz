import { chatClient } from "../lib/stream.js";

export async function getStreamToken(req, res) {
  try {
    const user = req.user;
    const token = chatClient.createToken(user.clerkId);

    res.status(200).json({
      token,
      userId: user.clerkId,
      userName: user.name,
      userImage: user.profileImage || "",
    });
  } catch (error) {
    console.error("Error in getStreamToken controller:", error);
    res.status(500).json({ message: "Unable to generate Stream token" });
  }
}
