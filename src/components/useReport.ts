import { useEffect } from "react";
import { BASE_PATH } from "@/basePath";
import type { FinishedGame } from "@/server/records";

/** Sends a game that ran only in this browser to be kept, once it is over. Nothing says who played. */
export function useReport(game: FinishedGame | null) {
  // A blast after checkmate adds to the log, but the server knows it is the same game.
  // `key` stands for the whole game, which is a new object on every render.
  const key = game && JSON.stringify([game.drafts, game.ended, game.log?.length]);
  useEffect(() => {
    if (!game) return;
    // Losing a record is not worth telling the player about.
    fetch(`${BASE_PATH}/api/games`, {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(game),
    }).catch(() => {});
  }, [key]);
}
