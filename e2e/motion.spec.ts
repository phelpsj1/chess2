import { expect, type Page, test } from "@playwright/test";
import { army, startLocal } from "./helpers";

/** Keeps a list of every animation the page starts. */
async function recordMotion(page: Page) {
  await page.addInitScript(() => {
    const started: string[] = [];
    Object.assign(window, { started });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const steps = (frames as Keyframe[]).map((frame) => frame.transform ?? "").join(" > ");
      started.push(steps);
      return animate.call(this, frames, options);
    };
  });
  return {
    /** What moved since the last call. */
    take: () =>
      page.evaluate(() => (window as unknown as { started: string[] }).started.splice(0)),
  };
}

const layer = (page: Page) => page.getByTestId("motion").locator("> *");

test("pieces slide when moved, and when stepping through the moves @phone", async ({ page }) => {
  const motion = await recordMotion(page);
  const board = await startLocal(page);
  await board.play("e2e4");
  expect(await motion.take()).toContain("translate(0%, 200%) > translate(0%, 0%)");
  await board.press("Back one move");
  await board.expectPiece("e2", "wP");
  expect(await motion.take()).toContain("translate(0%, -200%) > translate(0%, 0%)");
  // Nothing is left on top of the board
  await expect(layer(page)).toHaveCount(0);
});

test("the next move can be made while the last one is still moving", async ({ page }) => {
  // Slows every animation down far past the length of this test
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const running = animate.call(this, frames, options);
      running.playbackRate = 0.001;
      return running;
    };
  });
  const board = await startLocal(page);
  await board.play("e2e4");
  await expect(layer(page)).toHaveCount(1);
  await board.play("e7e5", "g1f3", "b8c6");
  await board.expectPiece("c6", "bN");
  await expect(layer(page)).toHaveCount(1);
});

test("a dropped piece stays where it was put", async ({ page }) => {
  const motion = await recordMotion(page);
  const board = await startLocal(page);
  await board.tile("e2").hover();
  await page.mouse.down();
  await board.tile("e3").hover();
  await board.tile("e4").hover();
  await page.mouse.up();
  await board.expectPiece("e4", "wP");
  expect((await motion.take()).filter((steps) => steps.includes("translate"))).toEqual([]);
  // The board ignores clicks for 50 ms after a drop
  await page.waitForTimeout(100);
  // The next move, made by tapping, slides again
  await board.play("e7e6");
  expect(await motion.take()).toContain("translate(0%, -100%) > translate(0%, 0%)");
});

test("a blast flashes and clears away", async ({ page }) => {
  const motion = await recordMotion(page);
  const board = await startLocal(page, army({ n: "Reaper" }));
  await board.play("b1c3", "a7a6", "c3d5", "a6a5", "d5b6", "a5a4");
  await board.tap("b6");
  await board.press("Blast b6");
  await motion.take();
  await board.press("Blast b6");
  await board.expectEmpty("b6", "b7", "c7");
  const started = await motion.take();
  expect(started.filter((steps) => steps === "none > scale(1.35)")).toHaveLength(3);
  expect(started).toContain("scale(0.15) > scale(1.1) > scale(1.25)");
  await expect(layer(page)).toHaveCount(0);
});

test("nothing moves when the device asks for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const motion = await recordMotion(page);
  const board = await startLocal(page);
  await board.play("e2e4", "e7e5");
  await board.expectPiece("e5", "bP");
  expect(await motion.take()).toEqual([]);
});
