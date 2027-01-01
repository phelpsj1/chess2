import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { applyAction, type Draft, draftOptions, getResult, legalActions, newGame } from ".";
import { RULES_VERSION } from "./rulesVersion";
import { pick, seeded } from "./testing/random";

/** Changes when random games no longer offer the same moves or end the same way. */
function fingerprint(): string {
  const hash = createHash("sha256");
  for (let seed = 1; seed <= 40; seed++) {
    const random = seeded(seed);
    const draft = () =>
      Object.fromEntries((["p", "r", "n", "b", "q"] as const).map((t) => [t, pick(random, draftOptions(t) as string[])])) as unknown as Draft;
    let state = newGame({ w: draft(), b: draft() });
    for (let turn = 0; turn < 120; turn++) {
      const options = legalActions(state)
        .map((action) => ({ action, text: JSON.stringify(Object.entries(action).sort()) }))
        .sort((a, b) => (a.text < b.text ? -1 : 1));
      hash.update(options.map(({ text }) => text).join() + getResult(state).status);
      if (getResult(state).status !== "playing") break;
      const special = options.filter(({ action }) => action.type !== "move");
      state = applyAction(state, pick(random, special.length && random() < 0.15 ? special : options).action);
    }
  }
  return hash.digest("hex").slice(0, 12);
}

it("the version goes up whenever the rules change", () => {
  // If this fails because the rules changed: raise RULES_VERSION, note why there, and update this line.
  expect({ version: RULES_VERSION, rules: fingerprint() }).toEqual({ version: 6, rules: "d991741fe51b" });
});
