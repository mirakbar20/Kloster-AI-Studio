import { translations } from "../languages";

export const home = translations({
  en: {
    pageTitle: "Kloster AI Studio: an AI coding app that asks first",
    description:
      "A desktop app for coding with AI. It works in the folder you choose, with your own key, and shows every file change and command before anything happens.",
    title: "An AI coding app that asks before it changes a file",
    intro:
      "Kloster AI Studio is a desktop app. It works in the project folder that you choose, with your own AI key, and shows you every change and every command first.",
    windowAlt:
      "The app window with the task “Check the login form”. The proposed change to login-form.ts has one removed line and seven added lines, and below it are the buttons Approve change and Reject.",
    windowCaption: "The desktop app, version 0.1.0, with an example project.",
    start: {
      title: "Start in three steps",
      lead: "The app leads you through them when you open it for the first time.",
      steps: [
        {
          title: "Choose a project folder",
          text: "Pick the folder with your code. The app works only inside it and does not upload it.",
          alt: "The first start of the app: the step Choose a project folder with the button Choose folder.",
        },
        {
          title: "Connect a model",
          text: "You need a key from the company that makes the model, and you pay that company directly. Sign in on one of these pages, create a key, and paste it into the app:",
          alt: "The step Connect a model: a choice between Claude, ChatGPT, Gemini, and another server, and a field for the key.",
        },
        {
          title: "Write the first task",
          text: "Say what to build, fix, or explain. You see every change first, and no file is touched until you approve.",
          alt: "The start screen with a first task in the message box and the choice between Ask, Edit, and Agent.",
        },
      ],
      noKey: "No key? Use a model on your own computer",
    },
    decide: {
      title: "You decide in two steps",
      lead: "First you approve a change, then you write it to the file. In between, you can still stop. Commands work the same way.",
    },
    modes: {
      title: "Three modes, one rule",
      lead: "Choose how much the model may look at and propose. None of them writes a file or runs a command without you.",
      list: [
        {
          name: "Ask",
          example: "“Why does this test fail on Windows?”",
          text: "Reads the files that you attach. Answers in text and cannot propose a change.",
        },
        {
          name: "Edit",
          example: "“Add a loading state to the orders page.”",
          text: "Looks through the project folder, in up to ten rounds. Proposes file changes and commands.",
        },
        {
          name: "Agent",
          example: "“Move the date helpers into one file and keep all imports working.”",
          text: "Plans first, then works through the project in up to 25 rounds. Proposes file changes and commands.",
        },
      ],
      link: "Which mode fits your task",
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
      lead: "This is version 0.1.0. Know these limits before you use it for real work.",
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
            "Version 0.1.0 has no price and no account. You connect your own key, and your AI provider charges you for what you use.",
        },
        {
          question: "Which models can I use?",
          answer:
            "Models from OpenAI, Anthropic, and Google Gemini, and any server that is compatible with the OpenAI API. That includes a model on your own computer.",
        },
        {
          question: "Can it change a file while I am not looking?",
          answer:
            "Not through the app's file tools. They write only after you approve a change and then choose “Write to file”. A command is different: once you approve and run it, it can do whatever that program does.",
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
    title: "ИИ-помощник, который спросит, прежде чем менять ваш код",
    intro:
      "Kloster AI Studio — приложение для компьютера. Оно работает в папке проекта, которую вы выбрали, с вашим ключом ИИ и сначала показывает каждое изменение и каждую команду.",
    windowAlt:
      "Окно приложения с задачей «Проверка формы входа». В предложенном изменении файла login-form.ts одна строка удалена и семь добавлены, под ним кнопки «Одобрить изменение» и «Отклонить».",
    windowCaption: "Приложение, версия 0.1.0, с примером проекта.",
    start: {
      title: "Начать можно за три шага",
      lead: "При первом запуске приложение само проведёт вас по ним.",
      steps: [
        {
          title: "Выберите папку проекта",
          text: "Укажите папку с вашим кодом. Приложение работает только внутри неё и никуда её не загружает.",
          alt: "Первый запуск приложения: шаг «Выберите папку проекта» с кнопкой «Выбрать папку».",
        },
        {
          title: "Подключите модель",
          text: "Нужен ключ от компании, которая делает модель. Платите вы тоже напрямую ей. Войдите на одной из этих страниц, создайте ключ и вставьте его в приложение:",
          alt: "Шаг «Подключите модель»: выбор между Claude, ChatGPT, Gemini и другим сервером и поле для ключа.",
        },
        {
          title: "Напишите первую задачу",
          text: "Скажите, что сделать, исправить или объяснить. Каждое изменение вы сначала увидите. Пока вы не одобрите, файлы не меняются.",
          alt: "Главный экран с первой задачей в поле ввода и выбором «Вопрос», «Правка» или «Задание».",
        },
      ],
      noKey: "Нет ключа? Подключите модель на своём компьютере",
    },
    decide: {
      title: "Вы решаете в два шага",
      lead: "Сначала вы одобряете изменение, потом записываете его в файл. Между этими шагами ещё можно остановиться. С командами так же.",
    },
    modes: {
      title: "Три режима, одно правило",
      lead: "Вы выбираете, сколько модель может смотреть и предлагать. Ни в одном режиме она не запишет файл и не запустит команду без вас.",
      list: [
        {
          name: "Вопрос",
          example: "«Почему этот тест падает в Windows?»",
          text: "Читает файлы, которые вы добавили. Отвечает текстом и не может предложить изменение.",
        },
        {
          name: "Правка",
          example: "«Добавь индикатор загрузки на страницу заказов».",
          text: "Просматривает папку проекта, до десяти шагов. Предлагает изменения в файлах и команды.",
        },
        {
          name: "Задание",
          example: "«Собери функции для дат в один файл, чтобы все импорты работали».",
          text: "Сначала составляет план, потом работает с проектом, до 25 шагов. Предлагает изменения в файлах и команды.",
        },
      ],
      link: "Какой режим подходит для вашей задачи",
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
      title: "Что остаётся у вас, а что уходит",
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
      title: "Просмотр проекта не запускает его программы",
      git: "В репозитории Git могут быть указаны программы, которые Git запускает сам, даже при простой проверке состояния. Вкладка Git сначала их отключает. Если это не удаётся, она останавливается и сообщает об этом.",
      secrets:
        "Файлы, в которых обычно лежат секреты, например закрытые ключи и файлы .env, не видны ни в списке файлов, ни модели.",
      link: "Как открыть репозиторий, которому вы не доверяете",
    },
    limits: {
      title: "Чего приложение пока не умеет",
      lead: "Это версия 0.1.0. Узнайте об ограничениях до того, как использовать её в настоящей работе.",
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
            "Версия 0.1.0 бесплатна, аккаунт не нужен. Вы подключаете свой ключ и платите владельцу модели за то, что использовали.",
        },
        {
          question: "Какие модели можно подключить?",
          answer:
            "Модели OpenAI, Anthropic и Google Gemini, а также любой сервер, совместимый с API OpenAI. В том числе модель на вашем компьютере.",
        },
        {
          question: "Может ли оно изменить файл, пока я не смотрю?",
          answer:
            "Через свои файловые функции — нет. Они пишут только после того, как вы одобрили изменение и нажали «Записать в файл». С командой иначе: после одобрения и запуска она делает всё, что умеет эта программа.",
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
    title: "Faylni oʻzgartirishdan oldin sizdan soʻraydigan AI dastur",
    intro:
      "Kloster AI Studio kompyuterda ishlaydi. U siz tanlagan loyiha papkasida, sizning AI kalitingiz bilan ishlaydi va har bir oʻzgarish hamda buyruqni avval sizga koʻrsatadi.",
    windowAlt:
      "Dastur oynasida «Kirish formasini tekshirish» vazifasi. login-form.ts uchun taklif qilingan oʻzgarishda bir qator oʻchirilgan, yetti qator qoʻshilgan, pastida «Oʻzgarishni tasdiqlash» va «Rad etish» tugmalari bor.",
    windowCaption: "Dasturning 0.1.0 versiyasi, misol uchun olingan loyiha bilan.",
    start: {
      title: "Uch qadamda boshlang",
      lead: "Birinchi marta ochganingizda dasturning oʻzi shu qadamlardan olib oʻtadi.",
      steps: [
        {
          title: "Loyiha papkasini tanlang",
          text: "Kodingiz turgan papkani koʻrsating. Dastur faqat shu papka ichida ishlaydi va uni hech qayerga yuklamaydi.",
          alt: "Dasturning birinchi ochilishi: «Loyiha papkasini tanlang» qadami va «Papkani tanlash» tugmasi.",
        },
        {
          title: "Modelni ulang",
          text: "Sizga model egasidan olingan kalit kerak. Toʻlov ham toʻgʻridan-toʻgʻri unga boradi. Quyidagi sahifalardan biriga kiring, kalit yarating va uni dasturga qoʻying:",
          alt: "«Modelni ulang» qadami: Claude, ChatGPT, Gemini yoki boshqa serverni tanlash va kalit uchun maydon.",
        },
        {
          title: "Birinchi vazifani yozing",
          text: "Nimani yaratish, tuzatish yoki tushuntirish kerakligini yozing. Har bir oʻzgarishni avval koʻrasiz. Siz tasdiqlamaguningizcha fayllarga tegilmaydi.",
          alt: "Bosh ekran: yozish maydonida birinchi vazifa hamda Savol, Tahrir va Topshiriq orasidagi tanlov.",
        },
      ],
      noKey: "Kalit yoʻqmi? Oʻz kompyuteringizdagi modelni ulang",
    },
    decide: {
      title: "Qarorni ikki qadamda qabul qilasiz",
      lead: "Avval oʻzgarishni tasdiqlaysiz, keyin uni faylga yozasiz. Shu ikki qadam orasida ham toʻxtash mumkin. Buyruqlar bilan ham shunday.",
    },
    modes: {
      title: "Uch xil usul, bitta qoida",
      lead: "Model qancha narsani koʻrishi va taklif qilishini siz tanlaysiz. Hech biri sizsiz fayl yozmaydi va buyruq ishga tushirmaydi.",
      list: [
        {
          name: "Savol",
          example: "«Bu test nega Windowsda oʻtmayapti?»",
          text: "Siz qoʻshgan fayllarni oʻqiydi. Matn bilan javob beradi, oʻzgarish taklif qila olmaydi.",
        },
        {
          name: "Tahrir",
          example: "«Buyurtmalar sahifasiga yuklanish belgisini qoʻsh.»",
          text: "Loyiha papkasini koʻrib chiqadi, koʻpi bilan oʻn qadam. Fayllarga oʻzgarish va buyruqlar taklif qiladi.",
        },
        {
          name: "Topshiriq",
          example:
            "«Sana bilan ishlaydigan funksiyalarni bitta faylga yigʻ, importlar buzilmasin.»",
          text: "Avval reja tuzadi, keyin loyiha ustida ishlaydi, koʻpi bilan 25 qadam. Fayllarga oʻzgarish va buyruqlar taklif qiladi.",
        },
      ],
      link: "Vazifangizga qaysi usul mos keladi",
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
      lead: "Bu 0.1.0 versiyasi. Haqiqiy ishda foydalanishdan oldin shu cheklovlarni bilib oling.",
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
            "0.1.0 versiyasi bepul, hisob ochish shart emas. Oʻz kalitingizni ulaysiz va ishlatganingiz uchun model egasiga toʻlaysiz.",
        },
        {
          question: "Qaysi modellarni ulasa boʻladi?",
          answer:
            "OpenAI, Anthropic va Google Gemini modellarini, shuningdek OpenAI API bilan mos har qanday serverni. Oʻz kompyuteringizdagi model ham boʻladi.",
        },
        {
          question: "Men qaramay turganimda faylni oʻzgartira oladimi?",
          answer:
            "Fayl bilan ishlash vositalari orqali yoʻq. Ular faqat siz oʻzgarishni tasdiqlab, keyin «Faylga yozish» tugmasini bosganingizdan soʻng yozadi. Buyruq boshqacha: tasdiqlab ishga tushirsangiz, u oʻsha dastur qila oladigan hamma ishni qiladi.",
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
