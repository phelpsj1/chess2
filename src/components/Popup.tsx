import { type ReactNode, useLayoutEffect, useRef } from "react";

/** A window over the game. Escape and a press outside it close it. */
export function Popup({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close(); // gives the focus back
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // React's development mode closes and reopens it at once, which must not count.
      onClose={(event) => !event.currentTarget.open && onClose()}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      // The arrow keys step through the moves behind it otherwise.
      onKeyDown={(event) => event.stopPropagation()}
      className="pop-in m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-2rem)] max-w-sm rounded-lg border border-line bg-page text-ink shadow-xl backdrop:bg-ink/50"
    >
      {/* Fills the window, so only presses on the backdrop reach the dialog itself. */}
      <div className="relative p-5 short:p-4">{children}</div>
    </dialog>
  );
}

/** Asks before doing something that can't be taken back. */
export function ConfirmPopup({ title, text, action, danger, onConfirm, onClose }: {
  title: string;
  text?: string;
  /** The button that goes ahead. */
  action: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Popup title={title} onClose={onClose}>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {text && <p className="mt-2 text-muted">{text}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          className={`btn-primary ${danger ? "border-danger! bg-danger!" : ""}`}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {action}
        </button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </Popup>
  );
}
