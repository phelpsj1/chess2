import { hashToken, newId, newToken, readBody, respond } from "@/server/http";
import { limitNewGames } from "@/server/limit";
import { newRoom, Refused } from "@/server/room";

const ATTEMPTS = 4;

/** Creates a room and seats its creator. */
export async function POST(request: Request) {
  return respond(async (store) => {
    const { color } = await readBody(request);
    if (color !== "w" && color !== "b") throw new Refused("Pick a color", 400);
    await limitNewGames(store, request);
    const token = newToken();
    const room = newRoom(color, hashToken(token));
    if (request.headers.has("x-chess2-test")) room.test = true;
    // Saving fails if another game already has this code, so pick a new one.
    for (let i = 0; i < ATTEMPTS; i++) {
      const id = newId();
      if (await store.save(id, room, 0)) return Response.json({ id, token });
    }
    throw new Error("No free game code");
  });
}
