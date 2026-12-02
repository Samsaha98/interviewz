import { BotIcon, Loader2Icon, ShieldAlertIcon, ShieldCheckIcon } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { sessionApi } from "../api/sessions";
import { FLAG_TEXT, formatDuration } from "../hooks/useProctoring";
import { similarity } from "../lib/similarity";

const VERDICT = {
  likely_ai: { label: "Likely AI / copied", tone: "text-error", bar: "bg-error" },
  possibly_ai: { label: "Possibly AI / copied", tone: "text-warning", bar: "bg-warning" },
  likely_human: { label: "Likely written by the candidate", tone: "text-success", bar: "bg-success" },
};

function Stat({ label, value, warn }) {
  return (
    <div className="rounded-md bg-base-200 px-2 py-1.5">
      <div className={`text-sm font-semibold tabular-nums ${warn ? "text-warning" : ""}`}>{value}</div>
      <div className="text-[11px] leading-tight muted">{label}</div>
    </div>
  );
}

function CandidateCard({ candidate, stats, away, flags, similar, sessionId, getCode }) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);

  const count = (kind) => flags.filter((f) => f.kind === kind).length;
  const typed = stats?.typedChars || 0;
  const pasted = stats?.pastedChars || 0;
  const pastePct = typed + pasted ? Math.round((pasted / (typed + pasted)) * 100) : 0;

  const runCheck = async () => {
    const snapshot = getCode(candidate.clerkId);
    if (!snapshot?.code?.trim()) {
      toast.error(`No code from ${candidate.name} yet`);
      return;
    }
    setChecking(true);
    try {
      setResult(await sessionApi.analyze({ id: sessionId, ...snapshot, stats: stats || {} }));
    } catch (error) {
      toast.error(error.response?.data?.message || "Integrity check failed");
    } finally {
      setChecking(false);
    }
  };

  const verdict = result && VERDICT[result.verdict];

  return (
    <div className={`rounded-md border p-3 ${away ? "border-error" : "border-base-300"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold">{candidate.name}</span>
        {away ? (
          <span className="pill shrink-0 bg-error/15 text-error">Away now</span>
        ) : (
          <span className="pill pill-neutral shrink-0">In the interview</span>
        )}
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        <Stat label="Tab / window switches" value={count("tab_switch") + count("window_switch")} warn={count("tab_switch") + count("window_switch") > 0} />
        <Stat label="Full screen exits" value={count("fullscreen_exit")} warn={count("fullscreen_exit") > 0} />
        <Stat label="Outside pastes" value={stats?.externalPastes || 0} warn={(stats?.externalPastes || 0) > 0} />
        <Stat label="Chars typed" value={typed} />
        <Stat label="Chars pasted" value={`${pasted}${pasted ? ` (${pastePct}%)` : ""}`} warn={pastePct >= 30} />
        <Stat label="Code dumps" value={stats?.bulkInserts || 0} warn={(stats?.bulkInserts || 0) > 0} />
      </div>

      {similar && (
        <p className={`mt-2 text-xs ${similar.score >= 70 ? "text-error" : similar.score >= 45 ? "text-warning" : "muted"}`}>
          Code is {similar.score}% similar to {similar.name}'s
          {similar.score >= 70 ? " — possible copying" : ""}
        </p>
      )}

      <button className="btn btn-sm btn-outline mt-3 w-full border-base-300 font-medium" onClick={runCheck} disabled={checking}>
        {checking ? <Loader2Icon className="size-3.5 animate-spin" /> : <BotIcon className="size-3.5" />}
        {checking ? "Checking…" : result ? "Check again" : "Check for AI / plagiarism"}
      </button>

      {result && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className={`flex items-center gap-1.5 font-medium ${verdict.tone}`}>
              {result.verdict === "likely_human" ? <ShieldCheckIcon className="size-4" /> : <ShieldAlertIcon className="size-4" />}
              {verdict.label}
            </span>
            <span className="font-semibold tabular-nums">{result.score}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-base-300">
            <div className={`h-full ${verdict.bar}`} style={{ width: `${Math.max(3, result.score)}%` }} />
          </div>
          <ul className="list-disc space-y-1 pl-4 text-xs text-base-content/80">
            {[...result.aiReasons, ...result.heuristicReasons].slice(0, 7).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="text-[11px] muted">
            {result.engine === "claude+heuristics"
              ? `Claude review ${result.aiScore}% + editing signals ${result.heuristicScore}%.`
              : `Based on editing signals and code style${result.aiError ? ` (${result.aiError})` : ""}.`}{" "}
            A signal to ask about, not proof.
          </p>
        </div>
      )}
    </div>
  );
}

function ActivityLog({ flags }) {
  if (!flags?.length) {
    return <p className="px-1 py-3 text-xs muted">Nothing flagged yet.</p>;
  }
  const sorted = [...flags].sort((a, b) => new Date(b.at) - new Date(a.at));
  return (
    <ul className="divide-y divide-base-300">
      {sorted.map((f) => (
        <li key={f._id} className="py-2 text-sm">
          <div className="flex items-start justify-between gap-2">
            <span>
              <span className="font-medium">{f.user?.name || f.name || "Candidate"}</span>{" "}
              <span className="text-base-content/80">{f.kind === "paste" ? f.detail : FLAG_TEXT[f.kind] || f.kind}</span>
            </span>
            <span className="shrink-0 text-xs tabular-nums muted">
              {new Date(f.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>
          {f.durationMs != null && <p className="mt-0.5 text-xs muted">Away for {formatDuration(f.durationMs)}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Interviewer's integrity view: per-candidate signals, similarity between candidates,
 * an on-demand AI/plagiarism check, and the full activity log.
 */
function IntegrityPanel({ candidates, statsByUser, awayByUser, flags = [], sessionId, getCode, starterFor, codeSync }) {
  // pairwise similarity between candidates' private code
  const bestMatch = {};
  if (!codeSync) {
    for (const a of candidates) {
      for (const b of candidates) {
        if (a.clerkId >= b.clerkId) continue;
        const ca = getCode(a.clerkId);
        const cb = getCode(b.clerkId);
        if (!ca?.code || !cb?.code || ca.language !== cb.language) continue;
        const score = similarity(ca.code, cb.code, starterFor(ca.language));
        if (score == null) continue;
        if (!bestMatch[a.clerkId] || bestMatch[a.clerkId].score < score) bestMatch[a.clerkId] = { score, name: b.name };
        if (!bestMatch[b.clerkId] || bestMatch[b.clerkId].score < score) bestMatch[b.clerkId] = { score, name: a.name };
      }
    }
  }

  const flagsFor = (clerkId) => flags.filter((f) => f.user?.clerkId === clerkId);

  return (
    <div className="space-y-3 p-3">
      {candidates.length === 0 && <p className="py-4 text-center text-sm muted">No candidates have joined yet.</p>}
      {codeSync && candidates.length > 0 && (
        <p className="text-xs muted">
          Code sync is on, so everyone edits the same code: the AI check reviews the shared code, and similarity between
          candidates is shown when code sync is off.
        </p>
      )}
      {candidates.map((c) => (
        <CandidateCard
          key={c.clerkId}
          candidate={c}
          stats={statsByUser[c.clerkId]}
          away={awayByUser[c.clerkId]}
          flags={flagsFor(c.clerkId)}
          similar={bestMatch[c.clerkId]}
          sessionId={sessionId}
          getCode={getCode}
        />
      ))}

      <div className="pt-1">
        <h4 className="text-xs font-semibold uppercase tracking-wider muted">Activity log</h4>
        <ActivityLog flags={flags} />
      </div>
    </div>
  );
}

export default IntegrityPanel;
