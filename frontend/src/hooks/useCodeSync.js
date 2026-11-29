import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Real-time editor sync for a two-person session, sent as custom events on the
 * session's Stream Chat channel (both people are already members of it).
 *
 * Model: last write wins. Each edit is debounced and the full editor state is sent;
 * the receiver applies it as a minimal diff so their cursor stays where it was.
 * A newcomer asks for the current state when they connect, and anyone in the room replies.
 */

const EVT_STATE = "interviewz_code_state"; // full editor state (chunked)
const EVT_REQUEST = "interviewz_code_request"; // "send me what you have"
const EVT_RUN = "interviewz_run_result"; // someone ran the code

const SEND_DELAY_MS = 250;
const CHUNK_SIZE = 3000; // characters per event, keeps each payload small
const MAX_OUTPUT = 3000;

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * @param {object}   opts
 * @param {object}   opts.channel      Stream Chat channel (null until connected)
 * @param {string}   opts.myId         current user's id (Clerk id == Stream user id)
 * @param {Function} opts.getState     () => ({ code, language }) — latest local state
 * @param {Function} opts.onRemoteState ({ code, language, from }) => void
 * @param {Function} opts.onRemoteRun  ({ output, language, from }) => void
 */
export default function useCodeSync({ channel, myId, getState, onRemoteState, onRemoteRun }) {
  const [connected, setConnected] = useState(false);
  const [remoteTyping, setRemoteTyping] = useState(null); // name of the other person while they type

  const sendTimer = useRef(null);
  const typingTimer = useRef(null);
  const pending = useRef({}); // id -> { parts: [], received, total, meta }
  const lastAppliedAt = useRef(0); // sender timestamp of the newest state applied

  // keep callbacks in refs so the channel listeners never go stale
  const getStateRef = useRef(getState);
  const onRemoteStateRef = useRef(onRemoteState);
  const onRemoteRunRef = useRef(onRemoteRun);
  getStateRef.current = getState;
  onRemoteStateRef.current = onRemoteState;
  onRemoteRunRef.current = onRemoteRun;

  const sendState = useCallback(
    async (state) => {
      if (!channel) return;
      const { code = "", language } = state;
      const id = newId();
      const sentAt = Date.now();
      const total = Math.max(1, Math.ceil(code.length / CHUNK_SIZE));
      try {
        for (let i = 0; i < total; i++) {
          await channel.sendEvent({
            type: EVT_STATE,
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

  // immediate broadcast (language switch, reset) — cancels any queued edit
  const broadcastNow = useCallback(
    (state) => {
      clearTimeout(sendTimer.current);
      sendState(state);
    },
    [sendState]
  );

  const broadcastRun = useCallback(
    (output, language) => {
      if (!channel || !output) return;
      const trim = (s) => (s && s.length > MAX_OUTPUT ? `${s.slice(0, MAX_OUTPUT)}\n… (truncated)` : s);
      channel
        .sendEvent({
          type: EVT_RUN,
          language,
          success: !!output.success,
          output: trim(output.output || ""),
          error: trim(output.error || ""),
        })
        .catch((error) => console.error("Run result sync failed", error));
    },
    [channel]
  );

  useEffect(() => {
    if (!channel || !myId) return;

    const isMine = (event) => event.user?.id === myId;
    const nameOf = (event) => event.user?.name || "Your partner";

    const showTyping = (event) => {
      setRemoteTyping(nameOf(event));
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setRemoteTyping(null), 1500);
    };

    const stateSub = channel.on(EVT_STATE, (event) => {
      if (isMine(event)) return;

      const { sync_id: id, index, total, chunk = "", language, sent_at: sentAt = 0 } = event;
      const entry = (pending.current[id] ||= { parts: new Array(total), received: 0 });
      if (entry.parts[index] === undefined) {
        entry.parts[index] = chunk;
        entry.received += 1;
      }
      if (entry.received < total) return;

      delete pending.current[id];
      if (sentAt < lastAppliedAt.current) return; // an older update arrived late
      lastAppliedAt.current = sentAt;

      showTyping(event);
      onRemoteStateRef.current?.({ code: entry.parts.join(""), language, from: nameOf(event) });
    });

    const requestSub = channel.on(EVT_REQUEST, (event) => {
      if (isMine(event)) return;
      const state = getStateRef.current?.();
      if (state) sendState(state);
    });

    const runSub = channel.on(EVT_RUN, (event) => {
      if (isMine(event)) return;
      onRemoteRunRef.current?.({
        output: { success: event.success, output: event.output, error: event.error },
        language: event.language,
        from: nameOf(event),
      });
    });

    setConnected(true);
    // ask whoever is already in the room for the current code
    channel.sendEvent({ type: EVT_REQUEST }).catch((error) => console.error("Code sync request failed", error));

    return () => {
      stateSub.unsubscribe();
      requestSub.unsubscribe();
      runSub.unsubscribe();
      clearTimeout(sendTimer.current);
      clearTimeout(typingTimer.current);
      pending.current = {};
      setConnected(false);
    };
  }, [channel, myId, sendState]);

  return { connected, remoteTyping, broadcast, broadcastNow, broadcastRun };
}
