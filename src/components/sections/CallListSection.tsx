import { useMemo, useState } from 'react';
import { Check, Download, Plus, Search, Trash2 } from 'lucide-react';
import type { AdItem, CallRecordItem, ProjectItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface Props {
  callRecords: CallRecordItem[];
  projects: ProjectItem[];
  ads: AdItem[];
  onSave: (record: CallRecordItem) => void;
}

const EMPTY_RECORD = (): CallRecordItem => ({
  localId: `local-call-${generateUuid()}`,
  client_uuid: generateUuid(),
  revision: 0,
  domain: '',
  country: '',
  site_type: '',
  email: '',
  phone: '',
  viber: '',
  telegram: '',
  whatsapp: '',
  socials: '',
  comments: '',
  project_id: 0,
  advertiser_id: 0,
  call_status: 'not_called',
  done: false,
  last_call: '',
  next_call: '',
  reminder_date: '',
  updated_at: new Date().toISOString(),
  dirty: true,
});

const STATUS_LABELS: Record<CallRecordItem['call_status'], string> = {
  not_called: 'Не дзвонив',
  no_answer: 'Не відповів',
  talked: 'Поговорили',
  viber: 'Написав у Viber',
  messenger: 'Написав у месенджер',
  not_interested: 'Не цікаво',
  callback: 'Передзвонити',
  customer: 'Клієнт',
};

export function CallListSection({ callRecords, projects, ads, onSave }: Props) {
  const [editing, setEditing] = useState<CallRecordItem | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showDone, setShowDone] = useState(false);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayReminders = callRecords.filter((row) => !row.deleted_at && row.reminder_date === today);

  const advertisers = useMemo(() => {
    const seen = new Set<number>();
    return ads.filter((ad) => {
      if (!ad.advertiser_id || seen.has(ad.advertiser_id)) return false;
      seen.add(ad.advertiser_id);
      return true;
    });
  }, [ads]);

  const rows = useMemo(() => callRecords.filter((row) => {
    if (row.deleted_at) return false;
    if (!showDone && row.done) return false;
    if (statusFilter !== 'all' && row.call_status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [row.domain, row.email, row.phone, row.country, row.comments, row.viber]
      .some((value) => String(value ?? '').toLowerCase().includes(q));
  }), [callRecords, search, statusFilter, showDone]);

  const save = () => {
    if (!editing || !editing.domain.trim()) return;
    onSave({
      ...editing,
      domain: editing.domain.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, ''),
      revision: Math.max(1, editing.revision + 1),
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setEditing(null);
  };

  const exportCsv = () => {
    const headers = ['Домен','Країна','Вид діяльності','Email','Телефон','Viber','Telegram','WhatsApp','Соцмережі','Коментарі','Проєкт ID','Рекламодавець ID','Результат','Виконано','Наступний контакт'];
    const keys: Array<keyof CallRecordItem> = ['domain','country','site_type','email','phone','viber','telegram','whatsapp','socials','comments','project_id','advertiser_id','call_status','done','next_call','reminder_date'];
    const quote = (value: unknown) => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const content = '\uFEFF' + [headers, ...rows.map((row) => keys.map((key) => key === 'done' ? (row.done ? 'Так' : 'Ні') : row[key]))]
      .map((line) => line.map(quote).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'uapm-call-list.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {todayReminders.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-3">
          <h3 className="font-bold text-amber-950">Нагадування на сьогодні ({todayReminders.length})</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {todayReminders.map((row) => (
              <button key={row.client_uuid} type="button" onClick={() => { setShowDone(true); setSearch(''); setStatusFilter('all'); setEditing(row); }} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-950 underline">
                {row.domain} · {row.reminder_date}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setEditing(EMPTY_RECORD())} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-700 px-3 py-2 text-sm font-semibold text-white">
          <Plus className="h-4 w-4" /> Додати контакт
        </button>
        <button type="button" onClick={exportCsv} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
          <Download className="h-4 w-4" /> Експорт CSV
        </button>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          Показати виконані
        </label>
      </div>

      {editing && (
        <section className="rounded-xl border border-blue-200 bg-white p-3 space-y-3">
          <h3 className="font-bold text-slate-900">{editing.id ? 'Редагувати контакт' : 'Новий контакт'}</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {([
              ['domain','Домен'],['country','Країна'],['site_type','Вид діяльності'],['email','Email'],['phone','Телефон'],['viber','Viber'],['telegram','Telegram'],['whatsapp','WhatsApp'],['socials','Соцмережі'],
            ] as Array<[keyof CallRecordItem,string]>).map(([key,label]) => (
              <label key={key} className="text-xs font-medium text-slate-600">
                {label}
                <input value={String(editing[key] ?? '')} onChange={(e) => setEditing({ ...editing, [key]: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900" />
              </label>
            ))}
            <label className="text-xs font-medium text-slate-600">Проєкт
              <select value={editing.project_id} onChange={(e) => setEditing({ ...editing, project_id: Number(e.target.value) })} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
                <option value={0}>— не прив’язано —</option>
                {projects.map((project) => <option key={project.localId} value={project.id ?? 0}>{project.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Рекламодавець
              <select value={editing.advertiser_id} onChange={(e) => setEditing({ ...editing, advertiser_id: Number(e.target.value) })} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
                <option value={0}>— не прив’язано —</option>
                {advertisers.map((ad) => <option key={ad.advertiser_id} value={ad.advertiser_id}>{ad.advertiser_name}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Результат контакту
              <select value={editing.call_status} onChange={(e) => setEditing({ ...editing, call_status: e.target.value as CallRecordItem['call_status'] })} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm">
                {Object.entries(STATUS_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Нагадати
              <input type="date" value={editing.reminder_date || ''} onChange={(e) => setEditing({ ...editing, reminder_date: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </label>
            <label className="text-xs font-medium text-slate-600">Наступний контакт
              <input type="datetime-local" value={editing.next_call ? editing.next_call.slice(0,16) : ''} onChange={(e) => setEditing({ ...editing, next_call: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-600">Коментарі та історія розмов
            <textarea value={editing.comments} onChange={(e) => setEditing({ ...editing, comments: e.target.value })} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm" placeholder="Написав у Viber; поговорив з Оксаною; передзвонити…" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={!editing.domain.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-40"><Check className="h-4 w-4" /> Зберегти</button>
            <button type="button" onClick={() => setEditing(null)} className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm">Скасувати</button>
            <label className="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.done} onChange={(e) => setEditing({ ...editing, done: e.target.checked })} /> Виконано</label>
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-[190px] flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Пошук домену, email, телефону…" className="min-h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm" />
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
          <option value="all">Усі результати</option>
          {Object.entries(STATUS_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[850px] text-left text-xs">
          <thead className="bg-slate-100 text-slate-600"><tr>{['Проєкт','Домен','Країна','Email / телефон','Результат','Коментар','Виконано','Нагадати','Дії'].map((label) => <th key={label} className="px-3 py-2 font-semibold">{label}</th>)}</tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.client_uuid} className={row.done ? 'bg-emerald-50' : 'border-t border-slate-100'}>
                <td className="px-3 py-2">{projects.find((p) => p.id === row.project_id)?.name ?? '—'}</td>
                <td className="px-3 py-2 font-semibold">{row.domain}</td>
                <td className="px-3 py-2">{row.country || '—'}</td>
                <td className="px-3 py-2">{row.email}<br />{row.phone}</td>
                <td className="px-3 py-2">{STATUS_LABELS[row.call_status]}</td>
                <td className="max-w-48 truncate px-3 py-2">{row.comments || '—'}</td>
                <td className="px-3 py-2">{row.done ? 'Так' : 'Ні'}</td>
                <td className="px-3 py-2">{row.reminder_date || '—'}</td>
                <td className="px-3 py-2"><div className="flex gap-2"><button type="button" onClick={() => setEditing(row)} className="font-semibold text-blue-700">Змінити</button><button type="button" onClick={() => onSave({ ...row, done: !row.done, revision: row.revision + 1, updated_at: new Date().toISOString(), dirty: true })} className="font-semibold text-emerald-700">{row.done ? 'Повернути' : 'Виконано'}</button><button type="button" onClick={() => onSave({ ...row, deleted_at: new Date().toISOString(), revision: row.revision + 1, updated_at: new Date().toISOString(), dirty: true })} aria-label="Видалити" className="text-rose-700"><Trash2 className="h-4 w-4" /></button></div></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">Контактів поки немає. Додай запис або синхронізуй список із сайтом.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Зміни зберігаються локально та потраплять на сайт після відновлення інтернету й синхронізації.</p>
    </div>
  );
}
