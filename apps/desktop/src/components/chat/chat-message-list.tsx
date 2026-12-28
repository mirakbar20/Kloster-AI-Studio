import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo-mark";
import { Markdown } from "@/components/chat/markdown";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { describeRecordedError } from "@/i18n/errors";
import { formatRelativeTime } from "@/i18n/format";
import { imageUrl } from "@/lib/images";
import { cn } from "@/lib/utils";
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
  const t = useT().chat;

  if (attachments.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {attachments.map((attachment) =>
        attachment.image ? (
          <img
            key={attachment.relativePath}
            src={imageUrl(attachment.image)}
            alt={attachment.relativePath}
            title={attachment.relativePath}
            className="max-h-60 max-w-full rounded-md border border-line object-contain"
          />
        ) : (
          <span
            key={attachment.relativePath}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-1 text-xs text-ink-muted"
            title={attachment.relativePath}
          >
            <FileText className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
            <span className="truncate">{attachment.relativePath}</span>
            {attachment.truncated ? <span className="text-warning">{t.partOfFile}</span> : null}
          </span>
        ),
      )}
    </div>
  );
}

function UserMessage({ message, latest }: { message: ChatMessageRecord; latest: boolean }) {
  const t = useT().chat;

  return (
    <article aria-label={t.you} className={cn("flex flex-col items-end", latest && "animate-rise")}>
      <div className="max-w-[85%] rounded-xl bg-white/[0.06] px-4 py-3">
        {message.content ? (
          <p className="whitespace-pre-wrap break-words font-read text-[0.9375rem] leading-6 tracking-normal text-foreground">
            {message.content}
          </p>
        ) : (
          <p className="text-sm text-ink-subtle">{t.attachmentsOnly}</p>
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
  const t = useT().chat;
  const truncated = message.status === "truncated";
  const unfinished = message.status === "cancelled" || message.status === "error";

  return (
    <article aria-label={message.modelId ?? t.model}>
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle">
        <span>{message.modelId ?? t.model}</span>
        <span>{formatRelativeTime(message.createdAt)}</span>
        {truncated ? <span className="text-warning">{t.notFinished}</span> : null}
        {message.status === "cancelled" ? <span className="text-warning">{t.stopped}</span> : null}
        {message.status === "error" ? <span className="text-danger">{t.failed}</span> : null}
      </p>

      {message.content ? (
        <Markdown content={message.content} className="mt-1.5" />
      ) : message.error ? null : (
        <p className="mt-1.5 text-sm text-ink-subtle">{t.noText}</p>
      )}

      <AttachmentChips attachments={message.attachments} />

      {message.status === "error" && message.error ? (
        <p
          className="mt-2 text-[0.8125rem] leading-5 text-danger"
          role={latest ? "alert" : undefined}
        >
          {describeRecordedError(message.errorCode, message.error)}
        </p>
      ) : null}

      {truncated ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-[0.8125rem] leading-5 text-ink-muted">{t.lengthLimit}</p>
          {latest ? (
            <Button variant="secondary" size="sm" onClick={onContinue} disabled={retrying}>
              {t.continueAnswer}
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
          {t.retry}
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
  const t = useT().chat;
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
      <UserMessage key={message.id} message={message} latest={message.id === lastId} />
    );

  return (
    <div className="space-y-6">
      {messages.slice(0, runIndex).map(renderMessage)}
      {run?.content}
      {messages.slice(runIndex).map(renderMessage)}

      {streaming ? (
        <article
          aria-label={streaming.displayName || streaming.model}
          aria-live="polite"
          className="animate-rise"
        >
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle">
            <span>{streaming.displayName || streaming.model}</span>
            <span>{t.writing}</span>
          </p>
          {streaming.text ? (
            <Markdown content={streaming.text} className="answer-stream mt-1.5" />
          ) : (
            <p className="mt-1.5 flex items-center gap-2.5 text-sm text-ink-muted">
              <LogoMark className="size-6" mood="working" />
              {t.waiting}
            </p>
          )}
        </article>
      ) : null}
    </div>
  );
}
