import { useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Pencil, Plus, Search, X } from 'lucide-react';
import type { ProjectItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface ProjectsSectionProps {
  projects: ProjectItem[];
  onSaveProject: (project: ProjectItem) => void;
}

const EMPTY_FORM: Omit<ProjectItem, 'localId' | 'updated_at'> = {
  project_key: '',
  name: '',
  description: '',
  project_type: 'plugin',
  status: 'active',
  version: '1.0.0',
  website_url: '',
  wporg_url: '',
  price: '',
  support_email: '',
};

export function ProjectsSection({ projects, onSaveProject }: ProjectsSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectItem['status']>('all');
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [isNew, setIsNew] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return [p.name, p.project_key, p.description, p.website_url].join(' ').toLowerCase().includes(q);
    });
  }, [projects, search, statusFilter]);

  const openCreate = () => {
    setIsNew(true);
    setEditing({
      ...EMPTY_FORM,
      localId: `loc-proj-${generateUuid()}`,
      updated_at: new Date().toISOString(),
    });
  };

  const openEdit = (item: ProjectItem) => {
    setIsNew(false);
    setEditing({ ...item });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    onSaveProject({
      ...editing,
      name: editing.name.trim(),
      project_key:
        editing.project_key.trim() ||
        editing.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Проєкти</h1>
          <p className="mt-1 text-sm text-slate-500">
            Основні дані проєктів, версії, статуси та посилання без зайвих кодів.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Новий проєкт</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Статус проєкту"
        >
          {(
            [
              { id: 'all', label: 'Усі' },
              { id: 'active', label: 'Активні' },
              { id: 'paused', label: 'На паузі' },
              { id: 'archived', label: 'Архів' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer min-h-[38px] whitespace-nowrap ${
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
            placeholder="Пошук проєкту..."
            aria-label="Пошук проєкту"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">
            {projects.length === 0
              ? 'Список проєктів порожній. Синхронізуйтесь із WordPress або створіть проєкт офлайн.'
              : 'За вашим фільтром проєктів не знайдено.'}
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Створити перший проєкт</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.localId}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 truncate">{item.name}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-mono tabular-nums">
                      <span>{item.project_key || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>v{item.version || '1.0.0'}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.status === 'active'
                            ? 'text-emerald-700 font-sans font-medium'
                            : item.status === 'paused'
                              ? 'text-amber-700 font-sans font-medium'
                              : 'text-slate-500 font-sans'
                        }
                      >
                        {item.status === 'active'
                          ? 'Активний'
                          : item.status === 'paused'
                            ? 'На паузі'
                            : 'Архів'}
                      </span>
                      {item.dirty && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-sans font-semibold">
                            очікує синхронізації
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer shrink-0"
                    aria-label={`Редагувати ${item.name}`}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {item.description && (
                  <p className="text-sm leading-relaxed text-slate-600 line-clamp-3">
                    {item.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-3">
                  {item.price && <span className="font-mono font-semibold text-slate-900">{item.price}</span>}
                  {item.support_email && <span className="truncate max-w-[180px]">{item.support_email}</span>}
                </div>
                {item.website_url && (
                  <a
                    href={item.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    <span>Сторінка</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal / Sheet Editor */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <h3 id="project-modal-title" className="text-lg font-bold text-slate-900">
                {isNew ? 'Новий проєкт' : `Налаштування: ${editing.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Закрити форму проєкту"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Назва проєкту *</span>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Slug / Ключ</span>
                <input
                  type="text"
                  value={editing.project_key}
                  onChange={(e) => setEditing({ ...editing, project_key: e.target.value })}
                  placeholder="voice-add-woocommerce-pro"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Версія</span>
                <input
                  type="text"
                  value={editing.version}
                  onChange={(e) => setEditing({ ...editing, version: e.target.value })}
                  placeholder="1.0.0"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Тип</span>
                <select
                  value={editing.project_type}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      project_type: e.target.value as ProjectItem['project_type'],
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                >
                  <option value="plugin">WordPress-плагін</option>
                  <option value="service">Сервіс / SaaS</option>
                  <option value="app">Додаток</option>
                  <option value="theme">Тема</option>
                  <option value="other">Інше</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Статус</span>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as ProjectItem['status'] })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                >
                  <option value="active">Активний</option>
                  <option value="paused">На паузі</option>
                  <option value="archived">Архів</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Ціна (коротко)</span>
                <input
                  type="text"
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: e.target.value })}
                  placeholder="990 грн або $24"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Email підтримки</span>
                <input
                  type="email"
                  value={editing.support_email}
                  onChange={(e) => setEditing({ ...editing, support_email: e.target.value })}
                  placeholder="support@uaserver.pp.ua"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">URL сторінки проєкту</span>
                <input
                  type="url"
                  value={editing.website_url}
                  onChange={(e) => setEditing({ ...editing, website_url: e.target.value })}
                  placeholder="https://uaserver.pp.ua/..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">URL WordPress.org</span>
                <input
                  type="url"
                  value={editing.wporg_url}
                  onChange={(e) => setEditing({ ...editing, wporg_url: e.target.value })}
                  placeholder="https://wordpress.org/plugins/..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Короткий опис</span>
                <textarea
                  rows={3}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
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
