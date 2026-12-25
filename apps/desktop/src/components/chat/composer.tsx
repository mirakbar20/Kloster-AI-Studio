import { FileText, Loader2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ModeCards, ModeTabs } from "@/components/chat/mode-choice";
import { ModelSelector } from "@/components/chat/model-selector";
import { AutoPilotControl } from "@/components/chat/auto-pilot-control";
import { Button } from "@/components/ui/button";
import { FilePath } from "@/components/ui/file-path";
import { useAutoResizeTextarea } from "@/hooks/use-auto-resize-textarea";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { isSensitivePath } from "@/lib/sensitive-files";
import { cn } from "@/lib/utils";
import { pickProjectFile, readProjectAttachment } from "@/services/files";
import { useUIStore, type TaskDraft } from "@/stores/ui-store";

export type ComposerSubmission = TaskDraft;

const EMPTY: ComposerSubmission = { content: "", attachments: [] };

interface ComposerProps {
  /** Unsent text is kept under this name while the person looks at something else. */
  place: string;
  variant?: "hero" | "thread";
  autoFocus?: boolean;
  className?: string;
  projectId?: string | null;
  projectRootPath?: string | null;
  onSubmit?: (submission: ComposerSubmission) => Promise<void> | void;
  isGenerating?: boolean;
  stopLabel?: string;
  onStop?: () => void;
  disabled?: boolean;
  /** Replaces the default hint, for example to say why sending is off right now. */
  hint?: string;
  /** Text and files to start with. They are sent once, as soon as sending is possible. */
  initialDraft?: ComposerSubmission | null;
}

export function Composer({
  place,
  variant = "thread",
  autoFocus = false,
  className,
  projectId = null,
  projectRootPath = null,
  onSubmit,
  isGenerating = false,
  stopLabel,
  onStop,
  disabled = false,
  hint,
  initialDraft = null,
}: ComposerProps) {
  const t = useT();
  const kept = useUIStore((state) => state.drafts[place]);
  const saveDraft = useUIStore((state) => state.saveDraft);
  const [handedOver, setHandedOver] = useState(initialDraft);
  const draft = handedOver ?? kept ?? EMPTY;
  const { content: value, attachments } = draft;
  const placeRef = useRef(place);
  const sendDraftRef = useRef(initialDraft !== null);
  const [attaching, setAttaching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const inputId = useId();
  const textareaRef = useAutoResizeTextarea(value);
  const mode = useUIStore((state) => state.composerMode);
  const setMode = useUIStore((state) => state.setComposerMode);
  const openSettings = useUIStore((state) => state.openSettings);
  const selectedModel = useUIStore((state) => state.selectedModel);

  const canAttach = Boolean(projectId && onSubmit) && !isGenerating && !disabled;
  const canSend =
    Boolean(onSubmit) &&
    Boolean(projectId) &&
    !isGenerating &&
    !disabled &&
    !submitting &&
    selectedModel !== null &&
    (value.trim().length > 0 || attachments.length > 0);

  useEffect(() => {
    placeRef.current = place;
  }, [place]);

  const change = (next: ComposerSubmission) => {
    setHandedOver(null);
    saveDraft(placeRef.current, next.content || next.attachments.length > 0 ? next : null);
  };

  const submit = async () => {
    if (!canSend || !onSubmit) {
      return;
    }

    setSubmitting(true);
    setAttachmentError(null);

    try {
      await onSubmit({ content: value.trim(), attachments });
      setHandedOver(null);
      saveDraft(place, null);
    } catch {
      // The parent surface renders the actionable error. A new task may have become a chat meanwhile,
      // and the text has to stay where the person is.
      saveDraft(place, null);
      change(draft);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (canSend && sendDraftRef.current) {
      sendDraftRef.current = false;
      void submit();
    }
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && canSend) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const handleAttach = async () => {
    if (!projectId || !canAttach) {
      return;
    }

    setAttaching(true);
    setAttachmentError(null);

    try {
      const path = await pickProjectFile(t.composer.chooseFileTitle, projectRootPath ?? undefined);

      if (!path) {
        return;
      }

      if (isSensitivePath(path)) {
        setAttachmentError(t.composer.sensitiveFile);
        return;
      }

      const preview = await readProjectAttachment(projectId, path);

      if (preview.isBinary || preview.content === null) {
        setAttachmentError(t.composer.binaryFile);
        return;
      }

      if (attachments.some((attachment) => attachment.relativePath === preview.relativePath)) {
        setAttachmentError(t.composer.sameFile);
        return;
      }

      if (attachments.length >= 4) {
        setAttachmentError(t.composer.tooManyFiles);
        return;
      }

      // The person can go on writing while the file is read.
      const current = useUIStore.getState().drafts[place] ?? handedOver ?? EMPTY;
      setHandedOver(null);
      saveDraft(place, {
        content: current.content,
        attachments: [
          ...current.attachments,
          {
            name: preview.relativePath.split("/").at(-1) ?? preview.relativePath,
            relativePath: preview.relativePath,
            content: preview.content as string,
            size: preview.size,
            truncated: preview.isTruncated,
          },
        ],
      });
    } catch (attachError) {
      setAttachmentError(describeError(attachError));
    } finally {
      setAttaching(false);
    }
  };

  const blocker = !onSubmit
    ? t.composer.needsApp
    : !projectId
      ? t.composer.needsProject
      : selectedModel === null
        ? t.composer.needsModel
        : null;

  return (
    <div className={cn("mx-auto w-full max-w-3xl", className)}>
      <form
        aria-label={t.composer.form}
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void submit();
        }}
        className={cn(
          "overflow-hidden rounded-xl border border-line-strong bg-surface transition-[border-color,box-shadow] focus-within:border-ring/40 focus-within:ring-1 focus-within:ring-ring/15",
          variant === "thread" && "shadow-composer",
        )}
      >
        {attachments.length > 0 ? (
          <ul className="flex flex-wrap gap-2 px-3 pt-3">
            {attachments.map((attachment) => (
              <li
                key={attachment.relativePath}
                className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-white/[0.04] py-1 pl-2.5 pr-1 text-[0.8125rem] text-ink-muted"
              >
                <FileText className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                <FilePath path={attachment.relativePath} />
                {attachment.truncated ? (
                  <span className="shrink-0 text-warning">{t.composer.partOfFile}</span>
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    change({
                      content: value,
                      attachments: attachments.filter(
                        (candidate) => candidate.relativePath !== attachment.relativePath,
                      ),
                    })
                  }
                  aria-label={t.composer.removeFile(attachment.name)}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/[0.06] hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <label htmlFor={inputId} className="sr-only">
          {t.composer.taskText}
        </label>
        <textarea
          ref={textareaRef}
          id={inputId}
          rows={variant === "hero" ? 3 : 2}
          value={value}
          autoFocus={autoFocus}
          onChange={(event) => {
            sendDraftRef.current = false;
            change({ content: event.target.value, attachments });
          }}
          onKeyDown={handleKeyDown}
          placeholder={variant === "hero" ? t.composer.placeholder : t.composer.replyPlaceholder}
          className={cn(
            "scrollbar-thin block w-full resize-none border-0 bg-transparent px-4 text-[0.9375rem] leading-6 text-foreground placeholder:text-ink-subtle focus:outline-none",
            variant === "hero" ? "min-h-[104px] py-4" : "min-h-[72px] py-3",
          )}
        />

        <div className="space-y-3 px-3 pb-3">
          {variant === "hero" ? <ModeCards value={mode} onChange={setMode} /> : null}
          <div className="flex flex-wrap items-center gap-2">
            {variant === "thread" ? <ModeTabs value={mode} onChange={setMode} /> : null}
            <Button
              variant={variant === "hero" ? "secondary" : "ghost"}
              disabled={!canAttach || attaching}
              title={canAttach ? undefined : t.composer.addFileUnavailable}
              onClick={() => void handleAttach()}
              className="px-3"
            >
              {attaching ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {t.composer.addFile}
            </Button>
            <ModelSelector variant={variant === "hero" ? "secondary" : "ghost"} />
            <AutoPilotControl />
            {isGenerating ? (
              <Button type="button" className="ml-auto" onClick={onStop}>
                {stopLabel ?? t.composer.stopAnswer}
              </Button>
            ) : (
              <Button type="submit" variant="primary" className="ml-auto" disabled={!canSend}>
                {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                {t.composer.send}
              </Button>
            )}
          </div>
        </div>
      </form>

      {attachmentError ? (
        <p className="mt-2 px-1 text-[0.8125rem] leading-5 text-danger" role="alert">
          {attachmentError}
        </p>
      ) : null}

      <p className="mt-2 px-1 text-xs leading-5 text-ink-subtle">
        {hint ?? blocker ?? t.composer.enterHint}
        {onSubmit && projectId && selectedModel === null ? (
          <>
            {" "}
            <button
              type="button"
              onClick={() => openSettings("models")}
              className="rounded-sm text-foreground underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {t.composer.openSettings}
            </button>
          </>
        ) : null}
      </p>
    </div>
  );
}
