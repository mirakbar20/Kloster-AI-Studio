import { useId, type ReactNode } from "react";
import type { WaitingTask } from "@/components/home/tasks";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { formatRelativeTime } from "@/i18n/format";
import type { ChatShell } from "@/types/project";

function TaskSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-[0.9375rem] font-semibold leading-6 text-foreground">
        {title}
      </h2>
      <ul className="stagger mt-3 divide-y divide-line border-y border-line">{children}</ul>
    </section>
  );
}

export function WaitingTasks({
  tasks,
  onOpen,
}: {
  tasks: WaitingTask[];
  onOpen: (chatId: string) => void;
}) {
  const t = useT().home;

  if (tasks.length === 0) {
    return null;
  }

  return (
    <TaskSection title={t.waiting}>
      {tasks.map(({ chat, reason }) => (
        <li key={chat.id} className="flex min-h-[3.75rem] items-center gap-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground" title={chat.title}>
              {chat.title}
            </p>
            <p className="text-[0.8125rem] leading-5 text-ink-muted">
              {t.reasons[reason.kind](reason.count)}
            </p>
          </div>
          <Button
            variant="decision"
            aria-label={t.reviewTask(chat.title)}
            onClick={() => onOpen(chat.id)}
          >
            {t.review}
          </Button>
        </li>
      ))}
    </TaskSection>
  );
}

export function RecentTasks({
  chats,
  onOpen,
}: {
  chats: ChatShell[];
  onOpen: (chatId: string) => void;
}) {
  const t = useT().home;

  if (chats.length === 0) {
    return null;
  }

  return (
    <TaskSection title={t.recent}>
      {chats.map((chat) => (
        <li key={chat.id}>
          <button
            type="button"
            onClick={() => onOpen(chat.id)}
            title={chat.title}
            className="flex min-h-[3.25rem] w-full items-center gap-4 py-2 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-offset-[-2px]"
          >
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
              {chat.title}
            </span>
            <span className="shrink-0 text-[0.8125rem] tabular-nums text-ink-subtle">
              {formatRelativeTime(chat.updatedAt)}
            </span>
          </button>
        </li>
      ))}
    </TaskSection>
  );
}
