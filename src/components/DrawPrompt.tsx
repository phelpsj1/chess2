/**
 * Asks a player to answer the other's draw offer. It sits under or beside the board rather
 * than over it, so the player can study the position or play on.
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
      className="pop-in rounded-lg border border-accent bg-white p-4 shadow-md"
    >
      <p>{text}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-primary" disabled={busy} onClick={() => onAnswer(true)}>Accept draw</button>
        <button className="btn" disabled={busy} onClick={() => onAnswer(false)}>Decline</button>
      </div>
    </div>
  );
}
