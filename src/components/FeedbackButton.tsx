import { type FormEvent, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/basePath";
import type { FeedbackKind, FeedbackRequest, GameReport } from "@/server/feedback";

const KINDS: [FeedbackKind, string][] = [["idea", "Idea"], ["bug", "Bug"], ["other", "Other"]];
const MAX_MESSAGE = 2_000;

async function submit(request: FeedbackRequest): Promise<string> {
  const response = await fetch(`${BASE_PATH}/api/feedback`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  }).catch(() => {
    throw new Error("Could not reach the server");
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Something went wrong");
  return data.url;
}

/** Opens a form that files a ticket, with the game attached if there is one. */
export function FeedbackButton({ game, asked = 0 }: {
  game: GameReport | null;
  /** Goes up each time something else on the page opens the form. */
  asked?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The address of the ticket just filed. */
  const [ticket, setTicket] = useState<string | null>(null);

  function open() {
    setError(null);
    setTicket(null);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  useEffect(() => {
    if (asked > 0) open();
  }, [asked]);

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const screen = {
        width: window.innerWidth,
        height: window.innerHeight,
        touch: navigator.maxTouchPoints > 0,
      };
      setTicket(await submit({ kind, message, game, screen }));
      setMessage("");
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const close = () => dialog.current?.close();
  return (
    <>
      {/* It floats only where the page has a margin to hold it, so it never covers the game. */}
      <button
        aria-label="Feedback"
        title="Feedback"
        onClick={open}
        className="btn ml-auto flex items-center gap-2 px-2.5! xl:fixed xl:right-3 xl:bottom-3 2xl:px-4!"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        >
          <path d="M4 5h16v11H11l-5 4v-4H4z" />
        </svg>
        <span className="xl:hidden 2xl:inline">Feedback</span>
      </button>

      <dialog
        ref={dialog}
        aria-label="Send feedback"
        // The arrow keys step through the moves behind the form otherwise.
        onKeyDown={(event) => event.stopPropagation()}
        className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-2rem)] max-w-md rounded-md border border-line bg-page p-5 short:max-w-xl short:p-3 text-ink backdrop:bg-ink/50"
      >
        {ticket ? (
          <div role="status">
            <h2 className="text-xl font-semibold tracking-tight">Thanks, your feedback was sent</h2>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn-primary" onClick={close}>{game ? "Back to the game" : "Close"}</button>
              <a className="btn" href={ticket} target="_blank" rel="noreferrer">See the ticket</a>
            </div>
          </div>
        ) : (
          <form onSubmit={send}>
            <h2 className="text-xl font-semibold tracking-tight">Send feedback</h2>
            <fieldset className="mt-4 grid short:mt-2 grid-cols-3 gap-2">
              <legend className="sr-only">Type of feedback</legend>
              {KINDS.map(([value, label]) => (
                <label key={value} className="power-card items-center py-2!">
                  <input
                    type="radio"
                    name="feedback-kind"
                    className="sr-only"
                    checked={kind === value}
                    onChange={() => setKind(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <label htmlFor="feedback" className="mt-4 block font-medium short:mt-2">What should change?</label>
            <textarea
              id="feedback"
              required
              rows={4}
              maxLength={MAX_MESSAGE}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              className="mt-1 w-full rounded-md border short:h-16 border-line bg-white px-3 py-2 focus-visible:outline-2 focus-visible:outline-accent"
            />
            <p className="mt-2 text-sm text-muted">
              This makes a public ticket with your message{game && <>, this game&rsquo;s moves</>} and your browser type.
              Leave out anything private.
            </p>
            {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
            <div className="mt-4 flex gap-2 short:mt-2">
              <button className="btn-primary" disabled={busy || !message.trim()}>
                {busy ? "Sending…" : "Send"}
              </button>
              <button type="button" className="btn" onClick={close}>Cancel</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
