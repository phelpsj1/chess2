import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/basePath";
import { applyAction, type Color, finishingBlasts, getResult } from "@/game";
import { ROOM_PAGE, type RoomRequest, type RoomView } from "@/server/room";

const tokenKey = (id: string) => `chess2:${id}`;

async function call<T>(path: string, token: string | null, body?: unknown, signal?: AbortSignal): Promise<T | null> {
  const response = await fetch(BASE_PATH + path, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    signal,
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      ...(body !== undefined && { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new RequestError(data.error ?? "Something went wrong", response.status, !!data.error);
  }
  return data as T;
}

class RequestError extends Error {
  /** `fromGame` is false when something in between answered, such as a hosting error page. */
  constructor(message: string, readonly status: number, readonly fromGame: boolean) {
    super(message);
  }
}

/** Creates a room, remembers this browser's seat and returns the room id. */
export async function createRoom(color: Color): Promise<string> {
  const created = await call<{ id: string; token: string }>("/api/rooms", null, { color });
  localStorage.setItem(tokenKey(created!.id), created!.token);
  return created!.id;
}

const MINUTE = 60_000;
/** Quiet games stop holding a request open, which keeps a server running. */
const HOLD_UNTIL_QUIET_MS = 5 * MINUTE;
/** The longest wait between tries while the server is not answering. */
const SLOWEST_RETRY_MS = MINUTE;
/** Longer than the server holds a request, so passing this means the connection died. */
const GIVE_UP_MS = 35_000;

/** True while moves are being played, or the winner can still blow up the king. Only then is it worth holding a request to get news at once. */
const isLive = ({ state, resigned, draw }: RoomView) =>
  state !== null && resigned === null && !draw.agreed &&
  (getResult(state).status === "playing" || finishingBlasts(state).length > 0);

/** How long to wait before asking again when the server answered "no change" at once. */
function pollDelay(view: RoomView | null, quietMs: number): number {
  if (quietMs > 30 * MINUTE) return MINUTE;
  if (!view || !isLive(view)) return quietMs > 3 * MINUTE ? 10_000 : 2_000;
  if (quietMs > 15 * MINUTE) return 15_000;
  if (quietMs > 3 * MINUTE) return 5_000;
  return view.you === view.state!.turn ? 3_000 : 1_500;
}

/** Waits longer after each failure, and not the same for everyone, so a struggling server can recover. */
const retryDelay = (failures: number) =>
  Math.min(SLOWEST_RETRY_MS, 1_500 * 2 ** (failures - 1)) * (0.75 + Math.random() / 2);

/**
 * Keeps a room in sync by asking for changes. The server holds each request until there is one.
 * Reloading or reconnecting just asks again.
 */
export function useRoom(id: string) {
  const [view, setView] = useState<RoomView | null>(null);
  /** A problem that ends things, such as a missing room. */
  const [fatal, setFatal] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  /** Why the last request was refused. */
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current = useRef<RoomView | null>(null);
  const changedAt = useRef(0);
  const sending = useRef(false);
  /** The last request failed, so the next one should answer at once rather than be held. */
  const lost = useRef(false);
  /** Asks again now, replacing any held request. */
  const ask = useRef(() => {});

  const showOffline = useCallback((value: boolean) => {
    lost.current = value;
    setOffline(value);
  }, []);

  const accept = useCallback((next: RoomView) => {
    // An answer can arrive late. Never go back to an older version.
    if (current.current && next.version < current.current.version) return;
    current.current = next;
    changedAt.current = Date.now();
    setView(next);
  }, []);

  /** Fetches the room. False if nothing has changed. */
  const load = useCallback(async (signal?: AbortSignal, wait = false) => {
    const known = signal && current.current?.version;
    const query = `?page=${ROOM_PAGE}${known == null ? "" : `&version=${known}${wait ? "&wait=1" : ""}`}`;
    const token = localStorage.getItem(tokenKey(id));
    const next = await call<RoomView>(
      `/api/rooms/${encodeURIComponent(id)}${query}`, token, undefined, signal,
    );
    // While sending, the screen is ahead of the server and the reply to that brings the news.
    // An answer asked for before joining would show this player as a visitor.
    const outdated = sending.current || token !== localStorage.getItem(tokenKey(id));
    if (next && !outdated) accept(next);
    showOffline(false);
    return next !== null;
  }, [id, accept, showOffline]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    let failures = 0;
    changedAt.current = Date.now();

    async function tick() {
      // Only one request at a time: a new one replaces any that is still held.
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) return;
      const { signal } = (request = new AbortController());
      timer = setTimeout(tick, GIVE_UP_MS);
      const startedAt = Date.now();
      const quietMs = () => Date.now() - changedAt.current;
      const reconnecting = lost.current;
      let delay = 0;
      try {
        const live = current.current !== null && isLive(current.current);
        const changed = await load(signal, live && !reconnecting && quietMs() < HOLD_UNTIL_QUIET_MS);
        failures = 0;
        // An instant "no change" means the request was not held, so do not ask again right away.
        const held = Date.now() - startedAt > 5_000;
        if (!changed && !held && !reconnecting) delay = pollDelay(current.current, quietMs());
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof RequestError && error.fromGame && [404, 503].includes(error.status)) {
          clearTimeout(timer);
          setFatal(error.message);
          return;
        }
        showOffline(true);
        delay = retryDelay(++failures);
      }
      if (signal.aborted) return;
      clearTimeout(timer);
      timer = setTimeout(tick, delay);
    }
    // Hidden tabs stop asking, then catch up as soon as they are seen again.
    const wake = () => {
      if (!document.hidden) changedAt.current = Date.now();
      void tick();
    };
    ask.current = () => void tick();
    ask.current();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    // A held request does not notice a lost connection. A new one does.
    window.addEventListener("offline", tick);
    return () => {
      clearTimeout(timer);
      request?.abort();
      ask.current = () => {};
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", tick);
    };
  }, [load, showOffline]);

  const send = useCallback(async (request: RoomRequest) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setNotice(null);
    const before = current.current;
    // Show the player's own move at once. The server still has the final say.
    if (request.type === "action" && before?.state) {
      setView({ ...before, state: applyAction(before.state, request.action) });
    }
    try {
      const token = localStorage.getItem(tokenKey(id));
      const answer = await call<{ view: RoomView; token?: string }>(
        `/api/rooms/${encodeURIComponent(id)}`, token, request,
      );
      if (answer?.token) localStorage.setItem(tokenKey(id), answer.token);
      accept(answer!.view);
      showOffline(false);
    } catch (error) {
      setView(current.current);
      if (error instanceof RequestError) setNotice(error.message);
      else showOffline(true);
      sending.current = false;
      // The request may have arrived even though the answer did not.
      await load().catch(() => {});
      ask.current();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, [id, accept, load, showOffline]);

  return { view, fatal, offline, notice, busy, send };
}
