import { useMemo, useState, type FormEvent } from 'react';
import { Bot, Check, ChevronDown, ChevronUp, Circle, Plus, RefreshCw, Search, ShieldCheck, ShieldX, Trash2, WifiOff } from 'lucide-react';
import type { CloudAgentSite, CloudAgentTaskItem, CloudAgentTaskLog, ProjectItem, TaskItem, TaskPriority, TaskStatus, WpCredentials } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';
import { fetchCloudAgentTaskLog, resolveCloudAgentApproval } from '../../lib/wpClient';

interface TasksSectionProps {
  tasks: TaskItem[];
  projects: ProjectItem[];
  onSaveTask: (task: TaskItem) => void;
  cloudAgentTasks: CloudAgentTaskItem[];
  cloudAgentSites: CloudAgentSite[];
  credentials: WpCredentials | null;
  isOnline: boolean;
  onSaveCloudAgentTask: (task: CloudAgentTaskItem) => void;
}

export function TasksSection({ tasks, projects, onSaveTask, cloudAgentTasks, cloudAgentSites, credentials, isOnline, onSaveCloudAgentTask }: TasksSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState<number>(0);
  const [expandedUuid, setExpandedUuid] = useState<string | null>(null);
  const [draft, setDraft] = useState<TaskItem | null>(null);

  const [cloudNote, setCloudNote] = useState('');
  const [cloudSiteId, setCloudSiteId] = useState('main');
  const [openLogId, setOpenLogId] = useState<string | null>(null);
  const [taskLogs, setTaskLogs] = useState<Record<string, CloudAgentTaskLog>>({});
  const [loadingLogId, setLoadingLogId] = useState<string | null>(null);
  const [logErrors, setLogErrors] = useState<Record<string, string>>({});
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const addCloudNote = (event: FormEvent) => {
    event.preventDefault();
    const prompt = cloudNote.trim();
    if (!prompt) return;
    const site = cloudAgentSites.find((item) => item.site_id === cloudSiteId);
    const id = generateUuid();
    onSaveCloudAgentTask({
      localId: id,
      clientUuid: id,
      prompt,
      siteId: cloudSiteId,
      siteLabel: site?.label || 'Основний сайт',
      status: 'draft',
      result: '',
      error: '',
      attempts: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setCloudNote('');
  };

  const activateCloudNote = (task: CloudAgentTaskItem, active: boolean) => {
    if (task.serverId) return;
    onSaveCloudAgentTask({
      ...task,
      status: active ? 'queued_offline' : 'draft',
      error: '',
      updatedAt: new Date().toISOString(),
    });
  };

  const loadTaskLog = async (task: CloudAgentTaskItem) => {
    if (!task.serverId || !credentials || !isOnline) return;
    setLoadingLogId(task.localId);
    setLogErrors((prev) => ({ ...prev, [task.localId]: '' }));
    try {
      const log = await fetchCloudAgentTaskLog(credentials, task.serverId);
      setTaskLogs((prev) => ({ ...prev, [task.localId]: log }));
    } catch (err) {
      setLogErrors((prev) => ({
        ...prev,
        [task.localId]: err instanceof Error ? err.message : 'Не вдалося завантажити кроки.',
      }));
    } finally {
      setLoadingLogId(null);
    }
  };

  const toggleCloudLog = (task: CloudAgentTaskItem) => {
    if (openLogId === task.localId) {
      setOpenLogId(null);
      return;
    }
    setOpenLogId(task.localId);
    if (task.serverId && credentials && isOnline) {
      void loadTaskLog(task);
    }
  };

  const handleApproval = async (task: CloudAgentTaskItem, approve: boolean) => {
    if (!task.serverId || !credentials || !isOnline || approvingId) return;
    setApprovingId(task.localId);
    setLogErrors((prev) => ({ ...prev, [task.localId]: '' }));
    try {
      await resolveCloudAgentApproval(credentials, task.serverId, approve);
      onSaveCloudAgentTask({
        ...task,
        status: approve ? 'processing' : 'rejected',
        progressNote: approve ? 'Підтверджено користувачем, продовжую виконання…' : 'Відхилено користувачем',
        pendingApproval: null,
        updatedAt: new Date().toISOString(),
      });
      if (openLogId === task.localId) {
        void loadTaskLog(task);
      }
    } catch (err) {
      setLogErrors((prev) => ({
        ...prev,
        [task.localId]: err instanceof Error ? err.message : 'Помилка підтвердження.',
      }));
    } finally {
      setApprovingId(null);
    }
  };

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
      if (t.deleted_at) return false;
      if (statusFilter === 'open' && t.status === 'completed') return false;
      if (statusFilter === 'completed' && t.status !== 'completed') return false;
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

  const toggleAccordion = (task: TaskItem) => {
    if (expandedUuid === task.uuid) {
      setExpandedUuid(null);
      setDraft(null);
    } else {
      setExpandedUuid(task.uuid);
      setDraft({ ...task });
    }
  };

  const handleSaveTaskForm = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.title.trim()) return;
    onSaveTask({
      ...draft,
      title: draft.title.trim(),
      completed_at:
        draft.status === 'completed' ? draft.completed_at || new Date().toISOString() : '',
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setExpandedUuid(null);
    setDraft(null);
  };

  const handleSoftDelete = (task: TaskItem) => {
    onSaveTask({
      ...task,
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setExpandedUuid(null);
    setDraft(null);
  };

  return (
    <div className="space-y-4">
      {/* UA Cloud Agent AI — notes become server tasks only when activated */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white"><Bot className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">UA Cloud Agent AI</h3>
              <p className="text-xs text-slate-500">Автономне виконання на сервері. Увімкни прапорець, щоб запустити.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${isOnline ? 'text-emerald-700' : 'text-amber-700'}`}>
            <Circle className="h-2.5 w-2.5 fill-current" />{isOnline ? 'Онлайн' : 'Офлайн'}
          </span>
        </div>
        <form onSubmit={addCloudNote} className="space-y-2.5">
          <textarea value={cloudNote} onChange={(event) => setCloudNote(event.target.value)} rows={3} placeholder="Запиши ідею або завдання для UA Cloud Agent AI…" className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none" />
          <div className="flex flex-col gap-2 sm:flex-row">
            <select value={cloudSiteId} onChange={(event) => setCloudSiteId(event.target.value)} aria-label="Сайт для AI-завдання" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm">
              {(cloudAgentSites.length ? cloudAgentSites : [{ site_id: 'main', label: 'Основний сайт', url: '', main: true, connected: true }]).map((site) => <option key={site.site_id} value={site.site_id}>{site.label}</option>)}
            </select>
            <button type="submit" disabled={!cloudNote.trim()} className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"><Plus className="h-4 w-4" />Зберегти примітку</button>
          </div>
        </form>
        {cloudAgentTasks.length > 0 ? (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {[...cloudAgentTasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((task) => {
              const active = task.status !== 'draft';
              const statusText: Record<CloudAgentTaskItem['status'], string> = { draft: 'Особиста примітка', queued_offline: 'Очікує інтернету', submitting: 'Відправлення…', pending: 'У серверній черзі', processing: 'Виконується', awaiting_approval: 'Потрібне підтвердження', completed: 'Завершено', failed: 'Помилка', rejected: 'Відхилено' };
              const dotClass = task.status === 'completed' ? 'bg-emerald-500' : task.status === 'failed' || task.status === 'rejected' ? 'bg-rose-500' : task.status === 'processing' ? 'bg-blue-500 animate-pulse' : task.status === 'awaiting_approval' ? 'bg-amber-500' : active ? 'bg-amber-500' : 'bg-slate-300';
              const isLogOpen = openLogId === task.localId;
              const detailedLog = taskLogs[task.localId];
              const canViewLog = Boolean(task.serverId || task.result);
              return (
                <article key={task.localId} className="space-y-2 p-3.5">
                  <div className="flex items-start gap-3">
                    <label className="mt-0.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 cursor-pointer" title="Активувати серверне завдання">
                      <input type="checkbox" checked={active} disabled={Boolean(task.serverId) || task.status === 'submitting'} onChange={(event) => activateCloudNote(task, event.target.checked)} className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600" />
                    </label>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm font-semibold text-slate-900">{task.prompt}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>{task.siteLabel || task.siteId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700"><span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} />{statusText[task.status]}</span>
                        {task.serverId ? <span className="font-mono">#{task.serverId}</span> : null}
                        {task.provider ? <span className="font-mono text-[11px] text-slate-400">{task.provider}</span> : null}
                        {task.totalTokens ? <span className="font-mono text-[11px] text-slate-400">{task.totalTokens} tok</span> : null}
                      </div>
                      {task.progressNote ? (
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">{task.progressNote}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {task.status === 'failed' && !task.serverId ? (
                        <button type="button" onClick={() => activateCloudNote(task, true)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"><RefreshCw className="h-3.5 w-3.5" />Повторити</button>
                      ) : null}
                      {canViewLog ? (
                        <button
                          type="button"
                          onClick={() => toggleCloudLog(task)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <span>{isLogOpen ? 'Сховати' : 'Переглянути'}</span>
                          {isLogOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Inline Approval Controls when server waits for confirmation */}
                  {task.status === 'awaiting_approval' && task.pendingApproval ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3 space-y-2">
                      <div className="text-xs font-semibold text-amber-900">
                        Очікує підтвердження: <span className="font-mono">{task.pendingApproval.action_label || task.pendingApproval.action}</span>
                      </div>
                      <pre className="max-h-24 overflow-auto rounded-lg bg-white/80 p-2 text-[11px] text-slate-700">
                        {JSON.stringify(task.pendingApproval.params, null, 2)}
                      </pre>
                      {isOnline && credentials ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={approvingId === task.localId}
                            onClick={() => void handleApproval(task, true)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />Підтвердити
                          </button>
                          <button
                            type="button"
                            disabled={approvingId === task.localId}
                            onClick={() => void handleApproval(task, false)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldX className="h-3.5 w-3.5" />Відхилити
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-amber-800">Підключіться до інтернету, щоб підтвердити або відхилити дію.</p>
                      )}
                    </div>
                  ) : null}

                  {task.error ? <p className="break-words rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{task.error}</p> : null}

                  {isLogOpen ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <div className="flex flex-wrap items-center gap-2 font-mono">
                          <span>Повний запит та кроки</span>
                          {detailedLog?.model ? <span>· {detailedLog.provider}/{detailedLog.model}</span> : null}
                          {detailedLog ? <span>· OK:{detailedLog.tool_ok} Err:{detailedLog.tool_failed}</span> : null}
                        </div>
                        {task.serverId && isOnline && credentials ? (
                          <button
                            type="button"
                            onClick={() => void loadTaskLog(task)}
                            disabled={loadingLogId === task.localId}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            <RefreshCw className={`h-3 w-3 ${loadingLogId === task.localId ? 'animate-spin' : ''}`} />
                            Оновити лог
                          </button>
                        ) : null}
                      </div>

                      <p className="whitespace-pre-wrap break-words rounded-lg bg-white p-2.5 text-xs text-slate-800 border border-slate-200/80">
                        {task.prompt}
                      </p>

                      {logErrors[task.localId] ? (
                        <p className="text-xs text-rose-700">{logErrors[task.localId]}</p>
                      ) : null}

                      {detailedLog && detailedLog.backups.length > 0 ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700">
                          <div className="font-semibold text-slate-800 mb-1">Створені резервні копії ({detailedLog.backups.length}):</div>
                          <ul className="space-y-0.5 font-mono">
                            {detailedLog.backups.map((bk, idx) => (
                              <li key={idx} className="truncate">{bk.path || bk.backup_file}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {detailedLog && detailedLog.steps.length > 0 ? (
                        <div className="max-h-64 overflow-auto space-y-1.5">
                          {detailedLog.steps.map((step, idx) => (
                            <div key={idx} className="rounded-lg border border-slate-200 bg-white p-2 text-[11px]">
                              <div className="font-mono font-semibold text-slate-700 mb-0.5">
                                {step.kind === 'call' ? `Виклик: ${step.name || 'tool'}` : step.kind === 'result' ? 'Результат інструмента' : 'Агент'}
                              </div>
                              <pre className="overflow-x-auto whitespace-pre-wrap break-words text-slate-600">
                                {typeof step.data === 'string' ? step.data : JSON.stringify(step.data, null, 2)}
                              </pre>
                            </div>
                          ))}
                        </div>
                      ) : loadingLogId === task.localId ? (
                        <p className="text-xs text-slate-500">Завантаження кроків агента…</p>
                      ) : null}

                      {(detailedLog?.result || task.result) ? (
                        <div className="rounded-lg border border-emerald-200 bg-white p-2.5">
                          <div className="text-[11px] font-semibold text-emerald-800 mb-1">Підсумковий звіт:</div>
                          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700">
                            {detailedLog?.result || task.result}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">Поки немає приміток або AI-завдань.</p>}
        {!credentials ? <p className="text-xs text-amber-700">Підключи WordPress у налаштуваннях додатка, щоб відправляти примітки на сервер.</p> : null}
        {!isOnline ? <p className="flex items-center gap-1.5 text-xs text-amber-700"><WifiOff className="h-3.5 w-3.5" />Примітки зберігаються на цьому пристрої. Активовані завдання відправляться, коли інтернет повернеться.</p> : null}
      </section>

      {/* Quick add task */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Нове завдання (працює й без інтернету)…"
          aria-label="Нове завдання"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[46px]"
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={quickProjectId}
            onChange={(e) => setQuickProjectId(Number(e.target.value))}
            aria-label="Проєкт для завдання"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-700 min-h-[44px]"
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
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Додати завдання</span>
          </button>
        </div>
      </form>

      {/* Filter & Search */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div
          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 self-start"
          role="tablist"
        >
          {(
            [
              { id: 'all', label: 'Усі' },
              { id: 'open', label: 'Активні' },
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

        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Пошук завдань…"
            aria-label="Пошук завдань"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-base sm:text-sm min-h-[44px]"
          />
        </div>
      </div>

      {/* Tasks Accordion List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Завдань за вибраними умовами немає.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {filtered.map((task) => {
            const done = task.status === 'completed';
            const isOpen = expandedUuid === task.uuid && draft !== null;
            return (
              <div key={task.uuid}>
                <div className="flex items-start gap-2.5 px-3.5 py-3.5">
                  <button
                    type="button"
                    onClick={() => cycleTaskStatus(task)}
                    aria-label="Змінити статус завдання"
                    className={`mt-0.5 flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                      done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : task.status === 'in_progress'
                          ? 'border-amber-500 bg-amber-50 text-amber-700'
                          : 'border-slate-300 bg-white text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleAccordion(task)}
                    aria-expanded={isOpen}
                    className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 min-h-[44px] cursor-pointer"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div
                        className={`text-sm font-bold ${
                          done ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span>{projectNames.get(task.project_id) || 'Загальне'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {task.status === 'completed'
                            ? 'Виконано'
                            : task.status === 'in_progress'
                              ? 'В роботі'
                              : 'Очікує'}
                        </span>
                        {task.due_date && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{task.due_date.slice(0, 10)}</span>
                          </>
                        )}
                        {task.dirty && (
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

                {isOpen && draft && (
                  <form
                    onSubmit={handleSaveTaskForm}
                    className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-3.5"
                  >
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Назва завдання *</span>
                      <input
                        type="text"
                        required
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm min-h-[44px]"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Проєкт</span>
                        <select
                          value={draft.project_id}
                          onChange={(e) =>
                            setDraft({ ...draft, project_id: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm min-h-[44px]"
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
                          value={draft.status}
                          onChange={(e) =>
                            setDraft({ ...draft, status: e.target.value as TaskStatus })
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm min-h-[44px]"
                        >
                          <option value="pending">Очікує</option>
                          <option value="in_progress">В роботі</option>
                          <option value="completed">Виконано</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">Пріоритет</span>
                        <select
                          value={draft.priority}
                          onChange={(e) =>
                            setDraft({ ...draft, priority: e.target.value as TaskPriority })
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm min-h-[44px]"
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
                          value={draft.due_date ? draft.due_date.slice(0, 10) : ''}
                          onChange={(e) => setDraft({ ...draft, due_date: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm min-h-[44px]"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">Нотатки</span>
                      <textarea
                        rows={2}
                        value={draft.notes}
                        onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </label>

                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleSoftDelete(task)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer min-h-[44px]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Видалити</span>
                      </button>

                      <div className="flex flex-col-reverse sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedUuid(null);
                            setDraft(null);
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 cursor-pointer min-h-[44px]"
                        >
                          Згорнути
                        </button>
                        <button
                          type="submit"
                          className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px]"
                        >
                          Зберегти зміни
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
