/**
 * Asks a player to answer the other's draw offer. It leaves the board free, to look at or play on:
 * on upright phones it sits at the bottom of the screen, elsewhere beside the board.
 */
export function DrawPrompt({ text, busy, onAnswer }: {
  text: string;
  busy?: boolean;
  onAnswer: (accept: boolean) => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Draw offer"
      className="pop-in fixed inset-x-2 bottom-2 z-20 rounded-lg border border-accent bg-white p-4 shadow-xl wide:static wide:shadow-md"
    >
      <p>{text}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-primary" disabled={busy} onClick={() => onAnswer(true)}>Accept draw</button>
        <button className="btn" disabled={busy} onClick={() => onAnswer(false)}>Decline</button>
      </div>
    </div>
  );
}
