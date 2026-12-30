import { createHash, timingSafeEqual } from "node:crypto";
import { isIPv6 } from "node:net";
import { Refused } from "./room";
import type { Store } from "./store";

/** A guess: room for an office or a phone network, which share one address. Change it freely. */
export const GAMES_PER_HOUR = 100;

/** Also guesses. */
export const FEEDBACK_PER_HOUR = 20;
export const FEEDBACK_PER_DAY = 200;

const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * HOUR_SECONDS;

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/**
 * The player's address. Vercel sets `x-forwarded-for` itself, so it cannot be faked there, but for
 * joeis.here it names Cloudflare. The Worker there sends the real address, along with a secret
 * because anyone can send headers straight to Vercel.
 */
function addressOf({ headers }: Request): string {
  const secret = process.env.PROXY_SECRET;
  const given = headers.get("x-proxy-secret");
  const player = headers.get("x-player-address");
  if (secret && given && player && timingSafeEqual(sha256(given), sha256(secret))) return player;
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

/** Who is asking, as far as we can tell without logins. */
function networkOf(request: Request): string {
  const address = addressOf(request);
  if (!isIPv6(address) || address.includes(".")) return address;
  // One home gets a whole block of IPv6 addresses, named by the first four groups.
  const [start, end] = address.split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const after = end ? end.split(":") : [];
    groups.push(...Array(8 - groups.length - after.length).fill("0"), ...after);
  }
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":");
}

/**
 * Counts one more use of something against the caller's network and refuses it past the limit.
 * Counts restart on the hour. Costs one database command, or two for the first use of the hour.
 */
async function limit(
  store: Store, request: Request, now: number, use: { key: string; perHour: number; name: string },
): Promise<void> {
  const seconds = Math.floor(now / 1000);
  // Hashed so that addresses are not stored as plain text.
  const network = sha256(networkOf(request)).toString("hex").slice(0, 32);
  const key = `${use.key}:${network}:${Math.floor(seconds / HOUR_SECONDS)}`;
  if ((await store.count(key, HOUR_SECONDS)) <= use.perHour) return;

  const minutes = Math.ceil((HOUR_SECONDS - (seconds % HOUR_SECONDS)) / 60);
  const wait = minutes === 1 ? "1 minute" : `${minutes} minutes`;
  throw new Refused(`Too many ${use.name} from your network. Try again in ${wait}`, 429);
}

export const limitNewGames = (store: Store, request: Request, now = Date.now()) =>
  limit(store, request, now, { key: "new-games", perHour: GAMES_PER_HOUR, name: "new games" });

/** Also capped for everyone together, so that nobody can flood the ticket list from many networks. */
export async function limitFeedback(store: Store, request: Request, now = Date.now()): Promise<void> {
  await limit(store, request, now, {
    key: "feedback", perHour: FEEDBACK_PER_HOUR, name: "feedback messages",
  });
  const day = Math.floor(now / 1000 / DAY_SECONDS);
  if ((await store.count(`feedback-all:${day}`, DAY_SECONDS)) > FEEDBACK_PER_DAY) {
    throw new Refused("We’ve had a lot of feedback today. Please try again tomorrow", 429);
  }
}
