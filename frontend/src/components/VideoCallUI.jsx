import {
  CallControls,
  CallingState,
  SpeakerLayout,
  useCallStateHooks,
} from "@stream-io/video-react-sdk";
import { Loader2Icon, MessageSquareIcon, UsersIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Channel, Chat, MessageInput, MessageList, Thread, Window } from "stream-chat-react";

import "@stream-io/video-react-sdk/dist/css/styles.css";
import "stream-chat-react/dist/css/v2/index.css";

function VideoCallUI({ chatClient, channel }) {
  const navigate = useNavigate();
  const { useCallCallingState, useParticipantCount } = useCallStateHooks();
  const callingState = useCallCallingState();
  const participantCount = useParticipantCount();
  const [isChatOpen, setIsChatOpen] = useState(false);

  if (callingState === CallingState.JOINING) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <Loader2Icon className="mx-auto mb-3 size-6 animate-spin text-primary" />
          <p className="text-sm muted">Joining call…</p>
        </div>
      </div>
    );
  }

  const hasChat = chatClient && channel;

  return (
    <div className="str-video relative flex h-full gap-2 sm:gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
        <div className="flex items-center justify-between gap-2 rounded-box border border-base-300 bg-base-100 px-3 py-2">
          <div className="flex items-center gap-2 text-sm">
            <UsersIcon className="size-4 muted" />
            <span className="font-medium">
              {participantCount} {participantCount === 1 ? "person" : "people"} in call
            </span>
          </div>
          {hasChat && (
            <button
              onClick={() => setIsChatOpen((v) => !v)}
              className={`btn btn-xs gap-1.5 sm:btn-sm ${isChatOpen ? "btn-primary" : "btn-ghost"}`}
              aria-pressed={isChatOpen}
            >
              <MessageSquareIcon className="size-3.5" />
              Chat
            </button>
          )}
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden rounded-box bg-black/40">
          <SpeakerLayout participantsBarPosition="bottom" />
        </div>

        <div className="flex justify-center rounded-box border border-base-300 bg-base-100 p-2">
          <CallControls onLeave={() => navigate("/dashboard")} />
        </div>
      </div>

      {/* CHAT: side column on wide screens, full overlay on narrow ones */}
      {hasChat && isChatOpen && (
        <div className="absolute inset-0 z-20 flex flex-col overflow-hidden rounded-box border border-base-300 bg-[#17191e] md:static md:w-80 md:shrink-0">
          <div className="flex items-center justify-between border-b border-base-300 px-3 py-2.5">
            <h3 className="text-sm font-semibold">Chat</h3>
            <button
              onClick={() => setIsChatOpen(false)}
              className="btn btn-ghost btn-xs btn-square"
              aria-label="Close chat"
            >
              <XIcon className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <Chat client={chatClient} theme="str-chat__theme-dark">
              <Channel channel={channel}>
                <Window>
                  <MessageList />
                  <MessageInput />
                </Window>
                <Thread />
              </Channel>
            </Chat>
          </div>
        </div>
      )}
    </div>
  );
}
export default VideoCallUI;
