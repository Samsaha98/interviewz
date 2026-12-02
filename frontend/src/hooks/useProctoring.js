import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { sessionApi } from "../api/sessions";

/*
 * Proctoring: the candidate's browser watches for tab/window switches, stopped screen
 * sharing and large pastes. Each one is
 *   1. sent live to the interviewer as a custom event on the session's chat channel, and
 *   2. saved on the session (POST /sessions/:id/flags) so it shows up in the activity log.
 */

export const EVT_PROCTOR = "interviewz_proctor";

export const FLAG_TEXT = {
  tab_switch: "switched to another tab",
  window_switch: "left the browser window",
  screen_share_stopped: "stopped sharing their screen",
  paste: "pasted into the editor",
  fullscreen_exit: "exited full screen",
};

// what the candidate is told when they come back
export const WARNING_TEXT = {
  tab_switch: "You switched to another tab.",
  window_switch: "You left the interview window.",
  fullscreen_exit: "You exited full screen.",
  screen_share_stopped: "You stopped sharing your screen.",
};

export const fullscreenSupported = () =>
  typeof document !== "undefined" && typeof document.documentElement?.requestFullscreen === "function";

export const formatDuration = (ms) => {
  if (ms == null) return "";
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};

const BLUR_SETTLE_MS = 200; // let visibilitychange land first so a tab switch isn't logged twice

/**
 * Candidate side.
 * @param {object}  opts
 * @param {boolean} opts.enabled    proctoring on (candidate, in an active session)
 * @param {object}  opts.channel    Stream Chat channel
 * @param {string}  opts.sessionId
 * @param {object}  opts.pausedRef  ref that is true while the browser's screen picker is open
 */
export function useCandidateProctor({ enabled, channel, sessionId, pausedRef }) {
  const [flagCount, setFlagCount] = useState(0);
  const [away, setAway] = useState(false);
  const [warning, setWarning] = useState(null); // { kind, durationMs } shown to the candidate on return
  const episode = useRef(null); // { kind, start, flagId: Promise<string|null> }
  const live = useRef({ channel, sessionId });
  live.current = { channel, sessionId };

  const send = (payload) =>
    live.current.channel?.sendEvent({ type: EVT_PROCTOR, ...payload }).catch(() => {});

  const save = (kind, detail) =>
    sessionApi
      .addFlag({ id: live.current.sessionId, kind, detail })
      .then((res) => res.flag?._id || null)
      .catch(() => null);

  const startAway = useCallback((kind) => {
    if (episode.current) return;
    const detail = FLAG_TEXT[kind];
    episode.current = { kind, start: Date.now(), flagId: save(kind, detail) };
    setAway(true);
    setFlagCount((n) => n + 1);
    send({ phase: "start", kind, detail });
  }, []);

  const endAway = useCallback(() => {
    const ep = episode.current;
    if (!ep) return;
    episode.current = null;
    setAway(false);
    const durationMs = Date.now() - ep.start;
    send({ phase: "end", kind: ep.kind, durationMs });
    setWarning({ kind: ep.kind, durationMs });
    ep.flagId.then((flagId) => {
      if (flagId) sessionApi.closeFlag({ id: live.current.sessionId, flagId, durationMs }).catch(() => {});
    });
  }, []);

  // one-off events (stopped sharing, big paste)
  const report = useCallback((kind, detail = FLAG_TEXT[kind]) => {
    setFlagCount((n) => n + 1);
    save(kind, detail);
    send({ phase: "once", kind, detail });
    if (WARNING_TEXT[kind]) setWarning({ kind });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let blurTimer = null;

    const check = () => {
      if (pausedRef?.current) return;
      if (document.visibilityState === "hidden") startAway("tab_switch");
      else if (!document.hasFocus()) startAway("window_switch");
      else endAway();
    };
    const onVisibility = () => {
      clearTimeout(blurTimer);
      check();
    };
    const onBlur = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(check, BLUR_SETTLE_MS);
    };
    const onFocus = () => {
      clearTimeout(blurTimer);
      check();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(blurTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, pausedRef, startAway, endAway]);

  // editing telemetry for the interviewer's integrity panel (throttled)
  const lastStats = useRef(0);
  const statsTimer = useRef(null);
  const sendStats = useCallback((stats) => {
    clearTimeout(statsTimer.current);
    const wait = Math.max(0, 3000 - (Date.now() - lastStats.current));
    statsTimer.current = setTimeout(() => {
      lastStats.current = Date.now();
      send({ phase: "stats", stats });
    }, wait);
  }, []);
  useEffect(() => () => clearTimeout(statsTimer.current), []);

  return { flagCount, away, report, warning, dismissWarning: () => setWarning(null), sendStats };
}

/**
 * Candidate side: the interview runs in full screen. Leaving it (Esc, F11) is reported.
 * @param {object}   opts
 * @param {boolean}  opts.enabled
 * @param {Function} opts.onExit   left full screen after having entered it
 */
export function useFullscreen({ enabled, onExit }) {
  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== "undefined" && !!document.fullscreenElement);
  const wasFullscreen = useRef(false);
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  useEffect(() => {
    if (!enabled) return;
    const onChange = () => {
      const on = !!document.fullscreenElement;
      setIsFullscreen(on);
      if (on) {
        wasFullscreen.current = true;
      } else if (wasFullscreen.current) {
        wasFullscreen.current = false;
        // switching tabs also drops full screen; that's already reported as a tab switch
        setTimeout(() => {
          if (document.visibilityState === "visible") onExitRef.current?.();
        }, 150);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [enabled]);

  // leave full screen when the interview page closes
  useEffect(() => {
    if (!enabled) return;
    return () => {
      wasFullscreen.current = false;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [enabled]);

  const enter = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      return true;
    } catch {
      return false;
    }
  }, []);

  return { isFullscreen, enter, supported: fullscreenSupported() };
}

/**
 * Interviewer side: live alerts + who is away right now.
 * @param {object}   opts
 * @param {object}   opts.channel
 * @param {boolean}  opts.enabled     interviewer?
 * @param {Function} opts.onActivity  called after any event (e.g. to refetch the saved log)
 */
export function useInterviewerAlerts({ channel, enabled, onActivity }) {
  const [awayByUser, setAwayByUser] = useState({}); // userId -> { kind, since }
  const [statsByUser, setStatsByUser] = useState({}); // userId -> editing telemetry
  const onActivityRef = useRef(onActivity);
  onActivityRef.current = onActivity;

  useEffect(() => {
    if (!channel || !enabled) return;

    const sub = channel.on(EVT_PROCTOR, (event) => {
      const userId = event.user?.id;
      if (!userId) return;
      const name = event.user?.name || "A candidate";
      const text = FLAG_TEXT[event.kind] || "did something unusual";

      if (event.phase === "stats") {
        setStatsByUser((m) => ({ ...m, [userId]: { ...event.stats, name } }));
        return;
      }

      if (event.phase === "start") {
        setAwayByUser((m) => ({ ...m, [userId]: { kind: event.kind, since: Date.now() } }));
        toast.error(`${name} ${text}`, { id: `proctor-${userId}`, duration: 6000 });
      } else if (event.phase === "end") {
        setAwayByUser((m) => {
          const next = { ...m };
          delete next[userId];
          return next;
        });
        toast(`${name} is back · away for ${formatDuration(event.durationMs)}`, {
          id: `proctor-${userId}`,
          icon: "↩",
          duration: 4000,
        });
      } else {
        toast.error(`${name} ${event.detail || text}`, { duration: 6000 });
      }
      // the candidate saves the flag at the same moment; give it a beat before reloading the log
      setTimeout(() => onActivityRef.current?.(), 1200);
    });

    return () => sub.unsubscribe();
  }, [channel, enabled]);

  return { awayByUser, statsByUser };
}
