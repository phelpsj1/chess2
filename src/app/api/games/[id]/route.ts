import { requireOwner, respond } from "@/server/http";
import { unpackMoves } from "@/server/records";
import { Refused } from "@/server/room";

/** The moves of one kept game, for the owner. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(async (store) => {
    requireOwner(request);
    const moves = await store.keptMoves((await params).id);
    if (moves === null) throw new Refused("There is no such game", 404);
    return Response.json({ log: unpackMoves(moves) });
  });
}
