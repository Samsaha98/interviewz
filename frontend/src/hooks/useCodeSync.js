import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Real-time editor sync, sent as custom events on the session's Stream Chat channel
 * (everyone in the session is a member of it).
 *
 * Two modes, picked by the interviewer:
 *  - shared  (code sync ON):  one editor for the whole room. Last write wins; each edit is
 *    debounced and the full text is sent, and receivers apply it as a minimal diff so their
 *    cursor stays put.
 *  - private (code sync OFF): every candidate has their own editor. Candidates still stream
 *    their code, but only the interviewer's client keeps it (per candidate) and other
 *    candidates ignore it.
 *
 * A newcomer asks for the current state when they connect; one person in the room answers.
 */

const EVT_STATE = "interviewz_code_state"; // editor state (chunked)
const EVT_REQUEST = "interviewz_code_request"; // "send me what you have"
const EVT_RUN = "interviewz_run_result"; // someone ran their code

const SEND_DELAY_MS = 250;
const CHUNK_SIZE = 3000; // characters per event, keeps each payload small
const MAX_OUTPUT = 3000;

// what scope my own edits go out under (null = don't send: the interviewer's own scratch code in private mode)
const scopeFor = ({ shared, isHost }) => (shared ? "shared" : isHost ? null : "private");

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * @param {object}   opts
 * @param {object}   opts.channel        Stream Chat channel (null until connected)
 * @param {string}   opts.myId           current user's id (Clerk id == Stream user id)
 * @param {boolean}  opts.isHost         interviewer?
 * @param {boolean}  opts.shared         code sync on?
 * @param {Function} opts.getState       () => ({ code, language }) | null — my latest editor state
 * @param {Function} opts.onRemoteState  ({ code, language, from }) => void — shared editor update
 * @param {Function} opts.onRemoteRun    ({ output, language, from }) => void — shared run result
 * @param {Function} opts.onPeerState    ({ userId, name, code, language }) => void — (interviewer) a candidate's private code
 * @param {Function} opts.onPeerRun      ({ userId, name, output, language }) => void — (interviewer) a candidate's private run
 */
export default function useCodeSync({
  channel,
  myId,
  isHost,
  shared,
  getState,
  onRemoteState,
  onRemoteRun,
  onPeerState,
  onPeerRun,
}) {
  const [connected, setConnected] = useState(false);
  const [remoteTyping, setRemoteTyping] = useState(null); // who is typing in the shared editor

  const sendTimer = useRef(null);
  const typingTimer = useRef(null);
  const replyTimer = useRef(null);
  const pending = useRef({}); // id -> { parts: [], received }
  const lastAppliedAt = useRef({}); // stream key -> sender timestamp of the newest state applied

  // keep the latest options in a ref so the channel listeners never go stale
  const opts = useRef({});
  opts.current = { isHost, shared, getState, onRemoteState, onRemoteRun, onPeerState, onPeerRun };

  const sendState = useCallback(
    async (state, scope = scopeFor(opts.current)) => {
      if (!channel || !scope || !state) return;
      const { code = "", language } = state;
      const id = newId();
      const sentAt = Date.now();
      const total = Math.max(1, Math.ceil(code.length / CHUNK_SIZE));
      try {
        for (let i = 0; i < total; i++) {
          await channel.sendEvent({
            type: EVT_STATE,
            scope,
            sync_id: id,
            sent_at: sentAt,
            index: i,
            total,
            language,
            chunk: code.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          });
        }
      } catch (error) {
        console.error("Code sync send failed", error);
      }
    },
    [channel]
  );

  // debounced broadcast for local edits
  const broadcast = useCallback(
    (state) => {
      clearTimeout(sendTimer.current);
      sendTimer.current = setTimeout(() => sendState(state), SEND_DELAY_MS);
    },
    [sendState]
  );

  // immediate broadcast (language switch, turning sync on) — cancels any queued edit
  const broadcastNow = useCallback(
    (state, scope) => {
      clearTimeout(sendTimer.current);
      sendState(state, scope);
    },
    [sendState]
  );

  const broadcastRun = useCallback(
    (output, language) => {
      const scope = scopeFor(opts.current);
      if (!channel || !output || !scope) return;
      const trim = (s) => (s && s.length > MAX_OUTPUT ? `${s.slice(0, MAX_OUTPUT)}\n… (truncated)` : s);
      channel
        .sendEvent({
          type: EVT_RUN,
          scope,
          language,
          success: !!output.success,
          output: trim(output.output || ""),
          error: trim(output.error || ""),
        })
        .catch((error) => console.error("Run result sync failed", error));
    },
    [channel]
  );

  // ask the room for the current code (on connect, and when the interviewer switches modes)
  const requestState = useCallback(() => {
    if (!channel) return;
    channel
      .sendEvent({ type: EVT_REQUEST, scope: opts.current.shared ? "shared" : "private" })
      .catch((error) => console.error("Code sync request failed", error));
  }, [channel]);

  useEffect(() => {
    if (!channel || !myId) return;

    const isMine = (event) => event.user?.id === myId;
    const nameOf = (event) => event.user?.name || "Someone";

    const showTyping = (event) => {
      setRemoteTyping(nameOf(event));
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setRemoteTyping(null), 1500);
    };

    const stateSub = channel.on(EVT_STATE, (event) => {
      if (isMine(event)) return;
      const scope = event.scope || "shared";
      const o = opts.current;
      // a shared-state reply is on its way: no need for me to answer the same request
      if (scope === "shared") clearTimeout(replyTimer.current);

      const forMe = scope === "shared" ? o.shared : !o.shared && o.isHost;
      if (!forMe) return;

      const { sync_id: id, index, total, chunk = "", language, sent_at: sentAt = 0 } = event;
      const entry = (pending.current[id] ||= { parts: new Array(total), received: 0 });
      if (entry.parts[index] === undefined) {
        entry.parts[index] = chunk;
        entry.received += 1;
      }
      if (entry.received < total) return;
      delete pending.current[id];

      const key = scope === "shared" ? "shared" : `private:${event.user?.id}`;
      if (sentAt < (lastAppliedAt.current[key] || 0)) return; // an older update arrived late
      lastAppliedAt.current[key] = sentAt;

      const code = entry.parts.join("");
      if (scope === "shared") {
        showTyping(event);
        o.onRemoteState?.({ code, language, from: nameOf(event) });
      } else {
        o.onPeerState?.({ userId: event.user?.id, name: nameOf(event), code, language });
      }
    });

    const requestSub = channel.on(EVT_REQUEST, (event) => {
      if (isMine(event)) return;
      const o = opts.current;
      const state = o.getState?.();
      if (!state) return;

      if (event.scope === "private") {
        // the interviewer wants every candidate's private code
        if (!o.shared && !o.isHost) sendState(state, "private");
        return;
      }
      if (!o.shared) return;
      // shared: one answer is enough. The interviewer answers right away; others wait a
      // random moment and stay quiet if someone else answered first.
      clearTimeout(replyTimer.current);
      const delay = o.isHost ? 0 : 300 + Math.random() * 700;
      replyTimer.current = setTimeout(() => sendState(opts.current.getState?.(), "shared"), delay);
    });

    const runSub = channel.on(EVT_RUN, (event) => {
      if (isMine(event)) return;
      const o = opts.current;
      const output = { success: event.success, output: event.output, error: event.error };
      const scope = event.scope || "shared";
      if (scope === "shared" && o.shared) {
        o.onRemoteRun?.({ output, language: event.language, from: nameOf(event) });
      } else if (scope === "private" && o.isHost) {
        o.onPeerRun?.({ userId: event.user?.id, name: nameOf(event), output, language: event.language });
      }
    });

    setConnected(true);
    requestState();

    return () => {
      stateSub.unsubscribe();
      requestSub.unsubscribe();
      runSub.unsubscribe();
      clearTimeout(sendTimer.current);
      clearTimeout(typingTimer.current);
      clearTimeout(replyTimer.current);
      pending.current = {};
      setConnected(false);
    };
  }, [channel, myId, sendState, requestState]);

  return { connected, remoteTyping, broadcast, broadcastNow, broadcastRun, requestState };
}
