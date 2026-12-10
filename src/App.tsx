import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  FolderKanban,
  Home,
  ListTodo,
  Megaphone,
  RefreshCw,
  Send,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AdItem,
  EmailTemplateItem,
  MailingCampaignItem,
  PayBoxSettings,
  PaymentItem,
  ProjectItem,
  SectionId,
  SmsAlertSettings,
  TaskItem,
  WpCredentials,
  WorkspaceStoreData,
} from './types/uapm';
import {
  INITIAL_WORKSPACE_DATA,
  countPendingChanges,
  loadWorkspaceData,
  saveWorkspaceData,
} from './lib/storage';
import { checkServerReachable, pollMailingProgress, runFullSync } from './lib/wpClient';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LoginSetupScreen } from './components/LoginSetupScreen';
import { HomeDashboard } from './components/HomeDashboard';
import { ProjectsSection } from './components/sections/ProjectsSection';
import { PaymentsSection } from './components/sections/PaymentsSection';
import { AdvertisingSection } from './components/sections/AdvertisingSection';
import { TasksSection } from './components/sections/TasksSection';
import { MailingsSection } from './components/sections/MailingsSection';
import { SettingsAndGuideSection } from './components/SettingsAndGuideSection';

const SECTION_META: Array<{
  id: SectionId;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Головна', shortLabel: 'Головна', icon: Home },
  { id: 'projects', label: 'Проєкти', shortLabel: 'Проєкти', icon: FolderKanban },
  { id: 'payments', label: 'Оплати', shortLabel: 'Оплати', icon: CreditCard },
  { id: 'advertising', label: 'Реклама', shortLabel: 'Реклама', icon: Megaphone },
  { id: 'tasks', label: 'Задачі', shortLabel: 'Задачі', icon: ListTodo },
  { id: 'mailings', label: 'Розсилка', shortLabel: 'Розсилка', icon: Send },
  { id: 'settings', label: 'Підключення та гайд', shortLabel: 'Гайд', icon: Settings },
];

const MOBILE_PRIMARY_TABS: SectionId[] = [
  'projects',
  'payments',
  'advertising',
  'tasks',
  'mailings',
];

function formatShortTime(iso: string | null): string {
  if (!iso) return 'не було';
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
  const [section, setSection] = useState<SectionId>('home');
  const [data, setData] = useState<WorkspaceStoreData>(INITIAL_WORKSPACE_DATA);

  const dataRef = useRef<WorkspaceStoreData>(INITIAL_WORKSPACE_DATA);
  const syncLockRef = useRef(false);
  const prevOnlineRef = useRef(isOnline);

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

  // Initial load from IndexedDB / localStorage mirror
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
    };
  }, [performSync]);

  // Register Android FCM notifications after the saved WordPress connection is ready.
  useEffect(() => {
    const credentials = data.credentials;
    if (!hydrated || !credentials) return;
    let active = true;
    let stop: (() => void) | undefined;
    void import('./lib/pushNotifications').then(async ({ registerNativePush }) => {
      const cleanup = await registerNativePush(credentials);
      if (active) stop = cleanup;
      else cleanup();
    }).catch((error) => {
      console.warn('UA Project Manager push setup failed', error);
    });
    return () => {
      active = false;
      stop?.();
    };
  }, [hydrated, data.credentials?.siteUrl, data.credentials?.username, data.credentials?.appPassword]);

  // Trigger automatic sync immediately when internet returns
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

  // Background heartbeat: detect restored reachability / return from sleep and sync pending offline items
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

  const pendingBySection = useMemo<Record<SectionId, number>>(
    () => ({
      home: pendingCount,
      projects: data.projects.filter((p) => p.dirty).length,
      payments: data.payments.filter((p) => p.dirty).length + (data.payBoxSettings.dirty ? 1 : 0),
      advertising: data.advertising.filter((a) => a.dirty).length,
      tasks: data.tasks.filter((t) => t.dirty).length,
      mailings: data.mailingCampaigns.filter(
        (c) => c.dirty || (c.status === 'queued_offline' && c.auto_launch),
      ).length,
      settings: data.smsSettings.dirty ? 1 : 0,
    }),
    [data, pendingCount],
  );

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
  };

  const handleSavePayment = (payment: PaymentItem) => {
    commitData((prev) => {
      const exists = prev.payments.some((p) => p.localId === payment.localId);
      const nextPayments = exists
        ? prev.payments.map((p) => (p.localId === payment.localId ? payment : p))
        : [payment, ...prev.payments];
      return { ...prev, payments: nextPayments };
    });
  };

  const handleSavePayBoxSettings = (settings: PayBoxSettings) => {
    commitData((prev) => ({
      ...prev,
      payBoxSettings: settings,
    }));
  };

  const handleSaveSmsSettings = (smsSettings: SmsAlertSettings) => {
    commitData((prev) => ({
      ...prev,
      smsSettings,
    }));
  };

  const handleSaveAd = (ad: AdItem) => {
    commitData((prev) => {
      const exists = prev.advertising.some((a) => a.localId === ad.localId);
      const nextAds = exists
        ? prev.advertising.map((a) => (a.localId === ad.localId ? ad : a))
        : [ad, ...prev.advertising];
      return { ...prev, advertising: nextAds };
    });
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
  };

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

  const handleSaveTemplate = (template: EmailTemplateItem) => {
    commitData((prev) => {
      const exists = prev.emailTemplates.some((t) => t.localId === template.localId);
      const nextTemplates = exists
        ? prev.emailTemplates.map((t) => (t.localId === template.localId ? template : t))
        : [template, ...prev.emailTemplates];
      return { ...prev, emailTemplates: nextTemplates };
    });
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
    setSection('home');
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Завантаження локальної бази даних…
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

  const currentSectionTitle =
    SECTION_META.find((item) => item.id === section)?.label || 'UA Project Manager';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white font-bold text-xs tracking-wider shrink-0">
            UA
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-900">UA Project Manager</div>
            <div className="truncate text-xs text-slate-500">Offline Companion</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="Основна навігація">
          {SECTION_META.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const count = pendingBySection[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 && item.id !== 'home' && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-amber-300' : 'text-amber-700 font-semibold'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500 space-y-1">
          <div className="flex items-center gap-1.5 font-medium text-slate-700">
            <span
              className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-600' : 'bg-amber-500'}`}
              aria-hidden="true"
            />
            <span>{isOnline ? 'Онлайн' : 'Офлайн-режим'}</span>
          </div>
          <div className="truncate font-mono text-[11px]">
            {data.credentials?.siteUrl || 'Не підключено'}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        {/* Top Bar (Desktop + Mobile compact header) */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            {/* Left zone */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSection('home')}
                className="md:hidden inline-flex items-center gap-2 rounded-lg px-1 py-1 text-left cursor-pointer min-h-[40px]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-bold shrink-0">
                  UA
                </span>
                <span className="truncate text-sm font-bold text-slate-900">
                  {section === 'home' ? 'Project Manager' : currentSectionTitle}
                </span>
              </button>

              <div className="hidden md:block text-sm font-semibold text-slate-700 truncate">
                {currentSectionTitle}
              </div>
            </div>

            {/* Center/Right status & actions */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                {isOnline ? (
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                )}
                <span>Синхр.: {formatShortTime(data.syncState.lastSyncAt)}</span>
                {pendingCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700">у черзі {pendingCount}</span>
                  </>
                )}
              </div>

              <div className="hidden sm:block">
                <PWAInstallButton />
              </div>

              <button
                type="button"
                onClick={() => setSection('settings')}
                aria-label="Підключення та інструкція"
                className={`md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border cursor-pointer ${
                  section === 'settings'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => void performSync('manual')}
                disabled={data.syncState.isSyncing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[40px] whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${data.syncState.isSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {data.syncState.isSyncing ? 'Синхронізація…' : 'Синхронізувати'}
                </span>
                {pendingCount > 0 && (
                  <span className="font-mono tabular-nums">({pendingCount})</span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-5 pb-24 sm:px-6 md:py-8 md:pb-12">
          {section === 'home' && (
            <HomeDashboard
              data={data}
              isOnline={isOnline}
              onNavigate={setSection}
              onSyncNow={() => void performSync('manual')}
              onToggleAutoSync={handleToggleAutoSync}
            />
          )}

          {section === 'projects' && (
            <ProjectsSection projects={data.projects} onSaveProject={handleSaveProject} />
          )}

          {section === 'payments' && (
            <PaymentsSection
              payments={data.payments}
              projects={data.projects}
              payBoxSettings={data.payBoxSettings}
              onSavePayment={handleSavePayment}
              onSaveSettings={handleSavePayBoxSettings}
            />
          )}

          {section === 'advertising' && (
            <AdvertisingSection ads={data.advertising} onSaveAd={handleSaveAd} />
          )}

          {section === 'tasks' && (
            <TasksSection
              tasks={data.tasks}
              projects={data.projects}
              onSaveTask={handleSaveTask}
            />
          )}

          {section === 'mailings' && (
            <MailingsSection
              lists={data.contactLists}
              templates={data.emailTemplates}
              campaigns={data.mailingCampaigns}
              isOnline={isOnline}
              onQueueMailing={handleQueueMailing}
              onSaveTemplate={handleSaveTemplate}
              onRefreshProgress={() => void refreshMailingProgressNow()}
            />
          )}

          {section === 'settings' && (
            <SettingsAndGuideSection
              data={data}
              isOnline={isOnline}
              onUpdateCredentials={handleUpdateCredentials}
              onSaveSmsSettings={handleSaveSmsSettings}
              onSyncNow={() => void performSync('manual')}
              onResetWorkspace={handleResetWorkspace}
            />
          )}
        </main>

        {/* Mobile Bottom Thumb Navigation (5 core sections) */}
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
          aria-label="Мобільна навігація"
        >
          <div className="grid grid-cols-5 h-16">
            {MOBILE_PRIMARY_TABS.map((id) => {
              const meta = SECTION_META.find((m) => m.id === id)!;
              const Icon = meta.icon;
              const active = section === id;
              const count = pendingBySection[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
                    active ? 'text-blue-700 font-semibold' : 'text-slate-600'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="truncate max-w-full px-1">{meta.shortLabel}</span>
                  {count > 0 && (
                    <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

export default App;
