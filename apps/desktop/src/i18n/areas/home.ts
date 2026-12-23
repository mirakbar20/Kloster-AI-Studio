import { enCount, ruCount, ruForm, translations } from "@/i18n/translate";

export const home = translations({
  en: {
    newTask: (project: string) => `New task in ${project}`,
    waiting: "Waiting for you",
    recent: "Recent tasks",
    review: "Review",
    reviewTask: (title: string) => `Review ${title}`,
    reasons: {
      decisions: (count: number) => `${enCount(count, "decision")} needed`,
      outcomes: (count: number) => `${enCount(count, "result")} to check`,
      unfinished: (count: number) => `${enCount(count, "approved step")} not finished`,
      interrupted: (_count: number) => "Stopped before it finished",
      ready: (_count: number) => "Ready to continue",
    },
    loadingProject: "Loading the project…",
    projectsFailed: "Your projects could not be loaded",
    previewTitle: "Kloster runs in the desktop app",
    previewDetail:
      "This is a browser preview of the interface. Projects, models and tasks need the desktop app, so nothing here can read files or send a task.",
    setup: {
      title: "Set up Kloster for your code",
      steps: "Setup steps",
      skip: "Skip for now",
      done: "done",
      chooseFolder: "Choose a project folder",
      chooseFolderDetail: "Kloster works only inside the folder you choose.",
      chooseFolderAction: "Choose folder",
      folderChosen: "Project folder chosen",
      changeFolder: "Change",
      firstTask: "Write the first task",
      firstTaskDetail: "You see every change first. No file is touched until you approve.",
    },
  },
  ru: {
    newTask: (project) => `Новая задача в ${project}`,
    waiting: "Ждут вас",
    recent: "Последние задачи",
    review: "Посмотреть",
    reviewTask: (title) => `Посмотреть: ${title}`,
    reasons: {
      decisions: (count) =>
        `${ruForm(count, "Нужно", "Нужны", "Нужно")} ${ruCount(count, "решение", "решения", "решений")}`,
      outcomes: (count) =>
        `Проверьте ${ruCount(count, "результат", "результата", "результатов")}`,
      unfinished: (count) =>
        `Не завершено: ${ruCount(count, "одобренный шаг", "одобренных шага", "одобренных шагов")}`,
      interrupted: () => "Остановилась, не закончив",
      ready: () => "Можно продолжать",
    },
    loadingProject: "Загружаем проект…",
    projectsFailed: "Не удалось загрузить ваши проекты",
    previewTitle: "Kloster работает в приложении на компьютере",
    previewDetail:
      "Это просмотр интерфейса в браузере. Для проектов, моделей и задач нужно приложение, поэтому здесь нельзя прочитать файлы или отправить задачу.",
    setup: {
      title: "Подготовим Kloster к работе с вашим кодом",
      steps: "Шаги подготовки",
      skip: "Пропустить пока",
      done: "готово",
      chooseFolder: "Выберите папку проекта",
      chooseFolderDetail: "Kloster работает только внутри выбранной папки.",
      chooseFolderAction: "Выбрать папку",
      folderChosen: "Папка проекта выбрана",
      changeFolder: "Сменить",
      firstTask: "Напишите первую задачу",
      firstTaskDetail:
        "Каждое изменение вы сначала увидите. Пока вы не подтвердите, файлы не меняются.",
    },
  },
  uz: {
    newTask: (project) => `${project} uchun yangi vazifa`,
    waiting: "Sizni kutmoqda",
    recent: "Oxirgi vazifalar",
    review: "Koʻrib chiqish",
    reviewTask: (title) => `Koʻrib chiqish: ${title}`,
    reasons: {
      decisions: (count) => `${count} ta tasdiq kerak`,
      outcomes: (count) => `${count} ta natijani tekshirish kerak`,
      unfinished: (count) => `Tasdiqlangan ${count} ta qadam tugamagan`,
      interrupted: () => "Tugamasdan toʻxtab qolgan",
      ready: () => "Davom ettirish mumkin",
    },
    loadingProject: "Loyiha yuklanmoqda…",
    projectsFailed: "Loyihalaringizni yuklab boʻlmadi",
    previewTitle: "Kloster kompyuterdagi ilovada ishlaydi",
    previewDetail:
      "Bu interfeysning brauzerdagi koʻrinishi. Loyiha, model va vazifalar uchun ilova kerak, shuning uchun bu yerda fayl oʻqib yoki vazifa yuborib boʻlmaydi.",
    setup: {
      title: "Kodingiz bilan ishlashga tayyorlaymiz",
      steps: "Tayyorlash qadamlari",
      skip: "Hozircha oʻtkazib yuborish",
      done: "tayyor",
      chooseFolder: "Loyiha papkasini tanlang",
      chooseFolderDetail: "Kloster faqat siz tanlagan papka ichida ishlaydi.",
      chooseFolderAction: "Papkani tanlash",
      folderChosen: "Loyiha papkasi tanlandi",
      changeFolder: "Almashtirish",
      firstTask: "Birinchi vazifani yozing",
      firstTaskDetail:
        "Har bir oʻzgarishni avval koʻrasiz. Siz tasdiqlamaguningizcha fayllarga tegilmaydi.",
    },
  },
});
