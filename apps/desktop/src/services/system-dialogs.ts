import type { Language } from "@/i18n/language";
import { invokeDesktop } from "./tauri";

/** The host writes the texts of its own dialogs. When this fails, they stay in the last language. */
export async function setSystemDialogLanguage(language: Language): Promise<void> {
  try {
    await invokeDesktop<void>("set_interface_language", { language });
  } catch (error) {
    console.warn("The language of the system dialogs could not be changed.", error);
  }
}
