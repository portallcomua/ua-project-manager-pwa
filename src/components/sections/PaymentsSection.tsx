import { useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Search } from 'lucide-react';
import type { PayBoxServiceItem, PaymentItem, ProjectItem } from '../../types/uapm';
import { generateUuid } from '../../lib/storage';

interface PaymentsSectionProps {
  services: PayBoxServiceItem[];
  payments: PaymentItem[];
  projects: ProjectItem[];
  onSaveService: (service: PayBoxServiceItem) => void;
  onSavePayment: (payment: PaymentItem) => void;
}

const EMPTY_SERVICE: Omit<PayBoxServiceItem, 'localId' | 'updated_at'> = {
  slug: '',
  name: '',
  enabled: true,
  price: '0',
  currency: 'USD',
  term_days: '365',
  description: '',
  freemius_enabled: true,
  freemius_product_id: '',
  freemius_plan_id: '',
  whitelist_emails: '',
  whitelist_domains: '',
};

export function PaymentsSection({
  services,
  payments,
  projects,
  onSaveService,
  onSavePayment,
}: PaymentsSectionProps) {
  const [search, setSearch] = useState('');
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);
  const [creatingService, setCreatingService] = useState(false);
  const [draft, setDraft] = useState<PayBoxServiceItem | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [showLicenses, setShowLicenses] = useState(true);

  const projectNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of projects) {
      if (p.id) map.set(p.id, p.name);
    }
    return map;
  }, [projects]);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) =>
      [s.name, s.slug, s.description, s.whitelist_emails, s.whitelist_domains]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [services, search]);

  // Filter out Приват Конверт completely — keep Freemius / standard PayBox licenses only
  const freemiusPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments
      .filter((p) => p.method !== 'konvert')
      .filter((p) => {
        if (!q) return true;
        return [
          p.customer_email,
          p.activation_target,
          p.project_name || projectNameById.get(p.project_id) || '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [payments, search, projectNameById]);

  const toggleServiceAccordion = (svc: PayBoxServiceItem) => {
    setSavedId(null);
    setCreatingService(false);
    if (expandedServiceId === svc.localId) {
      setExpandedServiceId(null);
      setDraft(null);
    } else {
      setExpandedServiceId(svc.localId);
      setDraft({ ...svc });
    }
  };

  const toggleCreateService = () => {
    setSavedId(null);
    if (creatingService) {
      setCreatingService(false);
      setDraft(null);
    } else {
      setExpandedServiceId(null);
      setCreatingService(true);
      setDraft({
        ...EMPTY_SERVICE,
        localId: `loc-svc-${generateUuid()}`,
        updated_at: new Date().toISOString(),
      });
    }
  };

  const handleSaveServiceForm = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.name.trim()) return;
    const cleanName = draft.name.trim();
    const saved: PayBoxServiceItem = {
      ...draft,
      name: cleanName,
      slug:
        draft.slug.trim() ||
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      updated_at: new Date().toISOString(),
      dirty: true,
    };
    onSaveService(saved);
    setCreatingService(false);
    setExpandedServiceId(saved.localId);
    setDraft(saved);
    setSavedId(saved.localId);
  };

  const toggleLicenseState = (item: PaymentItem, nextState: 'active' | 'revoked') => {
    onSavePayment({
      ...item,
      activation_status: nextState,
      payment_status: nextState === 'active' ? 'paid' : item.payment_status,
      updated_at: new Date().toISOString(),
      dirty: true,
    });
  };

  const renderServiceForm = (svcDraft: PayBoxServiceItem, isNewForm: boolean) => (
    <form
      onSubmit={handleSaveServiceForm}
      className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-5"
    >
      {/* Головні дані послуги PayBox */}
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Головні дані послуги
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Назва послуги *</span>
          <input
            type="text"
            required
            value={svcDraft.name}
            onChange={(e) => setDraft({ ...svcDraft, name: e.target.value })}
            placeholder="Наприклад: Voice Add WooCommerce PRO"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
          />
        </label>

        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
          <input
            type="checkbox"
            checked={svcDraft.enabled}
            onChange={(e) => setDraft({ ...svcDraft, enabled: e.target.checked })}
            className="h-5 w-5 rounded border-slate-300 text-blue-700"
          />
          <span>Послуга активна</span>
        </label>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Ціна</span>
            <input
              type="text"
              value={svcDraft.price}
              onChange={(e) => setDraft({ ...svcDraft, price: e.target.value })}
              placeholder="24"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Валюта</span>
            <select
              value={svcDraft.currency}
              onChange={(e) =>
                setDraft({
                  ...svcDraft,
                  currency: e.target.value as PayBoxServiceItem['currency'],
                })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            >
              <option value="USD">USD</option>
              <option value="UAH">UAH</option>
              <option value="EUR">EUR</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Днів</span>
            <input
              type="number"
              min="0"
              value={svcDraft.term_days}
              onChange={(e) => setDraft({ ...svcDraft, term_days: e.target.value })}
              placeholder="365"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">Короткий опис</span>
          <textarea
            rows={2}
            value={svcDraft.description}
            onChange={(e) => setDraft({ ...svcDraft, description: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </label>
      </div>

      {/* Freemius */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Freemius
        </div>

        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 cursor-pointer min-h-[48px]">
          <input
            type="checkbox"
            checked={svcDraft.freemius_enabled}
            onChange={(e) => setDraft({ ...svcDraft, freemius_enabled: e.target.checked })}
            className="h-5 w-5 rounded border-slate-300 text-blue-700"
          />
          <span>Увімкнути оплату та ліцензування через Freemius</span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Product ID</span>
            <input
              type="text"
              value={svcDraft.freemius_product_id}
              onChange={(e) =>
                setDraft({ ...svcDraft, freemius_product_id: e.target.value })
              }
              placeholder="12345"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Plan ID</span>
            <input
              type="text"
              value={svcDraft.freemius_plan_id}
              onChange={(e) => setDraft({ ...svcDraft, freemius_plan_id: e.target.value })}
              placeholder="67890"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none min-h-[44px]"
            />
          </label>
        </div>
      </div>

      {/* Білий список */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Білий список
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Email у білому списку (через кому або з нового рядка)
          </span>
          <textarea
            rows={2}
            value={svcDraft.whitelist_emails}
            onChange={(e) => setDraft({ ...svcDraft, whitelist_emails: e.target.value })}
            placeholder="client@site.com, partner@domain.ua"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Домени у білому списку (через кому або з нового рядка)
          </span>
          <textarea
            rows={2}
            value={svcDraft.whitelist_domains}
            onChange={(e) => setDraft({ ...svcDraft, whitelist_domains: e.target.value })}
            placeholder="example.com, shop.ua"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          />
        </label>
      </div>

      {savedId === svcDraft.localId && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          Збережено локально — передається на сайт автоматично.
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => {
            if (isNewForm) setCreatingService(false);
            else setExpandedServiceId(null);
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
          {isNewForm ? 'Створити послугу' : 'Зберегти зміни'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={toggleCreateService}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[46px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{creatingService ? 'Скасувати' : 'Нова послуга PayBox'}</span>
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
            placeholder="Пошук послуги або клієнта…"
            aria-label="Пошук по PayBox та ліцензіях"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none min-h-[46px]"
          />
        </div>
      </div>

      {/* Inline New PayBox Service Accordion */}
      {creatingService && draft && (
        <div className="overflow-hidden rounded-xl border border-blue-200 bg-white">
          <div className="px-4 py-3 text-sm font-bold text-slate-900">Нова послуга PayBox</div>
          {renderServiceForm(draft, true)}
        </div>
      )}

      {/* PayBox Services Accordion List */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
          Послуги PayBox ({filteredServices.length})
        </div>

        {filteredServices.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
            {services.length === 0
              ? 'Послуги PayBox ще не передані з WordPress або не створені. Натисніть «Нова послуга PayBox» або додайте вивантаження paybox_services[] у плагін.'
              : 'За вашим пошуком послуг не знайдено.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {filteredServices.map((svc) => {
              const isOpen = expandedServiceId === svc.localId && draft !== null;
              return (
                <div key={svc.localId}>
                  <button
                    type="button"
                    onClick={() => toggleServiceAccordion(svc)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 transition-colors cursor-pointer min-h-[56px]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="truncate text-sm font-bold text-slate-900">{svc.name}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span className={svc.enabled ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                          {svc.enabled ? 'Увімкнено' : 'Вимкнено'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {svc.price || '0'} {svc.currency}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{svc.freemius_enabled ? 'Freemius увімкн.' : 'Без Freemius'}</span>
                        {svc.dirty && (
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

                  {isOpen && draft && renderServiceForm(draft, false)}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Freemius Activations / Licenses List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLicenses((v) => !v)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50 cursor-pointer min-h-[52px]"
        >
          <div>
            <div className="text-sm font-bold text-slate-900">
              Активації та ліцензії Freemius ({freemiusPayments.length})
            </div>
            <div className="text-xs text-slate-500">
              Клієнти, домени та швидке керування доступом
            </div>
          </div>
          {showLicenses ? (
            <ChevronUp className="h-5 w-5 text-slate-500 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
          )}
        </button>

        {showLicenses && (
          <div className="border-t border-slate-200 divide-y divide-slate-100">
            {freemiusPayments.length === 0 ? (
              <div className="p-5 text-center text-sm text-slate-500">
                Записів Freemius поки немає.
              </div>
            ) : (
              freemiusPayments.map((item) => {
                const projName =
                  item.project_name || projectNameById.get(item.project_id) || 'Послуга PayBox';
                return (
                  <div
                    key={item.localId}
                    className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {item.customer_email || item.activation_target || 'Без email'}
                      </div>
                      {item.activation_target && item.activation_target !== item.customer_email && (
                        <div className="truncate font-mono text-xs text-slate-600">
                          {item.activation_target}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span>{projName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {item.amount || '0'} {item.currency || 'USD'}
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

                    <div className="shrink-0">
                      {item.activation_status !== 'active' ? (
                        <button
                          type="button"
                          onClick={() => toggleLicenseState(item, 'active')}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer min-h-[44px]"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Активувати</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleLicenseState(item, 'revoked')}
                          className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                        >
                          Відкликати
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
