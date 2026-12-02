import { ArrowRightIcon, Loader2Icon, UsersIcon } from "lucide-react";
import { Link } from "react-router";
import { formatDifficulty, getDifficultyPillClass } from "../lib/utils";

function ActiveSessions({ sessions, isLoading, isError, isUserInSession }) {
  return (
    <section className="surface">
      <div className="flex items-center justify-between border-b border-base-300 px-4 py-3 sm:px-5">
        <h2 className="section-title">Live sessions</h2>
        <span className="text-xs muted">{sessions.length} open</span>
      </div>

      <div className="max-h-[420px] overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2Icon className="size-5 animate-spin muted" />
          </div>
        ) : isError ? (
          <p className="px-5 py-12 text-center text-sm text-error">
            Couldn't load sessions. Check that the API server is running.
          </p>
        ) : sessions.length > 0 ? (
          <ul className="divide-y divide-base-300">
            {sessions.map((session) => {
              const mine = isUserInSession(session);
              const joined = session.participants?.length || 0;
              const max = session.maxParticipants || 1;
              const full = joined >= max && !mine;

              return (
                <li
                  key={session._id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-medium">{session.problem}</h3>
                      <span className={`pill ${getDifficultyPillClass(session.difficulty)}`}>
                        {formatDifficulty(session.difficulty)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs muted">
                      <span>Interviewer: {session.host?.name || "Unknown"}</span>
                      <span className="flex items-center gap-1" title="Candidates joined / seats">
                        <UsersIcon className="size-3.5" />
                        {joined}/{max} {max === 1 ? "candidate" : "candidates"}
                      </span>
                    </div>
                  </div>

                  {full ? (
                    <button className="btn btn-sm btn-disabled w-full sm:w-auto" disabled>
                      Full
                    </button>
                  ) : (
                    <Link
                      to={`/session/${session._id}`}
                      className={`btn btn-sm w-full font-medium sm:w-auto ${
                        mine ? "btn-outline border-base-300" : "btn-primary"
                      }`}
                    >
                      {mine ? "Rejoin" : "Join"}
                      <ArrowRightIcon className="size-3.5" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-5 py-14 text-center">
            <p className="text-sm font-medium">No live sessions</p>
            <p className="mt-1 text-sm muted">Rooms you or others create will show up here.</p>
          </div>
        )}
      </div>
    </section>
  );
}
export default ActiveSessions;
