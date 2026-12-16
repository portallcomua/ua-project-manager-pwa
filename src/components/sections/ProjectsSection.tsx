import { useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Plus, Search } from 'lucide-react';
import type { ProjectItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface ProjectsSectionProps {
  projects: ProjectItem[];
  onSaveProject: (project: ProjectItem) => void;
}

const EMPTY_PROJECT: Omit<ProjectItem, 'localId' | 'updated_at'> = {
  project_key: '',
  name: '',
  description: '',
  project_type: 'plugin',
  status: 'active',
  version: '1.0.0',
  website_url: '',
  site_page_url: '',
  github_url: '',
  wporg_url: '',
  price: '',
  support_email: '',
  all_projects_url: '',
  show_all_projects_link: true,
  project_banner_html: '',
  project_banner_visible: true,
};

export function ProjectsSection({ projects, onSaveProject }: ProjectsSectionProps) {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [draft, setDraft] = useState<ProjectItem | null>(null);
  const [savedBannerId, setSavedBannerId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) =>
      [p.name, p.project_key, p.description, p.website_url, p.site_page_url, p.github_url]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [projects, search]);

  const toggleProjectAccordion = (item: ProjectItem) => {
    setSavedBannerId(null);
    setCreatingNew(false);
    if (expandedId === item.localId) {
      setExpandedId(null);
      setDraft(null);
    } else {
      setExpandedId(item.localId);
      setDraft({ ...item });
    }
  };

  const toggleCreateNew = () => {
    setSavedBannerId(null);
    if (creatingNew) {
      setCreatingNew(false);
      setDraft(null);
    } else {
      setExpandedId(null);
      setCreatingNew(true);
      setDraft({
        ...EMPTY_PROJECT,
        localId: `loc-proj-${generateUuid()}`,
        updated_at: new Date().toISOString(),
      });
    }
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.name.trim()) return;

    const cleanName = draft.name.trim();
    const saved: ProjectItem = {
      ...draft,
      name: cleanName,
      project_key:
        draft.project_key.trim() ||
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      updated_at: new Date().toISOString(),
      dirty: true,
    };

    onSaveProject(saved);
    setCreatingNew(false);
    setExpandedId(saved.localId);
    setDraft(saved);
    setSavedBannerId(saved.localId);
  };

  const renderProjectForm = (itemDraft: ProjectItem, isNewForm: boolean) => (
    <form onSubmit={handleSave} className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-5">
      {/* Group 1: Головне */}
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Головне
        </div>

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Назва проєкту *</span>
            <input
              type="text"
              required
              value={itemDraft.name}
              onChange={(e) => setDraft({ ...itemDraft, name: e.target.value })}
              placeholder="Наприклад: Voice Add WooCommerce Pro"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Статус</span>
              <select
                value={itemDraft.status}
                onChange={(e) =>
                  setDraft({ ...itemDraft, status: e.target.value as ProjectItem['status'] })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
              >
                <option value="active">Активний</option>
                <option value="paused">На паузі</option>
                <option value="archived">Архів</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Версія</span>
              <input
                type="text"
                value={itemDraft.version}
                onChange={(e) => setDraft({ ...itemDraft, version: e.target.value })}
                placeholder="1.0.0"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Тип</span>
              <select
                value={itemDraft.project_type}
                onChange={(e) =>
                  setDraft({
                    ...itemDraft,
                    project_type: e.target.value as ProjectItem['project_type'],
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
              >
                <option value="plugin">Плагін</option>
                <option value="service">Сервіс</option>
                <option value="app">Додаток</option>
                <option value="theme">Тема</option>
                <option value="other">Інше</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Ціна</span>
              <input
                type="text"
                value={itemDraft.price}
                onChange={(e) => setDraft({ ...itemDraft, price: e.target.value })}
                placeholder="990 грн / $24"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Ключ / Slug</span>
            <input
              type="text"
              value={itemDraft.project_key}
              onChange={(e) => setDraft({ ...itemDraft, project_key: e.target.value })}
              placeholder="my-plugin-pro"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Сайт проєкту (URL)</span>
            <input
              type="url"
              value={itemDraft.website_url}
              onChange={(e) => setDraft({ ...itemDraft, website_url: e.target.value })}
              placeholder="https://uaserver.pp.ua/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Сторінка на сайті (URL)</span>
              {itemDraft.site_page_url && (
                <a
                  href={itemDraft.site_page_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  <span>Відкрити</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              type="url"
              value={itemDraft.site_page_url}
              onChange={(e) => setDraft({ ...itemDraft, site_page_url: e.target.value })}
              placeholder="https://uaserver.pp.ua/product/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">GitHub (репозиторій або URL)</span>
              {itemDraft.github_url && (
                <a
                  href={
                    itemDraft.github_url.startsWith('http')
                      ? itemDraft.github_url
                      : `https://github.com/${itemDraft.github_url.replace(/^\/+/, '')}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  <span>Відкрити</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              type="text"
              value={itemDraft.github_url}
              onChange={(e) => setDraft({ ...itemDraft, github_url: e.target.value })}
              placeholder="portallcomua/ua-project-manager або https://github.com/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Сторінка на WordPress.org</span>
            <input
              type="url"
              value={itemDraft.wporg_url}
              onChange={(e) => setDraft({ ...itemDraft, wporg_url: e.target.value })}
              placeholder="https://wordpress.org/plugins/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Email підтримки</span>
            <input
              type="email"
              value={itemDraft.support_email}
              onChange={(e) => setDraft({ ...itemDraft, support_email: e.target.value })}
              placeholder="support@uaserver.pp.ua"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Короткий опис</span>
            <textarea
              rows={3}
              value={itemDraft.description}
              onChange={(e) => setDraft({ ...itemDraft, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Group 2: Відображення проєкту та реклама */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Відображення проєкту та реклама
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            URL сторінки «Усі проєкти»
          </span>
          <input
            type="url"
            value={itemDraft.all_projects_url}
            onChange={(e) => setDraft({ ...itemDraft, all_projects_url: e.target.value })}
            placeholder="https://uaserver.pp.ua/projects"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </label>

        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
          <input
            type="checkbox"
            checked={itemDraft.show_all_projects_link}
            onChange={(e) =>
              setDraft({ ...itemDraft, show_all_projects_link: e.target.checked })
            }
            className="h-5 w-5 rounded border-slate-300 text-blue-700"
          />
          <span>Показувати кнопку «Усі проєкти»</span>
        </label>

        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
          <input
            type="checkbox"
            checked={itemDraft.project_banner_visible}
            onChange={(e) =>
              setDraft({ ...itemDraft, project_banner_visible: e.target.checked })
            }
            className="h-5 w-5 rounded border-slate-300 text-blue-700"
          />
          <span>Показувати рекламний банер проєкту</span>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Текст / HTML банера проєкту
          </span>
          <textarea
            rows={3}
            value={itemDraft.project_banner_html}
            onChange={(e) => setDraft({ ...itemDraft, project_banner_html: e.target.value })}
            placeholder="Текст або HTML рекламного оголошення…"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </label>
      </div>

      {savedBannerId === itemDraft.localId && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          Збережено локально — дані оновляться на сайті автоматично.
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
          {isNewForm ? 'Створити проєкт' : 'Зберегти зміни'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-3">
      {/* Top toolbar: New project + Search */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={toggleCreateNew}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[46px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{creatingNew ? 'Скасувати новий проєкт' : 'Новий проєкт'}</span>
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
            placeholder="Пошук проєкту…"
            aria-label="Пошук проєкту"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[46px]"
          />
        </div>
      </div>

      {/* Inline New Project Accordion */}
      {creatingNew && draft && (
        <div className="overflow-hidden rounded-xl border border-blue-200 bg-white">
          <div className="px-4 py-3 text-sm font-bold text-slate-900">Новий проєкт</div>
          {renderProjectForm(draft, true)}
        </div>
      )}

      {/* Projects Accordion List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          {projects.length === 0
            ? 'Проєктів поки немає. Синхронізуйтесь із сайтом або натисніть «Новий проєкт».'
            : 'За пошуком проєктів не знайдено.'}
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
                  : 'Архів';

            return (
              <div key={item.localId}>
                <button
                  type="button"
                  onClick={() => toggleProjectAccordion(item)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 transition-colors cursor-pointer min-h-[56px]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-sm font-bold text-slate-900">
                        {item.name}
                      </span>
                      {item.website_url && (
                        <ExternalLink
                          className="h-3.5 w-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono">v{item.version || '1.0.0'}</span>
                      <span aria-hidden="true">·</span>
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
                      {item.price && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-medium text-slate-700">{item.price}</span>
                        </>
                      )}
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

                {isOpen && draft && renderProjectForm(draft, false)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
