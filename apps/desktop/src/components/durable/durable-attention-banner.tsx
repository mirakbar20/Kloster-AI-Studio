import { AlertCircle, ArrowRight } from "lucide-react";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDurableAttention } from "@/hooks/use-durable-attention";
import type { DurableAttentionSummary } from "@/types/durable-agent";

export interface DurableAttentionBannerProps {
  projectId: string;
  chatId: string;
  onReview: () => void;
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function rowNeedsAttention(row: DurableAttentionSummary): boolean {
  return (
    row.pendingApprovals > 0 ||
    row.pendingExecutions > 0 ||
    row.unknownCount > 0 ||
    row.interrupted ||
    row.status === "awaiting_approval" ||
    row.status === "awaiting_operation_results" ||
    row.status === "interrupted"
  );
}

function formatRunStatus(status: string): string {
  switch (status) {
    case "awaiting_approval":
      return "Awaiting approval";
    case "awaiting_operation_results":
      return "Awaiting operation results";
    case "interrupted":
      return "Interrupted";
    case "completed":
      return "Run completed";
    case "failed":
      return "Run failed";
    case "cancelled":
      return "Run cancelled";
    default:
      return status.replace(/_/g, " ");
  }
}

function bannerStatus(rows: DurableAttentionSummary[], totals: AttentionTotals): string {
  if (totals.interrupted || rows.some((row) => row.status === "interrupted")) {
    return "Interrupted";
  }

  if (rows.some((row) => row.status === "awaiting_approval") || totals.pendingApprovals > 0) {
    return "Awaiting approval";
  }

  if (
    rows.some((row) => row.status === "awaiting_operation_results") ||
    totals.pendingExecutions > 0
  ) {
    return "Awaiting operation results";
  }

  if (totals.unknownCount > 0) {
    return "Unresolved unknown outcome";
  }

  return formatRunStatus(rows[0]?.status ?? "");
}

interface AttentionTotals {
  pendingApprovals: number;
  pendingExecutions: number;
  unknownCount: number;
  interrupted: boolean;
}

export function DurableAttentionBanner({
  projectId,
  chatId,
  onReview,
}: DurableAttentionBannerProps) {
  const attentionQuery = useDurableAttention(projectId);
  const rows = useMemo(
    () =>
      (attentionQuery.data ?? []).filter((row) => row.chatId === chatId && rowNeedsAttention(row)),
    [attentionQuery.data, chatId],
  );
  const totals = useMemo<AttentionTotals>(() => {
    let pendingApprovals = 0;
    let pendingExecutions = 0;
    let unknownCount = 0;
    let interrupted = false;

    for (const row of rows) {
      pendingApprovals += row.pendingApprovals;
      pendingExecutions += row.pendingExecutions;
      unknownCount += row.unknownCount;
      interrupted = interrupted || row.interrupted;
    }

    return { pendingApprovals, pendingExecutions, unknownCount, interrupted };
  }, [rows]);

  if (rows.length === 0) {
    return null;
  }

  const status = bannerStatus(rows, totals);

  return (
    <section
      aria-label="Agent attention"
      className="rounded-lg border border-warning/30 bg-warning/[0.06] p-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <div role="status" className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs font-medium text-foreground">{status}</p>
            {totals.pendingApprovals > 0 ||
            totals.pendingExecutions > 0 ||
            totals.unknownCount > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {totals.pendingApprovals > 0 ? (
                  <Badge variant="warning">
                    {countPhrase(totals.pendingApprovals, "approval")} pending
                  </Badge>
                ) : null}
                {totals.pendingExecutions > 0 ? (
                  <Badge variant="accent">
                    {countPhrase(totals.pendingExecutions, "operation")} pending or active
                  </Badge>
                ) : null}
                {totals.unknownCount > 0 ? (
                  <Badge variant="danger">{totals.unknownCount} unresolved/unknown</Badge>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={onReview}>
          {totals.pendingApprovals > 0 ? "Review approvals" : "Review workflow"}
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
