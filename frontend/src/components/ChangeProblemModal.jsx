import { Loader2Icon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import ProblemPicker from "./ProblemPicker";

// Interviewer switches the session to another problem mid-interview
function ChangeProblemModal({ isOpen, onClose, currentProblem, onConfirm, isSaving }) {
  const [picked, setPicked] = useState(null);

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
          <h3 className="font-semibold">Change problem</h3>
          <button className="btn btn-ghost btn-sm btn-square" onClick={onClose} aria-label="Close">
            <XIcon className="size-4" />
          </button>
        </div>
        <div className="px-5 py-4">
          <ProblemPicker
            selected={picked?.title}
            current={currentProblem}
            onSelect={setPicked}
            listClassName="max-h-[45vh]"
          />
          <p className="mt-3 text-xs muted">
            Everyone's editor resets to the new problem's starter code. Earlier code isn't kept.
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-base-300 px-5 py-3">
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary btn-sm font-medium"
            disabled={!picked || isSaving}
            onClick={() => onConfirm(picked)}
          >
            {isSaving && <Loader2Icon className="size-4 animate-spin" />}
            Switch problem
          </button>
        </div>
      </div>
      <div className="modal-backdrop bg-black/60" onClick={onClose} />
    </div>
  );
}

export default ChangeProblemModal;
