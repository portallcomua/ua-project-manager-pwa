import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  FolderKanban,
  ListTodo,
  Megaphone,
  RefreshCw,
  Send,
  Settings,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { SectionId, WorkspaceStoreData } from '../types/uapm';
import { countPendingChanges } from '../lib/storage';

interface HomeDashboardProps {
  data: WorkspaceStoreData;
  isOnline: boolean;
  onNavigate: (section: SectionId) => void;
  onSyncNow: () => void;
  onToggleAutoSync: (enabled: boolean) => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Ще не виконувалась';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function HomeDashboard({
  data,
  isOnline,
  onNavigate,
  onSyncNow,
  onToggleAutoSync,
}: HomeDashboardProps) {
  const pendingCount = countPendingChanges(data);
  const { syncState } = data;

  const openTasksCount = data.tasks.filter((t) => t.status !== 'completed').length;
  const activeAdsCount = data.advertising.filter((a) => a.status === 'active').length;
  const paidPaymentsCount = data.payments.filter(
    (p) => p.payment_status === 'paid' || p.activation_status === 'active',
  ).length;
  const runningOrQueuedMailings = data.mailingCampaigns.filter(
    (c) => c.status === 'running' || c.status === 'queued' || c.status === 'queued_offline',
  ).length;

  const sectionCards: Array<{
    id: SectionId;
    title: string;
    subtitle: string;
    metric: string;
    dirtyCount: number;
    icon: typeof FolderKanban;
  }> = [
    {
      id: 'projects',
      title: 'Проєкти',
      subtitle: 'Основні картки, версії, статуси, сайти й підтримка без коду',
      metric: `${data.projects.length} у базі`,
      dirtyCount: data.projects.filter((p) => p.dirty).length,
      icon: FolderKanban,
    },
    {
      id: 'payments',
      title: 'Оплати',
      subtitle: 'Freemius і Приват Конверт: ключові дані, домени й активації',
      metric: `${paidPaymentsCount} активних із ${data.payments.length}`,
      dirtyCount: data.payments.filter((p) => p.dirty).length + (data.payBoxSettings.dirty ? 1 : 0),
      icon: CreditCard,
    },
    {
      id: 'advertising',
      title: 'Реклама',
      subtitle: 'Рекламні блоки, рекламодавці, дати, банери й тарифи',
      metric: `${activeAdsCount} активних із ${data.advertising.length}`,
      dirtyCount: data.advertising.filter((a) => a.dirty).length,
      icon: Megaphone,
    },
    {
      id: 'tasks',
      title: 'Задачі',
      subtitle: 'Швидке створення й нотатки в офлайні з автоперенесенням',
      metric: `${openTasksCount} відкритих із ${data.tasks.length}`,
      dirtyCount: data.tasks.filter((t) => t.dirty).length,
      icon: ListTodo,
    },
    {
      id: 'mailings',
      title: 'Розсилка',
      subtitle: 'Готові списки і шаблони, відкладений запуск та прогрес-бари',
      metric: `${runningOrQueuedMailings} у черзі / роботі`,
      dirtyCount: data.mailingCampaigns.filter((c) => c.dirty || c.status === 'queued_offline').length,
      icon: Send,
    },
  ];

  const recentCampaigns = data.mailingCampaigns.slice(0, 4);
  const recentTasks = data.tasks.filter((t) => t.status !== 'completed').slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Sync status focal anchor */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Інтернет активний</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Офлайн-режим</span>
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700">
                {data.credentials?.siteUrl || 'Сайт WordPress ще не підключений'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                У черзі змін: <strong className="text-slate-900">{pendingCount}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {syncState.lastSyncSuccess === true ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : syncState.lastSyncSuccess === false ? (
                <XCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
              ) : (
                <Clock className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
              )}
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  Остання синхронізація:{' '}
                  <span className="font-mono text-lg sm:text-xl tabular-nums">
                    {formatDateTime(syncState.lastSyncAt)}
                  </span>
                </h1>
                <p
                  className={`mt-0.5 text-sm ${
                    syncState.lastSyncSuccess === false
                      ? 'text-rose-700 font-medium'
                      : syncState.lastSyncSuccess === true
                        ? 'text-emerald-700 font-medium'
                        : 'text-slate-600'
                  }`}
                >
                  {syncState.lastSyncSuccess === true
                    ? `Успішно — ${syncState.lastSyncMessage}`
                    : syncState.lastSyncSuccess === false
                      ? `Неуспішно — ${syncState.lastSyncMessage}`
                      : syncState.lastSyncMessage}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={data.credentials?.autoSync ?? true}
                onChange={(e) => onToggleAutoSync(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
              />
              <span>Автосинхронізація при інтернеті</span>
            </label>

            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncState.isSyncing}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncState.isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncState.isSyncing ? 'Синхронізація…' : 'Синхронізувати зараз'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary 5 module launch buttons */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Розділи UA Project Manager
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer min-h-[40px]"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Підключення та інструкція</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sectionCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-blue-700/60 transition-colors cursor-pointer min-h-[144px]"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800 group-hover:bg-blue-50 group-hover:text-blue-700 transition-colors shrink-0">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <ArrowRight
                    className="h-4 w-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>

                <div className="mt-4 space-y-1">
                  <h3 className="text-base font-bold text-slate-900">{card.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-500">{card.subtitle}</p>
                </div>

                <div className="mt-4 flex items-center gap-2 text-xs text-slate-600 font-medium tabular-nums">
                  <span>{card.metric}</span>
                  {card.dirtyCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700">офлайн-змін: {card.dirtyCount}</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Mailings & Active Tasks overview */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Розсилки та прогрес</h2>
            <button
              type="button"
              onClick={() => onNavigate('mailings')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer min-h-[36px]"
            >
              Відкрити розсилки
            </button>
          </div>

          {recentCampaigns.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Поки немає запланованих або запущених розсилок. Оберіть готовий список і шаблон у розділі «Розсилка».
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentCampaigns.map((camp) => {
                const pct =
                  camp.total > 0
                    ? Math.min(100, Math.round(((camp.sent + camp.failed) / camp.total) * 100))
                    : camp.status === 'completed'
                      ? 100
                      : 0;
                return (
                  <li key={camp.localId} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${
                            camp.status === 'running'
                              ? 'bg-amber-500 animate-pulse'
                              : camp.status === 'completed'
                                ? 'bg-emerald-600'
                                : camp.status === 'failed'
                                  ? 'bg-rose-600'
                                  : 'bg-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {camp.name}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                        {camp.sent}/{camp.total || '—'} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full transition-all ${
                          camp.status === 'failed'
                            ? 'bg-rose-600'
                            : camp.status === 'completed'
                              ? 'bg-emerald-600'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Актуальні задачі</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer min-h-[36px]"
            >
              Усі задачі
            </button>
          </div>

          {recentTasks.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Відкритих задач поки немає. Можна додати нову задачу навіть без інтернету.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentTasks.map((task) => {
                const project = data.projects.find((p) => p.id === task.project_id);
                return (
                  <li key={task.uuid} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">
                        {task.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{project?.name || 'Загальна задача'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {task.status === 'in_progress' ? 'В роботі' : 'Очікує'}
                        </span>
                        {task.dirty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium">офлайн-зміна</span>
                          </>
                        )}
                      </div>
                    </div>
                    {task.due_date && (
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                        {task.due_date.slice(0, 10)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
