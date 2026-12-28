import type { ChatImage } from "@kloster/ai-protocol";

export const IMAGE_FILE = /\.(png|jpe?g|webp)$/i;
const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export function imageUrl({ mediaType, data }: ChatImage): string {
  return `data:${mediaType};base64,${data}`;
}

/** A picture from the clipboard, for example a screenshot. The native host checks its bytes. */
export function pastedImage(clipboard: DataTransfer): File | null {
  // Programs such as Word copy a picture of the text next to the text itself.
  if (clipboard.types.includes("text/plain")) {
    return null;
  }

  return [...clipboard.files].find((file) => IMAGE_TYPE.test(file.type)) ?? null;
}

export async function readImage(file: Blob): Promise<ChatImage> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("The picture could not be read."));
    reader.readAsDataURL(file);
  });
  return { mediaType: file.type, data: url.slice(url.indexOf(",") + 1) };
}
