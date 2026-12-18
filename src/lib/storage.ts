import type { AdItem, CallRecordItem, PayBoxServiceItem, ProjectItem, WorkspaceStoreData } from '../types/uapm';

const DB_NAME = 'uapm_companion_store';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const STATE_KEY = 'workspace_v1';
const MIRROR_LS_KEY = 'uapm_companion_workspace_v1';

export const DEFAULT_PAYBOX_SETTINGS = {
  freemius_enabled: true,
  konvert_enabled: false,
  konvert_default_url: '',
  konvert_payee: '',
  default_currency: 'UAH' as const,
  updated_at: '',
  dirty: false,
};

export const DEFAULT_SMS_SETTINGS = {
  enabled: false,
  provider: 'turbosms' as const,
  senderName: '',
  phones: [] as string[],
  notifyFreemius: true,
  notifyKonvert: false,
  updated_at: '',
  dirty: false,
};

export const INITIAL_WORKSPACE_DATA: WorkspaceStoreData = {
  credentials: null,
  offlineModeAccepted: false,
  projects: [],
  payments: [],
  payBoxServices: [],
  payBoxSettings: DEFAULT_PAYBOX_SETTINGS,
  smsSettings: DEFAULT_SMS_SETTINGS,
  advertising: [],
  callRecords: [],
  tasks: [],
  cloudAgentTasks: [],
  cloudAgentSites: [],
  contactLists: [],
  emailTemplates: [],
  mailingCampaigns: [],
  syncState: {
    lastSyncAt: null,
    lastSyncSuccess: null,
    lastSyncMessage: 'Синхронізація ще не виконувалась.',
    isSyncing: false,
    lastAppliedCount: 0,
    lastSyncTrigger: null,
  },
};

function normalizeProject(raw: Partial<ProjectItem>): ProjectItem {
  return {
    localId: String(raw.localId ?? `loc-proj-${generateUuid()}`),
    id: raw.id,
    project_key: String(raw.project_key ?? ''),
    name: String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    project_type: raw.project_type ?? 'plugin',
    status: raw.status ?? 'active',
    version: String(raw.version ?? '1.0.0'),
    website_url: String(raw.website_url ?? ''),
    site_page_url: String(raw.site_page_url ?? ''),
    github_url: String(raw.github_url ?? ''),
    wporg_url: String(raw.wporg_url ?? ''),
    price: String(raw.price ?? ''),
    support_email: String(raw.support_email ?? ''),
    all_projects_url: String(raw.all_projects_url ?? ''),
    show_all_projects_link: Boolean(raw.show_all_projects_link ?? true),
    project_banner_html: String(raw.project_banner_html ?? ''),
    project_banner_visible: Boolean(raw.project_banner_visible ?? true),
    updated_at: String(raw.updated_at ?? ''),
    dirty: Boolean(raw.dirty),
  };
}

function normalizeAd(raw: Partial<AdItem>): AdItem {
  return {
    localId: String(raw.localId ?? `loc-ad-${generateUuid()}`),
    id: raw.id,
    advertiser_id: raw.advertiser_id,
    advertiser_name: String(raw.advertiser_name ?? ''),
    advertiser_email: String(raw.advertiser_email ?? ''),
    advertiser_website: String(raw.advertiser_website ?? ''),
    advertiser_phone: String(raw.advertiser_phone ?? ''),
    advertiser_viber: String(raw.advertiser_viber ?? ''),
    advertiser_telegram: String(raw.advertiser_telegram ?? ''),
    project_ids: Array.isArray(raw.project_ids)
      ? raw.project_ids.map((v) => Number(v)).filter((v) => Number.isFinite(v) && v > 0)
      : [],
    target_url: String(raw.target_url ?? ''),
    banner_image: String(raw.banner_image ?? ''),
    banner_html: String(raw.banner_html ?? ''),
    monthly_price: String(raw.monthly_price ?? '0'),
    currency: String(raw.currency ?? 'UAH'),
    status: (raw.status as AdItem['status']) || 'active',
    start_date: String(raw.start_date ?? ''),
    end_date: String(raw.end_date ?? ''),
    updated_at: String(raw.updated_at ?? ''),
    dirty: Boolean(raw.dirty),
  };
}

function normalizePayBoxService(raw: Partial<PayBoxServiceItem>): PayBoxServiceItem {
  return {
    localId: String(raw.localId ?? `loc-svc-${generateUuid()}`),
    id: raw.id,
    slug: String(raw.slug ?? ''),
    name: String(raw.name ?? ''),
    enabled: Boolean(raw.enabled ?? true),
    price: String(raw.price ?? '0'),
    currency: (raw.currency as PayBoxServiceItem['currency']) || 'USD',
    term_days: String(raw.term_days ?? '365'),
    description: String(raw.description ?? ''),
    freemius_enabled: Boolean(raw.freemius_enabled ?? true),
    freemius_product_id: String(raw.freemius_product_id ?? ''),
    freemius_plan_id: String(raw.freemius_plan_id ?? ''),
    whitelist_emails: String(raw.whitelist_emails ?? ''),
    whitelist_domains: String(raw.whitelist_domains ?? ''),
    updated_at: String(raw.updated_at ?? ''),
    dirty: Boolean(raw.dirty),
  };
}

function normalizeWorkspaceData(raw: Partial<WorkspaceStoreData> | null | undefined): WorkspaceStoreData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(INITIAL_WORKSPACE_DATA);
  }
  return {
    credentials: raw.credentials ?? null,
    offlineModeAccepted: Boolean(raw.offlineModeAccepted),
    projects: Array.isArray(raw.projects) ? raw.projects.map(normalizeProject) : [],
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    payBoxServices: Array.isArray(raw.payBoxServices)
      ? raw.payBoxServices.map(normalizePayBoxService)
      : [],
    payBoxSettings: {
      ...DEFAULT_PAYBOX_SETTINGS,
      ...(raw.payBoxSettings ?? {}),
    },
    smsSettings: {
      ...DEFAULT_SMS_SETTINGS,
      ...(raw.smsSettings ?? {}),
      phones: Array.isArray(raw.smsSettings?.phones) ? raw.smsSettings.phones : [],
    },
    advertising: Array.isArray(raw.advertising) ? raw.advertising.map(normalizeAd) : [],
    callRecords: Array.isArray(raw.callRecords) ? raw.callRecords : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    cloudAgentTasks: Array.isArray(raw.cloudAgentTasks) ? raw.cloudAgentTasks.map((task) => task.status === 'submitting' ? { ...task, status: 'queued_offline' } : task) : [],
    cloudAgentSites: Array.isArray(raw.cloudAgentSites) ? raw.cloudAgentSites : [],
    contactLists: Array.isArray(raw.contactLists) ? raw.contactLists : [],
    emailTemplates: Array.isArray(raw.emailTemplates) ? raw.emailTemplates : [],
    mailingCampaigns: Array.isArray(raw.mailingCampaigns) ? raw.mailingCampaigns : [],
    syncState: {
      ...INITIAL_WORKSPACE_DATA.syncState,
      ...(raw.syncState ?? {}),
      isSyncing: false,
    },
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open error'));
  });
}

export async function loadWorkspaceData(): Promise<WorkspaceStoreData> {
  try {
    const db = await openDB();
    const result = await new Promise<WorkspaceStoreData | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as WorkspaceStoreData | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read error'));
    });
    db.close();
    if (result) {
      return normalizeWorkspaceData(result);
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    const lsRaw = localStorage.getItem(MIRROR_LS_KEY);
    if (lsRaw) {
      return normalizeWorkspaceData(JSON.parse(lsRaw) as Partial<WorkspaceStoreData>);
    }
  } catch {
    // Ignore storage parse failure
  }

  return structuredClone(INITIAL_WORKSPACE_DATA);
}

export async function saveWorkspaceData(data: WorkspaceStoreData): Promise<void> {
  const sanitized: WorkspaceStoreData = {
    ...data,
    syncState: {
      ...data.syncState,
      isSyncing: false,
    },
  };

  try {
    localStorage.setItem(MIRROR_LS_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore quota failure on mirror
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(sanitized, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('IndexedDB write error'));
    });
    db.close();
  } catch {
    // localStorage mirror already stored data
  }
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function countPendingChanges(data: WorkspaceStoreData): number {
  let count = 0;
  count += data.projects.filter((p) => p.dirty).length;
  count += data.payments.filter((p) => p.dirty).length;
  count += data.payBoxServices.filter((s) => s.dirty).length;
  if (data.payBoxSettings.dirty) count += 1;
  if (data.smsSettings.dirty) count += 1;
  count += data.advertising.filter((a) => a.dirty).length;
  count += data.callRecords.filter((r) => r.dirty).length;
  count += data.tasks.filter((t) => t.dirty).length;
  count += data.cloudAgentTasks.filter((t) => t.status === 'queued_offline' || t.status === 'submitting').length;
  count += data.emailTemplates.filter((t) => t.dirty).length;
  count += data.mailingCampaigns.filter(
    (c) => c.dirty || (c.status === 'queued_offline' && c.auto_launch),
  ).length;
  return count;
}
