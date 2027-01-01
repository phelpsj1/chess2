import { expect, type Page, test } from "@playwright/test";
import { army, draft, PLAIN, startLocal } from "./helpers";

test.describe("draft", () => {
  test("hides White's picks from Black, then reveals both @phone", async ({ page }) => {
    await page.goto("./local");
    await expect(page.getByRole("button", { name: "Lock in picks" })).toBeDisabled();
    await draft(page, ["Scion", "Garrison", "Outrider", "Zealot", "Regent"]);
    await expect(page.getByText("Pass the device to Black")).toBeVisible();
    await expect(page.getByText("Scion")).toHaveCount(0);
    await page.getByRole("button", { name: /Black, start/ }).click();
    await expect(page.locator("input:checked")).toHaveCount(0);
    await draft(page, PLAIN);
    for (const name of ["Scion", "Garrison", "Regent", "Lancer", "Trickster"]) {
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }
  });
});

test.describe("standard rules", () => {
  test("refuses illegal moves and moving out of turn", async ({ page }) => {
    const board = await startLocal(page, army({ p: "Scion" }));
    await board.expectRefused("e2", "e5");
    await board.expectRefused("a1", "a4");
    await board.expectRefused("e7", "e6");
    await board.play("e2e4");
    await board.expectRefused("d2", "d3");
  });

  test("castles", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("g1f3", "a7a6", "e2e4", "a6a5", "f1e2", "b7b6", "e1g1");
    await board.expectPiece("g1", "wK");
    await board.expectPiece("f1", "wR");
  });

  test("captures en passant", async ({ page }) => {
    const board = await startLocal(page, PLAIN, army({ p: "Scion" }));
    await board.play("e2e5", "d7d5", "e5d6");
    await board.expectPiece("d6", "wP");
    await board.expectEmpty("d5");
  });

  test("offers a choice of promotion", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("h2h4", "g7g5", "h4g5", "h7h6", "g5h6", "a7a6", "h6h7", "a6a5");
    await board.tap("h7");
    await board.tap("g8");
    await expect(page.getByRole("button", { name: /Promote to/ })).toHaveCount(4);
    // Pressing elsewhere or Escape takes it back.
    await board.tile("d4").click({ force: true });
    await expect(board.popup("Choose a piece")).toHaveCount(0);
    await board.tap("h7");
    await board.tap("g8");
    await page.keyboard.press("Escape");
    await expect(board.popup("Choose a piece")).toHaveCount(0);
    await board.expectPiece("h7", "wP");
    await board.tap("h7");
    await board.tap("g8");
    await board.press("Promote to knight");
    await board.expectPiece("g8", "wN");
  });

  test("shows Black's promotion choices inside the board @phone", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("a2a3", "h7h5", "g2g4", "h5g4", "h2h3", "g4h3", "a3a4", "h3h2", "a4a5");
    await board.tap("h2");
    await board.tap("g1");
    const area = (await page.getByTestId("board").boundingBox())!;
    // It slides in, so wait for it to settle.
    await expect(async () => {
      const choices = (await board.popup("Choose a piece").boundingBox())!;
      expect(choices.y).toBeGreaterThan(area.y);
      expect(choices.y + choices.height).toBeLessThanOrEqual(area.y + area.height + 1);
    }).toPass();
    await board.press("Promote to queen");
    await board.expectPiece("g1", "bQ");
  });

  test("ends on checkmate and starts over", async ({ page }) => {
    const board = await startLocal(page, army({ b: "Zealot" }));
    await board.play("f2f3", "e7e5", "g2g4", "d8h4");
    await expect(board.headline()).toHaveText("Checkmate. Black wins");
    await board.closeResult("Black wins", "by checkmate");
    await board.expectRefused("a2", "a3");
    await board.press("New game");
    await expect(page.getByText("White, draft your army")).toBeVisible();
  });

  test("draws on the third repetition", async ({ page }) => {
    const board = await startLocal(page);
    const shuffle = ["g1f3", "g8f6", "f3g1", "f6g8"];
    await board.play(...shuffle, ...shuffle);
    await expect(board.headline()).toHaveText("Draw by repetition");
    await expect(board.popup("Draw")).toContainText("by repetition");
    await board.popup("Draw").getByRole("button", { name: "New game" }).click();
    await expect(page.getByText("White, draft your army")).toBeVisible();
  });

  test("draws when an offer is accepted @phone", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("e2e4");
    await board.press("Offer draw");
    await expect(page.getByText("Black offers a draw. White, do you accept?")).toBeVisible();
    await board.press("Decline");
    await board.press("Offer draw");
    await board.play("a7a6"); // playing on drops the offer
    await expect(page.getByText(/offers a draw/)).toHaveCount(0);
    await board.press("Offer draw");
    await board.press("Accept draw");
    await expect(board.headline()).toHaveText("Draw by agreement");
    await board.closeResult("Draw", "by agreement");
    await board.expectRefused("d2", "d4");
  });

  test("asks before leaving an unfinished game", async ({ page }) => {
    const board = await startLocal(page);
    await board.press("New game");
    await board.press("Cancel");
    await expect(board.popup("Leave this game?")).toHaveCount(0);
    await expect(board.headline()).toHaveText("White to move");
    await board.press("New game");
    await board.popup("Leave this game?").getByRole("button", { name: "New game" }).click();
    await expect(page.getByText("White, draft your army")).toBeVisible();
  });

  test("moves by dragging", async ({ page }) => {
    const board = await startLocal(page);
    const from = (await board.tile("e2").boundingBox())!;
    const to = (await board.tile("e5").boundingBox())!;
    const middle = from.width / 2;
    await page.mouse.move(from.x + middle, from.y + middle);
    await page.mouse.down();
    await page.mouse.move(from.x + middle, from.y - middle, { steps: 5 });
    await page.mouse.move(to.x + middle, to.y + middle, { steps: 10 });
    await page.mouse.up();
    await board.expectPiece("e5", "wP");
  });
});

test.describe("pawn powers", () => {
  test("Scion leaves a pawn behind", async ({ page }) => {
    const board = await startLocal(page, army({ p: "Scion" }));
    await board.play("a2a3", "b8c6", "c2c3", "c6d4");
    await board.tap("c3");
    await board.tap("d4");
    await board.expectPiece("d4", "wP");
    await board.expectPiece("c3", "wP");
  });
  test("Lancer steps 3 tiles and is immune to en passant", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("a2a3", "d7d4", "e2e4");
    await board.expectRefused("d4", "e3");
    await board.play("d4d3");
  });
  test("Rogue steps and captures backwards", async ({ page }) => {
    const board = await startLocal(page, army({ p: "Rogue" }));
    await board.play("e2e4", "a7a6", "e4e3", "f7f4", "g2g4", "f4f3", "g4g5", "a6a5", "g5g4", "a5a4", "g4f3");
    await board.expectPiece("f3", "wP");
  });
});

test.describe("rook powers", () => {
  test("Bastion steps diagonally", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("b2b4", "a7a6", "a1b2");
    await board.expectPiece("b2", "wR");
  });
  test("Vaulter jumps its own pawn, but not to capture", async ({ page }) => {
    const board = await startLocal(page, army({ r: "Vaulter" }));
    await expect(page.getByText("Stonewall")).toHaveCount(0);
    await board.expectRefused("a1", "a7");
    await board.play("a1a5");
    await board.expectPiece("a5", "wR-vaulter");
    await board.expectPiece("a2", "wP");
  });
  test("Garrison revives a pawn where it stood", async ({ page }) => {
    const board = await startLocal(page, army({ r: "Garrison" }), army({ n: "Outrider" }));
    await board.play("h2h4", "g7g5", "h4g5", "h7h6", "g5h6", "g8h6");
    await board.tap("h1");
    await board.tap("h6");
    await board.expectPiece("h6", "wR");
    await board.expectPiece("h1", "wP");
  });
});

test.describe("knight powers", () => {
  test("Ambusher captures and returns, or stays", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("g1f3", "b8c6", "f3e5", "a7a6");
    await board.tap("e5");
    await board.tap("c6");
    await expect(page.getByRole("button", { name: "Capture and stay on c6" })).toBeVisible();
    await board.press("Capture and return to e5");
    await board.expectPiece("e5", "wN");
    await board.expectEmpty("c6");
    await expect(board.headline()).toHaveText("Black to move");
    // It must stay after capturing a pawn, so there is nothing to choose.
    await board.play("a6a5", "e5d7");
    await board.expectPiece("d7", "wN");
    await board.expectEmpty("e5");
  });
  test("Outrider jumps twice @phone", async ({ page }) => {
    const board = await startLocal(page, army({ n: "Outrider" }));
    await board.play("g1e5");
    await board.expectPiece("e5", "wN");
    // The second jump cannot capture.
    await board.play("d7d5");
    await board.expectRefused("b1", "d5");
    await board.expectPiece("d5", "bP");
  });
  test("Reaper blasts everything within 1 tile, after confirming", async ({ page }) => {
    const board = await startLocal(page, army({ n: "Reaper" }));
    await board.play("b1c3", "a7a6", "c3d5", "a6a5", "d5b6", "a5a4");
    await board.tap("b6");
    await board.press("Blast b6");
    await board.press("Cancel");
    await board.expectPiece("b6", "wN");
    await board.press("Blast b6");
    await board.press("Blast b6");
    await board.expectEmpty("b6", "b7", "c7");
    await board.expectPiece("d7", "bP");
  });
});

test.describe("bishop powers", () => {
  test("Pastor steps straight", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("c2c4", "a7a6", "c1c2");
    await board.expectPiece("c2", "wB");
  });
  test("Zealot bounces off the side", async ({ page }) => {
    const board = await startLocal(page, army({ b: "Zealot" }));
    await board.play("e2e4", "h7h6", "f1d3", "h6h5", "d3b7");
    await board.expectPiece("b7", "wB");
  });
  test("Saint revives a piece on its own tile", async ({ page }) => {
    const board = await startLocal(page, army({ b: "Saint", n: "Outrider" }));
    await board.play("b1c3", "d7d5", "c3d5", "d8d5");
    await board.tap("f1");
    await board.press("Revive knight");
    await board.press("Revive knight");
    await board.expectPiece("f1", "wN");
  });
  test("Saint revives a queen and the opponent picks the tile", async ({ page }) => {
    const board = await startLocal(page, army({ b: "Saint" }));
    await board.play("e2e4", "a7a6", "d1h5", "a6a5", "h5h7", "h8h7");
    await board.tap("f1");
    await board.press(/Revive queen/);
    await board.press(/Revive queen/);
    await expect(board.headline()).toContainText("Black, choose where White’s queen returns");
    await board.tap("d2");
    await board.tap("c1");
    await board.expectPiece("c1", "wQ");
    await board.expectEmpty("f1");
    await expect(board.headline()).toHaveText("Black to move");
  });
});

test.describe("queen powers", () => {
  test("Valkyrie jumps like a knight", async ({ page }) => {
    const board = await startLocal(page, army({ q: "Valkyrie" }));
    await board.play("d1c3");
    await board.expectPiece("c3", "wQ");
  });
  test("Trickster trades places with another piece @phone", async ({ page }) => {
    const board = await startLocal(page);
    await board.tap("d1");
    await board.press("Trade places with a piece");
    await board.tap("h1");
    await board.expectPiece("h1", "wQ");
    await board.expectPiece("d1", "wR");
    await expect(board.headline()).toHaveText("Black to move");
  });
  test("Trickster trades places with a pawn, which is marked red and dies @phone", async ({ page }) => {
    const board = await startLocal(page);
    const danger = page.locator('[data-testid="board"] [style*="200, 48, 48"]'); // DANGER in GameScreen
    await board.tap("d1");
    await expect(danger).toHaveCount(0);
    await board.press("Trade places with a piece");
    const warning = page.getByText("A pawn, marked red, dies.");
    await expect(warning).toBeInViewport({ ratio: 1 });
    await expect(danger).toHaveCount(8);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(danger).toHaveCount(0);
    await board.press("Trade places with a piece");
    await board.tap("h2");
    await board.expectPiece("h2", "wQ");
    await board.expectEmpty("d1");
    await expect(page.getByText("White’s dead:").locator("..").locator("svg, img")).toHaveCount(1);
    await expect(page.getByTestId("moves").getByRole("button").first()).toContainText("sacrifices h2");
    await expect(board.headline()).toHaveText("Black to move");
  });
  test("a check is enforced but never shown @phone", async ({ page }) => {
    const board = await startLocal(page, army({ q: "Regent" }));
    await board.play("e2e4", "a7a6", "d1g4", "a6a5", "g4e6");
    await expect(board.headline()).toHaveText("Black to move");
    await expect(page.getByText(/^Check/)).toHaveCount(0);
    // DANGER in GameScreen, which only marks a blast waiting for confirmation and pawns to trade places with
    await expect(page.locator('[data-testid="board"] [style*="200, 48, 48"]')).toHaveCount(0);
    await board.expectRefused("a5", "a4");
    await board.play("d7e6");
  });
  test("Regent cannot blast its own king", async ({ page }) => {
    const board = await startLocal(page, army({ q: "Regent" }));
    await board.tap("d1");
    await expect(page.getByText("Regent", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Blast/ })).toHaveCount(0);
    await board.play("e2e4", "a7a6", "d1g4", "a6a5");
    await board.tap("g4");
    await board.press("Blast g4");
    await expect(page.locator('[data-testid="board"] [style*="200, 48, 48"]')).not.toHaveCount(0);
    await board.press("Blast g4");
    await board.expectEmpty("g4", "e4", "f2", "g2", "h2", "e2");
    await board.expectPiece("d2", "wP");
  });
});

test.describe("move history", () => {
  const current = (page: Page) => page.getByTestId("moves").locator("[aria-current]");

  test("steps back and forward without changing the game @phone", async ({ page }) => {
    const board = await startLocal(page);
    await expect(page.getByRole("button", { name: "Back one move" })).toBeDisabled();
    await board.play("g1f3", "b8c6", "f3e5");
    await board.tap("c6");
    await board.tap("e5");
    await board.press("Capture and stay on e5");
    await expect(page.getByTestId("moves").getByRole("button")).toHaveText(["f3", "c6", "e5", "xe5"]);
    await expect(current(page)).toHaveText("xe5");

    // The button stays under the pointer, so it can be clicked repeatedly.
    const back = page.getByRole("button", { name: "Back one move" });
    const offset = () => back.evaluate((button) => button.getBoundingClientRect().top + window.scrollY);
    const before = await offset();
    await back.click();
    await expect(current(page)).toHaveText("e5");
    expect(await offset()).toBe(before);
    await board.expectPiece("c6", "bN");
    await board.expectPiece("e5", "wN");
    await expect(page.getByText("White’s dead:").locator("..")).toContainText("none");
    // Pieces cannot be moved while looking back.
    await board.expectRefused("d2", "d4");

    await board.press("Go to the start");
    await expect(current(page)).toHaveCount(0);
    await board.expectPiece("g1", "wN");
    await board.press("Forward one move");
    await board.expectPiece("f3", "wN");
    await board.press("Go to the latest move");
    await board.expectPiece("e5", "bN");
    await expect(page.getByRole("button", { name: "Forward one move" })).toBeDisabled();

    await board.press("White: knight f3");
    await board.expectPiece("b8", "bN");
    await board.press("Back to the game");
    await board.play("a2a3");
    await expect(current(page)).toHaveText("a3");
  });

  test("follows the arrow keys and plays through by itself", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("e2e4", "a7a6", "d2d4");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(current(page)).toHaveText("e4");
    await page.keyboard.press("ArrowRight");
    await expect(current(page)).toHaveText("a6");
    await board.press("Go to the start");
    await board.press("Play the moves");
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(current(page)).toHaveText("d4");
    await expect(page.getByRole("button", { name: "Play the moves" })).toBeDisabled();
    await expect(board.headline()).toHaveText("Black to move");
  });

  test("still works after checkmate", async ({ page }) => {
    const board = await startLocal(page, army({ b: "Zealot" }));
    await board.play("f2f3", "e7e5", "g2g4", "d8h4");
    await board.closeResult("Black wins", "by checkmate");
    await board.press("Back one move");
    await board.expectPiece("d8", "bQ");
    await expect(board.headline()).toHaveText("Checkmate. Black wins");
  });
});

test("nothing scrolls sideways on a phone @phone", async ({ page }) => {
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.goto("./");
  expect(await overflow()).toBeLessThanOrEqual(0);
  await startLocal(page);
  expect(await overflow()).toBeLessThanOrEqual(0);
});
