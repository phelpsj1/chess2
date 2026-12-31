"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Color } from "@/game";
import { FeedbackButton } from "./FeedbackButton";
import { useHoldRefresh } from "./hotRefresh";
import { PieceIcon } from "./PieceIcon";
import { createRoom } from "./useRoom";

const COLORS = [["w", "White"], ["random", "Random"], ["b", "Black"]] as const;

export function Home() {
  const router = useRouter();
  const [color, setColor] = useState<Color | "random">("random");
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

      <fieldset className="mt-8">
        <legend className="mb-2 font-medium">Play as</legend>
        <div className="grid grid-cols-3 gap-2">
          {COLORS.map(([value, label]) => (
            <label key={value} className="power-card items-center">
              <input
                type="radio"
                name="color"
                className="sr-only"
                checked={color === value}
                onChange={() => setColor(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-3">
        <button className="btn-primary" disabled={busy} onClick={create}>
          {busy ? "Creating…" : "Play a friend by link"}
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => router.push(`/computer/${pickedColor() === "w" ? "white" : "black"}`)}
        >
          Play the computer
        </button>
        <Link className="btn" href="/local">Two players, one device</Link>
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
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
