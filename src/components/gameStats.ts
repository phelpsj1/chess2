import type { Color, DraftType } from "@/game";
import type { GameRecord } from "@/server/records";

export interface PowerStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

/** Whose powers to count in games against the computer. */
export type Side = "both" | "player" | "computer";

/**
 * How each power of one piece did. Games where both sides had the same power are left out, because it
 * would win and lose at once.
 */
export function powerStats(games: GameRecord[], type: DraftType, side: Side = "both"): Record<string, PowerStats> {
  const stats: Record<string, PowerStats> = {};
  for (const { drafts, winner, player } of games) {
    if (drafts.w[type] === drafts.b[type]) continue;
    for (const color of ["w", "b"] as Color[]) {
      if (side !== "both" && (side === "player") !== (color === player)) continue;
      const power = (stats[drafts[color][type]] ??= { games: 0, wins: 0, losses: 0, draws: 0 });
      power.games++;
      power[winner === null ? "draws" : winner === color ? "wins" : "losses"]++;
    }
  }
  return stats;
}
