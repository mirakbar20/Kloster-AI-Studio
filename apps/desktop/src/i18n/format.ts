import { getMessages } from "@/i18n";
import { LOCALES } from "@/i18n/language";
import { useUIStore } from "@/stores/ui-store";

function locale(): string {
  return LOCALES[useUIStore.getState().language] ?? LOCALES.en;
}

export function formatNumber(value: number): string {
  return value.toLocaleString(locale());
}

function dollars(value: number, digits: number): string {
  return value.toLocaleString(locale(), {
    style: "currency",
    currency: "USD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** A price in micro-dollars, rounded up so that it never promises too little. */
export function formatPrice(micros: number): string {
  const digits = micros > 0 && micros < 10_000 ? 3 : 2;
  const step = 10 ** (6 - digits);
  return dollars((Math.ceil(micros / step) * step) / 1_000_000, digits);
}

/** What is left, rounded down. */
export function formatBalance(micros: number): string {
  return dollars(Math.floor(micros / 10_000) / 100, 2);
}

/** One credit of a bought pack in micro-dollars. The server has the same number. */
const CREDIT = 1_000;

/** A usual task of a model at 1x, in micro-dollars. A fixed number, so that rates do not drift. */
const RATE_BASE = 370_000;

/** How fast a model uses the balance, such as 0.25x or 2x, rounded up. */
export function formatRate(taskCost: number): string {
  const rate = taskCost / RATE_BASE;
  const digits = rate < 1 ? 2 : rate < 10 ? 1 : 0;
  const step = 10 ** digits;
  // Without the small number, 0.07 * 100 would become 8.
  const shown = Math.ceil(rate * step - 1e-9) / step;
  return `${shown.toLocaleString(locale(), { maximumFractionDigits: digits })}x`;
}

/** Credits that are left, rounded down. */
export function creditBalance(micros: number): number {
  return Math.floor(micros / CREDIT);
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
