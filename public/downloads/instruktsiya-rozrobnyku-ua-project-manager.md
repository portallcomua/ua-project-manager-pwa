# Технічне завдання для розробника: оновлення плагіна `ua-project-manager` (WordPress)

> **Головне правило безпеки:**
> Не змінювати і не видаляти існуючі таблиці БД (`wp_uapm_*`, `wp_upb_*`, `wp_cmsfc_*`), поточні сторінки адмінки WordPress та наявні AJAX-обробники. Усі нові поля та маршрути додаються **поверх існуючих** із перевіркою вхідних даних та зворотною сумісністю.

---

## 1. CORS-заголовки для PWA-додатка
**Файл:** `includes/class-uapm-rest-api.php`

Без CORS-заголовків браузерний PWA-додаток при прямому запиті з іншого домену буде блокуватися через відсутність дозволу на заголовок `Authorization`.

1. Додати фільтр `rest_pre_serve_request` (з пріоритетом `15`) та обмежити його **лише** маршрутами `/uapm/v1/` і `/wp/v2/users/me`:

```php
add_filter('rest_pre_serve_request', function ($served, $result, $request, $server) {
    $route = $request->get_route();
    if (strpos($route, '/uapm/v1/') === 0 || strpos($route, '/wp/v2/users/me') === 0) {
        header('Access-Control-Allow-Origin: *');
        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Authorization, Content-Type, X-WP-Nonce');
    }
    return $served;
}, 15, 4);
```

2. Переконатися, що preflight `OPTIONS`-запити повертають статус `200` без редиректів (зокрема перевірити `.htaccess` / Nginx, щоб `Authorization` заголовок не вирізався на FastCGI/Apache).

---

## 2. Розширення `GET /wp-json/uapm/v1/mobile/sync` (`mobile_snapshot()`)
**Файл:** `includes/class-uapm-rest-api.php`

**Не видаляти і не перейменовувати** наявні ключі (`projects`, `tasks`, `advertising`, `payments`, `email_templates`). Потрібно лише доповнити відповідь:

1. **Проєкти (`projects[]`):**
   - Додати в кожен елемент поля `price`, `support_email`, `wporg_url`.
2. **Реклама (`advertising[]`):**
   - Переконатися, що повертаються поля `advertiser_name`, `advertiser_email`, `target_url`, `banner_image`, `banner_html`, `monthly_price`, `currency`, `status`, `start_date`, `end_date`.
3. **Оплати (`payments[]`) + Freemius ліцензії:**
   - Повертати не лише записи з `{$wpdb->prefix}uapm_payments` (Приват Конверт / інші), а й ліцензії Freemius із `{$wpdb->prefix}upb_licenses` (якщо таблиця існує).
   - **Важливо щоб не було конфліктів ID:** додавати поле `source` (`'uapm_payment'` або `'upb_license'`) та приводити поля до єдиного формату:
     - `id`, `source`, `project_id`, `project_name`, `method` (`'freemius'` | `'konvert'` | `'other'`),
     - `customer_email`, `activation_target`, `activation_type` (`'domain'` | `'email'`),
     - `amount`, `received_amount`, `currency`, `payment_status`, `activation_status`, `environment`, `updated_at`.
4. **Налаштування PayBox (`paybox_settings`):**
   - Повертати об’єкт із `get_option('upb_services', [])`:
     - `freemius_enabled` (bool), `konvert_enabled` (bool), `konvert_default_url`, `konvert_payee`, `default_currency`, `updated_at`.
5. **Готові списки розсилки (`contact_lists[]`):**
   - Вибірка з `{$wpdb->prefix}cmsfc_lists` (якщо таблиця існує): `id`, `name`, `domain`, `emails_found`, `status`, `updated_at`.
6. **Запущені та заплановані розсилки (`mailing_campaigns[]`):**
   - Вибірка з `{$wpdb->prefix}cmsfc_campaigns` із `LEFT JOIN` назви списку (`cmsfc_lists`) і назви шаблону (`cmsfc_templates`), плюс підрахунок `total` одержувачів із `{$wpdb->prefix}cmsfc_recipients`:
     - `id`, `name`, `list_id`, `list_name`, `template_id`, `template_name`, `status` (`'queued'` | `'running'` | `'completed'` | `'failed'`), `total`, `sent`, `failed`, `error_message`, `created_at`, `updated_at`.
7. **Налаштування SMS-сповіщень (`sms_settings`):**
   - Повертати `get_option('uapm_sms_settings', [])` (`enabled`, `provider`, `senderName`, `phones[]`, `notifyFreemius`, `notifyKonvert`).
   - **Критично:** секретний API-токен `uapm_sms_api_token` **НІКОЛИ** не віддавати в REST-відповідях!

---

## 3. Розширення `POST /wp-json/uapm/v1/mobile/sync` (`mobile_sync_post()`)
**Файл:** `includes/class-uapm-rest-api.php`

При збереженні змін із додатка:
1. **Проєкти:**
   - Якщо `server_id` / `id` порожній — створювати **новий** запис у таблиці проєктів.
   - Якщо `id` є — оновлювати існуючий, включно з новими полями `price`, `support_email`, `wporg_url`.
2. **Задачі (`tasks[]`):**
   - Зіставляти по `uuid` (`task_uuid`), щоб офлайн-задачі не дублювалися.
   - Зберігати `priority` (`low` | `normal` | `high` | `urgent`), `due_date`, а при наявності `deleted_at` — робити м’яке видалення/архівування, не ламаючи старі задачі без цього поля.
3. **Оплати та `paybox_settings`:**
   - Створювати нові / оновлювати існуючі оплати (`uapm_payments` або `upb_licenses` за `source`/`method`), оновлювати `upb_services` із `paybox_settings`.
4. **Реклама (`advertising[]`):**
   - Підтримати створення нового рекламного блоку та оновлення `banner_html` (через `wp_kses_post` або безпечний фільтр для адміна), `currency`, `start_date`, `end_date`, `advertiser_email`.
5. **Шаблони розсилки (`email_templates[]`):**
   - Підтримати створення нового та редагування існуючого шаблону (`name`, `topic`, `subject`, `body`, `is_html`).
6. **Налаштування SMS (`sms_settings`):**
   - Оновлювати `update_option('uapm_sms_settings', ...)` з валідацією масиву телефонів (`phones[]` до 5 номерів).
7. Після застосування всіх змін повертати актуальний `mobile_snapshot()` + лічильник `applied`.

---

## 4. Автономний запуск і прогрес розсилок (REST + WP-Cron)
**Файли:** `includes/class-uapm-rest-api.php`, `includes/embedded/web-finder/contacts.php`

Існуючі AJAX-дії (`wp_ajax_uapm_cmsfc_campaign_start`, `wp_ajax_uapm_cmsfc_campaign_step`) **залишити без змін**, щоб не зламати поточну роботу в браузері. Додати фоновий REST-механізм:

1. **Зареєструвати маршрути у `register_routes()`:**
   - `POST /wp-json/uapm/v1/mailings/launch` (`permission_callback => check_admin_permission`)
   - `GET /wp-json/uapm/v1/mailings/progress` (`permission_callback => check_admin_permission`)
2. **Логіка `POST /uapm/v1/mailings/launch`:**
   - Приймає `campaigns[]` (`local_id`, `name`, `list_id`, `template_id`).
   - Перевіряє існування списку та шаблону.
   - Створює запис у `wp_cmsfc_campaigns` зі статусом `'running'` і датою `created_at = current_time('mysql')`.
   - Наповнює `wp_cmsfc_recipients` активними email зі списку `list_id`, виключаючи адреси з чорного списку (`wp_cmsfc_blacklist`).
   - Якщо одержувачів `0` — одразу виставляє `status = 'failed'` і зрозуміле `error_message`.
   - Інакше планує фонову подію WP-Cron:
     `wp_schedule_single_event(time() + 3, 'uapm_cmsfc_cron_step', [$campaign_id]);`
     (бажано також асинхронно дернути `spawn_cron()`).
   - Повертає оновлений масив `campaigns[]`.
3. **Логіка WP-Cron обробника `uapm_cmsfc_cron_step($campaign_id)`:**
   - Бере порцію `15–20` одержувачів зі статусом `'pending'`, відправляє листи (через існуючий mailer плагіна), оновлює `sent` / `failed` у `wp_cmsfc_campaigns`.
   - Якщо залишилися `'pending'` — переплановує `wp_schedule_single_event(time() + 20, 'uapm_cmsfc_cron_step', [$campaign_id])`.
   - Якщо `'pending' == 0` — ставить фінальний статус `'completed'` (або `'failed'`, якщо `sent == 0 && failed > 0`).
4. **Логіка `GET /uapm/v1/mailings/progress`:**
   - Повертає останні 50 кампаній із `id`, `name`, `list_id`, `list_name`, `template_id`, `template_name`, `status`, `total`, `sent`, `failed`, `error_message`, `created_at`, `updated_at`.

---

## 5. Адмінка WordPress → «Списки розсилки»: прогрес і статус-кружечки як у GitHub Actions
**Файл:** `includes/embedded/web-finder/contacts.php` (вкладка «Списки розсилки»)

Додати таблицю історії запущених розсилок із `wp_cmsfc_campaigns`:
- **Колонки:** Статус, Назва розсилки, Дата й час запуску (`created_at`), Список, Шаблон, Прогрес (`sent / total` + HTML-шкала прогресу у %).
- **CSS для кружечків у стилі GitHub Actions:**

```html
<style>
  @keyframes uapm-gh-blink {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.35; transform: scale(0.86); }
  }
  .uapm-dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:8px; vertical-align:middle; }
  .uapm-dot--running { background:#eab308; animation: uapm-gh-blink 1.2s ease-in-out infinite; }
  .uapm-dot--queued  { background:#eab308; animation: uapm-gh-blink 1.6s ease-in-out infinite; }
  .uapm-dot--completed { background:#16a34a; }
  .uapm-dot--failed { background:#dc2626; }
</style>
```

- Якщо в таблиці є хоча б одна кампанія зі статусом `running` або `queued`, невеликий JS-скрипт на сторінці адмінки опитує `GET /wp-json/uapm/v1/mailings/progress` кожні 5 секунд (із заголовком `X-WP-Nonce`) і оновлює прогрес-бари та колір кружечка без перезавантаження сторінки.

---

## 6. SMS-сповіщення про нові оплати на 1–5 номерів (TurboSMS / SMS-Fly / AlphaSMS)
**Файл:** `includes/embedded/pay-box/class-upb-sms.php` (новий файл) + виклик після запису нової оплати

1. **Поле для API-токена в адмінці WordPress:**
   - На сторінці налаштувань PayBox (`wp-admin`) додати безпечне поле **«API-токен SMS-шлюзу»**, яке зберігається в `uapm_sms_api_token` (або читається з константи `UAPM_SMS_API_TOKEN` у `wp-config.php`).
2. **Функція відправки (асинхронна, щоб не гальмувати оплату на сайті):**

```php
function uapm_send_payment_sms_alert($project_name, $amount, $currency, $method, $target) {
    $cfg   = get_option('uapm_sms_settings', []);
    $token = defined('UAPM_SMS_API_TOKEN') ? UAPM_SMS_API_TOKEN : get_option('uapm_sms_api_token', '');
    if (empty($cfg['enabled']) || empty($token) || empty($cfg['phones'])) {
        return;
    }
    if ($method === 'freemius' && empty($cfg['notifyFreemius'])) return;
    if ($method === 'konvert' && empty($cfg['notifyKonvert'])) return;

    $phones = array_map(fn($p) => preg_replace('/[^0-9]/', '', (string) $p), (array) $cfg['phones']);
    $phones = array_values(array_filter($phones));
    if (empty($phones)) return;

    $text   = sprintf('Оплата (%s): %s — %s %s. %s', strtoupper($method), $project_name, $amount, $currency, $target);
    $sender = !empty($cfg['senderName']) ? $cfg['senderName'] : 'InfoMSG';

    if (($cfg['provider'] ?? 'turbosms') === 'turbosms') {
        wp_remote_post('https://api.turbosms.ua/message/send.json', [
            'timeout'  => 5,
            'blocking' => false,
            'headers'  => [
                'Content-Type'  => 'application/json',
                'Authorization' => 'Bearer ' . $token,
            ],
            'body' => wp_json_encode([
                'sender'     => $sender,
                'recipients' => $phones, // Підтримує одразу 2-3+ номери Київстар / ін.
                'sms'        => ['text' => $text],
            ]),
        ]);
    }
}
```

3. Якщо `uapm_sms_api_token` порожній або сервіс не оплачений — функція тихо виходить без помилок і не блокує оформлення/запис оплати.

---

## 7. Чекліст перевірки розробником перед викладенням оновлення
- [ ] `GET /wp-json/uapm/v1/status` і `GET /wp-json/uapm/v1/mobile/sync` відповідають HTTP `200` з Application Password.
- [ ] Старі сторінки адмінки (`Проєкти`, `Оплати`, `Реклама`, `Задачі`, `Списки розсилки`) відкриваються без PHP Notice/Fatal.
- [ ] Офлайн-створення нового проєкту, задачі з пріоритетом, рекламного банера й відкладеної розсилки успішно записуються через `POST /wp-json/uapm/v1/mobile/sync` та `POST /wp-json/uapm/v1/mailings/launch`.
- [ ] У розділі адмінки «Списки розсилки» відображається прогрес-бар і жовтий миготливий / зелений / червоний кружечок.
- [ ] При створенні тестової оплати без заповненого SMS-токена оплата зберігається миттєво без помилок.
