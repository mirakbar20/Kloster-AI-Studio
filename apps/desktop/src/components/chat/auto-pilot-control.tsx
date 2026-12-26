import { ShieldAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

/** Lets the agent approve and run its own actions in one task, after the person accepts the risk. */
export function AutoPilotControl({
  chatId,
  className,
}: {
  /** The open task, or `null` for a task that is not started yet. */
  chatId: string | null;
  className?: string;
}) {
  const { composer: t, common } = useT();
  const autoPilot = useUIStore((state) => state.autoPilot?.chatId === chatId);
  const enableAutoPilot = useUIStore((state) => state.enableAutoPilot);
  const disableAutoPilot = useUIStore((state) => state.disableAutoPilot);
  const [open, setOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const checkboxRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setAccepted(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const focusTimer = window.setTimeout(() => checkboxRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    setAccepted(false);
    triggerRef.current?.focus();
  };

  const enable = () => {
    enableAutoPilot(chatId);
    close();
  };

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant={autoPilot ? "secondary" : "ghost"}
        aria-pressed={autoPilot}
        title={autoPilot ? t.autoPilotStatus : t.autoPilotLabel}
        className={cn(
          autoPilot &&
            "border-warning/40 bg-warning/[0.08] text-warning hover:border-warning/60 hover:bg-warning/[0.12] hover:text-warning",
          className,
        )}
        onClick={() => {
          if (autoPilot) {
            disableAutoPilot();
          } else {
            setAccepted(false);
            setOpen(true);
          }
        }}
      >
        <ShieldAlert aria-hidden="true" />
        <span className={autoPilot ? undefined : "[@container_(max-width:46rem)]:sr-only"}>
          {autoPilot ? t.autoPilotOn : t.autoPilotLabel}
        </span>
      </Button>

      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/65 p-4"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  close();
                }
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                className="w-full max-w-lg animate-rise rounded-xl border border-line-strong bg-surface p-5 shadow-2xl"
              >
                <h2 id={titleId} className="text-base font-semibold leading-6 text-foreground">
                  {t.autoPilotDialogTitle}
                </h2>
                <div id={descriptionId} className="mt-3 space-y-3 text-sm leading-6 text-ink-muted">
                  <p>{t.autoPilotDialogRisk}</p>
                  <p className="text-ink-subtle">{t.autoPilotSession}</p>
                </div>
                <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm leading-6 text-foreground">
                  <input
                    ref={checkboxRef}
                    type="checkbox"
                    checked={accepted}
                    onChange={(event) => setAccepted(event.target.checked)}
                    className="mt-1 size-4 shrink-0 accent-warning"
                  />
                  <span>{t.autoPilotDialogAccept}</span>
                </label>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={close}>
                    {common.cancel}
                  </Button>
                  <Button type="button" variant="danger" disabled={!accepted} onClick={enable}>
                    {t.autoPilotDialogEnable}
                  </Button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
