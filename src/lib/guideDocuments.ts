export const DEVELOPER_GUIDE_FILENAME = 'instruktsiya-rozrobnyku-ua-project-manager.txt';
export const USER_GUIDE_FILENAME = 'instruktsiya-korystuvacha-uapm-dodatok.txt';

export const DEVELOPER_GUIDE_CONTENT = `ТЕХНІЧНЕ ЗАВДАННЯ ДЛЯ РОЗРОБНИКА
Оновлення WordPress-плагіна ua-project-manager для повної сумісності з офлайн-додатком
=====================================================================================

ГОЛОВНЕ ПРАВИЛО БЕЗПЕКИ (ЩОБ НІЧОГО НЕ ЗЛАМАТИ):
- Не видаляти і не змінювати структуру існуючих таблиць БД (wp_uapm_*, wp_upb_*, wp_cmsfc_*).
- Не чіпати існуючі сторінки адмінки WordPress та поточні AJAX-обробники (зокрема wp_ajax_uapm_cmsfc_campaign_start / step).
- Усі нові поля та маршрути додаються поверх існуючих із перевіркою SHOW TABLES LIKE перед запитами.

-------------------------------------------------------------------------------------
1. CORS-ЗАГОЛОВКИ ДЛЯ ПРЯМОГО ПІДКЛЮЧЕННЯ PWA-ДОДАТКА
Файл: includes/class-uapm-rest-api.php
-------------------------------------------------------------------------------------
Додати фільтр rest_pre_serve_request (з пріоритетом 15) тільки для маршрутів /uapm/v1/ та /wp/v2/users/me:

add_filter('rest_pre_serve_request', function ($served, $result, $request, $server) {
    $route = $request->get_route();
    if (strpos($route, '/uapm/v1/') === 0 || strpos($route, '/wp/v2/users/me') === 0) {
        header('Access-Control-Allow-Origin: *');
        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Authorization, Content-Type, X-WP-Nonce');
    }
    return $served;
}, 15, 4);

Переконатися, що preflight OPTIONS-запити повертають HTTP 200 без редиректів і що сервер (Apache/Nginx) не вирізає заголовок Authorization.

-------------------------------------------------------------------------------------
2. РОЗШИРЕННЯ GET /wp-json/uapm/v1/mobile/sync -> mobile_snapshot()
Файл: includes/class-uapm-rest-api.php
-------------------------------------------------------------------------------------
Залишити всі наявні ключі (projects, tasks, advertising, payments, email_templates), але доповнити:

1) projects[]:
   Додати поля: price, support_email, wporg_url.

2) advertising[]:
   Повертати: advertiser_name, advertiser_email, target_url, banner_image, banner_html,
   monthly_price, currency, status, start_date, end_date.

3) payments[] + ліцензії Freemius:
   Об'єднати записи з {$wpdb->prefix}uapm_payments та {$wpdb->prefix}upb_licenses (якщо таблиця існує).
   Додавати поле source ('uapm_payment' або 'upb_license'), щоб не було конфлікту ID при оновленні.
   Поля: id, source, project_id, project_name, method ('freemius'|'konvert'|'other'),
   customer_email, activation_target, activation_type ('domain'|'email'),
   amount, received_amount, currency, payment_status, activation_status, environment, updated_at.

4) paybox_services і paybox_settings:
   Повертати paybox_services[] з UPB_Services::all() та paybox_settings з UPB_Settings::all().

5) site_lists[] (Списки сайтів — HivePress, WooCommerce тощо) + contact_lists[]:
   - site_lists[]: вибірка з {$wpdb->prefix}cmsf_lists + підрахунок сайтів з email у {$wpdb->prefix}cmsf_sites
     (id, source='site_list', name, emails_found, sites_count, status='ready', updated_at).
   - contact_lists[]: вибірка готових списків із {$wpdb->prefix}cmsfc_lists (id, source='contact_list', name, domain, emails_found, status, updated_at).

6) mailing_campaigns[]:
   Вибірка з {$wpdb->prefix}cmsfc_campaigns із LEFT JOIN назви списку та шаблону + total з {$wpdb->prefix}cmsfc_recipients:
   id, name, list_id, list_name, template_id, template_name, status ('queued'|'running'|'completed'|'failed'),
   total, sent, failed, error_message, created_at, updated_at.

7) sms_settings:
   Повертати get_option('uapm_sms_settings', []) (enabled, provider, senderName, phones[], notifyFreemius, notifyKonvert).
   УВАГА: секретний API-токен uapm_sms_api_token НІКОЛИ не віддавати через REST!

-------------------------------------------------------------------------------------
3. РОЗШИРЕННЯ POST /wp-json/uapm/v1/mobile/sync -> mobile_sync_post()
Файл: includes/class-uapm-rest-api.php
-------------------------------------------------------------------------------------
- projects[]: якщо server_id/id порожній -> створювати новий проєкт; якщо є -> оновлювати (вкл. price, support_email, wporg_url, all_projects_url, show_all_projects_link, project_banner_html, project_banner_visible).
- tasks[]: звіряти по uuid (task_uuid), підтримати priority, due_date, deleted_at (м'яке видалення).
- payments[] і paybox_services: оновлювати/створювати оплати та послуги PayBox (основні дані, Freemius, білий список).
- sms_settings: оновлювати update_option('uapm_sms_settings', ...) (масив phones до 5 номерів).
- Повертати оновлений mobile_snapshot() + applied.

-------------------------------------------------------------------------------------
4. REST-МАРШРУТИ І ФОНОВА ЧЕРГА РОЗСИЛОК (WP-CRON)
Файли: includes/class-uapm-rest-api.php, includes/embedded/web-finder/contacts.php
-------------------------------------------------------------------------------------
Зареєструвати з permission_callback => mobile_permissions:
- POST /wp-json/uapm/v1/mailings/launch
- GET  /wp-json/uapm/v1/mailings/progress

Логіка POST /mailings/launch:
1) Приймає campaigns[] (local_id, name, list_id, list_source: 'site_list' | 'contact_list', template_id).
2) Створює рядок у wp_cmsfc_campaigns зі статусом 'running' і датою created_at = current_time('mysql').
3) Якщо list_source === 'site_list' -> бере email із {$wpdb->prefix}cmsf_sites (state='ok' і непорожній email/emails);
   інакше бере активні email із {$wpdb->prefix}cmsfc_contacts; виключає wp_cmsfc_blacklist.
4) Якщо одержувачів 0 -> status = 'failed' + error_message.
5) Інакше планує wp_schedule_single_event(time() + 3, 'uapm_cmsfc_cron_step', [$campaign_id]) та spawn_cron().

Логіка WP-Cron (uapm_cmsfc_cron_step):
- Відправляє по 15-20 листів за крок, оновлює sent / failed.
- Якщо залишилися 'pending' -> переплановує через 20 сек.
- Коли черга порожня -> status = ($sent > 0 ? 'completed' : 'failed').

Логіка GET /mailings/progress:
- Повертає останні 50 кампаній із id, name, list_id, list_name, template_id, template_name, status, total, sent, failed, created_at, updated_at.

-------------------------------------------------------------------------------------
5. АДМІНКА WORDPRESS -> "СПИСКИ РОЗСИЛКИ" (ПРОГРЕС-БАРИ І СТАТУС-КРУЖЕЧКИ)
Файл: includes/embedded/web-finder/contacts.php
-------------------------------------------------------------------------------------
Вивести таблицю запущених розсилок із wp_cmsfc_campaigns:
- Колонки: Індикатор, Назва розсилки, Дата запуску (created_at), Список, Шаблон, Прогрес (sent / total у %).
- CSS індикатори у стилі GitHub Actions:
  * .uapm-dot--running / queued -> жовтий кружечок #eab308 з @keyframes анімацією миготіння
  * .uapm-dot--completed -> зелений кружечок #16a34a
  * .uapm-dot--failed -> червоний кружечок #dc2626
- Якщо є активні розсилки, JS кожні 5 с опитує GET /wp-json/uapm/v1/mailings/progress (з X-WP-Nonce) і оновлює шкалу без перезавантаження сторінки.

-------------------------------------------------------------------------------------
6. SMS-СПОВІЩЕННЯ ПРО НОВІ ОПЛАТИ НА 1-5 НОМЕРІВ (TURBOSMS / SMS-FLY)
Файл: includes/embedded/pay-box/class-upb-sms.php (новий)
-------------------------------------------------------------------------------------
1) У налаштуваннях PayBox в wp-admin додати поле для збереження API-токена в опції uapm_sms_api_token
   (або читати константу UAPM_SMS_API_TOKEN з wp-config.php).
2) При створенні нової оплати (Freemius або Приват Конверт) викликати асинхронно (blocking => false):

function uapm_send_payment_sms_alert($project_name, $amount, $currency, $method, $target) {
    $cfg   = get_option('uapm_sms_settings', []);
    $token = defined('UAPM_SMS_API_TOKEN') ? UAPM_SMS_API_TOKEN : get_option('uapm_sms_api_token', '');
    if (empty($cfg['enabled']) || empty($token) || empty($cfg['phones'])) return;
    if ($method === 'freemius' && empty($cfg['notifyFreemius'])) return;
    if ($method === 'konvert' && empty($cfg['notifyKonvert'])) return;

    $phones = array_values(array_filter(array_map(
        fn($p) => preg_replace('/[^0-9]/', '', (string) $p),
        (array) $cfg['phones']
    )));
    if (empty($phones)) return;

    $text   = sprintf('Оплата (%s): %s - %s %s. %s', strtoupper($method), $project_name, $amount, $currency, $target);
    $sender = !empty($cfg['senderName']) ? $cfg['senderName'] : 'InfoMSG';

    if (($cfg['provider'] ?? 'turbosms') === 'turbosms') {
        wp_remote_post('https://api.turbosms.ua/message/send.json', [
            'timeout'  => 5,
            'blocking' => false,
            'headers'  => ['Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . $token],
            'body'     => wp_json_encode([
                'sender'     => $sender,
                'recipients' => $phones,
                'sms'        => ['text' => $text],
            ]),
        ]);
    }
}

Якщо токен не задано або рахунок не поповнено - запис оплати проходить без помилок і без затримок.
`;

export const USER_GUIDE_CONTENT = `ІНСТРУКЦІЯ КОРИСТУВАЧА
Додаток UA Project Manager: від встановлення на телефон/ПК до роботи без світла й інтернету
===========================================================================================

1. ДЕ ВСТАНОВИТИ ДОДАТОК І ЧОМУ НЕ ПОТРІБЕН .APK
-------------------------------------------------------------------------------------
Цей додаток зроблений у форматі PWA (Progressive Web App): він встановлюється прямо з
браузера, отримує власну іконку на робочий стіл телефону чи комп'ютера й працює офлайн.

ВАЖЛИВО ПРО ПОСИЛАННЯ:
- У середовищі Google AI Studio адреса виду https://ais-pre-... запрацює на телефоні
  ТІЛЬКИ після того, як ви натиснете в AI Studio кнопку Share / Deploy (опублікувати).
- Або ви можете викласти зібраний додаток на свій хостинг (наприклад, app.uaserver.pp.ua).

Як встановити додаток на телефон Android (Google Chrome):
1) Відкрийте опубліковану адресу додатка в Google Chrome.
2) Натисніть кнопку «Встановити додаток» у верхній панелі
   (або меню 3 крапки праворуч вгорі -> «Встановити додаток» / «Додати на головний екран»).
3) Підтвердіть встановлення — на екрані з'явиться іконка UAPM.

Як встановити на iPhone / iPad (Safari):
1) Відкрийте адресу додатка в Safari.
2) Натисніть кнопку «Поділитися» (квадрат зі стрілкою вгору) -> «На екран Додому».

Як встановити на комп'ютері Windows 10 (Chrome / Edge):
1) Відкрийте адресу додатка в браузері.
2) Натисніть «Встановити додаток» у шапці або значок встановлення в адресному рядку.

(Якщо колись знадобиться саме класичний .apk файл для Android — вставлену адресу
можна за 5 хвилин запакувати в .apk через безкоштовний сервіс pwabuilder.com).

-------------------------------------------------------------------------------------
2. КРОК 1 — СТВОРИТИ ПАРОЛЬ ЗАСТОСУНКУ В WORDPRESS (РОБИТЬСЯ 1 РАЗ)
-------------------------------------------------------------------------------------
1) Зайдіть в адмінку сайту WordPress (наприклад, https://uaserver.pp.ua/wp-admin).
2) Перейдіть: Користувачі -> Профіль.
3) Прокрутіть униз до блоку «Паролі застосунків» (Application Passwords).
4) Введіть назву, наприклад UAPM Mobile, і натисніть «Додати новий пароль застосунку».
5) Одразу скопіюйте згенерований пароль (він показується один раз).

-------------------------------------------------------------------------------------
3. КРОК 2 — ПЕРШИЙ ВХІД У ДОДАТОК (РОБИТЬСЯ 1 РАЗ)
-------------------------------------------------------------------------------------
1) Відкрийте встановлений додаток UAPM при увімкненому інтернеті.
2) Вкажіть:
   - Сайт WordPress: https://uaserver.pp.ua
   - Логін WordPress
   - Пароль застосунку
3) Натисніть «Зберегти вхід і синхронізувати».
4) Доступи зберігаються на пристрої і НЕ зникають при оновленнях додатка.

-------------------------------------------------------------------------------------
4. КРОК 3 — РОБОТА БЕЗ СВІТЛА Й ІНТЕРНЕТУ (ОФЛАЙН)
-------------------------------------------------------------------------------------
Коли пропадає світло та інтернет, відкривайте іконку UAPM з екрану:
- ПРОЄКТИ: створюйте нові й редагуйте існуючі проєкти (без зайвих прикладів коду).
- ОПЛАТИ: переглядайте й редагуйте Freemius та Приват Конверт, статуси активацій.
- РЕКЛАМА: створюйте й налаштовуйте рекламні банери, дати, ціни.
- ЗАДАЧІ: швидко записуйте нові задачі, нотатки та змінюйте статуси без інтернету.
- РОЗСИЛКА: вибирайте з готових списків і шаблонів, налаштовуйте одразу кілька
  розсилок і ставте їх у чергу з позначкою «Автозапуск при появі інтернету».

-------------------------------------------------------------------------------------
5. КРОК 4 — АВТОСИНХРОНІЗАЦІЯ ПРИ ПОЯВІ ІНТЕРНЕТУ
-------------------------------------------------------------------------------------
Щойно з'являється інтернет (мобільний або Wi-Fi):
- Додаток автоматично надсилає всі нові проєкти, задачі, правки по оплатах і рекламі.
- Усі заплановані розсилки одразу автоматично запускаються на сайті.
- У додатку й в адмінці WordPress («Списки розсилки») видно живі прогрес-бари
  та статус-кружечки:
  * жовтий миготливий = розсилка триває
  * зелений = завершено успішно
  * червоний = помилка
- На Головній сторінці додатка завжди відображаються точні дата, час і результат
  останньої синхронізації («Успішно» або «Неуспішно»).

-------------------------------------------------------------------------------------
6. КРОК 5 — SMS-СПОВІЩЕННЯ ПРО НОВІ ОПЛАТИ НА КИЇВСТАР (2-3 НОМЕРИ)
-------------------------------------------------------------------------------------
1) Передайте розробнику файл instruktsiya-rozrobnyku-ua-project-manager.txt.
2) Зареєструйте кабінет на turbosms.ua (або sms-fly.ua), поповніть баланс (100-200 грн)
   та оформіть альфа-ім'я (підпис відправника).
3) Вставте API-токен у налаштуваннях плагіна в WordPress.
4) У нашому додатку відкрийте «Підключення та гайд» -> «SMS-сповіщення про нові оплати»:
   - оберіть сервіс (TurboSMS / SMS-Fly / AlphaSMS);
   - додайте 2-3 ваші номери телефонів (Київстар або інші);
   - увімкніть перемикач «Увімкнути SMS» і натисніть «Зберегти SMS-налаштування».

Поки кабінет SMS не поповнений — увесь додаток і сайт працюють без жодних обмежень.
`;

export function downloadTextFile(filename: string, content: string): void {
  // UTF-8 BOM helps Windows 10 Notepad open Cyrillic cleanly with zero encoding glitches.
  const blob = new Blob(['\uFEFF', content], { type: 'text/plain;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Delayed revocation ensures Android Chrome DownloadManager finishes reading the blob cleanly.
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 30000);
}
