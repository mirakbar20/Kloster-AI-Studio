import { translations } from "@/i18n/translate";

/** Plain texts for the error codes of the native host. Other errors keep their own message. */
export const errors = translations({
  en: {
    known: {
      mcp_connect_failed: "Could not connect to the MCP server.",
      mcp_timeout: "The MCP server did not answer in time.",
      web_page_not_read: "The page could not be read.",
      mcp_call_failed: "The MCP server reported an error.",
      mcp_server_not_found: "This MCP server is no longer here.",
      mcp_server_disabled: "This MCP server is turned off in settings.",
      mcp_secret_missing: "Enter the saved value again. It was not found, or the server changed.",
      mcp_name_taken: "Another server already has this name.",
      mcp_tool_not_found: "The MCP server has no such tool.",
      invalid_mcp_server:
        "Check the name, program, arguments, and values. A shell such as cmd or bash cannot be a server.",
      invalid_mcp_address:
        "The address must look like https://example.com/mcp. Put keys into headers, not into the address.",
      invalid_skill:
        "Check the skill. It needs a name, a short text on when to use it, and instructions.",
      skill_not_found: "This skill is no longer here.",
      skill_name_taken: "Another skill already has this name.",
      skill_folder_empty: "There is no SKILL.md in this folder.",
      skill_file_not_found: "The skill has no such file.",
      provider_auth_failed: "The service did not accept the key. Check the key and try again.",
      provider_access_denied:
        "The service refused access. Your region, account, or key may not be allowed to use it.",
      provider_rate_limited: "Too many requests to the service. Wait a little and try again.",
      provider_no_credit:
        "There is no money left on your account with this service. Top it up and try again.",
      ollama_not_running: "Ollama is not running. Start it on this computer and try again.",
      ollama_no_models: "Ollama has no model that can chat. Download one in Ollama and try again.",
      ollama_no_memory:
        "There is not enough free memory for this model. Close other programs or choose a smaller model.",
      sign_in_failed: "Signing in did not work. Try again or paste a key.",
      kloster_email_invalid: "This does not look like an email address.",
      kloster_sign_in_failed: "Signing in did not work. Try again or choose another way.",
      kloster_email_unverified:
        "Your email is not confirmed there. Confirm it, or choose another way.",
      kloster_browser_not_opened: "Could not open the browser. Choose another way to sign in.",
      kloster_code_wrong: "The code is wrong or too old. Check it or get a new one.",
      kloster_too_many_codes: "Too many codes were sent. Try again in an hour.",
      kloster_mail_failed: "The code could not be sent. Try again later.",
      kloster_signed_out: "Sign in to Kloster again in settings.",
      kloster_blocked: "This Kloster account is blocked. Write to support.",
      kloster_paused:
        "Kloster models are paused for now. Try again later or use a key of your own.",
      kloster_month_limit:
        "Kloster models have reached their limit for this month. Use a key of your own.",
      kloster_own_limit:
        "You have reached the limit that you set for this month. Change it on the account page of the website or choose a model for free credits.",
      kloster_free_limit:
        "The free credits for everyone are used up this month. Choose a model from another service.",
      kloster_plan_needed:
        "Free credits do not work for this model. Choose one from the group “For free credits”.",
      kloster_credits_used_up:
        "There are not enough credits for this request. Choose a cheaper model or wait until tomorrow.",
      kloster_credits_held: "Another task is still using your credits. Wait until it ends.",
      sign_in_timeout: "Nobody signed in within ten minutes. Try again.",
      link_not_allowed: "Only ordinary web addresses that are not too long can be opened.",
      link_not_opened: "The browser did not open. Open the page there yourself.",
      browser_not_opened: "The browser did not open. Paste a key instead.",
      kloster_plan_active: "There is a plan already. End it first, then take another one.",
      kloster_plan_running: "End your plan first, then delete the account.",
      kloster_nothing_paid: "There are no payments on this account yet.",
      kloster_payments_off: "Paying is not possible yet.",
      kloster_payment_failed: "The payment page did not open. Try again.",
      provider_unreachable: "Could not reach the service. Check your internet and the address.",
      provider_unavailable: "The service is not working right now. Try again later.",
      provider_timeout:
        "The service did not answer in time. The request may still have been carried out there.",
      provider_endpoint_error: "The service does not know this model or address. Check both.",
      provider_redirect_blocked:
        "The server sent the request to another address. Enter that final address instead.",
      provider_not_configured: "This model is not connected yet. Connect it in settings.",
      provider_response_too_large: "The answer was too large to accept.",
      provider_tools_unsupported: "This model cannot work with files. Choose another model.",
      provider_blocked: "The service refused this request. Write it in other words and try again.",
      provider_stream_error: "The service broke off its answer. Try again.",
      invalid_base_url: "This is not a full address. It must look like http://localhost:11434/v1.",
      invalid_api_key: "This does not look like a key. Copy it again.",
      insecure_endpoint:
        "The key is not sent over an unprotected connection. Use an address that starts with https, or add the server again without a key.",
      vault_error: "Your computer's password vault could not be used. Check that it is unlocked.",
      file_conflict: "The file changed in the meantime. Nothing was written.",
      path_changed: "The file changed in the meantime. Nothing was written.",
      file_changed_since: "The file was changed after the task, so it was left as it is.",
      run_not_finished: "Changes can be undone after the task has ended.",
      operation_already_undone: "This change was already undone.",
      undo_failed: "The file could not be put back.",
      change_not_pending: "This change was already decided.",
      command_not_pending: "This command was already decided.",
      file_too_large: "The file is too large.",
      binary_file: "This is not a text file.",
      file_exists: "This file already exists.",
      sensitive_file: "Files with passwords or keys, such as .env, are off limits.",
      symlink_not_allowed: "Links to other files cannot be changed.",
      path_not_found: "This file or folder was not found.",
      permission_denied: "Your system did not allow access to this file or folder.",
      path_outside_project: "This is outside the project folder.",
      project_exists: "This folder is already in your projects.",
      project_not_found: "This project is no longer here.",
      project_root_unavailable: "The project folder could not be opened. Was it moved or deleted?",
      chat_not_found: "This task is no longer here.",
      image_not_supported: "Only text files and PNG, JPEG, or WebP pictures can be added.",
      image_too_large: "A picture can have up to 3 MB.",
      history_not_encrypted: "The history is not encrypted, so there is no key to save.",
      recovery_file_not_saved:
        "The recovery file could not be saved in this place. Choose another folder.",
      chat_not_saved: "The conversation could not be saved in this place. Choose another folder.",
      approval_declined: "The system question was answered with no. Nothing was run.",
      dialog_already_open: "Answer the open system question first.",
      dialog_unavailable: "The system question was closed without an answer.",
      git_unavailable: "Git was not found on this computer.",
      git_timeout: "Git did not answer in time.",
      not_git_repo: "The project folder is not the top folder of a Git repository.",
      lease_held: "This task is already open in another Kloster window.",
      stale_run_version: "The task changed in the meantime. Look at it again and repeat.",
      run_terminal: "The task has already ended.",
      run_cancelled: "The task was stopped.",
      run_interrupted: "The task was interrupted.",
      invalid_agent_action:
        "The model did not answer in the form Kloster needs. Try again or choose another model.",
      non_final_response:
        "The model did not answer in the form Kloster needs. Try again or choose another model.",
      answer_cut_off:
        "The model's answers were too long and kept breaking off. Give it a smaller task or choose another model.",
      model_request_outcome_unknown:
        "The answer did not arrive. The request may still have been carried out by the service.",
      workspace_changed_during_snapshot:
        "The project's files changed while the task was starting. Try again.",
      context_budget_exceeded:
        "There is too much text in this task to send. Start a new task or add fewer files.",
      run_incompatible:
        "This task was started in another version of Kloster and cannot go on. Start a new one.",
      task_limit_reached: "The task reached the largest allowed size. Start a new task.",
      step_limit_reached: "The task used all of its steps.",
      tool_limit_reached: "The task used all of its actions.",
      command_failed: "The command ended with an error.",
      command_timed_out: "The command did not finish in the allowed time.",
      command_spawn_failed: "The command could not start. Check that the program is installed.",
      program_not_found: "This program was not found on your computer. Check its name.",
      shell_not_allowed: "Shells such as bash or cmd cannot be run. Give the program itself.",
      command_outcome_unknown: "The command may have run, but its result is unknown.",
      operation_outcome_unknown: "It is not known whether the file changed. Check the file.",
      workspace_mutation_busy: "Another change is being made in this project. Wait for it to end.",
      database_locked: "Kloster's database is busy. Try again.",
      update_check_failed: "Could not look for a new version. Check your internet and try again.",
      update_download_failed: "The update did not download. Check your internet and try again.",
      update_not_trusted:
        "The downloaded file is not signed by Kloster, so it was not installed. Your version still works.",
      update_install_failed: "The update could not be installed. Your version still works.",
      update_busy:
        "A model is answering or a command is running. Let it finish or stop it, then update.",
      update_changed: "There is an even newer version. Check again before you update.",
      update_already_running: "The update is already being installed.",
      update_not_supported: "This copy cannot update itself.",
    },
  },
  ru: {
    known: {
      mcp_connect_failed: "Не удалось подключиться к MCP-серверу.",
      mcp_timeout: "MCP-сервер не ответил вовремя.",
      web_page_not_read: "Не удалось прочитать страницу.",
      mcp_call_failed: "MCP-сервер сообщил об ошибке.",
      mcp_server_not_found: "Этого MCP-сервера больше нет.",
      mcp_server_disabled: "Этот MCP-сервер выключен в настройках.",
      mcp_secret_missing:
        "Введите сохранённое значение ещё раз: оно не найдено или сервер изменился.",
      mcp_name_taken: "Сервер с таким названием уже есть.",
      mcp_tool_not_found: "У MCP-сервера нет такого инструмента.",
      invalid_mcp_server:
        "Проверьте название, программу, аргументы и значения. Оболочка вроде cmd или bash не может быть сервером.",
      invalid_mcp_address:
        "Адрес должен выглядеть так: https://example.com/mcp. Ключи указывайте в заголовках, а не в адресе.",
      invalid_skill:
        "Проверьте скилл: нужны название, короткий текст, когда его использовать, и инструкция.",
      skill_not_found: "Этого скилла больше нет.",
      skill_name_taken: "Скилл с таким названием уже есть.",
      skill_folder_empty: "В этой папке нет файла SKILL.md.",
      skill_file_not_found: "В скилле нет такого файла.",
      provider_auth_failed: "Сервис не принял ключ. Проверьте ключ и попробуйте снова.",
      provider_access_denied:
        "Сервис отказал в доступе. Возможно, ваш регион, аккаунт или ключ не имеет на него права.",
      provider_rate_limited: "Слишком много запросов к сервису. Подождите немного и повторите.",
      provider_no_credit:
        "На вашем счёте в этом сервисе кончились деньги. Пополните его и попробуйте снова.",
      ollama_not_running: "Ollama не запущена. Запустите её на этом компьютере и попробуйте снова.",
      ollama_no_models:
        "В Ollama нет модели для разговора. Скачайте её в Ollama и попробуйте снова.",
      ollama_no_memory:
        "Для этой модели не хватает свободной памяти. Закройте другие программы или выберите модель поменьше.",
      sign_in_failed: "Войти не получилось. Попробуйте ещё раз или вставьте ключ.",
      kloster_email_invalid: "Это не похоже на адрес почты.",
      kloster_sign_in_failed:
        "Войти не получилось. Попробуйте ещё раз или войдите другим способом.",
      kloster_email_unverified:
        "Ваша почта там не подтверждена. Подтвердите её или войдите другим способом.",
      kloster_browser_not_opened: "Не удалось открыть браузер. Войдите другим способом.",
      kloster_code_wrong: "Код неверный или устарел. Проверьте его или получите новый.",
      kloster_too_many_codes: "Отправлено слишком много кодов. Попробуйте через час.",
      kloster_mail_failed: "Не удалось отправить код. Попробуйте позже.",
      kloster_signed_out: "Войдите в Kloster заново в настройках.",
      kloster_blocked: "Этот аккаунт Kloster заблокирован. Напишите в поддержку.",
      kloster_paused:
        "Модели Kloster временно остановлены. Попробуйте позже или подключите свой ключ.",
      kloster_month_limit: "Модели Kloster исчерпали лимит на этот месяц. Подключите свой ключ.",
      kloster_own_limit:
        "Вы дошли до своего лимита на этот месяц. Измените его на странице аккаунта на сайте или выберите модель за бесплатный остаток.",
      kloster_free_limit:
        "Общий бесплатный лимит на этот месяц закончился. Выберите модель другого сервиса.",
      kloster_plan_needed:
        "Бесплатный остаток не действует для этой модели. Выберите модель из группы «За бесплатный остаток».",
      kloster_credits_used_up:
        "На этот запрос не хватает остатка. Выберите модель дешевле или подождите до завтра.",
      kloster_credits_held: "Остаток пока занят другой задачей. Дождитесь, когда она закончится.",
      sign_in_timeout: "За десять минут никто не вошёл. Попробуйте ещё раз.",
      link_not_allowed: "Можно открыть только обычный адрес сайта, и не слишком длинный.",
      link_not_opened: "Браузер не открылся. Откройте страницу в нём сами.",
      browser_not_opened: "Браузер не открылся. Вставьте ключ вручную.",
      kloster_plan_active: "У вас уже есть тариф. Сначала завершите его, потом возьмите другой.",
      kloster_plan_running: "Сначала завершите тариф, потом удалите аккаунт.",
      kloster_nothing_paid: "На этом аккаунте ещё нет оплат.",
      kloster_payments_off: "Оплата пока не работает.",
      kloster_payment_failed: "Страница оплаты не открылась. Попробуйте ещё раз.",
      provider_unreachable: "Не удалось связаться с сервисом. Проверьте интернет и адрес.",
      provider_unavailable: "Сервис сейчас не работает. Попробуйте позже.",
      provider_timeout: "Сервис не ответил вовремя. Запрос мог всё же выполниться на его стороне.",
      provider_endpoint_error: "Сервис не знает такой модели или адреса. Проверьте их.",
      provider_redirect_blocked:
        "Сервер перенаправил запрос на другой адрес. Укажите сразу этот конечный адрес.",
      provider_not_configured: "Эта модель ещё не подключена. Подключите её в настройках.",
      provider_response_too_large: "Ответ слишком большой, принять его нельзя.",
      provider_tools_unsupported: "Эта модель не умеет работать с файлами. Выберите другую.",
      provider_blocked:
        "Сервис отклонил этот запрос. Напишите его другими словами и попробуйте снова.",
      provider_stream_error: "Сервис прервал ответ. Попробуйте снова.",
      invalid_base_url: "Это не полный адрес. Он должен выглядеть так: http://localhost:11434/v1.",
      invalid_api_key: "Это не похоже на ключ. Скопируйте его ещё раз.",
      insecure_endpoint:
        "Ключ не отправляется по незащищённому соединению. Укажите адрес, который начинается с https, или добавьте сервер заново без ключа.",
      vault_error:
        "Не удалось обратиться к хранилищу паролей компьютера. Проверьте, что оно разблокировано.",
      file_conflict: "Файл за это время изменился. Ничего не записано.",
      path_changed: "Файл за это время изменился. Ничего не записано.",
      file_changed_since: "После задачи файл меняли, поэтому он оставлен как есть.",
      run_not_finished: "Отменить правки можно, когда задача закончится.",
      operation_already_undone: "Эта правка уже отменена.",
      undo_failed: "Не удалось вернуть файл.",
      change_not_pending: "Решение по этому изменению уже принято.",
      command_not_pending: "Решение по этой команде уже принято.",
      file_too_large: "Файл слишком большой.",
      binary_file: "Это не текстовый файл.",
      file_exists: "Такой файл уже есть.",
      sensitive_file: "Файлы с паролями и ключами, например .env, трогать нельзя.",
      symlink_not_allowed: "Ссылки на другие файлы менять нельзя.",
      path_not_found: "Такой файл или папка не найдены.",
      permission_denied: "Система не дала доступ к этому файлу или папке.",
      path_outside_project: "Это за пределами папки проекта.",
      project_exists: "Эта папка уже есть в ваших проектах.",
      project_not_found: "Этого проекта больше нет.",
      project_root_unavailable:
        "Не удалось открыть папку проекта. Может, её переместили или удалили?",
      chat_not_found: "Этой задачи больше нет.",
      image_not_supported: "Можно добавить только текстовые файлы и картинки PNG, JPEG или WebP.",
      image_too_large: "Картинка может быть не больше 3 МБ.",
      history_not_encrypted: "История не зашифрована, поэтому сохранять нечего.",
      recovery_file_not_saved:
        "Не удалось сохранить файл восстановления в этом месте. Выберите другую папку.",
      chat_not_saved: "Не удалось сохранить переписку в этом месте. Выберите другую папку.",
      approval_declined: "На вопрос системы ответили отказом. Ничего не запущено.",
      dialog_already_open: "Сначала ответьте на открытый вопрос системы.",
      dialog_unavailable: "Вопрос системы закрыли без ответа.",
      git_unavailable: "Git не найден на этом компьютере.",
      git_timeout: "Git не ответил вовремя.",
      not_git_repo: "Папка проекта не является главной папкой репозитория Git.",
      lease_held: "Эта задача уже открыта в другом окне Kloster.",
      stale_run_version: "Задача за это время изменилась. Посмотрите на неё ещё раз и повторите.",
      run_terminal: "Задача уже завершена.",
      run_cancelled: "Задача остановлена.",
      run_interrupted: "Задача прервалась.",
      invalid_agent_action:
        "Модель ответила не в том виде, который нужен Kloster. Попробуйте снова или выберите другую модель.",
      non_final_response:
        "Модель ответила не в том виде, который нужен Kloster. Попробуйте снова или выберите другую модель.",
      answer_cut_off:
        "Ответы модели слишком длинные и всё время обрываются. Дайте задачу поменьше или выберите другую модель.",
      model_request_outcome_unknown:
        "Ответ не пришёл. Запрос мог всё же выполниться на стороне сервиса.",
      workspace_changed_during_snapshot:
        "Файлы проекта изменились, пока задача начиналась. Попробуйте снова.",
      context_budget_exceeded:
        "В этой задаче слишком много текста, отправить его нельзя. Начните новую задачу или добавьте меньше файлов.",
      run_incompatible:
        "Задача начата в другой версии Kloster и не может продолжиться. Начните новую.",
      task_limit_reached: "Задача достигла предельного размера. Начните новую задачу.",
      step_limit_reached: "Задача израсходовала все свои шаги.",
      tool_limit_reached: "Задача израсходовала все свои действия.",
      command_failed: "Команда завершилась с ошибкой.",
      command_timed_out: "Команда не успела закончить за отведённое время.",
      command_spawn_failed: "Не удалось запустить команду. Проверьте, установлена ли программа.",
      program_not_found: "Такая программа на компьютере не найдена. Проверьте её название.",
      shell_not_allowed: "Оболочки вроде bash или cmd запускать нельзя. Укажите саму программу.",
      command_outcome_unknown: "Команда могла выполниться, но её результат неизвестен.",
      operation_outcome_unknown: "Неизвестно, изменился ли файл. Проверьте файл.",
      workspace_mutation_busy: "В этом проекте уже вносится другое изменение. Дождитесь его конца.",
      database_locked: "База данных Kloster занята. Попробуйте снова.",
      update_check_failed:
        "Не удалось узнать о новой версии. Проверьте интернет и попробуйте ещё раз.",
      update_download_failed: "Обновление не скачалось. Проверьте интернет и попробуйте ещё раз.",
      update_not_trusted:
        "Скачанный файл не подписан Kloster, поэтому он не установлен. Ваша версия работает.",
      update_install_failed: "Не удалось установить обновление. Ваша версия работает.",
      update_busy:
        "Модель отвечает или выполняется команда. Дождитесь конца или остановите, затем обновите.",
      update_changed: "Вышла ещё более новая версия. Проверьте ещё раз перед обновлением.",
      update_already_running: "Обновление уже устанавливается.",
      update_not_supported: "Эта копия не умеет обновляться сама.",
    },
  },
  uz: {
    known: {
      mcp_connect_failed: "MCP-serverga ulanib boʻlmadi.",
      mcp_timeout: "MCP-server oʻz vaqtida javob bermadi.",
      web_page_not_read: "Sahifani oʻqib boʻlmadi.",
      mcp_call_failed: "MCP-server xato haqida xabar berdi.",
      mcp_server_not_found: "Bu MCP-server endi yoʻq.",
      mcp_server_disabled: "Bu MCP-server sozlamalarda oʻchirilgan.",
      mcp_secret_missing: "Saqlangan qiymatni qayta kiriting: u topilmadi yoki server oʻzgargan.",
      mcp_name_taken: "Bunday nomli server allaqachon bor.",
      mcp_tool_not_found: "MCP-serverda bunday vosita yoʻq.",
      invalid_mcp_server:
        "Nomi, dastur, argumentlar va qiymatlarni tekshiring. cmd yoki bash kabi qobiq server boʻla olmaydi.",
      invalid_mcp_address:
        "Manzil shunday boʻlishi kerak: https://example.com/mcp. Kalitlarni manzilga emas, sarlavhalarga yozing.",
      invalid_skill:
        "Skillni tekshiring: nomi, qachon ishlatilishi haqida qisqa matn va yoʻriqnoma kerak.",
      skill_not_found: "Bu skill endi yoʻq.",
      skill_name_taken: "Bunday nomli skill allaqachon bor.",
      skill_folder_empty: "Bu papkada SKILL.md fayli yoʻq.",
      skill_file_not_found: "Skillda bunday fayl yoʻq.",
      provider_auth_failed:
        "Xizmat kalitni qabul qilmadi. Kalitni tekshirib, qayta urinib koʻring.",
      provider_access_denied:
        "Xizmat ruxsat bermadi. Ehtimol, hududingiz, hisobingiz yoki kalitingizga undan foydalanish mumkin emas.",
      provider_rate_limited: "Xizmatga soʻrov juda koʻp boʻldi. Biroz kutib, qayta urinib koʻring.",
      provider_no_credit:
        "Bu xizmatdagi hisobingizda pul qolmagan. Hisobni toʻldirib, qayta urinib koʻring.",
      ollama_not_running:
        "Ollama ishlamayapti. Uni shu kompyuterda ishga tushiring va qayta urinib koʻring.",
      ollama_no_models:
        "Ollamada suhbat uchun model yoʻq. Ollamada model yuklab oling va qayta urinib koʻring.",
      ollama_no_memory:
        "Bu model uchun boʻsh xotira yetarli emas. Boshqa dasturlarni yoping yoki kichikroq model tanlang.",
      sign_in_failed: "Kirib boʻlmadi. Qayta urinib koʻring yoki kalitni qoʻying.",
      kloster_email_invalid: "Bu pochta manziliga oʻxshamaydi.",
      kloster_sign_in_failed: "Kirib boʻlmadi. Qayta urining yoki boshqa usul bilan kiring.",
      kloster_email_unverified:
        "Pochtangiz u yerda tasdiqlanmagan. Uni tasdiqlang yoki boshqa usul bilan kiring.",
      kloster_browser_not_opened: "Brauzerni ochib boʻlmadi. Boshqa usul bilan kiring.",
      kloster_code_wrong: "Kod notoʻgʻri yoki eskirgan. Uni tekshiring yoki yangisini oling.",
      kloster_too_many_codes: "Juda koʻp kod yuborildi. Bir soatdan keyin urinib koʻring.",
      kloster_mail_failed: "Kodni yuborib boʻlmadi. Keyinroq urinib koʻring.",
      kloster_signed_out: "Sozlamalarda Kloster’ga qayta kiring.",
      kloster_blocked: "Bu Kloster hisobi bloklangan. Yordam xizmatiga yozing.",
      kloster_paused:
        "Kloster modellari vaqtincha toʻxtatilgan. Keyinroq urinib koʻring yoki oʻz kalitingizni ulang.",
      kloster_month_limit: "Kloster modellari bu oylik chegaraga yetdi. Oʻz kalitingizni ulang.",
      kloster_own_limit:
        "Bu oy uchun oʻzingiz qoʻygan chegaraga yetdingiz. Uni saytdagi hisob sahifasida oʻzgartiring yoki bepul mablagʻga ishlaydigan model tanlang.",
      kloster_free_limit: "Bu oy hamma uchun bepul mablagʻ tugadi. Boshqa xizmat modelini tanlang.",
      kloster_plan_needed:
        "Bepul mablagʻ bu modelga ishlamaydi. “Bepul mablagʻga” guruhidan model tanlang.",
      kloster_credits_used_up:
        "Bu soʻrovga mablagʻ yetmaydi. Arzonroq model tanlang yoki ertagacha kuting.",
      kloster_credits_held: "Mablagʻingizni boshqa vazifa ishlatyapti. U tugashini kuting.",
      sign_in_timeout: "Oʻn daqiqa ichida hech kim kirmadi. Qayta urinib koʻring.",
      link_not_allowed: "Faqat oddiy va juda uzun boʻlmagan sayt manzilini ochish mumkin.",
      link_not_opened: "Brauzer ochilmadi. Sahifani brauzerda oʻzingiz oching.",
      browser_not_opened: "Brauzer ochilmadi. Kalitni oʻzingiz qoʻying.",
      kloster_plan_active: "Sizda tarif bor. Avval uni tugating, keyin boshqasini oling.",
      kloster_plan_running: "Avval tarifni tugating, keyin hisobni oʻchiring.",
      kloster_nothing_paid: "Bu hisobda hali toʻlovlar yoʻq.",
      kloster_payments_off: "Toʻlov hozircha ishlamaydi.",
      kloster_payment_failed: "Toʻlov sahifasi ochilmadi. Qayta urinib koʻring.",
      provider_unreachable: "Xizmatga ulanib boʻlmadi. Internet va manzilni tekshiring.",
      provider_unavailable: "Xizmat hozir ishlamayapti. Keyinroq urinib koʻring.",
      provider_timeout:
        "Xizmat vaqtida javob bermadi. Soʻrov u yerda baribir bajarilgan boʻlishi mumkin.",
      provider_endpoint_error: "Xizmat bunday model yoki manzilni bilmaydi. Ikkalasini tekshiring.",
      provider_redirect_blocked:
        "Server soʻrovni boshqa manzilga yoʻnaltirdi. Oʻsha oxirgi manzilni kiriting.",
      provider_not_configured: "Bu model hali ulanmagan. Uni sozlamalarda ulang.",
      provider_response_too_large: "Javob juda katta, uni qabul qilib boʻlmadi.",
      provider_tools_unsupported: "Bu model fayllar bilan ishlay olmaydi. Boshqa model tanlang.",
      provider_blocked: "Xizmat bu soʻrovni rad etdi. Uni boshqacha yozib, qayta urinib koʻring.",
      provider_stream_error: "Xizmat javobni yarmida uzib qoʻydi. Qayta urinib koʻring.",
      invalid_base_url:
        "Bu toʻliq manzil emas. U mana bunday boʻlishi kerak: http://localhost:11434/v1.",
      invalid_api_key: "Bu kalitga oʻxshamaydi. Uni qaytadan nusxalang.",
      insecure_endpoint:
        "Kalit himoyalanmagan ulanish orqali yuborilmaydi. https bilan boshlanadigan manzil kiriting yoki serverni kalitsiz qaytadan qoʻshing.",
      vault_error:
        "Kompyuteringizning parollar omboriga kirib boʻlmadi. U qulfdan ochilganini tekshiring.",
      file_conflict: "Bu orada fayl oʻzgargan. Hech narsa yozilmadi.",
      path_changed: "Bu orada fayl oʻzgargan. Hech narsa yozilmadi.",
      file_changed_since: "Fayl vazifadan keyin oʻzgartirilgan, shuning uchun unga tegilmadi.",
      run_not_finished: "Oʻzgarishlarni vazifa tugagach qaytarish mumkin.",
      operation_already_undone: "Bu oʻzgarish allaqachon qaytarilgan.",
      undo_failed: "Faylni qaytarib boʻlmadi.",
      change_not_pending: "Bu oʻzgarish boʻyicha qaror allaqachon qabul qilingan.",
      command_not_pending: "Bu buyruq boʻyicha qaror allaqachon qabul qilingan.",
      file_too_large: "Fayl juda katta.",
      binary_file: "Bu matnli fayl emas.",
      file_exists: "Bunday fayl allaqachon bor.",
      sensitive_file: "Parol yoki kalit saqlanadigan fayllarga, masalan .env, tegib boʻlmaydi.",
      symlink_not_allowed: "Boshqa faylga olib boradigan havolalarni oʻzgartirib boʻlmaydi.",
      path_not_found: "Bunday fayl yoki papka topilmadi.",
      permission_denied: "Tizim bu fayl yoki papkaga ruxsat bermadi.",
      path_outside_project: "Bu loyiha papkasidan tashqarida.",
      project_exists: "Bu papka loyihalaringizda allaqachon bor.",
      project_not_found: "Bu loyiha endi yoʻq.",
      project_root_unavailable:
        "Loyiha papkasini ochib boʻlmadi. Balki koʻchirilgan yoki oʻchirilgandir?",
      chat_not_found: "Bu vazifa endi yoʻq.",
      image_not_supported: "Faqat matnli fayllar va PNG, JPEG yoki WebP rasmlarni qoʻshish mumkin.",
      image_too_large: "Rasm 3 MB dan oshmasligi kerak.",
      history_not_encrypted: "Tarix shifrlanmagan, shuning uchun saqlanadigan kalit yoʻq.",
      recovery_file_not_saved: "Tiklash faylini bu joyga saqlab boʻlmadi. Boshqa papkani tanlang.",
      chat_not_saved: "Suhbatni bu joyga saqlab boʻlmadi. Boshqa papkani tanlang.",
      approval_declined: "Tizim savoliga rad javobi berildi. Hech narsa ishga tushmadi.",
      dialog_already_open: "Avval ochiq turgan tizim savoliga javob bering.",
      dialog_unavailable: "Tizim savoli javobsiz yopildi.",
      git_unavailable: "Bu kompyuterda Git topilmadi.",
      git_timeout: "Git vaqtida javob bermadi.",
      not_git_repo: "Loyiha papkasi Git repozitoriysining bosh papkasi emas.",
      lease_held: "Bu vazifa Klosterning boshqa oynasida ochiq turibdi.",
      stale_run_version: "Bu orada vazifa oʻzgargan. Uni yana koʻrib chiqib, takrorlang.",
      run_terminal: "Vazifa allaqachon tugagan.",
      run_cancelled: "Vazifa toʻxtatilgan.",
      run_interrupted: "Vazifa uzilib qoldi.",
      invalid_agent_action:
        "Model Klosterga kerakli shaklda javob bermadi. Qayta urinib koʻring yoki boshqa modelni tanlang.",
      non_final_response:
        "Model Klosterga kerakli shaklda javob bermadi. Qayta urinib koʻring yoki boshqa modelni tanlang.",
      answer_cut_off:
        "Modelning javoblari juda uzun boʻlib, uzilib qolyapti. Kichikroq vazifa bering yoki boshqa modelni tanlang.",
      model_request_outcome_unknown:
        "Javob kelmadi. Soʻrov xizmat tomonida bajarilgan boʻlishi ham mumkin.",
      workspace_changed_during_snapshot:
        "Vazifa boshlanayotganda loyiha fayllari oʻzgardi. Qayta urinib koʻring.",
      context_budget_exceeded:
        "Bu vazifada matn juda koʻp, uni yuborib boʻlmaydi. Yangi vazifa boshlang yoki kamroq fayl qoʻshing.",
      run_incompatible:
        "Bu vazifa Klosterning boshqa versiyasida boshlangan va davom eta olmaydi. Yangisini boshlang.",
      task_limit_reached: "Vazifa ruxsat etilgan eng katta hajmga yetdi. Yangi vazifa boshlang.",
      step_limit_reached: "Vazifa hamma qadamini ishlatib boʻldi.",
      tool_limit_reached: "Vazifa hamma amalini ishlatib boʻldi.",
      command_failed: "Buyruq xato bilan tugadi.",
      command_timed_out: "Buyruq berilgan vaqtda tugamadi.",
      command_spawn_failed: "Buyruqni ishga tushirib boʻlmadi. Dastur oʻrnatilganini tekshiring.",
      program_not_found: "Bunday dastur kompyuteringizda topilmadi. Nomini tekshiring.",
      shell_not_allowed:
        "bash yoki cmd kabi qobiqlarni ishga tushirib boʻlmaydi. Dasturning oʻzini koʻrsating.",
      command_outcome_unknown: "Buyruq ishlagan boʻlishi mumkin, lekin natijasi nomaʼlum.",
      operation_outcome_unknown: "Fayl oʻzgargan-oʻzgarmagani nomaʼlum. Faylni tekshiring.",
      workspace_mutation_busy: "Bu loyihada boshqa oʻzgarish qilinyapti. U tugashini kuting.",
      database_locked: "Klosterning bazasi band. Qayta urinib koʻring.",
      update_check_failed:
        "Yangi versiyani bilib boʻlmadi. Internetni tekshirib, qayta urinib koʻring.",
      update_download_failed:
        "Yangilanish yuklab olinmadi. Internetni tekshirib, qayta urinib koʻring.",
      update_not_trusted:
        "Yuklab olingan faylda Kloster imzosi yoʻq, shuning uchun u oʻrnatilmadi. Sizdagi versiya ishlayveradi.",
      update_install_failed: "Yangilanishni oʻrnatib boʻlmadi. Sizdagi versiya ishlayveradi.",
      update_busy:
        "Model javob beryapti yoki buyruq ishlayapti. Tugashini kuting yoki toʻxtating, keyin yangilang.",
      update_changed: "Yana ham yangi versiya chiqdi. Yangilashdan oldin qayta tekshiring.",
      update_already_running: "Yangilanish allaqachon oʻrnatilmoqda.",
      update_not_supported: "Bu nusxa oʻzini oʻzi yangilay olmaydi.",
    },
  },
});
