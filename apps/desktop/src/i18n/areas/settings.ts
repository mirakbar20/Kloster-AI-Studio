import { translations } from "@/i18n/translate";

export const settings = translations({
  en: {
    title: "Settings",
    tabsLabel: "Settings sections",
    tabGeneral: "General",
    tabSafety: "Safety",
    tabHelp: "Help",
    defaultMode: "Mode for new tasks",
    defaultModeDetail: "Ask, Edit, or Agent is selected when you start a new task.",
    shortcutsTitle: "Keyboard shortcuts",
    shortcutNewTask: "New task",
    shortcutSettings: "Settings",
    shortcutSidebar: "Show or hide the menu",
    shortcutSidePanel: "Show or hide the side panel",
    currentModel: "Current model",
    currentModelDetail: "Used for new tasks. You can change it in any task.",
    safetyAutopilotNote:
      "Autopilot is off by default. Turn it on only in a task toolbar, where you must accept the risk. It works only in that task, waits at the task limits, and turns off at an error, an unknown outcome, or when the app closes.",
    safetyAutopilotOn: "Autopilot is on for one task. Turn it off in the toolbar of that task.",
    limitsTitle: "Task limits",
    limitsEdit: "Edit: 10 steps and 40 tool actions.",
    limitsAgent: "Agent: 25 steps and 100 tool actions. Continue shows how much more it allows.",
    supportTitle: "Support",
    supportDetail: "Questions, bugs, and ideas: write to us.",
    privacyTitle: "Privacy and network",
    privacyLocal: "Tasks, projects, and settings stay in the local database on this computer.",
    privacyNoTracking:
      "No account, analytics, or telemetry. A problem report leaves only when you copy or email it.",
    privacyNetwork:
      "Your model provider, the MCP servers you add, the sites of pages you allow, and GitHub for update checks receive network requests. Nothing is sent to Kloster.",
    language: "Language",
    languageDetail: "The model still answers in the language you write in.",
    modelsTitle: "Models and keys",
    modelsDetail:
      "Connect a model with your own key. Keys stay in your computer's password vault. Kloster never shows them again and never writes them to its database or logs.",
    approvalsTitle: "What normally needs your approval",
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
        title: "Actions of MCP servers",
        detail:
          "You see the server, the action, and all the data first, and your system asks once more.",
      },
      {
        title: "Pages on the web",
        detail: "You see the whole address first, and your system asks once more.",
      },
      {
        title: "Long tasks",
        detail: "A task stops after a set number of steps and asks whether to go on.",
      },
    ],
    viewTitle: "View",
    reduceMotion: "Reduce motion",
    reduceMotionDetail: "Turns off most animations.",
    newYearLook: "New Year look",
    newYearLookDetail: "Lights, caps, and a little snow until 14 January.",
    reset: "Reset the view",
    resetDetail:
      "Resets the menu, side panel, mode for new tasks, reduced motion, and Autopilot. Language, model, and tasks stay as they are.",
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
    tabsLabel: "Разделы настроек",
    tabGeneral: "Общие",
    tabSafety: "Безопасность",
    tabHelp: "Помощь",
    defaultMode: "Режим для новых задач",
    defaultModeDetail:
      "Какой режим — Вопрос, Правка или Задание — выбирать при создании новой задачи.",
    shortcutsTitle: "Горячие клавиши",
    shortcutNewTask: "Новая задача",
    shortcutSettings: "Настройки",
    shortcutSidebar: "Показать или скрыть меню",
    shortcutSidePanel: "Показать или скрыть боковую панель",
    currentModel: "Текущая модель",
    currentModelDetail: "Используется для новых задач. Её можно сменить в любой задаче.",
    safetyAutopilotNote:
      "Автопилот по умолчанию выключен. Включайте его только на панели задачи, где нужно принять риск. Он работает только в этой задаче, ждёт вас на лимитах и выключается при ошибке, неизвестном исходе или закрытии приложения.",
    safetyAutopilotOn:
      "Автопилот включён в одной задаче. Выключить его можно на панели этой задачи.",
    limitsTitle: "Лимиты задач",
    limitsEdit: "Правка: 10 шагов и 40 действий с инструментами.",
    limitsAgent:
      "Задание: 25 шагов и 100 действий с инструментами. «Продолжить» показывает, сколько ещё доступно.",
    supportTitle: "Поддержка",
    supportDetail: "Вопросы, ошибки и идеи: напишите нам.",
    privacyTitle: "Конфиденциальность и сеть",
    privacyLocal:
      "Задачи, проекты и настройки хранятся в локальной базе данных на этом компьютере.",
    privacyNoTracking:
      "Без аккаунта, аналитики и телеметрии. Отчёт о проблеме уходит только тогда, когда вы скопируете или отправите его сами.",
    privacyNetwork:
      "Запросы в сеть получают только ваш сервис с моделью, добавленные вами MCP-серверы, сайты разрешённых вами страниц и GitHub при проверке обновлений. В Kloster ничего не отправляется.",
    language: "Язык",
    languageDetail: "Модель по-прежнему отвечает на том языке, на котором вы пишете.",
    modelsTitle: "Модели и ключи",
    modelsDetail:
      "Подключите модель своим ключом. Ключи хранятся в хранилище паролей вашего компьютера. Kloster больше не показывает их и не записывает в свою базу и журналы.",
    approvalsTitle: "Что обычно требует вашего подтверждения",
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
        title: "Действия MCP-серверов",
        detail:
          "Сначала вы видите сервер, действие и все данные, а потом система спрашивает ещё раз.",
      },
      {
        title: "Страницы из интернета",
        detail: "Сначала вы видите весь адрес, и система спрашивает ещё раз.",
      },
      {
        title: "Долгие задачи",
        detail: "После заданного числа шагов задача останавливается и спрашивает, продолжать ли.",
      },
    ],
    viewTitle: "Вид",
    reduceMotion: "Меньше движения",
    reduceMotionDetail: "Отключает большую часть анимаций.",
    newYearLook: "Новогодний вид",
    newYearLookDetail: "Гирлянда, шапки и немного снега до 14 января.",
    reset: "Сбросить вид",
    resetDetail:
      "Сбрасывает меню, боковую панель, режим новых задач, меньше движения и автопилот. Язык, модель и задачи остаются как есть.",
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
    tabsLabel: "Sozlamalar boʻlimlari",
    tabGeneral: "Umumiy",
    tabSafety: "Xavfsizlik",
    tabHelp: "Yordam",
    defaultMode: "Yangi vazifalar uchun ish turi",
    defaultModeDetail: "Yangi vazifa boshlanganda Savol, Tahrir yoki Topshiriq tanlanadi.",
    shortcutsTitle: "Klaviatura tugmalari",
    shortcutNewTask: "Yangi vazifa",
    shortcutSettings: "Sozlamalar",
    shortcutSidebar: "Menyuni koʻrsatish yoki yashirish",
    shortcutSidePanel: "Yon panelni koʻrsatish yoki yashirish",
    currentModel: "Joriy model",
    currentModelDetail:
      "Yangi vazifalar uchun ishlatiladi. Uni har qanday vazifada oʻzgartirish mumkin.",
    safetyAutopilotNote:
      "Avtopilot sukut boʻyicha oʻchirilgan. Uni faqat vazifa panelida yoqing — u yerda xavfni qabul qilish kerak. U faqat shu vazifada ishlaydi, chegaralarda sizni kutadi va xato, nomaʼlum natija yoki ilova yopilganda oʻchadi.",
    safetyAutopilotOn: "Avtopilot bitta vazifada yoqilgan. Uni oʻsha vazifa panelida oʻchiring.",
    limitsTitle: "Vazifa chegaralari",
    limitsEdit: "Tahrir: 10 qadam va 40 ta vosita amali.",
    limitsAgent:
      "Topshiriq: 25 qadam va 100 ta vosita amali. «Davom etish» yana qancha qolganini koʻrsatadi.",
    supportTitle: "Qoʻllab-quvvatlash",
    supportDetail: "Savollar, xatolar va takliflar: bizga yozing.",
    privacyTitle: "Maxfiylik va tarmoq",
    privacyLocal:
      "Vazifalar, loyihalar va sozlamalar shu kompyuterdagi mahalliy maʼlumotlar bazasida saqlanadi.",
    privacyNoTracking:
      "Hisob, analitika va telemetriya yoʻq. Muammo hisoboti faqat siz uni nusxalab yoki oʻzingiz yuborganda chiqadi.",
    privacyNetwork:
      "Tarmoq soʻrovlarini faqat siz ulagan model xizmati, siz qoʻshgan MCP-serverlar, siz ruxsat bergan sahifalar saytlari va yangilanishni tekshirishda GitHub oladi. Klosterga hech narsa yuborilmaydi.",
    language: "Til",
    languageDetail: "Model baribir siz yozgan tilda javob beradi.",
    modelsTitle: "Modellar va kalitlar",
    modelsDetail:
      "Modelni oʻz kalitingiz bilan ulang. Kalitlar kompyuteringizning parollar omborida turadi. Kloster ularni qayta koʻrsatmaydi, bazasiga va jurnallariga yozmaydi.",
    approvalsTitle: "Odatda sizning tasdigʻingiz kerak boʻlgan narsalar",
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
        title: "MCP-serverlar amallari",
        detail:
          "Avval server, amal va barcha maʼlumotni koʻrasiz, keyin tizim yana bir marta soʻraydi.",
      },
      {
        title: "Internetdagi sahifalar",
        detail: "Avval butun manzilni koʻrasiz va tizim yana bir marta soʻraydi.",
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
    newYearLook: "Yangi yil koʻrinishi",
    newYearLookDetail: "14-yanvargacha girlanda, qalpoqlar va biroz qor.",
    reset: "Koʻrinishni tiklash",
    resetDetail:
      "Menyu, yon panel, yangi vazifa ish turi, kam harakat va avtopilotni tiklaydi. Til, model va vazifalar oʻzgarishsiz qoladi.",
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
