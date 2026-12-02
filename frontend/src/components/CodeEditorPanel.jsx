import Editor from "@monaco-editor/react";
import { useEffect, useRef } from "react";
import { Loader2Icon, PlayIcon } from "lucide-react";
import { LANGUAGE_CONFIG } from "../data/problems";
import useIsMobile from "../hooks/useIsMobile";

// Replace only the changed middle part of the text, so the local cursor and
// selection stay put when the code is updated from outside (e.g. the other person typing).
function applyMinimalEdit(editor, next) {
  const model = editor.getModel();
  if (!model) return;
  const prev = model.getValue();
  if (prev === next) return;

  let start = 0;
  const maxStart = Math.min(prev.length, next.length);
  while (start < maxStart && prev[start] === next[start]) start++;

  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev--;
    endNext--;
  }

  const from = model.getPositionAt(start);
  const to = model.getPositionAt(endPrev);
  const edit = {
    range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column },
    text: next.slice(start, endNext),
  };
  // executeEdits is ignored while the editor is read-only (interviewer watching a candidate),
  // so edit the model directly in that case
  if (editor.getRawOptions().readOnly) model.pushEditOperations([], [edit], () => null);
  else editor.executeEdits("external", [edit]);
}

function CodeEditorPanel({
  selectedLanguage,
  code,
  isRunning,
  onLanguageChange,
  onCodeChange,
  onRunCode,
  statusSlot = null,
  toolbarSlot = null,
  readOnly = false,
  onPaste, // (text, { external }) => void
  onTelemetry, // (stats) => void — how the code got into the editor
  telemetryKey, // reset the stats when this changes (e.g. a new problem)
}) {
  const isMobile = useIsMobile();
  const editorRef = useRef(null);
  const applyingExternal = useRef(false);
  const latestCode = useRef(code);
  latestCode.current = code;
  const onPasteRef = useRef(onPaste);
  onPasteRef.current = onPaste;
  const onTelemetryRef = useRef(onTelemetry);
  onTelemetryRef.current = onTelemetry;

  /* ---------- editing telemetry ---------- */
  const emptyStats = () => ({
    typedChars: 0,
    pastedChars: 0,
    externalPastes: 0,
    internalPastes: 0,
    largestPaste: 0,
    bulkInserts: 0,
    activeMs: 0,
  });
  const stats = useRef(emptyStats());
  const lastEditAt = useRef(0);
  const lastCopied = useRef("");
  const pendingBig = useRef([]); // multi-char inserts waiting to be matched with a paste event

  useEffect(() => {
    stats.current = emptyStats();
    lastEditAt.current = 0;
  }, [telemetryKey]);

  const emitStats = () => onTelemetryRef.current?.({ ...stats.current });

  const trackEditor = (editor) => {
    // copies/cuts inside the editor: pasting those back is just moving your own code
    const dom = editor.getDomNode();
    const remember = () => {
      const sel = editor.getSelection();
      if (sel && !sel.isEmpty()) lastCopied.current = editor.getModel().getValueInRange(sel);
    };
    dom?.addEventListener("copy", remember, true);
    dom?.addEventListener("cut", remember, true);

    editor.onDidChangeModelContent((e) => {
      if (applyingExternal.current || e.isFlush) return;
      const now = Date.now();
      if (lastEditAt.current) stats.current.activeMs += Math.min(now - lastEditAt.current, 30000);
      lastEditAt.current = now;

      for (const change of e.changes) {
        const len = change.text.length;
        if (!len) continue;
        if (len <= 2) stats.current.typedChars += len;
        else pendingBig.current.push({ text: change.text, at: now });
      }
      // anything big that no paste event claims shortly after was inserted some other way
      setTimeout(() => {
        const left = pendingBig.current.filter((c) => c.at <= now);
        pendingBig.current = pendingBig.current.filter((c) => c.at > now);
        for (const c of left) {
          if (c.text.length > 30) stats.current.bulkInserts += 1;
          else stats.current.typedChars += c.text.trim().length; // auto-indent, snippets
        }
        emitStats();
      }, 60);
    });

    editor.onDidPaste((e) => {
      const text = editor.getModel()?.getValueInRange(e.range) || "";
      // this insert is a paste, not a mystery bulk insert
      const i = pendingBig.current.findIndex((c) => c.text === text || text.includes(c.text) || c.text.includes(text));
      if (i >= 0) pendingBig.current.splice(i, 1);

      const internal = text && text === lastCopied.current;
      if (internal) {
        stats.current.internalPastes += 1;
      } else if (text.length > 2) {
        stats.current.pastedChars += text.length;
        stats.current.externalPastes += 1;
        stats.current.largestPaste = Math.max(stats.current.largestPaste, text.length);
      } else {
        stats.current.typedChars += text.length;
      }
      onPasteRef.current?.(text, { external: !internal });
      emitStats();
    });
  };

  // The editor is uncontrolled; external changes to `code` are pushed in as edits
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || editor.getValue() === code) return;
    applyingExternal.current = true;
    try {
      applyMinimalEdit(editor, code ?? "");
    } finally {
      applyingExternal.current = false;
    }
  }, [code]);

  return (
    <div className="flex h-full flex-col bg-[#1e1e1e]">
      <div className="flex items-center justify-between gap-2 border-b border-base-300 bg-base-100 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <img
            src={LANGUAGE_CONFIG[selectedLanguage].icon}
            alt=""
            className="size-4"
          />
          <select
            className="select select-xs w-auto border-base-300 bg-base-200 text-sm"
            value={selectedLanguage}
            onChange={onLanguageChange}
            aria-label="Language"
            disabled={readOnly}
          >
            {Object.entries(LANGUAGE_CONFIG).map(([key, lang]) => (
              <option key={key} value={key}>
                {lang.name}
              </option>
            ))}
          </select>
        </div>

        {toolbarSlot}

        <button
          className="btn btn-primary btn-sm min-w-24 font-medium"
          disabled={isRunning}
          onClick={onRunCode}
        >
          {isRunning ? <Loader2Icon className="size-4 animate-spin" /> : <PlayIcon className="size-3.5" />}
          {isRunning ? "Running" : "Run"}
        </button>
      </div>

      {statusSlot}

      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          language={LANGUAGE_CONFIG[selectedLanguage].monacoLang}
          defaultValue={code}
          onMount={(editor) => {
            editorRef.current = editor;
            // the code may have changed while Monaco was loading
            if (editor.getValue() !== latestCode.current) editor.setValue(latestCode.current ?? "");
            trackEditor(editor);
          }}
          onChange={(value) => {
            if (!applyingExternal.current) onCodeChange(value ?? "");
          }}
          theme="vs-dark"
          loading={<Loader2Icon className="size-5 animate-spin text-white/50" />}
          options={{
            fontSize: isMobile ? 13 : 14,
            fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace",
            fontLigatures: true,
            lineNumbers: "on",
            lineNumbersMinChars: isMobile ? 2 : 3,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            minimap: { enabled: false },
            padding: { top: 12 },
            tabSize: 2,
            wordWrap: isMobile ? "on" : "off",
            renderLineHighlight: "line",
            readOnly,
            domReadOnly: readOnly,
          }}
        />
      </div>
    </div>
  );
}
export default CodeEditorPanel;
