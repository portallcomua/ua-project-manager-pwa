import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FolderKanban,
  ListTodo,
  Megaphone,
  PhoneCall,
  RefreshCw,
  Send,
  Settings,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {
  AccordionSectionId,
  AdItem,
  CallRecordItem,
  MailingCampaignItem,
  PayBoxServiceItem,
  PaymentItem,
  ProjectItem,
  SmsAlertSettings,
  CloudAgentTaskItem,
  TaskItem,
  ViewMode,
  WpCredentials,
  WorkspaceStoreData,
} from './types/uapm';
import {
  INITIAL_WORKSPACE_DATA,
  countPendingChanges,
  loadWorkspaceData,
  saveWorkspaceData,
} from './lib/storage';
import { checkServerReachable, createCloudAgentTask, fetchCloudAgentSites, fetchCloudAgentTasks, pollMailingProgress, runFullSync } from './lib/wpClient';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { APP_VERSION } from './lib/appVersion';
import { Capacitor } from '@capacitor/core';
import { ApkInstaller } from './lib/apkInstaller';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LoginSetupScreen } from './components/LoginSetupScreen';
import { ProjectsSection } from './components/sections/ProjectsSection';
import { AdvertisingSection } from './components/sections/AdvertisingSection';
import { PaymentsSection } from './components/sections/PaymentsSection';
import { MailingsSection } from './components/sections/MailingsSection';
import { TasksSection } from './components/sections/TasksSection';
import { CallListSection } from './components/sections/CallListSection';
import { SettingsAndGuideSection } from './components/SettingsAndGuideSection';

function compareAppVersions(left: string, right: string): number {
  const a = left.split('.').map((part) => Number(part) || 0);
  const b = right.split('.').map((part) => Number(part) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function formatSyncDateTime(iso: string | null): string {
  if (!iso) return 'ще не було';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function App() {
  const isOnline = useOnlineStatus();
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<ViewMode>('workspace');
  const [openAccordion, setOpenAccordion] = useState<AccordionSectionId | null>(null);
  const [data, setData] = useState<WorkspaceStoreData>(INITIAL_WORKSPACE_DATA);
  const [appUpdate, setAppUpdate] = useState<{ version: string; downloadUrl: string } | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const checkLatestApk = async () => {
      try {
        const response = await fetch('https://api.github.com/repos/portallcomua/ua-project-manager-pwa/releases/tags/apk-latest', {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!response.ok) return;
        const release = await response.json() as { name?: string; assets?: Array<{ name?: string; size?: number; browser_download_url?: string }> };
        const match = String(release.name ?? '').match(/(\d+\.\d+\.\d+)/);
        const apk = release.assets?.find(
          (asset) => /\.apk$/i.test(String(asset.name ?? '')) && Number(asset.size ?? 0) > 500000,
        );
        if (!active || !match || !apk?.browser_download_url) return;
        if (compareAppVersions(match[1], APP_VERSION) > 0) {
          setAppUpdate({ version: match[1], downloadUrl: apk.browser_download_url });
        }
      } catch {
        // The app remains fully usable if GitHub is temporarily unavailable.
      }
    };
    void checkLatestApk();
    return () => { active = false; };
  }, []);

  const handleInstallUpdate = async () => {
    if (!appUpdate || installingUpdate) return;
    setUpdateError(null);
    setInstallingUpdate(true);
    try {
      if (Capacitor.isNativePlatform()) {
        await ApkInstaller.downloadAndInstall({ url: appUpdate.downloadUrl, fileName: 'UA-Project-Manager-update.apk' });
      } else {
        const link = document.createElement('a');
        link.href = appUpdate.downloadUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не вдалося запустити встановлення оновлення.';
      setUpdateError(message);
    } finally {
      setInstallingUpdate(false);
    }
  };

  const dataRef = useRef<WorkspaceStoreData>(INITIAL_WORKSPACE_DATA);
  const syncLockRef = useRef(false);
  const prevOnlineRef = useRef(isOnline);
  const autoSyncTimerRef = useRef<number | null>(null);
  const cloudAgentRequestsRef = useRef(new Set<string>());

  const commitData = useCallback(
    (updater: WorkspaceStoreData | ((prev: WorkspaceStoreData) => WorkspaceStoreData)) => {
      setData((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        dataRef.current = next;
        void saveWorkspaceData(next);
        return next;
      });
    },
    [],
  );

  const performSync = useCallback(
    async (trigger: 'auto' | 'manual' | 'initial', seedData?: WorkspaceStoreData) => {
      const current = seedData ?? dataRef.current;
      if (!current.credentials || syncLockRef.current) return;

      syncLockRef.current = true;
      commitData((prev) => ({
        ...prev,
        syncState: {
          ...prev.syncState,
          isSyncing: true,
        },
      }));

      try {
        const latestBeforeSync = dataRef.current;
        const result = await runFullSync(latestBeforeSync, trigger);
        commitData(result.updatedData);
      } finally {
        syncLockRef.current = false;
      }
    },
    [commitData],
  );

  const scheduleAutoSync = useCallback(() => {
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      const current = dataRef.current;
      if (
        current.credentials &&
        current.credentials.autoSync &&
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        !syncLockRef.current
      ) {
        void performSync('auto');
      }
    }, 1500);
  }, [performSync]);

  // Initial load from IndexedDB / localStorage mirror (keeps saved password across updates)
  useEffect(() => {
    let active = true;
    void loadWorkspaceData().then((loaded) => {
      if (!active) return;
      dataRef.current = loaded;
      setData(loaded);
      setHydrated(true);

      if (loaded.credentials && navigator.onLine && loaded.credentials.autoSync) {
        void performSync('initial', loaded);
      }
    });
    return () => {
      active = false;
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [performSync]);

  // Send activated AI notes from the device queue, even when the Tasks accordion is closed.
  useEffect(() => {
    if (!hydrated || !isOnline || !data.credentials) return;
    for (const task of data.cloudAgentTasks.filter((item) => item.status === 'queued_offline')) {
      if (cloudAgentRequestsRef.current.has(task.clientUuid)) continue;
      cloudAgentRequestsRef.current.add(task.clientUuid);
      commitData((prev) => ({
        ...prev,
        cloudAgentTasks: prev.cloudAgentTasks.map((item) => item.localId === task.localId ? { ...item, status: 'submitting', error: '' } : item),
      }));
      void createCloudAgentTask(data.credentials, task.prompt, task.siteId || 'main', task.clientUuid)
        .then((created) => commitData((prev) => ({
          ...prev,
          cloudAgentTasks: prev.cloudAgentTasks.map((item) => item.localId === task.localId ? {
            ...item, serverId: created.id, status: created.status as CloudAgentTaskItem['status'], error: '', updatedAt: new Date().toISOString(),
          } : item),
        })))
        .catch((error: unknown) => commitData((prev) => ({
          ...prev,
          cloudAgentTasks: prev.cloudAgentTasks.map((item) => item.localId === task.localId ? {
            ...item, status: 'failed', error: error instanceof Error ? error.message : 'Не вдалося відправити завдання.', updatedAt: new Date().toISOString(),
          } : item),
        })))
        .finally(() => cloudAgentRequestsRef.current.delete(task.clientUuid));
    }
  }, [hydrated, isOnline, data.credentials, data.cloudAgentTasks, commitData]);

  // Refresh the AI task journal and the connected-site list in the background.
  useEffect(() => {
    if (!hydrated || !isOnline || !data.credentials) return;
    let active = true;
    const refreshCloudAgent = async () => {
      try {
        const [sites, serverTasks] = await Promise.all([
          fetchCloudAgentSites(data.credentials!),
          fetchCloudAgentTasks(data.credentials!),
        ]);
        if (!active) return;
        const labels = new Map(sites.map((site) => [site.site_id, site.label]));
        commitData((prev) => {
          const merged = [...prev.cloudAgentTasks];
          for (const serverTask of serverTasks) {
            const index = merged.findIndex((item) =>
              (serverTask.clientUuid && item.clientUuid === serverTask.clientUuid) ||
              (serverTask.serverId && item.serverId === serverTask.serverId),
            );
            const normalized = { ...serverTask, siteLabel: labels.get(serverTask.siteId) || serverTask.siteLabel };
            if (index >= 0) merged[index] = { ...merged[index], ...normalized, localId: merged[index].localId };
            else merged.unshift(normalized);
          }
          const sitesChanged = JSON.stringify(prev.cloudAgentSites) !== JSON.stringify(sites);
          const tasksChanged = JSON.stringify(prev.cloudAgentTasks) !== JSON.stringify(merged);
          return sitesChanged || tasksChanged ? { ...prev, cloudAgentSites: sites, cloudAgentTasks: merged } : prev;
        });
      } catch {
        // Keep cached sites and task results available when the server is temporarily unreachable.
      }
    };
    void refreshCloudAgent();
    const timer = window.setInterval(() => void refreshCloudAgent(), 12000);
    return () => { active = false; window.clearInterval(timer); };
  }, [hydrated, isOnline, data.credentials, commitData]);

  // Auto-sync immediately when internet returns
  useEffect(() => {
    const wasOffline = !prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    if (!hydrated || !isOnline) return;
    const creds = dataRef.current.credentials;
    if (!creds || !creds.autoSync) return;

    if (wasOffline || countPendingChanges(dataRef.current) > 0) {
      void performSync('auto');
    }
  }, [isOnline, hydrated, performSync]);

  // Background heartbeat: detect restored reachability / return from sleep and sync pending offline edits
  useEffect(() => {
    if (!hydrated) return;

    const tryAutoSyncIfNeeded = async () => {
      const current = dataRef.current;
      if (!current.credentials || !current.credentials.autoSync || syncLockRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const hasPending = countPendingChanges(current) > 0;
      const neverSynced = !current.syncState.lastSyncAt || current.syncState.lastSyncSuccess === false;
      if (!hasPending && !neverSynced) return;

      const reachable = await checkServerReachable(current.credentials);
      if (reachable) {
        await performSync('auto');
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void tryAutoSyncIfNeeded();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    const timer = window.setInterval(() => {
      void tryAutoSyncIfNeeded();
    }, 25000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(timer);
    };
  }, [hydrated, performSync]);

  // Live progress polling while any campaign is running/queued on WP
  const hasActiveMailings = useMemo(
    () => data.mailingCampaigns.some((c) => c.status === 'running' || c.status === 'queued'),
    [data.mailingCampaigns],
  );

  const refreshMailingProgressNow = useCallback(async () => {
    const current = dataRef.current;
    if (!current.credentials || !isOnline) return;
    const updatedCampaigns = await pollMailingProgress(current.credentials, current.mailingCampaigns);
    if (updatedCampaigns) {
      commitData((prev) => ({
        ...prev,
        mailingCampaigns: updatedCampaigns,
      }));
    }
  }, [isOnline, commitData]);

  useEffect(() => {
    if (!hydrated || !isOnline || !hasActiveMailings || !data.credentials) return;
    const timer = window.setInterval(() => {
      void refreshMailingProgressNow();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hydrated, isOnline, hasActiveMailings, data.credentials, refreshMailingProgressNow]);

  const pendingCount = useMemo(() => countPendingChanges(data), [data]);

  // Handlers for offline/online mutations
  const handleLoginAndSync = async (creds: WpCredentials) => {
    const next: WorkspaceStoreData = {
      ...dataRef.current,
      credentials: creds,
      offlineModeAccepted: true,
    };
    commitData(next);
    if (isOnline) {
      await performSync('initial', next);
    }
  };

  const handleEnterOffline = async (partialCreds?: WpCredentials | null) => {
    commitData((prev) => ({
      ...prev,
      credentials: partialCreds ?? prev.credentials,
      offlineModeAccepted: true,
    }));
  };

  const handleSaveProject = (project: ProjectItem) => {
    commitData((prev) => {
      const exists = prev.projects.some((p) => p.localId === project.localId);
      const nextProjects = exists
        ? prev.projects.map((p) => (p.localId === project.localId ? project : p))
        : [project, ...prev.projects];
      return { ...prev, projects: nextProjects };
    });
    scheduleAutoSync();
  };

  const handleSaveAd = (ad: AdItem) => {
    commitData((prev) => {
      const exists = prev.advertising.some((a) => a.localId === ad.localId);
      const nextAds = exists
        ? prev.advertising.map((a) => (a.localId === ad.localId ? ad : a))
        : [ad, ...prev.advertising];
      return { ...prev, advertising: nextAds };
    });
    scheduleAutoSync();
  };

  const handleSaveCallRecord = (record: CallRecordItem) => {
    commitData((prev) => {
      const exists = prev.callRecords.some((item) => item.localId === record.localId || item.client_uuid === record.client_uuid);
      const callRecords = exists
        ? prev.callRecords.map((item) => item.localId === record.localId || item.client_uuid === record.client_uuid ? record : item)
        : [record, ...prev.callRecords];
      return { ...prev, callRecords };
    });
    scheduleAutoSync();
  };

  const handleSavePayBoxService = (service: PayBoxServiceItem) => {
    commitData((prev) => {
      const exists = prev.payBoxServices.some((s) => s.localId === service.localId);
      const nextServices = exists
        ? prev.payBoxServices.map((s) => (s.localId === service.localId ? service : s))
        : [service, ...prev.payBoxServices];
      return { ...prev, payBoxServices: nextServices };
    });
    scheduleAutoSync();
  };

  const handleSavePayment = (payment: PaymentItem) => {
    commitData((prev) => {
      const exists = prev.payments.some((p) => p.localId === payment.localId);
      const nextPayments = exists
        ? prev.payments.map((p) => (p.localId === payment.localId ? payment : p))
        : [payment, ...prev.payments];
      return { ...prev, payments: nextPayments };
    });
    scheduleAutoSync();
  };

  const handleSaveTask = (task: TaskItem) => {
    commitData((prev) => {
      const exists = prev.tasks.some((t) => t.uuid === task.uuid);
      const nextTasks = exists
        ? prev.tasks.map((t) => (t.uuid === task.uuid ? task : t))
        : [task, ...prev.tasks];
      return {
        ...prev,
        tasks: nextTasks.filter((t) => !t.deleted_at || t.dirty),
      };
    });
    scheduleAutoSync();
  };

  const handleSaveCloudAgentTask = useCallback((task: CloudAgentTaskItem) => {
    commitData((prev) => {
      const index = prev.cloudAgentTasks.findIndex((item) =>
        item.localId === task.localId ||
        (task.clientUuid && item.clientUuid === task.clientUuid) ||
        (task.serverId && item.serverId === task.serverId),
      );
      if (index < 0) return { ...prev, cloudAgentTasks: [task, ...prev.cloudAgentTasks] };
      const next = [...prev.cloudAgentTasks];
      next[index] = { ...next[index], ...task, localId: next[index].localId };
      return { ...prev, cloudAgentTasks: next };
    });
  }, [commitData]);

  const handleQueueMailing = (campaign: MailingCampaignItem) => {
    const nextState: WorkspaceStoreData = {
      ...dataRef.current,
      mailingCampaigns: [campaign, ...dataRef.current.mailingCampaigns],
    };
    commitData(nextState);

    if (isOnline && nextState.credentials?.autoLaunchMailings && campaign.auto_launch) {
      void performSync('auto', nextState);
    }
  };

  const handleSaveSmsSettings = (smsSettings: SmsAlertSettings) => {
    commitData((prev) => ({
      ...prev,
      smsSettings,
    }));
    scheduleAutoSync();
  };

  const handleToggleAutoSync = (enabled: boolean) => {
    commitData((prev) => ({
      ...prev,
      credentials: prev.credentials
        ? { ...prev.credentials, autoSync: enabled }
        : prev.credentials,
    }));
  };

  const handleUpdateCredentials = async (creds: WpCredentials) => {
    const next: WorkspaceStoreData = {
      ...dataRef.current,
      credentials: creds,
      offlineModeAccepted: true,
    };
    commitData(next);
    if (isOnline) {
      await performSync('manual', next);
    }
  };

  const handleResetWorkspace = async () => {
    const fresh = structuredClone(INITIAL_WORKSPACE_DATA);
    commitData(fresh);
    setView('workspace');
    setOpenAccordion(null);
  };

  const toggleMainAccordion = (id: AccordionSectionId) => {
    setOpenAccordion((prev) => (prev === id ? null : id));
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Завантаження локальної бази…
      </div>
    );
  }

  if (!data.credentials && !data.offlineModeAccepted) {
    return (
      <LoginSetupScreen
        initialCredentials={data.credentials}
        isOnline={isOnline}
        onSaveAndSync={handleLoginAndSync}
        onEnterOffline={handleEnterOffline}
      />
    );
  }

  const freemiusCount = data.payments.filter((p) => p.method !== 'konvert').length;
  const openTasksCount = data.tasks.filter((t) => !t.deleted_at && t.status !== 'completed').length;
  const activeMailingsCount = data.mailingCampaigns.filter(
    (c) => c.status === 'running' || c.status === 'queued',
  ).length;

  const activeAdsCount = data.advertising.filter((a) => a.status === 'active').length;
  const projectsDirty = data.projects.filter((p) => p.dirty).length;
  const adsDirty = data.advertising.filter((a) => a.dirty).length;
  const paymentsDirty =
    data.payBoxServices.filter((s) => s.dirty).length +
    data.payments.filter((p) => p.dirty).length;
  const mailingsDirty = data.mailingCampaigns.filter(
    (c) => c.dirty || (c.status === 'queued_offline' && c.auto_launch),
  ).length;
  const callRecordsDirty = data.callRecords.filter((r) => r.dirty).length;
  const tasksDirty = data.tasks.filter((t) => t.dirty).length + data.cloudAgentTasks.filter((t) => t.status === 'queued_offline' || t.status === 'submitting').length;

  const ACCORDIONS: Array<{
    id: AccordionSectionId;
    title: string;
    subtitle: string;
    dirtyCount: number;
    icon: typeof FolderKanban;
  }> = [
    {
      id: 'projects',
      title: 'Проєкти',
      subtitle: `${data.projects.length} у базі`,
      dirtyCount: projectsDirty,
      icon: FolderKanban,
    },
    {
      id: 'advertising',
      title: 'Реклама',
      subtitle: `${data.advertising.length} блоків · активних: ${activeAdsCount}`,
      dirtyCount: adsDirty,
      icon: Megaphone,
    },
    {
      id: 'payments',
      title: 'Оплати',
      subtitle: `Послуги: ${data.payBoxServices.length} · Freemius: ${freemiusCount}`,
      dirtyCount: paymentsDirty,
      icon: CreditCard,
    },
    {
      id: 'mailings',
      title: 'Розсилки',
      subtitle:
        activeMailingsCount > 0
          ? `Списків: ${data.contactLists.length} · активних: ${activeMailingsCount}`
          : `Списків: ${data.contactLists.length}`,
      dirtyCount: mailingsDirty,
      icon: Send,
    },
    {
      id: 'calls',
      title: 'Обзвон',
      subtitle: `${data.callRecords.length} контактів`,
      dirtyCount: callRecordsDirty,
      icon: PhoneCall,
    },
    {
      id: 'tasks',
      title: 'Завдання',
      subtitle: `Активних: ${openTasksCount} із ${data.tasks.filter((t) => !t.deleted_at).length}`,
      dirtyCount: tasksDirty,
      icon: ListTodo,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Compact Sticky Mobile Header (<= 56px) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            {view === 'settings' ? (
              <button
                type="button"
                onClick={() => setView('workspace')}
                className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm font-bold text-slate-900 hover:bg-slate-100 cursor-pointer min-h-[40px]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Назад</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-bold shrink-0">
                  UA
                </span>
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5 min-w-0 leading-tight">
                    <span className="truncate text-sm font-bold text-slate-900">
                      Project Manager
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500">
                      v{APP_VERSION}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isOnline ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{isOnline ? 'Онлайн' : 'Офлайн'}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>

            <button
              type="button"
              onClick={() => void performSync('manual')}
              disabled={data.syncState.isSyncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer min-h-[40px] whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${data.syncState.isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{data.syncState.isSyncing ? 'Обмін…' : 'Синхр.'}</span>
              {pendingCount > 0 && (
                <span className="font-mono tabular-nums">({pendingCount})</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setView((v) => (v === 'settings' ? 'workspace' : 'settings'))}
              aria-label="Підключення та налаштування"
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border cursor-pointer ${
                view === 'settings'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Column Mobile-First Viewport */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-3.5 py-4 pb-10 sm:px-5 space-y-4">
        {appUpdate ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-bold text-slate-900">Доступна нова версія UA Project Manager v{appUpdate.version}</p>
              <p className="text-xs text-slate-600">Поточна версія: v{APP_VERSION}. Для APK Android відкриє системне підтвердження оновлення.</p>
              {updateError ? <p className="text-xs font-medium text-rose-700">{updateError}</p> : null}
            </div>
            <button type="button" onClick={() => void handleInstallUpdate()} disabled={installingUpdate} className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
              <RefreshCw className={`h-4 w-4 ${installingUpdate ? 'animate-spin' : ''}`} />{installingUpdate ? 'Завантаження…' : 'Оновити'}
            </button>
          </section>
        ) : null}
        {view === 'settings' ? (
          <SettingsAndGuideSection
            data={data}
            isOnline={isOnline}
            onUpdateCredentials={handleUpdateCredentials}
            onSaveSmsSettings={handleSaveSmsSettings}
            onSyncNow={() => void performSync('manual')}
            onResetWorkspace={handleResetWorkspace}
          />
        ) : (
          <>
            {/* Compact Sync Status Strip */}
            <section
              aria-label="Стан синхронізації"
              className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {data.syncState.lastSyncSuccess === true ? (
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : data.syncState.lastSyncSuccess === false ? (
                    <XCircle
                      className="h-4 w-4 text-rose-600 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : isOnline ? (
                    <Wifi
                      className="h-4 w-4 text-blue-700 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <WifiOff
                      className="h-4 w-4 text-amber-600 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900">
                      {data.syncState.isSyncing
                        ? 'Виконується обмін даними із сайтом…'
                        : data.syncState.lastSyncMessage}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                      <span>Обмін: {formatSyncDateTime(data.syncState.lastSyncAt)}</span>
                      {pendingCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-700">
                            у черзі офлайн: {pendingCount}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {data.credentials && (
                  <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer shrink-0 min-h-[32px]">
                    <input
                      type="checkbox"
                      checked={data.credentials.autoSync}
                      onChange={(e) => handleToggleAutoSync(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <span>Автообмін</span>
                  </label>
                )}
              </div>

              {!data.credentials && (
                <button
                  type="button"
                  onClick={() => setView('settings')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Підключити сайт WordPress у налаштуваннях →
                </button>
              )}
            </section>

            {/* 4 Vertical Accordion Sections: Проєкти, Оплати, Розсилки, Завдання */}
            <div className="space-y-3">
              {ACCORDIONS.map((item) => {
                const Icon = item.icon;
                const isOpen = openAccordion === item.id;

                return (
                  <section
                    key={item.id}
                    className={`overflow-hidden rounded-2xl border bg-white transition-colors ${
                      isOpen ? 'border-blue-300' : 'border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMainAccordion(item.id)}
                      aria-expanded={isOpen}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-4 text-left transition-colors cursor-pointer min-h-[64px] ${
                        isOpen ? 'bg-slate-900 text-white' : 'bg-white hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                            isOpen ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <div className="text-base font-bold tracking-tight">{item.title}</div>
                          <div
                            className={`flex flex-wrap items-center gap-1.5 text-xs tabular-nums ${
                              isOpen ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            <span>{item.subtitle}</span>
                            {item.dirtyCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-semibold ${
                                    isOpen ? 'text-amber-300' : 'text-amber-700'
                                  }`}
                                >
                                  очікує: {item.dirtyCount}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {isOpen ? (
                        <ChevronUp className="h-5 w-5 shrink-0 text-slate-200" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-200 bg-slate-50/50 p-3 sm:p-4">
                        {item.id === 'projects' && (
                          <ProjectsSection
                            projects={data.projects}
                            onSaveProject={handleSaveProject}
                          />
                        )}

                        {item.id === 'advertising' && (
                          <AdvertisingSection
                            ads={data.advertising}
                            projects={data.projects}
                            onSaveAd={handleSaveAd}
                          />
                        )}

                        {item.id === 'payments' && (
                          <PaymentsSection
                            services={data.payBoxServices}
                            payments={data.payments}
                            projects={data.projects}
                            onSaveService={handleSavePayBoxService}
                            onSavePayment={handleSavePayment}
                          />
                        )}

                        {item.id === 'mailings' && (
                          <MailingsSection
                            lists={data.contactLists}
                            templates={data.emailTemplates}
                            campaigns={data.mailingCampaigns}
                            isOnline={isOnline}
                            onQueueMailing={handleQueueMailing}
                            onRefreshProgress={() => void refreshMailingProgressNow()}
                          />
                        )}

                        {item.id === 'calls' && (
                          <CallListSection
                            callRecords={data.callRecords}
                            projects={data.projects}
                            ads={data.advertising}
                            onSave={handleSaveCallRecord}
                          />
                        )}

                        {item.id === 'tasks' && (
                          <TasksSection
                            tasks={data.tasks}
                            projects={data.projects}
                            onSaveTask={handleSaveTask}
                            cloudAgentTasks={data.cloudAgentTasks}
                            cloudAgentSites={data.cloudAgentSites}
                            credentials={data.credentials}
                            isOnline={isOnline}
                            onSaveCloudAgentTask={handleSaveCloudAgentTask}
                          />
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
