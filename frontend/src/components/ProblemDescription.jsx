import { getDifficultyPillClass } from "../lib/utils";

// Description, examples and constraints — shared by the practice page and live sessions
export function ProblemDetails({ problem }) {
  if (!problem) return null;

  return (
    <div className="space-y-7 px-4 py-5 sm:px-6">
      <section className="space-y-3 text-[15px] leading-relaxed text-base-content/85">
        <p>{problem.description.text}</p>
        {problem.description.notes?.map((note, idx) => (
          <p key={idx}>{note}</p>
        ))}
      </section>

      {problem.examples?.length > 0 && (
        <section className="space-y-4">
          {problem.examples.map((example, idx) => (
            <div key={idx}>
              <h3 className="mb-2 text-sm font-semibold">Example {idx + 1}</h3>
              <div className="space-y-1 overflow-x-auto rounded-md border border-base-300 bg-base-200 p-3 font-mono text-[13px]">
                <div className="flex gap-2">
                  <span className="w-16 shrink-0 muted">Input</span>
                  <span className="break-all">{example.input}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-16 shrink-0 muted">Output</span>
                  <span className="break-all">{example.output}</span>
                </div>
                {example.explanation && (
                  <div className="flex gap-2 pt-1 font-sans text-xs">
                    <span className="w-16 shrink-0 muted">Why</span>
                    <span className="text-base-content/70">{example.explanation}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {problem.constraints?.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Constraints</h3>
          <ul className="list-disc space-y-1.5 pl-5 marker:text-base-content/30">
            {problem.constraints.map((constraint, idx) => (
              <li key={idx}>
                <code className="rounded bg-base-300/60 px-1.5 py-0.5 font-mono text-[12.5px]">
                  {constraint}
                </code>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ProblemDescription({ problem, currentProblemId, onProblemChange, allProblems }) {
  return (
    <div className="h-full overflow-y-auto bg-base-100">
      <div className="border-b border-base-300 px-4 py-4 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{problem.title}</h1>
            <p className="mt-0.5 text-sm muted">{problem.category}</p>
          </div>
          <span className={`pill ${getDifficultyPillClass(problem.difficulty)} mt-1`}>
            {problem.difficulty}
          </span>
        </div>

        <select
          className="select select-sm mt-4 w-full border-base-300 bg-base-200"
          value={currentProblemId}
          onChange={(e) => onProblemChange(e.target.value)}
          aria-label="Switch problem"
        >
          {allProblems.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} · {p.difficulty}
            </option>
          ))}
        </select>
      </div>

      <ProblemDetails problem={problem} />
    </div>
  );
}

export default ProblemDescription;
