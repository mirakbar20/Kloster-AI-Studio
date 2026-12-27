import { Check, Copy } from "lucide-react";
import { Highlight, themes, type Language } from "prism-react-renderer";
import { useState } from "react";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

const LANGUAGE_LABELS: Record<string, string> = {
  bash: "Bash",
  c: "C",
  cpp: "C++",
  css: "CSS",
  diff: "Diff",
  go: "Go",
  html: "HTML",
  javascript: "JS",
  js: "JS",
  json: "JSON",
  jsx: "JSX",
  markdown: "Markdown",
  md: "Markdown",
  markup: "HTML",
  python: "Python",
  py: "Python",
  rust: "Rust",
  rs: "Rust",
  sh: "Shell",
  shell: "Shell",
  sql: "SQL",
  toml: "TOML",
  ts: "TS",
  tsx: "TSX",
  typescript: "TS",
  yaml: "YAML",
  yml: "YAML",
};

const PRISM_LANGUAGES = new Set([
  "bash",
  "c",
  "cpp",
  "css",
  "diff",
  "go",
  "json",
  "jsx",
  "markdown",
  "markup",
  "python",
  "sql",
  "tsx",
  "typescript",
  "yaml",
]);

const LANGUAGE_ALIASES: Record<string, string> = {
  html: "markup",
  js: "javascript",
  javascript: "javascript",
  md: "markdown",
  py: "python",
  rs: "markup",
  rust: "markup",
  sh: "bash",
  shell: "bash",
  toml: "markup",
  ts: "typescript",
  yml: "yaml",
};

interface CodeBlockProps {
  code: string;
  language?: string;
  className?: string;
}

export function CodeBlock({ code, language = "markup", className }: CodeBlockProps) {
  const t = useT().common;
  const [copied, setCopied] = useState(false);
  const normalizedLanguage = language.toLowerCase();
  const label = LANGUAGE_LABELS[normalizedLanguage] ?? normalizedLanguage.toUpperCase();
  const prismLanguage = LANGUAGE_ALIASES[normalizedLanguage] ?? normalizedLanguage;
  const safeLanguage = (PRISM_LANGUAGES.has(prismLanguage) ? prismLanguage : "markup") as Language;

  const handleCopy = async () => {
    if (!navigator.clipboard) {
      return;
    }

    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-lg border border-line bg-code",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-line bg-white/[0.02] px-3 py-1.5">
        <span className="font-mono text-xs text-ink-subtle">{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? t.copied : t.copyCode}
          className="inline-flex items-center gap-1 text-xs text-ink-subtle transition-colors hover:text-foreground"
        >
          {copied ? (
            <Check className="size-3 animate-pop text-success" aria-hidden="true" />
          ) : (
            <Copy className="size-3" aria-hidden="true" />
          )}
          {copied ? t.copied : t.copy}
        </button>
      </div>
      <Highlight theme={themes.gruvboxMaterialDark} code={code} language={safeLanguage}>
        {({ tokens, getLineProps, getTokenProps }) => (
          <pre className="scrollbar-thin overflow-x-auto p-3.5 font-mono text-[0.8125rem] leading-6">
            {tokens.map((line, lineIndex) => (
              <div key={lineIndex} {...getLineProps({ line })}>
                {line.map((token, tokenIndex) => (
                  <span key={tokenIndex} {...getTokenProps({ token })} />
                ))}
              </div>
            ))}
          </pre>
        )}
      </Highlight>
    </div>
  );
}
