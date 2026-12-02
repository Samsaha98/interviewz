import { useUser } from "@clerk/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  CheckIcon,
  LinkIcon,
  Loader2Icon,
  LogOutIcon,
  Maximize2Icon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  PhoneOffIcon,
} from "lucide-react";
import { StreamCall, StreamVideo } from "@stream-io/video-react-sdk";
import toast from "react-hot-toast";

import { useEndSession, useJoinSession, useSessionById, useUpdateSessionSettings } from "../hooks/useSessions";
import useStreamClient from "../hooks/useStreamClient";
import useIsMobile from "../hooks/useIsMobile";
import useCodeSync from "../hooks/useCodeSync";
import useMandatoryScreenShare from "../hooks/useMandatoryScreenShare";
import {
  WARNING_TEXT,
  formatDuration,
  useCandidateProctor,
  useFullscreen,
  useInterviewerAlerts,
} from "../hooks/useProctoring";
import { sessionApi } from "../api/sessions";
import { LANGUAGE_CONFIG, PROBLEMS } from "../data/problems";
import { executeCode } from "../lib/piston";
import { formatDifficulty, getDifficultyPillClass } from "../lib/utils";
import Navbar from "../components/Navbar";
import CodeEditorPanel from "../components/CodeEditorPanel";
import OutputPanel from "../components/OutputPanel";
import MobileTabs from "../components/MobileTabs";
import VideoCallUI from "../components/VideoCallUI";
import { ProblemDetails } from "../components/ProblemDescription";
import ChangeProblemModal from "../components/ChangeProblemModal";
import IntegrityPanel from "../components/IntegrityPanel";

const EVT_ROOM = "interviewz_room"; // interviewer -> everyone: settings changed / session ended
const PASTE_FLAG_MIN_CHARS = 40;
const ME = "me"; // interviewer's own editor in the "viewing" picker

function SessionPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useUser();
  const isMobile = useIsMobile();

  const [output, setOutput] = useState(null);
  const [outputBy, setOutputBy] = useState(null); // name of the person whose run is shown
  const [isRunning, setIsRunning] = useState(false);
  const [mobileTab, setMobileTab] = useState("call");
  const [copied, setCopied] = useState(false);
  const [showChangeProblem, setShowChangeProblem] = useState(false);

  const { data: sessionData, isLoading: loadingSession, isError, refetch } = useSessionById(id);
  const joinSessionMutation = useJoinSession();
  const endSessionMutation = useEndSession();
  const settingsMutation = useUpdateSessionSettings();

  const session = sessionData?.session;
  const isActive = session?.status === "active";
  const hostId = session?.host?.clerkId;
  const isHost = !!user && hostId === user.id;
  const candidates = useMemo(() => (session?.participants || []).filter(Boolean), [session?.participants]);
  const isCandidate = !!user && candidates.some((p) => p.clerkId === user.id);
  const maxCandidates = session?.maxParticipants || 1;

  const { call, channel, chatClient, isInitializingCall, streamClient } = useStreamClient(
    session,
    loadingSession,
    isHost || isCandidate
  );

  const problemData = session?.problem
    ? Object.values(PROBLEMS).find((p) => p.title === session.problem)
    : null;

  /* ---------- code sync mode (set by the interviewer) ---------- */

  const [syncOverride, setSyncOverride] = useState(null); // latest value heard live, before the refetch confirms it
  const codeSync = syncOverride ?? session?.codeSync ?? true;

  /* ---------- editor state ---------- */

  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [code, setCode] = useState("");
  // interviewer only: every candidate's private code, and whose code is on screen
  const [peers, setPeers] = useState({}); // clerkId -> { name, code, language, output, outputBy }
  const [viewing, setViewing] = useState(ME);

  const codeRef = useRef(code);
  const languageRef = useRef(selectedLanguage);
  codeRef.current = code;
  languageRef.current = selectedLanguage;
  const codeInitialized = useRef(false);

  const viewingPeer = isHost && !codeSync && viewing !== ME ? peers[viewing] || { code: "", language: "javascript" } : null;
  const displayCode = viewingPeer ? viewingPeer.code : code;
  const displayLanguage = viewingPeer ? viewingPeer.language || "javascript" : selectedLanguage;

  const { connected: syncConnected, remoteTyping, broadcast, broadcastNow, broadcastRun, requestState } = useCodeSync({
    channel,
    myId: user?.id,
    isHost,
    shared: codeSync,
    getState: useCallback(
      () => (codeInitialized.current ? { code: codeRef.current, language: languageRef.current } : null),
      []
    ),
    onRemoteState: useCallback(({ code: remoteCode, language }) => {
      codeInitialized.current = true;
      if (language && LANGUAGE_CONFIG[language]) setSelectedLanguage(language);
      setCode(remoteCode);
    }, []),
    onRemoteRun: useCallback(({ output: remoteOutput, from }) => {
      setOutput(remoteOutput);
      setOutputBy(from);
    }, []),
    onPeerState: useCallback(({ userId, name, code: peerCode, language }) => {
      setPeers((p) => ({ ...p, [userId]: { ...p[userId], name, code: peerCode, language } }));
    }, []),
    onPeerRun: useCallback(({ userId, name, output: peerOutput }) => {
      setPeers((p) => ({ ...p, [userId]: { ...p[userId], name, output: peerOutput, outputBy: name } }));
    }, []),
  });

  // after the mode changes, re-ask the room so everyone ends up with the right code
  const prevSync = useRef(codeSync);
  useEffect(() => {
    if (prevSync.current === codeSync) return;
    prevSync.current = codeSync;
    if (!isHost || !codeSync) requestState();
  }, [codeSync, isHost, requestState]);

  // the interviewer starts out looking at the first candidate's code in private mode
  const firstCandidateId = candidates.find((p) => p.clerkId !== user?.id)?.clerkId;
  useEffect(() => {
    if (isHost && !codeSync && viewing === ME && firstCandidateId) setViewing(firstCandidateId);
    // only when the mode flips or the first candidate arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, codeSync, firstCandidateId]);

  /* ---------- joining / leaving ---------- */

  const isFullForMe = !!session && !!user && !isHost && !isCandidate && candidates.length >= maxCandidates;

  // join as a candidate once (the session object is refetched every few seconds, so guard with a ref)
  const joinAttempted = useRef(false);
  useEffect(() => {
    if (!session || !user || loadingSession || joinAttempted.current) return;
    if (isHost || isCandidate || !isActive || isFullForMe) return;
    joinAttempted.current = true;
    joinSessionMutation.mutate(id, { onSuccess: () => refetch() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, user, loadingSession, isHost, isCandidate, isActive, isFullForMe, id]);

  // send everyone back to the dashboard once the session has ended
  useEffect(() => {
    if (!session || loadingSession) return;
    if (session.status === "completed") navigate("/dashboard");
  }, [session, loadingSession, navigate]);

  // load the starter code once the problem is known, unless someone's code already arrived
  useEffect(() => {
    if (codeInitialized.current || !problemData) return;
    codeInitialized.current = true;
    setCode(problemData.starterCode?.[languageRef.current] || "");
  }, [problemData]);

  // the interviewer switched problems: everyone starts over on the new starter code
  const problemId = problemData?.id;
  const prevProblemId = useRef(null);
  useEffect(() => {
    if (!problemId) return;
    const prev = prevProblemId.current;
    prevProblemId.current = problemId;
    if (!prev || prev === problemId) return;

    const starter = problemData.starterCode?.[languageRef.current] || "";
    codeInitialized.current = true;
    setCode(starter);
    setOutput(null);
    setOutputBy(null);
    setPeers((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, code: starter, output: null, outputBy: null }])));
    // one copy of the new code goes out: the interviewer's in shared mode, each candidate's own in private mode
    if (codeSync ? isHost : !isHost) broadcastNow({ code: starter, language: languageRef.current });
    if (!isHost) toast(`New problem: ${problemData.title}`, { icon: "📝" });
    // only react to the problem itself changing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemId]);

  // live room events from the interviewer
  useEffect(() => {
    if (!channel || !hostId) return;
    const sub = channel.on(EVT_ROOM, (event) => {
      if (event.user?.id !== hostId || event.user?.id === user?.id) return;
      if (event.action === "settings" && typeof event.codeSync === "boolean") {
        setSyncOverride(event.codeSync);
        toast(event.codeSync ? "Code sync is on: everyone shares one editor" : "Code sync is off: your editor is now private", {
          icon: "⇄",
        });
        refetch();
      } else if (event.action === "problem") {
        refetch();
      } else if (event.action === "ended") {
        toast("The interviewer ended the session");
        navigate("/dashboard");
      }
    });
    return () => sub.unsubscribe();
  }, [channel, hostId, user?.id, refetch, navigate]);

  /* ---------- proctoring ---------- */

  const pickerOpen = useRef(false);
  const proctorOn = isCandidate && isActive;
  const { flagCount, report, warning, dismissWarning, sendStats } = useCandidateProctor({
    enabled: proctorOn,
    channel,
    sessionId: id,
    pausedRef: pickerOpen,
  });
  const screen = useMandatoryScreenShare({
    call,
    enabled: proctorOn,
    pausedRef: pickerOpen,
    onStopped: useCallback(() => report("screen_share_stopped"), [report]),
  });
  const fullscreen = useFullscreen({
    enabled: proctorOn,
    onExit: useCallback(() => report("fullscreen_exit"), [report]),
  });
  const { awayByUser, statsByUser } = useInterviewerAlerts({ channel, enabled: isHost, onActivity: refetch });

  // pastes from outside the editor are flagged; moving your own code around isn't
  const handlePaste = (text, { external }) => {
    if (proctorOn && external && text.length >= PASTE_FLAG_MIN_CHARS) {
      report("paste", `pasted ${text.length} characters from outside the editor`);
    }
  };
  const handleTelemetry = (stats) => {
    if (proctorOn) sendStats(stats);
  };

  // the interviewer's page checks in so a session whose interviewer left gets closed
  useEffect(() => {
    if (!isHost || !isActive) return;
    const beat = () => sessionApi.heartbeat(id).catch(() => {});
    beat();
    const timer = setInterval(beat, 30000);
    return () => clearInterval(timer);
  }, [isHost, isActive, id]);

  /* ---------- actions ---------- */

  const handleCodeChange = (value) => {
    setCode(value);
    broadcast({ code: value, language: selectedLanguage });
  };

  const handleLanguageChange = (e) => {
    const newLang = e.target.value;
    const starter = problemData?.starterCode?.[newLang] || "";
    setSelectedLanguage(newLang);
    setCode(starter);
    setOutput(null);
    setOutputBy(null);
    broadcastNow({ code: starter, language: newLang });
  };

  const handleRunCode = async () => {
    setIsRunning(true);
    if (isMobile) setMobileTab("output");
    const peerId = viewingPeer ? viewing : null;
    if (!peerId) setOutput(null);
    const result = await executeCode(displayLanguage, displayCode);
    setIsRunning(false);
    if (peerId) {
      // the interviewer ran a candidate's code: keep the result with that candidate, on this screen only
      setPeers((p) => ({ ...p, [peerId]: { ...p[peerId], output: result, outputBy: "you" } }));
      return;
    }
    setOutput(result);
    setOutputBy(null);
    broadcastRun(result, selectedLanguage); // show the result to the room (or the interviewer, in private mode)
  };

  const sendRoomEvent = (payload) =>
    channel?.sendEvent({ type: EVT_ROOM, ...payload }).catch((error) => console.error("Room event failed", error));

  const handleToggleSync = (next) => {
    if (next) {
      const from = viewingPeer ? `${viewingPeer.name || "the candidate"}'s code` : "the code in your editor";
      if (!confirm(`Turn on code sync? Everyone's editor will switch to ${from}.`)) return;
      // the code on my screen becomes the shared code
      codeInitialized.current = true;
      setCode(displayCode);
      setSelectedLanguage(displayLanguage);
      setViewing(ME);
    }
    setSyncOverride(next);
    sendRoomEvent({ action: "settings", codeSync: next });
    if (next) broadcastNow({ code: displayCode, language: displayLanguage }, "shared");
    settingsMutation.mutate(
      { id, codeSync: next },
      {
        onError: () => {
          setSyncOverride(!next);
          sendRoomEvent({ action: "settings", codeSync: !next });
        },
      }
    );
  };

  const handleChangeProblem = (problem) => {
    settingsMutation.mutate(
      { id, problem: problem.title, difficulty: problem.difficulty.toLowerCase() },
      {
        onSuccess: () => {
          setShowChangeProblem(false);
          sendRoomEvent({ action: "problem", problem: problem.title });
          refetch();
          toast.success(`Switched to ${problem.title}`);
        },
      }
    );
  };

  const handleEndSession = () => {
    if (confirm("End this session for everyone? This can't be undone.")) {
      endSessionMutation.mutate(id, {
        onSuccess: () => {
          sendRoomEvent({ action: "ended" });
          navigate("/dashboard");
        },
      });
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  if (isError || isFullForMe) {
    return (
      <div className="h-app flex flex-col bg-base-200">
        <Navbar />
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <div>
            <p className="font-medium">{isFullForMe ? "This room is full" : "Session not found"}</p>
            <p className="mt-1 text-sm muted">
              {isFullForMe
                ? `All ${maxCandidates} candidate ${maxCandidates === 1 ? "seat is" : "seats are"} taken.`
                : "The link may be wrong, or the session was removed."}
            </p>
            <button className="btn btn-sm btn-primary mt-5" onClick={() => navigate("/dashboard")}>
              Back to dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- building blocks ---------- */

  const roleLabel = isHost ? "Interviewer" : isCandidate ? "Candidate" : null;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 bg-base-100 px-4 py-3 sm:px-5">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-base font-semibold sm:text-lg">{session?.problem || "Loading…"}</h1>
          {session?.difficulty && (
            <span className={`pill ${getDifficultyPillClass(session.difficulty)}`}>
              {formatDifficulty(session.difficulty)}
            </span>
          )}
          {roleLabel && (
            <span className={`pill ${isHost ? "bg-primary/15 text-primary" : "pill-neutral"}`}>{roleLabel}</span>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs muted">
          Interviewer: {session?.host?.name || "…"} · {candidates.length}/{maxCandidates}{" "}
          {maxCandidates === 1 ? "candidate" : "candidates"}
          {problemData?.category ? ` · ${problemData.category}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isHost && isActive && (
          <>
            <label
              className="flex h-8 cursor-pointer items-center gap-2 rounded-field border border-base-300 px-3 text-sm"
              title="On: everyone shares one editor. Off: each candidate codes privately and only you can see it."
            >
              <span className="font-medium">Code sync</span>
              <input
                type="checkbox"
                className="toggle toggle-primary toggle-sm"
                checked={codeSync}
                disabled={!channel || settingsMutation.isPending}
                onChange={(e) => handleToggleSync(e.target.checked)}
              />
            </label>
            <button
              className="btn btn-sm btn-ghost border-base-300 font-medium"
              onClick={() => setShowChangeProblem(true)}
              disabled={!channel}
            >
              <ArrowLeftRightIcon className="size-3.5" />
              Change problem
            </button>
          </>
        )}
        <button className="btn btn-sm btn-ghost border-base-300 font-medium" onClick={handleCopyLink}>
          {copied ? <CheckIcon className="size-3.5 text-success" /> : <LinkIcon className="size-3.5" />}
          {copied ? "Copied" : "Invite link"}
        </button>
        {isHost && isActive && (
          <button
            onClick={handleEndSession}
            disabled={endSessionMutation.isPending}
            className="btn btn-sm btn-error btn-outline font-medium"
          >
            {endSessionMutation.isPending ? (
              <Loader2Icon className="size-3.5 animate-spin" />
            ) : (
              <LogOutIcon className="size-3.5" />
            )}
            End
          </button>
        )}
      </div>
    </div>
  );

  const problemPanel = (
    <div className="h-full overflow-y-auto bg-base-100">
      {problemData ? (
        <ProblemDetails problem={problemData} />
      ) : (
        <div className="flex h-full items-center justify-center">
          <Loader2Icon className="size-5 animate-spin muted" />
        </div>
      )}
    </div>
  );

  const otherCandidates = candidates.filter((p) => p.clerkId !== user?.id);

  const viewPicker =
    isHost && !codeSync ? (
      <select
        className="select select-xs w-auto max-w-40 border-base-300 bg-base-200 text-sm"
        value={viewing}
        onChange={(e) => setViewing(e.target.value)}
        aria-label="Whose code to view"
      >
        {otherCandidates.map((p) => (
          <option key={p.clerkId} value={p.clerkId}>
            {p.name}
          </option>
        ))}
        <option value={ME}>My scratchpad</option>
      </select>
    ) : null;

  const syncStatus = (() => {
    if (!channel) {
      return {
        dot: "bg-base-content/30",
        text: isInitializingCall ? "Connecting editor…" : "Live editor unavailable — edits stay on this device",
      };
    }
    if (codeSync && remoteTyping) return { dot: "animate-pulse bg-primary", text: `${remoteTyping} is typing…`, strong: true };
    if (codeSync) return { dot: syncConnected ? "bg-success" : "bg-warning", text: "Shared editor · everyone sees the same code" };
    if (isHost) {
      return viewingPeer
        ? { dot: "bg-info", text: `Viewing ${viewingPeer.name || "candidate"}'s code live (read-only)` }
        : { dot: "bg-base-content/40", text: "Your scratchpad · candidates can't see it" };
    }
    return { dot: "bg-info", text: "Private editor · only the interviewer can see your code" };
  })();

  const statusBar = (
    <div className="flex items-center justify-between gap-3 border-b border-base-300 bg-base-100 px-3 py-1.5 text-xs">
      <span className="flex min-w-0 items-center gap-2">
        <span className={`size-1.5 shrink-0 rounded-full ${syncStatus.dot}`} />
        <span className={`truncate ${syncStatus.strong ? "text-base-content/80" : "muted"}`}>{syncStatus.text}</span>
      </span>
      {isCandidate && flagCount > 0 && (
        <span className="flex shrink-0 items-center gap-1 text-warning" title="Reported to the interviewer">
          <AlertTriangleIcon className="size-3.5" />
          {flagCount} {flagCount === 1 ? "flag" : "flags"} reported
        </span>
      )}
    </div>
  );

  const editor = (
    <CodeEditorPanel
      selectedLanguage={displayLanguage}
      code={displayCode}
      isRunning={isRunning}
      onLanguageChange={handleLanguageChange}
      onCodeChange={handleCodeChange}
      onRunCode={handleRunCode}
      onPaste={handlePaste}
      onTelemetry={handleTelemetry}
      telemetryKey={problemData?.id}
      readOnly={!!viewingPeer}
      toolbarSlot={viewPicker}
      statusSlot={statusBar}
    />
  );

  const shownOutput = viewingPeer ? viewingPeer.output ?? null : output;
  const shownOutputBy = viewingPeer ? viewingPeer.outputBy : outputBy;
  const outputPanel = <OutputPanel output={shownOutput} caption={shownOutputBy ? `Run by ${shownOutputBy}` : null} />;

  const videoPanel = (
    <div className="h-full overflow-hidden bg-base-200 p-2 sm:p-3">
      {isInitializingCall ? (
        <div className="flex h-full items-center justify-center">
          <div className="text-center">
            <Loader2Icon className="mx-auto mb-3 size-6 animate-spin text-primary" />
            <p className="text-sm muted">Connecting to the call…</p>
          </div>
        </div>
      ) : !streamClient || !call ? (
        <div className="flex h-full items-center justify-center p-4">
          <div className="max-w-xs text-center">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-error/10">
              <PhoneOffIcon className="size-5 text-error" />
            </div>
            <p className="font-medium">Couldn't connect to the call</p>
            <p className="mt-1 text-sm muted">Check your connection and camera permissions, then reload the page.</p>
          </div>
        </div>
      ) : (
        <StreamVideo client={streamClient}>
          <StreamCall call={call}>
            <VideoCallUI
              chatClient={chatClient}
              channel={channel}
              isHost={isHost}
              hostId={hostId}
              awayByUser={awayByUser}
              flags={session?.flags}
              sharingMyScreen={screen.sharing}
              onEndSession={handleEndSession}
              integrity={
                isHost ? (
                  <IntegrityPanel
                    candidates={otherCandidates}
                    statsByUser={statsByUser}
                    awayByUser={awayByUser}
                    flags={session?.flags}
                    sessionId={id}
                    codeSync={codeSync}
                    getCode={(clerkId) =>
                      codeSync
                        ? { code, language: selectedLanguage }
                        : peers[clerkId]
                          ? { code: peers[clerkId].code, language: peers[clerkId].language || "javascript" }
                          : null
                    }
                    starterFor={(lang) => problemData?.starterCode?.[lang] || ""}
                  />
                ) : null
              }
            />
          </StreamCall>
        </StreamVideo>
      )}
    </div>
  );

  // Candidates can't see the problem or the editor until they share their entire screen
  const needsFullscreen = screen.sharing && fullscreen.supported && !fullscreen.isFullscreen;
  const screenGate =
    proctorOn && (!screen.sharing || needsFullscreen) ? (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-base-200/95 p-6 backdrop-blur-sm">
        <div className="max-w-sm text-center">
          {needsFullscreen ? (
            <>
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary/15">
                <Maximize2Icon className="size-5 text-primary" />
              </div>
              <p className="font-medium">Continue in full screen</p>
              <p className="mt-1 text-sm muted">
                The interview runs in full screen. Leaving full screen, switching tabs or switching windows is reported
                to the interviewer.
              </p>
              <button className="btn btn-primary btn-sm mt-5 font-medium" onClick={fullscreen.enter}>
                <Maximize2Icon className="size-4" />
                Enter full screen
              </button>
              <p className="mt-4 text-xs muted">Step 2 of 2 · your screen is being shared</p>
            </>
          ) : !screen.supported ? (
            <>
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-warning/15">
                <MonitorSmartphoneIcon className="size-5 text-warning" />
              </div>
              <p className="font-medium">Join from a computer</p>
              <p className="mt-1 text-sm muted">
                This interview needs screen sharing, which phones and tablets don't support. Open the invite link in
                Chrome, Edge or Firefox on a laptop or desktop.
              </p>
            </>
          ) : (
            <>
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary/15">
                <MonitorIcon className="size-5 text-primary" />
              </div>
              <p className="font-medium">Share your entire screen to start</p>
              <p className="mt-1 text-sm muted">
                The interviewer sees your screen for the whole interview. Switching tabs or windows is reported to them.
              </p>
              <button
                className="btn btn-primary btn-sm mt-5 font-medium"
                onClick={screen.start}
                disabled={!call || screen.starting}
              >
                {screen.starting || !call ? <Loader2Icon className="size-4 animate-spin" /> : <MonitorIcon className="size-4" />}
                {!call ? "Connecting…" : screen.starting ? "Waiting for you…" : "Share entire screen"}
              </button>
              {screen.error && <p className="mt-3 text-sm text-error">{screen.error}</p>}
              <p className="mt-4 text-xs muted">Step 1 of 2 · in the browser's picker, choose "Entire screen".</p>
            </>
          )}
        </div>
      </div>
    ) : null;

  // shown to the candidate when they come back from a tab/window switch etc.
  const warningModal =
    proctorOn && warning ? (
      <div className="modal modal-open modal-bottom sm:modal-middle" role="alertdialog" aria-modal="true">
        <div className="modal-box max-w-sm border border-error/40 bg-base-100 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-error/15">
            <AlertTriangleIcon className="size-6 text-error" />
          </div>
          <h3 className="font-semibold">Warning: {WARNING_TEXT[warning.kind] || "Unusual activity detected."}</h3>
          <p className="mt-2 text-sm muted">
            {warning.durationMs ? `You were away for ${formatDuration(warning.durationMs)}. ` : ""}
            This has been reported to the interviewer. Stay on this tab, in full screen, until the interview ends.
          </p>
          <p className="mt-3 text-sm font-medium text-error">
            {flagCount} {flagCount === 1 ? "warning" : "warnings"} so far
          </p>
          <button className="btn btn-error btn-sm mt-5 w-full font-medium" onClick={dismissWarning}>
            I understand
          </button>
        </div>
      </div>
    ) : null;

  const changeProblemModal = showChangeProblem ? (
    <ChangeProblemModal
      isOpen
      onClose={() => setShowChangeProblem(false)}
      currentProblem={session?.problem}
      onConfirm={handleChangeProblem}
      isSaving={settingsMutation.isPending}
    />
  ) : null;

  /* ---------- layouts ---------- */

  if (isMobile) {
    return (
      <div className="h-app flex flex-col bg-base-200">
        <Navbar />
        {header}
        <MobileTabs
          active={mobileTab}
          onChange={setMobileTab}
          tabs={[
            { id: "call", label: "Call" },
            { id: "problem", label: "Problem" },
            { id: "code", label: "Code" },
            { id: "output", label: "Output" },
          ]}
        />
        {/* all panes stay mounted so the call and editor keep their state while switching tabs */}
        <div className="relative min-h-0 flex-1">
          <div className={`absolute inset-0 ${mobileTab === "call" ? "" : "hidden"}`}>{videoPanel}</div>
          <div className={`absolute inset-0 ${mobileTab === "problem" ? "" : "hidden"}`}>{problemPanel}</div>
          <div className={`absolute inset-0 ${mobileTab === "code" ? "" : "hidden"}`}>{editor}</div>
          <div className={`absolute inset-0 ${mobileTab === "output" ? "" : "hidden"}`}>{outputPanel}</div>
          {screenGate}
        </div>
        {changeProblemModal}
        {warningModal}
      </div>
    );
  }

  const hHandle =
    "h-px bg-base-300 transition-colors hover:bg-primary data-[resize-handle-state=drag]:bg-primary";
  const vHandle =
    "w-px bg-base-300 transition-colors hover:bg-primary data-[resize-handle-state=drag]:bg-primary";

  return (
    <div className="h-app flex flex-col bg-base-200">
      <Navbar />
      {header}
      <div className="relative min-h-0 flex-1">
        <PanelGroup direction="horizontal">
          <Panel defaultSize={isHost ? 45 : 55} minSize={30}>
            <PanelGroup direction="vertical">
              <Panel defaultSize={38} minSize={15}>
                {problemPanel}
              </Panel>
              <PanelResizeHandle className={hHandle} />
              <Panel defaultSize={42} minSize={20}>
                {editor}
              </Panel>
              <PanelResizeHandle className={hHandle} />
              <Panel defaultSize={20} minSize={10}>
                {outputPanel}
              </Panel>
            </PanelGroup>
          </Panel>

          <PanelResizeHandle className={vHandle} />

          <Panel defaultSize={isHost ? 55 : 45} minSize={25}>
            {videoPanel}
          </Panel>
        </PanelGroup>
        {screenGate}
      </div>
      {changeProblemModal}
      {warningModal}
    </div>
  );
}

export default SessionPage;
