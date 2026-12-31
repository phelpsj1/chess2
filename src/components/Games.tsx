"use client";

import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { BASE_PATH } from "@/basePath";
import { type Action, applyAction, draftOptions, type GameState, getVariant, newGame } from "@/game";
import type { GameRecord, HowEnded, Source } from "@/server/records";
import { GameScreen } from "./GameScreen";
import { powerStats, type Side } from "./gameStats";
import { COLOR_NAME, DRAFT_ORDER, draftedVariant, PIECE_NAME } from "./labels";

const KEY = "chess2:games-key";
const SOURCES: [Source, string][] = [["online", "Online"], ["computer", "Against the computer"], ["device", "One device"]];
const SIDES: [Side, string][] = [["both", "Both sides"], ["player", "The player"], ["computer", "The computer"]];
const HOW: Record<HowEnded, string> = {
  checkmate: "checkmate", stalemate: "stalemate", threefold: "repetition", fiftyMove: "the 50-move rule",
  resigned: "resignation", agreed: "agreement",
};
/** Shorter games are mostly people trying things out. */
const SHORT = 10;
const ROWS = 50;

async function ask<T>(path: string, key: string): Promise<T> {
  const response = await fetch(`${BASE_PATH}/api/games${path}`, {
    cache: "no-store",
    headers: { authorization: `Bearer ${key}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

async function loadAll(key: string): Promise<GameRecord[]> {
  // The database may name a game twice while going through them.
  const games = new Map<string, GameRecord>();
  let cursor = "0";
  do {
    const page = await ask<{ cursor: string; games: GameRecord[] }>(`?cursor=${encodeURIComponent(cursor)}`, key);
    for (const game of page.games) games.set(game.id, game);
    cursor = page.cursor;
  } while (cursor !== "0");
  return [...games.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}

const resultText = ({ winner, how }: GameRecord) =>
  `${winner ? `${COLOR_NAME[winner]} won` : "Draw"} by ${HOW[how]}`;
const dateText = ({ at }: GameRecord) =>
  at === null ? "Unknown" : new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The owner's page of finished games. The server gives nothing without the key. */
export function Games() {
  const [key, setKey] = useState<string | null>(null);
  const [games, setGames] = useState<GameRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ game: GameRecord; state: GameState } | null>(null);

  const load = useCallback(async (using: string) => {
    setKey(using);
    setError(null);
    try {
      setGames(await loadAll(using));
      localStorage.setItem(KEY, using);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, []);

  useEffect(() => {
    // A link can carry the key after "#", which browsers never send to a server.
    const given = new URLSearchParams(location.hash.slice(1)).get("key");
    if (given) history.replaceState(null, "", location.pathname);
    const saved = given ?? localStorage.getItem(KEY);
    if (saved) void load(saved);
  }, [load]);

  async function look(game: GameRecord) {
    setError(null);
    try {
      const { log } = await ask<{ log: Action[] | null }>(`/${game.id}`, key!);
      if (!log) throw new Error("The moves of this game were not kept");
      let state = newGame(game.drafts);
      try {
        for (const action of log) state = applyAction(state, action);
      } catch {
        throw new Error("This game cannot be shown under today’s rules");
      }
      setOpen({ game, state });
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  if (open) {
    const { game, state } = open;
    const ended = game.how === "agreed" ? "draw" : game.how !== "resigned" ? null : game.winner === "w" ? "b" : "w";
    return (
      <GameScreen state={state} viewer={null} review ended={ended} onAction={() => {}}>
        <div>
          <p className="text-muted">{dateText(game)}, rules version {game.rules}</p>
          <button className="btn-primary mt-3" onClick={() => setOpen(null)}>Back to all games</button>
        </div>
      </GameScreen>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Finished games</h1>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      {games ? <Overview games={games} onOpen={look} />
        : key && !error ? <p className="mt-3 text-muted">Loading games…</p>
        : <KeyForm onKey={load} />}
    </main>
  );
}

function KeyForm({ onKey }: { onKey: (key: string) => void }) {
  return (
    <form
      className="mt-6 max-w-md"
      onSubmit={(event) => {
        event.preventDefault();
        onKey(String(new FormData(event.currentTarget).get("key")).trim());
      }}
    >
      <label htmlFor="key" className="font-medium">Key</label>
      <div className="mt-2 flex gap-2">
        <input id="key" name="key" type="password" required className="min-w-0 flex-1 rounded-md border border-line bg-white px-3 py-2" />
        <button className="btn-primary">Open</button>
      </div>
    </form>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <label className="text-sm font-medium">
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 block min-h-11 rounded-md border border-line bg-white px-3 text-base font-normal"
      >
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

const Cell = ({ children }: { children: ReactNode }) => <td className="py-2 pr-4 align-top">{children}</td>;

function Table({ head, wide, children }: { head: string[]; wide?: boolean; children: ReactNode }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className={`w-full text-left tabular-nums ${wide ? "min-w-190" : "max-w-2xl"}`}>
        <thead className="border-b border-line text-sm text-muted">
          <tr>{head.map((name) => <th key={name} className="py-2 pr-4 font-medium">{name}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

function Overview({ games, onOpen }: { games: GameRecord[]; onOpen: (game: GameRecord) => void }) {
  const [source, setSource] = useState<Source>("online");
  const [rules, setRules] = useState("all");
  const [side, setSide] = useState<Side>("both");
  const [withShort, setWithShort] = useState(false);
  const [rows, setRows] = useState(ROWS);

  const versions = [...new Set(games.map((game) => game.rules))].sort();
  const shown = useMemo(
    () => games.filter((game) =>
      game.source === source && (rules === "all" || game.rules === rules) &&
      (withShort || (game.turns ?? 0) >= SHORT)),
    [games, source, rules, withShort],
  );
  const count = (id: Source) => games.filter((game) => game.source === id).length;
  const won = (color: "w" | "b") => shown.filter((game) => game.winner === color).length;

  return (
    <>
      <div className="mt-5 flex flex-wrap items-end gap-4">
        <Choice
          label="Games"
          value={source}
          options={SOURCES.map(([id, name]) => [id, `${name} (${count(id)})`])}
          onChange={setSource}
        />
        <Choice
          label="Rules"
          value={rules}
          options={[["all", "All versions"], ...versions.map((id): [string, string] => [id, `Version ${id}`])]}
          onChange={setRules}
        />
        {source === "computer" && <Choice label="Powers of" value={side} options={SIDES} onChange={setSide} />}
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={withShort} onChange={(event) => setWithShort(event.target.checked)} />
          Include games under {SHORT} turns or of unknown length
        </label>
      </div>
      {source !== "online" && (
        <p className="mt-3 text-sm text-muted">These games are sent by players’ browsers, so someone could make them up.</p>
      )}
      <p className="mt-5" data-testid="totals">
        {shown.length} {shown.length === 1 ? "game" : "games"}: White won {won("w")}, Black won {won("b")},{" "}
        {shown.length - won("w") - won("b")} drawn.
      </p>

      <h2 className="mt-8 text-xl font-semibold tracking-tight">Win rate per power</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        Win rate leaves out draws, and games where both sides picked the same power. A few games say little.
      </p>
      <Table head={["Power", "Win rate", "Won", "Lost", "Drawn"]}>
        {DRAFT_ORDER.map((type) => {
          const stats = powerStats(shown, type, source === "computer" ? side : "both");
          return (
            <Fragment key={type}>
              <tr>
                <th colSpan={5} scope="colgroup" className="pt-5 pb-1 font-medium capitalize">{PIECE_NAME[type]}</th>
              </tr>
              {draftOptions(type).map((id) => {
                const { wins, losses, draws } = stats[id] ?? { wins: 0, losses: 0, draws: 0 };
                const decided = wins + losses;
                return (
                  <tr key={id}>
                    <Cell>{getVariant(type, id).name}</Cell>
                    <Cell>{decided ? `${Math.round((100 * wins) / decided)}%` : "None yet"}</Cell>
                    <Cell>{wins}</Cell>
                    <Cell>{losses}</Cell>
                    <Cell>{draws}</Cell>
                  </tr>
                );
              })}
            </Fragment>
          );
        })}
      </Table>

      <h2 className="mt-10 text-xl font-semibold tracking-tight">Games, newest first</h2>
      <Table wide head={["", "Ended", "Result", "Turns", "White’s powers", "Black’s powers"]}>
        {shown.slice(0, rows).map((game) => (
          <tr key={game.id} className="text-sm">
            <Cell>
              {game.turns !== null && (
                <button className="cursor-pointer text-accent underline underline-offset-4" onClick={() => onOpen(game)}>
                  Look
                </button>
              )}
            </Cell>
            <Cell>{dateText(game)}</Cell>
            <Cell>
              {resultText(game)}
              {game.player && <span className="block text-muted">{COLOR_NAME[game.player]} was the player</span>}
            </Cell>
            <Cell>{game.turns ?? "Unknown"}</Cell>
            {(["w", "b"] as const).map((color) => (
              <Cell key={color}>
                {DRAFT_ORDER.map((type) => draftedVariant(game.drafts[color], type).name).join(", ")}
              </Cell>
            ))}
          </tr>
        ))}
      </Table>
      {shown.length > rows && <button className="btn mt-3" onClick={() => setRows(rows + ROWS)}>Show more</button>}
    </>
  );
}
