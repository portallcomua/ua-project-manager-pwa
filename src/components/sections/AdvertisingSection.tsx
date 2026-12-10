import { useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Pencil, Plus, Search, X } from 'lucide-react';
import type { AdItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface AdvertisingSectionProps {
  ads: AdItem[];
  onSaveAd: (ad: AdItem) => void;
}

export function AdvertisingSection({ ads, onSaveAd }: AdvertisingSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdItem['status']>('all');
  const [editing, setEditing] = useState<AdItem | null>(null);
  const [isNew, setIsNew] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ads.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return [item.advertiser_name, item.advertiser_email, item.target_url]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [ads, search, statusFilter]);

  const openCreate = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextMonth = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    setIsNew(true);
    setEditing({
      localId: `loc-ad-${generateUuid()}`,
      advertiser_name: '',
      advertiser_email: '',
      target_url: '',
      banner_image: '',
      banner_html: '',
      monthly_price: '0',
      currency: 'UAH',
      status: 'active',
      start_date: today,
      end_date: nextMonth,
      updated_at: new Date().toISOString(),
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.advertiser_name.trim()) return;
    onSaveAd({
      ...editing,
      advertiser_name: editing.advertiser_name.trim(),
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Реклама</h1>
          <p className="mt-1 text-sm text-slate-500">
            Рекламодавці, рекламні блоки, тарифи та терміни розміщення.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Новий блок реклами</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
          role="tablist"
        >
          {(
            [
              { id: 'all', label: 'Усі' },
              { id: 'active', label: 'Активні' },
              { id: 'paused', label: 'Пауза' },
              { id: 'expired', label: 'Завершені' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium cursor-pointer min-h-[38px] ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Пошук рекламодавця..."
            aria-label="Пошук реклами"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Рекламних блоків поки немає. Можна створити новий блок офлайн або синхронізуватись із WordPress.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.localId}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 truncate">
                      {item.advertiser_name || 'Рекламний блок'}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {item.monthly_price || '0'} {item.currency}/міс
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.status === 'active'
                            ? 'text-emerald-700 font-semibold'
                            : item.status === 'paused'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-500'
                        }
                      >
                        {item.status === 'active'
                          ? 'Активний'
                          : item.status === 'paused'
                            ? 'На паузі'
                            : 'Завершений'}
                      </span>
                      {item.dirty && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-semibold">очікує синхронізації</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsNew(false);
                      setEditing({ ...item });
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                    aria-label="Редагувати рекламу"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {item.banner_image && (
                  <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                    <img
                      src={item.banner_image}
                      alt={item.advertiser_name}
                      referrerPolicy="no-referrer"
                      className="h-24 w-full object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 font-mono tabular-nums">
                <span>
                  {item.start_date || '—'} → {item.end_date || '—'}
                </span>
                {item.target_url && (
                  <a
                    href={item.target_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-sans font-medium text-blue-700 hover:underline"
                  >
                    <span>Перехід</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {isNew ? 'Новий рекламний блок' : 'Налаштування реклами'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Рекламодавець *</span>
                <input
                  type="text"
                  required
                  value={editing.advertiser_name}
                  onChange={(e) => setEditing({ ...editing, advertiser_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Email рекламодавця</span>
                <input
                  type="email"
                  value={editing.advertiser_email}
                  onChange={(e) => setEditing({ ...editing, advertiser_email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Цільове посилання</span>
                <input
                  type="url"
                  value={editing.target_url}
                  onChange={(e) => setEditing({ ...editing, target_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">URL зображення банера</span>
                <input
                  type="url"
                  value={editing.banner_image}
                  onChange={(e) => setEditing({ ...editing, banner_image: e.target.value })}
                  placeholder="https://.../banner.png"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Ціна за місяць</span>
                <input
                  type="number"
                  step="0.01"
                  value={editing.monthly_price}
                  onChange={(e) => setEditing({ ...editing, monthly_price: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Статус</span>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as AdItem['status'] })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="active">Активний</option>
                  <option value="paused">На паузі</option>
                  <option value="expired">Завершений</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Початок</span>
                <input
                  type="date"
                  value={editing.start_date}
                  onChange={(e) => setEditing({ ...editing, start_date: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Завершення</span>
                <input
                  type="date"
                  value={editing.end_date}
                  onChange={(e) => setEditing({ ...editing, end_date: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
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
