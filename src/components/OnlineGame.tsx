"use client";

import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { type Color, getResult } from "@/game";
import type { RoomView } from "@/server/room";
import { DraftPicker, Reveal } from "./DraftScreen";
import { DrawPrompt } from "./DrawPrompt";
import { GameScreen } from "./GameScreen";
import { useHoldRefresh } from "./hotRefresh";
import { COLOR_NAME } from "./labels";
import { ConfirmPopup } from "./Popup";
import { useRoom } from "./useRoom";

export function OnlineGame({ id }: { id: string }) {
  const room = useRoom(id);
  const { view, fatal, offline, notice } = room;
  useHoldRefresh(room.busy);

  if (fatal) {
    return (
      <Message title={fatal}>
        <Link className="btn-primary mt-6" href="/">Start a new game</Link>
      </Message>
    );
  }
  return (
    <>
      {(offline || notice) && (
        // Losing the connection is brief on phones, so it must not push the board around.
        <p
          role="status"
          className={`bg-ink px-4 py-2 text-center text-white ${offline ? "fixed inset-x-0 top-0 z-10" : ""}`}
        >
          {offline ? "Connection lost. Reconnecting…" : notice}
        </p>
      )}
      {view ? <Stage {...room} view={view} /> : <Message title="Loading game…" />}
    </>
  );
}

type StageProps = Omit<ReturnType<typeof useRoom>, "view"> & { view: RoomView };

function Stage({ view, busy, send }: StageProps) {
  /** The game whose reveal screen has been closed, so a rematch shows its own. */
  const [seenReveal, setSeenReveal] = useState<string | null>(null);
  /** The step a player has been asked to confirm. */
  const [asking, setAsking] = useState<"resign" | "offerDraw" | "acceptDraw" | null>(null);
  const { you, joined, locked, state } = view;
  const full = joined.w && joined.b;

  if (!you && !full) {
    const free: Color = joined.w ? "b" : "w";
    return (
      <Message title="You’ve been invited to Chess Two">
        <p className="mt-2 text-muted">You’ll play {COLOR_NAME[free]} and draft your powers first.</p>
        <button className="btn-primary mt-6" disabled={busy} onClick={() => send({ type: "join" })}>
          Join game
        </button>
      </Message>
    );
  }

  if (!state) {
    if (!you) return <Message title="Both players are drafting">You’re watching this game.</Message>;
    if (!locked[you]) {
      return (
        <>
          {!full && <div className="mx-auto max-w-5xl px-4 pt-6"><ShareLink /></div>}
          <DraftPicker
            key={you}
            color={you}
            busy={busy}
            onDone={(picks) => send({ type: "draft", picks })}
          />
        </>
      );
    }
    return (
      <Message title={full ? "Your opponent is still drafting" : "Waiting for your opponent"}>
        <p className="mt-2 text-muted">Your picks are locked in. This page updates by itself.</p>
        {!full && <div className="mt-6 w-full"><ShareLink /></div>}
      </Message>
    );
  }

  const gameKey = JSON.stringify([you, state.drafts]);
  const untouched = state.lastMove === null && view.resigned === null && !view.draw.agreed;
  if (you && untouched && seenReveal !== gameKey) {
    return <Reveal drafts={state.drafts} onStart={() => setSeenReveal(gameKey)} />;
  }

  const over = view.resigned !== null || view.draw.agreed || getResult(state).status !== "playing";
  const offered = you !== null && !over && view.draw.offeredBy === (you === "w" ? "b" : "w");
  const stopAsking = () => setAsking(null);
  // A question that no longer applies must not come back in the next game.
  if (asking && (over || (asking === "acceptDraw" && !offered))) stopAsking();
  return (
    <GameScreen
      state={state}
      viewer={you}
      playedAgo={view.playedAgo}
      ended={view.resigned ?? (view.draw.agreed ? "draw" : null)}
      prompt={
        offered && (
          <DrawPrompt
            text="Your opponent offers a draw. Playing a move declines it."
            busy={busy}
            onAnswer={(accept) =>
              accept ? setAsking("acceptDraw") : send({ type: "answerDraw", accept })
            }
          />
        )
      }
      next={you && <Rematch view={view} you={you} busy={busy} onAsk={() => send({ type: "rematch" })} />}
      onAction={(action) => send({ type: "action", action, version: view.version })}
    >
      {!you && <p className="text-muted">You’re watching this game.</p>}
      {you && !over && (
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            disabled={busy || view.draw.asked[you]}
            onClick={() => setAsking("offerDraw")}
          >
            {view.draw.offeredBy === you ? "Draw offered" : view.draw.asked[you] ? "Draw declined" : "Offer draw"}
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => setAsking("resign")}
          >
            Resign
          </button>
        </div>
      )}
      {asking === "resign" && (
        <ConfirmPopup
          title="Resign this game?"
          text="Your opponent wins."
          action="Yes, resign"
          danger
          onConfirm={() => send({ type: "resign" })}
          onClose={stopAsking}
        />
      )}
      {asking === "offerDraw" && (
        <ConfirmPopup
          title="Offer a draw?"
          text="If your opponent accepts, the game ends with no winner."
          action="Yes, offer"
          onConfirm={() => send({ type: "offerDraw" })}
          onClose={stopAsking}
        />
      )}
      {asking === "acceptDraw" && (
        <ConfirmPopup
          title="End this game as a draw?"
          action="Yes, draw"
          onConfirm={() => send({ type: "answerDraw", accept: true })}
          onClose={stopAsking}
        />
      )}
    </GameScreen>
  );
}

function Rematch({ view, you, busy, onAsk }: {
  view: RoomView;
  you: Color;
  busy: boolean;
  onAsk: () => void;
}) {
  if (view.rematch[you]) return <p className="text-muted">Waiting for your opponent to accept a rematch.</p>;
  const asked = view.rematch[you === "w" ? "b" : "w"];
  return (
    <div>
      {asked && <p className="mb-2">Your opponent wants a rematch.</p>}
      <button className="btn-primary w-full" disabled={busy} onClick={onAsk}>
        {asked ? "Accept rematch" : "Rematch with colors swapped"}
      </button>
    </div>
  );
}

function ShareLink() {
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const url = window.location.href;
  return (
    <div className="rounded-md border border-line bg-white p-4 text-left">
      <label htmlFor="share" className="font-medium">Send this link to your opponent</label>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="share"
          ref={field}
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="min-w-40 flex-1 rounded-md border border-line px-3 py-2"
        />
        {"share" in navigator && (
          // Closing the share sheet rejects, which is fine.
          <button className="btn-primary" onClick={() => navigator.share({ url }).catch(() => {})}>
            Share
          </button>
        )}
        <button
          className="btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              field.current?.select(); // some in-app browsers do not allow it, so leave it ready to copy
            }
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}
