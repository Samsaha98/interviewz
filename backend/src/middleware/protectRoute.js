import { clerkClient, requireAuth } from "@clerk/express";
import User from "../models/User.js";
import { upsertStreamUser } from "../lib/stream.js";

// If the Clerk -> Inngest webhook hasn't synced this user yet (common in local dev),
// create the DB record on first request instead of failing every API call with 404.
async function createUserFromClerk(clerkId) {
  const clerkUser = await clerkClient.users.getUser(clerkId);
  const email = clerkUser.primaryEmailAddress?.emailAddress || clerkUser.emailAddresses?.[0]?.emailAddress;
  const name =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    clerkUser.username ||
    email?.split("@")[0] ||
    "User";

  const user = await User.findOneAndUpdate(
    { clerkId },
    { $setOnInsert: { clerkId, email: email || `${clerkId}@no-email.local`, name, profileImage: clerkUser.imageUrl || "" } },
    { upsert: true, returnDocument: "after" }
  );

  try {
    await upsertStreamUser({ id: clerkId, name: user.name, image: user.profileImage });
  } catch {
    // Stream sync is retried when the user creates or joins a session
  }

  return user;
}

export const protectRoute = [
  requireAuth(),
  async (req, res, next) => {
    try {
      const clerkId = req.auth().userId;

      if (!clerkId) return res.status(401).json({ message: "Unauthorized - invalid token" });

      let user = await User.findOne({ clerkId });
      if (!user) user = await createUserFromClerk(clerkId);

      req.user = user;
      next();
    } catch (error) {
      console.error("Error in protectRoute middleware", error);
      res.status(500).json({ message: "Internal Server Error" });
    }
  },
];
