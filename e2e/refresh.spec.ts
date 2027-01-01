import { expect, type Page, test } from "@playwright/test";
import { draft, PLAIN, startLocal } from "./helpers";

/** Opens pages while hot refresh is on, with a stand-in for the deployed version. */
async function setUp(page: Page, time = "2026-12-31T21:00:00Z") {
  await page.clock.install({ time: new Date(time) });
  let live: string | null = null;
  let loads = 0;
  page.on("load", () => loads++);
  await page.route("**/api/version", (route) =>
    live ? route.fulfill({ json: { version: live } }) : route.continue());
  return {
    deploy: (version: string) => { live = version; },
    /** Lets checks happen, then says how many times the page has loaded. */
    loadsAfter: async (ms: number) => {
      await page.clock.runFor(ms);
      await page.waitForTimeout(500);
      return loads;
    },
    /** Lets a check happen and waits for its reload, which takes longer on a deployed site. */
    expectReload: async () => {
      const before = loads;
      await page.clock.runFor(31_000);
      await expect.poll(() => loads).toBe(before + 1);
    },
  };
}

test("a new version reloads the page once, and an unchanged one never does", async ({ page }) => {
  const site = await setUp(page);
  await page.goto("./");
  expect(await site.loadsAfter(31_000)).toBe(1);
  site.deploy("next");
  await site.expectReload();
  // This page is still the old build, so it must not reload over and over.
  expect(await site.loadsAfter(31_000)).toBe(2);
});

test("a game on one device keeps its position, and waits for a move in progress", async ({ page }) => {
  const site = await setUp(page);
  const board = await startLocal(page);
  await board.play("e2e4");
  await board.tap("a7");
  site.deploy("next");
  expect(await site.loadsAfter(31_000)).toBe(1);
  await board.tap("a6");
  await site.expectReload();
  await expect(board.headline()).toHaveText("White to move");
  await board.expectPiece("e4", "wP");
  await board.expectPiece("a6", "bP");
  await board.play("d2d4");
  // Reloading by hand still starts a new game.
  await page.reload();
  await expect(page.getByText("White, draft your army")).toBeVisible();
});

test("a game against the computer keeps its level", async ({ page }) => {
  const site = await setUp(page);
  await page.goto("./computer/white?level=easy");
  await draft(page, PLAIN);
  await page.getByRole("button", { name: "Start game" }).click();
  await expect(page.getByText("Computer: Easy")).toBeVisible();
  // The link alone would now give another level
  await page.evaluate(() => history.replaceState(null, "", location.pathname));
  site.deploy("next");
  await site.expectReload();
  await expect(page.getByTestId("headline")).toHaveText("Your turn");
  await expect(page.getByText("Computer: Easy")).toBeVisible();
});

test("a half-finished draft is not interrupted", async ({ page }) => {
  const site = await setUp(page);
  await page.goto("./local");
  await page.getByText("Lancer", { exact: true }).click();
  site.deploy("next");
  expect(await site.loadsAfter(31_000)).toBe(1);
  await draft(page, PLAIN);
  await site.expectReload();
  await expect(page.getByText("Pass the device to Black")).toBeVisible();
});

test("an online player comes back to the same seat", async ({ page }) => {
  const site = await setUp(page);
  await page.goto("./");
  await page.getByText("White", { exact: true }).click();
  await page.getByRole("button", { name: "Play a friend by link" }).click();
  await expect(page.getByText("White, draft your army")).toBeVisible();
  await draft(page, PLAIN);
  await expect(page.getByText("Waiting for your opponent")).toBeVisible();
  site.deploy("next");
  await site.expectReload();
  await expect(page.getByText("Waiting for your opponent")).toBeVisible();
});

test("it switches off at midnight Eastern", async ({ page }) => {
  const site = await setUp(page, "2027-01-08T04:59:55Z");
  await page.goto("./");
  site.deploy("next");
  expect(await site.loadsAfter(60_000)).toBe(1);
});
