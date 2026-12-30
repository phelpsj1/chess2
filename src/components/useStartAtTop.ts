import { useLayoutEffect } from "react";

/** Opens a screen at its top. Screens swap without a page load, so the old scroll would carry over. */
export function useStartAtTop() {
  useLayoutEffect(() => {
    // The braces matter: newer browsers return a promise here, which React would call as a cleanup.
    window.scrollTo(0, 0);
  }, []);
}
