const sources = import.meta.glob<string>("./guides/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

export interface Guide {
  slug: string;
  title: string;
  description: string;
  updated: string;
  topic: "Work with AI on code" | "Use Kloster";
  body: string;
}

const entries: Omit<Guide, "body">[] = [
  {
    slug: "review-an-ai-change",
    title: "Review a code change that an AI wrote",
    description:
      "An order to read in, five things to check, and when to throw the change away and start again.",
    updated: "2026-12-23",
    topic: "Work with AI on code",
  },
  {
    slug: "check-a-command",
    title: "Check a command before an AI runs it",
    description:
      "How to read a proposed terminal command, spot a program inside a program, and find hidden characters.",
    updated: "2026-12-23",
    topic: "Work with AI on code",
  },
  {
    slug: "open-an-unknown-repository",
    title: "Open a repository that you do not trust",
    description:
      "What a cloned project can run on your computer, how its text can steer an AI assistant, and a safe first look.",
    updated: "2026-12-23",
    topic: "Work with AI on code",
  },
  {
    slug: "keep-secrets-out-of-prompts",
    title: "Keep passwords and keys out of AI prompts",
    description:
      "Where secrets slip into a prompt, how to set up a project so they do not, and what to do if one got out.",
    updated: "2026-12-23",
    topic: "Work with AI on code",
  },
  {
    slug: "write-a-task-for-an-agent",
    title: "Write a task that an AI agent can finish",
    description:
      "Four facts that every task needs, how small a task should be, and when to start over.",
    updated: "2026-12-23",
    topic: "Work with AI on code",
  },
  {
    slug: "build-from-source",
    title: "Build Kloster AI Studio from source",
    description:
      "The tools you need on Windows, Linux, and macOS, the four commands, and fixes for common problems.",
    updated: "2026-12-23",
    topic: "Use Kloster",
  },
  {
    slug: "connect-an-ai-provider",
    title: "Connect your own AI provider",
    description: "Add a key for OpenAI, Anthropic, or Gemini, or use a model on your own computer.",
    updated: "2026-12-23",
    topic: "Use Kloster",
  },
  {
    slug: "ask-edit-or-agent",
    title: "Choose between Ask, Edit, and Agent",
    description: "What the model can see and propose in each mode, and which one fits your task.",
    updated: "2026-12-23",
    topic: "Use Kloster",
  },
  {
    slug: "what-leaves-your-computer",
    title: "See what leaves your computer",
    description:
      "Which data Kloster keeps on your computer, what it sends to your AI provider, and how to delete it.",
    updated: "2026-12-23",
    topic: "Use Kloster",
  },
];

export const guides: Guide[] = entries.map((entry) => {
  const body = sources[`./guides/${entry.slug}.md`];

  if (!body) {
    throw new Error(`The guide ${entry.slug} has no text.`);
  }

  return { ...entry, body };
});

export const guidePath = (guide: Pick<Guide, "slug">) => `/guides/${guide.slug}/`;
