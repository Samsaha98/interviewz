import { PROBLEMS } from "../data/problems";

function StatsCards({ activeSessionsCount, recentSessionsCount }) {
  const stats = [
    { label: "Live rooms", value: activeSessionsCount, dot: true },
    { label: "Your completed sessions", value: recentSessionsCount },
    { label: "Problems in library", value: Object.keys(PROBLEMS).length },
  ];

  return (
    <div className="grid grid-cols-3 divide-x divide-base-300 overflow-hidden rounded-box border border-base-300 bg-base-100">
      {stats.map((s) => (
        <div key={s.label} className="px-3 py-4 sm:px-5">
          <div className="flex items-center gap-2">
            <span className="text-xl font-semibold tabular-nums sm:text-2xl">{s.value}</span>
            {s.dot && s.value > 0 && <span className="size-1.5 rounded-full bg-success" />}
          </div>
          <div className="mt-0.5 text-xs leading-snug muted sm:text-sm">{s.label}</div>
        </div>
      ))}
    </div>
  );
}

export default StatsCards;
