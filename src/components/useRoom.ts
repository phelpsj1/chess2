import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/basePath";
import { applyAction, type Color } from "@/game";
import type { RoomRequest, RoomView } from "@/server/room";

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
  if (!response.ok) throw new RequestError(data.error ?? "Something went wrong", response.status);
  return data as T;
}

class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Creates a room, remembers this browser's seat and returns the room id. */
export async function createRoom(color: Color): Promise<string> {
  const created = await call<{ id: string; token: string }>("/api/rooms", null, { color });
  localStorage.setItem(tokenKey(created!.id), created!.token);
  return created!.id;
}

/** Quiet games stop holding a request open, which keeps a server running. */
const HOLD_UNTIL_QUIET_MS = 30 * 60_000;
/** Longer than the server holds a request, so passing this means the connection died. */
const GIVE_UP_MS = 35_000;

/** How long to wait before asking again when the server answered "no change" at once. */
function pollDelay(view: RoomView | null, quietMs: number): number {
  if (quietMs > 15 * 60_000) return 15_000;
  if (quietMs > 3 * 60_000) return 5_000;
  const myMove = view?.state && view.you === view.state.turn && view.resigned === null;
  return myMove ? 3_000 : 1_500;
}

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
    const query = known == null ? "" : `?version=${known}${wait ? "&wait=1" : ""}`;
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
        const changed = await load(signal, !reconnecting && quietMs() < HOLD_UNTIL_QUIET_MS);
        // An instant "no change" means the request was not held, so do not ask again right away.
        const held = Date.now() - startedAt > 5_000;
        if (!changed && !held && !reconnecting) delay = pollDelay(current.current, quietMs());
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof RequestError && [404, 503].includes(error.status)) {
          clearTimeout(timer);
          setFatal(error.message);
          return;
        }
        showOffline(true);
        delay = pollDelay(current.current, quietMs());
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
