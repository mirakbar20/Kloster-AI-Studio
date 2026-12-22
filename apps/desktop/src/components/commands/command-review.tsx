import { toDisplayTokens } from "@/lib/command-display";

interface CommandReviewProps {
  program: string;
  commandArguments: readonly string[];
}

function VisibleText({ value }: { value: string }) {
  if (value.length === 0) {
    return <span className="text-ink-subtle">(empty)</span>;
  }

  return toDisplayTokens(value).map((token, index) =>
    token.marker ? (
      <span key={index} className="rounded-sm bg-warning/15 px-0.5 text-warning">
        {token.text}
      </span>
    ) : (
      <span key={index}>{token.text}</span>
    ),
  );
}

/**
 * The exact command awaiting a decision. It is never shortened, redacted, or placed in a scroll
 * area, so the approval buttons below it cannot be reached with part of the command out of sight.
 */
export function CommandReview({ program, commandArguments }: CommandReviewProps) {
  const characters = commandArguments.reduce((total, argument) => total + argument.length, 0);

  return (
    <div role="group" aria-label="Exact command to review" className="space-y-1.5">
      <p className="whitespace-pre-wrap break-all font-mono text-2xs text-foreground">
        <VisibleText value={program} />
      </p>
      {commandArguments.length > 0 ? (
        <ol aria-label="Command arguments" className="space-y-1">
          {commandArguments.map((argument, index) => (
            <li key={index} className="flex gap-2 font-mono text-2xs">
              <span className="w-5 shrink-0 select-none text-right text-ink-subtle">
                {index + 1}
              </span>
              <span className="min-w-0 whitespace-pre-wrap break-all text-foreground">
                <VisibleText value={argument} />
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="text-2xs text-ink-subtle">
        {commandArguments.length} {commandArguments.length === 1 ? "argument" : "arguments"} ·{" "}
        {characters.toLocaleString("en-US")} characters, shown in full
      </p>
    </div>
  );
}
