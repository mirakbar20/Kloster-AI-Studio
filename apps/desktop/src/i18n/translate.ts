import type { BaseLanguage } from "@/i18n/language";

/** One area of the interface in the three base languages. A missing or extra text is a compile error. */
export function translations<T>(texts: {
  en: T;
  ru: NoInfer<T>;
  uz: NoInfer<T>;
}): Record<BaseLanguage, T> {
  return texts;
}

export function enCount(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Russian has three forms: 1 файл, 2 файла, 5 файлов. */
export function ruForm(count: number, one: string, few: string, many: string): string {
  const lastTwo = Math.abs(count) % 100;
  const last = lastTwo % 10;

  if (lastTwo > 10 && lastTwo < 20) {
    return many;
  }

  if (last === 1) {
    return one;
  }

  return last > 1 && last < 5 ? few : many;
}

export function ruCount(count: number, one: string, few: string, many: string): string {
  return `${count} ${ruForm(count, one, few, many)}`;
}
