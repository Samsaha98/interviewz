import { CheckIcon, SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { PROBLEMS } from "../data/problems";
import { getDifficultyPillClass } from "../lib/utils";

const FILTERS = ["All", "Easy", "Medium", "Hard"];

// Searchable, filterable problem list (used when creating a session and when switching problems)
function ProblemPicker({ selected, onSelect, current = null, listClassName = "max-h-[34vh]" }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const problems = useMemo(() => Object.values(PROBLEMS), []);

  const visible = problems.filter((p) => {
    if (filter !== "All" && p.difficulty !== filter) return false;
    const q = query.trim().toLowerCase();
    return !q || p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="input input-sm flex flex-1 items-center gap-2 border-base-300 bg-base-200">
          <SearchIcon className="size-3.5 muted" />
          <input
            type="search"
            className="grow"
            placeholder={`Search ${problems.length} problems or topics`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="join">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              className={`btn join-item btn-sm ${filter === f ? "btn-active" : "btn-ghost border-base-300"}`}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className={`mt-3 space-y-1.5 overflow-y-auto pr-1 ${listClassName}`}>
        {visible.length === 0 && <p className="py-8 text-center text-sm muted">No problems match.</p>}
        {visible.map((p) => {
          const isSelected = selected === p.title;
          const isCurrent = current === p.title;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p)}
              disabled={isCurrent}
              className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-60 ${
                isSelected
                  ? "border-primary bg-primary/10"
                  : "border-base-300 hover:border-base-content/20 hover:bg-base-200"
              }`}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                  {p.title}
                  {isCurrent && <span className="text-xs font-normal muted">· current</span>}
                </span>
                <span className="block truncate text-xs muted">{p.category}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {isSelected && <CheckIcon className="size-4 text-primary" />}
                <span className={`pill ${getDifficultyPillClass(p.difficulty)}`}>{p.difficulty}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default ProblemPicker;
