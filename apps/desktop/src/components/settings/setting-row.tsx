import type { ReactNode } from "react";

export function SettingRow({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-[0.8125rem] leading-5 text-ink-muted">{detail}</p>
      </div>
      {children}
    </div>
  );
}
