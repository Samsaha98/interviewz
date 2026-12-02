import { useCallback, useEffect, useRef, useState } from "react";
import { CallingState } from "@stream-io/video-react-sdk";

/*
 * Candidates must share their entire screen for the whole interview.
 *
 * Browsers only open the screen picker in response to a click (or right after one), so we
 * try once automatically as soon as the call is joined — that works when the candidate just
 * clicked "Join" — and otherwise the UI shows a blocking "Share your screen" button.
 */

export const screenShareSupported = () =>
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

const DISPLAY_OPTIONS = {
  video: { displaySurface: "monitor" }, // pre-select "Entire screen" in Chrome/Edge
  audio: false,
  monitorTypeSurfaces: "include",
  selfBrowserSurface: "exclude",
  surfaceSwitching: "exclude",
};

const errorMessage = (error) => {
  if (error?.name === "NotAllowedError") return "Screen sharing was blocked or cancelled. Click the button and pick your entire screen.";
  if (error?.name === "InvalidStateError") return null; // no click to go on: just show the button
  return "Couldn't start screen sharing. Check your browser's permissions and try again.";
};

/**
 * @param {object}   opts
 * @param {object}   opts.call        Stream call (null until joined)
 * @param {boolean}  opts.enabled     candidate in an active session
 * @param {object}   opts.pausedRef   set to true while the picker is open (proctoring ignores that blur)
 * @param {Function} opts.onStopped   the candidate stopped sharing after having shared
 */
export default function useMandatoryScreenShare({ call, enabled, pausedRef, onStopped }) {
  const [sharing, setSharing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const wasSharing = useRef(false);
  const autoTried = useRef(false);
  const onStoppedRef = useRef(onStopped);
  onStoppedRef.current = onStopped;

  const start = useCallback(async () => {
    if (!call || !screenShareSupported()) return;
    setStarting(true);
    setError(null);
    if (pausedRef) pausedRef.current = true;
    try {
      call.screenShare.setDefaultConstraints(DISPLAY_OPTIONS);
      await call.screenShare.enable();

      // insist on the entire screen, not a single tab or window
      const track = call.screenShare.state.mediaStream?.getVideoTracks()[0];
      const surface = track?.getSettings?.().displaySurface;
      if (surface && surface !== "monitor") {
        wasSharing.current = false; // a rejected pick isn't "stopped sharing"
        await call.screenShare.disable(true);
        setError(`You shared a ${surface === "browser" ? "tab" : "window"}. Please share your entire screen.`);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStarting(false);
      // the picker's blur/focus events settle a moment after it closes
      setTimeout(() => {
        if (pausedRef) pausedRef.current = false;
      }, 500);
    }
  }, [call, pausedRef]);

  // follow the real sharing state (also catches the browser's own "Stop sharing" bar)
  useEffect(() => {
    if (!call || !enabled) return;
    const sub = call.screenShare.state.status$.subscribe((status) => {
      const on = status === "enabled";
      setSharing(on);
      if (on) {
        wasSharing.current = true;
      } else if (wasSharing.current) {
        wasSharing.current = false;
        // leaving the call also ends the share; that isn't something to flag
        if (call.state.callingState === CallingState.JOINED) onStoppedRef.current?.();
      }
    });
    return () => sub.unsubscribe();
  }, [call, enabled]);

  // one automatic attempt right after joining
  useEffect(() => {
    if (!call || !enabled || autoTried.current || !screenShareSupported()) return;
    autoTried.current = true;
    start();
  }, [call, enabled, start]);

  return { sharing, starting, error, start, supported: screenShareSupported() };
}
