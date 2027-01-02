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
    windowCaption: "The desktop app, version 0.2.5, with an example project.",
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
        ["Languages", "eleven, including English"],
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
      lead: "This is version 0.2.5. Know these limits before you use it for real work.",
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
          title: "Encryption needs a password store.",
          text: "From version 0.2.5 the chat database is encrypted. On a computer without a password store, which happens on Linux, it is not.",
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
    windowCaption: "Приложение, версия 0.2.5, с примером проекта.",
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
        ["Языки", "одиннадцать, в том числе русский"],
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
      lead: "Это версия 0.2.5. Узнайте об ограничениях до того, как использовать её в настоящей работе.",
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
          title: "Для шифрования нужно хранилище паролей.",
          text: "Начиная с версии 0.2.5 база переписки зашифрована. На компьютере без хранилища паролей (так бывает в Linux) она не зашифрована.",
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
    windowCaption: "Dasturning 0.2.5 versiyasi, misol uchun olingan loyiha bilan.",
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
        ["Tillar", "oʻn bitta, shu jumladan oʻzbekcha"],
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
      lead: "Bu 0.2.5 versiyasi. Haqiqiy ishda foydalanishdan oldin shu cheklovlarni bilib oling.",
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
          title: "Shifrlash uchun parollar ombori kerak.",
          text: "0.2.5 versiyadan boshlab yozishmalar bazasi shifrlanadi. Parollar ombori boʻlmagan kompyuterda (Linuxda shunday boʻlishi mumkin) shifrlanmaydi.",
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
    windowCaption: "La aplicación de escritorio, versión 0.2.5, con un proyecto de ejemplo.",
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
        ["Idiomas", "once, incluido el español"],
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
      lead: "Esta es la versión 0.2.5. Conoce estos límites antes de usarla para un trabajo de verdad.",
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
          title: "El cifrado necesita un almacén de contraseñas.",
          text: "Desde la versión 0.2.5 la base de datos de los chats está cifrada. En un equipo sin almacén de contraseñas, algo posible en Linux, no lo está.",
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
    windowCaption: "Masaüstü uygulaması, sürüm 0.2.5, örnek bir projeyle.",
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
        ["Diller", "Türkçe dahil on bir dil"],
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
      lead: "Bu, 0.2.5 sürümüdür. Gerçek işte kullanmadan önce bu sınırları bilin.",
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
          title: "Şifreleme için parola deposu gerekir.",
          text: "0.2.5 sürümünden itibaren sohbet veritabanı şifrelidir. Parola deposu olmayan bir bilgisayarda (Linux’ta olabilir) şifrelenmez.",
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
    windowCaption: "桌面应用 0.2.5 版，打开的是示例项目。",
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
        ["语言", "十一种，包括中文"],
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
      lead: "这是 0.2.5 版。用于正式工作之前，请先了解这些限制。",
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
          title: "加密需要密码库。",
          text: "从 0.2.5 版起，对话数据库是加密的。在没有密码库的电脑上（Linux 上可能出现）则不加密。",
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
  de: {
    pageTitle: "Kloster AI Studio: kostenlose KI-App zum Programmieren",
    description:
      "Eine Desktop-App zum Programmieren mit KI. Sie arbeitet im Ordner deiner Wahl, mit deinem eigenen Schlüssel, und zeigt jede Dateiänderung und jeden Befehl, bevor etwas passiert.",
    title: ["Dein Code.", "Deine Regeln."],
    motion: { stop: "Bewegung anhalten", start: "Bewegung starten" },
    intro:
      "Kloster AI Studio ist eine Desktop-App. Sie arbeitet im Projektordner deiner Wahl, mit deinem eigenen KI-Schlüssel, und zeigt dir jede Änderung und jeden Befehl zuerst.",
    introShort:
      "Eine App für deinen Computer. Die KI arbeitet in deinem Projekt, und du siehst jede Änderung zuerst.",
    windowAlt:
      "Das App-Fenster mit der Aufgabe „Anmeldeformular prüfen“. Die vorgeschlagene Änderung an login-form.ts hat eine entfernte und sieben hinzugefügte Zeilen, darunter stehen die Schaltflächen Änderung genehmigen und Ablehnen.",
    windowCaption: "Die Desktop-App, Version 0.2.5, mit einem Beispielprojekt.",
    start: {
      title: "In drei Schritten loslegen",
      lead: "Die App führt dich hindurch, wenn du sie zum ersten Mal öffnest.",
      alt: "Der Schritt Modell verbinden: eine Auswahl aus Claude, ChatGPT, Gemini, OpenRouter, Ollama und einem anderen Server, dazu ein Feld für den Schlüssel.",
      steps: [
        {
          title: "Projektordner wählen",
          text: "Wähle den Ordner mit deinem Code. Die App arbeitet nur darin und lädt ihn nicht hoch.",
        },
        {
          title: "Modell verbinden",
          text: "Du brauchst einen Schlüssel von der Firma, die das Modell anbietet, und bezahlst sie direkt. Melde dich auf einer dieser Seiten an, erstelle einen Schlüssel und füge ihn in die App ein:",
        },
        {
          title: "Erste Aufgabe schreiben",
          text: "Schreib, was gebaut, repariert oder erklärt werden soll. Du siehst jede Änderung zuerst, und keine Datei wird angefasst, bevor du zustimmst.",
        },
      ],
      noKey: "Kein Schlüssel? Nutze ein Modell auf deinem eigenen Computer",
    },
    rule: {
      title: "Keine Zeile ohne dich",
      lead: "Drück die Knöpfe. Die App arbeitet in denselben zwei Schritten: Du genehmigst eine Änderung, dann schreibst du sie in die Datei. Bis dahin bleibt die Datei auf der Festplatte, wie sie war.",
    },
    terminal: {
      title: "Das Terminal dieser Seite",
      name: "Terminal der Website",
      hello: "Hallo!",
      command: "Befehl",
      facts: [
        ["Schlüssel", "im Passwortspeicher deines Systems"],
        ["Code", "in deinem Ordner"],
        ["Modelle", "Claude, ChatGPT, Gemini, OpenRouter, Ollama oder dein eigener Server"],
        ["Anfrage", "direkt an die Firma, die du gewählt hast"],
        ["Werbung", "keine in der App"],
        ["Sprachen", "elf, auch Deutsch"],
        ["Systeme", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      wo dein Schlüssel liegt\nmcp       Server und Skills\nmorning   der Tag beginnt\nnoon      die Sonne steht hoch\nsunset    die Lichter gehen an\nnight     Polarlichter\nget       herunterladen\nclear     Bildschirm leeren",
        keys: "Windows, macOS oder Linux bewahrt den Schlüssel selbst auf. Die App zeigt ihn nie wieder an.",
        mcp: "MCP-Server und Skills funktionieren in Bearbeiten und Agent. Jeder Aufruf eines Servers wartet auf deine Zustimmung.",
        morning: "Guten Morgen.",
        noon: "Es ist Mittag.",
        sunset: "Sonnenuntergang. Im Kreuzgang brennt Licht.",
        night: "Gute Nacht.",
        get: "Der Knopf ist weiter unten.",
        unknown: "Diesen Befehl gibt es nicht. Tippe help.",
      },
    },
    final: {
      title: "Der Computer gehört wieder dir",
      button: "Kloster herunterladen",
      systems: "Windows, macOS und Linux",
    },
    modes: {
      title: "Drei Modi, eine Regel",
      lead: "Wähle, wie viel das Modell ansehen und vorschlagen darf. Von Haus aus schreibt keiner der Modi eine Datei oder führt einen Befehl ohne dich aus. Das tut nur der Autopilot, und den musst du selbst einschalten.",
      facts: {
        reads: "Liest",
        rounds: "Arbeitet",
      },
      list: [
        {
          name: "Fragen",
          text: "Stell Fragen zu Code, den du selbst anhängst. Das Modell antwortet und fasst nichts an.",
          example: "„Warum schlägt dieser Test unter Windows fehl?“",
          reads: "Dateien, die du anhängst",
          rounds: "Eine Antwort lang",
        },
        {
          name: "Bearbeiten",
          text: "Eine klare Änderung. Du siehst zuerst jede Zeile, dann entscheidest du.",
          example: "„Füge der Bestellseite eine Ladeanzeige hinzu.“",
          reads: "Den Projektordner",
          rounds: "Bis zu 10 Runden",
        },
        {
          name: "Agent",
          text: "Arbeit in mehreren Schritten. Das Modell liest das Projekt und macht Vorschläge. Dateien und Befehle warten auf dich.",
          example:
            "„Verschiebe die Datumsfunktionen in eine Datei, ohne dass Importe kaputtgehen.“",
          reads: "Den Projektordner, mit einem Plan",
          rounds: "Bis zu 25 Runden",
        },
      ],
      link: "Welcher Modus zu deiner Aufgabe passt",
    },
    models: {
      title: "Du wählst das Modell",
      lead: "Die App hat kein eigenes Modell. Du verbindest eines auf einem dieser Wege und kannst jederzeit wechseln.",
      facts: { key: "Schlüssel", price: "Preis" },
      list: [
        {
          name: "Direkt von der Firma",
          models: "Claude, ChatGPT, Gemini" as string | null,
          text: "Anfragen gehen an Anthropic, OpenAI oder Google, ohne jemanden dazwischen.",
          key: "Von der Seite der Firma",
          price: "Du bezahlst der Firma, was du verbrauchst",
        },
        {
          name: "Viele Firmen auf einmal",
          models: "OpenRouter" as string | null,
          text: "Hunderte Modelle nach einer Anmeldung. Deine Anfragen gehen über OpenRouter an die Firma, die das Modell betreibt.",
          key: "Du meldest dich im Browser an",
          price: "Einige Modelle sind gratis, mit einem Tageslimit",
        },
        {
          name: "Auf deinem eigenen Computer",
          models: "Ollama, LM Studio" as string | null,
          text: "Anfragen verlassen den Computer nicht. Kleine Modelle machen mehr Fehler und brauchen Geduld.",
          key: "Nicht nötig",
          price: "Kostenlos",
        },
        {
          name: "Ein anderer Server",
          models: null as string | null,
          text: "Die Adressen dieser Dienste sind schon eingetragen. Du kannst auch deinen eigenen Server angeben, wenn er mit der OpenAI-API kompatibel ist. Es kann immer nur einer verbunden sein.",
          key: "Vom Dienst, bei deinem eigenen Server auch ohne",
          price: "Bestimmt der Dienst",
        },
      ],
      link: "So verbindest du ein Modell, Schritt für Schritt",
    },
    command: {
      title: "Du siehst den ganzen Befehl, auch den Teil, der sich versteckt",
      lead: "Lange Lücken und unsichtbare Zeichen können das Ende eines Befehls aus dem Blick schieben. Die App zeigt jedes Argument in einer eigenen Zeile und markiert, was du nicht sehen konntest.",
      cut: "In einem Fenster, das die Zeile abschneidet",
      whole: "In Kloster AI Studio",
      spaces: "[180 Leerzeichen]",
      link: "So prüfst du einen Befehl, bevor eine KI ihn ausführt",
    },
    data: {
      title: "Was bei dir bleibt und was hinausgeht",
      lead: "Die App schickt deinen Code nur an den KI-Anbieter, den du verbindest. Dazwischen steht kein Server von Kloster.",
      staysTitle: "Bleibt auf deinem Computer",
      stays: [
        "Deine Projektdateien",
        "Unterhaltungen und Ausgaben von Befehlen, in einer Datenbankdatei",
        "Deine Schlüssel, im Passwortspeicher des Systems",
      ],
      leavesTitle: "Geht an deinen KI-Anbieter",
      leaves: [
        "Deine Nachricht und im Modus Fragen die bisherige Unterhaltung",
        "Dateien, die du anhängst, und Teile, die das Modell lesen will",
        "Die Ausgabe der Befehle, die du dafür ausgeführt hast",
      ],
      link: "Die ganze Liste, und wie du deine Daten löschst",
    },
    project: {
      title: "Ein Projekt anzusehen startet nicht seine Programme",
      git: "Ein Git-Repository kann Programme nennen, die Git von selbst startet, sogar bei einer einfachen Statusabfrage. Der Git-Bereich schaltet sie aus, bevor er hinschaut. Wenn das nicht geht, hält er an und sagt es.",
      secrets:
        "Dateien, in denen meist Geheimnisse stehen, etwa private Schlüssel und Dateien namens .env, sind in der Dateiliste und für das Modell ausgeblendet.",
      link: "So öffnest du ein Repository, dem du nicht vertraust",
    },
    limits: {
      title: "Was sie noch nicht kann",
      lead: "Das ist Version 0.2.5. Kenne diese Grenzen, bevor du sie für echte Arbeit nutzt.",
      unpublished: {
        title: "Es gibt kein öffentliches Installationsprogramm.",
        text: "Die Installationsprogramme laufen in unseren Tests, sind aber noch nicht veröffentlicht. Bis dahin baust du die App selbst.",
      },
      unsigned: {
        title: "Dein System warnt dich beim ersten Start.",
        text: "Noch sind nicht alle Installationsprogramme signiert. Die Download-Seite sagt, was du sehen wirst und wie du die Datei prüfst.",
      },
      list: [
        {
          title: "Befehle laufen nicht abgeschottet.",
          text: "Ein Befehl, den du genehmigst, läuft mit deinem Benutzerkonto und kommt an andere Ordner und das Netzwerk.",
        },
        {
          title: "Verschlüsselung braucht einen Passwortspeicher.",
          text: "Ab Version 0.2.5 ist die Datenbank mit den Unterhaltungen verschlüsselt. Auf einem Computer ohne Passwortspeicher, was unter Linux vorkommt, ist sie es nicht.",
        },
        {
          title: "Windows ist am besten getestet.",
          text: "Unter macOS und Linux installieren, starten und entfernen automatische Tests die App. Bisher haben sie dort nur wenige Menschen benutzt.",
        },
      ],
    },
    guides: {
      title: "Anleitungen für die Arbeit mit KI am Code",
      lead: "Sie helfen bei jedem Assistenten, nicht nur bei diesem.",
      all: "Alle Anleitungen",
    },
    questions: {
      title: "Fragen",
      list: [
        {
          question: "Was kostet sie?",
          answer:
            "Die App ist kostenlos. Mit deinem eigenen Schlüssel brauchst du kein Konto, und dein KI-Anbieter berechnet dir, was du verbrauchst.",
        },
        {
          question: "Kann sie meine MCP-Server und Skills nutzen?",
          answer:
            "Ja, in Bearbeiten und Agent. Füge einen Server von Hand hinzu oder füge den mcpServers-Text aus einer anderen App ein. Jeder Aufruf eines Servers wartet auf deine Zustimmung, wie ein Befehl. Server mit OAuth-Anmeldung funktionieren noch nicht.",
        },
        {
          question: "Kann sie eine Datei ändern, während ich nicht hinschaue?",
          answer:
            "Nicht über die Dateiwerkzeuge der App, außer du schaltest für eine Aufgabe den Autopiloten ein. Ohne ihn schreiben sie erst, wenn du eine Änderung genehmigst und dann „In die Datei schreiben“ wählst. Ein Befehl ist etwas anderes: Hast du ihn genehmigt und gestartet, kann er alles tun, was das Programm eben tut.",
        },
        {
          question: "Was, wenn ich die Datei bearbeite, während eine Änderung wartet?",
          answer:
            "Die App vergleicht die Datei mit der Version, für die die Änderung gemacht wurde. Sind sie verschieden, schreibt sie nicht, und deine Bearbeitung bleibt.",
        },
        {
          question: "Ersetzt sie meinen Editor?",
          answer:
            "Nein. Sie zeigt Dateien und Änderungen, hat aber keinen Code-Editor. Die meisten werden ihren Editor daneben offen lassen.",
        },
      ],
    },
  },
  fr: {
    pageTitle: "Kloster AI Studio : application gratuite pour coder avec l’IA",
    description:
      "Une application de bureau pour coder avec l’IA. Elle travaille dans le dossier que vous choisissez, avec votre propre clé, et montre chaque modification et chaque commande avant d’agir.",
    title: ["Votre code.", "Vos règles."],
    motion: { stop: "Arrêter l’animation", start: "Lancer l’animation" },
    intro:
      "Kloster AI Studio est une application de bureau. Elle travaille dans le dossier de projet que vous choisissez, avec votre propre clé d’IA, et vous montre d’abord chaque modification et chaque commande.",
    introShort:
      "Une application pour votre ordinateur. L’IA travaille dans votre projet, et vous voyez d’abord chaque modification.",
    windowAlt:
      "La fenêtre de l’application avec la tâche « Vérifier le formulaire de connexion ». La modification proposée de login-form.ts a une ligne supprimée et sept lignes ajoutées ; en dessous se trouvent les boutons Approuver la modification et Refuser.",
    windowCaption: "L’application de bureau, version 0.2.5, avec un projet d’exemple.",
    start: {
      title: "Commencer en trois étapes",
      lead: "L’application vous guide à la première ouverture.",
      alt: "L’étape Connecter un modèle : un choix entre Claude, ChatGPT, Gemini, OpenRouter, Ollama et un autre serveur, et un champ pour la clé.",
      steps: [
        {
          title: "Choisir un dossier de projet",
          text: "Choisissez le dossier de votre code. L’application travaille uniquement dedans et ne l’envoie nulle part.",
        },
        {
          title: "Connecter un modèle",
          text: "Il vous faut une clé de l’entreprise qui propose le modèle, et vous la payez directement. Connectez-vous sur l’une de ces pages, créez une clé et collez-la dans l’application :",
        },
        {
          title: "Écrire la première tâche",
          text: "Dites ce qu’il faut créer, corriger ou expliquer. Vous voyez d’abord chaque modification, et aucun fichier n’est touché sans votre accord.",
        },
      ],
      noKey: "Pas de clé ? Utilisez un modèle sur votre propre ordinateur",
    },
    rule: {
      title: "Pas une ligne sans vous",
      lead: "Appuyez sur les boutons. L’application suit les deux mêmes étapes : vous approuvez une modification, puis vous l’écrivez dans le fichier. D’ici là, le fichier sur le disque reste tel quel.",
    },
    terminal: {
      title: "Le terminal de cette page",
      name: "terminal du site",
      hello: "Bonjour !",
      command: "Commande",
      facts: [
        ["Clé", "dans le coffre à mots de passe de votre système"],
        ["Code", "dans votre dossier"],
        ["Modèles", "Claude, ChatGPT, Gemini, OpenRouter, Ollama ou votre propre serveur"],
        ["Requête", "directement à l’entreprise que vous avez choisie"],
        ["Publicité", "aucune dans l’application"],
        ["Langues", "onze, dont le français"],
        ["Systèmes", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      où se trouve votre clé\nmcp       serveurs et compétences\nmorning   le jour se lève\nnoon      le soleil est haut\nsunset    les lumières s’allument\nnight     aurores boréales\nget       télécharger\nclear     effacer l’écran",
        keys: "Windows, macOS ou Linux garde la clé lui-même. L’application ne la montre plus jamais.",
        mcp: "Les serveurs MCP et les compétences fonctionnent dans Édition et Agent. Chaque appel à un serveur attend votre accord.",
        morning: "Bonjour, le jour se lève.",
        noon: "Il est midi.",
        sunset: "Coucher de soleil. Les lumières du cloître sont allumées.",
        night: "Bonne nuit.",
        get: "Le bouton est plus bas.",
        unknown: "Cette commande n’existe pas. Tapez help.",
      },
    },
    final: {
      title: "L’ordinateur est de nouveau à vous",
      button: "Télécharger Kloster",
      systems: "Windows, macOS et Linux",
    },
    modes: {
      title: "Trois modes, une règle",
      lead: "Choisissez ce que le modèle peut regarder et proposer. Par défaut, aucun mode n’écrit de fichier et ne lance de commande sans vous. Seul le pilote automatique le fait, et c’est à vous de l’activer.",
      facts: {
        reads: "Lit",
        rounds: "Travaille",
      },
      list: [
        {
          name: "Question",
          text: "Posez des questions sur le code que vous joignez vous-même. Le modèle répond et ne touche à rien.",
          example: "« Pourquoi ce test échoue-t-il sous Windows ? »",
          reads: "Les fichiers que vous joignez",
          rounds: "Le temps d’une réponse",
        },
        {
          name: "Édition",
          text: "Une modification claire. Vous voyez d’abord chaque ligne, puis vous décidez.",
          example: "« Ajoute un état de chargement à la page des commandes. »",
          reads: "Le dossier du projet",
          rounds: "Jusqu’à 10 échanges",
        },
        {
          name: "Agent",
          text: "Un travail en plusieurs étapes. Le modèle lit le projet et propose. Les fichiers et les commandes vous attendent.",
          example:
            "« Regroupe les fonctions de date dans un seul fichier sans casser les imports. »",
          reads: "Le dossier du projet, avec un plan",
          rounds: "Jusqu’à 25 échanges",
        },
      ],
      link: "Quel mode convient à votre tâche",
    },
    models: {
      title: "Vous choisissez le modèle",
      lead: "L’application n’a pas de modèle à elle. Vous en connectez un de l’une de ces façons, et vous pouvez en changer à tout moment.",
      facts: { key: "Clé", price: "Prix" },
      list: [
        {
          name: "Directement chez l’entreprise",
          models: "Claude, ChatGPT, Gemini" as string | null,
          text: "Les requêtes vont à Anthropic, OpenAI ou Google, sans intermédiaire.",
          key: "Sur la page de l’entreprise",
          price: "Vous payez à l’entreprise ce que vous utilisez",
        },
        {
          name: "Plusieurs entreprises à la fois",
          models: "OpenRouter" as string | null,
          text: "Des centaines de modèles après une seule connexion. Vos requêtes passent par OpenRouter vers l’entreprise qui fait tourner le modèle.",
          key: "Vous vous connectez dans le navigateur",
          price: "Certains modèles sont gratuits, avec une limite par jour",
        },
        {
          name: "Sur votre propre ordinateur",
          models: "Ollama, LM Studio" as string | null,
          text: "Les requêtes ne quittent pas l’ordinateur. Les petits modèles se trompent plus souvent et demandent de la patience.",
          key: "Pas nécessaire",
          price: "Gratuit",
        },
        {
          name: "Un autre serveur",
          models: null as string | null,
          text: "Les adresses de ces services sont déjà prêtes. Vous pouvez aussi saisir votre propre serveur s’il est compatible avec l’API d’OpenAI. Un seul peut être connecté à la fois.",
          key: "Celle du service, ou aucune pour votre propre serveur",
          price: "Fixé par le service",
        },
      ],
      link: "Comment connecter un modèle, étape par étape",
    },
    command: {
      title: "Vous voyez toute la commande, même la partie qui se cache",
      lead: "De longs vides et des caractères invisibles peuvent pousser la fin d’une commande hors de vue. L’application montre chaque argument sur sa propre ligne et signale ce que vous ne pouviez pas voir.",
      cut: "Dans une fenêtre qui coupe la ligne",
      whole: "Dans Kloster AI Studio",
      spaces: "[180 espaces]",
      link: "Comment vérifier une commande avant qu’une IA ne la lance",
    },
    data: {
      title: "Ce qui reste chez vous et ce qui part",
      lead: "L’application envoie votre code uniquement au fournisseur d’IA que vous connectez. Aucun serveur Kloster entre les deux.",
      staysTitle: "Reste sur votre ordinateur",
      stays: [
        "Les fichiers de votre projet",
        "Les conversations et la sortie des commandes, dans un fichier de base de données",
        "Vos clés, dans le coffre à mots de passe du système",
      ],
      leavesTitle: "Part chez votre fournisseur d’IA",
      leaves: [
        "Votre message et, en mode Question, la conversation qui précède",
        "Les fichiers que vous joignez et les parties que le modèle demande à lire",
        "La sortie des commandes que vous avez lancées pour lui",
      ],
      link: "La liste complète, et comment supprimer vos données",
    },
    project: {
      title: "Regarder un projet ne lance pas ses programmes",
      git: "Un dépôt Git peut nommer des programmes que Git lance tout seul, même pour une simple vérification d’état. L’onglet Git les désactive avant de regarder. S’il ne peut pas, il s’arrête et le dit.",
      secrets:
        "Les fichiers qui contiennent d’habitude des secrets, comme les clés privées et les fichiers nommés .env, sont cachés dans la liste des fichiers et pour le modèle.",
      link: "Comment ouvrir un dépôt auquel vous ne faites pas confiance",
    },
    limits: {
      title: "Ce qu’elle ne fait pas encore",
      lead: "C’est la version 0.2.5. Connaissez ces limites avant de l’utiliser pour un vrai travail.",
      unpublished: {
        title: "Il n’y a pas d’installateur public.",
        text: "Les installateurs fonctionnent dans nos tests, mais ils ne sont pas encore publiés. Pour l’instant, vous compilez l’application vous-même.",
      },
      unsigned: {
        title: "Votre système vous avertit au premier démarrage.",
        text: "Les installateurs ne sont pas encore tous signés. La page de téléchargement dit ce que vous verrez et comment vérifier le fichier.",
      },
      list: [
        {
          title: "Les commandes ne sont pas isolées.",
          text: "Une commande que vous approuvez s’exécute avec votre compte et peut atteindre d’autres dossiers et le réseau.",
        },
        {
          title: "Le chiffrement demande un coffre de mots de passe.",
          text: "À partir de la version 0.2.5, la base des conversations est chiffrée. Sur un ordinateur sans coffre de mots de passe, ce qui arrive sous Linux, elle ne l’est pas.",
        },
        {
          title: "Windows est le système le plus testé.",
          text: "Sous macOS et Linux, des tests automatiques installent, lancent et suppriment l’application. Peu de gens l’y ont utilisée.",
        },
      ],
    },
    guides: {
      title: "Guides pour travailler sur du code avec l’IA",
      lead: "Ils servent avec tous les assistants, pas seulement celui-ci.",
      all: "Tous les guides",
    },
    questions: {
      title: "Questions",
      list: [
        {
          question: "Combien ça coûte ?",
          answer:
            "L’application est gratuite. Avec votre propre clé, vous n’avez pas besoin de compte, et votre fournisseur d’IA vous facture ce que vous utilisez.",
        },
        {
          question: "Peut-elle utiliser mes serveurs MCP et mes compétences ?",
          answer:
            "Oui, dans Édition et Agent. Ajoutez un serveur à la main ou collez le texte mcpServers d’une autre application. Chaque appel à un serveur attend votre accord, comme une commande. Les serveurs qui demandent une connexion OAuth ne fonctionnent pas encore.",
        },
        {
          question: "Peut-elle modifier un fichier pendant que je ne regarde pas ?",
          answer:
            "Pas avec les outils de fichiers de l’application, sauf si vous activez le pilote automatique pour une tâche. Sans lui, ils n’écrivent qu’après que vous avez approuvé une modification puis choisi « Écrire dans le fichier ». Une commande, c’est différent : une fois approuvée et lancée, elle peut faire tout ce que fait ce programme.",
        },
        {
          question: "Et si je modifie le fichier pendant qu’une modification attend ?",
          answer:
            "L’application compare le fichier avec la version pour laquelle la modification a été faite. S’ils diffèrent, elle refuse d’écrire, et votre travail reste.",
        },
        {
          question: "Remplace-t-elle mon éditeur ?",
          answer:
            "Non. Elle montre les fichiers et les modifications, mais elle n’a pas d’éditeur de code. La plupart des gens garderont leur éditeur ouvert à côté.",
        },
      ],
    },
  },
  pt: {
    pageTitle: "Kloster AI Studio: aplicativo gratuito para programar com IA",
    description:
      "Um aplicativo para computador para programar com IA. Ele trabalha na pasta que você escolhe, com a sua própria chave, e mostra cada mudança e cada comando antes de agir.",
    title: ["Seu código.", "Suas regras."],
    motion: { stop: "Parar o movimento", start: "Iniciar o movimento" },
    intro:
      "O Kloster AI Studio é um aplicativo para computador. Ele trabalha na pasta do projeto que você escolhe, com a sua própria chave de IA, e mostra antes cada mudança e cada comando.",
    introShort:
      "Um aplicativo para o seu computador. A IA trabalha no seu projeto, e você vê cada mudança antes.",
    windowAlt:
      "A janela do aplicativo com a tarefa “Conferir o formulário de login”. A mudança proposta em login-form.ts tem uma linha removida e sete adicionadas; abaixo estão os botões Aprovar mudança e Recusar.",
    windowCaption: "O aplicativo para computador, versão 0.2.5, com um projeto de exemplo.",
    start: {
      title: "Comece em três etapas",
      lead: "O aplicativo guia você por elas quando é aberto pela primeira vez.",
      alt: "A etapa Conectar um modelo: uma escolha entre Claude, ChatGPT, Gemini, OpenRouter, Ollama e outro servidor, e um campo para a chave.",
      steps: [
        {
          title: "Escolha uma pasta de projeto",
          text: "Escolha a pasta com o seu código. O aplicativo trabalha só dentro dela e não a envia para lugar nenhum.",
        },
        {
          title: "Conecte um modelo",
          text: "Você precisa de uma chave da empresa que oferece o modelo e paga direto a ela. Entre em uma destas páginas, crie uma chave e cole no aplicativo:",
        },
        {
          title: "Escreva a primeira tarefa",
          text: "Diga o que criar, corrigir ou explicar. Você vê cada mudança antes, e nenhum arquivo é tocado até você aprovar.",
        },
      ],
      noKey: "Sem chave? Use um modelo no seu próprio computador",
    },
    rule: {
      title: "Nenhuma linha sem você",
      lead: "Aperte os botões. O aplicativo funciona nas mesmas duas etapas: você aprova uma mudança e depois grava no arquivo. Até lá, o arquivo no disco continua como estava.",
    },
    terminal: {
      title: "O terminal desta página",
      name: "terminal do site",
      hello: "Olá!",
      command: "Comando",
      facts: [
        ["Chave", "no cofre de senhas do seu sistema"],
        ["Código", "na sua pasta"],
        ["Modelos", "Claude, ChatGPT, Gemini, OpenRouter, Ollama ou o seu próprio servidor"],
        ["Pedido", "direto para a empresa que você escolheu"],
        ["Anúncios", "nenhum no aplicativo"],
        ["Idiomas", "onze, incluindo o português"],
        ["Sistemas", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      onde está a sua chave\nmcp       servidores e habilidades\nmorning   o dia começa\nnoon      o sol está alto\nsunset    as luzes se acendem\nnight     aurora boreal\nget       baixar\nclear     limpar a tela",
        keys: "O próprio Windows, macOS ou Linux guarda a chave. O aplicativo nunca mais a mostra.",
        mcp: "Servidores MCP e habilidades funcionam em Editar e Agente. Cada chamada a um servidor espera a sua aprovação.",
        morning: "Bom dia.",
        noon: "É meio-dia.",
        sunset: "Pôr do sol. As luzes do claustro estão acesas.",
        night: "Boa noite.",
        get: "O botão está mais abaixo.",
        unknown: "Esse comando não existe. Digite help.",
      },
    },
    final: {
      title: "O computador é seu de novo",
      button: "Baixar o Kloster",
      systems: "Windows, macOS e Linux",
    },
    modes: {
      title: "Três modos, uma regra",
      lead: "Escolha quanto o modelo pode ver e propor. Por padrão, nenhum deles grava um arquivo ou roda um comando sem você. Só o piloto automático faz isso, e é você quem precisa ligá-lo.",
      facts: {
        reads: "Lê",
        rounds: "Trabalha",
      },
      list: [
        {
          name: "Perguntar",
          text: "Pergunte sobre o código que você mesmo anexa. O modelo responde e não toca em nada.",
          example: "“Por que este teste falha no Windows?”",
          reads: "Os arquivos que você anexa",
          rounds: "Uma resposta",
        },
        {
          name: "Editar",
          text: "Uma mudança clara. Você vê cada linha antes e depois decide.",
          example: "“Adicione um estado de carregamento à página de pedidos.”",
          reads: "A pasta do projeto",
          rounds: "Até 10 rodadas",
        },
        {
          name: "Agente",
          text: "Trabalho em várias etapas. O modelo lê o projeto e propõe. Arquivos e comandos esperam por você.",
          example:
            "“Junte as funções de data em um arquivo só e mantenha todas as importações funcionando.”",
          reads: "A pasta do projeto, com um plano",
          rounds: "Até 25 rodadas",
        },
      ],
      link: "Qual modo combina com a sua tarefa",
    },
    models: {
      title: "Você escolhe o modelo",
      lead: "O aplicativo não tem um modelo próprio. Você conecta um de uma destas formas e pode trocar quando quiser.",
      facts: { key: "Chave", price: "Preço" },
      list: [
        {
          name: "Direto da empresa",
          models: "Claude, ChatGPT, Gemini" as string | null,
          text: "Os pedidos vão para a Anthropic, a OpenAI ou o Google, sem ninguém no meio.",
          key: "Na página da empresa",
          price: "Você paga à empresa pelo que usa",
        },
        {
          name: "Muitas empresas de uma vez",
          models: "OpenRouter" as string | null,
          text: "Centenas de modelos depois de um único login. Os seus pedidos passam pela OpenRouter até a empresa que roda o modelo.",
          key: "Você entra pelo navegador",
          price: "Alguns modelos são grátis, com limite por dia",
        },
        {
          name: "No seu próprio computador",
          models: "Ollama, LM Studio" as string | null,
          text: "Os pedidos não saem do computador. Modelos pequenos erram mais e pedem paciência.",
          key: "Não precisa",
          price: "Grátis",
        },
        {
          name: "Outro servidor",
          models: null as string | null,
          text: "Os endereços destes serviços já estão prontos. Você também pode informar o seu próprio servidor, se ele for compatível com a API da OpenAI. Só um pode ficar conectado por vez.",
          key: "Do serviço, ou nenhuma para o seu próprio servidor",
          price: "Definido pelo serviço",
        },
      ],
      link: "Como conectar um modelo, etapa por etapa",
    },
    command: {
      title: "Você vê o comando inteiro, até a parte que se esconde",
      lead: "Espaços longos e caracteres invisíveis podem empurrar o fim de um comando para fora da vista. O aplicativo mostra cada argumento em sua própria linha e marca o que você não conseguia ver.",
      cut: "Em uma janela que corta a linha",
      whole: "No Kloster AI Studio",
      spaces: "[180 espaços]",
      link: "Como conferir um comando antes que uma IA o rode",
    },
    data: {
      title: "O que fica com você e o que sai",
      lead: "O aplicativo envia o seu código só para o provedor de IA que você conecta. Não há servidor do Kloster no meio.",
      staysTitle: "Fica no seu computador",
      stays: [
        "Os arquivos do seu projeto",
        "Conversas e saídas de comandos, em um arquivo de banco de dados",
        "As suas chaves, no cofre de senhas do sistema",
      ],
      leavesTitle: "Vai para o seu provedor de IA",
      leaves: [
        "A sua mensagem e, no modo Perguntar, a conversa anterior",
        "Os arquivos que você anexa e as partes que o modelo pede para ler",
        "A saída dos comandos que você rodou para ele",
      ],
      link: "A lista completa e como excluir os seus dados",
    },
    project: {
      title: "Olhar um projeto não inicia os programas dele",
      git: "Um repositório Git pode indicar programas que o Git inicia sozinho, mesmo em uma simples consulta de status. A aba Git os desliga antes de olhar. Se não conseguir, ela para e avisa.",
      secrets:
        "Arquivos que costumam guardar segredos, como chaves privadas e arquivos chamados .env, ficam ocultos na lista de arquivos e para o modelo.",
      link: "Como abrir um repositório em que você não confia",
    },
    limits: {
      title: "O que ele ainda não faz",
      lead: "Esta é a versão 0.2.5. Conheça estes limites antes de usar em trabalho de verdade.",
      unpublished: {
        title: "Não há instalador público.",
        text: "Os instaladores funcionam nos nossos testes, mas ainda não saíram. Por enquanto, você mesmo compila o aplicativo.",
      },
      unsigned: {
        title: "O seu sistema avisa na primeira abertura.",
        text: "Nem todos os instaladores são assinados ainda. A página de download diz o que você verá e como conferir o arquivo.",
      },
      list: [
        {
          title: "Os comandos não ficam isolados.",
          text: "Um comando que você aprova roda com a sua conta de usuário e pode alcançar outras pastas e a rede.",
        },
        {
          title: "A criptografia precisa de um cofre de senhas.",
          text: "A partir da versão 0.2.5 o banco de dados das conversas é criptografado. Em um computador sem cofre de senhas, o que acontece no Linux, ele não é.",
        },
        {
          title: "O Windows é o mais testado.",
          text: "No macOS e no Linux, testes automáticos instalam, iniciam e removem o aplicativo. Pouca gente o usou lá.",
        },
      ],
    },
    guides: {
      title: "Guias para trabalhar com IA em código",
      lead: "Eles servem para qualquer assistente, não só para este.",
      all: "Todos os guias",
    },
    questions: {
      title: "Perguntas",
      list: [
        {
          question: "Quanto custa?",
          answer:
            "O aplicativo é grátis. Com a sua própria chave, você não precisa de conta, e o seu provedor de IA cobra pelo que você usa.",
        },
        {
          question: "Ele pode usar os meus servidores MCP e habilidades?",
          answer:
            "Sim, em Editar e Agente. Adicione um servidor à mão ou cole o texto mcpServers de outro aplicativo. Cada chamada a um servidor espera a sua aprovação, como um comando. Servidores que exigem login OAuth ainda não funcionam.",
        },
        {
          question: "Ele pode mudar um arquivo enquanto eu não estou olhando?",
          answer:
            "Não pelas ferramentas de arquivo do aplicativo, a menos que você ligue o piloto automático para uma tarefa. Sem ele, elas só gravam depois que você aprova uma mudança e escolhe “Gravar no arquivo”. Um comando é diferente: depois de aprovado e iniciado, ele pode fazer tudo o que aquele programa faz.",
        },
        {
          question: "E se eu editar o arquivo enquanto uma mudança espera?",
          answer:
            "O aplicativo compara o arquivo com a versão para a qual a mudança foi feita. Se forem diferentes, ele se recusa a gravar, e a sua edição fica.",
        },
        {
          question: "Ele substitui o meu editor?",
          answer:
            "Não. Ele mostra arquivos e mudanças, mas não tem editor de código. A maioria das pessoas vai manter o editor aberto ao lado.",
        },
      ],
    },
  },
  ja: {
    pageTitle: "Kloster AI Studio：無料の AI コーディングアプリ",
    description:
      "AI とコードを書くためのデスクトップアプリ。選んだフォルダーの中で、あなた自身のキーを使って動きます。ファイルの変更もコマンドも、何かが起きる前にすべて見せます。",
    title: ["あなたのコード。", "あなたのルール。"],
    motion: { stop: "動きを止める", start: "動きを再生する" },
    intro:
      "Kloster AI Studio はデスクトップアプリです。選んだプロジェクトフォルダーの中で、あなた自身の AI キーを使って動き、変更とコマンドを必ず先に見せます。",
    introShort:
      "あなたのコンピューターで動くアプリです。AI がプロジェクトで作業し、変更は必ず先に確認できます。",
    windowAlt:
      "タスク「ログインフォームを確認する」を開いたアプリの画面。login-form.ts への変更案では1行が削除され、7行が追加されています。その下に「変更を承認」と「却下」のボタンがあります。",
    windowCaption: "デスクトップアプリ、バージョン 0.2.5。プロジェクトは見本です。",
    start: {
      title: "3つのステップで始める",
      lead: "初めて開いたときに、アプリが順番に案内します。",
      alt: "「モデルを接続」のステップ。Claude、ChatGPT、Gemini、OpenRouter、Ollama、ほかのサーバーから選び、キーを入力する欄があります。",
      steps: [
        {
          title: "プロジェクトフォルダーを選ぶ",
          text: "コードのあるフォルダーを選んでください。アプリはその中だけで動き、フォルダーをアップロードしません。",
        },
        {
          title: "モデルを接続する",
          text: "モデルを提供する会社のキーが必要です。料金はその会社に直接払います。次のどれかのページでサインインし、キーを作ってアプリに貼り付けてください。",
        },
        {
          title: "最初のタスクを書く",
          text: "作りたいもの、直したいこと、知りたいことを書いてください。変更は必ず先に見られ、承認するまでどのファイルにも触れません。",
        },
      ],
      noKey: "キーがない場合は、自分のコンピューターのモデルを使えます",
    },
    rule: {
      title: "あなたなしでは1行も書かない",
      lead: "ボタンを押してみてください。アプリも同じ2つの段階で動きます。変更を承認し、それからファイルに書き込みます。それまで、ディスク上のファイルは元のままです。",
    },
    terminal: {
      title: "このページのターミナル",
      name: "サイトのターミナル",
      hello: "こんにちは！",
      command: "コマンド",
      facts: [
        ["キー", "システムのパスワード保管庫の中"],
        ["コード", "あなたのフォルダーの中"],
        ["モデル", "Claude、ChatGPT、Gemini、OpenRouter、Ollama、または自分のサーバー"],
        ["リクエスト", "選んだ会社へ直接"],
        ["広告", "アプリにはありません"],
        ["言語", "日本語を含む11言語"],
        ["システム", "Windows、macOS、Linux"],
      ],
      answers: {
        help: "keys      キーの保管場所\nmcp       サーバーとスキル\nmorning   一日の始まり\nnoon      日が高い\nsunset    明かりがともる\nnight     オーロラ\nget       ダウンロード\nclear     画面を消す",
        keys: "キーは Windows、macOS、Linux 自身が保管します。アプリが再び表示することはありません。",
        mcp: "MCP サーバーとスキルは「編集」と「エージェント」で使えます。サーバーの呼び出しは毎回、承認を待ちます。",
        morning: "おはようございます。",
        noon: "正午です。",
        sunset: "日が沈みました。回廊に明かりがともっています。",
        night: "おやすみなさい。",
        get: "ボタンは下にあります。",
        unknown: "そのコマンドはありません。help と入力してください。",
      },
    },
    final: {
      title: "コンピューターは、またあなたのものに",
      button: "Kloster をダウンロード",
      systems: "Windows、macOS、Linux",
    },
    modes: {
      title: "3つのモード、1つのルール",
      lead: "モデルがどこまで見て、提案してよいかを選びます。初期設定では、どのモードもあなたなしにファイルを書いたりコマンドを実行したりしません。それをするのはオートパイロットだけで、自分でオンにする必要があります。",
      facts: {
        reads: "読むもの",
        rounds: "作業の長さ",
      },
      list: [
        {
          name: "質問",
          text: "自分で添付したコードについて質問します。モデルは答えるだけで、何にも触れません。",
          example: "「このテストが Windows で失敗するのはなぜ？」",
          reads: "添付したファイル",
          rounds: "回答1回",
        },
        {
          name: "編集",
          text: "はっきりした変更を1つ。まず全部の行を見て、それから決めます。",
          example: "「注文ページに読み込み中の表示を付けて。」",
          reads: "プロジェクトフォルダー",
          rounds: "最大10往復",
        },
        {
          name: "エージェント",
          text: "いくつかの段階に分けて作業します。モデルがプロジェクトを読んで提案し、ファイルとコマンドはあなたを待ちます。",
          example: "「日付の関数を1つのファイルにまとめて、import が全部動くようにして。」",
          reads: "プロジェクトフォルダー。計画付き",
          rounds: "最大25往復",
        },
      ],
      link: "タスクに合うモードの選び方",
    },
    models: {
      title: "モデルはあなたが選ぶ",
      lead: "アプリ専用のモデルはありません。次のどれかの方法で接続し、いつでも変えられます。",
      facts: { key: "キー", price: "料金" },
      list: [
        {
          name: "会社から直接",
          models: "Claude、ChatGPT、Gemini" as string | null,
          text: "リクエストは Anthropic、OpenAI、Google へ送られ、間に入る会社はありません。",
          key: "その会社のページで作る",
          price: "使った分をその会社に払う",
        },
        {
          name: "多くの会社をまとめて",
          models: "OpenRouter" as string | null,
          text: "1回のサインインで何百ものモデルが使えます。リクエストは OpenRouter を通って、モデルを動かす会社に届きます。",
          key: "ブラウザでサインインする",
          price: "無料のモデルもある（1日の上限あり）",
        },
        {
          name: "自分のコンピューターで",
          models: "Ollama、LM Studio" as string | null,
          text: "リクエストはコンピューターの外に出ません。小さなモデルは間違いが多く、時間もかかります。",
          key: "不要",
          price: "無料",
        },
        {
          name: "ほかのサーバー",
          models: null as string | null,
          text: "これらのサービスのアドレスは登録済みです。OpenAI の API と互換性があれば、自分のサーバーも入力できます。同時に接続できるのは1つです。",
          key: "サービスのキー。自分のサーバーなら、なくてもよい",
          price: "サービスが決める",
        },
      ],
      link: "モデルの接続方法を順番に見る",
    },
    command: {
      title: "隠れた部分まで、コマンド全体が見える",
      lead: "長い空白や見えない文字は、コマンドの終わりを画面の外へ押し出すことがあります。アプリは引数を1行に1つずつ表示し、見えなかったものに印を付けます。",
      cut: "行が途中で切れる画面では",
      whole: "Kloster AI Studio では",
      spaces: "[空白180個]",
      link: "AI が実行する前にコマンドを確認する方法",
    },
    data: {
      title: "手元に残るもの、外に出るもの",
      lead: "アプリがコードを送るのは、あなたが接続した AI プロバイダーだけです。間に Kloster のサーバーはありません。",
      staysTitle: "コンピューターに残るもの",
      stays: [
        "プロジェクトのファイル",
        "会話とコマンドの出力（1つのデータベースファイル）",
        "プロバイダーのキー（システムのパスワード保管庫）",
      ],
      leavesTitle: "AI プロバイダーに送られるもの",
      leaves: [
        "メッセージ。「質問」モードではそれまでの会話も",
        "添付したファイルと、モデルが読みたいと求めた部分",
        "そのために実行したコマンドの出力",
      ],
      link: "すべての一覧と、データの削除方法",
    },
    project: {
      title: "プロジェクトを見るだけで、中のプログラムは動かない",
      git: "Git リポジトリは、Git が自動で起動するプログラムを指定できます。簡単な状態確認でも起動します。Git タブは見る前にそれらをオフにします。できない場合は、止まって知らせます。",
      secrets:
        "秘密鍵や .env という名前のファイルなど、ふつう秘密が入っているファイルは、ファイル一覧にもモデルにも表示しません。",
      link: "信頼できないリポジトリの開き方",
    },
    limits: {
      title: "まだできないこと",
      lead: "これはバージョン 0.2.5 です。本格的な仕事に使う前に、次の制限を知っておいてください。",
      unpublished: {
        title: "公開のインストーラーはありません。",
        text: "インストーラーは私たちのテストでは動いていますが、まだ公開していません。今のところ、アプリは自分でビルドします。",
      },
      unsigned: {
        title: "初めて起動するとき、システムが警告を出します。",
        text: "まだすべてのインストーラーに署名があるわけではありません。何が表示されるか、ファイルをどう確認するかは、ダウンロードページにあります。",
      },
      list: [
        {
          title: "コマンドは隔離されません。",
          text: "承認したコマンドはあなたのユーザーアカウントで動き、ほかのフォルダーやネットワークにも届きます。",
        },
        {
          title: "暗号化にはパスワード保管庫が必要です。",
          text: "バージョン 0.2.5 から会話のデータベースは暗号化されます。パスワード保管庫のないコンピューター（Linux ではあり得ます）では暗号化されません。",
        },
        {
          title: "いちばんテストしているのは Windows です。",
          text: "macOS と Linux では、自動テストがアプリをインストールし、起動し、削除しています。実際に使った人はまだ少数です。",
        },
      ],
    },
    guides: {
      title: "AI とコードを書くためのガイド",
      lead: "このアプリに限らず、どのアシスタントでも役に立ちます。",
      all: "すべてのガイド",
    },
    questions: {
      title: "よくある質問",
      list: [
        {
          question: "いくらかかりますか？",
          answer:
            "アプリは無料です。自分のキーを使えばアカウントは不要で、使った分の料金は AI プロバイダーから請求されます。",
        },
        {
          question: "自分の MCP サーバーやスキルを使えますか？",
          answer:
            "はい、「編集」と「エージェント」で使えます。サーバーを手で追加するか、ほかのアプリの mcpServers のテキストを貼り付けてください。サーバーの呼び出しは、コマンドと同じように毎回承認を待ちます。OAuth のサインインが必要なサーバーはまだ使えません。",
        },
        {
          question: "見ていない間にファイルを変えられることはありますか？",
          answer:
            "アプリのファイル用ツールでは、タスクでオートパイロットをオンにしない限りありません。変更を承認し、「ファイルに書き込む」を選んだ後にだけ書き込みます。コマンドは別です。承認して実行すると、そのプログラムにできることは何でもできます。",
        },
        {
          question: "変更が待っている間に、そのファイルを編集したら？",
          answer:
            "アプリは、変更案の元になった版とファイルを比べます。違っていれば書き込まず、あなたの編集が残ります。",
        },
        {
          question: "エディターの代わりになりますか？",
          answer:
            "いいえ。ファイルと変更は見られますが、コードエディターはありません。多くの人は、エディターを横に開いたまま使うことになります。",
        },
      ],
    },
  },
  ko: {
    pageTitle: "Kloster AI Studio: 무료 AI 코딩 앱",
    description:
      "AI와 함께 코딩하는 데스크톱 앱입니다. 고른 폴더 안에서 자신의 키로 작업하며, 무슨 일이 일어나기 전에 모든 파일 변경과 명령을 보여 줍니다.",
    title: ["나의 코드.", "나의 규칙."],
    motion: { stop: "움직임 멈추기", start: "움직임 시작" },
    intro:
      "Kloster AI Studio는 데스크톱 앱입니다. 고른 프로젝트 폴더 안에서 자신의 AI 키로 작업하며, 모든 변경과 명령을 먼저 보여 줍니다.",
    introShort:
      "컴퓨터에서 쓰는 앱입니다. AI가 프로젝트에서 작업하고, 모든 변경을 먼저 볼 수 있습니다.",
    windowAlt:
      "‘로그인 양식 확인’ 작업이 열린 앱 창. login-form.ts에 제안된 변경에는 제거된 줄 1개와 추가된 줄 7개가 있고, 그 아래에 ‘변경 승인’과 ‘거부’ 버튼이 있습니다.",
    windowCaption: "데스크톱 앱 0.2.5 버전. 예시 프로젝트입니다.",
    start: {
      title: "세 단계로 시작하기",
      lead: "앱을 처음 열면 단계마다 안내합니다.",
      alt: "‘모델 연결’ 단계: Claude, ChatGPT, Gemini, OpenRouter, Ollama, 다른 서버 중에서 고르고 키를 입력하는 칸이 있습니다.",
      steps: [
        {
          title: "프로젝트 폴더 고르기",
          text: "코드가 있는 폴더를 고르세요. 앱은 그 안에서만 작업하며 폴더를 업로드하지 않습니다.",
        },
        {
          title: "모델 연결하기",
          text: "모델을 제공하는 회사의 키가 필요하며 비용은 그 회사에 직접 냅니다. 아래 페이지 중 하나에서 로그인하고 키를 만들어 앱에 붙여 넣으세요:",
        },
        {
          title: "첫 작업 쓰기",
          text: "만들 것, 고칠 것, 알고 싶은 것을 쓰세요. 모든 변경을 먼저 보며, 승인하기 전에는 어떤 파일도 건드리지 않습니다.",
        },
      ],
      noKey: "키가 없나요? 자신의 컴퓨터에 있는 모델을 쓰세요",
    },
    rule: {
      title: "나 없이는 한 줄도 쓰지 않습니다",
      lead: "버튼을 눌러 보세요. 앱도 같은 두 단계로 작동합니다. 변경을 승인하고, 그다음 파일에 씁니다. 그때까지 디스크의 파일은 원래대로입니다.",
    },
    terminal: {
      title: "이 페이지의 터미널",
      name: "사이트 터미널",
      hello: "안녕하세요!",
      command: "명령",
      facts: [
        ["키", "시스템의 비밀번호 보관함에"],
        ["코드", "내 폴더에"],
        ["모델", "Claude, ChatGPT, Gemini, OpenRouter, Ollama 또는 자신의 서버"],
        ["요청", "고른 회사로 바로"],
        ["광고", "앱에는 없음"],
        ["언어", "한국어를 포함한 11개"],
        ["시스템", "Windows, macOS, Linux"],
      ],
      answers: {
        help: "keys      키가 있는 곳\nmcp       서버와 스킬\nmorning   하루의 시작\nnoon      해가 높이 뜸\nsunset    불이 켜짐\nnight     오로라\nget       다운로드\nclear     화면 지우기",
        keys: "Windows, macOS, Linux가 키를 직접 보관합니다. 앱은 키를 다시 보여 주지 않습니다.",
        mcp: "MCP 서버와 스킬은 ‘편집’과 ‘에이전트’에서 쓸 수 있습니다. 서버 호출마다 승인을 기다립니다.",
        morning: "좋은 아침입니다.",
        noon: "한낮입니다.",
        sunset: "해가 집니다. 회랑에 불이 켜졌습니다.",
        night: "안녕히 주무세요.",
        get: "버튼은 아래에 있습니다.",
        unknown: "없는 명령입니다. help를 입력하세요.",
      },
    },
    final: {
      title: "컴퓨터는 다시 나의 것",
      button: "Kloster 다운로드",
      systems: "Windows, macOS, Linux",
    },
    modes: {
      title: "세 가지 모드, 하나의 규칙",
      lead: "모델이 얼마나 보고 제안할 수 있는지 고르세요. 기본으로는 어떤 모드도 사용자 없이 파일을 쓰거나 명령을 실행하지 않습니다. 자동 실행만 그렇게 하며, 직접 켜야 합니다.",
      facts: {
        reads: "읽는 것",
        rounds: "작업 길이",
      },
      list: [
        {
          name: "질문",
          text: "직접 첨부한 코드에 대해 질문하세요. 모델은 답만 하고 아무것도 건드리지 않습니다.",
          example: "“이 테스트가 Windows에서 왜 실패하나요?”",
          reads: "첨부한 파일",
          rounds: "답변 한 번",
        },
        {
          name: "편집",
          text: "분명한 변경 하나. 먼저 모든 줄을 보고 결정합니다.",
          example: "“주문 페이지에 불러오는 중 표시를 추가해 줘.”",
          reads: "프로젝트 폴더",
          rounds: "최대 10회",
        },
        {
          name: "에이전트",
          text: "여러 단계로 하는 작업. 모델이 프로젝트를 읽고 제안합니다. 파일과 명령은 사용자를 기다립니다.",
          example: "“날짜 함수를 파일 하나로 모으고 모든 import가 계속 작동하게 해 줘.”",
          reads: "프로젝트 폴더와 계획",
          rounds: "최대 25회",
        },
      ],
      link: "작업에 맞는 모드 고르기",
    },
    models: {
      title: "모델은 직접 고릅니다",
      lead: "앱에 자체 모델은 없습니다. 아래 방법 중 하나로 연결하며, 언제든지 바꿀 수 있습니다.",
      facts: { key: "키", price: "가격" },
      list: [
        {
          name: "회사에서 바로",
          models: "Claude, ChatGPT, Gemini" as string | null,
          text: "요청은 중간에 아무도 거치지 않고 Anthropic, OpenAI, Google로 갑니다.",
          key: "그 회사의 페이지에서",
          price: "쓴 만큼 그 회사에 냅니다",
        },
        {
          name: "여러 회사를 한 번에",
          models: "OpenRouter" as string | null,
          text: "한 번 로그인하면 수백 개의 모델을 쓸 수 있습니다. 요청은 OpenRouter를 거쳐 모델을 운영하는 회사로 갑니다.",
          key: "브라우저에서 로그인합니다",
          price: "일부 모델은 무료, 하루 한도 있음",
        },
        {
          name: "자신의 컴퓨터에서",
          models: "Ollama, LM Studio" as string | null,
          text: "요청이 컴퓨터 밖으로 나가지 않습니다. 작은 모델은 실수가 더 많고 기다림이 필요합니다.",
          key: "필요 없음",
          price: "무료",
        },
        {
          name: "다른 서버",
          models: null as string | null,
          text: "이 서비스들의 주소는 미리 들어 있습니다. OpenAI API와 호환되면 자신의 서버도 입력할 수 있습니다. 한 번에 하나만 연결할 수 있습니다.",
          key: "서비스의 키. 자신의 서버라면 없어도 됨",
          price: "서비스가 정함",
        },
      ],
      link: "모델 연결 방법, 단계별로",
    },
    command: {
      title: "숨은 부분까지 명령 전체가 보입니다",
      lead: "긴 공백과 보이지 않는 문자는 명령의 끝을 화면 밖으로 밀어낼 수 있습니다. 앱은 인수를 한 줄에 하나씩 보여 주고 볼 수 없던 것을 표시합니다.",
      cut: "줄을 자르는 창에서",
      whole: "Kloster AI Studio에서",
      spaces: "[공백 180개]",
      link: "AI가 실행하기 전에 명령을 확인하는 방법",
    },
    data: {
      title: "남는 것과 나가는 것",
      lead: "앱은 연결한 AI 제공 회사에만 코드를 보냅니다. 중간에 Kloster 서버는 없습니다.",
      staysTitle: "컴퓨터에 남는 것",
      stays: [
        "프로젝트 파일",
        "대화와 명령 출력, 데이터베이스 파일 하나에",
        "제공 회사의 키, 시스템의 비밀번호 보관함에",
      ],
      leavesTitle: "AI 제공 회사로 가는 것",
      leaves: [
        "메시지, 그리고 ‘질문’ 모드에서는 이전 대화",
        "첨부한 파일과 모델이 읽겠다고 한 부분",
        "이를 위해 실행한 명령의 출력",
      ],
      link: "전체 목록과 데이터를 삭제하는 방법",
    },
    project: {
      title: "프로젝트를 보는 것만으로 프로그램이 시작되지 않습니다",
      git: "Git 저장소는 Git이 스스로 시작하는 프로그램을 지정할 수 있으며, 간단한 상태 확인에도 시작됩니다. Git 탭은 보기 전에 이를 끕니다. 끌 수 없으면 멈추고 알려 줍니다.",
      secrets:
        "개인 키나 .env라는 이름의 파일처럼 보통 비밀이 든 파일은 파일 목록과 모델에 보이지 않습니다.",
      link: "믿을 수 없는 저장소를 여는 방법",
    },
    limits: {
      title: "아직 못 하는 것",
      lead: "0.2.5 버전입니다. 실제 업무에 쓰기 전에 이 한계를 알아 두세요.",
      unpublished: {
        title: "공개된 설치 파일이 없습니다.",
        text: "설치 파일은 저희 테스트에서 작동하지만 아직 나오지 않았습니다. 지금은 앱을 직접 빌드해야 합니다.",
      },
      unsigned: {
        title: "처음 시작할 때 시스템이 경고합니다.",
        text: "아직 모든 설치 파일에 서명이 있는 것은 아닙니다. 무엇이 보이고 파일을 어떻게 확인하는지는 다운로드 페이지에 있습니다.",
      },
      list: [
        {
          title: "명령은 격리되지 않습니다.",
          text: "승인한 명령은 사용자 계정으로 실행되며 다른 폴더와 네트워크에 닿을 수 있습니다.",
        },
        {
          title: "암호화에는 암호 저장소가 필요합니다.",
          text: "0.2.5 버전부터 대화 데이터베이스는 암호화됩니다. 암호 저장소가 없는 컴퓨터(Linux에서 있을 수 있음)에서는 암호화되지 않습니다.",
        },
        {
          title: "Windows를 가장 많이 테스트했습니다.",
          text: "macOS와 Linux에서는 자동 테스트가 앱을 설치하고, 시작하고, 제거합니다. 그곳에서 써 본 사람은 많지 않습니다.",
        },
      ],
    },
    guides: {
      title: "AI와 함께 코드를 다루는 가이드",
      lead: "이 앱뿐 아니라 어떤 도우미를 쓰든 유용합니다.",
      all: "모든 가이드",
    },
    questions: {
      title: "질문과 답",
      list: [
        {
          question: "얼마인가요?",
          answer:
            "앱은 무료입니다. 자신의 키를 쓰면 계정이 필요 없고, 쓴 만큼 AI 제공 회사가 청구합니다.",
        },
        {
          question: "제 MCP 서버와 스킬을 쓸 수 있나요?",
          answer:
            "네, ‘편집’과 ‘에이전트’에서 쓸 수 있습니다. 서버를 직접 추가하거나 다른 앱의 mcpServers 텍스트를 붙여 넣으세요. 서버 호출마다 명령처럼 승인을 기다립니다. OAuth 로그인이 필요한 서버는 아직 작동하지 않습니다.",
        },
        {
          question: "제가 보지 않는 동안 파일을 바꿀 수 있나요?",
          answer:
            "작업에 자동 실행을 켜지 않는 한, 앱의 파일 도구로는 바꾸지 못합니다. 변경을 승인하고 ‘파일에 쓰기’를 고른 뒤에만 씁니다. 명령은 다릅니다. 승인하고 실행하면 그 프로그램이 할 수 있는 일은 무엇이든 할 수 있습니다.",
        },
        {
          question: "변경이 기다리는 동안 제가 파일을 편집하면요?",
          answer:
            "앱은 변경의 기준이 된 버전과 파일을 비교합니다. 다르면 쓰기를 거부하고, 편집한 내용은 그대로 남습니다.",
        },
        {
          question: "제 편집기를 대신하나요?",
          answer:
            "아니요. 파일과 변경을 보여 주지만 코드 편집기는 없습니다. 대부분은 편집기를 옆에 열어 두고 쓰게 됩니다.",
        },
      ],
    },
  },
});
