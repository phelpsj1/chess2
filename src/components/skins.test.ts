import { expect, test } from "vitest";
import { allPowers } from "@/game";
import { DRAFT_ORDER } from "./labels";
import { SKINS } from "./skins";

test("every power has its own look in both colors", () => {
  const powers = DRAFT_ORDER.flatMap((type) => allPowers(type) as string[]);
  expect(Object.keys(SKINS).sort()).toEqual([...powers].sort());
  const images = Object.values(SKINS).flatMap(({ w, b }) => [w, b]);
  expect(new Set(images).size).toBe(powers.length * 2);
});
