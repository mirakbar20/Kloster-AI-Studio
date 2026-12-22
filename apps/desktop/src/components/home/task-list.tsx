import type { WaitingTask } from "@/components/home/tasks";
import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/utils";
import type { ChatShell } from "@/types/project";

export function WaitingTasks({
  tasks,
  onOpen,
}: {
  tasks: WaitingTask[];
  onOpen: (chatId: string) => void;
}) {
  if (tasks.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="home-waiting">
      <h2 id="home-waiting" className="text-sm font-medium text-ink-muted">
        Waiting for you
      </h2>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {tasks.map(({ chat, reason }) => (
          <li key={chat.id} className="flex min-h-12 items-center gap-3 py-2">
            <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
              <p className="min-w-0 truncate text-sm text-foreground sm:flex-1">{chat.title}</p>
              <p className="shrink-0 text-xs text-ink-muted">{reason}</p>
            </div>
            <Button
              variant="decision"
              size="sm"
              aria-label={`Review ${chat.title}`}
              onClick={() => onOpen(chat.id)}
            >
              Review
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RecentTasks({
  chats,
  onOpen,
}: {
  chats: ChatShell[];
  onOpen: (chatId: string) => void;
}) {
  if (chats.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="home-recent">
      <h2 id="home-recent" className="text-sm font-medium text-ink-muted">
        Recent
      </h2>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {chats.map((chat) => (
          <li key={chat.id}>
            <button
              type="button"
              onClick={() => onOpen(chat.id)}
              className="flex min-h-12 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-offset-[-2px]"
            >
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">{chat.title}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink-subtle">
                {formatRelativeTime(chat.updatedAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
