import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

function formatViolations(
  violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"],
): string {
  return violations
    .map(
      (violation) =>
        `${violation.id} (${violation.impact ?? "unknown"}): ${violation.help}\n${violation.nodes
          .map((node) => `  ${node.target.join(" ")}`)
          .join("\n")}`,
    )
    .join("\n\n");
}

async function expectNoWcagViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  expect(formatViolations(results.violations)).toBe("");
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.clear();
  });
  await page.goto("/");
});

test("home has no detectable WCAG 2.2 A/AA violations", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Kloster runs in the desktop app" })).toBeVisible();
  await expectNoWcagViolations(page);
});

test("settings has no detectable WCAG 2.2 A/AA violations", async ({ page }) => {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expectNoWcagViolations(page);
});

test("mobile home has no detectable WCAG 2.2 A/AA violations", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Kloster runs in the desktop app" })).toBeVisible();
  await expectNoWcagViolations(page);
});
