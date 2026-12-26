import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const wish = "Happy New Year!";

test.describe("in the season", () => {
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(2026, 11, 31, 12)));

  for (const width of [1440, 960, 390]) {
    test(`the New Year look fits and is accessible at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await expect(page.getByText(wish)).toBeVisible();
      await expect(page.getByTestId("new-year-lights")).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations).toEqual([]);

      if (process.env.UI_PICTURES) {
        await page.screenshot({ path: `${process.env.UI_PICTURES}/new-year-${width}.png` });
      }
    });
  }

  test("the lights do not cover the composer, and the switch removes them", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("textbox").first().click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("switch", { name: "New Year look" }).click();
    if (process.env.UI_PICTURES) {
      await page.screenshot({ path: `${process.env.UI_PICTURES}/new-year-settings.png` });
    }
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.getByTestId("new-year-lights")).toHaveCount(0);
    await expect(page.getByText(wish)).toHaveCount(0);
  });
});

test.describe("the snow", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("falls once at the start and ends within five seconds", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
    await page.goto("/");
    const ends = await page
      .locator(".snowflake")
      .evaluateAll((flakes) =>
        flakes.map((flake) =>
          Math.max(
            ...flake.getAnimations().map((run) => Number(run.effect?.getComputedTiming().endTime)),
          ),
        ),
      );
    expect(ends.length).toBeGreaterThan(0);
    expect(Math.max(...ends)).toBeLessThanOrEqual(5_000);

    await page.getByRole("button", { name: "Projects", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await expect(page.getByTestId("new-year-lights")).toBeVisible();
    await expect(page.locator(".snowflake")).toHaveCount(0);
  });
});

test("after the season everything is as before", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 15, 12));
  await page.goto("/");
  await expect(page.getByRole("textbox").first()).toBeVisible();
  await expect(page.getByText(wish)).toHaveCount(0);
  await expect(page.locator('img[src*="winter"]')).toHaveCount(0);
});
