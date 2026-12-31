import { expect, test } from "@playwright/test";

test("shared links show a title and a picture that loads", async ({ page, request }) => {
  for (const [path, title] of [["./", "Chess Two"], ["./play/bcdfgh", "You’re invited to a game of Chess Two"]]) {
    // Read as LinkedIn does, without running the page.
    const html = await (await request.get(path)).text();
    await page.setContent(html.replace(/<script[\s\S]*?<\/script>/g, ""));
    const tag = (name: string) => page.locator(`meta[property="${name}"]`).first().getAttribute("content");
    expect(await tag("og:title")).toBe(title);
    expect(await tag("og:description")).toContain("power for every piece");
    const picture = new URL((await tag("og:image"))!);
    expect(picture.origin + picture.pathname).toMatch(/^https:\/\/joeis\.here\/chess2\/opengraph-image/);
    const loaded = await request.get(new URL(path, test.info().project.use.baseURL).origin + picture.pathname);
    expect(loaded.headers()["content-type"]).toBe("image/png");
  }
});

test("newcomers can read every power before playing @phone", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
  await page.getByRole("link", { name: "See all 15 powers" }).click();
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(15);
  await page.getByRole("link", { name: "Back to the start" }).click();
  await expect(page.getByRole("button", { name: "Play a friend by link" })).toBeVisible();
});

test("players can read what has changed @phone", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "What’s new" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What’s new" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(/20\d\d/);
  await page.getByRole("link", { name: "Back to the start" }).click();
  await expect(page.getByRole("button", { name: "Play a friend by link" })).toBeVisible();
});

test("other sites cannot frame the game", async ({ request }) => {
  const headers = (await request.get("./")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});

test("a wrong address leads back to the game", async ({ page }) => {
  await page.goto("./nothing-here");
  await expect(page.getByRole("heading", { name: "There is no page here" })).toBeVisible();
  await page.getByRole("link", { name: "Go to Chess Two" }).click();
  await expect(page.getByRole("button", { name: "Play a friend by link" })).toBeVisible();
});
