import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

const TYPED_KEY = "typed-key-for-this-test";
const IDS = ["anthropic", "openai", "google", "openrouter", "ollama", "openai-compatible"];

const MODELS = [
  { id: "alpha/writer", displayName: "Alpha: Writer" },
  { id: "alpha/writer:free", displayName: "Alpha: Writer (free)" },
  { id: "anthropic/claude-sonnet-9", displayName: "Anthropic: Claude Sonnet 9" },
  { id: "openrouter/auto", displayName: "Auto Router" },
  { id: "openrouter/free", displayName: "Free Models Router" },
  ...Array.from({ length: 70 }, (_, index) => ({
    id: `beta/model-${index}`,
    displayName: `Beta: Model ${index}`,
  })),
].map((model) => ({
  ...model,
  contextWindow: 128_000,
  maxOutputTokens: null,
  supportsStreaming: true,
  chatCapable: true,
}));

class ManyModels extends DurableMockBackend {
  private keySaved = false;

  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    switch (cmd) {
      case "list_ai_providers":
        return IDS.map((id) => ({
          id,
          displayName: id,
          description: "",
          capabilities: {},
          configured: id === "openrouter" && this.keySaved,
          baseUrl: null,
        }));
      case "save_provider_key": {
        const { provider, apiKey } = args as { provider: string; apiKey: string };
        this.keySaved = provider === "openrouter" && apiKey === TYPED_KEY;
        return null;
      }
      case "test_provider":
        return {
          provider: "openrouter",
          ok: this.keySaved,
          modelCount: MODELS.length,
          message: "",
        };
      case "list_provider_models":
        return { provider: "openrouter", models: MODELS, fetchedAt: 1, cached: false };
      default:
        return super.invoke(cmd, args);
    }
  }
}

async function expectAccessible(page: Page, part = "body") {
  const { violations } = await new AxeBuilder({ page })
    .include(part)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}

async function keepPicture(page: Page, name: string) {
  if (process.env.UI_PICTURES) {
    await page.screenshot({ path: `${process.env.UI_PICTURES}/${name}.png` });
  }
}

for (const width of [1440, 390]) {
  test(`OpenRouter is connected and a model found in its long list at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openDurableWorkspace(page, new ManyModels(), {
      setupDone: false,
      selectedModel: null,
      activeChatId: null,
      language: "en",
    });

    await page.getByRole("radio", { name: /OpenRouter/ }).check({ force: true });
    await expect(page.getByRole("button", { name: "Sign in with OpenRouter" })).toBeVisible();
    await page.getByText("Where do I get a key?").click();
    await expect(page.getByText("openrouter.ai/settings/keys")).toBeVisible();
    await page.getByLabel("OpenRouter key").fill(TYPED_KEY);
    await expectAccessible(page);
    await keepPicture(page, `connect-${width}`);
    await page.getByRole("button", { name: "Connect", exact: true }).click();

    const list = page.getByLabel("Model", { exact: true });
    await expect(list.locator("optgroup")).toHaveCount(5);
    await expect(list).toHaveValue("openrouter/free");
    await expect(page.getByText("paid from your OpenRouter balance")).toBeVisible();
    await expectAccessible(page);
    await keepPicture(page, `model-${width}`);
    await expect(list.locator("optgroup").first()).toHaveAttribute("label", "Free");
    await list.selectOption("alpha/writer:free");
    await page.getByRole("button", { name: "Use this model" }).click();

    await page.getByRole("button", { name: /^Model:/ }).click();
    await expect(page.getByRole("menuitem", { name: "Alpha: Writer (free)" })).toBeVisible();
    // The menu hides the page behind it from screen readers while it is open.
    await expectAccessible(page, "[role=menu]");
    await keepPicture(page, `menu-${width}`);
    await page.getByRole("menuitem", { name: /^Beta/ }).click();
    await page.getByRole("menuitem", { name: "Model 7", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Model:/ })).toContainText("Beta: Model 7");
  });

  test(`every way to connect a model fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openDurableWorkspace(page, new ManyModels(), {
      setupDone: false,
      selectedModel: null,
      activeChatId: null,
      language: "ru",
    });

    await page.getByRole("radio", { name: /Ollama/ }).check({ force: true });
    await expect(page.getByRole("button", { name: "Найти мои модели" })).toBeVisible();
    await expectAccessible(page);
    await keepPicture(page, `ollama-${width}`);

    await page.getByRole("radio", { name: /Другая/ }).check({ force: true });
    await page.getByLabel("Сервис").selectOption({ label: "Moonshot Kimi" });
    await expect(page.getByLabel("Адрес сервера")).toHaveValue("https://api.moonshot.ai/v1");
    await expectAccessible(page);
    await keepPicture(page, `services-${width}`);
  });
}
