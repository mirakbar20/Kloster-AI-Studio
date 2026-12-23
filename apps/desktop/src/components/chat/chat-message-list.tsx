import { FileText, Loader2, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Markdown } from "@/components/chat/markdown";
import { Button } from "@/components/ui/button";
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
  /** Asks the model to go on with an answer that stopped at its length limit. */
  onContinue: () => void;
  /** A run shown where it happened: after the messages that came before it. */
  run?: { createdAt: number; content: ReactNode } | null;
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
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-1 text-xs text-ink-muted"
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

function UserMessage({ message }: { message: ChatMessageRecord }) {
  return (
    <article aria-label="You" className="flex flex-col items-end">
      <div className="max-w-[85%] rounded-xl bg-white/[0.06] px-4 py-3">
        {message.content ? (
          <p className="whitespace-pre-wrap break-words text-[0.9375rem] leading-6 text-foreground">
            {message.content}
          </p>
        ) : (
          <p className="text-xs italic text-ink-subtle">Message with attachments only.</p>
        )}
        <AttachmentChips attachments={message.attachments} />
      </div>
      <p className="mt-1 px-1 text-xs text-ink-subtle">{formatRelativeTime(message.createdAt)}</p>
    </article>
  );
}

function AssistantMessage({
  message,
  latest,
  retrying,
  onRetry,
  onContinue,
}: {
  message: ChatMessageRecord;
  latest: boolean;
  retrying: boolean;
  onRetry: (message: ChatMessageRecord) => void;
  onContinue: () => void;
}) {
  const truncated = message.status === "truncated";
  const unfinished = message.status === "cancelled" || message.status === "error";

  return (
    <article aria-label={message.modelId ?? "Assistant"}>
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle">
        <span>{message.modelId ?? "Assistant"}</span>
        <span>{formatRelativeTime(message.createdAt)}</span>
        {truncated ? <span className="text-warning">Not finished</span> : null}
        {message.status === "cancelled" ? <span className="text-warning">Cancelled</span> : null}
        {message.status === "error" ? <span className="text-danger">Failed</span> : null}
      </p>

      {message.content ? (
        <Markdown content={message.content} className="mt-1.5" />
      ) : (
        <p className="mt-1.5 text-xs italic text-ink-subtle">No text was returned.</p>
      )}

      <AttachmentChips attachments={message.attachments} />

      {message.status === "error" && message.error ? (
        <p className="mt-2 rounded-md border border-danger/25 bg-danger/[0.05] px-3 py-2 text-xs leading-5 text-danger">
          {message.error}
        </p>
      ) : null}

      {truncated ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-xs leading-5 text-ink-muted">
            The model stopped here because the answer reached its length limit.
          </p>
          {latest ? (
            <Button variant="secondary" size="sm" onClick={onContinue} disabled={retrying}>
              Continue the answer
            </Button>
          ) : null}
        </div>
      ) : null}

      {unfinished && latest ? (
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
    </article>
  );
}

export function ChatMessageList({
  messages,
  streaming,
  retrying,
  onRetry,
  onContinue,
  run = null,
}: ChatMessageListProps) {
  const lastId = messages.at(-1)?.id;
  const runIndex = run
    ? messages.filter((message) => message.createdAt <= run.createdAt).length
    : messages.length;

  const renderMessage = (message: ChatMessageRecord) =>
    message.role === "assistant" ? (
      <AssistantMessage
        key={message.id}
        message={message}
        latest={streaming === null && message.id === lastId}
        retrying={retrying}
        onRetry={onRetry}
        onContinue={onContinue}
      />
    ) : (
      <UserMessage key={message.id} message={message} />
    );

  return (
    <div className="space-y-6">
      {messages.slice(0, runIndex).map(renderMessage)}
      {run?.content}
      {messages.slice(runIndex).map(renderMessage)}

      {streaming ? (
        <article aria-label={streaming.displayName || streaming.model} aria-live="polite">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle">
            <span>{streaming.displayName || streaming.model}</span>
            <span>Writing…</span>
          </p>
          {streaming.text ? (
            <Markdown content={streaming.text} className="mt-1.5" />
          ) : (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-subtle">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Waiting for the first words…
            </p>
          )}
        </article>
      ) : null}
    </div>
  );
}
