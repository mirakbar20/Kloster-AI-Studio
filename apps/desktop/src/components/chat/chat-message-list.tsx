import { FileText, MessageSquareText, RotateCcw, Sparkles, UserRound } from "lucide-react";
import { useEffect, useRef } from "react";
import { Markdown } from "@/components/chat/markdown";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelativeTime } from "@/lib/utils";
import type { ChatMessageRecord, MessageAttachment } from "@/types/message";

export interface StreamingMessage {
  text: string;
  provider: string;
  model: string;
  displayName: string;
}

interface ChatMessageListProps {
  messages: ChatMessageRecord[];
  streaming: StreamingMessage | null;
  retrying: boolean;
  onRetry: (message: ChatMessageRecord) => void;
}

function AttachmentChips({ attachments }: { attachments: MessageAttachment[] }) {
  if (attachments.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {attachments.map((attachment) => (
        <span
          key={attachment.relativePath}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-1 text-2xs text-ink-muted"
          title={attachment.relativePath}
        >
          <FileText className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
          <span className="truncate">{attachment.relativePath}</span>
          {attachment.truncated ? <span className="text-warning">truncated</span> : null}
        </span>
      ))}
    </div>
  );
}

function MessageBlock({
  message,
  streaming,
  retrying,
  canRetry,
  onRetry,
}: {
  message: ChatMessageRecord;
  streaming: boolean;
  retrying: boolean;
  canRetry: boolean;
  onRetry: (message: ChatMessageRecord) => void;
}) {
  const assistant = message.role === "assistant";

  return (
    <article className="flex gap-3">
      <div
        className={
          assistant
            ? "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-accent/25 bg-accent/10"
            : "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-white/[0.04]"
        }
        aria-hidden="true"
      >
        {assistant ? (
          <Sparkles className="size-3.5 text-accent" />
        ) : (
          <UserRound className="size-3.5 text-ink-muted" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-foreground">
            {assistant ? (message.modelId ?? "Assistant") : "You"}
          </span>
          <span className="text-2xs text-ink-subtle">{formatRelativeTime(message.createdAt)}</span>
          {message.status === "cancelled" ? (
            <span className="text-2xs text-warning">Cancelled</span>
          ) : null}
          {message.status === "error" ? <span className="text-2xs text-danger">Failed</span> : null}
        </div>

        {message.content ? (
          assistant ? (
            <Markdown content={message.content} className="mt-1.5" />
          ) : (
            <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-7 text-ink">
              {message.content}
            </p>
          )
        ) : (
          <p className="mt-1.5 text-xs italic text-ink-subtle">
            {assistant ? "No text was returned." : "Message with attachments only."}
          </p>
        )}

        <AttachmentChips attachments={message.attachments} />

        {message.status === "error" && message.error ? (
          <p className="mt-2 rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs leading-5 text-danger">
            {message.error}
          </p>
        ) : null}

        {assistant && message.status !== "complete" && !streaming && canRetry ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => onRetry(message)}
            disabled={retrying}
          >
            <RotateCcw aria-hidden="true" />
            Retry
          </Button>
        ) : null}
      </div>
    </article>
  );
}

export function ChatMessageList({ messages, streaming, retrying, onRetry }: ChatMessageListProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, streaming?.text]);

  if (messages.length === 0 && !streaming) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon={MessageSquareText}
          title="Send a message to start"
          description="Ask about the project, reference a file, or request a focused change plan. Responses are saved locally with this chat."
        />
      </div>
    );
  }

  return (
    <div className="scrollbar-thin h-full overflow-y-auto px-4 py-4">
      <div className="space-y-6">
        {messages.map((message, index) => (
          <MessageBlock
            key={message.id}
            message={message}
            streaming={streaming !== null}
            retrying={retrying}
            canRetry={index === messages.length - 1}
            onRetry={onRetry}
          />
        ))}

        {streaming ? (
          <article className="flex gap-3" aria-live="polite">
            <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-accent/25 bg-accent/10">
              <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-foreground">
                  {streaming.displayName || streaming.model}
                </span>
                <span className="text-2xs text-accent">Streaming…</span>
              </div>
              {streaming.text ? (
                <Markdown content={streaming.text} className="mt-1.5" />
              ) : (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-subtle">
                  <span className="size-1.5 animate-pulse-soft rounded-full bg-accent" />
                  Waiting for the first token…
                </p>
              )}
            </div>
          </article>
        ) : null}

        <div ref={endRef} />
      </div>
    </div>
  );
}
