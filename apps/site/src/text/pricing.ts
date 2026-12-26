import { translations } from "../languages";

export const pricing = translations({
  en: {
    pageTitle: "Prices",
    description: "What Kloster AI Studio costs: free with your own key, or a plan for our models.",
    title: "Prices",
    intro:
      "The app is free. With your own key, you pay only your AI provider. Plans are for people who want models without a key.",
    soon: "Plans and credits are not on sale yet. We will open them together with Kloster models.",
    toAccount: "Choose a plan on the account page",
    free: "Free",
    freePrice: "$0",
    freeGives:
      "The whole app with your own key or with a model on your computer. Kloster models also have a small free balance, for some of the models.",
    monthly: (price: string) => `${price} a month`,
    planGives: (credits: string) =>
      `${credits} credits for Kloster models every month. What is left works one more month.`,
    pack: (credits: string) => `${credits} credits`,
    packPrice: (price: string) => `${price} once`,
    packGives: "For Kloster models, on top of a plan or without one. No end date.",
    howTitle: "How it works",
    how: [
      "You pay for requests with credits, by what the model really used. A strong model uses them faster than a small one, and the app shows how much faster before you start a task.",
      "All prices are in US dollars. Tax may be added, depending on your country.",
      "You pay on the page of Dodo Payments, and they send you the receipt.",
      "A plan renews every month until you end it. You can do this at any time.",
      "You can ask for your money back within 14 days of a payment.",
    ],
    refunds: "Refunds and cancellation",
    terms: "Terms of use",
    contact: "Ask a question",
  },
  ru: {
    pageTitle: "Цены",
    description:
      "Сколько стоит Kloster AI Studio: бесплатно со своим ключом или тариф для наших моделей.",
    title: "Цены",
    intro:
      "Приложение бесплатное. Со своим ключом вы платите только компании, чья модель работает. Тарифы нужны тем, кто хочет пользоваться моделями без ключа.",
    soon: "Тарифы и кредиты пока не продаются. Мы откроем их вместе с моделями Kloster.",
    toAccount: "Выбрать тариф на странице аккаунта",
    free: "Бесплатно",
    freePrice: "$0",
    freeGives:
      "Всё приложение со своим ключом или с моделью на вашем компьютере. Для части моделей Kloster есть и небольшой бесплатный остаток.",
    monthly: (price) => `${price} в месяц`,
    planGives: (credits) =>
      `${credits} кредитов на модели Kloster каждый месяц. Что не потрачено, действует ещё один месяц.`,
    pack: (credits) => `${credits} кредитов`,
    packPrice: (price) => `${price} один раз`,
    packGives: "На модели Kloster, вместе с тарифом или без него. Срока нет.",
    howTitle: "Как это работает",
    how: [
      "Запросы оплачиваются кредитами, по тому, сколько модель действительно израсходовала. Сильная модель тратит их быстрее, чем маленькая. Во сколько раз, приложение показывает до начала задачи.",
      "Все цены в долларах США. В некоторых странах к цене добавится налог.",
      "Оплата проходит на странице Dodo Payments, оттуда же придёт чек.",
      "Тариф продлевается каждый месяц, пока вы его не завершите. Это можно сделать в любое время.",
      "Попросить деньги обратно можно в течение 14 дней после оплаты.",
    ],
    refunds: "Возврат денег и отмена тарифа",
    terms: "Условия использования",
    contact: "Задать вопрос",
  },
  uz: {
    pageTitle: "Narxlar",
    description:
      "Kloster AI Studio qancha turadi: oʻz kalitingiz bilan bepul yoki bizning modellar uchun tarif.",
    title: "Narxlar",
    intro:
      "Dastur bepul. Oʻz kalitingiz bilan faqat model kompaniyasiga toʻlaysiz. Tariflar modellardan kalitsiz foydalanmoqchi boʻlganlar uchun.",
    soon: "Tarif va kreditlar hali sotilmayapti. Ularni Kloster modellari bilan birga ochamiz.",
    toAccount: "Hisob sahifasida tarif tanlash",
    free: "Bepul",
    freePrice: "$0",
    freeGives:
      "Oʻz kalitingiz yoki kompyuteringizdagi model bilan butun dastur. Baʼzi Kloster modellari uchun kichik bepul qoldiq ham bor.",
    monthly: (price) => `oyiga ${price}`,
    planGives: (credits) =>
      `Har oy Kloster modellari uchun ${credits} kredit. Ishlatilmagani yana bir oy amal qiladi.`,
    pack: (credits) => `${credits} kredit`,
    packPrice: (price) => `bir marta ${price}`,
    packGives: "Kloster modellari uchun, tarif bilan yoki tarifsiz. Muddati yoʻq.",
    howTitle: "Bu qanday ishlaydi",
    how: [
      "Soʻrovlar uchun model haqiqatda sarflaganiga qarab kredit yechiladi. Kuchli model ularni kichigidan tezroq sarflaydi. Necha baravar tezroq ekanini dastur vazifadan oldin koʻrsatadi.",
      "Barcha narxlar AQSH dollarida. Davlatingizga qarab soliq qoʻshilishi mumkin.",
      "Toʻlov Dodo Payments sahifasida oʻtadi, chekni ham u yuboradi.",
      "Tarif uni tugatmaguningizcha har oy uzaytiriladi. Uni istalgan vaqtda tugatish mumkin.",
      "Toʻlovdan keyin 14 kun ichida pulni qaytarishni soʻrash mumkin.",
    ],
    refunds: "Pulni qaytarish va tarifni tugatish",
    terms: "Foydalanish shartlari",
    contact: "Savol berish",
  },
});
