import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DurableAttentionBanner } from "@/components/durable/durable-attention-banner";
import type { DurableAttentionSummary } from "@/types/durable-agent";

const mocks = vi.hoisted(() => ({
  useDurableAttention: vi.fn(),
}));

vi.mock("@/hooks/use-durable-attention", () => ({
  useDurableAttention: mocks.useDurableAttention,
}));

function makeAttention(overrides: Partial<DurableAttentionSummary> = {}): DurableAttentionSummary {
  return {
    chatId: "chat-1",
    runId: "run-1",
    status: "awaiting_approval",
    pendingApprovals: 0,
    pendingExecutions: 0,
    unknownCount: 0,
    interrupted: false,
    updatedAt: 100,
    ...overrides,
  };
}

function mockAttention(rows: DurableAttentionSummary[] | undefined) {
  mocks.useDurableAttention.mockReturnValue({
    data: rows,
    isLoading: false,
    isError: false,
  });
}

describe("DurableAttentionBanner", () => {
  beforeEach(() => {
    mocks.useDurableAttention.mockReset();
  });

  it("renders nothing when there is no attention for the chat", () => {
    mockAttention([makeAttention({ chatId: "other-chat", pendingApprovals: 2 })]);

    const { container } = render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={() => {}} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("region", { name: "Agent attention" })).not.toBeInTheDocument();
  });

  it("renders nothing when the attention query has no data", () => {
    mockAttention(undefined);

    const { container } = render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={() => {}} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("renders pending approval counts and calls onReview from the approvals action", async () => {
    const user = userEvent.setup();
    const onReview = vi.fn();
    mockAttention([
      makeAttention({
        status: "awaiting_approval",
        pendingApprovals: 2,
        pendingExecutions: 1,
      }),
    ]);

    render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={onReview} />,
    );

    const banner = screen.getByRole("region", { name: "Agent attention" });
    const status = within(banner).getByRole("status");
    expect(status).toHaveTextContent("Awaiting approval");
    expect(within(status).getByText("2 approvals pending")).toBeInTheDocument();
    expect(within(status).getByText("1 operation pending or active")).toBeInTheDocument();

    await user.click(within(banner).getByRole("button", { name: "Review approvals" }));
    expect(onReview).toHaveBeenCalledTimes(1);
  });

  it("aggregates attention rows for the same chat and labels operation/unknown status", async () => {
    const user = userEvent.setup();
    const onReview = vi.fn();
    mockAttention([
      makeAttention({
        runId: "run-1",
        status: "awaiting_operation_results",
        pendingExecutions: 2,
        unknownCount: 1,
      }),
      makeAttention({
        runId: "run-2",
        status: "awaiting_operation_results",
        pendingExecutions: 1,
        unknownCount: 2,
      }),
      makeAttention({
        runId: "run-3",
        chatId: "other-chat",
        status: "awaiting_approval",
        pendingApprovals: 5,
      }),
    ]);

    render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={onReview} />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Awaiting operation results");
    expect(within(status).getByText("3 operations pending or active")).toBeInTheDocument();
    expect(within(status).getByText("3 unresolved/unknown")).toBeInTheDocument();
    expect(within(status).queryByText(/approvals pending/)).not.toBeInTheDocument();
    expect(screen.queryByText("5 approvals pending")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Review workflow" }));
    expect(onReview).toHaveBeenCalledTimes(1);
  });

  it("reports interrupted and unresolved unknown attention", () => {
    mockAttention([
      makeAttention({
        status: "interrupted",
        interrupted: true,
        unknownCount: 1,
      }),
    ]);

    render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={() => {}} />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Interrupted");
    expect(within(status).getByText("1 unresolved/unknown")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review workflow" })).toBeInTheDocument();
  });

  it("uses unresolved unknown status text for a terminal run with unresolved items", () => {
    mockAttention([
      makeAttention({
        status: "completed",
        unknownCount: 1,
      }),
    ]);

    render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={() => {}} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Unresolved unknown outcome");
  });

  it("ignores active rows with no pending or unresolved attention", () => {
    mockAttention([
      makeAttention({
        status: "executing_model",
        pendingApprovals: 0,
        pendingExecutions: 0,
        unknownCount: 0,
      }),
    ]);

    const { container } = render(
      <DurableAttentionBanner projectId="project-1" chatId="chat-1" onReview={() => {}} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
