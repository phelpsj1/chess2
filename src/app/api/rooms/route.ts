import { hashToken, newId, newToken, readBody, respond } from "@/server/http";
import { limitNewGames } from "@/server/limit";
import { newRoom, Refused } from "@/server/room";

/** Creates a room and seats its creator. */
export async function POST(request: Request) {
  return respond(async (store) => {
    const { color } = await readBody(request);
    if (color !== "w" && color !== "b") throw new Refused("Pick a color", 400);
    await limitNewGames(store, request);
    const [id, token] = [newId(), newToken()];
    if (!(await store.save(id, newRoom(color, hashToken(token)), 0))) throw new Error("Id taken");
    return Response.json({ id, token });
  });
}
