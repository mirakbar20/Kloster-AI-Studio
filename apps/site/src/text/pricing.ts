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
  es: {
    pageTitle: "Precios",
    description:
      "Cuánto cuesta Kloster AI Studio: gratis con tu propia clave, o un plan para nuestros modelos.",
    title: "Precios",
    intro:
      "La aplicación es gratuita. Con tu propia clave solo pagas a tu proveedor de IA. Los planes son para quien quiere modelos sin una clave.",
    soon: "Los planes y los créditos aún no están a la venta. Los abriremos junto con los modelos de Kloster.",
    toAccount: "Elegir un plan en la página de la cuenta",
    free: "Gratis",
    freePrice: "$0",
    freeGives:
      "Toda la aplicación con tu propia clave o con un modelo en tu ordenador. Para algunos modelos de Kloster hay además un pequeño saldo gratuito.",
    monthly: (price) => `${price} al mes`,
    planGives: (credits) =>
      `${credits} créditos para los modelos de Kloster cada mes. Lo que sobra sirve un mes más.`,
    pack: (credits) => `${credits} créditos`,
    packPrice: (price) => `${price} una vez`,
    packGives: "Para los modelos de Kloster, con un plan o sin él. Sin fecha de caducidad.",
    howTitle: "Cómo funciona",
    how: [
      "Las peticiones se pagan con créditos, según lo que el modelo haya gastado de verdad. Un modelo potente los gasta más rápido que uno pequeño, y la aplicación muestra cuánto más rápido antes de empezar una tarea.",
      "Todos los precios están en dólares estadounidenses. Según tu país, puede añadirse un impuesto.",
      "Pagas en la página de Dodo Payments, que te envía el recibo.",
      "Un plan se renueva cada mes hasta que lo canceles. Puedes hacerlo en cualquier momento.",
      "Puedes pedir la devolución del dinero en los 14 días siguientes a un pago.",
    ],
    refunds: "Reembolsos y cancelación",
    terms: "Condiciones de uso",
    contact: "Hacer una pregunta",
  },
  tr: {
    pageTitle: "Fiyatlar",
    description:
      "Kloster AI Studio’nun fiyatı: kendi anahtarınızla ücretsiz, bizim modellerimiz için ise bir plan.",
    title: "Fiyatlar",
    intro:
      "Uygulama ücretsizdir. Kendi anahtarınızla yalnızca yapay zekâ sağlayıcınıza ödersiniz. Planlar, anahtarsız model isteyenler içindir.",
    soon: "Planlar ve krediler henüz satışta değil. Onları Kloster modelleriyle birlikte açacağız.",
    toAccount: "Hesap sayfasında plan seç",
    free: "Ücretsiz",
    freePrice: "$0",
    freeGives:
      "Kendi anahtarınızla ya da bilgisayarınızdaki bir modelle uygulamanın tamamı. Bazı Kloster modelleri için küçük bir ücretsiz bakiye de var.",
    monthly: (price) => `Ayda ${price}`,
    planGives: (credits) =>
      `Kloster modelleri için her ay ${credits} kredi. Kalanı bir ay daha geçerlidir.`,
    pack: (credits) => `${credits} kredi`,
    packPrice: (price) => `Tek seferlik ${price}`,
    packGives: "Kloster modelleri için, planla ya da plansız. Son kullanma tarihi yok.",
    howTitle: "Nasıl işler",
    how: [
      "İstekler, modelin gerçekten harcadığı miktara göre kredilerle ödenir. Güçlü bir model kredileri küçük bir modelden daha hızlı harcar ve uygulama, siz göreve başlamadan ne kadar hızlı olduğunu gösterir.",
      "Tüm fiyatlar ABD doları cinsindendir. Ülkenize göre vergi eklenebilir.",
      "Dodo Payments sayfasında ödersiniz, makbuzu da onlar gönderir.",
      "Plan, siz iptal edene kadar her ay yenilenir. Bunu istediğiniz zaman yapabilirsiniz.",
      "Ödemeden sonraki 14 gün içinde paranızı geri isteyebilirsiniz.",
    ],
    refunds: "Para iadesi ve iptal",
    terms: "Kullanım koşulları",
    contact: "Soru sor",
  },
  zh: {
    pageTitle: "价格",
    description: "Kloster AI Studio 的价格：用自己的密钥免费，使用我们的模型则可以选择套餐。",
    title: "价格",
    intro:
      "应用是免费的。用自己的密钥时，你只需要付钱给 AI 服务商。套餐适合想用模型但没有密钥的人。",
    soon: "套餐和积分还没有开售。我们会和 Kloster 模型一起推出。",
    toAccount: "在账户页面选择套餐",
    free: "免费",
    freePrice: "$0",
    freeGives:
      "用自己的密钥或电脑上的模型，可以使用应用的全部功能。部分 Kloster 模型还有少量免费余额。",
    monthly: (price) => `每月 ${price}`,
    planGives: (credits) => `每月 ${credits} 积分，用于 Kloster 模型。剩下的可以再用一个月。`,
    pack: (credits) => `${credits} 积分`,
    packPrice: (price) => `一次性 ${price}`,
    packGives: "用于 Kloster 模型，有没有套餐都可以。没有到期日。",
    howTitle: "如何计费",
    how: [
      "请求用积分支付，按模型的实际消耗计算。强大的模型比小模型消耗得更快，应用会在任务开始前显示快多少。",
      "所有价格都以美元计。根据你所在的国家，可能会加收税费。",
      "你在 Dodo Payments 的页面上付款，收据也由他们发送。",
      "套餐每月自动续订，直到你取消为止。你可以随时取消。",
      "付款后 14 天内，你可以要求退款。",
    ],
    refunds: "退款和取消",
    terms: "使用条款",
    contact: "提问",
  },
});
