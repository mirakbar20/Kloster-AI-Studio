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
  es: {
    pageTitle: "Guías",
    description:
      "Guías prácticas para programar con IA: revisar cambios, comprobar comandos, no filtrar secretos y configurar Kloster AI Studio.",
    title: "Guías",
    intro:
      "Cómo dejar que una IA te ayude con el código y seguir sabiendo qué pasa en tu ordenador.",
    topics: {
      code: {
        name: "Programar con IA",
        text: "Hábitos que sirven con cualquier asistente de código.",
      },
      kloster: { name: "Usar Kloster", text: "Desde la primera clave hasta borrar tus datos." },
    },
    facts: (date, minutes) =>
      `Actualizado el ${date}. Se lee en unos ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
    next: "Sigue leyendo",
  },
  tr: {
    pageTitle: "Rehberler",
    description:
      "Yapay zekâ ile kod yazmak için pratik rehberler: değişiklikleri inceleme, komutları denetleme, gizli bilgileri koruma ve Kloster AI Studio’yu kurma.",
    title: "Rehberler",
    intro:
      "Bilgisayarınızda neler olduğunu bilmeye devam ederken yapay zekâdan kod için nasıl yardım alırsınız.",
    topics: {
      code: {
        name: "Yapay zekâ ile kod",
        text: "Her kod asistanında işe yarayan alışkanlıklar.",
      },
      kloster: { name: "Kloster kullanımı", text: "İlk anahtardan verilerinizi silmeye kadar." },
    },
    facts: (date, minutes) => `Güncelleme: ${date}. Okuması yaklaşık ${minutes} dakika sürer.`,
    next: "Sonraki yazılar",
  },
  zh: {
    pageTitle: "指南",
    description:
      "用 AI 写代码的实用指南：审查更改、检查命令、不让密钥外泄，以及设置 Kloster AI Studio。",
    title: "指南",
    intro: "怎样让 AI 帮你写代码，同时始终清楚自己的电脑上发生了什么。",
    topics: {
      code: {
        name: "用 AI 写代码",
        text: "对任何编程助手都有用的习惯。",
      },
      kloster: { name: "使用 Kloster", text: "从第一个密钥到删除你的数据。" },
    },
    facts: (date, minutes) => `更新于 ${date}。阅读约需 ${minutes} 分钟。`,
    next: "接着读",
  },
});
