/** Asks a player to answer the other's draw offer. */
export function DrawPrompt({ text, busy, onAnswer }: {
  text: string;
  busy?: boolean;
  onAnswer: (accept: boolean) => void;
}) {
  return (
    <div className="rounded-md border border-line bg-white p-4">
      <p>{text}</p>
      <div className="mt-3 flex gap-2">
        <button className="btn-primary" disabled={busy} onClick={() => onAnswer(true)}>Accept draw</button>
        <button className="btn" disabled={busy} onClick={() => onAnswer(false)}>Decline</button>
      </div>
    </div>
  );
}
