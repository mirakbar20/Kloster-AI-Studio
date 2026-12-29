import { readDocument, type TextDocument } from "./content";
import type { Language } from "./languages";

export interface Guide extends TextDocument {
  slug: string;
  updated: string;
  topic: "code" | "kloster";
}

const entries: Pick<Guide, "slug" | "updated" | "topic">[] = [
  { slug: "review-an-ai-change", updated: "2026-12-25", topic: "code" },
  { slug: "check-a-command", updated: "2026-12-25", topic: "code" },
  { slug: "open-an-unknown-repository", updated: "2026-12-25", topic: "code" },
  { slug: "keep-secrets-out-of-prompts", updated: "2026-12-23", topic: "code" },
  { slug: "write-a-task-for-an-agent", updated: "2026-12-23", topic: "code" },
  { slug: "free-ai-for-coding", updated: "2026-12-30", topic: "code" },
  { slug: "run-ai-coding-locally", updated: "2026-12-30", topic: "code" },
  { slug: "undo-ai-changes", updated: "2026-12-30", topic: "code" },
  { slug: "connect-an-ai-provider", updated: "2026-12-26", topic: "kloster" },
  { slug: "ask-edit-or-agent", updated: "2026-12-25", topic: "kloster" },
  { slug: "what-leaves-your-computer", updated: "2026-12-29", topic: "kloster" },
  { slug: "build-from-source", updated: "2026-12-25", topic: "kloster" },
];

export const guidesIn = (language: Language): Guide[] =>
  entries.map((entry) => ({ ...entry, ...readDocument(language, `guides/${entry.slug}`) }));

export const guidePath = (guide: Pick<Guide, "slug">) => `/guides/${guide.slug}/`;
