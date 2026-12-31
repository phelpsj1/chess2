import { hashToken, newToken, readBody, respond, seatFrom } from "@/server/http";
import { recordOfRoom } from "@/server/records";
import { handle, isOver, Refused, type RoomRequest, viewFor } from "@/server/room";

type Context = { params: Promise<{ id: string }> };

const ATTEMPTS = 4;
/** How long a waiting request is held. Cloudflare gives up on silent ones after 100 seconds. */
const HOLD_MS = 25_000;
const missing = () => new Refused("This game does not exist or has expired", 404);

/** Pages show this in place of the game. Reloading brings them back to the same seat. */
const outdated = () => new Refused("Chess Two was updated. Reload this page to get back to your game.", 503);

/**
 * The room as this visitor may see it, or 204 if `?version=` is already current.
 * With `&wait=1` the answer is held until something changes, so moves arrive at once.
 */
export async function GET(request: Request, { params }: Context) {
  return respond(async (store) => {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    if (!searchParams.has("page")) throw outdated();
    const known = searchParams.get("version");
    if (known !== null && searchParams.has("wait")) {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(HOLD_MS)]);
      await store.waitForChange(id, Number(known), signal);
    }
    if (known !== null && String(await store.version(id)) === known) {
      return new Response(null, { status: 204 });
    }
    const found = await store.get(id);
    if (!found) throw missing();
    return Response.json(viewFor(found.room, found.version, seatFrom(request)));
  });
}

/** Handles a `RoomRequest`. Joining also returns the new player's token. */
export async function POST(request: Request, { params }: Context) {
  return respond(async (store) => {
    const { id } = await params;
    const body = (await readBody(request)) as unknown as RoomRequest;
    let seat = seatFrom(request);
    let token: string | undefined;
    if (body.type === "join" && !seat) {
      token = newToken();
      seat = hashToken(token);
    }
    if (!seat) throw new Refused("You are not a player in this game", 403);

    // Retry if the other player saved a change in between.
    for (let i = 0; i < ATTEMPTS; i++) {
      const found = await store.get(id);
      if (!found) throw missing();
      const next = handle(found.room, found.version, seat, body);
      const record = isOver(next) && !isOver(found.room) ? recordOfRoom(id, next, Date.now()) : null;
      if (next === found.room || (await store.save(id, next, found.version, record))) {
        const version = next === found.room ? found.version : found.version + 1;
        return Response.json({ view: viewFor(next, version, seat), token });
      }
    }
    throw new Refused("The game is busy, try again");
  });
}
