import type { KlosterAccount, ModelInfo } from "@kloster/ai-protocol";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectKloster } from "@/components/models/connect-kloster";
import { KlosterCost } from "@/components/models/kloster-balance";
import { KlosterDelete } from "@/components/models/kloster-delete";
import { KlosterPlans } from "@/components/models/kloster-plans";
import { suggestModel } from "@/components/models/suggest-model";
import { creditBalance, creditCost, formatPrice, formatRate } from "@/i18n/format";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  listAiProviders: vi.fn(),
  sendKlosterCode: vi.fn(),
  signInToKloster: vi.fn(),
  listKlosterWays: vi.fn(),
  startKlosterSignIn: vi.fn(),
  getKlosterAccount: vi.fn(),
  getKlosterOffers: vi.fn(),
  buyFromKloster: vi.fn(),
  openKlosterPortal: vi.fn(),
  deleteKlosterAccount: vi.fn(),
  testProvider: vi.fn(),
  listProviderModels: vi.fn(),
  saveProviderKey: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));
vi.mock("@/services/ai", () => mocks);
vi.mock("@/services/kloster", () => mocks);

const model = (id: string, taskCost: number, freeCredits: boolean): ModelInfo => ({
  id,
  displayName: id,
  contextWindow: null,
  maxOutputTokens: null,
  supportsStreaming: true,
  chatCapable: true,
  taskCost,
  freeCredits,
});

const account = (free: number, paid: number, pack = 0): KlosterAccount => ({
  email: "ali@example.com",
  plan: "free",
  planUntil: null,
  credits: { free, paid, pack },
  payments: false,
  subscription: null,
  month: [],
});

const choose = (id: string) =>
  useUIStore.getState().setSelectedModel({ provider: "kloster", model: id, displayName: id });

describe("Kloster models", () => {
  const onConnected = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    resetUIStoreForTests();
    mocks.sendKlosterCode.mockResolvedValue(undefined);
    mocks.signInToKloster.mockResolvedValue(undefined);
    mocks.listKlosterWays.mockResolvedValue({ ways: [], email: true });
    mocks.listAiProviders.mockResolvedValue([]);
    mocks.testProvider.mockResolvedValue({ ok: true, modelCount: 2, message: "" });
    mocks.getKlosterAccount.mockResolvedValue(account(230_000, 0));
    mocks.listProviderModels.mockResolvedValue({
      provider: "kloster",
      models: [model("a/cheap", 9_100, true), model("b/dear", 369_000, false)],
      fetchedAt: 1,
      cached: false,
    });
  });

  it("signs in with a code from an email and never handles a key", async () => {
    renderWithProviders(<ConnectKloster onConnected={onConnected} />);
    await userEvent.click(screen.getByRole("button", { name: "Get a code" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your email.");

    await userEvent.type(screen.getByLabelText("Email"), " ali@example.com ");
    await userEvent.click(screen.getByRole("button", { name: "Get a code" }));
    expect(await screen.findByText(/We sent a code to ali@example.com/)).toBeInTheDocument();
    expect(mocks.sendKlosterCode).toHaveBeenCalledWith("ali@example.com", "en");

    await userEvent.type(screen.getByLabelText("Code from the email"), "123456{Enter}");
    await waitFor(() => expect(onConnected).toHaveBeenCalled());
    expect(mocks.signInToKloster).toHaveBeenCalledWith("ali@example.com", "123456");
    expect(mocks.saveProviderKey).not.toHaveBeenCalled();
  });

  it("lets the person correct a wrong code or email", async () => {
    mocks.signInToKloster.mockRejectedValue({ code: "kloster_code_wrong", message: "raw" });
    renderWithProviders(<ConnectKloster onConnected={onConnected} />);
    await userEvent.type(screen.getByLabelText("Email"), "ali@example.com{Enter}");
    await userEvent.type(await screen.findByLabelText("Code from the email"), "000000{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("The code is wrong or too old.");
    expect(onConnected).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Another email" }));
    expect(screen.getByLabelText("Email")).toHaveValue("ali@example.com");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  describe("Google and GitHub", () => {
    const start = (done: Promise<void>) => {
      const cancel = vi.fn().mockResolvedValue(true);
      mocks.startKlosterSignIn.mockReturnValue({ done, cancel });
      return cancel;
    };

    beforeEach(() => {
      mocks.listKlosterWays.mockResolvedValue({ ways: ["google", "github"], email: true });
    });

    it("sign in in the browser", async () => {
      start(Promise.resolve());
      renderWithProviders(<ConnectKloster onConnected={onConnected} />);
      await userEvent.click(await screen.findByRole("button", { name: "Continue with GitHub" }));
      await waitFor(() => expect(onConnected).toHaveBeenCalled());
      expect(mocks.startKlosterSignIn).toHaveBeenCalledWith("github", "en");
      expect(mocks.saveProviderKey).not.toHaveBeenCalled();
    });

    it("can be cancelled without an error, and leaving the form cancels too", async () => {
      let refuse: (problem: unknown) => void = () => undefined;
      const cancel = start(new Promise((_, reject) => (refuse = reject)));
      const { unmount } = renderWithProviders(<ConnectKloster onConnected={onConnected} />);
      await userEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));
      expect(screen.getByText("Finish signing in in your browser…")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Get a code" })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(cancel).toHaveBeenCalledOnce();
      refuse({ code: "sign_in_cancelled", message: "raw" });
      await waitFor(() => expect(screen.getByRole("button", { name: "Get a code" })).toBeEnabled());
      expect(screen.queryByRole("alert")).toBeNull();

      const again = start(new Promise(() => undefined));
      await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
      unmount();
      expect(again).toHaveBeenCalledOnce();
      expect(onConnected).not.toHaveBeenCalled();
    });

    it("explain what went wrong", async () => {
      mocks.startKlosterSignIn.mockImplementation(() => ({
        done: Promise.reject({ code: "kloster_email_unverified", message: "raw" }),
        cancel: vi.fn(),
      }));
      renderWithProviders(<ConnectKloster onConnected={onConnected} />);
      await userEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(/^Your email is not confirmed/);
    });

    it("are not needed for a code from an email", async () => {
      mocks.listKlosterWays.mockRejectedValue({ code: "provider_unavailable", message: "raw" });
      renderWithProviders(<ConnectKloster onConnected={onConnected} />);
      await waitFor(() => expect(mocks.listKlosterWays).toHaveBeenCalled());
      expect(screen.queryByRole("button", { name: /^Continue/ })).toBeNull();
      expect(screen.getByText(/^No key is needed/)).toBeInTheDocument();
    });
  });

  it("adds the credits of the plan and of packs", async () => {
    mocks.getKlosterAccount.mockResolvedValue(account(30_000, 14_500_900, 9_500_900));
    choose("b/dear");
    renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText("1x · 14,500 credits left")).toBeInTheDocument();
  });

  it("names a single credit", async () => {
    mocks.getKlosterAccount.mockResolvedValue(account(0, 1_000, 1_000));
    choose("b/dear");
    renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText(/· 1 credit left/)).toHaveTextContent(
      "1x · 1 credit left This may not be enough for a task.",
    );
  });

  it("counts free credits only for the cheap models", async () => {
    choose("a/cheap");
    const { unmount } = renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText("0.03x · 230 credits left")).toBeInTheDocument();
    unmount();

    choose("b/dear");
    renderWithProviders(<KlosterCost busy={false} />);
    expect(await screen.findByText(/· 0 credits left/)).toHaveTextContent(
      "1x · 0 credits left This may not be enough for a task.",
    );
  });

  it("asks for the balance again after a task and stays away from other services", async () => {
    choose("a/cheap");
    const { rerender } = renderWithProviders(<KlosterCost busy />);
    await screen.findByText(/230 credits left/);
    mocks.getKlosterAccount.mockResolvedValue(account(210_000, 0));
    rerender(<KlosterCost busy={false} />);
    expect(await screen.findByText(/210 credits left/)).toBeInTheDocument();

    mocks.getKlosterAccount.mockClear();
    useUIStore
      .getState()
      .setSelectedModel({ provider: "openai", model: "a/cheap", displayName: "x" });
    await waitFor(() => expect(screen.queryByText(/left/)).toBeNull());
    expect(mocks.getKlosterAccount).not.toHaveBeenCalled();
  });

  describe("plans", () => {
    const paying = { ...account(0, 0), payments: true };

    beforeEach(() => {
      mocks.getKlosterAccount.mockResolvedValue(paying);
      mocks.buyFromKloster.mockResolvedValue(undefined);
      mocks.openKlosterPortal.mockResolvedValue(undefined);
      mocks.getKlosterOffers.mockResolvedValue({
        plans: [
          { id: "free", name: "Free", price: 0, credits: 0 },
          { id: "start", name: "Start", price: 5_000_000, credits: 3_000_000 },
        ],
        pack: { price: 17_000_000, credits: 10_000 },
      });
    });

    it("are not offered by a server that sells nothing", async () => {
      mocks.getKlosterAccount.mockResolvedValue(account(0, 0));
      renderWithProviders(<KlosterPlans />);
      await waitFor(() => expect(mocks.getKlosterAccount).toHaveBeenCalled());
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("open the browser and tell when the money has come", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      try {
        renderWithProviders(<KlosterPlans />);
        await user.click(await screen.findByRole("button", { name: "Plans and credits" }));
        expect(await screen.findByText("Start · $5.00 a month")).toBeInTheDocument();
        expect(screen.getByText(/^3,000 credits for models every month/)).toBeInTheDocument();
        expect(screen.queryByText(/^Free/)).toBeNull();
        expect(screen.queryByRole("button", { name: "Manage plan and receipts" })).toBeNull();

        await user.click(screen.getByRole("button", { name: "Buy: 10,000 credits" }));
        expect(mocks.buyFromKloster).toHaveBeenCalledWith("pack");
        expect(await screen.findByText(/Finish paying in the browser/)).toBeInTheDocument();

        mocks.getKlosterAccount.mockResolvedValue({
          ...paying,
          credits: { free: 0, paid: 10_000_000, pack: 10_000_000 },
        });
        await vi.advanceTimersByTimeAsync(6_000);
        expect(await screen.findByText(/Payment received/)).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it("show the plan that is paid and lead to its page", async () => {
      const subscription = {
        plan: "start",
        status: "active",
        ends: false,
        nextPayment: "2027-01-25T10:00:00Z",
      };
      mocks.getKlosterAccount.mockResolvedValue({ ...paying, plan: "start", subscription });
      const { unmount } = renderWithProviders(<KlosterPlans />);
      expect(await screen.findByText(/^Start plan\. Next payment on .*2027/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Plans and credits" }));
      expect(await screen.findByRole("button", { name: /^Buy: 10,000/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Buy: Start" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Manage plan and receipts" }));
      expect(mocks.openKlosterPortal).toHaveBeenCalled();
      unmount();

      mocks.getKlosterAccount.mockResolvedValue({
        ...paying,
        subscription: { ...subscription, status: "on_hold" },
      });
      renderWithProviders(<KlosterPlans />);
      expect(await screen.findByText(/did not go through/)).toBeInTheDocument();
    });

    it("say why the page did not open", async () => {
      mocks.buyFromKloster.mockRejectedValue({ code: "kloster_payment_failed", message: "raw" });
      renderWithProviders(<KlosterPlans />);
      await userEvent.click(await screen.findByRole("button", { name: "Plans and credits" }));
      await userEvent.click(await screen.findByRole("button", { name: "Buy: Start" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("The payment page did not open.");
      expect(screen.queryByText(/Finish paying/)).toBeNull();
    });
  });

  describe("deleting the account", () => {
    const onDeleted = vi.fn();
    const openPanel = async () => {
      renderWithProviders(<KlosterDelete onDeleted={onDeleted} />);
      await userEvent.click(await screen.findByRole("button", { name: "Delete account" }));
    };

    beforeEach(() => {
      mocks.deleteKlosterAccount.mockResolvedValue(undefined);
      mocks.getKlosterAccount.mockResolvedValue(account(30_000, 14_500_900, 9_500_900));
    });

    it("says what is lost and waits for the email", async () => {
      await openPanel();
      expect(screen.getByText(/^You will lose 14,500 credits\./)).toBeInTheDocument();
      const button = screen.getByRole("button", { name: "Delete for good" });
      const field = screen.getByLabelText("To confirm, type ali@example.com");
      await userEvent.type(field, "vali@example.com{Enter}");
      expect(button).toBeDisabled();
      expect(mocks.deleteKlosterAccount).not.toHaveBeenCalled();

      await userEvent.clear(field);
      await userEvent.type(field, " Ali@example.com ");
      await userEvent.click(button);
      await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
      expect(mocks.deleteKlosterAccount).toHaveBeenCalledOnce();
    });

    it("sends the person to the plan first while it takes money", async () => {
      const subscription = { plan: "start", status: "active", ends: false, nextPayment: null };
      mocks.getKlosterAccount.mockResolvedValue({ ...account(0, 0), subscription });
      await openPanel();
      expect(screen.getByText(/^End your plan first/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Delete for good" })).toBeNull();
    });

    it("keeps the account and says why when the server refuses", async () => {
      mocks.deleteKlosterAccount.mockRejectedValue({ code: "kloster_plan_running", message: "x" });
      await openPanel();
      await userEvent.type(screen.getByRole("textbox"), "ali@example.com{Enter}");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "End your plan first, then delete the account.",
      );
      expect(onDeleted).not.toHaveBeenCalled();
    });
  });

  it("rounds spent credits up and balances down", () => {
    expect(creditCost(9_100)).toBe(10);
    expect(creditCost(0)).toBe(0);
    expect(creditBalance(229_999)).toBe(229);
    expect(formatPrice(17_000_000)).toBe("$17.00");
  });

  it("shows how fast a model spends instead of a price", () => {
    const rates = [1, 9_100, 18_463, 25_900, 92_500, 369_250, 738_500, 1_846_250, 5_697_000];
    expect(rates.map(formatRate)).toEqual([
      "0.01x",
      "0.03x",
      "0.05x",
      "0.07x",
      "0.25x",
      "1x",
      "2x",
      "5x",
      "16x",
    ]);
    useUIStore.getState().setLanguage("ru");
    expect(formatRate(92_500)).toBe("0,25x");
  });

  it("starts with a model that free credits work for", () => {
    const models = ["deepseek/deepseek-v3.2", "deepseek/deepseek-v4.1-flash", "z/other"].map((id) =>
      model(id, 1, true),
    );
    expect(suggestModel("kloster", models)?.id).toBe("deepseek/deepseek-v4.1-flash");
  });
});
