import { useUser } from "@clerk/react";
import { PlusIcon } from "lucide-react";

function WelcomeSection({ onCreateSession }) {
  const { user } = useUser();

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
          Welcome back{user?.firstName ? `, ${user.firstName}` : ""}
        </h1>
        <p className="mt-1 text-sm muted">Start a new interview or join a room that's already open.</p>
      </div>
      <button onClick={onCreateSession} className="btn btn-primary w-full font-medium sm:w-auto">
        <PlusIcon className="size-4" />
        New session
      </button>
    </div>
  );
}

export default WelcomeSection;
