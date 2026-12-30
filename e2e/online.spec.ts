import { type Browser, expect, type Page, test } from "@playwright/test";
import { GAMES_PER_HOUR, isLimitOff } from "../src/server/limit";
import { army, Board, draft, PLAIN, recordMotion } from "./helpers";

/** Two people in separate browsers. White creates the link and Black joins. */
async function twoPlayers(browser: Browser) {
  const [white, black] = await Promise.all([1, 2].map(async () => (await browser.newContext()).newPage()));
  await white.goto("./");
  await white.getByText("White", { exact: true }).click();
  await white.getByRole("button", { name: "Play a friend by link" }).click();
  const link = await white.getByLabel("Send this link to your opponent").inputValue();
  await black.goto(link);
  await black.getByRole("button", { name: "Join game" }).click();
  await expect(black.getByText("Black, draft your army")).toBeVisible();
  return { white, black, link };
}

async function startOnline(browser: Browser, whiteArmy = PLAIN, blackArmy = PLAIN) {
  const { white, black, link } = await twoPlayers(browser);
  await draft(white, whiteArmy);
  await draft(black, blackArmy);
  await Promise.all([white, black].map((p) => p.getByRole("button", { name: "Start game" }).click()));
  return { white: new Board(white), black: new Board(black), link };
}

const resign = async (page: Page) => {
  await page.getByRole("button", { name: "Resign" }).click();
  await page.getByRole("button", { name: "Yes, resign" }).click();
};

test("a full game by share link, then a rematch with colors swapped", async ({ browser }) => {
  const { white, black } = await startOnline(browser, army({ b: "Zealot" }));
  await expect(white.headline()).toHaveText("Your turn");
  await expect(black.headline()).toHaveText("White to move");
  // Black sees the board from their own side.
  const [a8, a1] = await Promise.all(["a8", "a1"].map((t) => black.tile(t).boundingBox()));
  expect(a8!.y).toBeGreaterThan(a1!.y);

  await white.play("f2f3");
  await expect(black.headline()).toHaveText("Your turn");
  await black.expectPiece("f3", "wP");
  await black.play("e7e5");
  await expect(white.headline()).toHaveText("Your turn");
  await white.play("g2g4");
  await expect(black.headline()).toHaveText("Your turn");
  await black.play("d8h4");
  for (const player of [white, black]) {
    await expect(player.headline()).toHaveText("Checkmate. Black wins");
  }

  await expect(black.popup("You won!")).toContainText("by checkmate");
  await white.closeResult("You lost", "by checkmate");

  await white.press("Rematch with colors swapped");
  await expect(white.page.getByText("Waiting for your opponent to accept")).toBeVisible();
  await black.press("Accept rematch");
  await expect(white.page.getByText("Black, draft your army")).toBeVisible();
  await expect(black.page.getByText("White, draft your army")).toBeVisible();
});

test("each move slides once for both players, from their own side", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  const [mine, theirs] = await Promise.all([white, black].map((player) => recordMotion(player.page)));
  await white.play("e2e4");
  await black.expectPiece("e4", "wP");
  await expect(black.headline()).toHaveText("Your turn");
  await black.play("a7a6");
  await expect(white.headline()).toHaveText("Your turn"); // so White has had the server's answer to e4
  const slides = async (motion: typeof mine) => (await motion.take()).filter((steps) => steps.includes("translate"));
  expect(await slides(mine)).toEqual([
    "translate(0%, 200%) > translate(0%, 0%)", "translate(0%, -100%) > translate(0%, 0%)",
  ]);
  expect(await slides(theirs)).toEqual([
    "translate(0%, -200%) > translate(0%, 0%)", "translate(0%, 100%) > translate(0%, 0%)",
  ]);
});

test("picks stay secret until both are locked in, even in network traffic", async ({ browser }) => {
  const { white, black } = await twoPlayers(browser);
  const received: string[] = [];
  black.on("response", async (r) => {
    if (r.url().includes("/api/")) received.push(await r.text().catch(() => ""));
  });
  await draft(white, ["Scion", "Garrison", "Outrider", "Zealot", "Regent"]);
  await expect(white.getByText("Your opponent is still drafting")).toBeVisible();
  await expect.poll(() => received.some((text) => text.includes('"w":true,"b":false'))).toBe(true);
  expect(received.join().toLowerCase()).not.toMatch(/scion|garrison|outrider|zealot|regent/);
  await draft(black, PLAIN);
  await expect(black.getByText("Regent", { exact: true })).toBeVisible();
});

test("a player cannot move the opponent's pieces or play out of turn", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await black.expectRefused("e7", "e6");
  await white.expectRefused("e7", "e6");
  await white.play("e2e4");
  await white.expectRefused("d2", "d3");
});

test("moves arrive at once, without asking over and over", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await expect(black.headline()).toHaveText("White to move");
  let requests = 0;
  black.page.on("request", (request) => {
    if (request.url().includes("/api/rooms/")) requests++;
  });
  await black.page.waitForTimeout(4_000);
  expect(requests).toBeLessThanOrEqual(1);
  await white.play("e2e4");
  await expect(black.headline()).toHaveText("Your turn", { timeout: 1_000 });
});

test("a share link has a short code that also works in capitals", async ({ browser }) => {
  const { white, link } = await startOnline(browser);
  const code = link.split("/play/")[1];
  expect(code).toMatch(/^[a-z2-9]{6}$/);
  await white.page.goto(link.replace(code, code.toUpperCase()));
  // Still White's seat, not a visitor's.
  await white.page.getByRole("button", { name: "Start game" }).click();
  await expect(white.headline()).toHaveText("Your turn");
});

test("reloading keeps your seat and the position", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await white.play("e2e4");
  await expect(black.headline()).toHaveText("Your turn");
  await black.page.reload();
  await expect(black.headline()).toHaveText("Your turn");
  await black.expectPiece("e4", "wP");
  await black.play("a7a6");
  await expect(white.headline()).toHaveText("Your turn");
});

test("looking back is private and stays put when the opponent moves", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await white.play("e2e4");
  await expect(black.headline()).toHaveText("Your turn");
  await white.press("Go to the start");
  await black.expectPiece("e4", "wP");
  await black.play("a7a6");
  await expect(white.headline()).toHaveText("Your turn");
  await white.expectPiece("e2", "wP");
  await white.press("Back to the game");
  await white.expectPiece("a6", "bP");
  await white.play("d2d4");
  // The list survives a reload.
  await black.page.reload();
  await expect(black.page.getByTestId("moves").getByRole("button")).toHaveText(["e4", "a6", "d4"]);
});

test("a dropped connection recovers without losing the move", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await black.page.context().setOffline(true);
  await expect(black.page.getByText("Connection lost")).toBeVisible();
  await white.play("e2e4");
  await black.page.context().setOffline(false);
  await expect(black.headline()).toHaveText("Your turn");
  await expect(black.page.getByText("Connection lost")).toHaveCount(0);

  // A move made while offline is taken back, not half played.
  await black.page.context().setOffline(true);
  await black.tap("a7");
  await black.tap("a6");
  await black.expectPiece("a7", "bP");
  await black.page.context().setOffline(false);
  await expect(black.page.getByText("Connection lost")).toHaveCount(0, { timeout: 10_000 });
  await black.play("a7a6");
  await expect(white.headline()).toHaveText("Your turn");
});

test("a third visitor can only watch", async ({ browser }) => {
  const { white, link } = await startOnline(browser);
  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  await expect(page.getByText("You’re watching this game.")).toBeVisible();
  const watcher = new Board(page);
  await watcher.expectRefused("e2", "e4");
  await expect(page.getByRole("button", { name: "Resign" })).toHaveCount(0);
  await white.play("e2e4");
  await watcher.expectPiece("e4", "wP");
});

test("the opponent picks the tile for a revived queen", async ({ browser }) => {
  const { white, black } = await startOnline(browser, army({ b: "Saint" }));
  const turns: [Board, string][] = [
    [white, "e2e4"], [black, "a7a6"], [white, "d1h5"], [black, "a6a5"], [white, "h5h7"], [black, "h8h7"],
  ];
  for (const [player, move] of turns) {
    await expect(player.headline()).toHaveText("Your turn");
    await player.play(move);
  }
  await expect(white.headline()).toHaveText("Your turn");
  await white.tap("c1");
  await white.press(/Revive queen/);
  await white.press(/Revive queen/);
  await expect(white.headline()).toHaveText("Black is choosing where the queen returns");
  await expect(black.headline()).toHaveText("Choose where your opponent’s queen returns");
  await black.tap("f1");
  await white.expectPiece("f1", "wQ");
  await expect(black.headline()).toHaveText("Your turn");
});

test("resigning ends the game for both @phone", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await resign(black.page);
  await expect(white.headline()).toHaveText("Black resigned. White wins");
  await expect(white.popup("You won!")).toContainText("Black resigned");
  await expect(black.popup("You lost")).toContainText("Black resigned");
  await expect(black.headline()).toHaveText("Black resigned. White wins");
});

test("an unknown link explains itself", async ({ page }) => {
  await page.goto("./play/nope");
  await expect(page.getByText("This game does not exist or has expired")).toBeVisible();
});

test("creating too many games explains when to try again", async ({ browser }) => {
  test.skip(!!process.env.E2E_URL, "Would use up the real limit, and Vercel ignores the made-up address");
  test.skip(isLimitOff(Date.now()), "The limit is off for now");
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.7" } });
  for (let i = 0; i < GAMES_PER_HOUR; i++) {
    expect((await context.request.post("./api/rooms", { data: { color: "w" } })).status()).toBe(200);
  }
  const page = await context.newPage();
  await page.goto("./");
  await page.getByRole("button", { name: "Play a friend by link" }).click();
  await expect(page.getByText(/Too many new games from your network. Try again in \d+ minutes?/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Play a friend by link" })).toBeEnabled();
});

test("a draw offer can be declined, then accepted", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  const agreeTo = async (player: Board, name: string) => {
    await player.press(name);
    await player.press(/^Yes, /);
  };
  await agreeTo(white, "Offer draw");
  await expect(white.page.getByRole("button", { name: "Draw offered" })).toBeDisabled();
  await expect(black.page.getByText("Your opponent offers a draw")).toBeVisible();
  await black.press("Decline");
  await expect(white.page.getByRole("button", { name: "Draw declined" })).toBeDisabled();
  await white.play("e2e4");
  await agreeTo(white, "Offer draw");
  await agreeTo(black, "Accept draw");
  for (const player of [white, black]) {
    await expect(player.headline()).toHaveText("Draw by agreement");
    await expect(player.page.getByRole("button", { name: "Rematch with colors swapped" })).toBeVisible();
  }
});

test("a struggling server is asked less and less often", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  let asked = 0;
  await black.page.route("**/api/rooms/**", (route) => {
    asked++;
    // A hosting error page, which must not end the game.
    return route.fulfill({ status: 503, contentType: "text/html", body: "Unavailable" });
  });
  await white.play("e2e4"); // ends the request already held
  await black.page.reload();
  await expect(black.page.getByText("Connection lost")).toBeVisible();
  await black.page.waitForTimeout(9_000);
  expect(asked).toBeLessThanOrEqual(5);
  await black.page.unroute("**/api/rooms/**");
  await expect(black.headline()).toHaveText("Your turn", { timeout: 15_000 });
});
