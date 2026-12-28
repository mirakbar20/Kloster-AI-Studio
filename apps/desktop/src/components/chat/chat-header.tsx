import { Download, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n";
import type { ChatShell } from "@/types/project";

interface ChatHeaderProps {
  chat: ChatShell;
  renaming: boolean;
  onRename: (title: string) => Promise<boolean>;
  onSave: () => void;
  onDelete: () => void;
}

export function ChatHeader({ chat, renaming, onRename, onSave, onDelete }: ChatHeaderProps) {
  const { chat: t, common } = useT();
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
          className="mx-auto flex max-w-3xl items-center gap-2 md:pr-8"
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
            aria-label={t.title}
            maxLength={120}
            autoFocus
            className="h-9 text-sm"
          />
          <Button type="submit" size="sm" disabled={!title.trim() || renaming}>
            {common.save}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMode("view")}>
            {common.cancel}
          </Button>
        </form>
      </header>
    );
  }

  return (
    <header className="shrink-0 px-4 pt-3 md:px-8">
      <div className="mx-auto flex max-w-3xl items-center gap-1 md:pr-8">
        <h1
          className="min-w-0 truncate text-lg font-semibold leading-7 text-foreground"
          title={chat.title}
        >
          {chat.title}
        </h1>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.rename}
          title={t.rename}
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
          aria-label={t.saveToFile}
          title={t.saveToFile}
          className="shrink-0"
          onClick={onSave}
        >
          <Download className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.remove}
          aria-expanded={mode === "delete"}
          title={t.remove}
          className="shrink-0"
          onClick={() => setMode(mode === "delete" ? "view" : "delete")}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>

      {mode === "delete" ? (
        <div
          role="group"
          aria-label={t.removeQuestion}
          className="mx-auto mt-2 flex max-w-3xl flex-wrap items-center gap-2 rounded-lg border border-danger/25 bg-danger/[0.05] px-3 py-2"
        >
          <p className="min-w-0 flex-1 basis-56 text-[0.8125rem] leading-5 text-ink-muted">
            {t.removeDetail}
          </p>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setMode("view");
              onDelete();
            }}
          >
            {t.remove}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMode("view")}>
            {t.keep}
          </Button>
        </div>
      ) : null}
    </header>
  );
}
