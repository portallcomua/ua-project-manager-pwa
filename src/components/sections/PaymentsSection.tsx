import { useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import type { PayBoxSettings, PaymentItem, ProjectItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface PaymentsSectionProps {
  payments: PaymentItem[];
  projects: ProjectItem[];
  payBoxSettings: PayBoxSettings;
  onSavePayment: (payment: PaymentItem) => void;
  onSaveSettings: (settings: PayBoxSettings) => void;
}

export function PaymentsSection({
  payments,
  projects,
  payBoxSettings,
  onSavePayment,
  onSaveSettings,
}: PaymentsSectionProps) {
  const [methodFilter, setMethodFilter] = useState<'all' | 'freemius' | 'konvert'>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<PaymentItem | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [draftSettings, setDraftSettings] = useState<PayBoxSettings>(payBoxSettings);

  const projectNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of projects) {
      if (p.id) map.set(p.id, p.name);
    }
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((item) => {
      if (methodFilter !== 'all' && item.method !== methodFilter) return false;
      if (!q) return true;
      return [
        item.customer_email,
        item.activation_target,
        item.project_name || projectNameById.get(item.project_id) || '',
        item.currency,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [payments, methodFilter, search, projectNameById]);

  const totals = useMemo(() => {
    const freemius = payments.filter((p) => p.method === 'freemius').length;
    const konvert = payments.filter((p) => p.method === 'konvert').length;
    const active = payments.filter((p) => p.activation_status === 'active').length;
    return { freemius, konvert, active };
  }, [payments]);

  const openCreate = () => {
    setIsNew(true);
    setEditing({
      localId: `loc-pay-${generateUuid()}`,
      project_id: projects[0]?.id ?? 0,
      method: 'freemius',
      customer_email: '',
      activation_target: '',
      activation_type: 'email',
      amount: '',
      received_amount: '',
      currency: payBoxSettings.default_currency || 'UAH',
      payment_status: 'paid',
      activation_status: 'active',
      environment: 'production',
      notes: '',
      updated_at: new Date().toISOString(),
    });
  };

  const handleSaveForm = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    onSavePayment({
      ...editing,
      customer_email: editing.customer_email.trim(),
      activation_target: editing.activation_target.trim() || editing.customer_email.trim(),
      received_amount: editing.received_amount || editing.amount,
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setEditing(null);
  };

  const toggleActivation = (item: PaymentItem, nextState: 'active' | 'revoked') => {
    onSavePayment({
      ...item,
      activation_status: nextState,
      payment_status: nextState === 'active' ? 'paid' : item.payment_status,
      updated_at: new Date().toISOString(),
      dirty: true,
    });
  };

  const handleSavePaySettings = (e: FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draftSettings,
      updated_at: new Date().toISOString(),
      dirty: true,
    });
    setShowSettings(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Оплати</h1>
          <p className="mt-1 text-sm text-slate-500">
            Основні дані по Freemius і Приват Конверт: клієнти, домени, суми та активації.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftSettings(payBoxSettings);
              setShowSettings(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px] whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Налаштування методів</span>
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Додати оплату</span>
          </button>
        </div>
      </div>

      {/* Quiet summary strip */}
      <div className="grid grid-cols-3 gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div>
          <div className="text-xs text-slate-500">Активних активацій</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {totals.active}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Freemius</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {totals.freemius}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Приват Конверт</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {totals.konvert}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Спосіб оплати"
        >
          {(
            [
              { id: 'all', label: 'Усі оплати' },
              { id: 'freemius', label: 'Freemius' },
              { id: 'konvert', label: 'Приват Конверт' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={methodFilter === tab.id}
              onClick={() => setMethodFilter(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer min-h-[38px] whitespace-nowrap ${
                methodFilter === tab.id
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
            placeholder="Пошук email або домену..."
            aria-label="Пошук оплат"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </div>
      </div>

      {/* Table / List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Оплат за вибраним фільтром поки немає. Після синхронізації з WordPress тут з’являться записи Freemius і Приват Конверт.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {filtered.map((item) => {
            const projName =
              item.project_name || projectNameById.get(item.project_id) || 'Загальна послуга';
            const methodLabel =
              item.method === 'freemius'
                ? 'Freemius'
                : item.method === 'konvert'
                  ? 'Приват Конверт'
                  : 'Інший метод';
            return (
              <div
                key={item.localId}
                className="p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    <span className="truncate">{item.customer_email || item.activation_target}</span>
                    {item.activation_target && item.activation_target !== item.customer_email && (
                      <span className="font-mono text-xs font-normal text-slate-500">
                        ({item.activation_target})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{methodLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{projName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {item.amount || '0'} {item.currency || 'UAH'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        item.activation_status === 'active'
                          ? 'text-emerald-700 font-semibold'
                          : item.activation_status === 'revoked'
                            ? 'text-rose-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                      }
                    >
                      {item.activation_status === 'active'
                        ? 'Активно'
                        : item.activation_status === 'revoked'
                          ? 'Відкликано'
                          : 'Очікує'}
                    </span>
                    {item.dirty && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-semibold">очікує синхронізації</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.activation_status !== 'active' ? (
                    <button
                      type="button"
                      onClick={() => toggleActivation(item, 'active')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer min-h-[40px]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Активувати</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleActivation(item, 'revoked')}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                    >
                      Відкликати
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsNew(false);
                      setEditing({ ...item });
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    aria-label="Редагувати оплату"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit/Create Payment Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {isNew ? 'Нова оплата / активація' : 'Редагування оплати'}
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
                <span className="text-xs font-semibold text-slate-700">Метод оплати</span>
                <select
                  value={editing.method}
                  onChange={(e) =>
                    setEditing({ ...editing, method: e.target.value as PaymentItem['method'] })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="freemius">Freemius</option>
                  <option value="konvert">Приват Конверт</option>
                  <option value="other">Інший</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Проєкт</span>
                <select
                  value={editing.project_id}
                  onChange={(e) => setEditing({ ...editing, project_id: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value={0}>Без прив’язки</option>
                  {projects.map((p) => (
                    <option key={p.localId} value={p.id || 0}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Email клієнта *</span>
                <input
                  type="email"
                  required
                  value={editing.customer_email}
                  onChange={(e) => setEditing({ ...editing, customer_email: e.target.value })}
                  placeholder="client@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Домен або email активації</span>
                <input
                  type="text"
                  value={editing.activation_target}
                  onChange={(e) => setEditing({ ...editing, activation_target: e.target.value })}
                  placeholder="example.com або client@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Сума</span>
                <input
                  type="text"
                  value={editing.amount}
                  onChange={(e) => setEditing({ ...editing, amount: e.target.value })}
                  placeholder="990"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm min-h-[44px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Валюта</span>
                <select
                  value={editing.currency}
                  onChange={(e) => setEditing({ ...editing, currency: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="UAH">UAH</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Стан активації</span>
                <select
                  value={editing.activation_status}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      activation_status: e.target.value as PaymentItem['activation_status'],
                      payment_status: e.target.value === 'active' ? 'paid' : 'pending',
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="active">Активно</option>
                  <option value="pending">Очікує підтвердження</option>
                  <option value="revoked">Відкликано</option>
                </select>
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

      {/* Payment Methods Settings Modal (clean, NO code examples/secrets) */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSavePaySettings}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Налаштування оплат Pay Box</h3>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Freemius</div>
                  <div className="text-xs text-slate-500">Автоматична активація PRO після оплати</div>
                </div>
                <input
                  type="checkbox"
                  checked={draftSettings.freemius_enabled}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, freemius_enabled: e.target.checked })
                  }
                  className="h-5 w-5 rounded border-slate-300 text-blue-700"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Приват Конверт</div>
                  <div className="text-xs text-slate-500">Прийом переказів у конверт із ручним або швидким підтвердженням</div>
                </div>
                <input
                  type="checkbox"
                  checked={draftSettings.konvert_enabled}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, konvert_enabled: e.target.checked })
                  }
                  className="h-5 w-5 rounded border-slate-300 text-blue-700"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Посилання на Конверт за замовчуванням</span>
                <input
                  type="url"
                  value={draftSettings.konvert_default_url}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, konvert_default_url: e.target.value })
                  }
                  placeholder="https://next.privat24.ua/..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Отримувач</span>
                  <input
                    type="text"
                    value={draftSettings.konvert_payee}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, konvert_payee: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Базова валюта</span>
                  <select
                    value={draftSettings.default_currency}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        default_currency: e.target.value as PayBoxSettings['default_currency'],
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                  >
                    <option value="UAH">UAH</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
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
