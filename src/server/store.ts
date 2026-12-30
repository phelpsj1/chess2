import type { Room } from "./room";

export interface Stored {
  room: Room;
  /** Goes up by one on every change. */
  version: number;
}

export interface Store {
  get(id: string): Promise<Stored | null>;
  version(id: string): Promise<number | null>;
  /** Saves only if the stored version is still `expected` (0 for a new room). */
  save(id: string, room: Room, expected: number): Promise<boolean>;
  /**
   * Resolves once the version is no longer `known`, or `signal` aborts, or watching fails.
   * It never rejects, so check the version afterwards.
   */
  waitForChange(id: string, known: number, signal: AbortSignal): Promise<void>;
  /** Adds one to a counter and returns the new count. The counter goes away after `seconds`. */
  count(key: string, seconds: number): Promise<number>;
}

/** Unused rooms disappear on their own. Every change restarts the clock. */
const LIFETIME_SECONDS = 14 * 24 * 60 * 60;

const SAVE_IF_UNCHANGED = `
if (redis.call('HGET', KEYS[1], 'version') or '0') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'version', ARGV[1] + 1, 'room', ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[3])
redis.call('PUBLISH', KEYS[1], 'changed')
return 1`;

/** Talks to Upstash Redis over its REST API, which takes one command as a JSON array. */
export function redisStore(url: string, token: string): Store {
  async function command<T>(...parts: (string | number)[]): Promise<T> {
    const response = await fetch(url, {
      method: "POST",
      cache: "no-store",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(parts),
      signal: AbortSignal.timeout(5_000),
    });
    const { result, error } = await response.json();
    if (!response.ok || error) throw new Error(`Redis: ${error ?? response.status}`);
    return result as T;
  }
  const key = (id: string) => `room:${id}`;

  return {
    async get(id) {
      const [version, room] = await command<(string | null)[]>("HMGET", key(id), "version", "room");
      return version && room ? { room: JSON.parse(room), version: Number(version) } : null;
    },
    async version(id) {
      const version = await command<string | null>("HGET", key(id), "version");
      return version === null ? null : Number(version);
    },
    async save(id, room, expected) {
      const args = [expected, JSON.stringify(room), LIFETIME_SECONDS];
      return (await command<number>("EVAL", SAVE_IF_UNCHANGED, 1, key(id), ...args)) === 1;
    },
    async waitForChange(id, known, signal) {
      const done = new AbortController();
      const stop = () => done.abort();
      signal.addEventListener("abort", stop);
      if (signal.aborted) stop();
      try {
        // Upstash streams messages as server-sent events: "data: subscribe,<channel>,1" once
        // listening, then "data: message,<channel>,<text>" for each save.
        const response = await fetch(`${url}/subscribe/${encodeURIComponent(key(id))}`, {
          method: "POST",
          cache: "no-store",
          headers: { authorization: `Bearer ${token}`, accept: "text/event-stream" },
          signal: done.signal,
        });
        if (!response.ok || !response.body) throw new Error(`Redis: subscribe ${response.status}`);
        let text = "";
        let listening = false;
        for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
          text += chunk;
          if (/^data: ?message,/m.test(text)) return;
          if (!listening && /^data: ?subscribe,/m.test(text)) {
            listening = true;
            // A save may have landed just before we started listening.
            if ((await this.version(id)) !== known) return;
          }
        }
      } catch (error) {
        if (!done.signal.aborted) console.error(error);
      } finally {
        signal.removeEventListener("abort", stop);
        stop();
      }
    },
    async count(key, seconds) {
      const count = await command<number>("INCR", key);
      if (count === 1) await command("EXPIRE", key, seconds);
      return count;
    },
  };
}

/** For local development and tests. Lost when the process stops. */
export function memoryStore(): Store {
  const rooms = new Map<string, { json: string; version: number }>();
  const counts = new Map<string, number>();
  const saves = new EventTarget();
  return {
    async get(id) {
      const found = rooms.get(id);
      return found ? { room: JSON.parse(found.json), version: found.version } : null;
    },
    async version(id) {
      return rooms.get(id)?.version ?? null;
    },
    async save(id, room, expected) {
      if ((rooms.get(id)?.version ?? 0) !== expected) return false;
      rooms.set(id, { json: JSON.stringify(room), version: expected + 1 });
      saves.dispatchEvent(new Event(id));
      return true;
    },
    waitForChange(id, known, signal) {
      return new Promise((resolve) => {
        if (signal.aborted || rooms.get(id)?.version !== known) return resolve();
        const finish = () => {
          saves.removeEventListener(id, finish);
          signal.removeEventListener("abort", finish);
          resolve();
        };
        saves.addEventListener(id, finish);
        signal.addEventListener("abort", finish);
      });
    },
    async count(key) {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return count;
    },
  };
}

const shared = globalThis as { chessTwoStore?: Store };

/** Null when running on Vercel without a database, where memory would not be shared. */
export function getStore(): Store | null {
  if (shared.chessTwoStore) return shared.chessTwoStore;
  const { env } = process;
  // Vercel's Upstash integration sets the KV_ names. Upstash itself uses the others.
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) shared.chessTwoStore = redisStore(url, token);
  else if (env.VERCEL) return null;
  else shared.chessTwoStore = memoryStore();
  return shared.chessTwoStore;
}
