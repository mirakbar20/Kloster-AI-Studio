import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { commandKeys } from "@/hooks/use-commands";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { proposeCommand } from "@/services/commands";

interface CommandFormProps {
  projectId: string;
  onAdded: (commandId: string) => void;
}

/** Adds the user's own command. It still waits for approval like any other. */
export function CommandForm({ projectId, onAdded }: CommandFormProps) {
  const { commands: t, common } = useT();
  const queryClient = useQueryClient();
  const id = useId();
  const [program, setProgram] = useState("");
  const [argsText, setArgsText] = useState("");
  const [cwd, setCwd] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!program.trim()) {
      setError(t.enterProgram);
      return;
    }

    setSubmitting(true);

    try {
      const proposed = await proposeCommand({
        projectId,
        program: program.trim(),
        arguments: argsText
          .split("\n")
          .map((argument) => argument.trim())
          .filter(Boolean),
        cwdRelative: cwd.trim(),
        reason: reason.trim() || undefined,
      });

      setProgram("");
      setArgsText("");
      setCwd("");
      setReason("");
      await queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
      onAdded(proposed.summary.id);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setSubmitting(false);
    }
  };

  const labelClass = "mb-1 block text-[0.8125rem] text-foreground";
  const hintClass = "mt-1 text-xs text-ink-subtle";

  return (
    <details className="group">
      <summary className="w-fit cursor-pointer rounded-sm text-[0.8125rem] text-ink-muted hover:text-foreground">
        {t.newCommand}
      </summary>
      <form
        onSubmit={(event) => void submit(event)}
        className="mt-3 space-y-3 border-b border-line pb-4"
      >
        <div>
          <label htmlFor={`${id}-program`} className={labelClass}>
            {t.program}
          </label>
          <Input
            id={`${id}-program`}
            value={program}
            onChange={(event) => setProgram(event.target.value)}
            aria-describedby={`${id}-program-hint`}
            spellCheck={false}
            className="h-9 font-mono text-[0.8125rem]"
          />
          <p id={`${id}-program-hint`} className={hintClass}>
            {t.programDetail}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-arguments`} className={labelClass}>
            {t.arguments}
          </label>
          <textarea
            id={`${id}-arguments`}
            value={argsText}
            onChange={(event) => setArgsText(event.target.value)}
            aria-describedby={`${id}-arguments-hint`}
            spellCheck={false}
            rows={3}
            className="scrollbar-thin block w-full resize-y rounded-md border border-line bg-white/[0.03] px-3 py-2 font-mono text-[0.8125rem] leading-5 text-foreground focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15"
          />
          <p id={`${id}-arguments-hint`} className={hintClass}>
            {t.argumentsDetail}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-folder`} className={labelClass}>
            {t.folder} <span className="text-ink-subtle">({common.optional})</span>
          </label>
          <Input
            id={`${id}-folder`}
            value={cwd}
            onChange={(event) => setCwd(event.target.value)}
            aria-describedby={`${id}-folder-hint`}
            spellCheck={false}
            className="h-9 font-mono text-[0.8125rem]"
          />
          <p id={`${id}-folder-hint`} className={hintClass}>
            {t.folderDetail}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-reason`} className={labelClass}>
            {t.reason} <span className="text-ink-subtle">({common.optional})</span>
          </label>
          <Input
            id={`${id}-reason`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t.reasonPlaceholder}
            className="h-9 text-[0.8125rem]"
          />
        </div>
        {error ? (
          <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="secondary" size="sm" disabled={submitting}>
          {submitting ? t.adding : t.add}
        </Button>
      </form>
    </details>
  );
}
