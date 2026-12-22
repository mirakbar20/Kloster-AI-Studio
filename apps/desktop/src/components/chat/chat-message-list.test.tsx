import { render, screen } from "@testing-library/react";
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
    attachments: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe("ChatMessageList", () => {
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
        run={{ createdAt: 20, content: <p>Run block</p> }}
      />,
    );

    const text = container.textContent ?? "";
    expect(text.indexOf("Task")).toBeLessThan(text.indexOf("Run block"));
    expect(text.indexOf("Run block")).toBeLessThan(text.indexOf("Answer"));
  });

  it("offers Retry only on the latest answer that did not finish", () => {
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
      />,
    );

    expect(screen.getAllByText("Provider failed")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(1);
  });
});
