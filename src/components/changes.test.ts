import { expect, test } from "vitest";
import { RULES_VERSION } from "@/game/rulesVersion";
import { CHANGELOG } from "./changes";

test("players are told about the current rules", () => {
  const versions = CHANGELOG.flatMap((day) => day.changes.map((change) => change.rulesVersion));
  expect(versions, "Add the rule change to src/components/changes.ts").toContain(RULES_VERSION);
});

test("days are real dates, newest first, each listed once", () => {
  const dates = CHANGELOG.map((day) => day.date);
  for (const date of dates) expect(new Date(date).toISOString().slice(0, 10)).toBe(date);
  expect(dates).toEqual([...new Set(dates)].sort().reverse());
});
