"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type Level, LEVELS } from "@/computer/levels";
import type { Color } from "@/game";
import { FeedbackButton } from "./FeedbackButton";
import { useHoldRefresh } from "./hotRefresh";
import { PieceIcon } from "./PieceIcon";
import { useLevel } from "./useLevel";
import { createRoom } from "./useRoom";

const COLORS = [["w", "White"], ["random", "Random"], ["b", "Black"]] as const;
const LEVEL_NAMES = Object.entries(LEVELS).map(([level, { name }]) => [level as Level, name] as const);

/** Three cards in a row to pick one from. */
function Choice<T extends string>(props: {
  name: string;
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{props.label}</legend>
      <div className="grid grid-cols-3 gap-2">
        {props.options.map(([value, label]) => (
          <label key={value} className="power-card items-center">
            <input
              type="radio"
              name={props.name}
              className="sr-only"
              checked={props.value === value}
              onChange={() => props.onChange(value)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Home() {
  const router = useRouter();
  const [color, setColor] = useState<Color | "random">("random");
  const [level, setLevel] = useLevel();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useHoldRefresh(busy);

  const pickedColor = () => (color === "random" ? (Math.random() < 0.5 ? "w" : "b") : color);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const id = await createRoom(pickedColor());
      router.push(`/play/${id}`);
    } catch (problem) {
      setError(problem instanceof TypeError ? "Could not reach the server" : (problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:py-20">
      <div className="flex" aria-hidden>
        {(["p", "r", "n", "b", "q"] as const).map((type) => (
          <PieceIcon key={type} color="b" type={type} className="size-12" />
        ))}
      </div>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Chess Two</h1>
      <p className="mt-3 text-lg text-muted">
        Chess where both players secretly pick a power for every piece type before the first move.
      </p>

      <div className="mt-8">
        <Choice name="color" label="Play as" options={COLORS} value={color} onChange={setColor} />
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button className="btn-primary" disabled={busy} onClick={create}>
          {busy ? "Creating…" : "Play a friend by link"}
        </button>
        <Link className="btn" href="/local">Two players, one device</Link>
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      <div className="mt-6">
        <Choice name="level" label="Computer level" options={LEVEL_NAMES} value={level} onChange={setLevel} />
        <button
          className="btn mt-3"
          disabled={busy}
          onClick={() => router.push(`/computer/${pickedColor() === "w" ? "white" : "black"}?level=${level}`)}
        >
          Play the computer
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">Free, with no sign-up. We keep finished games, without names, to balance the powers.</p>

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="text-xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>Play a friend by link, play the computer, or share one device.</li>
          <li>Each side secretly picks one of three powers for your pawns, rooks, knights, bishops and queen.</li>
          <li>The picks are revealed, and you play chess with them. Checkmate wins.</li>
        </ol>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link className="btn" href="/powers">See all 15 powers</Link>
          <Link className="btn" href="/changelog">What’s new</Link>
          <FeedbackButton game={null} />
        </div>
      </section>
    </main>
  );
}
