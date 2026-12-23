import { getMessages } from "@/i18n";
import { LOCALES } from "@/i18n/language";
import { useUIStore } from "@/stores/ui-store";

function locale(): string {
  return LOCALES[useUIStore.getState().language] ?? LOCALES.en;
}

export function formatNumber(value: number): string {
  return value.toLocaleString(locale());
}

export function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(locale());
}

export function formatDateTime(timestamp: number | null | undefined): string {
  const date = new Date(timestamp ?? Number.NaN);

  return Number.isNaN(date.getTime())
    ? getMessages().common.timeUnknown
    : date.toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" });
}

export function formatClock(timestamp: number): string {
  const date = new Date(timestamp);

  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function formatRelativeTime(timestamp: number): string {
  const { common } = getMessages();
  const minutes = Math.floor((Date.now() - timestamp) / 60_000);

  if (!Number.isFinite(minutes) || minutes < 1) {
    return common.justNow;
  }

  if (minutes < 60) {
    return common.minutesAgo(minutes);
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return common.hoursAgo(hours);
  }

  const days = Math.floor(hours / 24);
  return days < 7 ? common.daysAgo(days) : formatDate(timestamp);
}
