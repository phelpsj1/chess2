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
  await expect(page.getByTestId("diagram-zealot")).toBeVisible();
  await page.getByRole("heading", { name: "White, draft your army" }).hover();
  await expect(page.getByTestId("diagram-zealot")).toHaveCount(0);
});

test("the page of all powers shows every diagram @phone", async ({ page }) => {
  await page.goto("./powers");
  await expect(page.locator("[data-testid^=diagram-]")).toHaveCount(15);
});
