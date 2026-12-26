import { useId, useState, type FormEvent } from "react";
import { ActionButton } from "@/components/durable/action-button";
import { commandTexts } from "@/components/durable/mcp-call-review";
import { normalized } from "@/components/durable/workflow-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useT } from "@/i18n";
import { formatDateTime } from "@/i18n/format";
import { labelFor } from "@/i18n/label";
import type {
  DurableCommandSummary,
  DurableCommandVerificationOutcome,
} from "@/types/durable-agent";

const OUTCOMES = ["completed", "not_applied", "partial", "unresolved"] as const;

const FIELD_CLASS =
  "w-full rounded-md border border-line bg-white/[0.03] px-2.5 text-[0.8125rem] text-foreground focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50";

interface UnknownCommandProps {
  command: DurableCommandSummary;
  busy: boolean;
  onAcknowledge: () => void;
  onRecord: (outcome: DurableCommandVerificationOutcome, note: string | null) => Promise<boolean>;
}

/** A command that may have run: the user confirms seeing it, then says what happened. */
export function UnknownCommand({ command, busy, onAcknowledge, onRecord }: UnknownCommandProps) {
  const messages = useT();
  const t = messages.workflow.unknown;
  const outcomeId = useId();
  const noteId = useId();
  const [outcome, setOutcome] = useState<DurableCommandVerificationOutcome | "">("");
  const [note, setNote] = useState("");
  const acknowledged = command.acknowledgedAt !== null && command.acknowledgedAt !== undefined;
  const recorded = normalized(command.verificationOutcome);
  const settled =
    normalized(command.verificationState) === "verified" &&
    (recorded === "completed" || recorded === "not_applied");
  const recordedNote = normalized(command.verificationNote);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (outcome && (await onRecord(outcome, note.trim() || null))) {
      setOutcome("");
      setNote("");
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-warning/25 px-3 py-3">
      <p className="text-warning" role="alert">
        {commandTexts(messages, command).mayHaveRun}
      </p>
      {acknowledged ? (
        <>
          {recorded ? (
            <div role="group" aria-label={settled ? t.recorded : t.stillNeeded}>
              <p className="text-ink-subtle">{settled ? t.recorded : t.stillNeeded}</p>
              <p className="text-foreground">{labelFor(t.outcomes, recorded)}</p>
              {recordedNote ? (
                <p className="whitespace-pre-wrap break-words">{t.noteText(recordedNote)}</p>
              ) : null}
              {settled && command.verifiedAt ? (
                <p className="text-ink-subtle">
                  {t.recordedAt(formatDateTime(command.verifiedAt))}
                </p>
              ) : null}
            </div>
          ) : null}
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            <p>{t.explain}</p>
            <div>
              <label htmlFor={outcomeId} className="mb-1 block text-foreground">
                {t.outcome}
              </label>
              <Select
                id={outcomeId}
                value={outcome}
                disabled={busy}
                onChange={(event) =>
                  setOutcome(event.target.value as DurableCommandVerificationOutcome | "")
                }
                className="w-full text-[0.8125rem]"
              >
                <option value="">{t.choose}</option>
                {OUTCOMES.map((value) => (
                  <option key={value} value={value}>
                    {t.outcomes[value]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor={noteId} className="mb-1 block text-foreground">
                {t.note}
              </label>
              <textarea
                id={noteId}
                value={note}
                disabled={busy}
                rows={2}
                spellCheck={false}
                onChange={(event) => setNote(event.target.value)}
                className={`scrollbar-thin block resize-y py-1.5 ${FIELD_CLASS}`}
              />
            </div>
            <Button type="submit" variant="decision" size="sm" disabled={busy || !outcome}>
              {t.record}
            </Button>
          </form>
        </>
      ) : (
        <>
          <p>{t.acknowledgeNote}</p>
          <ActionButton variant="secondary" size="sm" disabled={busy} onAct={onAcknowledge}>
            {t.acknowledge}
          </ActionButton>
        </>
      )}
    </div>
  );
}
