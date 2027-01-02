import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HistoryProtection } from "@/components/settings/history-protection";

const mocks = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }));

vi.mock("@/services/history", () => ({
  getHistoryProtection: mocks.get,
  saveRecoveryFile: mocks.save,
}));

describe("HistoryProtection", () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.save.mockReset();
  });

  it("saves a recovery file for an encrypted history", async () => {
    mocks.get.mockResolvedValue("encrypted");
    mocks.save.mockResolvedValue(true);
    render(<HistoryProtection />);

    await userEvent.click(await screen.findByRole("button", { name: "Save recovery file" }));

    expect(mocks.save).toHaveBeenCalledOnce();
    expect(await screen.findByText("The recovery file is saved.")).toBeInTheDocument();
  });

  it("says so when the history is not encrypted and offers no file", async () => {
    mocks.get.mockResolvedValue("noPasswordStore");
    render(<HistoryProtection />);

    expect(await screen.findByText(/history is not encrypted/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
