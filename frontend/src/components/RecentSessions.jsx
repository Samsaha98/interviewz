import { FlagIcon, Loader2Icon } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { formatDifficulty, getDifficultyPillClass } from "../lib/utils";

function RecentSessions({ sessions, isLoading }) {
  return (
    <section className="surface">
      <div className="flex items-center justify-between border-b border-base-300 px-4 py-3 sm:px-5">
        <h2 className="section-title">Past sessions</h2>
        <span className="text-xs muted">Last 20</span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-14">
          <Loader2Icon className="size-5 animate-spin muted" />
        </div>
      ) : sessions.length > 0 ? (
        <ul className="divide-y divide-base-300">
          {sessions.map((session) => {
            // recent sessions aren't populated: host is a plain id here
            const asInterviewer = session.flags !== undefined;
            const candidates = session.participants?.length || 0;
            return (
              <li key={session._id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{session.problem}</span>
                    <span className={`pill ${getDifficultyPillClass(session.difficulty)}`}>
                      {formatDifficulty(session.difficulty)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs muted">
                    <span>{asInterviewer ? "Interviewer" : "Candidate"}</span>
                    <span>·</span>
                    <span>
                      {candidates} {candidates === 1 ? "candidate" : "candidates"}
                    </span>
                    {asInterviewer && session.flagCount > 0 && (
                      <span className="flex items-center gap-1 text-warning">
                        <FlagIcon className="size-3" />
                        {session.flagCount}
                      </span>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-xs muted">
                  {formatDistanceToNow(new Date(session.updatedAt || session.createdAt), {
                    addSuffix: true,
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="px-5 py-14 text-center">
          <p className="text-sm font-medium">No past sessions yet</p>
          <p className="mt-1 text-sm muted">Sessions you finish will be listed here.</p>
        </div>
      )}
    </section>
  );
}

export default RecentSessions;
