import { translations } from "../languages";

/** The buttons have the same names as in the app. */
export const demo = translations({
  en: {
    change: "Proposed change",
    changeCode: "Difference in login-form.ts",
    disk: "The file on disk",
    diskCode: "Content of login-form.ts",
    approve: "Approve change",
    write: "Write to file",
    reject: "Reject",
    doNotWrite: "Do not write",
    again: "Start again",
    caption: "Try the buttons. The code is made up, but the app works in the same two steps.",
    status: {
      pending: "Not changed. The app is waiting for you.",
      approved: "Still not changed. You approved the change, and the next step writes it.",
      applied: "Changed. Lines 3 to 5 are new.",
      rejected: "Not changed. The proposal is closed.",
    },
  },
  ru: {
    change: "Предложенное изменение",
    changeCode: "Изменения в login-form.ts",
    disk: "Файл на диске",
    diskCode: "Содержимое login-form.ts",
    approve: "Одобрить изменение",
    write: "Записать в файл",
    reject: "Отклонить",
    doNotWrite: "Не записывать",
    again: "Начать заново",
    caption: "Нажмите на кнопки. Код придуман для примера, а приложение работает в те же два шага.",
    status: {
      pending: "Не изменён. Приложение ждёт вас.",
      approved: "Всё ещё не изменён. Вы одобрили изменение, следующий шаг его запишет.",
      applied: "Изменён. Строки с 3 по 5 новые.",
      rejected: "Не изменён. Предложение закрыто.",
    },
  },
  uz: {
    change: "Taklif qilingan oʻzgarish",
    changeCode: "login-form.ts dagi oʻzgarishlar",
    disk: "Diskdagi fayl",
    diskCode: "login-form.ts mazmuni",
    approve: "Oʻzgarishni tasdiqlash",
    write: "Faylga yozish",
    reject: "Rad etish",
    doNotWrite: "Yozmaslik",
    again: "Qaytadan boshlash",
    caption:
      "Tugmalarni bosib koʻring. Kod misol uchun yozilgan, dastur ham shu ikki qadamda ishlaydi.",
    status: {
      pending: "Oʻzgarmagan. Dastur sizni kutmoqda.",
      approved: "Hali ham oʻzgarmagan. Siz tasdiqladingiz, keyingi qadam faylga yozadi.",
      applied: "Oʻzgardi. 3–5-qatorlar yangi.",
      rejected: "Oʻzgarmagan. Taklif yopildi.",
    },
  },
});
