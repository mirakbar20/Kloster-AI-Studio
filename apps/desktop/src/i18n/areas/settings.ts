import { translations } from "@/i18n/translate";

export const settings = translations({
  en: {
    title: "Settings",
    language: "Language",
    languageDetail: "The model still answers in the language you write in.",
    modelsTitle: "Models and keys",
    modelsDetail:
      "Connect a model with your own key. Keys stay in your computer's password vault. Kloster never shows them again and never writes them to its database or logs.",
    approvalsTitle: "What always needs your approval",
    approvals: [
      {
        title: "Changes to files",
        detail: "You see what changes, line by line, before anything is written.",
      },
      {
        title: "Commands",
        detail:
          "You see the full command first, and your system asks once more. A command is not limited to the project folder.",
      },
      {
        title: "Long tasks",
        detail: "A task stops after a set number of steps and asks whether to go on.",
      },
    ],
    viewTitle: "View",
    reduceMotion: "Reduce motion",
    reduceMotionDetail: "Turns off most animations.",
    reset: "Reset the view",
    resetDetail: "Puts the menu, the side panel and the way of working back as they were at first.",
    resetAction: "Reset",
    aboutTitle: "About Kloster",
    version: "Version",
    runsAs: "Runs as",
    desktopApp: "Desktop app",
    browserPreview: "Browser preview",
    checking: "Checking…",
    system: "System",
    data: "Your data",
    dataDetail: "Tasks and settings stay on this computer. No account is needed.",
    early: "This is an early version. Some things may still change or break.",
  },
  ru: {
    title: "Настройки",
    language: "Язык",
    languageDetail: "Модель по-прежнему отвечает на том языке, на котором вы пишете.",
    modelsTitle: "Модели и ключи",
    modelsDetail:
      "Подключите модель своим ключом. Ключи хранятся в хранилище паролей вашего компьютера. Kloster больше не показывает их и не записывает в свою базу и журналы.",
    approvalsTitle: "На что всегда нужно ваше согласие",
    approvals: [
      {
        title: "Изменения в файлах",
        detail: "Вы видите изменения построчно до того, как что-то будет записано.",
      },
      {
        title: "Команды",
        detail:
          "Сначала вы видите команду целиком, затем система спрашивает ещё раз. Команда может выйти за пределы папки проекта.",
      },
      {
        title: "Долгие задачи",
        detail: "После заданного числа шагов задача останавливается и спрашивает, продолжать ли.",
      },
    ],
    viewTitle: "Вид",
    reduceMotion: "Меньше движения",
    reduceMotionDetail: "Отключает большую часть анимаций.",
    reset: "Сбросить вид",
    resetDetail: "Возвращает меню, боковую панель и способ работы к начальным настройкам.",
    resetAction: "Сбросить",
    aboutTitle: "О Kloster",
    version: "Версия",
    runsAs: "Запущено как",
    desktopApp: "Приложение",
    browserPreview: "Просмотр в браузере",
    checking: "Проверяем…",
    system: "Система",
    data: "Ваши данные",
    dataDetail: "Задачи и настройки остаются на этом компьютере. Аккаунт не нужен.",
    early: "Это ранняя версия. Что-то ещё может измениться или сломаться.",
  },
  uz: {
    title: "Sozlamalar",
    language: "Til",
    languageDetail: "Model baribir siz yozgan tilda javob beradi.",
    modelsTitle: "Modellar va kalitlar",
    modelsDetail:
      "Modelni oʻz kalitingiz bilan ulang. Kalitlar kompyuteringizning parollar omborida turadi. Kloster ularni qayta koʻrsatmaydi, bazasiga va jurnallariga yozmaydi.",
    approvalsTitle: "Nimaga doim sizning ruxsatingiz kerak",
    approvals: [
      {
        title: "Fayllardagi oʻzgarishlar",
        detail: "Biror narsa yozilishidan oldin oʻzgarishni qatorma-qator koʻrasiz.",
      },
      {
        title: "Buyruqlar",
        detail:
          "Avval buyruqni toʻliq koʻrasiz, keyin tizim yana bir marta soʻraydi. Buyruq loyiha papkasidan tashqariga ham chiqa oladi.",
      },
      {
        title: "Uzoq vazifalar",
        detail:
          "Vazifa belgilangan qadamlardan keyin toʻxtaydi va davom etish-etmaslikni soʻraydi.",
      },
    ],
    viewTitle: "Koʻrinish",
    reduceMotion: "Harakatni kamaytirish",
    reduceMotionDetail: "Animatsiyalarning koʻpini oʻchiradi.",
    reset: "Koʻrinishni tiklash",
    resetDetail: "Menyu, yon panel va ish turini boshlangʻich holatiga qaytaradi.",
    resetAction: "Tiklash",
    aboutTitle: "Kloster haqida",
    version: "Versiya",
    runsAs: "Qanday ishlayapti",
    desktopApp: "Kompyuter ilovasi",
    browserPreview: "Brauzerdagi koʻrinish",
    checking: "Tekshirilmoqda…",
    system: "Tizim",
    data: "Maʼlumotlaringiz",
    dataDetail: "Vazifalar va sozlamalar shu kompyuterda qoladi. Hisob ochish shart emas.",
    early: "Bu dastlabki versiya. Baʼzi narsalar hali oʻzgarishi yoki buzilishi mumkin.",
  },
});
