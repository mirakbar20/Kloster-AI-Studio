import { getMessages } from "@/i18n";

/** The words for a state the host reported. A state this version does not know is shown as it is. */
export function labelFor(labels: Record<string, string>, state: string | null | undefined): string {
  if (!state) {
    return getMessages().common.unknown;
  }

  return Object.hasOwn(labels, state) ? labels[state] : state;
}
