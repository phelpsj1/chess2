"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { BASE_PATH } from "@/basePath";

/**
 * Open pages reload themselves after a deploy until this moment: midnight US Eastern at the end of
 * 2027-01-07. Move it forward before then to keep it on: a page that has stopped checking cannot be told.
 */
const HOT_REFRESH_UNTIL = Date.UTC(2027, 0, 8, 5);
const CHECK_EVERY = 30_000;
/** How long to wait before trying the same version again, if a reload still gave the old page. */
const RETRY_AFTER = 60_000;
const TRIED = "chess2:refresh-tried";

const holds = new Set<object>();
const savers = new Set<() => void>();

/** Puts off a refresh while the player is in the middle of something a reload would lose. */
export function useHoldRefresh(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const hold = {};
    holds.add(hold);
    return () => void holds.delete(hold);
  }, [active]);
}

/** Carries a value over a hot refresh. A reload by hand still starts fresh. */
export function useKeepOverRefresh<T>(key: string, value: T, restore: (value: T) => void) {
  const latest = useRef({ value, restore });
  useLayoutEffect(() => {
    latest.current = { value, restore };
  });
  useLayoutEffect(() => {
    const saved = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (saved) latest.current.restore(JSON.parse(saved));
    const save = () => sessionStorage.setItem(key, JSON.stringify(latest.current.value));
    savers.add(save);
    return () => void savers.delete(save);
  }, [key]);
}

/** Someone is writing, such as feedback, or has a dialog open. */
const writing = () =>
  document.querySelector("dialog[open]") !== null ||
  [...document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>("textarea, input:not([type=radio])")]
    .some((field) => !field.readOnly && (field === document.activeElement || field.value !== ""));

async function check() {
  if (document.hidden) return;
  const response = await fetch(`${BASE_PATH}/api/version`, { cache: "no-store" });
  if (!response.ok) return;
  const { version } = await response.json();
  if (!version || version === process.env.BUILD_VERSION || holds.size > 0 || writing()) return;

  const [tried, at] = JSON.parse(sessionStorage.getItem(TRIED) ?? "[]");
  if (tried === version && Date.now() - at < RETRY_AFTER) return;
  sessionStorage.setItem(TRIED, JSON.stringify([version, Date.now()]));
  // If a save fails this throws, and the page stays as it is.
  for (const save of savers) save();
  location.reload();
}

/** Reloads the page when a newer version of the site is live. */
export function HotRefresh() {
  useEffect(() => {
    // A failed check is not worth showing. The next one tries again.
    const run = () => {
      if (Date.now() >= HOT_REFRESH_UNTIL) return stop();
      check().catch(() => {});
    };
    const timer = setInterval(run, CHECK_EVERY);
    const stop = () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
    document.addEventListener("visibilitychange", run);
    return stop;
  }, []);
  return null;
}
