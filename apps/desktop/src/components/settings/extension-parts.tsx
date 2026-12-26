import { Loader2 } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (props: { id: string; "aria-describedby": string | undefined }) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="text-[0.8125rem] leading-5 text-ink-muted">
          {hint}
        </p>
      ) : null}
      <div className="mt-2">{children({ id, "aria-describedby": hintId })}</div>
    </div>
  );
}

export function FormActions({
  label,
  busy,
  onCancel,
}: {
  label: string;
  busy: boolean;
  onCancel: () => void;
}) {
  const t = useT().common;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" variant="decision" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {label}
      </Button>
      <Button variant="ghost" disabled={busy} onClick={onCancel}>
        {t.cancel}
      </Button>
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="break-words text-sm leading-6 text-danger">
      {children}
    </p>
  ) : null;
}

export function ConfirmRemove({
  label,
  question,
  busy,
  onConfirm,
  onCancel,
}: {
  label: string;
  question: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();

  return (
    <div role="group" aria-label={label} className="mt-3 flex flex-wrap items-center gap-2">
      <p className="min-w-0 flex-1 basis-60 text-[0.8125rem] leading-5 text-ink-muted">
        {question}
      </p>
      <Button variant="danger" size="sm" disabled={busy} onClick={onConfirm}>
        {t.extensions.remove}
      </Button>
      <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
        {t.common.cancel}
      </Button>
    </div>
  );
}

/** What stands in place of a list that is not there: loading, failed, or empty. */
export function ListState({
  query,
  empty,
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  empty: string | null;
  children: ReactNode;
}) {
  const t = useT().common;

  if (query.isPending) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        {t.loadingView}
      </p>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-3">
        <FormError>{describeError(query.error)}</FormError>
        <Button onClick={() => void query.refetch()}>{t.tryAgain}</Button>
      </div>
    );
  }

  return empty ? (
    <p className="border-t border-line pt-5 text-sm leading-6 text-ink-muted">{empty}</p>
  ) : (
    children
  );
}
