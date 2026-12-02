import {
  CallingState,
  CancelCallButton,
  ParticipantView,
  ParticipantsAudio,
  ScreenShareButton,
  ToggleAudioPublishingButton,
  ToggleVideoPublishingButton,
  hasScreenShare,
  useCallStateHooks,
} from "@stream-io/video-react-sdk";
import {
  FlagIcon,
  Loader2Icon,
  Maximize2Icon,
  MessageSquareIcon,
  Minimize2Icon,
  MonitorIcon,
  MonitorOffIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Channel, Chat, MessageInput, MessageList, Thread, Window } from "stream-chat-react";
import { FLAG_TEXT } from "../hooks/useProctoring";

import "@stream-io/video-react-sdk/dist/css/styles.css";
import "stream-chat-react/dist/css/v2/index.css";

/* ---------- tiles ---------- */

function NameTag({ children, tone = "default" }) {
  const tones = {
    default: "bg-black/60 text-white",
    error: "bg-error text-error-content",
    warning: "bg-warning text-warning-content",
  };
  return (
    <span className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

// pass "relative ..." or "absolute ..." in className to place it
function CameraTile({ participant, label, className = "relative" }) {
  return (
    <div className={`iz-tile overflow-hidden rounded-md bg-base-300 ${className}`}>
      <ParticipantView participant={participant} trackType="videoTrack" muteAudio ParticipantViewUI={null} />
      <div className="absolute bottom-1 left-1">
        <NameTag>{label || participant.name || "Guest"}</NameTag>
      </div>
    </div>
  );
}

// The interviewer's view of one candidate: their screen, with their camera in the corner.
function CandidateTile({ participant, away, focused, onToggleFocus }) {
  const sharing = hasScreenShare(participant);
  return (
    <div
      className={`iz-tile relative min-h-0 overflow-hidden rounded-md border bg-black ${
        away ? "border-error ring-2 ring-error/60" : "border-base-300"
      }`}
    >
      {sharing ? (
        <div className="iz-screen absolute inset-0">
          <ParticipantView participant={participant} trackType="screenShareTrack" muteAudio ParticipantViewUI={null} />
        </div>
      ) : (
        <div className="absolute inset-0">
          <ParticipantView participant={participant} trackType="videoTrack" muteAudio ParticipantViewUI={null} />
        </div>
      )}

      {sharing && (
        <div className="absolute bottom-2 right-2 aspect-video w-[28%] min-w-20 max-w-40 overflow-hidden rounded border border-white/20 shadow-lg">
          <div className="iz-tile absolute inset-0">
            <ParticipantView participant={participant} trackType="videoTrack" muteAudio ParticipantViewUI={null} />
          </div>
        </div>
      )}

      <div className="absolute left-2 top-2 flex flex-wrap items-center gap-1">
        <NameTag>{participant.name || "Candidate"}</NameTag>
        {!sharing && (
          <NameTag tone="warning">
            <MonitorOffIcon className="size-3" /> Not sharing screen
          </NameTag>
        )}
        {away && (
          <NameTag tone="error">
            <span className="size-1.5 animate-pulse rounded-full bg-current" />
            {away.kind === "window_switch" ? "Left the window" : "Switched tab"}
          </NameTag>
        )}
      </div>

      <button
        className="btn btn-xs btn-square absolute right-2 top-2 border-0 bg-black/60 text-white hover:bg-black/80"
        onClick={onToggleFocus}
        aria-label={focused ? "Show all candidates" : "Enlarge"}
        title={focused ? "Show all candidates" : "Enlarge"}
      >
        {focused ? <Minimize2Icon className="size-3.5" /> : <Maximize2Icon className="size-3.5" />}
      </button>
    </div>
  );
}

// based on the stage's own width (container queries), since the side panels squeeze it
const gridCols = (n) =>
  n <= 1 ? "grid-cols-1" : n <= 4 ? "grid-cols-1 @xl:grid-cols-2" : "grid-cols-1 @md:grid-cols-2 @4xl:grid-cols-3";

/* ---------- stages ---------- */

function InterviewerStage({ participants, me, hostId, awayByUser }) {
  const [focusedId, setFocusedId] = useState(null);
  const candidates = participants.filter((p) => p.userId !== hostId);
  const focused = candidates.find((p) => p.sessionId === focusedId);
  const shown = focused ? [focused] : candidates;

  return (
    <div className="@container relative h-full min-h-0">
      {candidates.length === 0 ? (
        <div className="flex h-full items-center justify-center rounded-md border border-dashed border-base-300 p-6 text-center">
          <div>
            <UsersIcon className="mx-auto mb-3 size-6 muted" />
            <p className="text-sm font-medium">Waiting for candidates</p>
            <p className="mt-1 text-xs muted">Share the invite link. Their screen will appear here once they join.</p>
          </div>
        </div>
      ) : (
        <div
          className={`grid h-full min-h-0 auto-rows-fr gap-2 overflow-y-auto ${gridCols(shown.length)} ${
            shown.length > 4 ? "auto-rows-[minmax(160px,1fr)]" : ""
          }`}
        >
          {shown.map((p) => (
            <CandidateTile
              key={p.sessionId}
              participant={p}
              away={awayByUser[p.userId]}
              focused={!!focused}
              onToggleFocus={() => setFocusedId(focused ? null : p.sessionId)}
            />
          ))}
        </div>
      )}

      {me && (
        <CameraTile
          participant={me}
          label="You"
          className="absolute bottom-2 left-2 z-10 aspect-video w-32 border border-white/20 shadow-lg sm:w-40"
        />
      )}
    </div>
  );
}

function CandidateStage({ participants, me, hostId, sharingMyScreen }) {
  const host = participants.find((p) => p.userId === hostId);
  const others = participants.filter((p) => p.userId !== hostId && !p.isLocalParticipant);
  // candidates see the interviewer (and the interviewer's screen, if they present) — never another candidate's screen
  const hostPresenting = host && hasScreenShare(host);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-md border border-base-300 bg-black">
        {host ? (
          <div className={`iz-tile absolute inset-0 ${hostPresenting ? "iz-screen" : ""}`}>
            <ParticipantView
              participant={host}
              trackType={hostPresenting ? "screenShareTrack" : "videoTrack"}
              muteAudio
              ParticipantViewUI={null}
            />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center">
            <p className="text-sm text-white/60">Waiting for the interviewer to join…</p>
          </div>
        )}
        {host && (
          <div className="absolute left-2 top-2">
            <NameTag>{host.name || "Interviewer"} · Interviewer</NameTag>
          </div>
        )}
        <div className="absolute right-2 top-2">
          <NameTag tone={sharingMyScreen ? "default" : "warning"}>
            {sharingMyScreen ? (
              <>
                <span className="size-1.5 rounded-full bg-error" /> Your screen is shared
              </>
            ) : (
              <>
                <MonitorOffIcon className="size-3" /> Screen not shared
              </>
            )}
          </NameTag>
        </div>
        {me && (
          <CameraTile
            participant={me}
            label="You"
            className="absolute bottom-2 right-2 aspect-video w-28 border border-white/20 shadow-lg sm:w-36"
          />
        )}
      </div>

      {others.length > 0 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto">
          {others.map((p) => (
            <CameraTile key={p.sessionId} participant={p} className="relative aspect-video w-28 shrink-0" />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- activity log (interviewer) ---------- */

function ActivityLog({ flags }) {
  if (!flags?.length) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm font-medium">Nothing flagged</p>
        <p className="mt-1 text-xs muted">Tab switches, leaving the window, stopped screen shares and big pastes show up here.</p>
      </div>
    );
  }
  const sorted = [...flags].sort((a, b) => new Date(b.at) - new Date(a.at));
  return (
    <ul className="divide-y divide-base-300">
      {sorted.map((f) => (
        <li key={f._id} className="px-3 py-2.5 text-sm">
          <div className="flex items-start justify-between gap-2">
            <span>
              <span className="font-medium">{f.user?.name || f.name || "Candidate"}</span>{" "}
              <span className="text-base-content/80">{f.kind === "paste" ? f.detail : FLAG_TEXT[f.kind] || f.kind}</span>
            </span>
            <span className="shrink-0 text-xs tabular-nums muted">
              {new Date(f.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>
          {f.durationMs != null && (
            <p className="mt-0.5 text-xs muted">Away for {Math.max(1, Math.round(f.durationMs / 1000))}s</p>
          )}
        </li>
      ))}
    </ul>
  );
}

/* ---------- main ---------- */

function SidePanel({ title, onClose, children, scroll = true }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col overflow-hidden rounded-box border border-base-300 bg-[#17191e] md:static md:w-80 md:shrink-0">
      <div className="flex items-center justify-between border-b border-base-300 px-3 py-2.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        <button onClick={onClose} className="btn btn-ghost btn-xs btn-square" aria-label={`Close ${title}`}>
          <XIcon className="size-4" />
        </button>
      </div>
      <div className={`min-h-0 flex-1 ${scroll ? "overflow-y-auto" : "overflow-hidden"}`}>{children}</div>
    </div>
  );
}

function VideoCallUI({ chatClient, channel, isHost, hostId, awayByUser = {}, flags = [], sharingMyScreen }) {
  const navigate = useNavigate();
  const { useCallCallingState, useParticipants, useLocalParticipant, useRemoteParticipants } = useCallStateHooks();
  const callingState = useCallCallingState();
  const participants = useParticipants();
  const remoteParticipants = useRemoteParticipants();
  const me = useLocalParticipant();
  const [panel, setPanel] = useState(null); // "chat" | "activity" | null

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
  const candidateCount = participants.filter((p) => p.userId !== hostId).length;
  const awayCount = Object.keys(awayByUser).length;
  const toggle = (name) => setPanel((p) => (p === name ? null : name));

  return (
    <div className="str-video relative flex h-full gap-2 sm:gap-3">
      {/* everyone's audio, once — the tiles themselves are muted so nobody is heard twice */}
      <ParticipantsAudio participants={remoteParticipants} />

      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3">
        <div className="flex items-center justify-between gap-2 rounded-box border border-base-300 bg-base-100 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <UsersIcon className="size-4 shrink-0 muted" />
            <span className="truncate font-medium">
              {isHost
                ? `${candidateCount} ${candidateCount === 1 ? "candidate" : "candidates"} in call`
                : `${participants.length} in call`}
            </span>
            {isHost && awayCount > 0 && (
              <span className="pill shrink-0 bg-error/15 text-error">{awayCount} away</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isHost && (
              <button
                onClick={() => toggle("activity")}
                className={`btn btn-xs gap-1.5 sm:btn-sm ${panel === "activity" ? "btn-primary" : "btn-ghost"}`}
                aria-pressed={panel === "activity"}
              >
                <FlagIcon className="size-3.5" />
                Activity
                {flags.length > 0 && <span className="badge badge-error badge-xs">{flags.length}</span>}
              </button>
            )}
            {hasChat && (
              <button
                onClick={() => toggle("chat")}
                className={`btn btn-xs gap-1.5 sm:btn-sm ${panel === "chat" ? "btn-primary" : "btn-ghost"}`}
                aria-pressed={panel === "chat"}
              >
                <MessageSquareIcon className="size-3.5" />
                Chat
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1">
          {isHost ? (
            <InterviewerStage participants={participants} me={me} hostId={hostId} awayByUser={awayByUser} />
          ) : (
            <CandidateStage participants={participants} me={me} hostId={hostId} sharingMyScreen={sharingMyScreen} />
          )}
        </div>

        <div className="str-video__call-controls flex items-center justify-center gap-2 rounded-box border border-base-300 bg-base-100 p-2">
          <ToggleAudioPublishingButton />
          <ToggleVideoPublishingButton />
          {/* candidates' screen share is managed by the session (it's mandatory), so only the interviewer gets the button */}
          {isHost && <ScreenShareButton />}
          {!isHost && (
            <span className="hidden items-center gap-1.5 px-2 text-xs muted sm:flex">
              <MonitorIcon className="size-3.5" /> Screen sharing is required
            </span>
          )}
          <CancelCallButton onLeave={() => navigate("/dashboard")} />
        </div>
      </div>

      {panel === "activity" && isHost && (
        <SidePanel title="Activity" onClose={() => setPanel(null)}>
          <ActivityLog flags={flags} />
        </SidePanel>
      )}

      {panel === "chat" && hasChat && (
        <SidePanel title="Chat" onClose={() => setPanel(null)} scroll={false}>
          <Chat client={chatClient} theme="str-chat__theme-dark">
            <Channel channel={channel}>
              <Window>
                <MessageList />
                <MessageInput />
              </Window>
              <Thread />
            </Channel>
          </Chat>
        </SidePanel>
      )}
    </div>
  );
}
export default VideoCallUI;
