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
  de: {
    pageTitle: "Anleitungen",
    description:
      "Praktische Anleitungen für die Arbeit mit KI am Code: Änderungen durchsehen, Befehle prüfen, Geheimnisse aus Prompts heraushalten und Kloster AI Studio einrichten.",
    title: "Anleitungen",
    intro:
      "Wie dir eine KI beim Code hilft und du trotzdem weißt, was auf deinem Computer passiert.",
    topics: {
      code: {
        name: "Mit KI am Code arbeiten",
        text: "Gewohnheiten, die bei jedem Programmierassistenten helfen.",
      },
      kloster: {
        name: "Kloster benutzen",
        text: "Vom ersten Schlüssel bis zum Löschen deiner Daten.",
      },
    },
    facts: (date: string, minutes: number) =>
      `Aktualisiert am ${date}. Etwa ${minutes} ${minutes === 1 ? "Minute" : "Minuten"} Lesezeit.`,
    next: "Als Nächstes lesen",
  },
  fr: {
    pageTitle: "Nos guides",
    description:
      "Des guides pratiques pour travailler sur du code avec l’IA : relire les modifications, vérifier les commandes, garder les secrets hors des prompts et installer Kloster AI Studio.",
    title: "Guides",
    intro:
      "Comment laisser une IA vous aider avec votre code et savoir quand même ce qui se passe sur votre ordinateur.",
    topics: {
      code: {
        name: "Travailler sur du code avec l’IA",
        text: "Des habitudes qui aident avec tous les assistants de code.",
      },
      kloster: {
        name: "Utiliser Kloster",
        text: "De la première clé à la suppression de vos données.",
      },
    },
    facts: (date: string, minutes: number) =>
      `Mis à jour le ${date}. Environ ${minutes} ${minutes === 1 ? "minute" : "minutes"} de lecture.`,
    next: "À lire ensuite",
  },
  pt: {
    pageTitle: "Guias",
    description:
      "Guias práticos para trabalhar com IA em código: revisar mudanças, conferir comandos, manter segredos fora dos prompts e configurar o Kloster AI Studio.",
    title: "Guias",
    intro:
      "Como deixar uma IA ajudar com o seu código e ainda saber o que acontece no seu computador.",
    topics: {
      code: {
        name: "Trabalhar com IA em código",
        text: "Hábitos que ajudam com qualquer assistente de programação.",
      },
      kloster: { name: "Usar o Kloster", text: "Da primeira chave até excluir os seus dados." },
    },
    facts: (date: string, minutes: number) =>
      `Atualizado em ${date}. Cerca de ${minutes} ${minutes === 1 ? "minuto" : "minutos"} de leitura.`,
    next: "Leia a seguir",
  },
  ja: {
    pageTitle: "ガイド",
    description:
      "AI とコードを書くための実用ガイド。変更の確認、コマンドの確認、秘密をプロンプトに入れない方法、Kloster AI Studio の準備を扱います。",
    title: "ガイド",
    intro: "AI にコードを手伝ってもらいながら、コンピューターで何が起きているかを把握する方法。",
    topics: {
      code: {
        name: "AI とコードを書く",
        text: "どのコーディングアシスタントでも役に立つ習慣。",
      },
      kloster: { name: "Kloster を使う", text: "最初のキーから、データの削除まで。" },
    },
    facts: (date: string, minutes: number) => `${date} 更新。読む時間は約${minutes}分です。`,
    next: "次に読む",
  },
  ko: {
    pageTitle: "가이드",
    description:
      "AI와 함께 코드를 다루는 실용 가이드: 변경 검토, 명령 확인, 프롬프트에 비밀 넣지 않기, Kloster AI Studio 준비.",
    title: "가이드",
    intro: "AI의 도움으로 코딩하면서도 컴퓨터에서 무슨 일이 일어나는지 아는 방법.",
    topics: {
      code: {
        name: "AI와 함께 코드 다루기",
        text: "어떤 코딩 도우미를 쓰든 도움이 되는 습관.",
      },
      kloster: { name: "Kloster 쓰기", text: "첫 키부터 데이터 삭제까지." },
    },
    facts: (date: string, minutes: number) => `${date} 업데이트. 읽는 데 약 ${minutes}분 걸립니다.`,
    next: "다음에 읽을 글",
  },
});
