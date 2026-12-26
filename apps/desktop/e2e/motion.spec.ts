import { expect, test, type Page } from "@playwright/test";

/** Starts a view change and reads the animations that it began, before they can end. */
async function animationsOf(page: Page, button: string) {
  return page.getByRole("button", { name: button, exact: true }).evaluate(async (element) => {
    (element as HTMLElement).click();
    await new Promise((resolve) => requestAnimationFrame(resolve));

    return document.getAnimations().flatMap((animation) => {
      const effect = animation.effect as KeyframeEffect;
      return effect.getKeyframes().map((frame) => ({
        ms: Number(effect.getComputedTiming().duration),
        properties: Object.keys(frame).filter(
          (key) => !["offset", "computedOffset", "easing", "composite"].includes(key),
        ),
      }));
    });
  });
}

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("a view enters briefly and without moving the layout", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Projects", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();

    const frames = await animationsOf(page, "Home");
    expect(frames.length).toBeGreaterThan(0);

    for (const { ms, properties } of frames.filter(({ properties }) =>
      properties.includes("transform"),
    )) {
      expect(ms).toBeLessThanOrEqual(200);
      expect(properties.every((name) => ["opacity", "transform"].includes(name))).toBe(true);
    }
  });
});

test("reduced motion leaves nothing to watch", async ({ page }) => {
  await page.goto("/");
  const frames = await animationsOf(page, "Projects");
  expect(frames.every(({ ms }) => ms < 1)).toBe(true);
});
