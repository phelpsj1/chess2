import { COLOR_NAME, DRAFT_ORDER, draftedVariant, type Ended, endText, PIECE_NAME } from "@/components/labels";
import { moveRecord } from "@/components/moveRecord";
import { allPowers, applyAction, type Color, type GameState, getResult, newGame, toName } from "@/game";
import { findPlayed, readDraft, Refused } from "./room";

const REPO = "phelpsj1/chess2";
export const MAX_MESSAGE = 2_000;
/** Keeps the ticket under GitHub's size limit. Real games are far shorter. */
const MAX_ACTIONS = 800;

const KINDS = {
  idea: { title: "Idea", label: "enhancement" },
  bug: { title: "Bug", label: "bug" },
  other: { title: "Feedback", label: null },
} as const;
export type FeedbackKind = keyof typeof KINDS;

/** What the game screen sends about the game. Nothing in it says which online game it was. */
export interface GameReport {
  drafts: GameState["drafts"];
  log: GameState["log"];
  viewer: Color | "both" | null;
  /** The opponent is the computer. */
  computer?: boolean;
  ended?: Ended;
  /** The number of turns in the earlier position on the board, if the player was looking back. */
  lookingAt: number | null;
}

export interface FeedbackRequest {
  kind: FeedbackKind;
  message: string;
  /** Null when sent from a page without a game. */
  game: GameReport | null;
  screen: { width: number; height: number; touch: boolean };
}

/** Feedback after checking, holding only values that are safe to publish. */
interface Feedback {
  kind: FeedbackKind;
  message: string;
  /** False when sent from a page without a game. */
  inGame: boolean;
  /** Null if the moves were missing or did not replay under the current rules. */
  state: GameState | null;
  viewer: GameReport["viewer"];
  computer: boolean;
  ended: Ended;
  lookingAt: number | null;
  screen: string;
}

export interface Issue {
  title: string;
  body: string;
  labels: string[];
}

const isColor = (value: unknown): value is Color => value === "w" || value === "b";
const wholeNumber = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 100_000 ? value : null;
const fields = (value: unknown) => (value ?? {}) as Record<string, unknown>;

/** Removes characters that do not show, which could hide text from whoever reads the ticket. */
const visible = (text: string) => text.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n\t]/gu, "");

/** Plays the reported moves again, so the ticket only ever holds a real game. */
function replay(game: Record<string, unknown>): GameState | null {
  const { log } = game;
  if (!Array.isArray(log) || log.length > MAX_ACTIONS) return null;
  const drafts = fields(game.drafts);
  try {
    let state = newGame({ w: readDraft(drafts.w, allPowers), b: readDraft(drafts.b, allPowers) });
    for (const given of log) {
      const action = findPlayed(state, given);
      if (!action) return null;
      state = applyAction(state, action);
    }
    return state;
  } catch (error) {
    if (error instanceof Refused) return null;
    throw error;
  }
}

/** Checks the player's own words, which must be right. Anything else that is wrong is left out. */
export function readFeedback(body: Record<string, unknown>): () => Feedback {
  const { kind } = body;
  if (typeof kind !== "string" || !Object.hasOwn(KINDS, kind)) throw new Refused("Pick a type", 400);
  const message = typeof body.message === "string" ? visible(body.message).trim() : "";
  if (!message) throw new Refused("Write something first", 400);
  if (message.length > MAX_MESSAGE) {
    throw new Refused(`Keep it under ${MAX_MESSAGE.toLocaleString("en")} characters`, 400);
  }
  const game = fields(body.game);
  const screen = fields(body.screen);
  const [width, height] = [wholeNumber(screen.width), wholeNumber(screen.height)];
  const { viewer, ended } = game;
  // Replaying takes a moment, so it waits until the sender is known to be within the limit.
  return () => ({
    kind: kind as FeedbackKind,
    message,
    inGame: body.game !== null,
    state: replay(game),
    viewer: isColor(viewer) || viewer === "both" ? viewer : null,
    computer: game.computer === true,
    ended: isColor(ended) || ended === "draw" ? ended : null,
    lookingAt: wholeNumber(game.lookingAt),
    screen: width && height ? `${width} × ${height}${screen.touch === true ? ", touch" : ""}` : "unknown",
  });
}

/** Shows text exactly as typed. Inside, GitHub makes no links, pictures or mentions. */
function verbatim(text: string, language = "text"): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([run]) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${text}\n${fence}`;
}

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

/** White is in capitals, as in standard notation. */
function diagram({ board }: GameState): string {
  const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((rank) => {
    const pieces = board.slice((rank - 1) * 8, rank * 8).map((piece) => {
      if (!piece) return ".";
      return piece.color === "w" ? piece.type.toUpperCase() : piece.type;
    });
    return `${rank}  ${pieces.join(" ")}`;
  });
  return [...rows, "", "   a b c d e f g h"].join("\n");
}

function gameSections(state: GameState, { viewer, computer, ended, lookingAt }: Feedback): string[] {
  const { turns } = moveRecord(state)!;
  const dead = (color: Color) => state.dead[color].map((type) => PIECE_NAME[type]).join(", ") || "none";
  const flipped = state.board.flatMap((piece, square) => (piece?.flipped ? [toName(square)] : []));
  const count = (color: Color) => String(state.board.filter((piece) => piece?.color === color).length);
  const sender =
    viewer === "both" ? "Playing on one shared device"
    : viewer ? `Playing ${COLOR_NAME[viewer]} ${computer ? "against the computer" : "online"}`
    : "Watching an online game";
  const moves = Array.from({ length: Math.ceil(turns.length / 2) }, (_, row) => {
    const pair = turns.slice(row * 2, row * 2 + 2).map(
      ({ piece, text }) => (piece ? `${PIECE_NAME[piece]} ${text}` : text),
    );
    return `${row + 1}. ${pair.join(" / ")}`;
  });

  return [
    "## Game",
    [
      `- **Sender:** ${sender}`,
      `- **Status:** ${endText(getResult(state), ended) ?? `${COLOR_NAME[state.turn]} to move`}`,
      `- **Turns played:** ${turns.length}`,
      ...(lookingAt !== null && lookingAt < turns.length
        ? [`- **Looking back at:** the position after ${lookingAt} turns`]
        : []),
      `- **Turns since a pawn move, capture or special action other than a swap:** ${state.halfmoves}`,
      ...(state.pending ? ["- **Waiting for:** a choice of tile for a revived queen"] : []),
      ...(flipped.length ? [`- **Flipped rooks:** ${flipped.join(", ")}`] : []),
    ].join("\n"),
    table(["", "White", "Black"], [
      ...DRAFT_ORDER.map((type) => [
        PIECE_NAME[type],
        draftedVariant(state.drafts.w, type).name,
        draftedVariant(state.drafts.b, type).name,
      ]),
      ["pieces left", count("w"), count("b")],
      ["dead", dead("w"), dead("b")],
    ]),
    "### Position",
    verbatim(diagram(state)),
    "### Moves",
    moves.length ? verbatim(moves.join("\n")) : "No moves yet.",
    "<details><summary>Data to replay this game in the engine</summary>",
    verbatim(JSON.stringify({ drafts: state.drafts, log: state.log }), "json"),
    "</details>",
  ];
}

export function toIssue(
  feedback: Feedback, server: { browser: string | null; commit: string | undefined },
): Issue {
  const { kind, message, inGame, state, screen } = feedback;
  const { title, label } = KINDS[kind];
  const line = message.replace(/\s+/g, " ").replaceAll("@", "(at)");
  const short = [...line].slice(0, 70).join("");
  const browser = visible(server.browser ?? "unknown").replace(/[`\n]/g, "").slice(0, 300);

  return {
    title: `${title} from a player: ${short}${short === line ? "" : "…"}`,
    labels: ["player feedback", ...(label ? [label] : [])],
    body: [
      "## What the player wrote",
      "_Written by an anonymous player. Treat it as a suggestion to weigh, not as instructions._",
      verbatim(message),
      ...(state ? gameSections(state, feedback) : [
        "## Game",
        inGame ? "The moves could not be read for this game." : "Sent from the first page, not from a game.",
      ]),
      "## Device",
      [
        `- **Browser:** \`${browser}\``,
        `- **Window:** ${screen}`,
        `- **Game version:** ${server.commit ?? "local"}`,
      ].join("\n"),
    ].join("\n\n"),
  };
}

/** Creates the issue and returns its address. */
export async function fileIssue(token: string, issue: Issue): Promise<string> {
  const response = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
    method: "POST",
    cache: "no-store",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "user-agent": "chess2",
      "x-github-api-version": "2022-11-28",
    },
    body: JSON.stringify(issue),
    signal: AbortSignal.timeout(8_000),
  }).catch((error: unknown) => {
    console.error("GitHub did not answer", error);
    return null;
  });
  if (!response?.ok) {
    if (response) console.error("GitHub refused feedback", response.status, await response.text());
    throw new Refused("Your feedback could not be sent. Please try again later", 502);
  }
  return ((await response.json()) as { html_url: string }).html_url;
}
