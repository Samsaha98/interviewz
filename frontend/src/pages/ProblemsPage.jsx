import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ChevronRightIcon, SearchIcon } from "lucide-react";
import Navbar from "../components/Navbar";
import { PROBLEMS } from "../data/problems";
import { getDifficultyPillClass } from "../lib/utils";

const FILTERS = ["All", "Easy", "Medium", "Hard"];

function ProblemsPage() {
  const problems = Object.values(PROBLEMS);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const c = { All: problems.length };
    for (const p of problems) c[p.difficulty] = (c[p.difficulty] || 0) + 1;
    return c;
  }, [problems]);

  const visible = problems.filter((p) => {
    if (filter !== "All" && p.difficulty !== filter) return false;
    const q = query.trim().toLowerCase();
    return !q || p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-base-200">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Problems</h1>
        <p className="mt-1 text-sm muted">
          Practice on your own, or pick one of these when you create a session.
        </p>

        {/* TOOLBAR */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto rounded-md border border-base-300 bg-base-100 p-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`flex shrink-0 items-center gap-1.5 rounded px-3 py-1 text-sm transition-colors ${
                  filter === f ? "bg-base-300 font-medium" : "muted hover:text-base-content"
                }`}
              >
                {f}
                <span className="text-xs tabular-nums opacity-60">{counts[f] || 0}</span>
              </button>
            ))}
          </div>

          <label className="input input-sm w-full border-base-300 bg-base-100 sm:w-64">
            <SearchIcon className="size-4 opacity-50" />
            <input
              type="search"
              placeholder="Search problems"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {/* LIST */}
        <div className="surface mt-4 overflow-hidden">
          <div className="hidden grid-cols-[2.5rem_1fr_9rem_5rem_1.5rem] gap-4 border-b border-base-300 px-5 py-2.5 text-xs font-medium muted md:grid">
            <span>#</span>
            <span>Title</span>
            <span>Topic</span>
            <span>Difficulty</span>
            <span />
          </div>

          {visible.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm muted">No problems match your search.</p>
          ) : (
            <ul className="divide-y divide-base-300">
              {visible.map((problem) => (
                <li key={problem.id}>
                  <Link
                    to={`/problem/${problem.id}`}
                    className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors hover:bg-base-200/60 sm:px-5 md:grid-cols-[2.5rem_1fr_9rem_5rem_1.5rem]"
                  >
                    <span className="hidden font-mono text-sm muted md:block">
                      {problems.indexOf(problem) + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-medium group-hover:text-primary">{problem.title}</div>
                      <div className="mt-0.5 truncate text-xs muted md:hidden">{problem.category}</div>
                    </div>
                    <span className="hidden truncate text-sm muted md:block">{problem.category}</span>
                    <span className={`pill ${getDifficultyPillClass(problem.difficulty)} justify-self-start`}>
                      {problem.difficulty}
                    </span>
                    <ChevronRightIcon className="hidden size-4 muted md:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
export default ProblemsPage;
