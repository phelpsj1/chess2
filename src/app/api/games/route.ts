import { readBody, requireOwner, respond } from "@/server/http";
import { limitReports } from "@/server/limit";
import { recordOfReport } from "@/server/records";

/** Most games kept before those sent by browsers are turned away. About 100 MB of the free 256. */
const MOST_GAMES = 50_000;

/** Some of the kept games, for the owner. Ask again with the cursor until it is "0". */
export async function GET(request: Request) {
  return respond(async (store) => {
    requireOwner(request);
    const from = new URL(request.url).searchParams.get("cursor") ?? "0";
    const { cursor, summaries } = await store.kept(from);
    return Response.json({ cursor, games: summaries.map((summary) => JSON.parse(summary)) });
  });
}

/** Keeps a game that a browser ran by itself: against the computer, or on one device. */
export async function POST(request: Request) {
  return respond(async (store) => {
    const body = await readBody(request);
    if (request.headers.has("x-chess2-test")) return new Response(null, { status: 204 });
    await limitReports(store, request);
    await store.keep(recordOfReport(body, Date.now()), MOST_GAMES);
    return new Response(null, { status: 204 });
  });
}
