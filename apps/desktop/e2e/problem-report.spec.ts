import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`a failure is listed by name and copied on request at ${viewport.width}px`, async ({
    context,
    page,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const backend = new DurableMockBackend();
    backend.failNext("list_chats", {
      code: "database_error",
      message: "disk I/O error in C:\\Users\\Anna\\kloster.db",
    });
    await page.setViewportSize(viewport);
    await openDurableWorkspace(page, backend, { activeChatId: null });
    await expect.poll(() => backend.problems.length).toBe(1);

    if (viewport.width < 768) {
      await page.getByRole("button", { name: "Open navigation" }).click();
    }
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Help", exact: true }).click();
    const section = page.getByRole("region", { name: "Report a problem" });
    await section.scrollIntoViewIfNeeded();
    await expect(section).toContainText("command  list_chats  database_error");
    await expect(section).not.toContainText("Anna");

    await section.getByLabel("What happened?").fill("The list stayed empty.");
    await section.getByRole("button", { name: "Copy the report" }).click();
    await expect(section.getByRole("status")).toContainText("Copied.");
    const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(
      /\r\n?/g,
      "\n",
    );
    expect(copied).toMatch(/^The list stayed empty\.\n\nKloster 0\.1\.0/);

    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    await section.getByRole("button", { name: "Clear the list" }).click();
    await expect(section).toContainText("No problems in the last 30 days.");
  });
}
