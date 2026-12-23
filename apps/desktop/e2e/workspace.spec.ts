import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.clear();
  });
  await page.goto("/");
});

test("navigates the workspace without runtime errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await expect(
    page.getByRole("heading", { name: "Kloster runs in the desktop app" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await expect(page.getByText(/works? only in the Kloster desktop app|needs? the desktop app/i)).toBeVisible();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByText("Models and keys")).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("uses the mobile navigation overlay", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();

  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await expect(sidebar).not.toBeInViewport();

  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(sidebar).toBeInViewport();
  await expect(page.getByRole("button", { name: "Close navigation", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Close navigation", exact: true }).click();
  await expect(sidebar).not.toBeInViewport();
});

test("dismisses the context panel overlay on narrow viewports", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();

  const panel = page.getByRole("complementary", { name: "Side panel" });
  await page.getByRole("button", { name: "Open side panel" }).click();
  await expect(panel).toBeInViewport();

  await page.mouse.click(8, 400);
  await expect(panel).not.toBeInViewport();

  await page.getByRole("button", { name: "Open side panel" }).click();
  await expect(panel).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(panel).not.toBeInViewport();
});

test("skip link moves keyboard focus into the workspace", async ({ page }) => {
  const skipLink = page.getByRole("link", { name: "Skip to content" });
  await skipLink.focus();
  await expect(skipLink).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.locator("#main-workspace")).toBeFocused();
});
