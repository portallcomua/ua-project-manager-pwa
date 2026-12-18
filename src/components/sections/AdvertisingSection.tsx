import { useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Pause, Play, Plus, Search } from 'lucide-react';
import type { AdItem, ProjectItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface AdvertisingSectionProps {
  ads: AdItem[];
  projects: ProjectItem[];
  onSaveAd: (ad: AdItem) => void;
}

const EMPTY_AD: Omit<AdItem, 'localId' | 'updated_at'> = {
  advertiser_name: '',
  advertiser_email: '',
  advertiser_website: '',
  advertiser_phone: '',
  advertiser_viber: '',
  advertiser_telegram: '',
  project_ids: [],
  target_url: '',
  banner_image: '',
  banner_html: '',
  monthly_price: '0',
  currency: 'UAH',
  status: 'active',
  start_date: '',
  end_date: '',
};

export function AdvertisingSection({ ads, projects, onSaveAd }: AdvertisingSectionProps) {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [draft, setDraft] = useState<AdItem | null>(null);
  const [savedBannerId, setSavedBannerId] = useState<string | null>(null);

  const projectNames = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of projects) {
      if (p.id) m.set(p.id, p.name);
    }
    return m;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ads;
    return ads.filter((a) =>
      [a.advertiser_name, a.advertiser_email, a.advertiser_phone || '', a.advertiser_viber || '', a.advertiser_telegram || '', a.target_url, a.advertiser_website || '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [ads, search]);

  const toggleCreateNew = () => {
    setSavedBannerId(null);
    if (creatingNew) {
      setCreatingNew(false);
      setDraft(null);
    } else {
      setExpandedId(null);
      setCreatingNew(true);
      setDraft({
        ...EMPTY_AD,
        localId: `loc-ad-${generateUuid()}`,
        start_date: new Date().toISOString().slice(0, 10),
        updated_at: new Date().toISOString(),
      });
    }
  };

  const toggleAdAccordion = (item: AdItem) => {
    setSavedBannerId(null);
    setCreatingNew(false);
    if (expandedId === item.localId) {
      setExpandedId(null);
      setDraft(null);
    } else {
      setExpandedId(item.localId);
      setDraft({
        ...item,
        project_ids: Array.isArray(item.project_ids) ? [...item.project_ids] : [],
      });
    }
  };

  const toggleProjectId = (projectId: number) => {
    if (!draft || !projectId) return;
    const current = new Set(draft.project_ids ?? []);
    if (current.has(projectId)) {
      current.delete(projectId);
    } else {
      current.add(projectId);
    }
    setDraft({ ...draft, project_ids: Array.from(current) });
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.advertiser_name.trim()) return;
    const saved: AdItem = {
      ...draft,
      advertiser_name: draft.advertiser_name.trim(),
      advertiser_email: draft.advertiser_email.trim(),
      advertiser_website: (draft.advertiser_website ?? '').trim(),
      advertiser_phone: (draft.advertiser_phone ?? '').trim(),
      advertiser_viber: (draft.advertiser_viber ?? '').trim(),
      advertiser_telegram: (draft.advertiser_telegram ?? '').trim(),
      target_url: draft.target_url.trim(),
      banner_image: draft.banner_image.trim(),
      banner_html: draft.banner_html,
      monthly_price: draft.monthly_price.trim() || '0',
      currency: draft.currency.trim() || 'UAH',
      project_ids: Array.isArray(draft.project_ids) ? draft.project_ids : [],
      updated_at: new Date().toISOString(),
      dirty: true,
    };
    onSaveAd(saved);
    setCreatingNew(false);
    setExpandedId(saved.localId);
    setDraft(saved);
    setSavedBannerId(saved.localId);
  };

  const toggleQuickStatus = (item: AdItem) => {
    const nextStatus: AdItem['status'] = item.status === 'active' ? 'paused' : 'active';
    const updated: AdItem = {
      ...item,
      status: nextStatus,
      updated_at: new Date().toISOString(),
      dirty: true,
    };
    onSaveAd(updated);
    if (draft?.localId === item.localId) {
      setDraft(updated);
    }
  };

  const availableProjects = projects.filter((p) => Boolean(p.id));

  const renderForm = (itemDraft: AdItem, isNewForm: boolean) => (
    <form onSubmit={handleSave} className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-4">
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Рекламодавець та умови
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Назва рекламодавця *</span>
          <input
            type="text"
            required
            value={itemDraft.advertiser_name}
            onChange={(e) => setDraft({ ...itemDraft, advertiser_name: e.target.value })}
            placeholder="Наприклад: BookMarket / Видавництво"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Email рекламодавця</span>
            <input
              type="email"
              value={itemDraft.advertiser_email}
              onChange={(e) => setDraft({ ...itemDraft, advertiser_email: e.target.value })}
              placeholder="ads@example.com"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Сайт рекламодавця (URL)</span>
            <input
              type="url"
              value={itemDraft.advertiser_website ?? ''}
              onChange={(e) => setDraft({ ...itemDraft, advertiser_website: e.target.value })}
              placeholder="https://example.com"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Телефон рекламодавця</span>
            <input type="tel" value={itemDraft.advertiser_phone ?? ''} onChange={(e) => setDraft({ ...itemDraft, advertiser_phone: e.target.value })} placeholder="+380…" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 min-h-[44px]" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Viber</span>
            <input type="text" value={itemDraft.advertiser_viber ?? ''} onChange={(e) => setDraft({ ...itemDraft, advertiser_viber: e.target.value })} placeholder="Номер або посилання" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 min-h-[44px]" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Telegram</span>
            <input type="text" value={itemDraft.advertiser_telegram ?? ''} onChange={(e) => setDraft({ ...itemDraft, advertiser_telegram: e.target.value })} placeholder="@username або посилання" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 min-h-[44px]" />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Цільовий URL переходу (Target URL)</span>
          <input
            type="url"
            value={itemDraft.target_url}
            onChange={(e) => setDraft({ ...itemDraft, target_url: e.target.value })}
            placeholder="https://..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </label>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Ціна / міс</span>
            <input
              type="text"
              value={itemDraft.monthly_price}
              onChange={(e) => setDraft({ ...itemDraft, monthly_price: e.target.value })}
              placeholder="500"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Валюта</span>
            <select
              value={itemDraft.currency}
              onChange={(e) => setDraft({ ...itemDraft, currency: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            >
              <option value="UAH">UAH</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Статус</span>
            <select
              value={itemDraft.status}
              onChange={(e) =>
                setDraft({ ...itemDraft, status: e.target.value as AdItem['status'] })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            >
              <option value="active">Активний</option>
              <option value="paused">На паузі</option>
              <option value="expired">Завершено</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Початок</span>
            <input
              type="date"
              value={itemDraft.start_date ? itemDraft.start_date.slice(0, 10) : ''}
              onChange={(e) => setDraft({ ...itemDraft, start_date: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Завершення</span>
            <input
              type="date"
              value={itemDraft.end_date ? itemDraft.end_date.slice(0, 10) : ''}
              onChange={(e) => setDraft({ ...itemDraft, end_date: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 min-h-[44px]"
            />
          </label>
        </div>
      </div>

      {/* Optional Projects Binding (allowed even when empty or all booked) */}
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Проєкти розміщення (необов’язково)
          </span>
          <span className="text-[11px] text-slate-500">
            Можна залишити без прив’язки або обрати проєкти
          </span>
        </div>

        {availableProjects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {availableProjects.map((project) => {
              const pid = Number(project.id || 0);
              const checked = (itemDraft.project_ids ?? []).includes(pid);
              return (
                <label
                  key={project.localId}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 cursor-pointer min-h-[44px]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleProjectId(pid)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span className="truncate">{project.name}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Синхронізовані проєкти ще не завантажені — блок реклами все одно створиться офлайн і передасться на сервер.
          </p>
        )}
      </div>

      <div className="space-y-3 border-t border-slate-200 pt-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Креатив банера
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">URL зображення банера</span>
          <input
            type="url"
            value={itemDraft.banner_image}
            onChange={(e) => setDraft({ ...itemDraft, banner_image: e.target.value })}
            placeholder="https://.../banner.png"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Текст або HTML банера</span>
          <textarea
            rows={3}
            value={itemDraft.banner_html}
            onChange={(e) => setDraft({ ...itemDraft, banner_html: e.target.value })}
            placeholder="<a href='...'>Опис акції чи пропозиції</a>"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </label>
      </div>

      {savedBannerId === itemDraft.localId && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          Збережено локально — реклама відправиться на сайт при синхронізації.
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => {
            if (isNewForm) {
              setCreatingNew(false);
            } else {
              setExpandedId(null);
            }
            setDraft(null);
          }}
          className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[46px]"
        >
          Згорнути
        </button>

        <button
          type="submit"
          className="w-full sm:flex-1 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[46px]"
        >
          {isNewForm ? 'Створити рекламу' : 'Зберегти зміни'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={toggleCreateNew}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[46px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{creatingNew ? 'Скасувати' : 'Новий рекламодавець / блок'}</span>
        </button>

        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Пошук рекламодавця або URL…"
            aria-label="Пошук реклами"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[46px]"
          />
        </div>
      </div>

      {creatingNew && draft && (
        <div className="overflow-hidden rounded-xl border border-blue-200 bg-white">
          <div className="px-4 py-3 text-sm font-bold text-slate-900">
            Новий рекламний блок (офлайн / синхронізація)
          </div>
          {renderForm(draft, true)}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          {ads.length === 0
            ? 'Рекламних блоків поки немає. Натисніть «Новий рекламодавець / блок» навіть без інтернету.'
            : 'За пошуком рекламодавців не знайдено.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {filtered.map((item) => {
            const isOpen = expandedId === item.localId && draft !== null;
            const statusText =
              item.status === 'active'
                ? 'Активний'
                : item.status === 'paused'
                  ? 'На паузі'
                  : 'Завершено';
            const linkedProjects = (item.project_ids ?? [])
              .map((pid) => projectNames.get(pid) || `#${pid}`)
              .join(', ');

            return (
              <div key={item.localId}>
                <div className="flex items-center gap-2 px-3.5 py-3">
                  <button
                    type="button"
                    onClick={() => toggleQuickStatus(item)}
                    title={item.status === 'active' ? 'Поставити на паузу' : 'Активувати'}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border cursor-pointer ${
                      item.status === 'active'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {item.status === 'active' ? (
                      <Pause className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleAdAccordion(item)}
                    aria-expanded={isOpen}
                    className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 min-h-[44px] cursor-pointer"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {item.advertiser_name || 'Рекламодавець'}
                        </span>
                        {item.target_url && (
                          <ExternalLink
                            className="h-3.5 w-3.5 text-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span
                          className={
                            item.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : item.status === 'paused'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-500'
                          }
                        >
                          {statusText}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-medium text-slate-700">
                          {item.monthly_price || '0'} {item.currency || 'UAH'}
                        </span>
                        {linkedProjects ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[180px]">{linkedProjects}</span>
                          </>
                        ) : null}
                        {item.dirty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-semibold">очікує синхронізації</span>
                          </>
                        )}
                      </div>
                    </div>

                    {isOpen ? (
                      <ChevronUp className="h-5 w-5 text-slate-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {isOpen && draft && renderForm(draft, false)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
