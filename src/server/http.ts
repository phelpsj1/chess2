import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { CODE_LENGTH, CODE_LETTERS } from "@/gameCode";
import { Refused } from "./room";
import { getStore, type Store } from "./store";

/** The code in a share link. Short, so the caller must handle one that is already taken. */
export const newId = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
export const newToken = () => randomBytes(24).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function seatFrom(request: Request): string | null {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  return token ? hashToken(token) : null;
}

/** Only the site's owner, who has the key, may look at the kept games. */
export function requireOwner(request: Request): void {
  const key = process.env.GAMES_KEY;
  if (!key) throw new Refused("Looking at games is not set up yet", 503);
  const given = seatFrom(request) ?? "";
  const wanted = hashToken(key);
  if (given.length !== wanted.length || !timingSafeEqual(Buffer.from(given), Buffer.from(wanted))) {
    throw new Refused("That key is not right", 403);
  }
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) throw new Refused("Expected JSON", 400);
  return body as Record<string, unknown>;
}

/** Runs a handler with the store, turning refusals into error responses. */
export async function respond(run: (store: Store) => Promise<Response>): Promise<Response> {
  const store = getStore();
  if (!store) return Response.json({ error: "Online play is not set up yet" }, { status: 503 });
  try {
    return await run(store);
  } catch (error) {
    if (error instanceof Refused) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json({ error: "Something went wrong" }, { status: 500 });
  }
}
