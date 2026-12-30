import { expect, type Page, test } from "@playwright/test";
import { army, Board, draft, PLAIN } from "./helpers";

async function start(page: Page, color: "White" | "Black", picks = PLAIN) {
  await page.goto("./");
  await page.getByText(color, { exact: true }).click();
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
