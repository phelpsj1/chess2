import { type Action, type Draft, fromName as at } from "@/game";
import type { Ended } from "../../labels";

/** One position and what is played in it, with the acts that should be shown. */
export interface Scene {
  /** What is shown, act by act. Empty for a plain slide. */
  shows: string[];
  fen: string;
  white?: Partial<Draft>;
  black?: Partial<Draft>;
  actions?: Action[];
  ended?: Ended;
  /** White's piece that was captured on the turn before. */
  lost?: "q" | "r";
  deadPawns?: number;
}

const move = (from: string, to: string, more = {}): Action => ({ type: "move", from: at(from), to: at(to), ...more });
const blast = (from: string): Action => ({ type: "blast", from: at(from) });
const reaper = { n: "reaper" } as const;
const regent = { q: "regent" } as const;

export const SCENES: Scene[] = [
  { shows: [], fen: "6k1/5ppp/8/8/8/2B5/PP3PPP/6K1 w - - 0 1", actions: [move("c3", "e5")] },
  { shows: ["reaper"], fen: "6k1/pp3ppp/2rb4/3Np3/2P1n3/8/PP3PPP/6K1 w - - 0 1", white: reaper, actions: [blast("d5")] },
  { shows: ["reaper duel"], fen: "6k1/pp3ppp/4q3/3N4/8/8/PP3PPP/6K1 w - - 0 1", white: reaper, actions: [blast("d5")] },
  // One enemy piece, but one of its own goes too
  { shows: ["reaper"], fen: "6k1/pp3ppp/4q3/3NP3/8/8/PP3PPP/6K1 w - - 0 1", white: reaper, actions: [blast("d5")] },
  { shows: ["regent"], fen: "6k1/pp3ppp/3b4/3Qn3/8/8/PPP2PPP/6K1 w - - 0 1", white: regent, actions: [blast("d5")] },
  { shows: ["regent drop"], fen: "r5k1/pp3ppp/2pb4/3Qn3/4p3/8/PPP2PPP/6K1 w - - 0 1", white: regent, actions: [blast("d5")] },
  { shows: ["vaulter"], fen: "6k1/5ppp/8/8/8/3P4/PP1R1PPP/6K1 w - - 0 1", white: { r: "vaulter" }, actions: [move("d2", "d4")] },
  { shows: ["garrison"], fen: "3n2k1/5pp1/7p/8/3R4/8/PP3PP1/6K1 w - - 0 1", white: { r: "garrison" }, deadPawns: 1, actions: [move("d4", "d8")] },
  { shows: ["bastion"], fen: "3q2k1/5ppp/8/8/8/3R4/PP3PPP/6K1 w - - 0 1", white: { r: "bastion" }, actions: [move("d3", "e2")] },
  { shows: ["ambusher"], fen: "6k1/5ppp/2p5/3b4/8/2N5/PP3PPP/6K1 w - - 0 1", white: { n: "ambusher" }, actions: [move("c3", "d5", { returnHome: true })] },
  { shows: ["outrider"], fen: "6k1/2p2p2/3p3p/4pp2/5p2/5N2/PP3PP1/6K1 w - - 0 1", white: { n: "outrider" }, actions: [move("f3", "g5", { then: at("h7") })] },
  { shows: ["pastor"], fen: "6k1/5ppp/8/2q5/8/2B5/PP3PPP/6K1 w - - 0 1", white: { b: "pastor" }, actions: [move("c3", "d3")] },
  { shows: ["saint"], fen: "6k1/5ppp/8/8/3B4/8/PP3PPP/6K1 w - - 0 1", white: { b: "saint" }, lost: "r", actions: [{ type: "revive", bishops: [at("d4")] }] },
  { shows: ["saint queen", "queen chosen"], fen: "6k1/5ppp/8/8/2B2B2/8/PP3PPP/6K1 w - - 0 1", white: { b: "saint", q: "regent" }, lost: "q", actions: [{ type: "revive", bishops: [at("c4"), at("f4")] }, { type: "chooseReviveTile", tile: at("f4") }] },
  { shows: ["zealot"], fen: "6k1/5ppp/8/4q3/8/1P6/P4PPP/2B3K1 w - - 0 1", white: { b: "zealot" }, actions: [move("c1", "f8")] },
  { shows: ["valkyrie"], fen: "6k1/7p/3ppp2/3prp2/3ppp2/3Q4/PP3PP1/6K1 w - - 0 1", white: { q: "valkyrie" }, actions: [move("d3", "e5")] },
  { shows: ["trickster"], fen: "q5k1/5ppp/8/8/4N3/8/PP3PPP/3Q2K1 w - - 0 1", white: { q: "trickster" }, actions: [{ type: "swap", from: at("d1"), to: at("e4") }] },
  { shows: ["trickster sacrifice"], fen: "q5k1/5ppp/8/8/4P3/8/PP3PPP/3Q2K1 w - - 0 1", white: { q: "trickster" }, actions: [{ type: "swapSacrifice", from: at("d1"), to: at("e4") }] },
  { shows: ["scion"], fen: "6k1/5ppp/8/4n3/3P4/8/PP3PP1/6K1 w - - 0 1", white: { p: "scion" }, actions: [move("d4", "e5")] },
  { shows: ["lancer"], fen: "6k1/5ppp/8/8/8/8/PP1P1PPP/6K1 w - - 0 1", white: { p: "lancer" }, actions: [move("d2", "d5")] },
  { shows: ["rogue"], fen: "6k1/5ppp/8/3P4/2r5/8/PP3PPP/6K1 w - - 0 1", white: { p: "rogue" }, actions: [move("d5", "c4")] },
  { shows: ["capture"], fen: "6k1/5ppp/8/4n3/8/2B5/PP3PPP/6K1 w - - 0 1", actions: [move("c3", "e5")] },
  { shows: ["upset"], fen: "6k1/5ppp/8/4q3/3P4/8/PP3PPP/6K1 w - - 0 1", actions: [move("d4", "e5")] },
  { shows: ["castle"], fen: "6k1/5ppp/8/8/8/8/PP3PPP/4K2R w K - 0 1", actions: [move("e1", "g1")] },
  { shows: ["slide", "promotion"], fen: "8/1P3ppk/8/8/8/8/P4PPP/6K1 w - - 0 1", white: regent, actions: [move("b7", "b8", { promotion: "q" })] },
  { shows: ["capture", "promotion"], fen: "2r5/1P3ppk/8/8/8/8/P4PPP/6K1 w - - 0 1", white: { q: "valkyrie" }, actions: [move("b7", "c8", { promotion: "q" })] },
  { shows: ["en passant"], fen: "6k1/5ppp/8/3pP3/8/8/PP3PPP/6K1 w - d6 0 1", actions: [move("e5", "d6")] },
  { shows: ["slide", "mate"], fen: "6k1/5ppp/8/8/8/8/PP3PPP/4R1K1 w - - 0 1", actions: [move("e1", "e8")] },
  { shows: ["capture", "mate"], fen: "4n1k1/5ppp/8/8/8/8/PP3PPP/4R1K1 w - - 0 1", actions: [move("e1", "e8")] },
  { shows: ["slide", "stalemate"], fen: "7k/4Q3/6P1/8/8/8/PP3P2/6K1 w - - 0 1", actions: [move("e7", "f7")] },
  { shows: ["resign"], fen: "8/5pk1/8/8/3Q4/8/PP3PPP/6K1 b - - 0 1", ended: "b" },
  { shows: ["draw"], fen: "8/5pk1/5n2/8/8/2N5/PP2K3/8 w - - 0 1", ended: "draw" },
  // Two moves that arrive together
  { shows: ["capture", "slide"], fen: "6k1/5ppp/8/4n3/8/2B5/PP3PPP/6K1 w - - 0 1", actions: [move("c3", "e5"), move("h7", "h6")] },
  // The mating move and the blast after it are one turn. The king does not fall over first.
  { shows: ["slide", "regent mate"], fen: "6r1/5ppp/4k3/8/8/8/P5PP/3QR1K1 w - - 0 1", white: regent, actions: [move("d1", "d4"), blast("d4")] },
];
