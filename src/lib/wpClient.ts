import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type {
  AdItem,
  CallRecordItem,
  CloudAgentPendingApproval,
  CloudAgentSite,
  CloudAgentTaskItem,
  CloudAgentTaskLog,
  ContactListItem,
  EmailTemplateItem,
  MailingCampaignItem,
  PayBoxServiceItem,
  PayBoxSettings,
  PaymentItem,
  ProjectItem,
  SmsAlertSettings,
  TaskItem,
  WpCredentials,
  WorkspaceStoreData,
} from '../types/uapm';
import { generateUuid } from './storage';

export interface WpConnectionResult {
  ok: boolean;
  userDisplayName?: string;
  pluginVersion?: string;
  error?: string;
}

export interface SyncExecutionResult {
  ok: boolean;
  message: string;
  applied: number;
  updatedData: WorkspaceStoreData;
}

function encodeBasicAuth(username: string, appPassword: string): string {
  const raw = `${username}:${appPassword}`;
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `Basic ${btoa(binary)}`;
}

export function normalizeSiteUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

interface HttpResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorText: string;
}

function parseJsonSafe<T>(rawText: string): T | null {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

// Universal timeout fetch that works on older Android WebViews without AbortSignal.timeout()
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? window.setTimeout(() => controller.abort(new Error('UAPM_TIMEOUT')), timeoutMs)
    : null;
  try {
    return await fetch(url, {
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof Error) {
    return (
      err.name === 'AbortError' ||
      err.message === 'UAPM_TIMEOUT' ||
      err.message.toLowerCase().includes('aborted')
    );
  }
  return false;
}

async function wpRequest<T>(
  creds: WpCredentials,
  restPath: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown,
): Promise<HttpResult<T>> {
  const siteUrl = normalizeSiteUrl(creds.siteUrl);
  const authorization = encodeBasicAuth(creds.username, creds.appPassword);
  const timeoutMs = restPath.includes('/mobile/sync') || restPath.includes('/mailings/') ? 90000 : 30000;

  // In native Capacitor APK (or file/capacitor schemes) there is no local Node proxy — call WordPress directly.
  const isNative =
    Capacitor.isNativePlatform() ||
    (typeof window !== 'undefined' &&
      (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:'));

  let shouldFallbackDirect = isNative;
  if (!isNative) {
    try {
      const proxyRes = await fetchWithTimeout(
        '/api/wp-proxy',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            siteUrl,
            path: restPath,
            method,
            authorization,
            body,
          }),
        },
        timeoutMs,
      );

      const contentType = (proxyRes.headers.get('content-type') || '').toLowerCase();
      const text = await proxyRes.text();
      const parsed = parseJsonSafe<T>(text);

      // Static hosts & Capacitor WebView return index.html (HTTP 200 text/html) for unknown paths like /api/wp-proxy.
      const looksLikeSpaHtml =
        contentType.includes('text/html') || text.trimStart().startsWith('<') || parsed === null;

      if (proxyRes.status !== 404 && proxyRes.status !== 405 && !looksLikeSpaHtml) {
        const errObj = parsed as { message?: string } | null;
        return {
          ok: proxyRes.ok,
          status: proxyRes.status,
          data: parsed,
          errorText: proxyRes.ok
            ? ''
            : errObj?.message || text.slice(0, 220) || `HTTP ${proxyRes.status}`,
        };
      }
      shouldFallbackDirect = true;
    } catch {
      shouldFallbackDirect = true;
    }
  }

  if (!shouldFallbackDirect) {
    return { ok: false, status: 0, data: null, errorText: 'Помилка проксі-запиту.' };
  }

  try {
    const directRes = await fetchWithTimeout(
      `${siteUrl}${restPath}`,
      {
        method,
        headers: {
          Authorization: authorization,
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      timeoutMs,
    );
    const text = await directRes.text();
    const parsed = parseJsonSafe<T>(text);
    const errObj = parsed as { message?: string } | null;
    if (directRes.ok && parsed === null) {
      return {
        ok: false,
        status: directRes.status,
        data: null,
        errorText: 'Сервер повернув некоректну відповідь (не JSON). Перевірте адресу сайту.',
      };
    }
    return {
      ok: directRes.ok,
      status: directRes.status,
      data: parsed,
      errorText: directRes.ok
        ? ''
        : errObj?.message || text.slice(0, 220) || `HTTP ${directRes.status}`,
    };
  } catch (err) {
    // Fallback to native CapacitorHttp ONLY if standard WebView fetch fails (e.g. missing CORS headers on custom server)
    if (Capacitor.isNativePlatform() && !isAbortOrTimeoutError(err)) {
      try {
        const capRes = await CapacitorHttp.request({
          url: `${siteUrl}${restPath}`,
          method,
          headers: {
            Authorization: authorization,
            Accept: 'application/json',
            ...(body !== undefined ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
          },
          data: body,
          connectTimeout: 25000,
          readTimeout: timeoutMs,
        });
        const rawData =
          typeof capRes.data === 'string' ? parseJsonSafe<T>(capRes.data) : (capRes.data as T);
        const ok = capRes.status >= 200 && capRes.status < 300;
        const errObj = rawData as { message?: string } | null;
        return {
          ok,
          status: capRes.status,
          data: rawData ?? null,
          errorText: ok ? '' : errObj?.message || `HTTP ${capRes.status}`,
        };
      } catch (nativeErr) {
        return {
          ok: false,
          status: 0,
          data: null,
          errorText:
            nativeErr instanceof Error
              ? nativeErr.message
              : 'Не вдалося з’єднатися з WordPress.',
        };
      }
    }

    if (isAbortOrTimeoutError(err)) {
      return {
        ok: false,
        status: 0,
        data: null,
        errorText: `Сервер не відповів за ${Math.round(timeoutMs / 1000)} сек. Перевірте інтернет або спробуйте ще раз.`,
      };
    }

    return {
      ok: false,
      status: 0,
      data: null,
      errorText:
        err instanceof Error
          ? err.message
          : 'Не вдалося з’єднатися з WordPress. Перевірте інтернет або CORS.',
    };
  }
}

export async function testWpConnection(creds: WpCredentials): Promise<WpConnectionResult> {
  const normalized = normalizeSiteUrl(creds.siteUrl);
  if (!normalized.startsWith('https://')) {
    return { ok: false, error: 'Вкажіть HTTPS-адресу сайту (наприклад, https://uaserver.pp.ua).' };
  }
  if (!creds.username.trim() || !creds.appPassword.trim()) {
    return { ok: false, error: 'Введіть логін WordPress та пароль застосунку (Application Password).' };
  }

  const userRes = await wpRequest<{ name?: string; slug?: string }>(
    { ...creds, siteUrl: normalized },
    '/wp-json/wp/v2/users/me',
    'GET',
  );
  if (!userRes.ok || !userRes.data) {
    if (userRes.status === 401 || userRes.status === 403) {
      return {
        ok: false,
        error: `Невірний логін або пароль застосунку (HTTP ${userRes.status}). ${userRes.errorText}`,
      };
    }
    return { ok: false, error: userRes.errorText || `Помилка авторизації (HTTP ${userRes.status})` };
  }

  const statusRes = await wpRequest<{ version?: string; success?: boolean; namespace?: string }>(
    { ...creds, siteUrl: normalized },
    '/wp-json/uapm/v1/status',
    'GET',
  );
  if (!statusRes.ok || !statusRes.data) {
    return {
      ok: false,
      error: `Авторизацію пройдено (${userRes.data.name || creds.username}), але UA Project Manager REST API недоступний: ${statusRes.errorText}`,
    };
  }

  return {
    ok: true,
    userDisplayName: userRes.data.name || creds.username,
    pluginVersion: statusRes.data.version || '',
  };
}

export async function checkServerReachable(creds: WpCredentials): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const res = await wpRequest<{ ok?: boolean; success?: boolean }>(
    creds,
    '/wp-json/uapm/v1/status',
    'GET',
  );
  return res.ok;
}

interface RawMobileSnapshot {
  success?: boolean;
  applied?: number;
  projects?: Array<Record<string, unknown>>;
  tasks?: Array<Record<string, unknown>>;
  advertising?: Array<Record<string, unknown>>;
  call_records?: Array<Record<string, unknown>>;
  payments?: Array<Record<string, unknown>>;
  paybox_services?: Array<Record<string, unknown>>;
  paybox_settings?: Record<string, unknown>;
  sms_settings?: Record<string, unknown>;
  email_templates?: Array<Record<string, unknown>>;
  site_lists?: Array<Record<string, unknown>>;
  contact_lists?: Array<Record<string, unknown>>;
  mailing_campaigns?: Array<Record<string, unknown>>;
}

function mergeProjects(serverRows: Array<Record<string, unknown>> | undefined, localRows: ProjectItem[]): ProjectItem[] {
  const byId = new Map<number, ProjectItem>();
  const dirtyOnly: ProjectItem[] = [];

  for (const item of localRows) {
    if (item.dirty && !item.id) {
      dirtyOnly.push(item);
    } else if (item.id) {
      byId.set(item.id, item);
    }
  }

  const merged: ProjectItem[] = [];
  for (const row of serverRows ?? []) {
    const id = Number(row.id ?? 0);
    const prev = id ? byId.get(id) : undefined;
    if (prev?.dirty) {
      merged.push(prev);
      byId.delete(id);
      continue;
    }
    merged.push({
      localId: prev?.localId || `srv-proj-${id}`,
      id,
      project_key: String(row.project_key ?? row.slug ?? ''),
      name: String(row.name ?? ''),
      description: String(row.description ?? ''),
      project_type: (String(row.project_type ?? 'plugin') as ProjectItem['project_type']),
      status: (String(row.status ?? 'active') as ProjectItem['status']),
      version: String(row.version ?? '1.0.0'),
      website_url: String(row.website_url ?? ''),
      site_page_url: String(row.site_page_url ?? row.product_page_url ?? prev?.site_page_url ?? ''),
      github_url: String(row.github_url ?? row.github_repository ?? prev?.github_url ?? ''),
      wporg_url: String(row.wporg_url ?? ''),
      price: String(row.price ?? prev?.price ?? ''),
      support_email: String(row.support_email ?? prev?.support_email ?? ''),
      all_projects_url: String(row.all_projects_url ?? prev?.all_projects_url ?? ''),
      show_all_projects_link:
        row.show_all_projects_link !== undefined
          ? Boolean(Number(row.show_all_projects_link))
          : (prev?.show_all_projects_link ?? true),
      project_banner_html: String(row.project_banner_html ?? prev?.project_banner_html ?? ''),
      project_banner_visible:
        row.project_banner_visible !== undefined
          ? Boolean(Number(row.project_banner_visible))
          : (prev?.project_banner_visible ?? true),
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
    if (id) byId.delete(id);
  }

  for (const rem of dirtyOnly) merged.unshift(rem);
  return merged;
}

function mergePayments(serverRows: Array<Record<string, unknown>> | undefined, localRows: PaymentItem[]): PaymentItem[] {
  const byKey = new Map<string, PaymentItem>();
  const dirtyUnsynced: PaymentItem[] = [];
  for (const p of localRows) {
    if (p.dirty && !p.id) {
      dirtyUnsynced.push(p);
    } else if (p.id) {
      const key = `${p.source ?? 'uapm_payment'}:${p.id}`;
      byKey.set(key, p);
    }
  }

  const merged: PaymentItem[] = [];
  for (const row of serverRows ?? []) {
    const id = Number(row.id ?? 0);
    const source: PaymentItem['source'] =
      String(row.source ?? 'uapm_payment') === 'upb_license' ? 'upb_license' : 'uapm_payment';
    const key = `${source}:${id}`;
    const prev = id ? byKey.get(key) : undefined;
    if (prev?.dirty) {
      merged.push(prev);
      continue;
    }
    const rawMethod = String(row.method ?? row.payment_method ?? '').toLowerCase();
    const method: PaymentItem['method'] =
      rawMethod.includes('freemius')
        ? 'freemius'
        : rawMethod.includes('konvert') || rawMethod.includes('privat')
          ? 'konvert'
          : 'other';

    merged.push({
      localId: prev?.localId || `srv-pay-${source}-${id}`,
      id,
      source,
      project_id: Number(row.project_id ?? 0),
      project_name: row.project_name ? String(row.project_name) : prev?.project_name,
      method,
      customer_email: String(row.customer_email ?? ''),
      activation_target: String(row.activation_target ?? ''),
      activation_type: String(row.activation_type ?? 'domain') === 'email' ? 'email' : 'domain',
      amount: String(row.amount ?? '0'),
      received_amount: String(row.received_amount ?? row.amount ?? '0'),
      currency: String(row.currency ?? 'USD'),
      payment_status: (String(row.payment_status ?? 'pending') as PaymentItem['payment_status']),
      activation_status: (String(row.activation_status ?? 'pending') as PaymentItem['activation_status']),
      environment: String(row.environment ?? 'production') === 'sandbox' ? 'sandbox' : 'production',
      notes: String(row.notes ?? prev?.notes ?? ''),
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
  }
  for (const rem of dirtyUnsynced) merged.unshift(rem);
  return merged;
}

function mergePayBoxServices(
  serverRows: Array<Record<string, unknown>> | undefined,
  localRows: PayBoxServiceItem[],
): PayBoxServiceItem[] {
  if (!Array.isArray(serverRows)) {
    return localRows;
  }

  const byId = new Map<number, PayBoxServiceItem>();
  const dirtyUnsynced: PayBoxServiceItem[] = [];
  for (const s of localRows) {
    if (s.dirty && !s.id) dirtyUnsynced.push(s);
    else if (s.id) byId.set(s.id, s);
  }

  const merged: PayBoxServiceItem[] = [];
  for (const row of serverRows) {
    const id = Number(row.id ?? 0);
    const prev = id ? byId.get(id) : undefined;
    if (prev?.dirty) {
      merged.push(prev);
      continue;
    }
    const rawMode = String(row.payment_mode ?? '');
    merged.push({
      localId: prev?.localId || `srv-svc-${id}`,
      id,
      slug: String(row.slug ?? ''),
      name: String(row.name ?? ''),
      enabled: Boolean(Number(row.enabled ?? 1)),
      price: String(row.price ?? '0'),
      currency: (String(row.currency ?? prev?.currency ?? 'USD') as PayBoxServiceItem['currency']),
      term_days: String(row.days ?? row.term_days ?? row.freemius_term ?? '365'),
      description: String(row.description ?? ''),
      freemius_enabled:
        row.freemius_enabled !== undefined
          ? Boolean(Number(row.freemius_enabled))
          : rawMode !== ''
            ? rawMode === 'freemius' || rawMode === 'both'
            : Boolean(row.freemius_product_id),
      freemius_product_id: String(row.freemius_product_id ?? ''),
      freemius_plan_id: String(row.freemius_plan_id ?? ''),
      whitelist_emails: String(row.whitelist_emails ?? ''),
      whitelist_domains: String(row.whitelist_domains ?? ''),
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
  }

  for (const rem of dirtyUnsynced) merged.unshift(rem);
  return merged;
}

function mergeAds(serverRows: Array<Record<string, unknown>> | undefined, localRows: AdItem[]): AdItem[] {
  const byId = new Map<number, AdItem>();
  const dirtyUnsynced: AdItem[] = [];
  for (const item of localRows) {
    if (item.dirty && !item.id) dirtyUnsynced.push(item);
    else if (item.id) byId.set(item.id, item);
  }

  const merged: AdItem[] = [];
  for (const row of serverRows ?? []) {
    const id = Number(row.id ?? 0);
    const prev = id ? byId.get(id) : undefined;
    if (prev?.dirty) {
      merged.push(prev);
      continue;
    }
    merged.push({
      localId: prev?.localId || `srv-ad-${id}`,
      id,
      advertiser_id: Number(row.advertiser_id ?? 0),
      advertiser_name: String(row.advertiser_name ?? ''),
      advertiser_email: String(row.advertiser_email ?? ''),
      advertiser_website: String(row.advertiser_website ?? prev?.advertiser_website ?? ''),
      project_ids: Array.isArray(row.project_ids)
        ? row.project_ids.map((v) => Number(v)).filter((v) => Number.isFinite(v) && v > 0)
        : (prev?.project_ids ?? []),
      target_url: String(row.target_url ?? ''),
      banner_image: String(row.banner_image ?? ''),
      banner_html: String(row.banner_html ?? ''),
      monthly_price: String(row.monthly_price ?? '0'),
      currency: String(row.currency ?? 'UAH'),
      status: (String(row.status ?? 'active') as AdItem['status']),
      start_date: String(row.start_date ?? ''),
      end_date: String(row.end_date ?? ''),
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
  }
  for (const rem of dirtyUnsynced) merged.unshift(rem);
  return merged;
}

function mergeTasks(serverRows: Array<Record<string, unknown>> | undefined, localRows: TaskItem[]): TaskItem[] {
  const byUuid = new Map<string, TaskItem>();
  for (const t of localRows) {
    byUuid.set(t.uuid, t);
  }

  for (const row of serverRows ?? []) {
    const uuid = String(row.uuid ?? row.task_uuid ?? '') || generateUuid();
    const prev = byUuid.get(uuid);
    if (prev?.dirty && prev.revision >= Number(row.revision ?? 1)) {
      continue;
    }
    byUuid.set(uuid, {
      uuid,
      id: Number(row.id ?? 0) || undefined,
      project_id: Number(row.project_id ?? 0),
      title: String(row.title ?? ''),
      description: String(row.description ?? ''),
      notes: String(row.notes ?? ''),
      executor: String(row.executor ?? ''),
      status: (String(row.status ?? 'pending') as TaskItem['status']),
      priority: (String(row.priority ?? prev?.priority ?? 'normal') as TaskItem['priority']),
      due_date: String(row.due_date ?? ''),
      completed_at: String(row.completed_at ?? ''),
      revision: Number(row.revision ?? 1),
      updated_at: String(row.updated_at ?? ''),
      deleted_at: row.deleted_at ? String(row.deleted_at) : null,
      dirty: false,
    });
  }

  return Array.from(byUuid.values())
    .filter((t) => !t.deleted_at)
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
}

function mergeTemplates(serverRows: Array<Record<string, unknown>> | undefined, localRows: EmailTemplateItem[]): EmailTemplateItem[] {
  const byId = new Map<number, EmailTemplateItem>();
  const dirtyUnsynced: EmailTemplateItem[] = [];
  for (const item of localRows) {
    if (item.dirty && !item.id) dirtyUnsynced.push(item);
    else if (item.id) byId.set(item.id, item);
  }

  const merged: EmailTemplateItem[] = [];
  for (const row of serverRows ?? []) {
    const id = Number(row.id ?? 0);
    const prev = id ? byId.get(id) : undefined;
    if (prev?.dirty) {
      merged.push(prev);
      continue;
    }
    merged.push({
      localId: prev?.localId || `srv-tpl-${id}`,
      id,
      name: String(row.name ?? ''),
      topic: String(row.topic ?? ''),
      subject: String(row.subject ?? ''),
      body: String(row.body ?? ''),
      is_html: Boolean(Number(row.is_html ?? 0)),
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
  }
  for (const rem of dirtyUnsynced) merged.unshift(rem);
  return merged;
}

function mergeContactLists(
  serverSiteLists: Array<Record<string, unknown>> | undefined,
  serverContactLists: Array<Record<string, unknown>> | undefined,
  localRows: ContactListItem[],
): ContactListItem[] {
  if (!Array.isArray(serverSiteLists) && !Array.isArray(serverContactLists)) {
    return localRows;
  }

  const seen = new Set<string>();
  const result: ContactListItem[] = [];

  const pushRow = (row: Record<string, unknown>, defaultSource: 'site_list' | 'contact_list') => {
    const id = Number(row.id ?? 0);
    if (!id) return;
    const source: 'site_list' | 'contact_list' =
      row.source === 'site_list'
        ? 'site_list'
        : row.source === 'contact_list'
          ? 'contact_list'
          : defaultSource;
    const key = `${source}:${id}`;
    if (seen.has(key)) return;
    seen.add(key);

    const sitesCount = Number(row.total_sites ?? row.sites_count ?? row.ok_count ?? 0);
    const emailsFound = Number(
      row.sites_with_email ?? row.emails_found ?? row.email_count ?? row.count ?? sitesCount ?? 0,
    );

    result.push({
      id,
      source,
      name: String(row.name ?? row.domain ?? `Список #${id}`),
      domain: String(row.domain ?? ''),
      emails_found: emailsFound,
      ...(sitesCount > 0 ? { sites_count: sitesCount } : {}),
      status: String(row.status ?? 'ready'),
      updated_at: String(row.updated_at ?? ''),
    });
  };

  for (const row of serverSiteLists ?? []) {
    pushRow(row, 'site_list');
  }
  for (const row of serverContactLists ?? []) {
    pushRow(row, 'contact_list');
  }

  return result;
}

function mergeCampaigns(
  serverRows: Array<Record<string, unknown>> | undefined,
  localRows: MailingCampaignItem[],
): MailingCampaignItem[] {
  const byServerId = new Map<number, MailingCampaignItem>();
  const localOnly: MailingCampaignItem[] = [];

  for (const c of localRows) {
    if (c.id) byServerId.set(c.id, c);
    else localOnly.push(c);
  }

  const merged: MailingCampaignItem[] = [];
  for (const row of serverRows ?? []) {
    const id = Number(row.id ?? 0);
    const prev = id ? byServerId.get(id) : undefined;
    const rawStatus = String(row.status ?? 'queued');
    const status: MailingCampaignItem['status'] =
      rawStatus === 'running' || rawStatus === 'processing'
        ? 'running'
        : rawStatus === 'completed' || rawStatus === 'done' || rawStatus === 'sent'
          ? 'completed'
          : rawStatus === 'failed' || rawStatus === 'error'
            ? 'failed'
            : 'queued';

    merged.push({
      localId: prev?.localId || `srv-camp-${id}`,
      id,
      name: String(row.name ?? prev?.name ?? `Розсилка #${id}`),
      list_id: Number(row.list_id ?? prev?.list_id ?? 0),
      list_source:
        row.list_source === 'site_list'
          ? 'site_list'
          : row.list_source === 'contact_list'
            ? 'contact_list'
            : prev?.list_source,
      list_name: String(row.list_name ?? prev?.list_name ?? ''),
      template_id: Number(row.template_id ?? prev?.template_id ?? 0),
      template_name: String(row.template_name ?? prev?.template_name ?? ''),
      auto_launch: true,
      status,
      total: Number(row.total ?? row.recipient_count ?? prev?.total ?? 0),
      sent: Number(row.sent ?? row.sent_count ?? 0),
      failed: Number(row.failed ?? row.failed_count ?? 0),
      error_message: row.error_message ? String(row.error_message) : undefined,
      created_at: String(row.created_at ?? prev?.created_at ?? ''),
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
  }

  for (const item of localOnly) {
    merged.unshift(item);
  }
  return merged;
}

function mergeCallRecords(serverRows: Array<Record<string, unknown>> | undefined, localRows: CallRecordItem[]): CallRecordItem[] {
  if (!Array.isArray(serverRows)) return localRows;
  const localByUuid = new Map(localRows.map((row) => [row.client_uuid, row]));
  const merged = new Map<string, CallRecordItem>();
  for (const row of serverRows) {
    const id = Number(row.id ?? 0) || undefined;
    const uuid = String(row.client_uuid ?? '') || (id ? `server-call-${id}` : '');
    if (!uuid) continue;
    const local = localByUuid.get(uuid);
    const serverRevision = Number(row.revision ?? 1);
    if (local?.dirty && local.revision > serverRevision) {
      // Older app data predates reminder_date; preserve the server's value
      // instead of accidentally clearing a reminder during an unrelated edit.
      merged.set(uuid, {
        ...local,
        reminder_date: typeof local.reminder_date === 'string'
          ? local.reminder_date
          : String(row.reminder_date ?? ''),
      });
      localByUuid.delete(uuid);
      continue;
    }
    merged.set(uuid, {
      localId: local?.localId || `srv-call-${id ?? uuid}`,
      id,
      client_uuid: uuid,
      revision: serverRevision,
      domain: String(row.domain ?? ''),
      country: String(row.country ?? ''),
      site_type: String(row.site_type ?? ''),
      email: String(row.email ?? ''),
      phone: String(row.phone ?? ''),
      viber: String(row.viber ?? ''),
      telegram: String(row.telegram ?? ''),
      whatsapp: String(row.whatsapp ?? ''),
      socials: String(row.socials ?? ''),
      comments: String(row.comments ?? ''),
      project_id: Number(row.project_id ?? 0),
      advertiser_id: Number(row.advertiser_id ?? 0),
      call_status: (String(row.call_status ?? 'not_called') as CallRecordItem['call_status']),
      done: Boolean(Number(row.done ?? 0)),
      last_call: String(row.last_call ?? ''),
      next_call: String(row.next_call ?? ''),
      reminder_date: String(row.reminder_date ?? ''),
      deleted_at: row.deleted_at ? String(row.deleted_at) : null,
      updated_at: String(row.updated_at ?? ''),
      dirty: false,
    });
    localByUuid.delete(uuid);
  }
  for (const [uuid, row] of localByUuid) if (row.dirty) merged.set(uuid, row);
  return Array.from(merged.values())
    .filter((row) => !row.deleted_at)
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
}

export async function runFullSync(
  data: WorkspaceStoreData,
  trigger: 'auto' | 'manual' | 'initial',
): Promise<SyncExecutionResult> {
  if (!data.credentials) {
    return {
      ok: false,
      message: 'Спочатку вкажіть сайт, логін і пароль застосунку WordPress.',
      applied: 0,
      updatedData: data,
    };
  }

  const creds = data.credentials;
  const dirtyProjects = data.projects.filter((p) => p.dirty);
  const dirtyPayments = data.payments.filter((p) => p.dirty);
  const dirtyServices = data.payBoxServices.filter((s) => s.dirty);
  const dirtyAds = data.advertising.filter((a) => a.dirty);
  const dirtyCallRecords = data.callRecords.filter((r) => r.dirty);
  const dirtyTasks = data.tasks.filter((t) => t.dirty);
  const dirtyTemplates = data.emailTemplates.filter((t) => t.dirty);
  const queuedMailings = data.mailingCampaigns.filter(
    (c) => !c.id && (c.dirty || (c.status === 'queued_offline' && c.auto_launch)),
  );

  const hasOutgoing =
    dirtyProjects.length > 0 ||
    dirtyPayments.length > 0 ||
    dirtyServices.length > 0 ||
    dirtyAds.length > 0 ||
    dirtyCallRecords.length > 0 ||
    dirtyTasks.length > 0 ||
    dirtyTemplates.length > 0 ||
    data.payBoxSettings.dirty ||
    data.smsSettings.dirty;

  let snapshotRes: HttpResult<RawMobileSnapshot>;
  if (hasOutgoing) {
    const payload = {
      projects: dirtyProjects.map((p) => ({
        server_id: p.id,
        id: p.id,
        name: p.name,
        description: p.description,
        project_type: p.project_type,
        status: p.status,
        version: p.version,
        website_url: p.website_url,
        site_page_url: p.site_page_url,
        product_page_url: p.site_page_url,
        github_url: p.github_url,
        github_repository: p.github_url,
        wporg_url: p.wporg_url,
        price: p.price,
        support_email: p.support_email,
        all_projects_url: p.all_projects_url,
        show_all_projects_link: p.show_all_projects_link ? 1 : 0,
        project_banner_html: p.project_banner_html,
        project_banner_visible: p.project_banner_visible ? 1 : 0,
      })),
      tasks: dirtyTasks.map((t) => ({
        uuid: t.uuid,
        project_id: t.project_id,
        title: t.title,
        description: t.description,
        notes: t.notes,
        executor: t.executor,
        status: t.status,
        priority: t.priority,
        due_date: t.due_date,
        deleted_at: t.deleted_at ?? null,
      })),
      advertising: dirtyAds.map((a) => ({
        server_id: a.id,
        id: a.id,
        advertiser_id: a.advertiser_id,
        advertiser_name: a.advertiser_name,
        advertiser_email: a.advertiser_email,
        advertiser_website: a.advertiser_website ?? '',
        advertiser_phone: a.advertiser_phone ?? '',
        advertiser_viber: a.advertiser_viber ?? '',
        advertiser_telegram: a.advertiser_telegram ?? '',
        project_ids: Array.isArray(a.project_ids) ? a.project_ids : [],
        target_url: a.target_url,
        banner_image: a.banner_image,
        banner_html: a.banner_html,
        monthly_price: a.monthly_price,
        currency: a.currency,
        start_date: a.start_date,
        end_date: a.end_date,
        status: a.status,
      })),
      call_records: dirtyCallRecords.map((r) => ({
        server_id: r.id,
        id: r.id,
        client_uuid: r.client_uuid,
        revision: r.revision,
        domain: r.domain,
        country: r.country,
        site_type: r.site_type,
        email: r.email,
        phone: r.phone,
        viber: r.viber,
        telegram: r.telegram,
        whatsapp: r.whatsapp,
        socials: r.socials,
        comments: r.comments,
        project_id: r.project_id,
        advertiser_id: r.advertiser_id,
        call_status: r.call_status,
        done: r.done ? 1 : 0,
        last_call: r.last_call,
        next_call: r.next_call,
        reminder_date: r.reminder_date,
        deleted_at: r.deleted_at ?? null,
      })),
      payments: dirtyPayments.map((p) => ({
        server_id: p.id,
        id: p.id,
        source: p.source ?? 'uapm_payment',
        project_id: p.project_id,
        method: p.method,
        customer_email: p.customer_email,
        activation_target: p.activation_target,
        activation_type: p.activation_type,
        amount: p.amount,
        received_amount: p.received_amount,
        currency: p.currency,
        payment_status: p.payment_status,
        activation_status: p.activation_status,
      })),
      paybox_services: dirtyServices.map((s) => ({
        server_id: s.id,
        id: s.id,
        slug: s.slug,
        name: s.name,
        enabled: s.enabled ? 1 : 0,
        price: s.price,
        currency: s.currency,
        days: Number(s.term_days) || 9999,
        term_days: s.term_days,
        description: s.description,
        freemius_enabled: s.freemius_enabled ? 1 : 0,
        freemius_product_id: s.freemius_product_id,
        freemius_plan_id: s.freemius_plan_id,
        whitelist_emails: s.whitelist_emails,
        whitelist_domains: s.whitelist_domains,
      })),
      email_templates: dirtyTemplates.map((t) => ({
        server_id: t.id,
        id: t.id,
        name: t.name,
        topic: t.topic,
        subject: t.subject,
        body: t.body,
        is_html: t.is_html ? 1 : 0,
      })),
      paybox_settings: data.payBoxSettings.dirty ? data.payBoxSettings : undefined,
      sms_settings: data.smsSettings.dirty ? data.smsSettings : undefined,
    };

    snapshotRes = await wpRequest<RawMobileSnapshot>(creds, '/wp-json/uapm/v1/mobile/sync', 'POST', payload);
  } else {
    snapshotRes = await wpRequest<RawMobileSnapshot>(creds, '/wp-json/uapm/v1/mobile/sync', 'GET');
  }

  if (!snapshotRes.ok || !snapshotRes.data) {
    const failedAt = new Date().toISOString();
    const updatedData: WorkspaceStoreData = {
      ...data,
      syncState: {
        lastSyncAt: failedAt,
        lastSyncSuccess: false,
        lastSyncMessage: snapshotRes.errorText || `Помилка синхронізації (HTTP ${snapshotRes.status})`,
        isSyncing: false,
        lastAppliedCount: 0,
        lastSyncTrigger: trigger,
      },
    };
    return {
      ok: false,
      message: updatedData.syncState.lastSyncMessage,
      applied: 0,
      updatedData,
    };
  }

  const snap = snapshotRes.data;
  let totalApplied = Number(snap.applied ?? 0);

  const clearedLocal: WorkspaceStoreData = {
    ...data,
    projects: data.projects.map((p) => ({ ...p, dirty: false })).filter((p) => Boolean(p.id)),
    payments: data.payments.map((p) => ({ ...p, dirty: false })).filter((p) => Boolean(p.id)),
    payBoxServices: Array.isArray(snap.paybox_services)
      ? data.payBoxServices.map((s) => ({ ...s, dirty: false })).filter((s) => Boolean(s.id))
      : data.payBoxServices.map((s) => ({ ...s, dirty: false })),
    payBoxSettings: {
      ...data.payBoxSettings,
      ...(snap.paybox_settings ?? {}),
      dirty: false,
    } as PayBoxSettings,
    smsSettings: {
      ...data.smsSettings,
      ...(snap.sms_settings ?? {}),
      phones: Array.isArray((snap.sms_settings as { phones?: unknown })?.phones)
        ? ((snap.sms_settings as { phones: string[] }).phones)
        : data.smsSettings.phones,
      dirty: false,
    } as SmsAlertSettings,
    advertising: data.advertising.map((a) => ({ ...a, dirty: false })).filter((a) => Boolean(a.id)),
    callRecords: data.callRecords,
    tasks: data.tasks.map((t) => ({ ...t, dirty: false })),
    emailTemplates: data.emailTemplates.map((t) => ({ ...t, dirty: false })).filter((t) => Boolean(t.id)),
  };

  let nextCampaigns = [...data.mailingCampaigns];
  let mailingLaunchNote = '';

  if (queuedMailings.length > 0) {
    const launchRes = await wpRequest<{
      success?: boolean;
      campaigns?: Array<Record<string, unknown>>;
      message?: string;
    }>(creds, '/wp-json/uapm/v1/mailings/launch', 'POST', {
      campaigns: queuedMailings.map((c) => ({
        local_id: c.localId,
        name: c.name,
        list_id: c.list_id,
        list_source: c.list_source || 'contact_list',
        template_id: c.template_id,
        auto_launch: true,
        send_to_all: true,
        only_with_email: true,
      })),
    });

    if (launchRes.ok && launchRes.data) {
      totalApplied += queuedMailings.length;
      const launchedIds = new Set(queuedMailings.map((c) => c.localId));
      nextCampaigns = nextCampaigns.filter((c) => !launchedIds.has(c.localId));
      if (Array.isArray(launchRes.data.campaigns)) {
        nextCampaigns = mergeCampaigns(launchRes.data.campaigns, nextCampaigns);
      }
      // Pull fresh progress snapshot immediately after launching
      const progRes = await wpRequest<{ campaigns?: Array<Record<string, unknown>> }>(
        creds,
        '/wp-json/uapm/v1/mailings/progress',
        'GET',
      );
      if (progRes.ok && progRes.data && Array.isArray(progRes.data.campaigns)) {
        nextCampaigns = mergeCampaigns(progRes.data.campaigns, nextCampaigns);
      }
    } else if (launchRes.status === 404) {
      nextCampaigns = nextCampaigns.map((c) =>
        queuedMailings.some((q) => q.localId === c.localId)
          ? {
              ...c,
              status: 'failed',
              error_message: 'На сервері не знайдено /uapm/v1/mailings/launch.',
            }
          : c,
      );
      mailingLaunchNote = ' · Розсилки очікують REST /mailings/launch у плагіні';
    } else {
      nextCampaigns = nextCampaigns.map((c) =>
        queuedMailings.some((q) => q.localId === c.localId)
          ? {
              ...c,
              status: 'failed',
              error_message: launchRes.errorText || `HTTP ${launchRes.status}`,
            }
          : c,
      );
      mailingLaunchNote = ` · Помилка запуску розсилок: ${launchRes.errorText}`;
    }
  }

  const nowIso = new Date().toISOString();
  const mergedCampaigns =
    queuedMailings.length > 0 && nextCampaigns.some((c) => c.status === 'running')
      ? nextCampaigns
      : mergeCampaigns(snap.mailing_campaigns, nextCampaigns);

  const updatedData: WorkspaceStoreData = {
    ...clearedLocal,
    projects: mergeProjects(snap.projects, clearedLocal.projects),
    payments: mergePayments(snap.payments, clearedLocal.payments),
    payBoxServices: mergePayBoxServices(snap.paybox_services, clearedLocal.payBoxServices),
    advertising: mergeAds(snap.advertising, clearedLocal.advertising),
    callRecords: mergeCallRecords(snap.call_records, data.callRecords),
    tasks: mergeTasks(snap.tasks, clearedLocal.tasks),
    contactLists: mergeContactLists(snap.site_lists, snap.contact_lists, data.contactLists),
    emailTemplates: mergeTemplates(snap.email_templates, clearedLocal.emailTemplates),
    mailingCampaigns: mergedCampaigns,
    syncState: {
      lastSyncAt: nowIso,
      lastSyncSuccess: true,
      lastSyncMessage:
        (totalApplied > 0
          ? `Успішно синхронізовано (застосовано змін: ${totalApplied})`
          : 'Дані актуальні та синхронізовані') + mailingLaunchNote,
      isSyncing: false,
      lastAppliedCount: totalApplied,
      lastSyncTrigger: trigger,
    },
  };

  return {
    ok: true,
    message: updatedData.syncState.lastSyncMessage,
    applied: totalApplied,
    updatedData,
  };
}

export async function pollMailingProgress(
  creds: WpCredentials,
  localCampaigns: MailingCampaignItem[],
): Promise<MailingCampaignItem[] | null> {
  const res = await wpRequest<{ campaigns?: Array<Record<string, unknown>> }>(
    creds,
    '/wp-json/uapm/v1/mailings/progress',
    'GET',
  );
  if (!res.ok || !res.data || !Array.isArray(res.data.campaigns)) {
    return null;
  }
  return mergeCampaigns(res.data.campaigns, localCampaigns);
}

interface RawCloudAgentTask {
  id?: number;
  prompt?: string;
  client_uuid?: string;
  site_id?: string;
  status?: string;
  progress_note?: string | null;
  provider?: string;
  model?: string;
  tool_ok?: number;
  tool_failed?: number;
  total_tokens?: number;
  backups_count?: number;
  pending_approval?: CloudAgentPendingApproval | null;
  result?: string | null;
  error?: string | null;
  attempts?: number;
  created_at?: string;
  updated_at?: string;
}

export async function fetchCloudAgentSites(creds: WpCredentials): Promise<CloudAgentSite[]> {
  const res = await wpRequest<{ sites?: Array<Record<string, unknown>> }>(
    creds,
    '/wp-json/uapm-cloud-agent/v1/ai/sites',
    'GET',
  );
  if (!res.ok || !res.data || !Array.isArray(res.data.sites)) {
    throw new Error(res.errorText || 'Не вдалося отримати список сайтів UA Cloud Agent.');
  }
  return res.data.sites.map((site) => ({
    site_id: String(site.site_id ?? 'main'),
    label: String(site.label ?? site.url ?? 'Сайт'),
    url: String(site.url ?? ''),
    main: Boolean(site.main),
    connected: Boolean(site.connected),
  }));
}

export async function createCloudAgentTask(
  creds: WpCredentials,
  prompt: string,
  siteId: string,
  clientUuid: string,
): Promise<{ id: number; status: string }> {
  const res = await wpRequest<{ id?: number; status?: string; message?: string }>(
    creds,
    '/wp-json/uapm-cloud-agent/v1/ai/tasks',
    'POST',
    { prompt, site_id: siteId, client_uuid: clientUuid },
  );
  if (!res.ok || !res.data || !Number(res.data.id)) {
    throw new Error(res.errorText || res.data?.message || 'Не вдалося додати завдання до UA Cloud Agent AI.');
  }
  return { id: Number(res.data.id), status: String(res.data.status ?? 'pending') };
}

export async function fetchCloudAgentTasks(creds: WpCredentials): Promise<CloudAgentTaskItem[]> {
  const res = await wpRequest<RawCloudAgentTask[]>(
    creds,
    '/wp-json/uapm-cloud-agent/v1/ai/tasks?limit=50',
    'GET',
  );
  if (!res.ok || !Array.isArray(res.data)) {
    throw new Error(res.errorText || 'Не вдалося отримати журнал UA Cloud Agent AI.');
  }
  return res.data.map((row) => ({
    localId: row.client_uuid || `server-ai-${Number(row.id ?? 0)}`,
    clientUuid: String(row.client_uuid ?? ''),
    serverId: Number(row.id ?? 0) || undefined,
    prompt: String(row.prompt ?? ''),
    siteId: String(row.site_id ?? 'main'),
    siteLabel: String(row.site_id ?? 'main'),
    status: (String(row.status ?? 'pending') as CloudAgentTaskItem['status']),
    progressNote: row.progress_note ? String(row.progress_note) : '',
    provider: row.provider ? String(row.provider) : '',
    model: row.model ? String(row.model) : '',
    toolOk: Number(row.tool_ok ?? 0),
    toolFailed: Number(row.tool_failed ?? 0),
    totalTokens: Number(row.total_tokens ?? 0),
    backupsCount: Number(row.backups_count ?? 0),
    pendingApproval: row.pending_approval ?? null,
    result: String(row.result ?? ''),
    error: String(row.error ?? ''),
    attempts: Number(row.attempts ?? 0),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }));
}

export async function fetchCloudAgentTaskLog(
  creds: WpCredentials,
  serverId: number,
): Promise<CloudAgentTaskLog> {
  const res = await wpRequest<CloudAgentTaskLog>(
    creds,
    `/wp-json/uapm-cloud-agent/v1/ai/tasks/${serverId}/log`,
    'GET',
  );
  if (!res.ok || !res.data) {
    throw new Error(res.errorText || 'Не вдалося завантажити журнал кроків завдання.');
  }
  return res.data;
}

export async function resolveCloudAgentApproval(
  creds: WpCredentials,
  serverId: number,
  approve: boolean,
): Promise<{ ok: boolean; status: string }> {
  const actionPath = approve ? 'approve' : 'reject';
  const res = await wpRequest<{ ok?: boolean; status?: string; message?: string }>(
    creds,
    `/wp-json/uapm-cloud-agent/v1/ai/tasks/${serverId}/${actionPath}`,
    'POST',
    {},
  );
  if (!res.ok || !res.data?.ok) {
    throw new Error(res.errorText || res.data?.message || 'Не вдалося обробити підтвердження завдання.');
  }
  return { ok: true, status: String(res.data.status ?? (approve ? 'approved' : 'rejected')) };
}


