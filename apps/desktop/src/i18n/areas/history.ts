import { translations } from "@/i18n/translate";

export const history = translations({
  en: {
    title: "History on this computer",
    encrypted: "The history is encrypted. Its key is in the password store of this computer.",
    noPasswordStore:
      "The history is not encrypted: Kloster cannot use a password store on this computer. Set one up or unlock it, then open Kloster again.",
    notConverted:
      "The history is not encrypted yet: it could not be converted. Free some disk space and open Kloster again.",
    recovery: "Recovery file",
    recoveryDetail:
      "Without the key the history cannot be opened, for example after a new installation of the system. Keep this file somewhere else and show it to nobody: with it and a copy of your data anyone can read the history.",
    save: "Save recovery file",
    saved: "The recovery file is saved.",
  },
  ru: {
    title: "История на этом компьютере",
    encrypted: "История зашифрована. Ключ лежит в хранилище паролей этого компьютера.",
    noPasswordStore:
      "История не зашифрована: Kloster не может пользоваться хранилищем паролей на этом компьютере. Настройте или разблокируйте его и откройте Kloster снова.",
    notConverted:
      "История пока не зашифрована: перевести её не удалось. Освободите место на диске и откройте Kloster снова.",
    recovery: "Файл восстановления",
    recoveryDetail:
      "Без ключа историю не открыть, например после переустановки системы. Храните этот файл в другом месте и никому не показывайте: с ним и копией ваших данных историю прочитает кто угодно.",
    save: "Сохранить файл",
    saved: "Файл восстановления сохранён.",
  },
  uz: {
    title: "Bu kompyuterdagi tarix",
    encrypted: "Tarix shifrlangan. Kaliti shu kompyuterning parollar omborida.",
    noPasswordStore:
      "Tarix shifrlanmagan: Kloster bu kompyuterda parollar omboridan foydalana olmayapti. Uni sozlang yoki qulfini oching va Klosterni qayta oching.",
    notConverted:
      "Tarix hali shifrlanmagan: uni oʻtkazib boʻlmadi. Diskda joy boʻshating va Klosterni qayta oching.",
    recovery: "Tiklash fayli",
    recoveryDetail:
      "Kalitsiz tarixni ochib boʻlmaydi, masalan tizim qayta oʻrnatilgandan keyin. Bu faylni boshqa joyda saqlang va hech kimga koʻrsatmang: u va maʼlumotlaringiz nusxasi bilan tarixni istalgan odam oʻqiy oladi.",
    save: "Faylni saqlash",
    saved: "Tiklash fayli saqlandi.",
  },
});
