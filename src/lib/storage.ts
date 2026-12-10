import type { WorkspaceStoreData } from '../types/uapm';

const DB_NAME = 'uapm_companion_store';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const STATE_KEY = 'workspace_v1';
const MIRROR_LS_KEY = 'uapm_companion_workspace_v1';

export const DEFAULT_PAYBOX_SETTINGS = {
  freemius_enabled: true,
  konvert_enabled: true,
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
  notifyKonvert: true,
  updated_at: '',
  dirty: false,
};

export const INITIAL_WORKSPACE_DATA: WorkspaceStoreData = {
  credentials: null,
  offlineModeAccepted: false,
  projects: [],
  payments: [],
  payBoxSettings: DEFAULT_PAYBOX_SETTINGS,
  smsSettings: DEFAULT_SMS_SETTINGS,
  advertising: [],
  tasks: [],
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

function normalizeWorkspaceData(raw: Partial<WorkspaceStoreData> | null | undefined): WorkspaceStoreData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(INITIAL_WORKSPACE_DATA);
  }
  return {
    credentials: raw.credentials ?? null,
    offlineModeAccepted: Boolean(raw.offlineModeAccepted),
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    payBoxSettings: {
      ...DEFAULT_PAYBOX_SETTINGS,
      ...(raw.payBoxSettings ?? {}),
    },
    smsSettings: {
      ...DEFAULT_SMS_SETTINGS,
      ...(raw.smsSettings ?? {}),
      phones: Array.isArray(raw.smsSettings?.phones) ? raw.smsSettings.phones : [],
    },
    advertising: Array.isArray(raw.advertising) ? raw.advertising : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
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
  if (data.payBoxSettings.dirty) count += 1;
  if (data.smsSettings.dirty) count += 1;
  count += data.advertising.filter((a) => a.dirty).length;
  count += data.tasks.filter((t) => t.dirty).length;
  count += data.emailTemplates.filter((t) => t.dirty).length;
  count += data.mailingCampaigns.filter(
    (c) => c.dirty || (c.status === 'queued_offline' && c.auto_launch),
  ).length;
  return count;
}
