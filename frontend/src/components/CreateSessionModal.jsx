import { Loader2Icon, XIcon } from "lucide-react";
import { useEffect } from "react";
import { PROBLEMS } from "../data/problems";
import { getDifficultyPillClass } from "../lib/utils";

function CreateSessionModal({ isOpen, onClose, roomConfig, setRoomConfig, onCreateRoom, isCreating }) {
  const problems = Object.values(PROBLEMS);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal modal-open modal-bottom sm:modal-middle" role="dialog" aria-modal="true">
      <div className="modal-box max-w-lg border border-base-300 bg-base-100 p-0">
        <div className="flex items-center justify-between border-b border-base-300 px-5 py-4">
          <h3 className="font-semibold">New session</h3>
          <button className="btn btn-ghost btn-sm btn-square" onClick={onClose} aria-label="Close">
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="px-5 py-4">
          <p className="mb-3 text-sm muted">Choose the problem for this interview.</p>
          <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
            {problems.map((p) => {
              const selected = roomConfig.problem === p.title;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setRoomConfig({ problem: p.title, difficulty: p.difficulty })}
                  className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                    selected
                      ? "border-primary bg-primary/10"
                      : "border-base-300 hover:border-base-content/20 hover:bg-base-200"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.title}</span>
                    <span className="block truncate text-xs muted">{p.category}</span>
                  </span>
                  <span className={`pill ${getDifficultyPillClass(p.difficulty)}`}>{p.difficulty}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs muted">Rooms are 1-on-1: you and one candidate.</p>
        </div>

        <div className="flex justify-end gap-2 border-t border-base-300 px-5 py-3">
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary btn-sm font-medium"
            onClick={onCreateRoom}
            disabled={isCreating || !roomConfig.problem}
          >
            {isCreating && <Loader2Icon className="size-4 animate-spin" />}
            {isCreating ? "Creating…" : "Create room"}
          </button>
        </div>
      </div>
      <div className="modal-backdrop bg-black/60" onClick={onClose} />
    </div>
  );
}
export default CreateSessionModal;
