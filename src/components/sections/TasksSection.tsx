import { useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Search, X } from 'lucide-react';
import type { ProjectItem, TaskItem, TaskPriority, TaskStatus } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface TasksSectionProps {
  tasks: TaskItem[];
  projects: ProjectItem[];
  onSaveTask: (task: TaskItem) => void;
}

export function TasksSection({ tasks, projects, onSaveTask }: TasksSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [search, setSearch] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState<number>(0);
  const [editing, setEditing] = useState<TaskItem | null>(null);

  const projectNames = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of projects) {
      if (p.id) m.set(p.id, p.name);
    }
    return m;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return [t.title, t.description, t.notes, t.executor, projectNames.get(t.project_id) || '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [tasks, statusFilter, search, projectNames]);

  const handleQuickAdd = (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    onSaveTask({
      uuid: generateUuid(),
      project_id: quickProjectId,
      title,
      description: '',
      notes: '',
      executor: '',
      status: 'pending',
      priority: 'normal',
      due_date: '',
      completed_at: '',
      revision: 1,
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setQuickTitle('');
  };

  const cycleTaskStatus = (task: TaskItem) => {
    const nextStatus: TaskStatus =
      task.status === 'pending'
        ? 'in_progress'
        : task.status === 'in_progress'
          ? 'completed'
          : 'pending';
    onSaveTask({
      ...task,
      status: nextStatus,
      completed_at: nextStatus === 'completed' ? new Date().toISOString() : '',
      updated_at: new Date().toISOString(),
      dirty: true,
    });
  };

  const handleSaveModal = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    onSaveTask({
      ...editing,
      title: editing.title.trim(),
      completed_at: editing.status === 'completed' ? editing.completed_at || new Date().toISOString() : '',
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Задачі</h1>
          <p className="mt-1 text-sm text-slate-500">
            Пишіть і редагуйте задачі офлайн — при появі інтернету вони самі додадуться у плагін.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setEditing({
              uuid: generateUuid(),
              project_id: projects[0]?.id ?? 0,
              title: '',
              description: '',
              notes: '',
              executor: '',
              status: 'pending',
              priority: 'normal',
              due_date: '',
              completed_at: '',
              revision: 1,
              updated_at: new Date().toISOString(),
            })
          }
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Детальна задача</span>
        </button>
      </div>

      {/* Instant 1-line offline task capture */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Швидко додати задачу (працює і без інтернету)..."
          aria-label="Назва швидкої задачі"
          className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
        />
        <select
          value={quickProjectId}
          onChange={(e) => setQuickProjectId(Number(e.target.value))}
          aria-label="Проєкт для задачі"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 min-h-[44px] sm:w-52"
        >
          <option value={0}>Без проєкту</option>
          {projects.map((p) => (
            <option key={p.localId} value={p.id || 0}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Додати</span>
        </button>
      </form>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
          role="tablist"
        >
          {(
            [
              { id: 'all', label: 'Усі' },
              { id: 'pending', label: 'Очікують' },
              { id: 'in_progress', label: 'В роботі' },
              { id: 'completed', label: 'Виконані' },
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
            placeholder="Пошук задач..."
            aria-label="Пошук задач"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm min-h-[44px]"
          />
        </div>
      </div>

      {/* Tasks List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Задач за вибраними умовами немає.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {filtered.map((task) => {
            const done = task.status === 'completed';
            return (
              <div
                key={task.uuid}
                className="p-4 sm:p-5 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => cycleTaskStatus(task)}
                    aria-label="Змінити статус задачі"
                    className={`mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                      done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : task.status === 'in_progress'
                          ? 'border-amber-500 bg-amber-50 text-amber-700'
                          : 'border-slate-300 bg-white text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="min-w-0 space-y-1">
                    <div
                      className={`text-sm font-semibold ${
                        done ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{projectNames.get(task.project_id) || 'Загальна'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {task.status === 'completed'
                          ? 'Виконано'
                          : task.status === 'in_progress'
                            ? 'В роботі'
                            : 'Очікує'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Пріоритет:{' '}
                        {task.priority === 'urgent'
                          ? 'Терміново'
                          : task.priority === 'high'
                            ? 'Високий'
                            : task.priority === 'low'
                              ? 'Низький'
                              : 'Звичайний'}
                      </span>
                      {task.due_date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{task.due_date.slice(0, 10)}</span>
                        </>
                      )}
                      {task.dirty && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-semibold">офлайн-зміна</span>
                        </>
                      )}
                    </div>
                    {task.notes && (
                      <p className="text-xs text-slate-600 line-clamp-2">{task.notes}</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditing({ ...task })}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                  aria-label={`Редагувати ${task.title}`}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Редагування задачі</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Назва задачі *</span>
                <input
                  type="text"
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Проєкт</span>
                <select
                  value={editing.project_id}
                  onChange={(e) => setEditing({ ...editing, project_id: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value={0}>Без проєкту</option>
                  {projects.map((p) => (
                    <option key={p.localId} value={p.id || 0}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Статус</span>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as TaskStatus })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="pending">Очікує</option>
                  <option value="in_progress">В роботі</option>
                  <option value="completed">Виконано</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Пріоритет</span>
                <select
                  value={editing.priority}
                  onChange={(e) =>
                    setEditing({ ...editing, priority: e.target.value as TaskPriority })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="low">Низький</option>
                  <option value="normal">Звичайний</option>
                  <option value="high">Високий</option>
                  <option value="urgent">Терміново</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Термін (до)</span>
                <input
                  type="date"
                  value={editing.due_date ? editing.due_date.slice(0, 10) : ''}
                  onChange={(e) => setEditing({ ...editing, due_date: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Опис</span>
                <textarea
                  rows={2}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Нотатки</span>
                <textarea
                  rows={2}
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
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
