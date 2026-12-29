import { translations } from "../languages";

export const home = translations({
  en: {
    pageTitle: "Kloster AI Studio: free AI coding app for Windows, macOS, and Linux",
    description:
      "A desktop app for coding with AI. It works in the folder you choose, with your own key, and shows every file change and command before anything happens.",
    title: ["Your code.", "Your rules."],
    motion: { stop: "Stop the motion", start: "Start the motion" },
    intro:
      "Kloster AI Studio is a desktop app. It works in the project folder that you choose, with your own AI key, and shows you every change and every command first.",
    introShort:
      "An app for your computer. The AI works in your project, and you see every change first.",
    windowAlt:
      "The app window with the task “Check the login form”. The proposed change to login-form.ts has one removed line and seven added lines, and below it are the buttons Approve change and Reject.",
    windowCaption: "The desktop app, version 0.2.3, with an example project.",
    start: {
      title: "Start in three steps",
      lead: "The app leads you through them when you open it for the first time.",
      alt: "The step Connect a model: a choice between Claude, ChatGPT, Gemini, OpenRouter, Ollama, and another server, and a field for the key.",
      steps: [
        {
          title: "Choose a project folder",
          text: "Pick the folder with your code. The app works only inside it and does not upload it.",
        },
        {
          title: "Connect a model",
          text: "You need a key from the company that makes the model, and you pay that company directly. Sign in on one of these pages, create a key, and paste it into the app:",
        },
        {
          title: "Write the first task",
          text: "Say what to build, fix, or explain. You see every change first, and no file is touched until you approve.",
        },
      ],
      noKey: "No key? Use a model on your own computer",
    },
    rule: {
      title: "Not a line without you",
      lead: "Press the buttons. The app works in the same two steps: you approve a change, then you write it to the file. Until then, the file on the disk stays as it was.",
    },
    terminal: {
      title: "The terminal of this page",
      name: "terminal of the site",
      hello: "Hello!",
      command: "Command",
      facts: [
        ["Key", "in the password vault of your system"],
        ["Code", "in your folder"],
        ["Models", "Claude, ChatGPT, Gemini, OpenRouter, Ollama, or your own server"],
        ["Request", "straight to the company you chose"],
        ["Ads", "none in the app"],
        ["Languages", "English, Russian, Uzbek, Spanish, Turkish, Chinese"],
        ["Systems", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      where your key is\nmcp       servers and skills\nmorning   the day begins\nnoon      the sun is high\nsunset    the lights go on\nnight     northern lights\nget       download\nclear     clear the screen",
        keys: "Windows, macOS, or Linux keeps the key itself. The app never shows it again.",
        mcp: "MCP servers and skills work in Edit and Agent. Each call to a server waits for your approval.",
        morning: "Good morning.",
        noon: "It is noon.",
        sunset: "Sunset. The lights are on in the cloister.",
        night: "Good night.",
        get: "The button is below.",
        unknown: "There is no such command. Type help.",
      },
    },
    final: {
      title: "The computer is yours again",
      button: "Download Kloster",
      systems: "Windows, macOS, and Linux",
    },
    modes: {
      title: "Three modes, one rule",
      lead: "Choose how much the model may look at and propose. By default, none of them writes a file or runs a command without you. Only Autopilot does, and you have to turn it on yourself.",
      facts: {
        reads: "Reads",
        rounds: "Works for",
      },
      list: [
        {
          name: "Ask",
          text: "Ask about code that you attach yourself. The model answers and touches nothing.",
          example: "“Why does this test fail on Windows?”",
          reads: "Files you attach",
          rounds: "One answer",
        },
        {
          name: "Edit",
          text: "One clear change. You see every line first, then you decide.",
          example: "“Add a loading state to the orders page.”",
          reads: "The project folder",
          rounds: "Up to 10 rounds",
        },
        {
          name: "Agent",
          text: "Work in several steps. The model reads the project and proposes. Files and commands wait for you.",
          example: "“Move the date helpers into one file and keep all imports working.”",
          reads: "The project folder, with a plan",
          rounds: "Up to 25 rounds",
        },
      ],
      link: "Which mode fits your task",
    },
    models: {
      title: "You choose the model",
      lead: "The app has no model of its own. You connect one in one of these ways, and you can change it at any time.",
      facts: { key: "Key", price: "Price" },
      list: [
        {
          name: "Straight from the company",
          models: "Claude, ChatGPT, Gemini" as string | null,
          text: "Requests go to Anthropic, OpenAI, or Google, with nobody in between.",
          key: "From the page of the company",
          price: "You pay the company for what you use",
        },
        {
          name: "Many companies at once",
          models: "OpenRouter" as string | null,
          text: "Hundreds of models after one sign-in. Your requests go through OpenRouter to the company that runs the model.",
          key: "You sign in in the browser",
          price: "Some models are free, with a daily limit",
        },
        {
          name: "On your own computer",
          models: "Ollama, LM Studio" as string | null,
          text: "Requests do not leave the computer. Small models make more mistakes and need patience.",
          key: "Not needed",
          price: "Free",
        },
        {
          name: "Another server",
          models: null as string | null,
          text: "The addresses of these services are ready. You can also enter your own server if it is compatible with the OpenAI API. One can be connected at a time.",
          key: "From the service, or none for your own server",
          price: "Set by the service",
        },
      ],
      link: "How to connect a model, step by step",
    },
    command: {
      title: "You see the whole command, also the part that hides",
      lead: "Long gaps and invisible characters can push the end of a command out of view. The app shows each argument on its own line and marks what you could not see.",
      cut: "In a window that cuts the line",
      whole: "In Kloster AI Studio",
      spaces: "[180 spaces]",
      link: "How to check a command before an AI runs it",
    },
    data: {
      title: "What stays with you and what leaves",
      lead: "The app sends your code only to the AI provider that you connect. There is no Kloster server in between.",
      staysTitle: "Stays on your computer",
      stays: [
        "Your project files",
        "Chats and command output, in one database file",
        "Your provider keys, in the password vault of the system",
      ],
      leavesTitle: "Goes to your AI provider",
      leaves: [
        "Your message, and in Ask mode the chat before it",
        "Files that you attach and parts that the model asks to read",
        "The output of commands that you ran for it",
      ],
      link: "The full list, and how to delete your data",
    },
    project: {
      title: "Looking at a project does not start its programs",
      git: "A Git repository can name programs that Git starts by itself, even for a simple status check. The Git tab switches those off before it looks. If it cannot, it stops and says so.",
      secrets:
        "Files that usually hold secrets, such as private keys and files named .env, are hidden from the file list and from the model.",
      link: "How to open a repository that you do not trust",
    },
    limits: {
      title: "What it does not do yet",
      lead: "This is version 0.2.3. Know these limits before you use it for real work.",
      unpublished: {
        title: "There is no public installer.",
        text: "The installers work in our tests, but they are not out yet. For now, you build the app yourself.",
      },
      unsigned: {
        title: "Your system warns you at the first start.",
        text: "Not all installers are signed yet. The download page says what you will see and how to check the file.",
      },
      list: [
        {
          title: "Commands are not sandboxed.",
          text: "A command that you approve runs with your user account and can reach other folders and the network.",
        },
        {
          title: "The chat database is not encrypted.",
          text: "Use the disk encryption of your system to protect it.",
        },
        {
          title: "Windows is tested most.",
          text: "On macOS and Linux, automatic tests install, start, and remove the app. Few people have used it there.",
        },
      ],
    },
    guides: {
      title: "Guides for working with AI on code",
      lead: "They are useful with any assistant, not only with this one.",
      all: "All guides",
    },
    questions: {
      title: "Questions",
      list: [
        {
          question: "What does it cost?",
          answer:
            "The app is free. With your own key, you need no account, and your AI provider charges you for what you use.",
        },
        {
          question: "Can it use my MCP servers and skills?",
          answer:
            "Yes, in Edit and Agent. Add a server by hand or paste the mcpServers text from another app. Each call to a server waits for your approval, like a command. Servers that need an OAuth sign-in do not work yet.",
        },
        {
          question: "Can it change a file while I am not looking?",
          answer:
            "Not through the app's file tools, unless you turn on Autopilot for a task. Without it, they write only after you approve a change and then choose “Write to file”. A command is different: once you approve and run it, it can do whatever that program does.",
        },
        {
          question: "What if I edit the file while a change is waiting?",
          answer:
            "The app compares the file with the version that the change was made for. If they differ, it refuses to write, and your edit stays.",
        },
        {
          question: "Does it replace my editor?",
          answer:
            "No. It shows files and changes, but it has no code editor. Most people will keep their editor open next to it.",
        },
      ],
    },
  },
  ru: {
    pageTitle: "Kloster AI Studio: бесплатное приложение с ИИ для кода",
    description:
      "Приложение для работы с кодом вместе с ИИ. Работает в выбранной папке, с вашим ключом, и показывает каждое изменение и каждую команду до того, как что-то произойдёт.",
    title: ["Ваш код.", "Ваши правила."],
    motion: { stop: "Остановить движение", start: "Включить движение" },
    intro:
      "Kloster AI Studio — приложение для компьютера. Оно работает в папке проекта, которую вы выбрали, с вашим ключом ИИ и сначала показывает каждое изменение и каждую команду.",
    introShort:
      "Приложение для компьютера. ИИ работает в вашем проекте, а каждое изменение вы видите заранее.",
    windowAlt:
      "Окно приложения с задачей «Проверка формы входа». В предложенном изменении файла login-form.ts одна строка удалена и семь добавлены, под ним кнопки «Одобрить изменение» и «Отклонить».",
    windowCaption: "Приложение, версия 0.2.3, с примером проекта.",
    start: {
      title: "Начать можно за три шага",
      lead: "При первом запуске приложение само проведёт вас по ним.",
      alt: "Шаг «Подключите модель»: выбор между Claude, ChatGPT, Gemini, OpenRouter, Ollama и другим сервером и поле для ключа.",
      steps: [
        {
          title: "Выберите папку проекта",
          text: "Укажите папку с вашим кодом. Приложение работает только внутри неё и никуда её не загружает.",
        },
        {
          title: "Подключите модель",
          text: "Нужен ключ от компании, которая делает модель. Платите вы тоже напрямую ей. Войдите на одной из этих страниц, создайте ключ и вставьте его в приложение:",
        },
        {
          title: "Напишите первую задачу",
          text: "Скажите, что сделать, исправить или объяснить. Каждое изменение вы сначала увидите. Пока вы не одобрите, файлы не меняются.",
        },
      ],
      noKey: "Нет ключа? Подключите модель на своём компьютере",
    },
    rule: {
      title: "Без вас ни строчки",
      lead: "Нажмите на кнопки. Приложение работает в те же два шага: вы одобряете изменение, потом записываете его в файл. До этого файл на диске прежний.",
    },
    terminal: {
      title: "Терминал этой страницы",
      name: "терминал сайта",
      hello: "Привет!",
      command: "Команда",
      facts: [
        ["Ключ", "в хранилище паролей системы"],
        ["Код", "в вашей папке"],
        ["Модели", "Claude, ChatGPT, Gemini, OpenRouter, Ollama или свой сервер"],
        ["Запрос", "напрямую выбранной компании"],
        ["Реклама", "в приложении её нет"],
        ["Языки", "русский, узбекский, английский, испанский, турецкий, китайский"],
        ["Системы", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      где лежит ваш ключ\nmcp       серверы и скиллы\nmorning   утро\nnoon      день\nsunset    закат\nnight     северное сияние\nget       скачать\nclear     очистить экран",
        keys: "Ключ хранит сама система: Windows, macOS или Linux. Приложение его больше не показывает.",
        mcp: "Серверы MCP и скиллы работают в режимах «Правка» и «Задание». Каждый вызов сервера ждёт вашего одобрения.",
        morning: "Утро.",
        noon: "День.",
        sunset: "Закат. В монастыре зажгли свет.",
        night: "Ночь.",
        get: "Кнопка ниже.",
        unknown: "Нет такой команды. Наберите help.",
      },
    },
    final: {
      title: "Компьютер снова ваш",
      button: "Скачать Kloster",
      systems: "Windows, macOS и Linux",
    },
    modes: {
      title: "Три режима, одно правило",
      lead: "Вы выбираете, сколько модель может смотреть и предлагать. По умолчанию ни в одном режиме она не запишет файл и не запустит команду без вас. Так делает только автопилот, и включить его можете только вы.",
      facts: {
        reads: "Что читает",
        rounds: "Сколько работает",
      },
      list: [
        {
          name: "Вопрос",
          text: "Спросите о коде, который добавили сами. Модель отвечает и ничего не трогает.",
          example: "«Почему этот тест падает в Windows?»",
          reads: "Файлы, которые вы добавили",
          rounds: "Один ответ",
        },
        {
          name: "Правка",
          text: "Одно понятное изменение. Сначала вы видите каждую строку, потом решаете.",
          example: "«Добавь индикатор загрузки на страницу заказов».",
          reads: "Папку проекта",
          rounds: "До 10 шагов",
        },
        {
          name: "Задание",
          text: "Работа в несколько шагов. Модель читает проект и предлагает. Файлы и команды ждут вашего решения.",
          example: "«Собери функции для дат в один файл, чтобы все импорты работали».",
          reads: "Папку проекта, по плану",
          rounds: "До 25 шагов",
        },
      ],
      link: "Какой режим подходит для вашей задачи",
    },
    models: {
      title: "Модель выбираете вы",
      lead: "Своей модели в приложении нет. Подключите её одним из этих способов, а поменять можно в любой момент.",
      facts: { key: "Ключ", price: "Цена" },
      list: [
        {
          name: "Напрямую у компании",
          models: "Claude, ChatGPT, Gemini",
          text: "Запросы идут в Anthropic, OpenAI или Google без посредников.",
          key: "На странице компании",
          price: "Платите компании за то, что израсходовали",
        },
        {
          name: "Много компаний сразу",
          models: "OpenRouter",
          text: "Сотни моделей после одного входа. Запросы идут через OpenRouter в компанию, у которой работает модель.",
          key: "Вход через браузер",
          price: "Часть моделей бесплатна, но с дневным пределом",
        },
        {
          name: "На вашем компьютере",
          models: "Ollama, LM Studio",
          text: "Запросы не покидают компьютер. Маленькие модели чаще ошибаются и отвечают не сразу.",
          key: "Не нужен",
          price: "Бесплатно",
        },
        {
          name: "Другой сервер",
          models: null,
          text: "Адреса этих служб уже готовы. Можно указать и свой сервер, если он совместим с API OpenAI. Одновременно подключается один.",
          key: "У самой службы, а своему серверу можно без ключа",
          price: "Её назначает служба",
        },
      ],
      link: "Как подключить модель, по шагам",
    },
    command: {
      title: "Вы видите команду целиком, даже то, что прячется",
      lead: "Длинные пробелы и невидимые символы могут увести конец команды из виду. Приложение показывает каждый аргумент на отдельной строке и помечает то, чего не видно.",
      cut: "В окне, которое обрезает строку",
      whole: "В Kloster AI Studio",
      spaces: "[180 пробелов]",
      link: "Как проверить команду, прежде чем ИИ её запустит",
    },
    data: {
      title: "Что остаётся у вас, а что уходит",
      lead: "Приложение отправляет ваш код только той компании, чью модель вы подключили. Сервера Kloster между вами нет.",
      staysTitle: "Остаётся на компьютере",
      stays: [
        "Файлы вашего проекта",
        "Переписка и вывод команд, в одном файле базы данных",
        "Ваши ключи, в хранилище паролей системы",
      ],
      leavesTitle: "Уходит владельцу модели",
      leaves: [
        "Ваше сообщение, а в режиме «Вопрос» и переписка до него",
        "Файлы, которые вы добавили, и части, которые модель попросила прочитать",
        "Вывод команд, которые вы для неё запустили",
      ],
      link: "Полный список и как удалить свои данные",
    },
    project: {
      title: "Просмотр проекта не запускает его программы",
      git: "В репозитории Git могут быть указаны программы, которые Git запускает сам, даже при простой проверке состояния. Вкладка Git сначала их отключает. Если это не удаётся, она останавливается и сообщает об этом.",
      secrets:
        "Файлы, в которых обычно лежат секреты, например закрытые ключи и файлы .env, не видны ни в списке файлов, ни модели.",
      link: "Как открыть репозиторий, которому вы не доверяете",
    },
    limits: {
      title: "Чего приложение пока не умеет",
      lead: "Это версия 0.2.3. Узнайте об ограничениях до того, как использовать её в настоящей работе.",
      unpublished: {
        title: "Готового установщика пока нет.",
        text: "Установщики работают в наших тестах, но ещё не вышли. Пока приложение нужно собрать самому.",
      },
      unsigned: {
        title: "При первом запуске система вас предупредит.",
        text: "Пока подписаны не все установщики. На странице загрузки написано, что вы увидите и как проверить файл.",
      },
      list: [
        {
          title: "Команды не изолированы.",
          text: "Одобренная команда работает от вашего имени и может добраться до других папок и до сети.",
        },
        {
          title: "База переписки не зашифрована.",
          text: "Чтобы защитить её, включите шифрование диска в своей системе.",
        },
        {
          title: "Лучше всего проверена Windows.",
          text: "На macOS и Linux автоматические тесты устанавливают, запускают и удаляют приложение. Людей, которые там работали, пока мало.",
        },
      ],
    },
    guides: {
      title: "Инструкции о работе с ИИ над кодом",
      lead: "Они пригодятся с любым помощником, не только с этим.",
      all: "Все инструкции",
    },
    questions: {
      title: "Вопросы",
      list: [
        {
          question: "Сколько это стоит?",
          answer:
            "Приложение бесплатное. Со своим ключом аккаунт не нужен, а за использование модели вы платите её владельцу.",
        },
        {
          question: "Можно ли подключить свои серверы MCP и скиллы?",
          answer:
            "Да, в режимах «Правка» и «Задание». Добавьте сервер вручную или вставьте текст mcpServers из другого приложения. Каждый вызов сервера ждёт вашего одобрения, как команда. Серверы, которым нужен вход через OAuth, пока не работают.",
        },
        {
          question: "Может ли оно изменить файл, пока я не смотрю?",
          answer:
            "Через свои файловые функции — нет, если вы не включили для задачи автопилот. Без него они пишут только после того, как вы одобрили изменение и нажали «Записать в файл». С командой иначе: после одобрения и запуска она делает всё, что умеет эта программа.",
        },
        {
          question: "Что, если я правлю файл, пока изменение ждёт?",
          answer:
            "Приложение сравнивает файл с той версией, для которой сделано изменение. Если они различаются, оно ничего не записывает, и ваша правка остаётся.",
        },
        {
          question: "Заменяет ли оно мой редактор?",
          answer:
            "Нет. Приложение показывает файлы и изменения, но редактора кода в нём нет. Удобнее держать свой редактор открытым рядом.",
        },
      ],
    },
  },
  uz: {
    pageTitle: "Kloster AI Studio: kod yozish uchun bepul AI dastur",
    description:
      "Kod ustida sunʼiy intellekt bilan ishlash uchun dastur. Siz tanlagan papkada, sizning kalitingiz bilan ishlaydi va har bir oʻzgarish hamda buyruqni oldindan koʻrsatadi.",
    title: ["Kod sizniki.", "Qoida ham."],
    motion: { stop: "Harakatni toʻxtatish", start: "Harakatni yoqish" },
    intro:
      "Kloster AI Studio kompyuterda ishlaydi. U siz tanlagan loyiha papkasida, sizning AI kalitingiz bilan ishlaydi va har bir oʻzgarish hamda buyruqni avval sizga koʻrsatadi.",
    introShort:
      "Kompyuter uchun dastur. AI loyihangizda ishlaydi, har bir oʻzgarishni esa avval siz koʻrasiz.",
    windowAlt:
      "Dastur oynasida «Kirish formasini tekshirish» vazifasi. login-form.ts uchun taklif qilingan oʻzgarishda bir qator oʻchirilgan, yetti qator qoʻshilgan, pastida «Oʻzgarishni tasdiqlash» va «Rad etish» tugmalari bor.",
    windowCaption: "Dasturning 0.2.3 versiyasi, misol uchun olingan loyiha bilan.",
    start: {
      title: "Uch qadamda boshlang",
      lead: "Birinchi marta ochganingizda dasturning oʻzi shu qadamlardan olib oʻtadi.",
      alt: "«Modelni ulang» qadami: Claude, ChatGPT, Gemini, OpenRouter, Ollama yoki boshqa serverni tanlash va kalit uchun maydon.",
      steps: [
        {
          title: "Loyiha papkasini tanlang",
          text: "Kodingiz turgan papkani koʻrsating. Dastur faqat shu papka ichida ishlaydi va uni hech qayerga yuklamaydi.",
        },
        {
          title: "Modelni ulang",
          text: "Sizga model egasidan olingan kalit kerak. Toʻlov ham toʻgʻridan-toʻgʻri unga boradi. Quyidagi sahifalardan biriga kiring, kalit yarating va uni dasturga qoʻying:",
        },
        {
          title: "Birinchi vazifani yozing",
          text: "Nimani yaratish, tuzatish yoki tushuntirish kerakligini yozing. Har bir oʻzgarishni avval koʻrasiz. Siz tasdiqlamaguningizcha fayllarga tegilmaydi.",
        },
      ],
      noKey: "Kalit yoʻqmi? Oʻz kompyuteringizdagi modelni ulang",
    },
    rule: {
      title: "Sizsiz bir qator ham yozilmaydi",
      lead: "Tugmalarni bosing. Dastur ham shu ikki qadamda ishlaydi: oʻzgarishni tasdiqlaysiz, keyin faylga yozasiz. Ungacha diskdagi fayl oʻzgarmaydi.",
    },
    terminal: {
      title: "Shu sahifaning terminali",
      name: "sayt terminali",
      hello: "Salom!",
      command: "Buyruq",
      facts: [
        ["Kalit", "tizimning parollar omborida"],
        ["Kod", "sizning papkangizda"],
        ["Modellar", "Claude, ChatGPT, Gemini, OpenRouter, Ollama yoki oʻz serveringiz"],
        ["Soʻrov", "toʻgʻridan-toʻgʻri siz tanlagan kompaniyaga"],
        ["Reklama", "dasturda yoʻq"],
        ["Tillar", "oʻzbekcha, ruscha, inglizcha, ispancha, turkcha, xitoycha"],
        ["Tizimlar", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      kalitingiz qayerda\nmcp       serverlar va skilllar\nmorning   tong\nnoon      kun oʻrtasi\nsunset    shom\nnight     qutb yogʻdusi\nget       yuklab olish\nclear     ekranni tozalash",
        keys: "Kalitni tizimning oʻzi saqlaydi: Windows, macOS yoki Linux. Dastur uni boshqa koʻrsatmaydi.",
        mcp: "MCP serverlari va skilllar Tahrir va Topshiriq usullarida ishlaydi. Serverga har bir murojaat tasdigʻingizni kutadi.",
        morning: "Tong.",
        noon: "Kun oʻrtasi.",
        sunset: "Shom. Monastirda chiroqlar yondi.",
        night: "Tun.",
        get: "Tugma pastda.",
        unknown: "Bunday buyruq yoʻq. help deb yozing.",
      },
    },
    final: {
      title: "Kompyuter yana sizniki",
      button: "Klosterni yuklab olish",
      systems: "Windows, macOS va Linux",
    },
    modes: {
      title: "Uch xil usul, bitta qoida",
      lead: "Model qancha narsani koʻrishi va taklif qilishini siz tanlaysiz. Odatda hech biri sizsiz fayl yozmaydi va buyruq ishga tushirmaydi. Buni faqat avtopilot qiladi, uni esa oʻzingiz yoqasiz.",
      facts: {
        reads: "Nimani oʻqiydi",
        rounds: "Qancha ishlaydi",
      },
      list: [
        {
          name: "Savol",
          text: "Oʻzingiz qoʻshgan kod haqida soʻrang. Model javob beradi va hech narsaga tegmaydi.",
          example: "«Bu test nega Windowsda oʻtmayapti?»",
          reads: "Siz qoʻshgan fayllarni",
          rounds: "Bitta javob",
        },
        {
          name: "Tahrir",
          text: "Bitta tushunarli oʻzgarish. Avval har bir qatorni koʻrasiz, keyin qaror qilasiz.",
          example: "«Buyurtmalar sahifasiga yuklanish belgisini qoʻsh.»",
          reads: "Loyiha papkasini",
          rounds: "Koʻpi bilan 10 qadam",
        },
        {
          name: "Topshiriq",
          text: "Bir necha qadamli ish. Model loyihani oʻqiydi va taklif qiladi. Fayllar va buyruqlar qaroringizni kutadi.",
          example:
            "«Sana bilan ishlaydigan funksiyalarni bitta faylga yigʻ, importlar buzilmasin.»",
          reads: "Loyiha papkasini, reja boʻyicha",
          rounds: "Koʻpi bilan 25 qadam",
        },
      ],
      link: "Vazifangizga qaysi usul mos keladi",
    },
    models: {
      title: "Modelni siz tanlaysiz",
      lead: "Dasturning oʻz modeli yoʻq. Uni shu yoʻllardan biri bilan ulaysiz va istalgan payt almashtirasiz.",
      facts: { key: "Kalit", price: "Narxi" },
      list: [
        {
          name: "Toʻgʻridan-toʻgʻri kompaniyadan",
          models: "Claude, ChatGPT, Gemini",
          text: "Soʻrovlar Anthropic, OpenAI yoki Googlega vositachisiz boradi.",
          key: "Kompaniya sahifasidan",
          price: "Qancha ishlatsangiz, kompaniyaga shuncha toʻlaysiz",
        },
        {
          name: "Birdaniga koʻp kompaniya",
          models: "OpenRouter",
          text: "Bir marta kirib, yuzlab modeldan tanlaysiz. Soʻrovlar OpenRouter orqali model ishlayotgan kompaniyaga boradi.",
          key: "Brauzer orqali kirasiz",
          price: "Baʼzi modellar bepul, kunlik chegarasi bor",
        },
        {
          name: "Oʻz kompyuteringizda",
          models: "Ollama, LM Studio",
          text: "Soʻrovlar kompyuterdan chiqmaydi. Kichik modellar koʻproq xato qiladi va sekinroq javob beradi.",
          key: "Kerak emas",
          price: "Bepul",
        },
        {
          name: "Boshqa server",
          models: null,
          text: "Bu xizmatlarning manzillari tayyor. OpenAI API bilan mos boʻlsa, oʻz serveringizni ham kiritishingiz mumkin. Bir vaqtda bittasi ulanadi.",
          key: "Xizmatning oʻzidan, oʻz serveringizga kalitsiz ham boʻladi",
          price: "Xizmat belgilaydi",
        },
      ],
      link: "Modelni ulash, qadamma-qadam",
    },
    command: {
      title: "Buyruqni toʻliq koʻrasiz, yashiringan qismini ham",
      lead: "Uzun boʻsh joylar va koʻrinmas belgilar buyruq oxirini koʻzdan yashirishi mumkin. Dastur har bir argumentni alohida qatorda koʻrsatadi va koʻrinmaydigan joylarni belgilaydi.",
      cut: "Qatorni kesib koʻrsatadigan oynada",
      whole: "Kloster AI Studioda",
      spaces: "[180 ta boʻsh joy]",
      link: "AI ishga tushirishidan oldin buyruqni qanday tekshirish kerak",
    },
    data: {
      title: "Nima sizda qoladi, nima tashqariga chiqadi",
      lead: "Dastur kodingizni faqat siz ulagan model egasiga yuboradi. Oʻrtada Kloster serveri yoʻq.",
      staysTitle: "Kompyuteringizda qoladi",
      stays: [
        "Loyihangiz fayllari",
        "Yozishmalar va buyruqlar natijasi, bitta baza faylida",
        "Kalitlaringiz, tizimning parollar omborida",
      ],
      leavesTitle: "Model egasiga yuboriladi",
      leaves: [
        "Xabaringiz, Savol usulida esa undan oldingi yozishmalar ham",
        "Siz qoʻshgan fayllar va model oʻqishni soʻragan qismlar",
        "Siz ishga tushirgan buyruqlar natijasi",
      ],
      link: "Toʻliq roʻyxat va maʼlumotlarni oʻchirish yoʻli",
    },
    project: {
      title: "Loyihani koʻrish uning dasturlarini ishga tushirmaydi",
      git: "Git repozitoriysida Git oʻzi ishga tushiradigan dasturlar yozilgan boʻlishi mumkin, hatto oddiy holatni tekshirishda ham. Git boʻlimi avval ularni oʻchirib qoʻyadi. Buning iloji boʻlmasa, toʻxtaydi va sizga aytadi.",
      secrets:
        "Odatda maxfiy maʼlumot turadigan fayllar, masalan yopiq kalitlar va .env fayllari, fayllar roʻyxatida ham, modelga ham koʻrinmaydi.",
      link: "Ishonchsiz repozitoriyni qanday ochish kerak",
    },
    limits: {
      title: "Hozircha nimalar yoʻq",
      lead: "Bu 0.2.3 versiyasi. Haqiqiy ishda foydalanishdan oldin shu cheklovlarni bilib oling.",
      unpublished: {
        title: "Tayyor oʻrnatgich hali yoʻq.",
        text: "Oʻrnatgichlar sinovlarimizda ishlayapti, lekin hali chiqarilmagan. Hozircha dasturni oʻzingiz yigʻishingiz kerak.",
      },
      unsigned: {
        title: "Birinchi ochilishda tizim ogohlantiradi.",
        text: "Hali hamma oʻrnatgichlar imzolanmagan. Nimani koʻrishingiz va faylni qanday tekshirish yuklab olish sahifasida yozilgan.",
      },
      list: [
        {
          title: "Buyruqlar alohida muhitga ajratilmagan.",
          text: "Siz tasdiqlagan buyruq sizning nomingizdan ishlaydi, boshqa papkalarga va internetga chiqa oladi.",
        },
        {
          title: "Yozishmalar bazasi shifrlanmagan.",
          text: "Uni himoya qilish uchun tizimingizda disk shifrlashni yoqing.",
        },
        {
          title: "Eng koʻp Windowsda sinalgan.",
          text: "macOS va Linuxda avtomatik sinovlar dasturni oʻrnatadi, ochadi va oʻchiradi. U yerda ishlatgan odamlar hali kam.",
        },
      ],
    },
    guides: {
      title: "Kod ustida AI bilan ishlash qoʻllanmalari",
      lead: "Ular faqat shu dastur bilan emas, har qanday yordamchi bilan asqotadi.",
      all: "Barcha qoʻllanmalar",
    },
    questions: {
      title: "Savollar",
      list: [
        {
          question: "Narxi qancha?",
          answer:
            "Dastur bepul. Oʻz kalitingiz bilan hisob ochish shart emas, modeldan foydalanganingiz uchun uning egasiga toʻlaysiz.",
        },
        {
          question: "MCP serverlarim va skilllarimni ulasa boʻladimi?",
          answer:
            "Ha, Tahrir va Topshiriq usullarida. Serverni qoʻlda qoʻshing yoki boshqa dasturdagi mcpServers matnini qoʻying. Serverga har bir murojaat buyruq kabi tasdigʻingizni kutadi. OAuth orqali kirishni talab qiladigan serverlar hozircha ishlamaydi.",
        },
        {
          question: "Men qaramay turganimda faylni oʻzgartira oladimi?",
          answer:
            "Fayl bilan ishlash vositalari orqali yoʻq, agar vazifa uchun avtopilotni yoqmagan boʻlsangiz. Usiz ular faqat siz oʻzgarishni tasdiqlab, keyin «Faylga yozish» tugmasini bosganingizdan soʻng yozadi. Buyruq boshqacha: tasdiqlab ishga tushirsangiz, u oʻsha dastur qila oladigan hamma ishni qiladi.",
        },
        {
          question: "Oʻzgarish kutib turganda faylni oʻzim tahrirlasam-chi?",
          answer:
            "Dastur faylni oʻzgarish tayyorlangan paytdagi holati bilan solishtiradi. Farq boʻlsa, yozmaydi va sizning tahriringiz joyida qoladi.",
        },
        {
          question: "Kod muharririm oʻrnini bosadimi?",
          answer:
            "Yoʻq. Dastur fayllar va oʻzgarishlarni koʻrsatadi, lekin ichida kod muharriri yoʻq. Muharriringizni yonida ochiq tutish qulay.",
        },
      ],
    },
  },
  es: {
    pageTitle: "Kloster AI Studio: aplicación gratuita para programar con IA",
    description:
      "Una aplicación de escritorio para programar con IA. Trabaja en la carpeta que eliges, con tu propia clave, y te enseña cada cambio y cada comando antes de que pase nada.",
    title: ["Tu código.", "Tus reglas."],
    motion: { stop: "Parar el movimiento", start: "Activar el movimiento" },
    intro:
      "Kloster AI Studio es una aplicación de escritorio. Trabaja en la carpeta del proyecto que eliges, con tu propia clave de IA, y antes te enseña cada cambio y cada comando.",
    introShort:
      "Una aplicación para tu ordenador. La IA trabaja en tu proyecto y tú ves antes cada cambio.",
    windowAlt:
      "La ventana de la aplicación con la tarea «Revisar el formulario de acceso». El cambio propuesto en login-form.ts tiene una línea eliminada y siete añadidas, y debajo están los botones Aprobar cambio y Rechazar.",
    windowCaption: "La aplicación de escritorio, versión 0.2.3, con un proyecto de ejemplo.",
    start: {
      title: "Empieza en tres pasos",
      lead: "La aplicación te guía por ellos cuando la abres por primera vez.",
      alt: "El paso para conectar un modelo: la elección entre Claude, ChatGPT, Gemini, OpenRouter, Ollama y otro servidor, y un campo para la clave.",
      steps: [
        {
          title: "Elige la carpeta del proyecto",
          text: "Selecciona la carpeta con tu código. La aplicación trabaja solo dentro de ella y no la sube a ninguna parte.",
        },
        {
          title: "Conecta un modelo",
          text: "Necesitas una clave de la empresa que hace el modelo, y le pagas a ella directamente. Inicia sesión en una de estas páginas, crea una clave y pégala en la aplicación:",
        },
        {
          title: "Escribe la primera tarea",
          text: "Di qué hay que crear, corregir o explicar. Primero ves cada cambio, y ningún archivo se toca hasta que lo apruebas.",
        },
      ],
      noKey: "¿No tienes clave? Usa un modelo en tu ordenador",
    },
    rule: {
      title: "Ni una línea sin ti",
      lead: "Pulsa los botones. La aplicación funciona con los mismos dos pasos: apruebas un cambio y después lo escribes en el archivo. Hasta entonces, el archivo del disco sigue como estaba.",
    },
    terminal: {
      title: "La terminal de esta página",
      name: "terminal del sitio",
      hello: "¡Hola!",
      command: "Comando",
      facts: [
        ["Clave", "en el almacén de contraseñas de tu sistema"],
        ["Código", "en tu carpeta"],
        ["Modelos", "Claude, ChatGPT, Gemini, OpenRouter, Ollama o tu propio servidor"],
        ["Petición", "directa a la empresa que has elegido"],
        ["Anuncios", "ninguno en la aplicación"],
        ["Idiomas", "español, inglés, ruso, uzbeko, turco, chino"],
        ["Sistemas", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      dónde está tu clave\nmcp       servidores y habilidades\nmorning   empieza el día\nnoon      el sol está en lo alto\nsunset    se encienden las luces\nnight     aurora boreal\nget       descargar\nclear     limpiar la pantalla",
        keys: "Windows, macOS o Linux guarda la clave. La aplicación no vuelve a mostrarla.",
        mcp: "Los servidores MCP y las habilidades funcionan en Editar y Agente. Cada llamada a un servidor espera tu aprobación.",
        morning: "Buenos días.",
        noon: "Es mediodía.",
        sunset: "Atardece. Hay luz en el claustro.",
        night: "Buenas noches.",
        get: "El botón está más abajo.",
        unknown: "Ese comando no existe. Escribe help.",
      },
    },
    final: {
      title: "El ordenador vuelve a ser tuyo",
      button: "Descargar Kloster",
      systems: "Windows, macOS y Linux",
    },
    modes: {
      title: "Tres modos, una regla",
      lead: "Elige cuánto puede mirar y proponer el modelo. Por defecto, ninguno escribe un archivo ni ejecuta un comando sin ti. Solo lo hace el piloto automático, y tienes que activarlo tú.",
      facts: {
        reads: "Lee",
        rounds: "Trabaja",
      },
      list: [
        {
          name: "Preguntar",
          text: "Pregunta por el código que adjuntas tú. El modelo responde y no toca nada.",
          example: "«¿Por qué falla esta prueba en Windows?»",
          reads: "Los archivos que adjuntas",
          rounds: "Una respuesta",
        },
        {
          name: "Editar",
          text: "Un cambio concreto. Primero ves cada línea y luego decides.",
          example: "«Añade un estado de carga a la página de pedidos.»",
          reads: "La carpeta del proyecto",
          rounds: "Hasta 10 rondas",
        },
        {
          name: "Agente",
          text: "Trabajo en varios pasos. El modelo lee el proyecto y propone. Los archivos y los comandos te esperan.",
          example:
            "«Reúne las funciones de fechas en un archivo y que sigan funcionando las importaciones.»",
          reads: "La carpeta del proyecto, con un plan",
          rounds: "Hasta 25 rondas",
        },
      ],
      link: "Qué modo va mejor con tu tarea",
    },
    models: {
      title: "Tú eliges el modelo",
      lead: "La aplicación no tiene un modelo propio. Conectas uno de una de estas formas y puedes cambiarlo cuando quieras.",
      facts: { key: "Clave", price: "Precio" },
      list: [
        {
          name: "Directo de la empresa",
          models: "Claude, ChatGPT, Gemini",
          text: "Las peticiones van a Anthropic, OpenAI o Google, sin nadie en medio.",
          key: "De la página de la empresa",
          price: "Pagas a la empresa por lo que usas",
        },
        {
          name: "Muchas empresas a la vez",
          models: "OpenRouter",
          text: "Cientos de modelos con un solo inicio de sesión. Tus peticiones pasan por OpenRouter hasta la empresa que ejecuta el modelo.",
          key: "Inicias sesión en el navegador",
          price: "Algunos modelos son gratuitos, con un límite diario",
        },
        {
          name: "En tu propio ordenador",
          models: "Ollama, LM Studio",
          text: "Las peticiones no salen del ordenador. Los modelos pequeños cometen más errores y piden paciencia.",
          key: "No hace falta",
          price: "Gratis",
        },
        {
          name: "Otro servidor",
          models: null,
          text: "Las direcciones de estos servicios ya están listas. También puedes poner tu propio servidor si es compatible con la API de OpenAI. Se puede conectar uno a la vez.",
          key: "Del servicio, o ninguna para tu propio servidor",
          price: "Lo fija el servicio",
        },
      ],
      link: "Cómo conectar un modelo, paso a paso",
    },
    command: {
      title: "Ves el comando entero, también la parte que se esconde",
      lead: "Los huecos largos y los caracteres invisibles pueden sacar de la vista el final de un comando. La aplicación muestra cada argumento en su propia línea y marca lo que no podías ver.",
      cut: "En una ventana que corta la línea",
      whole: "En Kloster AI Studio",
      spaces: "[180 espacios]",
      link: "Cómo comprobar un comando antes de que una IA lo ejecute",
    },
    data: {
      title: "Qué se queda contigo y qué sale",
      lead: "La aplicación envía tu código solo al proveedor de IA que conectas. No hay ningún servidor de Kloster en medio.",
      staysTitle: "Se queda en tu ordenador",
      stays: [
        "Los archivos de tu proyecto",
        "Los chats y la salida de los comandos, en un solo archivo de base de datos",
        "Las claves de tus proveedores, en el almacén de contraseñas del sistema",
      ],
      leavesTitle: "Va a tu proveedor de IA",
      leaves: [
        "Tu mensaje y, en el modo Preguntar, el chat anterior",
        "Los archivos que adjuntas y las partes que el modelo pide leer",
        "La salida de los comandos que has ejecutado para él",
      ],
      link: "La lista completa y cómo borrar tus datos",
    },
    project: {
      title: "Mirar un proyecto no pone en marcha sus programas",
      git: "Un repositorio de Git puede indicar programas que Git ejecuta por su cuenta, incluso al consultar el estado. La pestaña Git los desactiva antes de mirar. Si no puede, se detiene y lo dice.",
      secrets:
        "Los archivos que suelen contener secretos, como las claves privadas y los archivos .env, no aparecen en la lista de archivos ni los ve el modelo.",
      link: "Cómo abrir un repositorio en el que no confías",
    },
    limits: {
      title: "Lo que aún no hace",
      lead: "Esta es la versión 0.2.3. Conoce estos límites antes de usarla para un trabajo de verdad.",
      unpublished: {
        title: "No hay un instalador público.",
        text: "Los instaladores funcionan en nuestras pruebas, pero aún no han salido. De momento, compilas la aplicación tú.",
      },
      unsigned: {
        title: "Tu sistema te avisa la primera vez.",
        text: "No todos los instaladores están firmados todavía. La página de descarga explica qué verás y cómo comprobar el archivo.",
      },
      list: [
        {
          title: "Los comandos no están aislados.",
          text: "Un comando que apruebas se ejecuta con tu cuenta de usuario y puede llegar a otras carpetas y a la red.",
        },
        {
          title: "La base de datos de los chats no está cifrada.",
          text: "Usa el cifrado de disco de tu sistema para protegerla.",
        },
        {
          title: "Windows es lo más probado.",
          text: "En macOS y Linux, unas pruebas automáticas instalan, abren y quitan la aplicación. Allí la ha usado poca gente.",
        },
      ],
    },
    guides: {
      title: "Guías para programar con IA",
      lead: "Sirven con cualquier asistente, no solo con este.",
      all: "Todas las guías",
    },
    questions: {
      title: "Preguntas",
      list: [
        {
          question: "¿Cuánto cuesta?",
          answer:
            "La aplicación es gratuita. Con tu propia clave no necesitas una cuenta, y tu proveedor de IA te cobra lo que usas.",
        },
        {
          question: "¿Puede usar mis servidores MCP y mis habilidades?",
          answer:
            "Sí, en Editar y Agente. Añade un servidor a mano o pega el texto mcpServers de otra aplicación. Cada llamada a un servidor espera tu aprobación, igual que un comando. Los servidores que piden iniciar sesión con OAuth todavía no funcionan.",
        },
        {
          question: "¿Puede cambiar un archivo sin que yo mire?",
          answer:
            "Con las herramientas de archivos de la aplicación, no, salvo que actives el piloto automático en una tarea. Sin él, solo escriben después de que apruebes un cambio y elijas «Escribir en el archivo». Un comando es distinto: cuando lo apruebas y lo ejecutas, puede hacer todo lo que haga ese programa.",
        },
        {
          question: "¿Y si edito el archivo mientras un cambio espera?",
          answer:
            "La aplicación compara el archivo con la versión para la que se hizo el cambio. Si son distintos, no escribe y tu edición se queda.",
        },
        {
          question: "¿Sustituye a mi editor?",
          answer:
            "No. Muestra archivos y cambios, pero no tiene editor de código. Lo normal es tener tu editor abierto al lado.",
        },
      ],
    },
  },
  tr: {
    pageTitle: "Kloster AI Studio: yapay zekâ ile ücretsiz kodlama uygulaması",
    description:
      "Yapay zekâ ile kod yazmak için bir masaüstü uygulaması. Seçtiğiniz klasörde, kendi anahtarınızla çalışır ve bir şey olmadan önce her değişikliği ve komutu gösterir.",
    title: ["Kod sizin.", "Kural sizin."],
    motion: { stop: "Hareketi durdur", start: "Hareketi başlat" },
    intro:
      "Kloster AI Studio bir masaüstü uygulamasıdır. Seçtiğiniz proje klasöründe, kendi yapay zekâ anahtarınızla çalışır ve her değişikliği, her komutu önce size gösterir.",
    introShort:
      "Bilgisayarınız için bir uygulama. Yapay zekâ projenizde çalışır, her değişikliği önce siz görürsünüz.",
    windowAlt:
      "“Giriş formunu denetle” göreviyle uygulama penceresi. login-form.ts için önerilen değişiklikte bir satır silinmiş, yedi satır eklenmiş, altında da Değişikliği onayla ve Reddet düğmeleri var.",
    windowCaption: "Masaüstü uygulaması, sürüm 0.2.3, örnek bir projeyle.",
    start: {
      title: "Üç adımda başlayın",
      lead: "Uygulama ilk açılışta sizi bu adımlardan geçirir.",
      alt: "Model bağlama adımı: Claude, ChatGPT, Gemini, OpenRouter, Ollama ve başka bir sunucu arasında seçim ve anahtar için bir alan.",
      steps: [
        {
          title: "Proje klasörünü seçin",
          text: "Kodunuzun bulunduğu klasörü seçin. Uygulama yalnızca onun içinde çalışır ve onu hiçbir yere yüklemez.",
        },
        {
          title: "Bir model bağlayın",
          text: "Modeli yapan şirketten bir anahtar gerekir ve parayı doğrudan o şirkete ödersiniz. Bu sayfalardan birinde oturum açın, anahtar oluşturun ve uygulamaya yapıştırın:",
        },
        {
          title: "İlk görevi yazın",
          text: "Neyin yapılacağını, düzeltileceğini ya da açıklanacağını söyleyin. Her değişikliği önce siz görürsünüz ve onaylamadan hiçbir dosyaya dokunulmaz.",
        },
      ],
      noKey: "Anahtarınız yok mu? Bilgisayarınızdaki bir modeli kullanın",
    },
    rule: {
      title: "Sizsiz tek satır yok",
      lead: "Düğmelere basın. Uygulama da aynı iki adımla çalışır: değişikliği onaylarsınız, sonra dosyaya yazarsınız. O zamana kadar diskteki dosya olduğu gibi kalır.",
    },
    terminal: {
      title: "Bu sayfanın terminali",
      name: "site terminali",
      hello: "Merhaba!",
      command: "Komut",
      facts: [
        ["Anahtar", "sisteminizin parola deposunda"],
        ["Kod", "klasörünüzde"],
        ["Modeller", "Claude, ChatGPT, Gemini, OpenRouter, Ollama ya da kendi sunucunuz"],
        ["İstek", "doğrudan seçtiğiniz şirkete"],
        ["Reklam", "uygulamada yok"],
        ["Diller", "Türkçe, İngilizce, Rusça, Özbekçe, İspanyolca, Çince"],
        ["Sistemler", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      anahtarınız nerede duruyor\nmcp       sunucular ve beceriler\nmorning   gün başlıyor\nnoon      güneş tepede\nsunset    ışıklar yanıyor\nnight     kuzey ışıkları\nget       indir\nclear     ekranı temizle",
        keys: "Anahtarı Windows, macOS ya da Linux saklar. Uygulama onu bir daha göstermez.",
        mcp: "MCP sunucuları ve beceriler Düzenle ile Ajan modlarında çalışır. Bir sunucuya yapılan her çağrı onayınızı bekler.",
        morning: "Günaydın.",
        noon: "Öğle oldu.",
        sunset: "Güneş batıyor. Manastırda ışık var.",
        night: "İyi geceler.",
        get: "Düğme aşağıda.",
        unknown: "Böyle bir komut yok. help yazın.",
      },
    },
    final: {
      title: "Bilgisayar yeniden sizin",
      button: "Kloster’ı indir",
      systems: "Windows, macOS ve Linux",
    },
    modes: {
      title: "Üç mod, tek kural",
      lead: "Modelin ne kadarına bakıp ne kadarını önerebileceğini siz seçersiniz. Varsayılan olarak hiçbiri sizsiz dosya yazmaz ya da komut çalıştırmaz. Bunu yalnızca otomatik pilot yapar, onu da siz açarsınız.",
      facts: {
        reads: "Okur",
        rounds: "Çalışır",
      },
      list: [
        {
          name: "Soru",
          text: "Kendi eklediğiniz kod hakkında soru sorun. Model yanıtlar ve hiçbir şeye dokunmaz.",
          example: "“Bu test Windows’ta neden başarısız oluyor?”",
          reads: "Eklediğiniz dosyaları",
          rounds: "Tek yanıt",
        },
        {
          name: "Düzenle",
          text: "Belirli tek bir değişiklik. Önce her satırı görür, sonra karar verirsiniz.",
          example: "“Siparişler sayfasına yükleniyor durumu ekle.”",
          reads: "Proje klasörünü",
          rounds: "En çok 10 tur",
        },
        {
          name: "Ajan",
          text: "Birkaç adımlı iş. Model projeyi okur ve öneride bulunur. Dosyalar ve komutlar sizi bekler.",
          example: "“Tarih işlevlerini tek dosyaya taşı, içe aktarmalar bozulmasın.”",
          reads: "Proje klasörünü, bir planla",
          rounds: "En çok 25 tur",
        },
      ],
      link: "Görevinize hangi mod uyar",
    },
    models: {
      title: "Modeli siz seçersiniz",
      lead: "Uygulamanın kendi modeli yok. Aşağıdaki yollardan biriyle bir model bağlarsınız ve istediğiniz zaman değiştirebilirsiniz.",
      facts: { key: "Anahtar", price: "Fiyat" },
      list: [
        {
          name: "Doğrudan şirketten",
          models: "Claude, ChatGPT, Gemini",
          text: "İstekler Anthropic, OpenAI ya da Google’a gider, arada kimse olmaz.",
          key: "Şirketin sayfasından",
          price: "Kullandığınız kadarını şirkete ödersiniz",
        },
        {
          name: "Aynı anda birçok şirket",
          models: "OpenRouter",
          text: "Tek oturumla yüzlerce model. İstekleriniz OpenRouter üzerinden modeli çalıştıran şirkete gider.",
          key: "Tarayıcıda oturum açarsınız",
          price: "Bazı modeller günlük sınırla ücretsiz",
        },
        {
          name: "Kendi bilgisayarınızda",
          models: "Ollama, LM Studio",
          text: "İstekler bilgisayardan çıkmaz. Küçük modeller daha çok hata yapar ve sabır ister.",
          key: "Gerekmez",
          price: "Ücretsiz",
        },
        {
          name: "Başka bir sunucu",
          models: null,
          text: "Bu hizmetlerin adresleri zaten hazır. OpenAI API ile uyumluysa kendi sunucunuzu da girebilirsiniz. Aynı anda biri bağlanabilir.",
          key: "Hizmetten; kendi sunucunuz için gerekmeyebilir",
          price: "Hizmet belirler",
        },
      ],
      link: "Bir model nasıl bağlanır, adım adım",
    },
    command: {
      title: "Komutun tamamını görürsünüz, saklanan kısmı da",
      lead: "Uzun boşluklar ve görünmez karakterler bir komutun sonunu gözden kaçırabilir. Uygulama her argümanı kendi satırında gösterir ve göremeyeceğiniz şeyleri işaretler.",
      cut: "Satırı kesen bir pencerede",
      whole: "Kloster AI Studio’da",
      spaces: "[180 boşluk]",
      link: "Yapay zekâ çalıştırmadan önce bir komut nasıl denetlenir",
    },
    data: {
      title: "Sizde kalanlar ve dışarı çıkanlar",
      lead: "Uygulama kodunuzu yalnızca bağladığınız yapay zekâ sağlayıcısına gönderir. Arada bir Kloster sunucusu yok.",
      staysTitle: "Bilgisayarınızda kalır",
      stays: [
        "Projenizin dosyaları",
        "Sohbetler ve komut çıktıları, tek bir veritabanı dosyasında",
        "Sağlayıcı anahtarlarınız, sistemin parola deposunda",
      ],
      leavesTitle: "Yapay zekâ sağlayıcınıza gider",
      leaves: [
        "Mesajınız ve Soru modunda önceki sohbet",
        "Eklediğiniz dosyalar ve modelin okumak istediği bölümler",
        "Onun için çalıştırdığınız komutların çıktısı",
      ],
      link: "Tam liste ve verilerinizi silme yolu",
    },
    project: {
      title: "Bir projeye bakmak onun programlarını başlatmaz",
      git: "Bir Git deposu, Git’in kendiliğinden, hatta yalnızca durumu sorarken bile çalıştıracağı programlar belirtebilir. Git sekmesi bakmadan önce bunları kapatır. Kapatamazsa durur ve bunu söyler.",
      secrets:
        "Özel anahtarlar ve .env dosyaları gibi genellikle gizli bilgi içeren dosyalar, dosya listesinde ve modelde görünmez.",
      link: "Güvenmediğiniz bir depo nasıl açılır",
    },
    limits: {
      title: "Henüz yapamadıkları",
      lead: "Bu, 0.2.3 sürümüdür. Gerçek işte kullanmadan önce bu sınırları bilin.",
      unpublished: {
        title: "Herkese açık bir kurulum dosyası yok.",
        text: "Kurulum dosyaları testlerimizde çalışıyor ama henüz çıkmadı. Şimdilik uygulamayı kendiniz derlersiniz.",
      },
      unsigned: {
        title: "Sisteminiz ilk seferde sizi uyarır.",
        text: "Kurulum dosyalarının hepsi henüz imzalı değil. İndirme sayfası ne göreceğinizi ve dosyayı nasıl denetleyeceğinizi anlatır.",
      },
      list: [
        {
          title: "Komutlar yalıtılmış değildir.",
          text: "Onayladığınız komut sizin kullanıcı hesabınızla çalışır, başka klasörlere ve ağa erişebilir.",
        },
        {
          title: "Sohbet veritabanı şifreli değildir.",
          text: "Onu korumak için sisteminizin disk şifrelemesini kullanın.",
        },
        {
          title: "En çok Windows denendi.",
          text: "macOS ve Linux’ta otomatik testler uygulamayı kurar, açar ve kaldırır. Orada onu az kişi kullandı.",
        },
      ],
    },
    guides: {
      title: "Yapay zekâ ile kod yazma rehberleri",
      lead: "Yalnızca bununla değil, her asistanla işe yarar.",
      all: "Tüm rehberler",
    },
    questions: {
      title: "Sorular",
      list: [
        {
          question: "Fiyatı ne kadar?",
          answer:
            "Uygulama ücretsizdir. Kendi anahtarınızla hesap gerekmez, kullandığınız kadarını yapay zekâ sağlayıcınız ücretlendirir.",
        },
        {
          question: "MCP sunucularımı ve becerilerimi kullanabilir mi?",
          answer:
            "Evet, Düzenle ve Ajan modlarında. Bir sunucuyu elle ekleyin ya da başka bir uygulamadaki mcpServers metnini yapıştırın. Bir sunucuya yapılan her çağrı, komut gibi onayınızı bekler. OAuth ile oturum isteyen sunucular henüz çalışmıyor.",
        },
        {
          question: "Ben bakmadan bir dosyayı değiştirebilir mi?",
          answer:
            "Uygulamanın kendi dosya araçlarıyla hayır, bir görev için otomatik pilotu açmadıysanız. O olmadan yalnızca siz bir değişikliği onaylayıp “Dosyaya yaz”ı seçtikten sonra yazarlar. Komut farklıdır: onaylayıp çalıştırdığınızda o programın yapabildiği her şeyi yapabilir.",
        },
        {
          question: "Bir değişiklik beklerken dosyayı düzenlersem ne olur?",
          answer:
            "Uygulama dosyayı, değişikliğin hazırlandığı sürümle karşılaştırır. Farklıysa yazmaz ve sizin düzenlemeniz kalır.",
        },
        {
          question: "Düzenleyicimin yerini alır mı?",
          answer:
            "Hayır. Dosyaları ve değişiklikleri gösterir ama kod düzenleyicisi yoktur. Genellikle kendi düzenleyiciniz yanında açık durur.",
        },
      ],
    },
  },
  zh: {
    pageTitle: "Kloster AI Studio：免费的 AI 编程桌面应用",
    description:
      "用 AI 写代码的桌面应用。它在你选择的文件夹里工作，使用你自己的密钥，并在任何事情发生之前把每处更改和每条命令给你看。",
    title: ["你的代码。", "你说了算。"],
    motion: { stop: "停止动画", start: "播放动画" },
    intro:
      "Kloster AI Studio 是一款桌面应用。它在你选择的项目文件夹里工作，使用你自己的 AI 密钥，并且先把每处更改和每条命令给你看。",
    introShort: "电脑上的应用。AI 在你的项目里工作，每处更改都先给你看。",
    windowAlt:
      "应用窗口，任务是“检查登录表单”。login-form.ts 的建议更改删除了一行，增加了七行，下面是“批准更改”和“拒绝”按钮。",
    windowCaption: "桌面应用 0.2.3 版，打开的是示例项目。",
    start: {
      title: "三步开始",
      lead: "第一次打开时，应用会带你走完这几步。",
      alt: "连接模型的步骤：可以选择 Claude、ChatGPT、Gemini、OpenRouter、Ollama 或其他服务器，还有一个填写密钥的输入框。",
      steps: [
        {
          title: "选择项目文件夹",
          text: "选择存放代码的文件夹。应用只在里面工作，不会把它上传到任何地方。",
        },
        {
          title: "连接模型",
          text: "你需要模型公司的密钥，并直接向这家公司付费。在下面任一页面登录，创建密钥，然后粘贴到应用里：",
        },
        {
          title: "写下第一个任务",
          text: "说明要做什么、修什么或解释什么。你会先看到每处更改，在你批准之前，不会动任何文件。",
        },
      ],
      noKey: "没有密钥？使用你电脑上的模型",
    },
    rule: {
      title: "没有你，一行都不改",
      lead: "点点这些按钮。应用也是用同样的两步工作：你先批准更改，再把它写入文件。在那之前，磁盘上的文件保持原样。",
    },
    terminal: {
      title: "本页的终端",
      name: "网站终端",
      hello: "你好！",
      command: "命令",
      facts: [
        ["密钥", "在系统的密码库里"],
        ["代码", "在你的文件夹里"],
        ["模型", "Claude、ChatGPT、Gemini、OpenRouter、Ollama 或你自己的服务器"],
        ["请求", "直接发给你选择的公司"],
        ["广告", "应用里没有"],
        ["语言", "中文、英语、俄语、乌兹别克语、西班牙语、土耳其语"],
        ["系统", "Windows、macOS、Linux"],
      ],
      answers: {
        help: "keys      你的密钥在哪里\nmcp       服务器和技能\nmorning   一天开始了\nnoon      太阳高照\nsunset    灯亮起来\nnight     北极光\nget       下载\nclear     清空屏幕",
        keys: "密钥由 Windows、macOS 或 Linux 保管。应用不会再显示它。",
        mcp: "MCP 服务器和技能可以在“编辑”和“代理”模式中使用。每次调用服务器都要等你批准。",
        morning: "早上好。",
        noon: "中午了。",
        sunset: "太阳下山了。修道院里亮着灯。",
        night: "晚安。",
        get: "按钮在下面。",
        unknown: "没有这个命令。请输入 help。",
      },
    },
    final: {
      title: "电脑重新属于你",
      button: "下载 Kloster",
      systems: "Windows、macOS 和 Linux",
    },
    modes: {
      title: "三种模式，一条规则",
      lead: "由你决定模型可以看多少、提多少建议。默认情况下，没有你，任何模式都不会写入文件或运行命令。只有自动驾驶会这样做，而它要由你来开启。",
      facts: {
        reads: "读取",
        rounds: "工作量",
      },
      list: [
        {
          name: "提问",
          text: "就你附上的代码提问。模型只回答，什么都不动。",
          example: "“为什么这个测试在 Windows 上失败？”",
          reads: "你附上的文件",
          rounds: "一次回答",
        },
        {
          name: "编辑",
          text: "一处明确的更改。你先看到每一行，再做决定。",
          example: "“给订单页面加上加载状态。”",
          reads: "项目文件夹",
          rounds: "最多 10 轮",
        },
        {
          name: "代理",
          text: "需要好几步的工作。模型读取项目并提出建议。文件和命令都等你决定。",
          example: "“把日期函数移到一个文件里，并保证导入正常。”",
          reads: "项目文件夹，并列出计划",
          rounds: "最多 25 轮",
        },
      ],
      link: "哪种模式适合你的任务",
    },
    models: {
      title: "模型由你选",
      lead: "应用没有自带模型。你可以用下面任一种方式连接，随时可以更换。",
      facts: { key: "密钥", price: "价格" },
      list: [
        {
          name: "直接连接模型公司",
          models: "Claude、ChatGPT、Gemini",
          text: "请求直接发给 Anthropic、OpenAI 或 Google，中间没有别人。",
          key: "在公司的网页上获取",
          price: "按用量付给这家公司",
        },
        {
          name: "一次连接许多公司",
          models: "OpenRouter",
          text: "登录一次，就能用数百个模型。你的请求经过 OpenRouter，再到运行模型的公司。",
          key: "在浏览器中登录",
          price: "部分模型免费，有每日限额",
        },
        {
          name: "在你自己的电脑上",
          models: "Ollama、LM Studio",
          text: "请求不会离开电脑。小模型出错更多，也需要耐心。",
          key: "不需要",
          price: "免费",
        },
        {
          name: "其他服务器",
          models: null,
          text: "这些服务的地址已经准备好。如果你自己的服务器兼容 OpenAI API，也可以填写。一次可以连接一个。",
          key: "由服务提供，自己的服务器可以不填",
          price: "由服务决定",
        },
      ],
      link: "如何一步步连接模型",
    },
    command: {
      title: "你能看到整条命令，包括藏起来的部分",
      lead: "很长的空白和看不见的字符会把命令的结尾挤出视线。应用把每个参数单独放在一行，并标出你看不见的东西。",
      cut: "在会截断长行的窗口里",
      whole: "在 Kloster AI Studio 里",
      spaces: "[180 个空格]",
      link: "怎样在 AI 运行命令之前检查它",
    },
    data: {
      title: "什么留在你这里，什么会发出去",
      lead: "应用只把你的代码发给你连接的 AI 服务商。中间没有 Kloster 的服务器。",
      staysTitle: "留在你的电脑上",
      stays: [
        "项目里的文件",
        "对话和命令的输出，都在一个数据库文件里",
        "服务商的密钥，在系统的密码库里",
      ],
      leavesTitle: "发给你的 AI 服务商",
      leaves: [
        "你的消息，在“提问”模式中还有之前的对话",
        "你附上的文件，以及模型要求读取的部分",
        "你替它运行的命令的输出",
      ],
      link: "完整清单，以及怎样删除你的数据",
    },
    project: {
      title: "查看项目不会启动它的程序",
      git: "Git 仓库可以指定一些程序，让 Git 自己运行，甚至在查询状态时也会运行。“Git”标签页在查看之前会先关掉它们。如果关不掉，它会停下来并告诉你。",
      secrets: "通常含有机密的文件，例如私钥和 .env 文件，不会出现在文件列表里，模型也看不到。",
      link: "怎样打开你不信任的仓库",
    },
    limits: {
      title: "它还做不到的事",
      lead: "这是 0.2.3 版。用于正式工作之前，请先了解这些限制。",
      unpublished: {
        title: "还没有公开的安装程序。",
        text: "安装程序在我们的测试中可以使用，但还没有发布。目前需要你自己构建应用。",
      },
      unsigned: {
        title: "第一次打开时，系统会警告你。",
        text: "并非所有安装程序都已签名。下载页面说明了你会看到什么，以及怎样检查文件。",
      },
      list: [
        {
          title: "命令没有隔离。",
          text: "你批准的命令以你的用户账户运行，可以访问其他文件夹和网络。",
        },
        {
          title: "对话数据库没有加密。",
          text: "请用系统的磁盘加密来保护它。",
        },
        {
          title: "Windows 上测试得最多。",
          text: "在 macOS 和 Linux 上，自动测试会安装、打开和卸载应用。那里用过它的人还很少。",
        },
      ],
    },
    guides: {
      title: "用 AI 写代码的指南",
      lead: "对任何助手都有用，不只是这一个。",
      all: "所有指南",
    },
    questions: {
      title: "常见问题",
      list: [
        {
          question: "要多少钱？",
          answer: "应用是免费的。用自己的密钥不需要账户，用了多少由你的 AI 服务商收费。",
        },
        {
          question: "它能用我的 MCP 服务器和技能吗？",
          answer:
            "可以，在“编辑”和“代理”模式中。你可以手动添加服务器，或者粘贴其他应用里的 mcpServers 文本。每次调用服务器都和命令一样，要等你批准。需要 OAuth 登录的服务器目前还不能用。",
        },
        {
          question: "它会不会在我没看的时候改文件？",
          answer:
            "应用自己的文件工具不会，除非你为某个任务开启了自动驾驶。没有开启时，只有在你批准更改并选择“写入文件”之后，它们才会写入。命令不一样：一旦你批准并运行，它就能做那个程序能做的任何事。",
        },
        {
          question: "更改还在等待时，我自己改了文件怎么办？",
          answer: "应用会把文件和制作更改时的版本作比较。如果不一样，就不会写入，你的修改会保留。",
        },
        {
          question: "它能代替我的编辑器吗？",
          answer: "不能。它会显示文件和更改，但没有代码编辑器。通常你自己的编辑器会在旁边开着。",
        },
      ],
    },
  },
});
