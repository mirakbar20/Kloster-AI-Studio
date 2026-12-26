import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  DurableMockBackend,
  makeCommand,
  makeOperation,
  makeRun,
  openDurableWorkspace,
} from "./fixtures/durable-workflow";

for (const width of [1440, 1180, 1024, 960]) {
  test(`the message controls stay together at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openDurableWorkspace(
      page,
      new DurableMockBackend({
        runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
        operations: [makeOperation({ runVersion: 4 })],
        commands: [makeCommand({ runVersion: 4 })],
      }),
      { language: "ru" },
    );

    await page
      .locator("aside")
      .first()
      .getByRole("button", { name: /Durable/ })
      .first()
      .click();
    await expect(page.locator("[data-decision-toggle]")).toHaveCount(2);
    const form = page.locator("main form").last();
    const send = await form.getByRole("button", { name: "Отправить" }).boundingBox();
    const autopilot = await form.getByRole("button", { name: "Автопилот" }).boundingBox();
    const mode = await form.getByRole("button", { name: /^Как работать/ }).boundingBox();

    expect(Math.abs(send!.y - autopilot!.y)).toBeLessThan(4);
    expect(Math.abs(send!.y - mode!.y)).toBeLessThan(4);
    if (process.env.UI_PICTURES) {
      await page.screenshot({ path: `${process.env.UI_PICTURES}/c${width}.png` });
    }
  });
}

for (const width of [1440, 960, 390]) {
  test(`a new task starts with one field and one row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openDurableWorkspace(page, new DurableMockBackend(), {
      language: "ru",
      activeChatId: null,
      selectedModel: {
        provider: "openai-compatible",
        model: "gpt-e2e-model",
        displayName: "A model with quite a long name 5.6",
      },
    });

    const form = page.getByRole("form", { name: "Новая задача" });
    const mode = form.getByRole("button", { name: /^Как работать/ });
    const boxes = await Promise.all(
      [
        form.getByRole("button", { name: "Добавить файл" }),
        mode,
        form.getByRole("button", { name: /^Модель/ }),
        form.getByRole("button", { name: "Автопилот" }),
        form.getByRole("button", { name: "Отправить" }),
      ].map((control) => control.boundingBox()),
    );
    boxes.reduce((left, right) => {
      expect(Math.abs(left!.y - right!.y)).toBeLessThan(4);
      expect(left!.x + left!.width).toBeLessThanOrEqual(right!.x + 1);
      return right;
    });

    const picture = async (name: string) => {
      if (process.env.UI_PICTURES) {
        await page.screenshot({ path: `${process.env.UI_PICTURES}/${name}-${width}.png` });
      }
    };
    await picture("home");
    await mode.click();
    await expect(page.getByRole("menuitemradio")).toHaveCount(3);
    const { violations } = await new AxeBuilder({ page })
      .include("[role=menu]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    await page.waitForTimeout(300);
    await picture("home-mode");
    await page.getByRole("menuitemradio", { name: /^Вопрос/ }).click();
    await expect(mode).toHaveAccessibleName("Как работать: Вопрос");
  });
}
