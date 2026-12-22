import { DiffPreview } from "@/components/changes/diff-viewer";
import { TextPreview } from "@/components/durable/durable-verification-section";
import type { DurableOperationDetail } from "@/types/durable-agent";

const MAX_INLINE_DIFF_CHARS = 200_000;

function canRenderOperationDiff(
  changeKind: string | null,
  detail: Pick<DurableOperationDetail, "baseContent" | "proposedContent">,
): boolean {
  const base = detail.baseContent;
  const proposed = detail.proposedContent;
  const baseAvailable = typeof base === "string";
  const proposedAvailable = typeof proposed === "string";

  if (changeKind === "create") {
    if (!proposedAvailable) {
      return false;
    }
  } else if (changeKind === "delete") {
    if (!baseAvailable) {
      return false;
    }
  } else if (!baseAvailable || !proposedAvailable) {
    return false;
  }

  const baseLength = baseAvailable ? base.length : 0;
  const proposedLength = proposedAvailable ? proposed.length : 0;

  return baseLength <= MAX_INLINE_DIFF_CHARS && proposedLength <= MAX_INLINE_DIFF_CHARS;
}

interface OperationPreviewProps {
  detail: DurableOperationDetail;
  relativePath: string;
  changeKind: string | null;
  className?: string;
  hideHeader?: boolean;
}

/** The proposed file change as a diff, or as the raw patch or content when no diff can be drawn. */
export function OperationPreview({
  detail,
  relativePath,
  changeKind,
  className,
  hideHeader,
}: OperationPreviewProps) {
  if (canRenderOperationDiff(changeKind, detail)) {
    return (
      <DiffPreview
        relativePath={relativePath}
        changeKind={changeKind}
        baseContent={detail.baseContent}
        proposedContent={detail.proposedContent}
        className={className}
        hideHeader={hideHeader}
      />
    );
  }

  if (detail.patchText) {
    return <TextPreview label="Patch" ariaLabel="Operation patch" content={detail.patchText} />;
  }

  if (detail.baseContent !== null && detail.baseContent !== undefined) {
    return (
      <TextPreview label="Base content" ariaLabel="Base content" content={detail.baseContent} />
    );
  }

  if (detail.proposedContent !== null && detail.proposedContent !== undefined) {
    return (
      <TextPreview
        label="Proposed content"
        ariaLabel="Proposed content"
        content={detail.proposedContent}
      />
    );
  }

  return (
    <p className="text-xs text-ink-subtle">
      No diff or patch preview is available for this operation.
    </p>
  );
}
