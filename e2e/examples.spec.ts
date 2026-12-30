import { expect, test } from "@playwright/test";

test("the ? button shows a power at work without picking it @phone", async ({ page }) => {
  await page.goto("./local");
  const diagram = page.getByTestId("diagram-reaper");
  const button = page.getByRole("button", { name: "See how Reaper works" });
  await button.click();
  await expect(diagram).toBeVisible();
  await expect(diagram).toBeInViewport();
  await expect(page.getByRole("radio", { name: /Reaper/ })).not.toBeChecked();
  // Another one takes its place
  await page.getByRole("button", { name: "See how Saint works" }).click();
  await expect(diagram).toHaveCount(0);
  await expect(page.getByTestId("diagram-saint")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("diagram-saint")).toHaveCount(0);
  await page.getByText("Reaper", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /Reaper/ })).toBeChecked();
});

test("hovering is enough with a mouse", async ({ page }) => {
  await page.goto("./local");
  await page.getByRole("button", { name: "See how Zealot works" }).hover();
  const diagram = page.getByTestId("diagram-zealot");
  await expect(diagram).toBeVisible();
  // It stays while the mouse moves to it, and while it is there
  const { x, y, width, height } = (await diagram.boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 8 });
  await page.waitForTimeout(500);
  await expect(diagram).toBeVisible();
  await page.getByRole("heading", { name: "White, draft your army" }).hover();
  await expect(page.getByTestId("diagram-zealot")).toHaveCount(0);
});

test("the page of all powers shows every diagram @phone", async ({ page }) => {
  await page.goto("./powers");
  await expect(page.locator("[data-testid^=diagram-]")).toHaveCount(15);
});

test("the diagram plays the power in a loop", async ({ page }) => {
  await page.goto("./local");
  await page.getByRole("button", { name: "See how Outrider works" }).click();
  const loop = page.getByTestId("diagram-outrider").getByTestId("loop");
  const knight = loop.locator("[data-part=old9]");
  const start = (await knight.boundingBox())!;
  await expect.poll(async () => Math.abs((await knight.boundingBox())!.x - start.x)).toBeGreaterThan(start.width);
  await expect(loop).toHaveAttribute("data-turn", "1", { timeout: 6_000 });
});

test("with reduced motion the diagram stands still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./local");
  await page.getByRole("button", { name: "See how Reaper works" }).click();
  await expect(page.getByTestId("diagram-reaper")).toContainText("→");
  await expect(page.getByTestId("loop")).toHaveCount(0);
});
