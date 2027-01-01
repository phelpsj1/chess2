import { expect, type Page, test } from "@playwright/test";
import { applyAction, type Draft, newGame } from "../src/game";
import { move } from "../src/game/testing/play";
import { army, Board, draft, PLAIN } from "./helpers";

async function start(page: Page, color: "White" | "Black", picks = PLAIN, level?: string) {
  await page.goto("./");
  await page.getByText(color, { exact: true }).click();
  if (level) await page.getByText(level, { exact: true }).click();
  await page.getByRole("button", { name: "Play the computer" }).click();
  await draft(page, picks);
  await page.getByRole("button", { name: "Start game" }).click();
  return new Board(page);
}
const turns = (page: Page) => page.getByTestId("moves").getByRole("button");

test("the computer answers each move, and asks the server for nothing @phone", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/rooms")) asked.push(request.url());
  });
  const board = await start(page, "White");
  await expect(board.headline()).toHaveText("Your turn");
  await board.play("a2a3");
  await expect(turns(page)).toHaveCount(2);
  await expect(board.headline()).toHaveText("Your turn");
  await board.play("h2h3");
  await expect(turns(page)).toHaveCount(4);
  expect(asked).toEqual([]);
});

test("the computer moves first as White, and resigning swaps colors for the next game", async ({ page }) => {
  const board = await start(page, "Black");
  await expect(turns(page)).toHaveCount(1);
  await expect(board.headline()).toHaveText("Your turn");
  await board.press("Resign");
  await board.press("Yes, resign");
  await expect(board.popup("You lost")).toContainText("Black resigned");
  await board.press("Play again with colors swapped");
  await expect(page.getByText("White, draft your army")).toBeVisible();
});

test("the computer still plays if the browser will not start its thread", async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class { constructor() { throw new Error("blocked"); } } as unknown as typeof Worker;
  });
  const board = await start(page, "White", army({ b: "Zealot" }));
  await board.play("e2e4");
  await expect(turns(page)).toHaveCount(2);
});

test("a level picked on the first page is played, remembered, and kept when colors swap @phone", async ({ page }) => {
  const board = await start(page, "Black", PLAIN, "Easy");
  await expect(page.getByText("Computer: Easy")).toBeVisible();
  await expect(turns(page)).toHaveCount(1);
  await board.press("Resign");
  await board.press("Yes, resign");
  await board.press("Play again with colors swapped");
  await draft(page, PLAIN);
  await board.press("Start game");
  await expect(page.getByText("Computer: Easy")).toBeVisible();
  await board.play("a2a3");
  await expect(turns(page)).toHaveCount(2);

  await page.goto("./");
  await expect(page.getByRole("radio", { name: "Easy" })).toBeChecked();
});

test("the level starts at Medium, and the keyboard can change it", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("radio", { name: "Medium" })).toBeChecked();
  await page.getByRole("radio", { name: "Medium" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Hard" })).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/computer\/(white|black)\?level=hard$/);
});

for (const [link, saved, level] of [
  ["computer/white", null, "Medium"],
  ["computer/white", "easy", "Easy"],
  ["computer/white?level=nonsense", "easy", "Easy"],
  ["computer/white?level=hard", "easy", "Hard"],
] as const) {
  test(`${link} with ${saved ?? "nothing"} remembered plays at ${level}`, async ({ page }) => {
    await page.addInitScript((value) => value && localStorage.setItem("chess2:level", value), saved);
    await page.goto(`./${link}`);
    await draft(page, PLAIN);
    await page.getByRole("button", { name: "Start game" }).click();
    await expect(page.getByText(`Computer: ${level}`)).toBeVisible();
  });
}

test("the level can be picked when the browser refuses storage", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("refused"); } });
  });
  await start(page, "White", PLAIN, "Easy");
  await expect(page.getByText("Computer: Easy")).toBeVisible();
});

test("a game saved before there were levels goes on at Hard", async ({ page }) => {
  const plain: Draft = { p: "lancer", r: "bastion", n: "ambusher", b: "pastor", q: "trickster" };
  const state = applyAction(newGame({ w: plain, b: plain }), move("e2", "e4"));
  await page.addInitScript(
    (saved) => sessionStorage.setItem("chess2:computer", saved),
    JSON.stringify({ you: "w", drafts: state.drafts, state, resigned: false }),
  );
  await page.goto("./computer/white?level=easy");
  await expect(page.getByText("Computer: Hard")).toBeVisible();
  await expect(turns(page)).toHaveCount(2);
});
