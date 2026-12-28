import { expect, it } from "vitest";
import { buildProviderMessages } from "@/services/provider-messages";
import type { ChatMessageRecord, MessageAttachment } from "@/types/message";

function message(
  id: string,
  over: Partial<ChatMessageRecord> = {},
  attachments: MessageAttachment[] = [],
): ChatMessageRecord {
  return {
    id,
    chatId: "chat",
    role: "user",
    content: id,
    provider: null,
    modelId: null,
    status: "complete",
    error: null,
    errorCode: null,
    attachments,
    createdAt: 1,
    updatedAt: 1,
    ...over,
  };
}

const picture = (name: string, size = 4): MessageAttachment => ({
  name,
  relativePath: name,
  content: "",
  size,
  truncated: false,
  image: { mediaType: "image/png", data: "a".repeat(size) },
});

it("sends files as text and pictures as pictures, without failed answers", () => {
  const file = { name: "a.ts", relativePath: "src/a.ts", content: "x", size: 1, truncated: true };
  expect(
    buildProviderMessages([
      message("Look", {}, [file, picture("b.png")]),
      message("broken", { role: "assistant", status: "error" }),
      message("Fine", { role: "assistant" }),
    ]),
  ).toEqual([
    {
      role: "user",
      content:
        'Look\n\n<attached_file path="src/a.ts" truncated="true">\nx\n</attached_file>\n\n<attached_image path="b.png" />',
      images: [{ mediaType: "image/png", data: "aaaa" }],
    },
    { role: "assistant", content: "Fine" },
  ]);
});

it("leaves the oldest pictures out when all together are too large, and says so", () => {
  const large = 9 * 1024 * 1024;
  const [old, recent] = buildProviderMessages([
    message("old", {}, [picture("old.png", large)]),
    message("new", {}, [picture("new.png", large)]),
  ]);
  expect(old).toEqual({
    role: "user",
    content: 'old\n\n<attached_image path="old.png" left_out="true" />',
  });
  expect(recent.images).toHaveLength(1);
});
