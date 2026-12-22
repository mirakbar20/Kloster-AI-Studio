import { Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatShell } from "@/types/project";

interface ChatHeaderProps {
  chat: ChatShell;
  renaming: boolean;
  onRename: (title: string) => Promise<boolean>;
  onDelete: () => void;
}

export function ChatHeader({ chat, renaming, onRename, onDelete }: ChatHeaderProps) {
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [title, setTitle] = useState(chat.title);

  const handleRename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (await onRename(title.trim())) {
      setMode("view");
    }
  };

  if (mode === "rename") {
    return (
      <header className="shrink-0 px-4 pt-3 md:px-8">
        <form
          onSubmit={(event) => void handleRename(event)}
          className="mx-auto flex max-w-3xl items-center gap-2"
        >
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                setMode("view");
              }
            }}
            aria-label="Chat title"
            maxLength={120}
            autoFocus
            className="h-8 text-sm"
          />
          <Button type="submit" size="sm" disabled={!title.trim() || renaming}>
            Save
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMode("view")}>
            Cancel
          </Button>
        </form>
      </header>
    );
  }

  return (
    <header className="shrink-0 px-4 pt-3 md:px-8">
      <div className="mx-auto flex max-w-3xl items-center gap-1">
        <h1 className="min-w-0 truncate text-sm font-medium text-foreground" title={chat.title}>
          {chat.title}
        </h1>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Rename chat"
          title="Rename chat"
          className="ml-1 shrink-0"
          onClick={() => {
            setTitle(chat.title);
            setMode("rename");
          }}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete chat"
          aria-expanded={mode === "delete"}
          title="Delete chat"
          className="shrink-0"
          onClick={() => setMode(mode === "delete" ? "view" : "delete")}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>

      {mode === "delete" ? (
        <div
          role="group"
          aria-label="Delete this chat?"
          className="mx-auto mt-2 flex max-w-3xl flex-wrap items-center gap-2 rounded-lg border border-danger/25 bg-danger/[0.05] px-3 py-2"
        >
          <p className="min-w-0 flex-1 basis-56 text-xs leading-5 text-ink-muted">
            Delete this chat and its messages? This cannot be undone.
          </p>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setMode("view");
              onDelete();
            }}
          >
            Delete chat
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMode("view")}>
            Keep chat
          </Button>
        </div>
      ) : null}
    </header>
  );
}
