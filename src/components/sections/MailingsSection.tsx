import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Send } from 'lucide-react';
import type {
  ContactListItem,
  EmailTemplateItem,
  MailingCampaignItem,
} from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface MailingsSectionProps {
  lists: ContactListItem[];
  templates: EmailTemplateItem[];
  campaigns: MailingCampaignItem[];
  isOnline: boolean;
  onQueueMailing: (campaign: MailingCampaignItem) => void;
  onRefreshProgress: () => void;
}

function getListKey(listObj: ContactListItem): string {
  return `${listObj.source ?? 'contact_list'}-${listObj.id}`;
}

export function MailingsSection({
  lists,
  templates,
  campaigns,
  isOnline,
  onQueueMailing,
  onRefreshProgress,
}: MailingsSectionProps) {
  const [expandedListKey, setExpandedListKey] = useState<string | null>(null);
  const [templateByList, setTemplateByList] = useState<Record<string, number>>({});
  const [launchedNotice, setLaunchedNotice] = useState<string | null>(null);

  const getTemplateIdForList = (listKey: string): number => {
    const chosen = templateByList[listKey];
    if (chosen && templates.some((t) => t.id === chosen)) return chosen;
    return templates[0]?.id ?? 0;
  };

  const handleToggleList = (listKey: string) => {
    setLaunchedNotice(null);
    setExpandedListKey((prev) => (prev === listKey ? null : listKey));
  };

  const handleLaunchList = (e: FormEvent, listObj: ContactListItem) => {
    e.preventDefault();
    const listKey = getListKey(listObj);
    const tplId = getTemplateIdForList(listKey);
    const tplObj = templates.find((t) => t.id === tplId);
    if (!tplObj || !tplObj.id) return;

    const nowIso = new Date().toISOString();
    onQueueMailing({
      localId: `loc-camp-${generateUuid()}`,
      name: `${listObj.name} — ${tplObj.name}`,
      list_id: listObj.id,
      list_source: listObj.source ?? 'contact_list',
      list_name: listObj.name,
      template_id: tplObj.id,
      template_name: tplObj.name,
      auto_launch: true,
      status: 'queued_offline',
      total: listObj.emails_found,
      sent: 0,
      failed: 0,
      created_at: nowIso,
      updated_at: nowIso,
      dirty: true,
    });

    setExpandedListKey(null);
    setLaunchedNotice(
      isOnline
        ? `Розсилка по списку «${listObj.name}» запущена! Стежте за прогресом нижче.`
        : `Розсилка по списку «${listObj.name}» додана в чергу і запуститься автоматично при появі інтернету.`,
    );
  };

  return (
    <div className="space-y-5">
      {launchedNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {launchedNotice}
        </div>
      )}

      {/* Списки сайтів */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Списки сайтів ({lists.length})
          </span>
          <span className="text-xs text-slate-500">Натисніть список для запуску</span>
        </div>

        {lists.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Списки сайтів ще не завантажені з WordPress. Підключіться до мережі й натисніть «Синхр.».
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {lists.map((listObj) => {
              const listKey = getListKey(listObj);
              const isOpen = expandedListKey === listKey;
              const selectedTplId = getTemplateIdForList(listKey);
              const isSiteList = listObj.source === 'site_list';

              return (
                <div key={listKey}>
                  <button
                    type="button"
                    onClick={() => handleToggleList(listKey)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 transition-colors cursor-pointer min-h-[56px]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="truncate text-sm font-bold text-slate-900">
                        {listObj.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-medium text-slate-600">
                          {isSiteList ? 'Списки сайтів' : 'Збір контактів'}
                        </span>
                        <span aria-hidden="true">·</span>
                        {listObj.domain && (
                          <>
                            <span className="truncate max-w-[160px]">{listObj.domain}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-mono font-semibold text-slate-700">
                          {listObj.emails_found} email
                        </span>
                      </div>
                    </div>

                    {isOpen ? (
                      <ChevronUp className="h-5 w-5 text-slate-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {isOpen && (
                    <form
                      onSubmit={(e) => handleLaunchList(e, listObj)}
                      className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-4"
                    >
                      {templates.length === 0 ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
                          Шаблонів розсилки поки немає. Синхронізуйтесь із сайтом, щоб завантажити готові шаблони.
                        </div>
                      ) : (
                        <>
                          <label className="block space-y-1.5">
                            <span className="text-xs font-semibold text-slate-700">
                              Шаблон розсилки
                            </span>
                            <select
                              value={selectedTplId}
                              onChange={(e) =>
                                setTemplateByList((prev) => ({
                                  ...prev,
                                  [listKey]: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[48px]"
                            >
                              {templates.map((tpl) => (
                                <option key={tpl.localId} value={tpl.id || 0}>
                                  {tpl.name}
                                </option>
                              ))}
                            </select>
                          </label>

                          <div className="text-xs text-slate-600">
                            Автоматично: розіслати всім у списку · тільки тим, де є email
                          </div>

                          <button
                            type="submit"
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[48px]"
                          >
                            <Send className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {isOnline ? 'Розіслати' : 'Розіслати (при появі інтернету)'}
                            </span>
                          </button>
                        </>
                      )}
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Прогрес і результати розсилок */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Прогрес і результати ({campaigns.length})
          </span>
          <button
            type="button"
            onClick={onRefreshProgress}
            disabled={!isOnline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer min-h-[36px]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Оновити</span>
          </button>
        </div>

        {campaigns.length === 0 ? (
          <div className="p-5 text-center text-sm text-slate-500">
            Запущених розсилок ще немає. Оберіть список вище і натисніть «Розіслати».
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {campaigns.map((camp) => {
              const processed = camp.sent + camp.failed;
              const pct =
                camp.total > 0
                  ? Math.min(100, Math.round((processed / camp.total) * 100))
                  : camp.status === 'completed'
                    ? 100
                    : 0;

              const statusLabel =
                camp.status === 'running'
                  ? 'Йде розсилка…'
                  : camp.status === 'completed'
                    ? 'Завершено'
                    : camp.status === 'failed'
                      ? 'Помилка'
                      : camp.status === 'queued_offline'
                        ? 'Очікує інтернету'
                        : 'У черзі';

              return (
                <div key={camp.localId} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${
                          camp.status === 'running' || camp.status === 'queued'
                            ? 'bg-amber-500 animate-pulse'
                            : camp.status === 'completed'
                              ? 'bg-emerald-600'
                              : camp.status === 'failed'
                                ? 'bg-rose-600'
                                : 'bg-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-bold text-slate-900">
                        {camp.name}
                      </span>
                    </div>

                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        camp.status === 'completed'
                          ? 'text-emerald-700'
                          : camp.status === 'failed'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full transition-all duration-300 ${
                        camp.status === 'failed'
                          ? 'bg-rose-600'
                          : camp.status === 'completed'
                            ? 'bg-emerald-600'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Results counters */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                    <div>
                      Відправлено успішно:{' '}
                      <strong className="font-mono text-slate-900">{camp.sent}</strong>
                      <span className="mx-1.5 text-slate-400">·</span>
                      Всього у списку:{' '}
                      <strong className="font-mono text-slate-900">{camp.total || 0}</strong>
                      {camp.failed > 0 && (
                        <>
                          <span className="mx-1.5 text-slate-400">·</span>
                          <span className="text-rose-700 font-medium">
                            Помилок: {camp.failed}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="font-mono font-semibold text-slate-700">{pct}%</span>
                  </div>

                  {camp.error_message && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                      {camp.error_message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
