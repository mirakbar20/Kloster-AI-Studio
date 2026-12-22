import { ArrowUp, FileText, Info, Loader2, Paperclip, Square, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ModelSelector } from "@/components/chat/model-selector";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useAutoResizeTextarea } from "@/hooks/use-auto-resize-textarea";
import { cn, shortcutLabel } from "@/lib/utils";
import { isSensitivePath } from "@/lib/sensitive-files";
import { WORKSPACE_MODES } from "@/lib/workspace-config";
import { pickProjectFile, readProjectAttachment } from "@/services/files";
import { toErrorMessage } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type { MessageAttachment } from "@/types/message";

export interface ComposerSubmission {
  content: string;
  attachments: MessageAttachment[];
}

interface ComposerProps {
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
  variant = "thread",
  autoFocus = false,
  className,
  projectId = null,
  projectRootPath = null,
  onSubmit,
  isGenerating = false,
  stopLabel = "Stop generation",
  onStop,
  disabled = false,
  hint,
  initialDraft = null,
}: ComposerProps) {
  const [value, setValue] = useState(initialDraft?.content ?? "");
  const [attachments, setAttachments] = useState<MessageAttachment[]>(
    initialDraft?.attachments ?? [],
  );
  const sendDraftRef = useRef(initialDraft !== null);
  const [attaching, setAttaching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const inputId = useId();
  const textareaRef = useAutoResizeTextarea(value);
  const mode = useUIStore((state) => state.composerMode);
  const setMode = useUIStore((state) => state.setComposerMode);
  const setView = useUIStore((state) => state.setView);
  const selectedModel = useUIStore((state) => state.selectedModel);

  const canAttach = Boolean(projectId && onSubmit) && !isGenerating && !disabled;
  const canSend =
    Boolean(onSubmit) &&
    Boolean(projectId) &&
    !isGenerating &&
    !disabled &&
    !submitting &&
    (mode === "ask" || mode === "agent" || mode === "edit") &&
    selectedModel !== null &&
    (value.trim().length > 0 || attachments.length > 0);

  const modeOptions = WORKSPACE_MODES.map((definition) => ({
    value: definition.id,
    label: definition.label,
    icon: definition.icon,
    hint: `${definition.summary} (${definition.permission})`,
  }));

  const submit = async () => {
    if (!canSend || !onSubmit) {
      return;
    }

    setSubmitting(true);
    setAttachmentError(null);

    try {
      await onSubmit({ content: value.trim(), attachments });
      setValue("");
      setAttachments([]);
    } catch {
      // The parent surface renders the actionable error.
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
      const path = await pickProjectFile(projectRootPath ?? undefined);

      if (!path) {
        return;
      }

      if (isSensitivePath(path)) {
        setAttachmentError("Sensitive files such as .env and private keys cannot be attached.");
        return;
      }

      const preview = await readProjectAttachment(projectId, path);

      if (preview.isBinary || preview.content === null) {
        setAttachmentError("Binary files cannot be attached as text.");
        return;
      }

      if (attachments.some((attachment) => attachment.relativePath === preview.relativePath)) {
        setAttachmentError("That file is already attached.");
        return;
      }

      if (attachments.length >= 4) {
        setAttachmentError("You can attach at most 4 project files.");
        return;
      }

      setAttachments((current) => [
        ...current,
        {
          name: preview.relativePath.split("/").at(-1) ?? preview.relativePath,
          relativePath: preview.relativePath,
          content: preview.content as string,
          size: preview.size,
          truncated: preview.isTruncated,
        },
      ]);
    } catch (attachError) {
      setAttachmentError(toErrorMessage(attachError));
    } finally {
      setAttaching(false);
    }
  };

  const sendTitle = !onSubmit
    ? "Sending works in the desktop app"
    : !projectId
      ? "Open a project first"
      : selectedModel === null
        ? "Select a connected model"
        : mode === "agent"
          ? `Run agent · stage changes (${shortcutLabel("Enter")})`
          : mode === "edit"
            ? `Stage edits (${shortcutLabel("Enter")})`
            : `Send message (${shortcutLabel("Enter")})`;

  const notice = !onSubmit
    ? "Sending works in the desktop app. This preview does not simulate conversations."
    : !projectId
      ? "Open a project to send messages."
      : selectedModel === null
        ? "Select a connected model to send. Configure providers in settings."
        : mode === "agent"
          ? "Agent mode plans and reads your project, stages proposed file changes, and waits for your approval. Nothing is written automatically."
          : mode === "edit"
            ? "Edit mode stages proposed file changes for review. Nothing is written until you accept the diff."
            : isGenerating
              ? "Generating… stop at any time. The response is saved locally when it finishes."
              : "Enter to send · Shift+Enter for newline. Attached files stay read-only and are validated in Rust.";

  return (
    <div className={cn("mx-auto w-full max-w-3xl", className)}>
      <form
        aria-label="Task composer"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void submit();
        }}
        className={cn(
          "relative overflow-hidden rounded-xl border bg-surface/80 shadow-composer backdrop-blur transition-[border-color,box-shadow] focus-within:border-ring/40 focus-within:ring-1 focus-within:ring-ring/15",
          variant === "hero" ? "border-line-strong" : "border-line",
        )}
      >
        {attachments.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2">
            {attachments.map((attachment) => (
              <span
                key={attachment.relativePath}
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-1 text-2xs text-ink-muted"
              >
                <FileText className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
                <span className="truncate" title={attachment.relativePath}>
                  {attachment.relativePath}
                </span>
                {attachment.truncated ? <span className="text-warning">truncated</span> : null}
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((current) =>
                      current.filter(
                        (candidate) => candidate.relativePath !== attachment.relativePath,
                      ),
                    )
                  }
                  aria-label={`Remove ${attachment.name}`}
                  className="rounded p-0.5 text-ink-subtle transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <label htmlFor={inputId} className="sr-only">
          Describe a task
        </label>
        <textarea
          ref={textareaRef}
          id={inputId}
          rows={2}
          value={value}
          autoFocus={autoFocus}
          onChange={(event) => {
            sendDraftRef.current = false;
            setValue(event.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Describe a task, ask about your code, or paste an error…"
          className="scrollbar-thin block min-h-[72px] w-full resize-none border-0 bg-transparent px-4 py-3.5 text-[0.9375rem] leading-6 text-foreground placeholder:text-ink-subtle focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-2.5 py-2">
          <SegmentedControl
            options={modeOptions}
            value={mode}
            onChange={setMode}
            ariaLabel="Working mode"
          />

          <div className="ml-auto flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Attach a project file"
              title={
                canAttach
                  ? "Attach a text file from this project"
                  : "Attaching files is not available right now"
              }
              disabled={!canAttach || attaching}
              onClick={() => {
                void handleAttach();
              }}
            >
              {attaching ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Paperclip className="size-3.5" aria-hidden="true" />
              )}
            </Button>

            <ModelSelector />

            {isGenerating ? (
              <Button
                type="button"
                size="icon"
                aria-label={stopLabel}
                title={stopLabel}
                onClick={onStop}
                className="ml-1 size-8 rounded-full"
              >
                <Square className="size-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                size="icon"
                aria-label="Send message"
                disabled={!canSend}
                title={sendTitle}
                className="ml-1 size-8 rounded-full"
              >
                {submitting ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowUp className="size-4" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>
        </div>
      </form>

      {attachmentError ? (
        <p className="mt-2 px-1 text-2xs text-danger" role="alert">
          {attachmentError}
        </p>
      ) : null}

      <div className="mt-2 flex items-start gap-2 px-1 text-2xs leading-5 text-ink-subtle">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <p>
          {hint ?? notice}{" "}
          <button
            type="button"
            onClick={() => setView("settings")}
            className="text-ink-muted underline decoration-line-strong underline-offset-2 transition-colors hover:text-foreground"
          >
            Provider settings
          </button>
        </p>
      </div>
    </div>
  );
}
