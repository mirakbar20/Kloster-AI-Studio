import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getMessages, messagesIn } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import { detectLanguage, type Language, LANGUAGES } from "@/i18n/language";
import { enCount, ruCount, ruForm } from "@/i18n/translate";
import { INVALID_ANSWER, REFUSED_ANSWER } from "@/lib/answer-end";
import { DesktopOnlyError } from "@/services/tauri";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";

/** A text with values in it, filled with a number or, where it expects a word, with a word. */
function sampleText(text: (...values: unknown[]) => unknown): string {
  try {
    return String(text(...Array.from({ length: text.length }, () => 2)));
  } catch {
    return String(text(...Array.from({ length: text.length }, () => "Sample")));
  }
}

/** Every text with its path. */
function collectTexts(value: unknown, path: string, texts: Map<string, string>): void {
  if (typeof value === "string") {
    texts.set(path, value);
  } else if (typeof value === "function") {
    texts.set(path, sampleText(value as (...values: unknown[]) => unknown));
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      collectTexts(child, `${path}.${key}`, texts);
    }
  }
}

function textsIn(language: Language): Map<string, string> {
  const texts = new Map<string, string>();
  collectTexts(messagesIn(language), language, texts);
  return new Map([...texts].map(([path, text]) => [path.slice(language.length + 1), text]));
}

/** Texts that say the same for every number. */
const NO_VALUE = ["home.reasons.interrupted", "home.reasons.ready"];

describe("interface languages", () => {
  beforeEach(() => resetUIStoreForTests());
  afterEach(() => resetUIStoreForTests());

  it("starts in the first system language that Kloster speaks", () => {
    expect(detectLanguage(["uz-Cyrl-UZ", "ru-RU"])).toBe("uz");
    expect(detectLanguage(["it-IT", "ru", "en"])).toBe("ru");
    expect(detectLanguage(["it-IT", "pl"])).toBe("en");
    expect(detectLanguage(["es-MX", "en"])).toBe("es");
    expect(detectLanguage(["tr-TR"])).toBe("tr");
    expect(detectLanguage(["zh-Hans-CN"])).toBe("zh");
    expect(detectLanguage(["de-AT", "en"])).toBe("de");
    expect(detectLanguage(["fr-CA"])).toBe("fr");
    expect(detectLanguage(["pt-PT", "en"])).toBe("pt");
    expect(detectLanguage(["ja"])).toBe("ja");
    expect(detectLanguage(["ko-KR"])).toBe("ko");
    expect(detectLanguage([])).toBe("en");
  });

  it("has every text in every language", () => {
    const english = textsIn("en");
    expect(english.size).toBeGreaterThan(300);

    for (const { id } of LANGUAGES) {
      const texts = textsIn(id);
      expect([...texts.keys()].sort()).toEqual([...english.keys()].sort());
      expect([...texts].filter(([, text]) => text.trim() === "")).toEqual([]);
      expect([...texts].filter(([, text]) => /undefined|NaN|\[object/.test(text))).toEqual([]);
    }
  });

  it("writes Uzbek in the Latin script with its own letters", () => {
    const wrong = [...textsIn("uz")].filter(([, text]) => /[а-яё]|[og]['‘’`]/i.test(text));
    expect(wrong).toEqual([]);
  });

  it("keeps every value of a text in every language", () => {
    const values = (value: unknown, path: string, found: Map<string, string>): void => {
      if (typeof value === "function" && !NO_VALUE.includes(path)) {
        const words = Array.from({ length: value.length }, (_, index) => `<${index}>`);
        const text = String((value as (...values: unknown[]) => unknown)(...words));
        found.set(path, words.filter((word) => text.includes(word)).join(" "));
      } else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          values(child, path ? `${path}.${key}` : key, found);
        }
      }
    };
    const english = new Map<string, string>();
    values(messagesIn("en"), "", english);
    expect(english.size).toBeGreaterThan(80);

    for (const { id } of LANGUAGES) {
      const found = new Map<string, string>();
      values(messagesIn(id), "", found);
      expect([id, Object.fromEntries(found)]).toEqual([id, Object.fromEntries(english)]);
      expect([...textsIn(id)].filter(([, text]) => /\{\d+\}|\.\.\./.test(text))).toEqual([]);
    }
  });

  it("changes the words with the number where the language does", () => {
    const es = messagesIn("es");
    expect(es.run.steps.searched(1)).toBe("Buscó 1 vez");
    expect(es.run.stepsDone(2)).toBe("2 pasos hechos");
    expect(es.run.linesChanged(7, 1)).toBe("7 líneas añadidas, 1 eliminada");
    expect(es.home.reasons.decisions(1)).toBe("Falta 1 decisión");

    for (const id of ["tr", "zh", "ja", "ko"] as const) {
      const { home, run } = messagesIn(id);
      for (const text of [
        run.stepsDone,
        run.steps.read,
        run.steps.searched,
        home.reasons.decisions,
      ]) {
        expect(text(1).replace("1", "5")).toBe(text(5));
      }
    }
    expect(messagesIn("de").run.stepsDone(1)).toBe("1 Schritt gemacht");
    expect(messagesIn("de").home.reasons.decisions(2)).toBe("2 Entscheidungen nötig");
    expect(messagesIn("fr").run.stepsDone(1)).toBe("1 étape faite");
    expect(messagesIn("pt").run.stepsDone(2)).toBe("2 etapas feitas");
    expect(messagesIn("tr").run.steps.searched(3)).toBe("3 kez arandı");
    expect(messagesIn("zh").run.steps.searched(3)).toBe("搜索了 3 次");
  });

  it("addresses the reader in one way", () => {
    const of = (id: Language, wrong: RegExp) =>
      [...textsIn(id)].filter(([, text]) => wrong.test(text));
    expect(of("zh", /你/)).toEqual([]);
    expect(of("es", /\b(usted|seleccione|verifique|intente|abra|elija|espere|revise)\b/i)).toEqual(
      [],
    );
    expect(of("de", /\b(Sie können|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen)\b/)).toEqual([]);
    expect(of("fr", /(?<!\p{L})(tu|ton|ta|tes|toi)(?!\p{L})/iu)).toEqual([]);
    expect(of("pt", /(?<!\p{L})(tu|teu|tua|teus|tuas|ficheiro|ecrã)(?!\p{L})/iu)).toEqual([]);
    expect(of("ko", /(해요|돼요|어요|아요|네요)[.!?]/)).toEqual([]);
  });

  it("follows the chosen language outside React", () => {
    expect(getMessages().shell.settings).toBe("Settings");
    useUIStore.getState().setLanguage("ru");
    expect(getMessages().shell.settings).toBe("Настройки");
  });

  it("uses the right word form for a number", () => {
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map((n) => ruForm(n, "один", "два", "пять"))).toEqual(
      ["один", "два", "пять", "пять", "пять", "один", "два", "пять", "пять"],
    );
    expect(ruCount(3, "файл", "файла", "файлов")).toBe("3 файла");
    expect(enCount(1, "file")).toBe("1 file");
    expect(enCount(2, "file")).toBe("2 files");
  });

  it("shows a state it does not know as it is", () => {
    expect(labelFor({ passed: "Passed" }, "passed")).toBe("Passed");
    expect(labelFor({ passed: "Passed" }, "from_a_newer_version")).toBe("from_a_newer_version");
    expect(labelFor({ passed: "Passed" }, "toString")).toBe("toString");
    expect(labelFor({ passed: "Passed" }, null)).toBe(getMessages().common.unknown);
  });
});

describe("errors for people", () => {
  beforeEach(() => resetUIStoreForTests());

  it("explains a known error code in the chosen language", () => {
    const error = { code: "provider_auth_failed", message: "HTTP 401" };
    expect(describeError(error)).toBe(
      "The service did not accept the key. Check the key and try again.",
    );
    useUIStore.getState().setLanguage("uz");
    expect(describeError(error)).toBe(messagesIn("uz").errors.known.provider_auth_failed);
    expect(describeError(new DesktopOnlyError())).toBe(messagesIn("uz").common.desktopOnly);
    expect(describeRecordedError("invalid_agent_action", "The response was not valid JSON.")).toBe(
      messagesIn("uz").errors.known.invalid_agent_action,
    );
  });

  it("keeps the message of an error it does not know", () => {
    expect(describeError({ code: "something_new", message: "Disk 4 is full" })).toBe(
      "Disk 4 is full",
    );
    expect(describeRecordedError("something_new", " Disk 4 is full ")).toBe("Disk 4 is full");
    expect(describeRecordedError("something_new", null)).toBe("something_new");
    expect(describeRecordedError("constructor", null)).toBe("constructor");
    expect(describeRecordedError(null, "  ")).toBeNull();
  });

  it("translates the two answer errors that are saved in English", () => {
    useUIStore.getState().setLanguage("ru");
    const { problems } = messagesIn("ru").chat;
    expect(describeRecordedError(null, REFUSED_ANSWER)).toBe(problems.refused);
    expect(describeRecordedError(null, INVALID_ANSWER)).toBe(problems.invalidAnswer);
  });
});
