import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

interface TextPreviewProps {
  label: string;
  content: string;
  tone?: "default" | "danger";
}

/** Long plain text, such as command output, in a scroll area of its own. */
export function TextPreview({ label, content, tone = "default" }: TextPreviewProps) {
  const t = useT().commands;

  return (
    <div>
      <p className="mb-1 text-xs text-ink-subtle">{label}</p>
      <pre
        role="region"
        aria-label={label}
        tabIndex={0}
        className={cn(
          "scrollbar-thin max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-[#0b0e13] p-2 font-mono text-xs leading-5",
          tone === "danger" ? "text-danger" : "text-ink-muted",
        )}
      >
        {content || t.empty}
      </pre>
    </div>
  );
}
