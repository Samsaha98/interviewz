import { useState, useEffect } from "react";
import { StreamChat } from "stream-chat";
import toast from "react-hot-toast";
import { initializeStreamClient, disconnectStreamClient } from "../lib/stream";
import { sessionApi } from "../api/sessions";

/**
 * Joins the session's video call and chat channel once the user is the interviewer or a
 * candidate of an active session, and leaves both when that stops being true.
 */
function useStreamClient(session, loadingSession, isMember) {
  const [streamClient, setStreamClient] = useState(null);
  const [call, setCall] = useState(null);
  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [isInitializingCall, setIsInitializingCall] = useState(true);

  const callId = session?.callId;
  const status = session?.status;

  useEffect(() => {
    if (!callId || loadingSession || !isMember || status === "completed") return;

    let cancelled = false;
    let videoCall = null;
    let chatClientInstance = null;

    const cleanup = async () => {
      try {
        if (videoCall) await videoCall.leave().catch(() => {});
        if (chatClientInstance) await chatClientInstance.disconnectUser();
        await disconnectStreamClient();
      } catch (error) {
        console.error("Cleanup error:", error);
      }
    };

    const initCall = async () => {
      setIsInitializingCall(true);
      try {
        const { token, userId, userName, userImage } = await sessionApi.getStreamToken();
        if (cancelled) return;
        const user = { id: userId, name: userName, image: userImage };

        const client = await initializeStreamClient(user, token);
        if (cancelled) return;
        setStreamClient(client);

        videoCall = client.call("default", callId);
        await videoCall.join({ create: true });
        // left while we were joining: the cleanup below already ran, so leave here
        if (cancelled) return cleanup();
        setCall(videoCall);

        chatClientInstance = StreamChat.getInstance(import.meta.env.VITE_STREAM_API_KEY);
        if (chatClientInstance.userID !== userId) {
          if (chatClientInstance.userID) await chatClientInstance.disconnectUser();
          await chatClientInstance.connectUser(user, token);
        }
        if (cancelled) return cleanup();
        setChatClient(chatClientInstance);

        const chatChannel = chatClientInstance.channel("messaging", callId);
        await chatChannel.watch();
        if (!cancelled) setChannel(chatChannel);
      } catch (error) {
        if (!cancelled) toast.error("Couldn't join the video call");
        console.error("Error init call", error);
      } finally {
        if (!cancelled) setIsInitializingCall(false);
      }
    };

    initCall();

    return () => {
      cancelled = true;
      setCall(null);
      setChannel(null);
      cleanup();
    };
    // Depend on primitive values only: the session object is refetched every few seconds and
    // changes whenever someone joins, which must not tear down and rejoin the call.
  }, [callId, status, loadingSession, isMember]);

  return {
    streamClient,
    call,
    chatClient,
    channel,
    isInitializingCall,
  };
}

export default useStreamClient;
