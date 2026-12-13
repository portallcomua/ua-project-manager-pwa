import { useState, type FormEvent } from 'react';
import { Download, Eye, EyeOff, Globe, KeyRound, Loader2, ShieldCheck, User, WifiOff } from 'lucide-react';
import type { WpCredentials } from '../types/uapm';
import { normalizeSiteUrl, testWpConnection } from '../lib/wpClient';
import {
  DEVELOPER_GUIDE_CONTENT,
  DEVELOPER_GUIDE_FILENAME,
  USER_GUIDE_CONTENT,
  USER_GUIDE_FILENAME,
  downloadTextFile,
} from '../lib/guideDocuments';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginSetupScreenProps {
  initialCredentials: WpCredentials | null;
  isOnline: boolean;
  onSaveAndSync: (creds: WpCredentials) => Promise<void>;
  onEnterOffline: (partialCreds?: WpCredentials | null) => Promise<void>;
}

export function LoginSetupScreen({
  initialCredentials,
  isOnline,
  onSaveAndSync,
  onEnterOffline,
}: LoginSetupScreenProps) {
  const [siteUrl, setSiteUrl] = useState(initialCredentials?.siteUrl || 'https://uaserver.pp.ua');
  const [username, setUsername] = useState(initialCredentials?.username || '');
  const [appPassword, setAppPassword] = useState(initialCredentials?.appPassword || '');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const buildCreds = (): WpCredentials => ({
    siteUrl: normalizeSiteUrl(siteUrl),
    username: username.trim(),
    appPassword: appPassword.trim(),
    autoSync: true,
    autoLaunchMailings: true,
    savedAt: new Date().toISOString(),
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const creds = buildCreds();

    if (!creds.siteUrl.startsWith('https://') || !creds.username || !creds.appPassword) {
      setError('Заповніть HTTPS-адресу сайту, логін і пароль застосунку WordPress.');
      return;
    }

    if (!isOnline) {
      await onEnterOffline(creds);
      return;
    }

    setBusy(true);
    const check = await testWpConnection(creds);
    setBusy(false);

    if (!check.ok) {
      setError(check.error || 'Не вдалося підключитися до сайту.');
      return;
    }

    await onSaveAndSync(creds);
  };

  const handleOfflineContinue = async () => {
    const hasFields = siteUrl.trim() && username.trim() && appPassword.trim();
    await onEnterOffline(hasFields ? buildCreds() : null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
        <div className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          UA Project Manager
        </div>
        <PWAInstallButton />
      </div>

      <main className="mx-auto my-8 w-full max-w-4xl grid gap-8 lg:grid-cols-5 items-stretch">
        <div className="lg:col-span-2 flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-900 p-6 text-slate-100">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-300">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Одноразова авторизація</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
              Керуйте проєктами, задачами та розсилками навіть без інтернету
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Введіть сайт WordPress, логін і пароль застосунку один раз — дані зберігаються локально і не зникають після оновлень додатка.
            </p>
          </div>

          <div className="mt-8 border-t border-slate-800 pt-5 space-y-2.5 text-xs text-slate-300">
            <div>1. Відкрийте WP Admin → Користувачі → Профіль.</div>
            <div>2. Прокрутіть до «Паролі застосунків» і створіть новий пароль.</div>
            <div>3. Усі офлайн-зміни та розсилки запустяться самі, щойно з’явиться зв’язок.</div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between space-y-6"
        >
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                Підключення до WordPress
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {isOnline
                  ? 'Зараз є підключення до мережі — після входу одразу підтягнуться ваші дані.'
                  : 'Зараз пристрій офлайн — можна зберегти доступи або почати роботу локально.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Сайт WordPress (HTTPS)</span>
                <div className="relative">
                  <Globe
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="url"
                    required
                    value={siteUrl}
                    onChange={(e) => setSiteUrl(e.target.value)}
                    placeholder="https://uaserver.pp.ua"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Логін WordPress</span>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Пароль застосунку (Application Password)
                </span>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={appPassword}
                    onChange={(e) => setAppPassword(e.target.value)}
                    placeholder="xxxx xxxx xxxx xxxx xxxx xxxx"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-12 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                    aria-label={showPassword ? 'Сховати пароль' : 'Показати пароль'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center pt-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[46px]"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Перевірка та вхід…</span>
                </>
              ) : isOnline ? (
                <span>Зберегти вхід і синхронізувати</span>
              ) : (
                <span>Зберегти доступи офлайн</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleOfflineContinue()}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer min-h-[46px] whitespace-nowrap shrink-0"
            >
              <WifiOff className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Працювати офлайн</span>
            </button>
          </div>
        </form>
      </main>

      <footer className="mx-auto w-full max-w-4xl space-y-4 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <a
            href="https://github.com/portallcomua/ua-project-manager-pwa/releases/download/apk-latest/UA-Project-Manager.apk"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors cursor-pointer min-h-[44px]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Скачати Android (.apk)</span>
          </a>
          <a
            href="/api/download-pwa-site"
            download="uapm-pwa-site.zip"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer min-h-[44px]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Скачати додаток (.zip для хостингу)</span>
          </a>
          <button
            type="button"
            onClick={() => downloadTextFile(DEVELOPER_GUIDE_FILENAME, DEVELOPER_GUIDE_CONTENT)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer min-h-[44px]"
          >
            <Download className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>Скачати ТЗ розробнику (.txt)</span>
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile(USER_GUIDE_FILENAME, USER_GUIDE_CONTENT)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer min-h-[44px]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Скачати інструкцію користувача (.txt)</span>
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Облікові дані зберігаються лише на вашому пристрої та передаються напряму на ваш сайт WordPress.
        </p>
      </footer>
    </div>
  );
}
