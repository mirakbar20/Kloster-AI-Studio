import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/app/app-shell";
import type { UpdateMode, UpdateProgress } from "@/services/updates";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  getUpdateInfo: vi.fn(),
  checkForUpdate: vi.fn(),
  installUpdate: vi.fn(),
}));

vi.mock("@/services/updates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/updates")>()),
  ...mocks,
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));

vi.mock("@/services/system-dialogs", () => ({ setSystemDialogLanguage: vi.fn() }));
vi.mock("@/services/projects", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/projects")>()),
  listProjects: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/services/ai", () => ({ listAiProviders: vi.fn().mockResolvedValue([]) }));

const next = { version: "0.2.0", notes: "Faster start.\nFixes." };

function open(mode: UpdateMode = "install") {
  mocks.getUpdateInfo.mockResolvedValue({ mode, currentVersion: "0.1.0" });
  useUIStore.setState({ setupDone: true });
  renderWithProviders(<AppShell />);
  return userEvent.setup();
}

function section() {
  return screen.findByRole("region", { name: "Updates" });
}

describe("updates", () => {
  beforeEach(() => {
    resetUIStoreForTests();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    mocks.getUpdateInfo.mockReset();
    mocks.checkForUpdate.mockReset().mockResolvedValue(next);
    mocks.installUpdate.mockReset();
  });

  it("shows a new version in the menu and leads to it", async () => {
    const user = open();

    await user.click(await screen.findByRole("button", { name: "Update to 0.2.0" }));

    const updates = await section();
    expect(within(updates).getByRole("heading", { name: "Updates" })).toHaveFocus();
    expect(within(updates).getByRole("heading", { name: "Version 0.2.0 is out" })).toBeVisible();
    expect(within(updates).getByText("You have version 0.1.0.")).toBeVisible();
    expect(within(updates).getByText(/Faster start\./)).toBeInTheDocument();
    expect(mocks.installUpdate).not.toHaveBeenCalled();
  });

  it("installs only on a click, and goes on while the person looks elsewhere", async () => {
    let report: (progress: UpdateProgress) => void = () => undefined;
    let fail: (error: unknown) => void = () => undefined;
    mocks.installUpdate.mockImplementation((_version, onProgress) => {
      report = onProgress;
      return new Promise((_resolve, reject) => {
        fail = reject;
      });
    });
    const user = open();
    await user.click(await screen.findByRole("button", { name: "Update to 0.2.0" }));
    await user.click(await screen.findByRole("button", { name: "Update and restart" }));
    expect(mocks.installUpdate).toHaveBeenCalledExactlyOnceWith("0.2.0", expect.any(Function));

    act(() => report({ percent: 42 }));
    expect(await screen.findByText("Downloading… 42%")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Home" }));
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await user.click(await screen.findByRole("button", { name: "Updates" }));
    expect(await screen.findByText("Downloading… 42%")).toBeVisible();
    expect(screen.getByRole("button", { name: "Update and restart" })).toBeDisabled();

    act(() => report({ percent: 100 }));
    expect(await screen.findByText("Installing…")).toBeVisible();

    act(() => fail({ code: "update_not_trusted", message: "Host text." }));
    expect(await within(await section()).findByRole("alert")).toHaveTextContent(
      /not signed by Kloster/,
    );
    expect(screen.getByRole("button", { name: "Update and restart" })).toBeEnabled();
  });

  it("asks nobody when the person turned the search off, except on request", async () => {
    useUIStore.setState({ lookForUpdates: false, view: "settings", settingsSection: "updates" });
    mocks.checkForUpdate.mockResolvedValue(null);
    const user = open();
    const updates = await section();

    expect(await within(updates).findByText("Not checked yet.")).toBeVisible();
    expect(mocks.checkForUpdate).not.toHaveBeenCalled();

    await user.click(within(updates).getByRole("button", { name: "Check now" }));
    expect(await within(updates).findByText("You have the newest version.")).toBeVisible();
    expect(mocks.checkForUpdate).toHaveBeenCalledOnce();
  });

  it("remembers the switch", async () => {
    useUIStore.setState({ view: "settings", settingsSection: "updates" });
    const user = open();

    await user.click(await screen.findByRole("switch", { name: "Look for new versions" }));

    expect(useUIStore.getState().lookForUpdates).toBe(false);
    expect(localStorage.getItem("kloster.ui.v1")).toContain('"lookForUpdates":false');
  });

  it("only tells about a system package", async () => {
    useUIStore.setState({ view: "settings", settingsSection: "updates" });
    open("announce");
    const updates = await section();

    expect(await within(updates).findByText(/Download the \.deb file/)).toHaveTextContent(
      "github.com/mirakbar20/Kloster-AI-Studio/releases/latest",
    );
    expect(within(updates).queryByRole("button", { name: "Update and restart" })).toBeNull();
  });

  it("says so when this copy cannot look, and does not try", async () => {
    useUIStore.setState({ view: "settings", settingsSection: "updates" });
    open("off");

    expect(await screen.findByText(/This copy cannot look for new versions/)).toBeVisible();
    expect(screen.queryByRole("switch", { name: "Look for new versions" })).toBeNull();
    expect(mocks.checkForUpdate).not.toHaveBeenCalled();
  });

  it("stays quiet in the menu when the check fails, and explains it in the settings", async () => {
    mocks.checkForUpdate.mockRejectedValue({ code: "update_check_failed", message: "Host text." });
    const user = open();
    await waitFor(() => expect(mocks.checkForUpdate).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /Update to/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Settings" }));
    await user.click(await screen.findByRole("button", { name: "Updates" }));

    expect(
      await within(await section()).findByText(/Could not look for a new version/),
    ).toBeVisible();
  });
});
