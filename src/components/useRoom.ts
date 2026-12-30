import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/basePath";
import { applyAction, type Color } from "@/game";
import type { RoomRequest, RoomView } from "@/server/room";

const tokenKey = (id: string) => `chess2:${id}`;

async function call<T>(path: string, token: string | null, body?: unknown): Promise<T | null> {
  const response = await fetch(BASE_PATH + path, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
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

/** How long to wait before asking again. Quiet games are checked less often. */
function pollDelay(view: RoomView | null, quietMs: number): number {
  if (quietMs > 15 * 60_000) return 15_000;
  if (quietMs > 3 * 60_000) return 5_000;
  const myMove = view?.state && view.you === view.state.turn && view.resigned === null;
  return myMove ? 3_000 : 1_500;
}

/** Keeps a room in sync by polling. Reloading or reconnecting just asks again. */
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

  const accept = useCallback((next: RoomView) => {
    // An answer can arrive late. Never go back to an older version.
    if (current.current && next.version < current.current.version) return;
    current.current = next;
    changedAt.current = Date.now();
    setView(next);
  }, []);

  const load = useCallback(async (force = false) => {
    const known = force ? null : current.current?.version;
    const query = known == null ? "" : `?version=${known}`;
    const next = await call<RoomView>(
      `/api/rooms/${encodeURIComponent(id)}${query}`,
      localStorage.getItem(tokenKey(id)),
    );
    if (next && !sending.current) accept(next);
    setOffline(false);
  }, [id, accept]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    changedAt.current = Date.now();

    async function tick() {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      try {
        await load();
      } catch (error) {
        if (error instanceof RequestError && [404, 503].includes(error.status)) {
          setFatal(error.message);
          return;
        }
        setOffline(true);
      }
      if (!stopped) {
        clearTimeout(timer);
        timer = setTimeout(tick, pollDelay(current.current, Date.now() - changedAt.current));
      }
    }
    // Hidden tabs stop asking, then catch up as soon as they are seen again.
    const wake = () => {
      if (!document.hidden) changedAt.current = Date.now();
      void tick();
    };
    void tick();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [load]);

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
      setOffline(false);
    } catch (error) {
      setView(before);
      if (error instanceof RequestError) setNotice(error.message);
      else setOffline(true);
      sending.current = false;
      // The request may have arrived even though the answer did not.
      await load(true).catch(() => {});
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, [id, accept, load]);

  return { view, fatal, offline, notice, busy, send };
}
