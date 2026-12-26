import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChatMessageList } from "@/components/chat/chat-message-list";
import type { ChatMessageRecord } from "@/types/message";

function makeMessage(overrides: Partial<ChatMessageRecord>): ChatMessageRecord {
  return {
    id: "message-1",
    chatId: "chat-1",
    role: "user",
    content: "",
    provider: null,
    modelId: null,
    status: "complete",
    error: null,
    errorCode: null,
    attachments: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe("ChatMessageList", () => {
  it("shows the helper at work until the first words come", () => {
    const list = (text: string) => (
      <ChatMessageList
        messages={[]}
        streaming={{ text, provider: "openai", model: "m", displayName: "Model" }}
        retrying={false}
        onRetry={vi.fn()}
        onContinue={vi.fn()}
      />
    );
    const { container, rerender } = render(list(""));
    expect(screen.getByText(/waiting/i)).toBeInTheDocument();
    expect(container.querySelector('[data-mood="working"]')).not.toBeNull();

    rerender(list("First words"));
    expect(container.querySelector("[data-mood]")).toBeNull();
    expect(screen.getByText("First words").parentElement).toHaveClass("answer-stream");
  });

  it("shows a run between the task that started it and the answer that followed", () => {
    const { container } = render(
      <ChatMessageList
        messages={[
          makeMessage({ id: "a", content: "Task", createdAt: 10 }),
          makeMessage({ id: "b", role: "assistant", content: "Answer", createdAt: 30 }),
        ]}
        streaming={null}
        retrying={false}
        onRetry={vi.fn()}
        onContinue={vi.fn()}
        run={{ createdAt: 20, content: <p>Run block</p> }}
      />,
    );

    const text = container.textContent ?? "";
    expect(text.indexOf("Task")).toBeLessThan(text.indexOf("Run block"));
    expect(text.indexOf("Run block")).toBeLessThan(text.indexOf("Answer"));
  });

  it("offers another try only on the latest answer that did not finish", () => {
    const failed = { role: "assistant", status: "error", error: "Provider failed" } as const;

    render(
      <ChatMessageList
        messages={[
          makeMessage({ id: "a", ...failed, createdAt: 1 }),
          makeMessage({ id: "b", ...failed, createdAt: 2 }),
        ]}
        streaming={null}
        retrying={false}
        onRetry={vi.fn()}
        onContinue={vi.fn()}
      />,
    );

    expect(screen.getAllByText("Provider failed")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
  });

  it("offers to continue only the latest answer that hit its length limit", async () => {
    const onContinue = vi.fn();
    const truncated = { role: "assistant", status: "truncated", content: "Half" } as const;

    render(
      <ChatMessageList
        messages={[
          makeMessage({ id: "a", ...truncated, createdAt: 1 }),
          makeMessage({ id: "b", ...truncated, createdAt: 2 }),
        ]}
        streaming={null}
        retrying={false}
        onRetry={vi.fn()}
        onContinue={onContinue}
      />,
    );

    expect(screen.getAllByText(/reached its length limit/)).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continue the answer" }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
