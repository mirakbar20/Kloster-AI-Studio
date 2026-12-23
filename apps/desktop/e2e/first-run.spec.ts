import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TYPED_KEY = "typed-key-for-this-test";

/** A computer on which Kloster has just been installed: no project and no key. */
class NewComputer extends DurableMockBackend {
  private projectAdded = false;
  private keySaved = false;

  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    switch (cmd) {
      case "list_projects":
        return this.projectAdded ? [this.project] : [];
      case "add_project":
        this.projectAdded = true;
        return this.project;
      case "list_ai_providers":
        return [
          {
            id: "anthropic",
            displayName: "Anthropic",
            description: "",
            capabilities: {},
            configured: this.keySaved,
            baseUrl: null,
          },
        ];
      case "save_provider_key":
        this.keySaved = (args as { apiKey?: string }).apiKey === TYPED_KEY;
        return null;
      case "test_provider":
        return { provider: "anthropic", ok: this.keySaved, modelCount: 1, message: "" };
      case "list_provider_models":
        return {
          provider: "anthropic",
          models: [
            {
              id: "example-model",
              displayName: "Example model",
              contextWindow: null,
              maxOutputTokens: null,
              supportsStreaming: true,
              chatCapable: true,
            },
          ],
          fetchedAt: 1,
          cached: false,
        };
      default:
        return super.invoke(cmd, args);
    }
  }
}

async function expectNoWcagViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`),
  ).toEqual([]);
}

async function expectNoSidewaysScroll(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`a new person gets from nothing to the first task at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openDurableWorkspace(page, new NewComputer(), {
      setupDone: false,
      selectedModel: null,
      activeChatId: null,
      language: "uz",
    });

    await expect(
      page.getByRole("heading", { name: "Kodingiz bilan ishlashga tayyorlaymiz" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "uz");
    await expectNoWcagViolations(page);
    await expectNoSidewaysScroll(page);

    await page.getByRole("button", { name: "English" }).click();
    await expect(
      page.getByRole("heading", { name: "Set up Kloster for your code" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Choose folder" }).click();
    await page.getByLabel("Anthropic key").fill(TYPED_KEY);
    await expectNoWcagViolations(page);
    await expectNoSidewaysScroll(page);
    await page.getByRole("button", { name: "Connect", exact: true }).click();

    await expect(page.getByText("Connected. 1 model available.")).toBeVisible();
    await expect(page.getByLabel("Model", { exact: true })).toHaveValue("example-model");
    await expectNoWcagViolations(page);
    await page.getByRole("button", { name: "Use this model" }).click();

    await expect(page.getByRole("heading", { name: "New task in Demo Project" })).toBeVisible();
    await page.getByLabel("Task text").fill("What does this project do?");
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
    expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain(TYPED_KEY);
  });
}

test("the language can be changed in settings", async ({ page }) => {
  const backend = new DurableMockBackend();
  await openDurableWorkspace(page, backend, { activeChatId: null });
  await expect.poll(() => backend.dialogLanguage).toBe("en");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Русский" }).click();
  await expect(page.getByRole("heading", { name: "Настройки", level: 1 })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Основное меню" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect.poll(() => backend.dialogLanguage).toBe("ru");
  await expectNoWcagViolations(page);
});

test("local work goes on without the internet", async ({ page }) => {
  await openDurableWorkspace(page, new DurableMockBackend(), { activeChatId: null });
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: /^Durable agent chat/ }).first().click();
  await expect(
    page.getByText("No messages yet. Say what to build, fix or explain."),
  ).toBeVisible();
});
