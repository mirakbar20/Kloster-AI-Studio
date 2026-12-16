import { MessageSquareText, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { ChatShell } from "@/types/project";

interface ChatShellListProps {
  chats: ChatShell[];
  activeChatId: string | null;
  onSelect: (chat: ChatShell) => void;
  onDelete: (chat: ChatShell) => void;
}

export function ChatShellList({ chats, activeChatId, onSelect, onDelete }: ChatShellListProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  return (
    <ul className="space-y-1" aria-label="Project chats">
      {chats.map((chat) => {
        const active = chat.id === activeChatId;
        const confirming = chat.id === confirmingId;

        return (
          <li key={chat.id} className="rounded-md">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onSelect(chat)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/50",
                  active
                    ? "bg-accent/10 text-foreground"
                    : "text-ink-muted hover:bg-white/[0.04] hover:text-foreground",
                )}
              >
                <MessageSquareText
                  className={cn("size-3.5 shrink-0", active ? "text-accent" : "text-ink-subtle")}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{chat.title}</span>
                  <span className="block truncate text-2xs text-ink-subtle">
                    {formatRelativeTime(chat.updatedAt)}
                  </span>
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete chat ${chat.title}`}
                title="Delete chat"
                onClick={() => setConfirmingId(confirming ? null : chat.id)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </div>

            {confirming ? (
              <div className="mb-1 ml-2 rounded-md border border-danger/20 bg-danger/[0.04] p-2">
                <p className="text-2xs leading-4 text-ink-muted">
                  Delete “{chat.title}” and its messages? This cannot be undone.
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      onDelete(chat);
                      setConfirmingId(null);
                    }}
                  >
                    Delete
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmingId(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
