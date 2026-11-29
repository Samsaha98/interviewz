import { StreamChat } from "stream-chat";
import { StreamClient } from "@stream-io/node-sdk";
import { ENV } from "./env.js";

const apiKey = ENV.STREAM_API_KEY;
const apiSecret = ENV.STREAM_API_SECRET;

if (!apiKey || !apiSecret) {
  console.error("STREAM_API_KEY or STREAM_API_SECRET is missing in backend environment variables.");
}

// IMPORTANT: On the backend, use the constructor with the API secret.
// getInstance(apiKey) creates/reuses a client-side instance and does not authenticate server operations.
export const chatClient = new StreamChat(apiKey, apiSecret);

// Stream Video server SDK
export const streamClient = new StreamClient(apiKey, apiSecret);

export const upsertStreamUser = async (userData) => {
  try {
    if (!apiKey || !apiSecret) throw new Error("Stream credentials are missing.");
    await chatClient.upsertUser(userData);
    console.log("Stream user upserted successfully:", userData.id);
  } catch (error) {
    console.error("Error upserting Stream user:", error);
    throw error;
  }
};

export const deleteStreamUser = async (userId) => {
  try {
    if (!apiKey || !apiSecret) throw new Error("Stream credentials are missing.");
    await chatClient.deleteUser(userId);
    console.log("Stream user deleted successfully:", userId);
  } catch (error) {
    console.error("Error deleting the Stream user:", error);
    throw error;
  }
};

export const generateStreamToken = (userId) => {
  if (!apiKey || !apiSecret) throw new Error("Stream credentials are missing.");
  return chatClient.createToken(userId);
};
