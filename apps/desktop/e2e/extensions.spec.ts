import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectSound(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`MCP servers and skills are added in settings at ${viewport.width}px`, async ({
    page,
  }, testInfo) => {
    const backend = new DurableMockBackend();
    await page.setViewportSize(viewport);
    await openDurableWorkspace(page, backend, { activeChatId: null });

    if (viewport.width < 768) {
      await page.getByRole("button", { name: "Open navigation" }).click();
    }
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "MCP servers", exact: true }).click();
    await expect(page.getByText("No servers yet.")).toBeVisible();

    await page.getByRole("button", { name: "Add server" }).click();
    await page.getByLabel("Name", { exact: true }).fill("github");
    await page.getByLabel("Program").fill("npx");
    await page.getByLabel("Arguments").fill("-y\n@modelcontextprotocol/server-github");
    await page.getByRole("button", { name: "Add a value" }).click();
    const variables = page.getByRole("group", { name: "Variables" });
    await variables.getByLabel("Name").fill("GITHUB_TOKEN");
    await variables.getByLabel("Value: GITHUB_TOKEN", { exact: true }).fill("secret");
    await expectSound(page);
    await page.screenshot({ path: testInfo.outputPath("mcp-form.png"), fullPage: true });

    await page.getByRole("button", { name: "Save and connect" }).click();
    await expect(page.getByText("2 tools")).toBeVisible();
    await page.getByRole("button", { name: "Show tools: github" }).click();
    await expect(page.getByText("Finds issues by their text.")).toBeVisible();
    await expectSound(page);
    await page.screenshot({ path: testInfo.outputPath("mcp-list.png"), fullPage: true });

    await page.getByRole("button", { name: "Skills", exact: true }).click();
    await page.getByRole("button", { name: "Add from folder" }).click();
    await expect(page.getByText("Added: code-review.")).toBeVisible();
    await page.getByRole("button", { name: "Edit code-review" }).click();
    await expect(page.getByLabel("Instructions")).toHaveValue("Read the change twice.");
    await expectSound(page);
    await page.screenshot({ path: testInfo.outputPath("skills.png"), fullPage: true });
  });
}
