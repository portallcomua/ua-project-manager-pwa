import { useState, type FormEvent } from 'react';
import { Pencil, Plus, RefreshCw, Send, X } from 'lucide-react';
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
  onSaveTemplate: (template: EmailTemplateItem) => void;
  onRefreshProgress: () => void;
}

export function MailingsSection({
  lists,
  templates,
  campaigns,
  isOnline,
  onQueueMailing,
  onSaveTemplate,
  onRefreshProgress,
}: MailingsSectionProps) {
  const [tab, setTab] = useState<'campaigns' | 'templates'>('campaigns');
  const [selectedListId, setSelectedListId] = useState<number>(lists[0]?.id ?? 0);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number>(templates[0]?.id ?? 0);
  const [campaignName, setCampaignName] = useState('');
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplateItem | null>(null);

  const effectiveListId =
    lists.some((l) => l.id === selectedListId) ? selectedListId : (lists[0]?.id ?? 0);
  const effectiveTemplateId =
    templates.some((t) => t.id === selectedTemplateId)
      ? selectedTemplateId
      : (templates[0]?.id ?? 0);

  const handleCreateCampaign = (e: FormEvent) => {
    e.preventDefault();
    const listObj = lists.find((l) => l.id === effectiveListId);
    const tplObj = templates.find((t) => t.id === effectiveTemplateId);
    if (!listObj || !tplObj || !tplObj.id) return;

    const nowIso = new Date().toISOString();
    const name = campaignName.trim() || `${listObj.name} — ${tplObj.name}`;

    onQueueMailing({
      localId: `loc-camp-${generateUuid()}`,
      name,
      list_id: listObj.id,
      list_name: listObj.name,
      template_id: tplObj.id,
      template_name: tplObj.name,
      auto_launch: autoLaunch,
      status: 'queued_offline',
      total: listObj.emails_found,
      sent: 0,
      failed: 0,
      created_at: nowIso,
      updated_at: nowIso,
      dirty: true,
    });
    setCampaignName('');
  };

  const handleSaveTemplateForm = (e: FormEvent) => {
    e.preventDefault();
    if (!editingTemplate || !editingTemplate.name.trim()) return;
    onSaveTemplate({
      ...editingTemplate,
      name: editingTemplate.name.trim(),
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setEditingTemplate(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Розсилка</h1>
          <p className="mt-1 text-sm text-slate-500">
            Обирайте готові списки та шаблони, налаштовуйте розсилки офлайн — запуск відбудеться одразу при появі інтернету.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshProgress}
          disabled={!isOnline}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Оновити прогрес</span>
        </button>
      </div>

      {/* Mode tabs */}
      <div
        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'campaigns'}
          onClick={() => setTab('campaigns')}
          className={`rounded-lg px-4 py-2 text-xs font-medium cursor-pointer min-h-[38px] ${
            tab === 'campaigns'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Запуск і черги ({campaigns.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'templates'}
          onClick={() => setTab('templates')}
          className={`rounded-lg px-4 py-2 text-xs font-medium cursor-pointer min-h-[38px] ${
            tab === 'templates'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Готові шаблони ({templates.length})
        </button>
      </div>

      {tab === 'campaigns' ? (
        <div className="space-y-6">
          {/* Configure new mailing using ready lists & ready templates */}
          <form
            onSubmit={handleCreateCampaign}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">
              Налаштувати розсилку з готового списку та шаблону
            </h2>

            {lists.length === 0 || templates.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                {lists.length === 0 && templates.length === 0
                  ? 'Списки контактів і шаблони ще не завантажені з WordPress. Підключіться до мережі й натисніть «Синхронізувати зараз» — списки збережуться локально для роботи офлайн.'
                  : lists.length === 0
                    ? 'Списки контактів (wp_cmsfc_lists) ще не отримані з сервера. Виконайте синхронізацію після оновлення REST-маршруту плагіна.'
                    : 'Готові шаблони ще не отримані з сервера.'}
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Готовий список контактів *</span>
                    <select
                      value={effectiveListId}
                      onChange={(e) => setSelectedListId(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                    >
                      {lists.map((list) => (
                        <option key={list.id} value={list.id}>
                          {list.name} ({list.emails_found} email)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Готовий шаблон листа *</span>
                    <select
                      value={effectiveTemplateId}
                      onChange={(e) => setSelectedTemplateId(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                    >
                      {templates.map((tpl) => (
                        <option key={tpl.localId} value={tpl.id || 0}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
                    <span className="text-xs font-semibold text-slate-700">Назва запуску (необов’язково)</span>
                    <input
                      type="text"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      placeholder="Автоматично: Список — Шаблон"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-2">
                  <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={autoLaunch}
                      onChange={(e) => setAutoLaunch(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <span>Автоматично запустити на сервері, щойно з’явиться інтернет</span>
                  </label>

                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{isOnline ? 'Додати й запустити' : 'Додати в офлайн-чергу'}</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Campaigns history & progress bars (GitHub Actions status style) */}
          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
            <div className="px-5 py-3.5 text-xs font-semibold text-slate-500 flex items-center justify-between">
              <span>Усі налаштовані та запущені розсилки</span>
              <span className="font-mono tabular-nums">{campaigns.length} кампаній</span>
            </div>

            {campaigns.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Поки не створено жодної розсилки. Налаштуйте розсилку вище — навіть без інтернету.
              </div>
            ) : (
              campaigns.map((camp) => {
                const processed = camp.sent + camp.failed;
                const pct =
                  camp.total > 0
                    ? Math.min(100, Math.round((processed / camp.total) * 100))
                    : camp.status === 'completed'
                      ? 100
                      : 0;

                const statusLabel =
                  camp.status === 'running'
                    ? 'Виконується'
                    : camp.status === 'completed'
                      ? 'Завершено успішно'
                      : camp.status === 'failed'
                        ? 'Завершено з помилкою'
                        : camp.status === 'queued_offline'
                          ? 'Очікує інтернету (офлайн)'
                          : 'У черзі на сервері';

                return (
                  <div key={camp.localId} className="p-5 space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Live GitHub Actions style status dot */}
                        <span
                          className={`inline-block h-3 w-3 rounded-full shrink-0 ${
                            camp.status === 'running'
                              ? 'bg-amber-500 animate-pulse'
                              : camp.status === 'completed'
                                ? 'bg-emerald-600'
                                : camp.status === 'failed'
                                  ? 'bg-rose-600'
                                  : 'bg-amber-400'
                          }`}
                          title={statusLabel}
                        />
                        <h3 className="text-sm font-bold text-slate-900 truncate">{camp.name}</h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                        <span
                          className={`font-sans font-semibold ${
                            camp.status === 'completed'
                              ? 'text-emerald-700'
                              : camp.status === 'failed'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {statusLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {camp.sent} / {camp.total || '—'} ({pct}%)
                        </span>
                        {camp.failed > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-700">помилок: {camp.failed}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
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

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>Список: {camp.list_name || `#${camp.list_id}`}</span>
                      <span aria-hidden="true">·</span>
                      <span>Шаблон: {camp.template_name || `#${camp.template_id}`}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {camp.created_at ? new Date(camp.created_at).toLocaleString('uk-UA') : '—'}
                      </span>
                    </div>

                    {camp.error_message && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                        {camp.error_message}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingTemplate({
                  localId: `loc-tpl-${generateUuid()}`,
                  name: '',
                  topic: 'Проєкти',
                  subject: '',
                  body: '',
                  is_html: true,
                  updated_at: new Date().toISOString(),
                })
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Створити шаблон</span>
            </button>
          </div>

          {templates.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Шаблонів листів поки немає. Синхронізуйтеся з WordPress або додайте шаблон локально.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {templates.map((tpl) => (
                <div
                  key={tpl.localId}
                  className="p-4 sm:p-5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-bold text-slate-900">{tpl.name}</div>
                    <div className="text-xs text-slate-600">Тема: {tpl.subject || '—'}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{tpl.topic || 'Загальний'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{tpl.is_html ? 'HTML' : 'Текст'}</span>
                      {tpl.dirty && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-semibold">очікує синхронізації</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingTemplate({ ...tpl })}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                    aria-label={`Редагувати шаблон ${tpl.name}`}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editingTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveTemplateForm}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Налаштування шаблону листа</h3>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Назва шаблону *</span>
                <input
                  type="text"
                  required
                  value={editingTemplate.name}
                  onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Тема листа *</span>
                <input
                  type="text"
                  required
                  value={editingTemplate.subject}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, subject: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Текст / HTML листа</span>
                <textarea
                  rows={6}
                  value={editingTemplate.body}
                  onChange={(e) => setEditingTemplate({ ...editingTemplate, body: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingTemplate.is_html}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, is_html: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <span>Надсилати як HTML-лист</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 cursor-pointer min-h-[44px]"
              >
                Скасувати
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px]"
              >
                Зберегти локально
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
