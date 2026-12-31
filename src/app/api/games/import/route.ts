import { requireOwner, respond } from "@/server/http";
import { recordOfRoom } from "@/server/records";

/** Keeps online games that ended before games were kept. Safe to run again. */
export async function POST(request: Request) {
  return respond(async (store) => {
    requireOwner(request);
    let cursor = "0";
    let [rooms, finished] = [0, 0];
    do {
      const page = await store.roomIds(cursor);
      cursor = page.cursor;
      rooms += page.ids.length;
      for (let i = 0; i < page.ids.length; i += 20) {
        await Promise.all(page.ids.slice(i, i + 20).map(async (id) => {
          const found = await store.get(id);
          const record = found && recordOfRoom(id, found.room, found.room.playedAt ?? null);
          if (!record) return;
          finished++;
          await store.keep(record);
        }));
      }
    } while (cursor !== "0");
    return Response.json({ rooms, finished });
  });
}
