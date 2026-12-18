export type AccordionSectionId = 'projects' | 'advertising' | 'payments' | 'mailings' | 'tasks' | 'calls';
export type ViewMode = 'workspace' | 'settings';
export type SectionId = 'projects' | 'payments' | 'advertising' | 'tasks' | 'mailings' | 'settings' | 'calls';

export interface WpCredentials {
  siteUrl: string;
  username: string;
  appPassword: string;
  autoSync: boolean;
  autoLaunchMailings: boolean;
  savedAt: string;
}

export interface ProjectItem {
  localId: string;
  id?: number;
  project_key: string;
  name: string;
  description: string;
  project_type: 'plugin' | 'theme' | 'service' | 'app' | 'other';
  status: 'active' | 'paused' | 'archived';
  version: string;
  website_url: string;
  site_page_url: string;
  github_url: string;
  wporg_url: string;
  price: string;
  support_email: string;
  all_projects_url: string;
  show_all_projects_link: boolean;
  project_banner_html: string;
  project_banner_visible: boolean;
  updated_at: string;
  dirty?: boolean;
}

export type PaymentMethodKind = 'freemius' | 'konvert' | 'other';
export type PaymentActivationState = 'pending' | 'active' | 'revoked';

export interface PaymentItem {
  localId: string;
  id?: number;
  source?: 'uapm_payment' | 'upb_license';
  project_id: number;
  project_name?: string;
  method: PaymentMethodKind;
  customer_email: string;
  activation_target: string;
  activation_type: 'domain' | 'email';
  amount: string;
  received_amount: string;
  currency: string;
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  activation_status: PaymentActivationState;
  environment?: 'production' | 'sandbox';
  notes?: string;
  updated_at: string;
  dirty?: boolean;
}

export interface PayBoxServiceItem {
  localId: string;
  id?: number;
  slug: string;
  name: string;
  enabled: boolean;
  price: string;
  currency: 'UAH' | 'USD' | 'EUR';
  term_days: string;
  description: string;
  freemius_enabled: boolean;
  freemius_product_id: string;
  freemius_plan_id: string;
  whitelist_emails: string;
  whitelist_domains: string;
  updated_at: string;
  dirty?: boolean;
}

export interface PayBoxSettings {
  freemius_enabled: boolean;
  konvert_enabled: boolean;
  konvert_default_url: string;
  konvert_payee: string;
  default_currency: 'UAH' | 'USD' | 'EUR';
  updated_at: string;
  dirty?: boolean;
}

export interface AdItem {
  localId: string;
  id?: number;
  advertiser_id?: number;
  advertiser_name: string;
  advertiser_email: string;
  advertiser_website?: string;
  advertiser_phone?: string;
  advertiser_viber?: string;
  advertiser_telegram?: string;
  project_ids?: number[];
  target_url: string;
  banner_image: string;
  banner_html: string;
  monthly_price: string;
  currency: string;
  status: 'active' | 'paused' | 'expired';
  start_date: string;
  end_date: string;
  updated_at: string;
  dirty?: boolean;
}

export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface TaskItem {
  uuid: string;
  id?: number;
  project_id: number;
  title: string;
  description: string;
  notes: string;
  executor: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string;
  completed_at: string;
  revision: number;
  updated_at: string;
  deleted_at?: string | null;
  dirty?: boolean;
}

export interface ContactListItem {
  id: number;
  source?: 'site_list' | 'contact_list';
  name: string;
  domain: string;
  emails_found: number;
  sites_count?: number;
  status: string;
  updated_at: string;
}

export interface CallRecordItem {
  localId: string;
  id?: number;
  client_uuid: string;
  revision: number;
  domain: string;
  country: string;
  site_type: string;
  email: string;
  phone: string;
  viber: string;
  telegram: string;
  whatsapp: string;
  socials: string;
  comments: string;
  project_id: number;
  advertiser_id: number;
  call_status: 'not_called' | 'no_answer' | 'talked' | 'viber' | 'messenger' | 'not_interested' | 'callback' | 'customer';
  done: boolean;
  last_call: string;
  next_call: string;
  reminder_date: string;
  deleted_at?: string | null;
  updated_at: string;
  dirty?: boolean;
}

export interface EmailTemplateItem {
  localId: string;
  id?: number;
  name: string;
  topic: string;
  subject: string;
  body: string;
  is_html: boolean;
  updated_at: string;
  dirty?: boolean;
}

export type MailingRunStatus =
  | 'queued_offline'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed';

export interface MailingCampaignItem {
  localId: string;
  id?: number;
  name: string;
  list_id: number;
  list_source?: 'site_list' | 'contact_list';
  list_name: string;
  template_id: number;
  template_name: string;
  auto_launch: boolean;
  status: MailingRunStatus;
  total: number;
  sent: number;
  failed: number;
  error_message?: string;
  created_at: string;
  updated_at: string;
  dirty?: boolean;
}

export interface SyncStatusState {
  lastSyncAt: string | null;
  lastSyncSuccess: boolean | null;
  lastSyncMessage: string;
  isSyncing: boolean;
  lastAppliedCount: number;
  lastSyncTrigger: 'auto' | 'manual' | 'initial' | null;
}

export type SmsGatewayProvider = 'turbosms' | 'smsfly';

export interface SmsAlertSettings {
  enabled: boolean;
  provider: SmsGatewayProvider;
  senderName: string;
  phones: string[];
  notifyFreemius: boolean;
  notifyKonvert: boolean;
  updated_at: string;
  dirty?: boolean;
}

export type CloudAgentTaskStatus = 'draft' | 'queued_offline' | 'submitting' | 'pending' | 'processing' | 'awaiting_approval' | 'completed' | 'failed' | 'rejected';

export interface CloudAgentPendingApproval {
  child_task_id: number;
  action: string;
  action_label: string;
  site: string;
  params: Record<string, unknown>;
  status: string;
}

export interface CloudAgentLogStep {
  kind: 'call' | 'result' | 'assistant';
  name?: string;
  data: unknown;
}

export interface CloudAgentTaskLog {
  id: number;
  client_uuid: string;
  site_id: string;
  status: CloudAgentTaskStatus;
  progress_note: string;
  provider: string;
  model: string;
  tool_ok: number;
  tool_failed: number;
  usage: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  backups: Array<{
    path?: string;
    backup_file?: string;
    created_at?: string;
  }>;
  steps: CloudAgentLogStep[];
  result: string;
  error: string;
  pending_approval: CloudAgentPendingApproval | null;
  created_at: string;
  updated_at: string;
}

export interface CloudAgentTaskItem {
  localId: string;
  clientUuid: string;
  serverId?: number;
  prompt: string;
  siteId: string;
  siteLabel: string;
  status: CloudAgentTaskStatus;
  progressNote?: string;
  provider?: string;
  model?: string;
  toolOk?: number;
  toolFailed?: number;
  totalTokens?: number;
  backupsCount?: number;
  pendingApproval?: CloudAgentPendingApproval | null;
  result: string;
  error: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface CloudAgentSite {
  site_id: string;
  label: string;
  url: string;
  main: boolean;
  connected: boolean;
}

export interface WorkspaceStoreData {
  credentials: WpCredentials | null;
  offlineModeAccepted: boolean;
  projects: ProjectItem[];
  payments: PaymentItem[];
  payBoxServices: PayBoxServiceItem[];
  payBoxSettings: PayBoxSettings;
  smsSettings: SmsAlertSettings;
  advertising: AdItem[];
  callRecords: CallRecordItem[];
  tasks: TaskItem[];
  cloudAgentTasks: CloudAgentTaskItem[];
  cloudAgentSites: CloudAgentSite[];
  contactLists: ContactListItem[];
  emailTemplates: EmailTemplateItem[];
  mailingCampaigns: MailingCampaignItem[];
  syncState: SyncStatusState;
}
