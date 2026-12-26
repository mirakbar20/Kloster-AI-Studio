import { expect, test, type Page } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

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

  test("only the helper beside the words looks around while the model thinks", async ({ page }) => {
    const backend = new DurableMockBackend({ runs: [], messages: [], resumeSummary: "Done." });
    let letAnswer = () => {};
    backend.beforeAnswer = new Promise((resolve) => {
      letAnswer = resolve;
    });
    await openDurableWorkspace(page, backend, {
      composerMode: "ask",
      selectedModel: { provider: "openai", model: "mock-model", displayName: "Mock model" },
    });
    await page.getByRole("textbox", { name: "Task text" }).fill("Where is the login form?");
    await page.keyboard.press("Enter");
    const working = page.locator('main [data-mood="working"]');
    await expect(working).toBeVisible();

    const moving = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter(({ effect }) => effect!.getComputedTiming().iterations === Infinity)
          .map((animation) => (animation as CSSAnimation).animationName)
          .filter((name) => name.startsWith("mark-"))
          .sort(),
      );
    expect(await moving()).toEqual(["mark-light", "mark-light", "mark-look"]);
    if (process.env.UI_PICTURES) {
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${process.env.UI_PICTURES}/thinking.png` });
    }

    letAnswer();
    await expect(page.getByText("Done.")).toBeVisible();
    await expect(working).toHaveCount(0);
    expect(await moving()).toEqual([]);
  });

  test("the mark of the open settings page slides over", async ({ page }) => {
    await openDurableWorkspace(page, new DurableMockBackend({ runs: [], messages: [] }), {});
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const moves = await page
      .getByRole("button", { name: "MCP servers" })
      .evaluate(async (button: HTMLElement) => {
        button.click();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        return button.querySelector("[data-mark]")!.getAnimations().length;
      });
    expect(moves).toBe(1);
  });

  test("the mark of a choice slides over", async ({ page }) => {
    await openDurableWorkspace(page, new DurableMockBackend({ runs: [], messages: [] }), {});
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "MCP servers" }).click();
    await page.getByRole("button", { name: "Add server" }).first().click();
    const other = page.locator('[role=group] button[aria-pressed="false"]').first();
    const frames = await other.evaluate(async (button: HTMLElement) => {
      button.click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return button
        .querySelector("[data-mark]")!
        .getAnimations()
        .map(({ effect }) => effect!.getComputedTiming().duration);
    });
    expect(frames).toEqual([200]);
  });
});

test("reduced motion leaves nothing to watch", async ({ page }) => {
  await page.goto("/");
  const frames = await animationsOf(page, "Projects");
  expect(frames.every(({ ms }) => ms < 1)).toBe(true);
});
