import { useT } from "@/i18n";
import { LANGUAGES } from "@/i18n/language";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

export function LanguagePicker({ className }: { className?: string }) {
  const t = useT();
  const language = useUIStore((state) => state.language);
  const setLanguage = useUIStore((state) => state.setLanguage);

  return (
    <div
      role="group"
      aria-label={t.settings.language}
      className={cn("flex flex-wrap gap-1", className)}
    >
      {LANGUAGES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          lang={id}
          aria-pressed={id === language}
          onClick={() => setLanguage(id)}
          className={cn(
            "h-9 rounded-lg px-3 text-[0.8125rem] transition-colors",
            id === language
              ? "bg-white/[0.08] text-foreground"
              : "text-ink-muted hover:bg-white/[0.04] hover:text-foreground",
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
