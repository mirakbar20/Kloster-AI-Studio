import type { ChatImage, ChatMessage } from "@kloster/ai-protocol";
import type { ChatMessageRecord } from "@/types/message";

/** What the native host takes in one request, in characters of Base64. */
const MAX_IMAGE_CHARS = 16 * 1024 * 1024;

/** The conversation as a model gets it: with the attached files and without failed answers. */
export function buildProviderMessages(messages: ChatMessageRecord[]): ChatMessage[] {
  let room = MAX_IMAGE_CHARS;
  const pictures = new Map<string, ChatImage[]>();

  // The newest pictures matter most, so they are the ones that stay.
  for (const { id, attachments } of [...messages].reverse()) {
    const images = attachments.flatMap(({ image }) => image ?? []);
    room -= images.reduce((total, { data }) => total + data.length, 0);
    if (room < 0) {
      break;
    }
    if (images.length > 0) {
      pictures.set(id, images);
    }
  }

  return messages
    .filter(
      (message) =>
        message.role === "user" ||
        ((message.status === "complete" || message.status === "truncated") &&
          message.content.trim().length > 0),
    )
    .map((message) => {
      const images = pictures.get(message.id);
      const blocks = message.attachments
        .map(({ relativePath, truncated, content, image }) => {
          if (image) {
            return `\n\n<attached_image path="${relativePath}"${images ? "" : ' left_out="true"'} />`;
          }
          const part = truncated ? ' truncated="true"' : "";
          return `\n\n<attached_file path="${relativePath}"${part}>\n${content}\n</attached_file>`;
        })
        .join("");

      return {
        role: message.role,
        content: `${message.content}${blocks}`,
        ...(images ? { images } : {}),
      };
    });
}
