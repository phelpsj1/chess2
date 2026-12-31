import { expect, test } from "@playwright/test";
import { army, startLocal } from "./helpers";

test("a finished game is kept, and only the owner can look at it", async ({ page }) => {
  test.skip(!!process.env.E2E_URL, "a deployed site has its own key and leaves test games out");
  const board = await startLocal(page, army({ b: "Zealot" }));
  const kept = page.waitForResponse((response) => response.url().endsWith("/api/games"));
  await board.play("f2f3", "e7e5", "g2g4", "d8h4");
  expect((await kept).status()).toBe(204);

  await page.goto("./games#key=wrong");
  await expect(page.getByText("That key is not right")).toBeVisible();
  await page.getByLabel("Key", { exact: true }).fill("test-key");
  await page.getByRole("button", { name: "Open" }).click();
  await page.getByLabel("Games", { exact: true }).selectOption({ index: 2 });
  await page.getByLabel(/Include games under/).check();
  await expect(page.getByTestId("totals")).toContainText(/Black won [1-9]/);
  await page.getByRole("row", { name: /Black won by checkmate 4/ }).first().getByRole("button", { name: "Look" }).click();
  await expect(board.headline()).toHaveText("Checkmate. Black wins");
  await expect(page.getByTestId("moves").getByRole("button")).toHaveCount(4);
  await page.getByRole("button", { name: "Back to all games" }).click();
  await expect(page.getByTestId("totals")).toBeVisible();
});
