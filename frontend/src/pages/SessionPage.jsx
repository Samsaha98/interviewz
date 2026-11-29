import { useUser } from "@clerk/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { CheckIcon, LinkIcon, Loader2Icon, LogOutIcon, PhoneOffIcon } from "lucide-react";
import { StreamCall, StreamVideo } from "@stream-io/video-react-sdk";
import toast from "react-hot-toast";

import { useEndSession, useJoinSession, useSessionById } from "../hooks/useSessions";
import useStreamClient from "../hooks/useStreamClient";
import useIsMobile from "../hooks/useIsMobile";
import useCodeSync from "../hooks/useCodeSync";
import { LANGUAGE_CONFIG, PROBLEMS } from "../data/problems";
import { executeCode } from "../lib/piston";
import { formatDifficulty, getDifficultyPillClass } from "../lib/utils";
import Navbar from "../components/Navbar";
import CodeEditorPanel from "../components/CodeEditorPanel";
import OutputPanel from "../components/OutputPanel";
import MobileTabs from "../components/MobileTabs";
import VideoCallUI from "../components/VideoCallUI";
import { ProblemDetails } from "../components/ProblemDescription";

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

  const { data: sessionData, isLoading: loadingSession, isError, refetch } = useSessionById(id);
  const joinSessionMutation = useJoinSession();
  const endSessionMutation = useEndSession();

  const session = sessionData?.session;
  const isHost = session?.host?.clerkId === user?.id;
  const isParticipant = session?.participant?.clerkId === user?.id;

  const { call, channel, chatClient, isInitializingCall, streamClient } = useStreamClient(
    session,
    loadingSession,
    isHost,
    isParticipant
  );

  const problemData = session?.problem
    ? Object.values(PROBLEMS).find((p) => p.title === session.problem)
    : null;

  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [code, setCode] = useState("");

  // latest values for the sync hook (answers "what's the current code?" requests)
  const codeRef = useRef(code);
  const languageRef = useRef(selectedLanguage);
  codeRef.current = code;
  languageRef.current = selectedLanguage;
  const codeInitialized = useRef(false);

  const { connected: syncConnected, remoteTyping, broadcast, broadcastNow, broadcastRun } = useCodeSync({
    channel,
    myId: user?.id,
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
  });

  // auto-join if the user is neither host nor participant
  useEffect(() => {
    if (!session || !user || loadingSession) return;
    if (isHost || isParticipant) return;
    if (session.status !== "active" || session.participant) return;

    joinSessionMutation.mutate(id, { onSuccess: refetch });
    // mutation/refetch are left out on purpose to avoid an infinite join loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, user, loadingSession, isHost, isParticipant, id]);

  // send everyone back to the dashboard once the session has ended
  useEffect(() => {
    if (!session || loadingSession) return;
    if (session.status === "completed") navigate("/dashboard");
  }, [session, loadingSession, navigate]);

  // load the starter code once the problem is known, unless the partner's code already arrived
  useEffect(() => {
    if (codeInitialized.current || !problemData) return;
    codeInitialized.current = true;
    setCode(problemData.starterCode?.[languageRef.current] || "");
  }, [problemData]);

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
    setOutput(null);
    if (isMobile) setMobileTab("output");
    const result = await executeCode(selectedLanguage, code);
    setOutput(result);
    setOutputBy(null);
    setIsRunning(false);
    broadcastRun(result, selectedLanguage); // show the result on the partner's screen too
  };

  const handleEndSession = () => {
    if (confirm("End this session for everyone? This can't be undone.")) {
      endSessionMutation.mutate(id, { onSuccess: () => navigate("/dashboard") });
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

  const isFullForMe = session && !isHost && !isParticipant && session.participant;

  if (isError || isFullForMe) {
    return (
      <div className="h-app flex flex-col bg-base-200">
        <Navbar />
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <div>
            <p className="font-medium">{isFullForMe ? "This room is full" : "Session not found"}</p>
            <p className="mt-1 text-sm muted">
              {isFullForMe
                ? "Interview rooms hold two people and both seats are taken."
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
        </div>
        <p className="mt-0.5 truncate text-xs muted">
          Host: {session?.host?.name || "…"} · {session?.participant ? 2 : 1}/2 in room
          {problemData?.category ? ` · ${problemData.category}` : ""}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button className="btn btn-sm btn-ghost border-base-300 font-medium" onClick={handleCopyLink}>
          {copied ? <CheckIcon className="size-3.5 text-success" /> : <LinkIcon className="size-3.5" />}
          {copied ? "Copied" : "Invite link"}
        </button>
        {isHost && session?.status === "active" && (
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

  const editor = (
    <CodeEditorPanel
      selectedLanguage={selectedLanguage}
      code={code}
      isRunning={isRunning}
      onLanguageChange={handleLanguageChange}
      onCodeChange={handleCodeChange}
      onRunCode={handleRunCode}
      statusSlot={
        <div className="flex items-center gap-2 border-b border-base-300 bg-base-100 px-3 py-1.5 text-xs">
          {!channel ? (
            <>
              <span className="size-1.5 rounded-full bg-base-content/30" />
              <span className="muted">
                {isInitializingCall ? "Connecting shared editor…" : "Shared editor unavailable — edits stay on this device"}
              </span>
            </>
          ) : remoteTyping ? (
            <>
              <span className="size-1.5 animate-pulse rounded-full bg-primary" />
              <span className="text-base-content/80">{remoteTyping} is typing…</span>
            </>
          ) : (
            <>
              <span className={`size-1.5 rounded-full ${syncConnected ? "bg-success" : "bg-warning"}`} />
              <span className="muted">Shared editor · both people see the same code</span>
            </>
          )}
        </div>
      }
    />
  );

  const outputPanel = (
    <OutputPanel output={output} caption={outputBy ? `Run by ${outputBy}` : null} />
  );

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
            <p className="mt-1 text-sm muted">
              Check your connection and camera permissions, then reload the page.
            </p>
          </div>
        </div>
      ) : (
        <StreamVideo client={streamClient}>
          <StreamCall call={call}>
            <VideoCallUI chatClient={chatClient} channel={channel} />
          </StreamCall>
        </StreamVideo>
      )}
    </div>
  );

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
        </div>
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
      <div className="min-h-0 flex-1">
        <PanelGroup direction="horizontal">
          <Panel defaultSize={55} minSize={30}>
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

          <Panel defaultSize={45} minSize={25}>
            {videoPanel}
          </Panel>
        </PanelGroup>
      </div>
    </div>
  );
}

export default SessionPage;
