"use client";

import Link from "next/link";
import { DRAFT_ORDER, PIECE_NAME } from "./labels";
import { PieceIcon } from "./PieceIcon";
import { PowerDiagram } from "./PowerDiagram";
import { draftOptions, getVariant } from "@/game";

/** Every power a player can pick, for reading before a game. */
export function Powers() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link className="text-accent underline underline-offset-4" href="/">Back to the start</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">All 15 powers</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Before the game, you pick one power for each kind of piece. It applies to all your pieces of that
        kind. Kings have no powers, and every other rule is normal chess.
      </p>
      {DRAFT_ORDER.map((type) => (
        <section key={type} className="mt-7">
          <h2 className="text-lg font-medium capitalize">{PIECE_NAME[type]}</h2>
          <ul className="mt-2 grid gap-2 sm:gap-3 md:grid-cols-3">
            {draftOptions(type).map((id) => {
              const { name, text } = getVariant(type, id);
              return (
                <li key={id} className="flex flex-col justify-between gap-3 rounded-md border border-line bg-white p-3 sm:p-4">
                  <div className="flex gap-3">
                    <PieceIcon color="w" type={type} power={id} className="size-12" />
                    <div>
                      <h3 className="font-semibold">{name}</h3>
                      <p className="mt-1 text-sm text-muted">{text}</p>
                    </div>
                  </div>
                  <PowerDiagram color="w" type={type} power={id} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="mt-8">
        <a
          className="text-accent underline underline-offset-4"
          href="https://github.com/phelpsj1/chess2/blob/main/docs/rules.md"
          target="_blank"
          rel="noreferrer"
        >
          Read the full rules
        </a>
      </p>
    </main>
  );
}
