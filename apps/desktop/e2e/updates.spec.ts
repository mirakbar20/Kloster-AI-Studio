import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The host reports nothing until the test decides how the installation ends. */
class NewVersion extends DurableMockBackend {
  override availableUpdate = {
    version: "0.2.0",
    notes: Array.from({ length: 30 }, (_, line) => `Change ${line + 1}`).join("\n"),
  };
  installed: string[] = [];

  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    if (cmd === "install_update") {
      this.installed.push((args as { version: string }).version);
      throw new Error("The disk is full.");
    }
    return super.invoke(cmd, args);
  }
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`a new version is announced and installed on request at ${viewport.width}px`, async ({
    page,
  }) => {
    const backend = new NewVersion();
    await page.setViewportSize(viewport);
    await openDurableWorkspace(page, backend, { activeChatId: null });

    if (viewport.width < 768) {
      await page.getByRole("button", { name: "Open navigation" }).click();
    }
    await page.getByRole("button", { name: "Update to 0.2.0" }).click();

    const updates = page.getByRole("region", { name: "Updates" });
    await expect(updates.getByRole("heading", { name: "Updates" })).toBeInViewport();
    await updates.getByText("What is new").click();
    await expect(updates.getByText("Change 1", { exact: false })).toBeVisible();
    expect(backend.installed).toEqual([]);

    await updates.getByRole("button", { name: "Update and restart" }).click();
    await expect(updates.getByRole("alert")).toHaveText("The disk is full.");
    expect(backend.installed).toEqual(["0.2.0"]);

    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}
