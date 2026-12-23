import { translations } from "../languages";

function minutesRu(count: number): string {
  const form = new Intl.PluralRules("ru").select(count);

  return `${count} ${form === "one" ? "минуту" : form === "few" ? "минуты" : "минут"}`;
}

export const guideTexts = translations({
  en: {
    pageTitle: "Guides",
    description:
      "Practical guides for working with AI on code: review changes, check commands, keep secrets out of prompts, and set up Kloster AI Studio.",
    title: "Guides",
    intro: "How to let an AI help with your code and still know what happens on your computer.",
    topics: {
      code: {
        name: "Work with AI on code",
        text: "Habits that help with every coding assistant.",
      },
      kloster: { name: "Use Kloster", text: "From the first key to deleting your data." },
    },
    facts: (date: string, minutes: number) =>
      `Updated ${date}. About ${minutes} ${minutes === 1 ? "minute" : "minutes"} to read.`,
    next: "Read next",
  },
  ru: {
    pageTitle: "Инструкции",
    description:
      "Как работать с ИИ над кодом: проверять изменения и команды, не выдавать пароли в запросах и настроить Kloster AI Studio.",
    title: "Инструкции",
    intro: "Как поручить ИИ часть работы с кодом и при этом знать, что происходит на компьютере.",
    topics: {
      code: { name: "Работа с ИИ над кодом", text: "Привычки, полезные с любым помощником." },
      kloster: { name: "Работа с Kloster", text: "От первого ключа до удаления данных." },
    },
    facts: (date, minutes) => `Обновлено: ${date}. Читать примерно ${minutesRu(minutes)}.`,
    next: "Читайте дальше",
  },
  uz: {
    pageTitle: "Qoʻllanmalar",
    description:
      "Kod ustida AI bilan ishlash: oʻzgarish va buyruqlarni tekshirish, parollarni soʻrovga qoʻshib yubormaslik va Kloster AI Studioni sozlash.",
    title: "Qoʻllanmalar",
    intro:
      "Kod ishini sunʼiy intellektga topshirib, kompyuteringizda nima boʻlayotganini bilib turish yoʻllari.",
    topics: {
      code: {
        name: "Kod ustida AI bilan ishlash",
        text: "Har qanday yordamchi bilan foydali odatlar.",
      },
      kloster: {
        name: "Klosterdan foydalanish",
        text: "Birinchi kalitdan maʼlumotlarni oʻchirishgacha.",
      },
    },
    facts: (date, minutes) =>
      `Yangilangan sana: ${date}. Oʻqish uchun taxminan ${minutes} daqiqa ketadi.`,
    next: "Yana oʻqing",
  },
});
