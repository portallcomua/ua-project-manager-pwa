import { useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  SmsAlertSettings,
  SmsGatewayProvider,
  WpCredentials,
  WorkspaceStoreData,
} from '../types/uapm';
import { normalizeSiteUrl, testWpConnection } from '../lib/wpClient';
import {
  DEVELOPER_GUIDE_CONTENT,
  DEVELOPER_GUIDE_FILENAME,
  USER_GUIDE_CONTENT,
  USER_GUIDE_FILENAME,
  downloadTextFile,
} from '../lib/guideDocuments';

interface SettingsAndGuideSectionProps {
  data: WorkspaceStoreData;
  isOnline: boolean;
  onUpdateCredentials: (creds: WpCredentials) => Promise<void>;
  onSaveSmsSettings: (sms: SmsAlertSettings) => void;
  onSyncNow: () => void;
  onResetWorkspace: () => Promise<void>;
}

const SNIPPET_CORS = `// includes/class-uapm-rest-api.php — додати в register_routes() або в init:
add_filter('rest_pre_serve_request', function ($served, $result, $request, $server) {
    $route = $request->get_route();
    if (strpos($route, '/uapm/v1/') === 0 || strpos($route, '/wp/v2/users/me') === 0) {
        header('Access-Control-Allow-Origin: *');
        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Authorization, Content-Type, X-WP-Nonce');
    }
    return $served;
}, 15, 4);`;

const SNIPPET_SNAPSHOT_SYNC = `// includes/class-uapm-rest-api.php — у mobile_snapshot() додати "Списки сайтів" (wp_cmsf_lists) і paybox_services:
$site_lists = array();
$cmsf_lists_table = $wpdb->prefix . 'cmsf_lists';
$cmsf_sites_table = $wpdb->prefix . 'cmsf_sites';
if (self::mobile_table_exists($cmsf_lists_table) && self::mobile_table_exists($cmsf_sites_table)) {
    $rows = $wpdb->get_results(
        "SELECT l.id, l.name, l.updated_at,
                SUM(CASE WHEN s.state = 'ok' AND (COALESCE(s.email,'') <> '' OR COALESCE(s.emails,'') <> '') THEN 1 ELSE 0 END) AS emails_found,
                SUM(CASE WHEN s.state = 'ok' THEN 1 ELSE 0 END) AS sites_count
         FROM {$cmsf_lists_table} l
         LEFT JOIN {$cmsf_sites_table} s ON s.list_id = l.id
         GROUP BY l.id
         ORDER BY l.id DESC
         LIMIT 300",
        ARRAY_A
    );
    foreach ((array) $rows as $r) {
        $site_lists[] = array(
            'id'           => (int) $r['id'],
            'source'       => 'site_list',
            'name'         => (string) $r['name'],
            'domain'       => '',
            'emails_found' => (int) $r['emails_found'],
            'sites_count'  => (int) $r['sites_count'],
            'status'       => 'ready',
            'updated_at'   => (string) $r['updated_at'],
        );
    }
}
// У return array(...) додати:
// 'site_lists'      => $site_lists,
// 'paybox_services' => array_values((array) $paybox_services),`;

const SNIPPET_MAILINGS_REST = `// includes/class-uapm-rest-api.php — у mailings_launch() підтримати list_source === 'site_list':
$list_source = sanitize_key($item['list_source'] ?? 'contact_list');
if ($list_source === 'site_list') {
    $site_rows = $wpdb->get_results($wpdb->prepare(
        "SELECT email, emails, url, domain FROM {$wpdb->prefix}cmsf_sites
         WHERE list_id = %d AND state = 'ok' AND (COALESCE(email,'') <> '' OR COALESCE(emails,'') <> '')
         ORDER BY id ASC",
        $list_id
    ), ARRAY_A);
    foreach ((array) $site_rows as $srow) {
        $raw_list = trim((string) ($srow['email'] ?? '')) !== '' ? (string) $srow['email'] : (string) ($srow['emails'] ?? '');
        foreach (preg_split('/[,;\\s]+/', $raw_list, -1, PREG_SPLIT_NO_EMPTY) as $part) {
            $email = strtolower(sanitize_email($part));
            if (!is_email($email)) continue;
            if (function_exists('\\\\UAPM\\\\WebFinder\\\\cmsf_contact_is_blocked') && \\UAPM\\WebFinder\\cmsf_contact_is_blocked($email)) continue;
            // Додати $email у wp_cmsfc_recipients з source_url = $srow['url'] ?: 'https://' . $srow['domain']
        }
    }
}`;

const SNIPPET_WP_ADMIN_UI = `<!-- includes/embedded/web-finder/contacts.php — у вкладці "Списки розсилки" -->
<style>
  @keyframes uapm-gh-blink {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.35; transform: scale(0.86); }
  }
  .uapm-dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:8px; }
  .uapm-dot--running { background:#eab308; animation: uapm-gh-blink 1.2s ease-in-out infinite; }
  .uapm-dot--completed { background:#16a34a; }
  .uapm-dot--failed { background:#dc2626; }
</style>
<!-- Вивести таблицю кампаній із wp_cmsfc_campaigns:
  - Кружечок .uapm-dot--running (моргає жовтим), --completed (зелений), --failed (червоний)
  - Назва кампанії, дата запуску (created_at), назва списку, назва шаблону
  - HTML-прогрес-бар (sent / total) + автооновлення через fetch('/wp-json/uapm/v1/mailings/progress') кожні 5 с -->`;

const SNIPPET_SMS_ALERTS = `// includes/embedded/pay-box/class-upb-sms.php — викликати при новій оплаті (Freemius / Приват Конверт):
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

    $text = sprintf('Оплата (%s): %s — %s %s. %s', strtoupper($method), $project_name, $amount, $currency, $target);
    $sender = !empty($cfg['senderName']) ? $cfg['senderName'] : 'InfoMSG';

    if (($cfg['provider'] ?? 'turbosms') === 'turbosms') {
        wp_remote_post('https://api.turbosms.ua/message/send.json', [
            'timeout' => 10,
            'headers' => [
                'Content-Type'  => 'application/json',
                'Authorization' => 'Bearer ' . $token,
            ],
            'body' => wp_json_encode([
                'sender'     => $sender,
                'recipients' => $phones, // Можна 2-3+ номери Київстар/інших операторів одночасно
                'sms'        => ['text' => $text],
            ]),
        ]);
    }
}
// У mobile_snapshot() повертати 'sms_settings' => get_option('uapm_sms_settings', []);
// У mobile_sync_post() при наявності $params['sms_settings'] зберігати update_option('uapm_sms_settings', ...).`;

function normalizeUaPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && digits.startsWith('0')) {
    return `+38${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('380')) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

function CopyCodeBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-950 overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <span className="text-xs font-medium text-slate-300">{title}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Скопійовано</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Копіювати</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-slate-200 font-mono whitespace-pre">
        {code}
      </pre>
    </div>
  );
}

export function SettingsAndGuideSection({
  data,
  isOnline,
  onUpdateCredentials,
  onSaveSmsSettings,
  onSyncNow,
  onResetWorkspace,
}: SettingsAndGuideSectionProps) {
  const [siteUrl, setSiteUrl] = useState(data.credentials?.siteUrl || 'https://uaserver.pp.ua');
  const [username, setUsername] = useState(data.credentials?.username || '');
  const [appPassword, setAppPassword] = useState(data.credentials?.appPassword || '');
  const [autoSync, setAutoSync] = useState(data.credentials?.autoSync ?? true);
  const [autoLaunchMailings, setAutoLaunchMailings] = useState(
    data.credentials?.autoLaunchMailings ?? true,
  );
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleCopyPassword = async () => {
    if (!appPassword) return;
    try {
      await navigator.clipboard.writeText(appPassword);
      setCopiedPass(true);
      window.setTimeout(() => setCopiedPass(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const [smsDraft, setSmsDraft] = useState<SmsAlertSettings>(data.smsSettings);
  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [smsNotice, setSmsNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const buildCreds = (): WpCredentials => ({
    siteUrl: normalizeSiteUrl(siteUrl),
    username: username.trim(),
    appPassword: appPassword.trim(),
    autoSync,
    autoLaunchMailings,
    savedAt: data.credentials?.savedAt || new Date().toISOString(),
  });

  const handleTest = async () => {
    setTestResult(null);
    setTesting(true);
    try {
      const res = await testWpConnection(buildCreds());
      setTestResult({
        ok: res.ok,
        text: res.ok
          ? `Підключення успішне: ${res.userDisplayName}${res.pluginVersion ? ` · версія плагіна ${res.pluginVersion}` : ''}`
          : res.error || 'Не вдалося перевірити підключення.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setTestResult(null);
    const creds = buildCreds();
    if (!creds.siteUrl.startsWith('https://') || !creds.username || !creds.appPassword) {
      setTestResult({
        ok: false,
        text: 'Вкажіть HTTPS-адресу сайту, логін і пароль застосунку WordPress.',
      });
      return;
    }
    setSaving(true);
    try {
      await onUpdateCredentials(creds);
      setTestResult({
        ok: true,
        text: 'Доступи збережено локально. Синхронізація запущена.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddPhone = () => {
    setSmsNotice(null);
    if (smsDraft.phones.length >= 5) {
      setSmsNotice({ ok: false, text: 'Можна вказати до 5 номерів телефонів.' });
      return;
    }
    const normalized = normalizeUaPhone(newPhoneInput);
    if (!normalized) {
      setSmsNotice({
        ok: false,
        text: 'Введіть коректний номер (наприклад, +380671234567 або 0671234567).',
      });
      return;
    }
    if (smsDraft.phones.includes(normalized)) {
      setSmsNotice({ ok: false, text: 'Цей номер уже додано до списку.' });
      return;
    }
    setSmsDraft((prev) => ({
      ...prev,
      phones: [...prev.phones, normalized],
    }));
    setNewPhoneInput('');
  };

  const handleRemovePhone = (phone: string) => {
    setSmsDraft((prev) => ({
      ...prev,
      phones: prev.phones.filter((p) => p !== phone),
    }));
  };

  const handleSaveSms = (e: FormEvent) => {
    e.preventDefault();
    setSmsNotice(null);
    const updated: SmsAlertSettings = {
      ...smsDraft,
      senderName: smsDraft.senderName.trim(),
      updated_at: new Date().toISOString(),
      dirty: true,
    };
    onSaveSmsSettings(updated);
    setSmsDraft(updated);
    setSmsNotice({
      ok: true,
      text: isOnline
        ? 'Налаштування SMS збережено. Натисніть «Синхронізувати», щоб передати в WordPress.'
        : 'Налаштування SMS збережено офлайн і передадуться в плагін при появі інтернету.',
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Підключення та інструкція для плагіна
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Сайт, логін і пароль застосунку зберігаються один раз на пристрої та не скидаються при оновленнях додатка.
        </p>
      </div>

      {/* Credentials & Sync Settings */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">Дані входу в WordPress</h2>
          </div>

          <button
            type="button"
            onClick={onSyncNow}
            disabled={data.syncState.isSyncing || !isOnline}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[40px]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${data.syncState.isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Синхронізувати зараз</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="set-url">
              Адреса сайту WordPress
            </label>
            <input
              id="set-url"
              type="url"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://uaserver.pp.ua"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="set-user">
              Логін адміністратора
            </label>
            <input
              id="set-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="set-pass">
              Пароль застосунку (Application Password)
            </label>
            <div className="relative">
              <input
                id="set-pass"
                type={showPassword ? 'text' : 'password'}
                value={appPassword}
                onChange={(e) => setAppPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-20 text-base sm:text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => void handleCopyPassword()}
                  aria-label="Скопіювати пароль"
                  title="Скопіювати пароль"
                  className="rounded-lg p-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {copiedPass ? (
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Приховати пароль' : 'Показати пароль'}
                  className="rounded-lg p-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => setAutoSync(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span>Автосинхронізація щойно з’явиться інтернет</span>
          </label>

          <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
            <input
              type="checkbox"
              checked={autoLaunchMailings}
              onChange={(e) => setAutoLaunchMailings(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span>Автозапуск відкладених розсилок онлайн</span>
          </label>
        </div>

        {testResult && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
              testResult.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <span>{testResult.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing || !isOnline}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              {testing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Перевірити з’єднання</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Зберегти доступи та синхронізувати</span>
            </button>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer min-h-[40px]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Очистити локальний кеш і вийти</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-700 font-medium">Підтвердити скидання?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void onResetWorkspace();
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Так, очистити
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Скасувати
              </button>
            </div>
          )}
        </div>
      </form>

      {/* SMS Alerts Configuration */}
      <form
        onSubmit={(e) => handleSaveSms(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                SMS-сповіщення про нові оплати (Київстар та ін.)
              </h2>
              <p className="text-xs text-slate-500">
                Працює незалежно: додаток працює і без SMS-кабінету, а після реєстрації й поповнення шлюзу SMS почнуть приходити автоматично.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[40px]">
            <input
              type="checkbox"
              checked={smsDraft.enabled}
              onChange={(e) => setSmsDraft((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span>Увімкнути SMS</span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="sms-provider">
              SMS-сервіс (шлюз)
            </label>
            <select
              id="sms-provider"
              value={smsDraft.provider}
              onChange={(e) =>
                setSmsDraft((p) => ({ ...p, provider: e.target.value as SmsGatewayProvider }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            >
              <option value="turbosms">TurboSMS (turbosms.ua — рекомендовано)</option>
              <option value="smsfly">SMS-Fly (sms-fly.ua)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="sms-sender">
              Альфа-ім’я відправника
            </label>
            <input
              id="sms-sender"
              type="text"
              value={smsDraft.senderName}
              onChange={(e) => setSmsDraft((p) => ({ ...p, senderName: e.target.value }))}
              placeholder="Напр.: uaserver або InfoMSG"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-sm font-medium text-slate-700" htmlFor="sms-phone-input">
            Номери телефонів отримувачів (до 5 номерів, будь-який оператор)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="sms-phone-input"
              type="tel"
              value={newPhoneInput}
              onChange={(e) => setNewPhoneInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPhone();
                }
              }}
              placeholder="+380671234567 або 0671234567"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
            <button
              type="button"
              onClick={handleAddPhone}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Додати номер</span>
            </button>
          </div>

          {smsDraft.phones.length === 0 ? (
            <p className="text-xs text-slate-500">
              Номери ще не додані. Додайте до 5 номерів, на які мають приходити SMS про оплати.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50">
              {smsDraft.phones.map((phone, idx) => (
                <li key={phone} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 text-sm">
                    <span className="text-xs text-slate-400 font-mono tabular-nums">#{idx + 1}</span>
                    <span className="font-mono font-medium text-slate-900">{phone}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePhone(phone)}
                    aria-label={`Видалити ${phone}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
          <input
            type="checkbox"
            checked={smsDraft.notifyFreemius}
            onChange={(e) => setSmsDraft((p) => ({ ...p, notifyFreemius: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
          />
          <span>Сповіщати про нові оплати PayBox / Freemius</span>
        </label>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
          Секретний <strong>API-токен</strong> від TurboSMS / SMS-Fly з міркувань безпеки вводиться один раз безпосередньо на сервері в WordPress (<code className="font-mono">wp-admin</code> або <code className="font-mono">wp-config.php</code>) — номери й параметри ви можете змінювати прямо звідси, навіть офлайн.
        </div>

        {smsNotice && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
              smsNotice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {smsNotice.ok ? (
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <span>{smsNotice.text}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px]"
          >
            <span>Зберегти SMS-налаштування</span>
          </button>
        </div>
      </form>

      {/* Detailed WordPress plugin update instruction */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <FileCode2 className="h-6 w-6 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Інструкції файлами та технічне завдання для плагіна
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Нижче наведено 5 безпечних доповнень до WordPress-плагіна, які не ламають наявний функціонал. Також обидві інструкції можна завантажити окремими файлами:
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="https://github.com/portallcomua/ua-project-manager-pwa/releases/download/apk-latest/UA-Project-Manager.apk"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors cursor-pointer min-h-[44px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Скачати Android (.apk)</span>
            </a>
            <a
              href="/api/download-pwa-site"
              download="uapm-pwa-site.zip"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer min-h-[44px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Скачати додаток (.zip)</span>
            </a>
            <button
              type="button"
              onClick={() => downloadTextFile(DEVELOPER_GUIDE_FILENAME, DEVELOPER_GUIDE_CONTENT)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer min-h-[44px]"
            >
              <Download className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span>Скачати ТЗ розробнику (.txt)</span>
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(USER_GUIDE_FILENAME, USER_GUIDE_CONTENT)}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer min-h-[44px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Скачати інструкцію користувача (.txt)</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            1. CORS-заголовки для прямого підключення PWA-додатка
          </h3>
          <p className="text-sm text-slate-600">
            У файлі <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">includes/class-uapm-rest-api.php</code> дозвольте заголовок <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">Authorization</code> для маршрутів <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">/uapm/v1/*</code> та <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">/wp/v2/users/me</code>. Це дозволить додатку працювати напряму навіть без проміжного Node-сервера.
          </p>
          <CopyCodeBlock title="includes/class-uapm-rest-api.php — CORS" code={SNIPPET_CORS} />
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            2. Розширення GET/POST /wp-json/uapm/v1/mobile/sync
          </h3>
          <p className="text-sm text-slate-600">
            Зараз <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">mobile_snapshot()</code> повертає лише проєкти, задачі, рекламу, <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">wp_uapm_payments</code> і шаблони. Додайте вивантаження готових списків контактів (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">wp_cmsfc_lists</code>), історії розсилок (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">wp_cmsfc_campaigns</code>), ліцензій Freemius (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">wp_upb_licenses</code>) та налаштувань оплати (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">upb_services</code>), а в <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">mobile_sync_post()</code> — збереження нових полів задач/проєктів/реклами.
          </p>
          <CopyCodeBlock
            title="includes/class-uapm-rest-api.php — Snapshot & Sync"
            code={SNIPPET_SNAPSHOT_SYNC}
          />
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            3. REST-запуск та фонове виконання розсилок (WP-Cron)
          </h3>
          <p className="text-sm text-slate-600">
            У файлі <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">includes/embedded/web-finder/contacts.php</code> відправка зараз працює тільки покроково через браузерний AJAX. Додайте два REST-ендпоїнти та подію WP-Cron, щоб розсилки, створені в додатку без інтернету, запускалися на сервері автоматично й оновлювали прогрес у реальному часі.
          </p>
          <CopyCodeBlock
            title="REST + WP-Cron для автозапуску розсилок"
            code={SNIPPET_MAILINGS_REST}
          />
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            4. Адмінка WordPress → «Списки розсилки»: прогрес-бари та статус-кружечки як на GitHub Actions
          </h3>
          <p className="text-sm text-slate-600">
            На сторінці «Списки розсилки» виведіть таблицю з <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">wp_cmsfc_campaigns</code>: дата запуску, вибраний список, шаблон, шкала прогресу (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">sent / total</code>) та індикатор стану (моргаючий жовтий під час виконання, зелений після успіху, червоний при збої).
          </p>
          <CopyCodeBlock
            title="WP Admin — Таблиця запущених розсилок з індикаторами"
            code={SNIPPET_WP_ADMIN_UI}
          />
        </div>

        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            5. SMS-сповіщення про нові оплати на 1–5 номерів (TurboSMS / SMS-Fly)
          </h3>
          <p className="text-sm text-slate-600">
            Щоб отримувати SMS про нові оплати на Київстар навіть коли вдома немає світла й інтернету, додайте обробник у плагін і збережіть API-токен кабінету в опції <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">uapm_sms_api_token</code> (або константі <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">UAPM_SMS_API_TOKEN</code>).
          </p>
          <CopyCodeBlock
            title="PHP — Відправка SMS на всі вказані номери при новій оплаті"
            code={SNIPPET_SMS_ALERTS}
          />
        </div>
      </section>
    </div>
  );
}
