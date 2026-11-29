import { CheckCircle2Icon, XCircleIcon } from "lucide-react";

// testResult: null (no expected output to compare), true (passed) or false (failed)
function OutputPanel({ output, testResult = null, caption = null }) {
  return (
    <div className="flex h-full flex-col bg-base-100">
      <div className="flex items-center justify-between border-b border-base-300 px-4 py-2">
        <span className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider muted">Output</span>
          {output && caption && <span className="text-xs muted">· {caption}</span>}
        </span>
        {output && testResult !== null && (
          <span
            className={`flex items-center gap-1.5 text-xs font-medium ${
              testResult ? "text-success" : "text-error"
            }`}
          >
            {testResult ? <CheckCircle2Icon className="size-3.5" /> : <XCircleIcon className="size-3.5" />}
            {testResult ? "All tests passed" : "Output doesn't match expected"}
          </span>
        )}
      </div>
      <div className="flex-1 overflow-auto p-4 font-mono text-[13px] leading-relaxed">
        {output === null ? (
          <p className="font-sans text-sm muted">Run your code to see the output here.</p>
        ) : output.success ? (
          <pre className="whitespace-pre-wrap text-base-content/90">{output.output}</pre>
        ) : (
          <>
            {output.output && <pre className="mb-2 whitespace-pre-wrap text-base-content/90">{output.output}</pre>}
            <pre className="whitespace-pre-wrap text-error">{output.error}</pre>
          </>
        )}
      </div>
    </div>
  );
}
export default OutputPanel;
