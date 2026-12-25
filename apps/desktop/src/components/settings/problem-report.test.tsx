import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProblemReport } from "@/components/settings/problem-report";
import type { Problem } from "@/services/problems";

const mocks = vi.hoisted(() => ({ getProblemReport: vi.fn(), clearProblems: vi.fn() }));
vi.mock("@/services/problems", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/problems")>()),
  ...mocks,
}));

const problem: Problem = {
  lastAt: Date.UTC(2026, 11, 23, 9, 5),
  count: 1,
  version: "0.1.0",
  kind: "command",
  place: "list_chats",
  code: "database_error",
};
const report = (problems: Problem[]) => ({
  version: "0.1.0",
  system: "Windows 11",
  architecture: "x86_64",
  package: "nsis",
  webView: null,
  problems,
});

describe("ProblemReport", () => {
  beforeEach(() => {
    mocks.getProblemReport.mockReset().mockResolvedValue(report([problem]));
    mocks.clearProblems.mockReset().mockResolvedValue(undefined);
  });

  it("copies exactly what the person sees and wrote, and only on a click", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    render(<ProblemReport />);

    const facts = screen.getByRole("region", { name: "This is copied with your text" });
    await vi.waitFor(() => expect(facts).toHaveTextContent("list_chats"));
    await user.type(screen.getByLabelText("What happened?"), "It froze.");
    expect(write).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Copy the report" }));
    expect(write).toHaveBeenCalledExactlyOnceWith(`It froze.\n\n${facts.textContent}`);
    expect(await screen.findByRole("status")).toHaveTextContent(/klosteraistudio@gmail\.com/);
    expect(screen.getByRole("link", { name: "klosteraistudio@gmail.com" })).toHaveAttribute(
      "href",
      "mailto:klosteraistudio@gmail.com",
    );
    expect(screen.getByRole("link", { name: "Write an email" }).getAttribute("href")).toContain(
      "mailto:klosteraistudio@gmail.com?subject=",
    );
  });

  it("says how to go on when copying fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Not allowed"));
    render(<ProblemReport />);
    const copy = screen.getByRole("button", { name: "Copy the report" });
    await vi.waitFor(() => expect(copy).toBeEnabled());
    await user.click(copy);
    expect(await screen.findByText(/copy it yourself/)).toBeVisible();
  });

  it("clears the list on request", async () => {
    const user = userEvent.setup();
    render(<ProblemReport />);
    const clear = await screen.findByRole("button", { name: "Clear the list" });
    mocks.getProblemReport.mockResolvedValue(report([]));
    await user.click(clear);

    expect(await screen.findByText(/No problems in the last 30 days/)).toBeVisible();
    expect(mocks.clearProblems).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Clear the list" })).not.toBeInTheDocument();
  });
});
