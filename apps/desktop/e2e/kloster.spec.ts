import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DurableMockBackend, openDurableWorkspace } from "./fixtures/durable-workflow";

const PICTURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const IDS = ["kloster", "openai", "anthropic", "google", "openrouter", "ollama"];
const model = (id: string, displayName: string, taskCost: number, freeCredits: boolean) => ({
  id,
  displayName,
  contextWindow: 128_000,
  maxOutputTokens: null,
  supportsStreaming: true,
  chatCapable: true,
  taskCost,
  freeCredits,
  reasoning: freeCredits
    ? null
    : {
        levels: [
          { level: "low", taskCost: Math.round(taskCost * 0.9) },
          { level: "medium", taskCost },
          { level: "high", taskCost: Math.round(taskCost * 1.6) },
        ],
        standard: "medium",
      },
});
const MODELS = [
  model("deepseek/deepseek-v4.1-flash", "DeepSeek: V4.1 Flash", 9_100, true),
  ...Array.from({ length: 70 }, (_, index) =>
    model(`beta/model-${index}`, `Beta: Model ${index}`, 369_000, false),
  ),
];

class KlosterBackend extends DurableMockBackend {
  private signedIn = false;

  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    switch (cmd) {
      case "list_ai_providers":
        return IDS.map((id) => ({
          id,
          displayName: id,
          description: "",
          capabilities: {},
          configured: id === "kloster" && this.signedIn,
          baseUrl: null,
        }));
      case "send_kloster_code":
        return null;
      case "sign_in_to_kloster":
        this.signedIn = (args as { code: string }).code === "123456";
        return null;
      case "list_kloster_ways":
        return { ways: ["google", "github"], email: true };
      case "sign_in_to_kloster_in_browser":
        this.signedIn = true;
        return null;
      case "delete_kloster_account":
        this.signedIn = false;
        return null;
      case "test_provider":
        return { provider: "kloster", ok: this.signedIn, modelCount: MODELS.length, message: "" };
      case "list_provider_models":
        return { provider: "kloster", models: MODELS, fetchedAt: 1, cached: false };
      case "get_kloster_account":
        return {
          email: "a.long.address.for.this.test@example.com",
          plan: "free",
          planUntil: null,
          credits: { free: 230_000, paid: 300_000, pack: 300_000 },
          payments: true,
          subscription: null,
          month: [
            {
              model: "anthropic/claude-a-long-name-for-this-test",
              requests: 1_204,
              cost: 1_340_000,
            },
            { model: "deepseek/deepseek-v4.1-flash", requests: 3, cost: 9_100 },
          ],
        };
      case "get_kloster_profile":
        return { name: "Али Валиев", picture: PICTURE };
      case "get_kloster_offers":
        return {
          plans: [
            { id: "start", name: "Start", price: 5_000_000, credits: 3_000_000 },
            { id: "ultra", name: "Ultra", price: 500_000_000, credits: 350_000_000 },
          ],
          pack: { price: 17_000_000, credits: 10_000 },
        };
      case "buy_from_kloster":
        return null;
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
  test(`Kloster signs in by email and shows rates and the account at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openDurableWorkspace(page, new KlosterBackend(), {
      setupDone: false,
      selectedModel: null,
      activeChatId: null,
      language: "ru",
    });

    await expect(page.getByRole("radio", { name: /Kloster/ })).toBeChecked();
    await page.getByLabel("Почта").fill("a.long.address.for.this.test@example.com");
    await expectAccessible(page);
    await keepPicture(page, `kloster-email-${width}`);
    await page.getByRole("button", { name: "Получить код" }).click();
    await page.getByLabel("Код из письма").fill("123456");
    await expectAccessible(page);
    await keepPicture(page, `kloster-code-${width}`);
    await page.getByRole("button", { name: "Войти", exact: true }).click();

    await expect(page.getByLabel("Модель", { exact: true })).toHaveValue(
      "deepseek/deepseek-v4.1-flash",
    );
    await keepPicture(page, `kloster-pick-${width}`);
    await page.getByRole("button", { name: "Работать с этой моделью" }).click();
    await expect(page.getByText(/^0,03x · осталось/)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Рассуждение/ })).toHaveCount(0);
    await expectAccessible(page);
    await keepPicture(page, `kloster-task-${width}`);

    await page.getByRole("button", { name: /^Модель:/ }).click();
    await page.getByRole("menuitem", { name: /^Beta/ }).click();
    await expect(page.getByRole("menuitem", { name: /Model 7 Скорость расхода 1x/ })).toBeVisible();
    await expectAccessible(page, "[role=menu]");
    await keepPicture(page, `kloster-menu-${width}`);
    await page.getByRole("menuitem", { name: /Model 7 Скорость расхода 1x/ }).click();
    await expect(page.getByText("На задачу может не хватить.")).toBeVisible();
    await expect(page.getByText(/^1x · осталось/)).toBeVisible();

    await page.getByRole("button", { name: "Рассуждение: Среднее" }).click();
    await expectAccessible(page, "[role=menu]");
    await keepPicture(page, `kloster-reasoning-menu-${width}`);
    await page.getByRole("menuitemradio", { name: /^Высокое/ }).click();
    await expect(page.getByRole("button", { name: "Рассуждение: Высокое" })).toBeVisible();
    await expect(page.getByText(/^1,6x · осталось/)).toBeVisible();
    await expectAccessible(page);
    await keepPicture(page, `kloster-reasoning-${width}`);

    if (width < 768) {
      await page.getByRole("button", { name: "Открыть меню" }).click();
    }
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    await page.getByRole("button", { name: "Модели и ключи" }).click();
    await expect(page.getByRole("button", { name: "Удалить аккаунт" })).toHaveCount(0);
    await expectAccessible(page);
    await keepPicture(page, `kloster-models-${width}`);
    await page.getByRole("button", { name: "Открыть аккаунт" }).click();
    await expect(page.getByRole("heading", { name: "Аккаунт" })).toBeFocused();
    await expect(page.getByText("Кредиты из пакетов")).toBeVisible();
    await expect(page.getByText("1 204 запроса")).toBeVisible();
    await expectAccessible(page);
    await keepPicture(page, `kloster-settings-${width}`);

    await page.getByRole("button", { name: "Тарифы и кредиты" }).click();
    await page.getByRole("button", { name: "Купить: Start" }).click();
    await expect(page.getByText(/^Завершите оплату в браузере/)).toBeVisible();
    await expectAccessible(page);
    await keepPicture(page, `kloster-plans-${width}`);
    await page.getByRole("button", { name: "Скрыть тарифы" }).click();

    await page.getByRole("button", { name: "Удалить аккаунт" }).click();
    await expect(page.getByText(/^Пропадёт остаток: 300 кредитов/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Удалить навсегда" })).toBeDisabled();
    await page
      .getByLabel(/^Для подтверждения введите/)
      .fill("a.long.address.for.this.test@example.com");
    await expectAccessible(page);
    await keepPicture(page, `kloster-delete-${width}`);
    await page.getByRole("button", { name: "Удалить навсегда" }).click();
    await expect(page.getByText("Аккаунт Kloster удалён.")).toBeVisible();
    await expect(page.getByText("Кредиты из пакетов")).toHaveCount(0);
    await expect(page.getByLabel("Почта")).toBeVisible();
    if (width < 768) {
      await page.getByRole("button", { name: "Открыть меню" }).click();
    }
    await page
      .getByRole("complementary", { name: "Основное меню" })
      .getByRole("button", { name: "Войти" })
      .click();
    await expect(page.getByRole("heading", { name: "Аккаунт" })).toBeVisible();

    await page.getByRole("button", { name: "Продолжить с Google" }).click();
    await expect(page.getByText("Кредиты из пакетов")).toBeVisible();
  });
}

class AccountOnlyBackend extends KlosterBackend {
  override async invoke(cmd: string, args: unknown): Promise<unknown> {
    const answer = await super.invoke(cmd, args);
    switch (cmd) {
      case "list_ai_providers":
        return (answer as { id: string }[]).map((provider) => ({
          ...provider,
          accountOnly: provider.id === "kloster",
        }));
      case "list_kloster_ways":
        return { ways: ["google", "github"], email: false };
      case "get_kloster_account":
        return {
          ...(answer as object),
          credits: { free: 0, paid: 0, pack: 0 },
          payments: false,
          month: [],
        };
      default:
        return answer;
    }
  }
}

for (const width of [1440, 390]) {
  test(`a Kloster account without models at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openDurableWorkspace(page, new AccountOnlyBackend(), {
      setupDone: false,
      selectedModel: null,
      activeChatId: null,
      language: "ru",
    });
    await expect(page.getByRole("radio", { name: /openai/i }).first()).toBeVisible();
    await expect(page.getByRole("radio", { name: /Kloster/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Пропустить пока" }).click();

    const signIn = page
      .getByRole("complementary", { name: "Основное меню" })
      .getByRole("button", { name: "Войти" });
    if (width < 768) {
      await page.getByRole("button", { name: "Открыть меню" }).click();
    }
    await signIn.click();
    await expect(page.getByText(/^Один аккаунт для программы и сайта/)).toBeVisible();
    await expect(page.getByLabel("Почта")).toHaveCount(0);
    await expectAccessible(page);
    await keepPicture(page, `account-only-sign-in-${width}`);
    await page.getByRole("button", { name: "Продолжить с Google" }).click();
    await expect(page.getByText(/^Моделей в аккаунте пока нет/)).toBeVisible();
    await expect(page.getByText(/кредит|тариф|остаток/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Выберите модель" })).toHaveCount(0);
    await expectAccessible(page);
    await keepPicture(page, `account-only-${width}`);

    await page.getByRole("button", { name: "Модели и ключи" }).click();
    await expect(page.getByRole("button", { name: "Открыть аккаунт" })).toHaveCount(0);
    await expectAccessible(page);
    await keepPicture(page, `account-only-models-${width}`);
  });
}
