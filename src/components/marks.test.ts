import { expect, test } from "vitest";
import { addMark, markColor, NO_MARKS, tileAt } from "./marks";

const keys = (held: object = {}) => ({ ctrlKey: false, altKey: false, shiftKey: false, ...held });

test("keys pick the same colors as chess.com", () => {
  const colors = (held?: object) => [markColor(keys(held), false), markColor(keys(held), true)];
  expect(colors()).toEqual(["red", "yellow"]);
  expect(colors({ ctrlKey: true })).toEqual(["yellow", "red"]);
  expect(colors({ altKey: true })).toEqual(["blue", "blue"]);
  expect(colors({ shiftKey: true })).toEqual(["green", "green"]);
});

test("the same mark again removes it, and another color replaces it", () => {
  for (const to of ["e4", "e5"]) {
    const red = addMark(NO_MARKS, "e4", to, "red");
    expect(red).not.toEqual(NO_MARKS);
    expect(addMark(red, "e4", to, "red")).toEqual(NO_MARKS);
    expect(addMark(red, "e4", to, "blue")).toEqual(addMark(NO_MARKS, "e4", to, "blue"));
  }
});

test("arrows in opposite directions are separate", () => {
  const there = addMark(NO_MARKS, "a1", "a8", "red");
  expect(addMark(there, "a8", "a1", "red").arrows).toHaveLength(2);
});

test("finds the tile under a point from either side of the board", () => {
  const box = { left: 100, top: 50, width: 80, height: 80 };
  expect(tileAt(box, 101, 51, "w")).toBe("a8");
  expect(tileAt(box, 101, 51, "b")).toBe("h1");
  expect(tileAt(box, 145, 95, "w")).toBe("e4");
  expect(tileAt(box, 99, 60, "w")).toBeNull();
  expect(tileAt(box, 110, 130, "w")).toBeNull();
});
