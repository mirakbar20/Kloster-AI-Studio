import { Loader2, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { attentionNeedsDecision } from "@/components/durable/workflow-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useChats } from "@/hooks/use-chats";
import { useDurableAttention } from "@/hooks/use-durable-attention";
import { useMessageSearch } from "@/hooks/use-messages";
import { useWorkPlaces } from "@/hooks/use-running-work";
import { useT } from "@/i18n";
import { formatRelativeTime } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

/** The project's tasks, newest first, with a search over their names and messages. */
export function SidebarTasks({ projectId }: { projectId: string | null }) {
  const t = useT().shell;
  const activeChatId = useUIStore((state) => state.activeChatId);
  const view = useUIStore((state) => state.view);
  const setActiveChatId = useUIStore((state) => state.setActiveChatId);
  const setView = useUIStore((state) => state.setView);
  const workPlaces = useWorkPlaces();
  const chats = useChats(projectId);
  const attention = useDurableAttention(projectId);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const titleQuery = query.trim().toLowerCase();
  const messageQuery = useDeferredValue(query).trim();
  const messageSearch = useMessageSearch(projectId, messageQuery.length >= 2 ? messageQuery : null);
  const hits = messageSearch.data ?? [];
  const visibleChats = (chats.data ?? []).filter((chat) =>
    chat.title.toLowerCase().includes(titleQuery),
  );
  const waitingChats = new Set(
    (attention.data ?? []).filter(attentionNeedsDecision).map((row) => row.chatId),
  );

  const openChat = (chatId: string) => {
    setActiveChatId(chatId);
    setView("chat");
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };

  return (
    <>
      <div className="flex min-h-7 items-center justify-between gap-2 pl-3">
        <h2 className="text-[0.8125rem] font-medium text-ink-subtle">{t.recentTasks}</h2>
        {projectId ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={searchOpen ? t.closeSearch : t.searchTasks}
            aria-expanded={searchOpen}
            title={searchOpen ? t.closeSearch : t.searchTasks}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          >
            {searchOpen ? <X aria-hidden="true" /> : <Search aria-hidden="true" />}
          </Button>
        ) : null}
      </div>

      {searchOpen ? (
        <Input
          type="search"
          value={query}
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              closeSearch();
            }
          }}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
          className="mt-1 h-9 text-[0.8125rem]"
        />
      ) : null}

      <div className="scrollbar-thin mt-1 min-h-0 flex-1 overflow-y-auto">
        {!projectId ? (
          <p className="px-3 py-1 text-[0.8125rem] leading-5 text-ink-subtle">
            {t.noTasksWithoutProject}
          </p>
        ) : null}

        {projectId && chats.isPending ? (
          <p className="px-3 py-1 text-[0.8125rem] leading-5 text-ink-subtle">{t.loadingTasks}</p>
        ) : null}

        {projectId && chats.isError ? (
          <p className="px-3 py-1 text-[0.8125rem] leading-5 text-danger" role="alert">
            {t.tasksFailed}
          </p>
        ) : null}

        {projectId && chats.data && visibleChats.length === 0 && hits.length === 0 ? (
          <p className="px-3 py-1 text-[0.8125rem] leading-5 text-ink-subtle">
            {titleQuery ? t.nothingFound : t.noTasksInProject}
          </p>
        ) : null}

        {projectId && visibleChats.length > 0 ? (
          <ul className="stagger space-y-0.5" aria-label={t.recentTasks}>
            {visibleChats.map((chat) => {
              const active = view === "chat" && chat.id === activeChatId;

              return (
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => openChat(chat.id)}
                    aria-current={active ? "page" : undefined}
                    title={chat.title}
                    className={cn(
                      "flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-[0.8125rem] transition-colors focus-visible:outline-offset-[-2px]",
                      active
                        ? "bg-white/[0.07] text-foreground"
                        : "text-ink-muted hover:bg-white/[0.035] hover:text-foreground",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{chat.title}</span>
                    {workPlaces.some((place) => place.chatId === chat.id) ? (
                      <Loader2
                        className="size-3.5 shrink-0 animate-spin text-ink-subtle"
                        role="img"
                        aria-label={t.working}
                      />
                    ) : waitingChats.has(chat.id) ? (
                      <>
                        <span className="sr-only">{t.waitingForYou}</span>
                        <span
                          className="size-2 shrink-0 animate-pop rounded-full bg-accent"
                          aria-hidden="true"
                        />
                      </>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}

        {projectId &&
        messageQuery.length >= 2 &&
        (messageSearch.isPending || messageSearch.isError || hits.length > 0) ? (
          <div className="mt-4">
            <h3 className="px-3 text-[0.8125rem] font-medium text-ink-subtle">{t.messages}</h3>
            {messageSearch.isPending ? (
              <p className="px-3 py-1 text-[0.8125rem] text-ink-subtle">{t.searching}</p>
            ) : null}
            {messageSearch.isError ? (
              <p className="px-3 py-1 text-[0.8125rem] text-danger" role="alert">
                {t.searchFailed}
              </p>
            ) : null}
            {hits.length > 0 ? (
              <ul className="mt-1 space-y-0.5" aria-label={t.foundMessages}>
                {hits.map((hit) => (
                  <li key={hit.messageId}>
                    <button
                      type="button"
                      onClick={() => openChat(hit.chatId)}
                      className="w-full rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-white/[0.035] focus-visible:outline-offset-[-2px]"
                    >
                      <span className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-ink-muted">{hit.chatTitle}</span>
                        <span className="shrink-0 text-ink-subtle">
                          {formatRelativeTime(hit.createdAt)}
                        </span>
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-4 text-ink-subtle">
                        {hit.snippet}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
