import { translations } from "../languages";

export const home = translations({
  en: {
    pageTitle: "Kloster AI Studio: an AI coding app that asks first",
    description:
      "A desktop app for coding with AI. It works in the folder you choose, with your own key, and shows every file change and command before anything happens.",
    title: ["Your code.", "Your rules."],
    motion: { stop: "Stop the motion", start: "Start the motion" },
    intro:
      "Kloster AI Studio is a desktop app. It works in the project folder that you choose, with your own AI key, and shows you every change and every command first.",
    windowAlt:
      "The app window with the task “Check the login form”. The proposed change to login-form.ts has one removed line and seven added lines, and below it are the buttons Approve change and Reject.",
    windowCaption: "The desktop app, version 0.2.2, with an example project.",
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
        ["Languages", "English, Russian, Uzbek"],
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
      lead: "This is version 0.2.2. Know these limits before you use it for real work.",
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
    pageTitle: "Kloster AI Studio: ИИ для кода, который сначала спрашивает",
    description:
      "Приложение для работы с кодом вместе с ИИ. Работает в выбранной папке, с вашим ключом, и показывает каждое изменение и каждую команду до того, как что-то произойдёт.",
    title: ["Ваш код.", "Ваши правила."],
    motion: { stop: "Остановить движение", start: "Включить движение" },
    intro:
      "Kloster AI Studio — приложение для компьютера. Оно работает в папке проекта, которую вы выбрали, с вашим ключом ИИ и сначала показывает каждое изменение и каждую команду.",
    windowAlt:
      "Окно приложения с задачей «Проверка формы входа». В предложенном изменении файла login-form.ts одна строка удалена и семь добавлены, под ним кнопки «Одобрить изменение» и «Отклонить».",
    windowCaption: "Приложение, версия 0.2.2, с примером проекта.",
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
        ["Языки", "русский, узбекский, английский"],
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
      lead: "Это версия 0.2.2. Узнайте об ограничениях до того, как использовать её в настоящей работе.",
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
    pageTitle: "Kloster AI Studio: avval soʻraydigan kod yordamchisi",
    description:
      "Kod ustida sunʼiy intellekt bilan ishlash uchun dastur. Siz tanlagan papkada, sizning kalitingiz bilan ishlaydi va har bir oʻzgarish hamda buyruqni oldindan koʻrsatadi.",
    title: ["Kod sizniki.", "Qoida ham."],
    motion: { stop: "Harakatni toʻxtatish", start: "Harakatni yoqish" },
    intro:
      "Kloster AI Studio kompyuterda ishlaydi. U siz tanlagan loyiha papkasida, sizning AI kalitingiz bilan ishlaydi va har bir oʻzgarish hamda buyruqni avval sizga koʻrsatadi.",
    windowAlt:
      "Dastur oynasida «Kirish formasini tekshirish» vazifasi. login-form.ts uchun taklif qilingan oʻzgarishda bir qator oʻchirilgan, yetti qator qoʻshilgan, pastida «Oʻzgarishni tasdiqlash» va «Rad etish» tugmalari bor.",
    windowCaption: "Dasturning 0.2.2 versiyasi, misol uchun olingan loyiha bilan.",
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
        ["Tillar", "oʻzbekcha, ruscha, inglizcha"],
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
      lead: "Bu 0.2.2 versiyasi. Haqiqiy ishda foydalanishdan oldin shu cheklovlarni bilib oling.",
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
});
