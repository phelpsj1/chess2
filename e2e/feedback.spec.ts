import { expect, type Page, test } from "@playwright/test";
import { army, startLocal } from "./helpers";

const TICKET = "https://github.com/phelpsj1/chess2/issues/1";

/** Answers in place of the server, so that tests never file real tickets. */
async function catchFeedback(page: Page, status = 200) {
  const sent: Record<string, any>[] = [];
  await page.route("**/api/feedback", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status, json: status === 200 ? { url: TICKET } : { error: "Try later" } });
  });
  return sent;
}

test("feedback is sent with the game's moves @phone", async ({ page }) => {
  const sent = await catchFeedback(page);
  const board = await startLocal(page);
  await board.play("e2e4", "e7e6");
  await board.press("Feedback");
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await page.getByText("Bug", { exact: true }).click();
  await page.getByLabel("What should change?").fill("The dots are hard to see");
  await page.getByLabel("What should change?").press("ArrowLeft");
  await board.press("Send");
  await expect(page.getByRole("link", { name: "See the ticket" })).toHaveAttribute("href", TICKET);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    kind: "bug",
    message: "The dots are hard to see",
    game: { viewer: "both", lookingAt: null, log: [{ from: 12, to: 28 }, { from: 52, to: 44 }] },
  });
  await board.press("Back to the game");
  await board.play("d2d4");
});

test("feedback can be sent from the first page", async ({ page }) => {
  const sent = await catchFeedback(page);
  await page.goto("./");
  await page.getByRole("button", { name: "Feedback" }).click();
  await expect(page.getByText("this game’s moves")).toHaveCount(0);
  await page.getByLabel("What should change?").fill("Love it");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("link", { name: "See the ticket" })).toBeVisible();
  expect(sent[0]).toMatchObject({ message: "Love it", game: null });
});

test("the result asks for feedback", async ({ page }) => {
  const sent = await catchFeedback(page);
  const board = await startLocal(page, army({ b: "Zealot" }));
  await board.play("f2f3", "e7e5", "g2g4", "d8h4");
  await board.press(/What did you think/);
  await expect(board.popup("Black wins")).toHaveCount(0);
  await page.getByLabel("What should change?").fill("Too quick");
  await board.press("Send");
  await expect(page.getByRole("link", { name: "See the ticket" })).toBeVisible();
  expect(sent[0].game.log).toHaveLength(4);
});

test("a message that could not be sent is kept", async ({ page }) => {
  await catchFeedback(page, 502);
  const board = await startLocal(page);
  await board.press("Feedback");
  await page.getByLabel("What should change?").fill("More powers");
  await board.press("Send");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Try later");
  await expect(page.getByLabel("What should change?")).toHaveValue("More powers");
});

for (const [width, height] of [[320, 568], [734, 343], [1024, 768], [1280, 720], [1920, 1080]]) {
  test(`the feedback button never covers the game at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startLocal(page);
    const button = page.getByRole("button", { name: "Feedback" });
    const box = async (part: typeof button) => (await part.boundingBox())!;
    const parts = [
      page.getByTestId("board"), page.getByRole("region", { name: "Moves" }),
      page.getByRole("button", { name: "New game" }), page.locator("summary").last(),
    ];
    if (width >= 1280) await expect(button).toBeInViewport({ ratio: 1 });
    for (const part of parts) {
      const [a, b] = [await box(button), await box(part)];
      const apart = a.x >= b.x + b.width || b.x >= a.x + a.width ||
        a.y >= b.y + b.height || b.y >= a.y + a.height;
      expect(apart).toBe(true);
    }
    await button.click();
    await expect(page.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });
  });
}
