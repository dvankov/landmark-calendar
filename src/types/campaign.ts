import type { Timestamp } from 'firebase/firestore';

export const CAMPAIGN_STATUSES = [
  'Планира се',
  'В подготовка',
  'За одобрение',
  'Одобрена',
  'Публикувана',
  'Отложена',
  'Отменена',
] as const;

export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export type CampaignVisibility = 'team' | 'private';

export type ViewMode =
  | 'annual-calendar'
  | 'year'
  | 'table'
  | 'tasks'
  | 'notifications'
  | 'users';

export interface CampaignAttachment {
  id: string;
  description: string;
  url: string;
  notes?: string;
}

export interface Campaign {
  id: string;
  workspaceId: 'landmark-creek';
  visibility: CampaignVisibility;
  month: number; // 1-12
  year: number; // 2025-2035
  department: string;
  eventType: string;
  title: string;
  goal: string;
  contentFormats: string;
  attachments?: CampaignAttachment[];
  audience: string;
  target: CampaignTarget | '';
  channels: string[];
  owner: string;
  prepStartDate: string; // YYYY-MM-DD or ''
  launchDate: string; // YYYY-MM-DD or '' (Начало на кампанията)
  campaignEndDate: string; // YYYY-MM-DD or '' (Край на кампанията)
  eventDate: string; // YYYY-MM-DD or '' (Начало на събитието)
  eventEndDate: string; // YYYY-MM-DD or '' (Край на събитието)
  recurringYearly: boolean;
  recurringSeriesId?: string;
  budget: string; // Бюджет на кампанията
  completed: boolean; // Изпълнено
  approved: boolean; // Одобрено
  status: CampaignStatus;
  results: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CampaignInput = Omit<
  Campaign,
  'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'workspaceId'
>;

export interface CampaignVisualizationCard {
  id: string;
  imageUrl: string; // '' or compressed data:image/... URL
  planNote?: string;
  headline: string;
  description: string;
  ctaLabel: string;
}

export interface CampaignVisualization {
  campaignId: string;
  adType: 'feed' | 'story';
  feedFormat: 'single' | 'carousel' | 'video';
  device: 'desktop' | 'mobile';
  darkMode: boolean;
  showAllCarousel: boolean;
  aspectRatio: '1:1' | '4:5' | '1.91:1';
  pageName: string;
  pageAvatarUrl: string;
  sponsoredLabel: string;
  primaryText: string;
  websiteDomain: string;
  singleImageUrl: string;
  singlePlanNote?: string;
  videoDuration?: string;
  singleHeadline: string;
  singleDescription: string;
  singleCta: string;
  carouselCards: CampaignVisualizationCard[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export type CampaignVisualizationInput = Omit<
  CampaignVisualization,
  'campaignId' | 'updatedBy' | 'updatedAt'
>;

export interface TaskStage {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD or ''
  done: boolean;
}

export interface HotelTask {
  id: string;
  workspaceId: 'landmark-creek';
  visibility: CampaignVisibility;
  month: number; // 1-12
  year: number; // 2025-2035
  title: string; // Задача
  goal: string; // Цел на задачата
  department: string; // Отдел
  owner: string; // Отговорник
  taskDate: string; // YYYY-MM-DD or '' (Влиза в сила / Дата на задачата)
  recurringYearly: boolean; // Повтаря се всяка година
  stages: TaskStage[]; // Подетапи със срокове
  completed: boolean; // Изпълнено
  approved: boolean; // Одобрено
  notes: string; // Бележки за екипа
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type HotelTaskInput = Omit<HotelTask, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'workspaceId'>;

export const STAFF_ROLES = ['Управител', 'Мениджър', 'Служител'] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffMember {
  id: string;
  workspaceId: 'landmark-creek';
  fullName: string; // Двете имена
  department: string; // Отдел
  email1: string; // Мейл за известяване 1
  email2: string; // Мейл за известяване 2
  phone: string; // Телефон
  username: string; // Потребителско име за логин
  role: StaffRole; // Права: Управител / Мениджър / Служител
  hasPassword: boolean; // Дали е зададена парола за логин
  authUid?: string; // Firebase Auth UID за логин с потребителско име и парола
  isActive: boolean; // Дали профилът е активен (false = напуснал служител)
  deactivatedAt?: string; // YYYY-MM-DD дата на прехвърляне/деактивиране
  handedOverToStaffId?: string; // ID на служителя, поел задълженията
  handedOverToName?: string; // Име на служителя, поел задълженията
  mustChangePassword?: boolean; // Дали служителят може еднократно да смени паролата при първо влизане
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type StaffMemberInput = Omit<
  StaffMember,
  'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'workspaceId' | 'isActive'
> & {
  isActive?: boolean;
};

export interface StaffDirectoryEntry {
  id: string;
  workspaceId: 'landmark-creek';
  fullName: string;
  department: string;
  role: StaffRole;
}

export interface NotificationSettings {
  userId: string;
  browserEnabled: boolean;
  leadDays: number[];
  alertOnPrepStart: boolean;
  alertOnLaunch: boolean;
  alertOnEventDate: boolean;
  alertOnApprovalNeeded: boolean;
  alertOnOverdue: boolean;
  readAlertIds: string[];
  snoozedUntilMap: Record<string, string>;
}

export type AlertStage = 'prep' | 'launch' | 'campaign_end' | 'event' | 'approval' | 'overdue';
export type AlertPriority = 'critical' | 'today' | 'upcoming';

export interface ComputedAlert {
  id: string;
  campaignId: string;
  campaignTitle: string;
  campaignStatus: CampaignStatus;
  department: string;
  owner: string;
  stage: AlertStage;
  stageLabel: string;
  targetDate: string;
  daysDiff: number; // negative = overdue, 0 = today, positive = days until
  priority: AlertPriority;
  message: string;
  isRead: boolean;
  snoozedUntil?: string;
}

export interface StatusMeta {
  label: CampaignStatus;
  textClass: string;
  dotColor: string;
  surfaceClass: string;
  borderClass: string;
  shortDesc: string;
}

export const STATUS_META: Record<CampaignStatus, StatusMeta> = {
  'Планира се': {
    label: 'Планира се',
    textClass: 'text-[#475569]',
    dotColor: '#64748B',
    surfaceClass: 'bg-[#F1F5F9]',
    borderClass: 'border-[#CBD5E1]',
    shortDesc: 'Заложена в годишния план',
  },
  'В подготовка': {
    label: 'В подготовка',
    textClass: 'text-[#9A5B13]',
    dotColor: '#C27815',
    surfaceClass: 'bg-[#FEF6E8]',
    borderClass: 'border-[#F0D39E]',
    shortDesc: 'Изготвяне на визии и текстове',
  },
  'За одобрение': {
    label: 'За одобрение',
    textClass: 'text-[#8F6D2E]',
    dotColor: '#B8924A',
    surfaceClass: 'bg-[#FAF3E0]',
    borderClass: 'border-[#DFC68E]',
    shortDesc: 'Очаква потвърждение от мениджмънт',
  },
  'Одобрена': {
    label: 'Одобрена',
    textClass: 'text-[#0F6E67]',
    dotColor: '#0F766E',
    surfaceClass: 'bg-[#EAF6F5]',
    borderClass: 'border-[#A7DAD5]',
    shortDesc: 'Готова за насрочване и пускане',
  },
  'Публикувана': {
    label: 'Публикувана',
    textClass: 'text-[#1B6B4A]',
    dotColor: '#1E7A55',
    surfaceClass: 'bg-[#ECF7F1]',
    borderClass: 'border-[#A9D9BF]',
    shortDesc: 'Активна или успешно реализирана',
  },
  'Отложена': {
    label: 'Отложена',
    textClass: 'text-[#6B645C]',
    dotColor: '#78716C',
    surfaceClass: 'bg-[#F3F1EE]',
    borderClass: 'border-[#D6D1C9]',
    shortDesc: 'Временно преместена за по-късна дата',
  },
  'Отменена': {
    label: 'Отменена',
    textClass: 'text-[#9E2A30]',
    dotColor: '#B4343B',
    surfaceClass: 'bg-[#FDF0F0]',
    borderClass: 'border-[#EBBEC0]',
    shortDesc: 'Прекратена кампания',
  },
};

export interface MonthMeta {
  number: number;
  name: string;
  short: string;
  accentHex: string;
  season: string;
}

export const MONTHS_BG: MonthMeta[] = [
  { number: 1, name: 'Януари', short: 'Яну', accentHex: '#3B74B5', season: 'Зимен сезон' },
  { number: 2, name: 'Февруари', short: 'Фев', accentHex: '#6E9B56', season: 'Зимен сезон' },
  { number: 3, name: 'Март', short: 'Мар', accentHex: '#D18757', season: 'Пролетен сезон' },
  { number: 4, name: 'Април', short: 'Апр', accentHex: '#B89B22', season: 'Пролетен сезон' },
  { number: 5, name: 'Май', short: 'Май', accentHex: '#BA686E', season: 'Пролетен сезон' },
  { number: 6, name: 'Юни', short: 'Юни', accentHex: '#D97236', season: 'Летен сезон' },
  { number: 7, name: 'Юли', short: 'Юли', accentHex: '#8E73A3', season: 'Летен сезон' },
  { number: 8, name: 'Август', short: 'Авг', accentHex: '#C79214', season: 'Летен сезон' },
  { number: 9, name: 'Септември', short: 'Сеп', accentHex: '#5F7D34', season: 'Есенен сезон' },
  { number: 10, name: 'Октомври', short: 'Окт', accentHex: '#8C7E46', season: 'Есенен сезон' },
  { number: 11, name: 'Ноември', short: 'Ное', accentHex: '#C4581B', season: 'Есенен сезон' },
  { number: 12, name: 'Декември', short: 'Дек', accentHex: '#5A6577', season: 'Празничен сезон' },
];

export const DEPARTMENTS = [
  'Управител',
  'Маркетинг',
  'Ресторант',
  'Уелнес',
  'Рецепция',
  'Счетоводство',
  'Домакинство',
  'Поддръжка',
  'Хаускиипинг',
] as const;

export type Department = (typeof DEPARTMENTS)[number];

export function normalizeDepartment(rawDept: unknown): Department {
  const val = String(rawDept || '').trim().toLowerCase();
  if (val.includes('управит')) return 'Управител';
  if (val.includes('ресторант')) return 'Ресторант';
  if (val.includes('уелнес') || val.includes('спа')) return 'Уелнес';
  if (val.includes('рецепц') || val.includes('хотел')) return 'Рецепция';
  if (val.includes('счетовод')) return 'Счетоводство';
  if (val.includes('домакин')) return 'Домакинство';
  if (val.includes('поддръжк')) return 'Поддръжка';
  if (val.includes('хауски')) return 'Хаускиипинг';
  return 'Маркетинг';
}

export function normalizeOptionalDepartment(rawDept: unknown): Department | '' {
  const trimmed = String(rawDept || '').trim();
  if (!trimmed) return '';
  return normalizeDepartment(trimmed);
}

export const EVENT_TYPES = [
  'Празник',
  'Промоция / пакет',
  'Кампания',
  'Корпоративна кампания',
  'Специално събитие / СПА',
  'Зад кадър',
  'Имиджова',
  'Обратна връзка / Отзиви',
] as const;

export const CAMPAIGN_TARGETS = [
  'Комплекс',
  'Хотел',
  'Ресторант',
  'Уелнес',
] as const;

export type CampaignTarget = (typeof CAMPAIGN_TARGETS)[number];

export function normalizeTarget(rawTarget: unknown): CampaignTarget | '' {
  const val = String(rawTarget || '').trim();
  if ((CAMPAIGN_TARGETS as readonly string[]).includes(val)) {
    return val as CampaignTarget;
  }
  if (val === 'Настаняване') return 'Хотел';
  if (val === 'Бизнес клиенти') return 'Комплекс';
  return '';
}

export const CAMPAIGN_AUDIENCES = [
  'Бизнес пакетни',
  'Бизнес индивидуални',
  'Лични пакетни',
  'Лични индивидуални',
] as const;

export type CampaignAudience = (typeof CAMPAIGN_AUDIENCES)[number];

export function normalizeAudience(rawAudience: unknown): CampaignAudience | '' {
  const val = String(rawAudience || '').trim();
  if ((CAMPAIGN_AUDIENCES as readonly string[]).includes(val)) {
    return val as CampaignAudience;
  }
  return '';
}

export const CHANNELS_LIST = [
  'Meta',
  'Google Ads',
  'Уебсайт',
  'Бюлетин',
  'В хотела',
  'Viber',
  'Радио',
  'Публикация',
  'Награда',
] as const;

export type CommunicationChannel = (typeof CHANNELS_LIST)[number];

const CHANNEL_ALIAS_MAP: Record<string, CommunicationChannel> = {
  meta: 'Meta',
  facebook: 'Meta',
  instagram: 'Meta',
  'google ads': 'Google Ads',
  google: 'Google Ads',
  'уебсайт': 'Уебсайт',
  'бюлетин': 'Бюлетин',
  'имейл бюлетин': 'Бюлетин',
  'в хотела': 'В хотела',
  'печатни / в хотела': 'В хотела',
  viber: 'Viber',
  'радио': 'Радио',
  'публикация': 'Публикация',
  'награда': 'Награда',
};

export function normalizeChannels(rawChannels: unknown): CommunicationChannel[] {
  if (!Array.isArray(rawChannels)) return [];
  const selected = new Set<CommunicationChannel>();
  for (const item of rawChannels) {
    const key = String(item || '').trim().toLowerCase();
    const mapped = CHANNEL_ALIAS_MAP[key];
    if (mapped) selected.add(mapped);
  }
  return CHANNELS_LIST.filter((ch) => selected.has(ch));
}

export const DEFAULT_OWNERS = [
  'Александър Иванов',
  'Любомир Кръстев',
  'Николай Иванов',
  'Кристина Николова',
  'Мария Петрова',
] as const;

export const DEFAULT_NOTIFICATION_SETTINGS: Omit<NotificationSettings, 'userId'> = {
  browserEnabled: false,
  leadDays: [7, 3, 1, 0],
  alertOnPrepStart: true,
  alertOnLaunch: true,
  alertOnEventDate: true,
  alertOnApprovalNeeded: true,
  alertOnOverdue: true,
  readAlertIds: [],
  snoozedUntilMap: {},
};

// Synchronized verbatim with firebase-blueprint.json maxLength & pattern constraints
const DATE_REGEX = /^(|\d{4}-\d{2}-\d{2})$/;

export function deriveMonthYearFromDate(
  eventDate: string,
  fallbackMonth: number,
  fallbackYear: number,
  launchDate = ''
): { month: number; year: number } {
  const source =
    (eventDate && /^\d{4}-\d{2}-\d{2}$/.test(eventDate) && eventDate) ||
    (launchDate && /^\d{4}-\d{2}-\d{2}$/.test(launchDate) && launchDate) ||
    '';

  if (source) {
    const [y, m] = source.split('-').map(Number);
    return {
      month: Math.min(12, Math.max(1, m)),
      year: Math.min(2035, Math.max(2025, y)),
    };
  }

  return {
    month: Math.min(12, Math.max(1, Math.round(Number(fallbackMonth) || 1))),
    year: Math.min(2035, Math.max(2025, Math.round(Number(fallbackYear) || 2027))),
  };
}

export function normalizeOneDriveUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    const href = parsed.href;
    if (href.length < 10 || href.length > 1000 || /\s/.test(href)) return null;
    return href;
  } catch {
    return null;
  }
}

export function normalizeCampaignAttachments(rawAttachments: unknown): CampaignAttachment[] {
  if (!Array.isArray(rawAttachments)) return [];
  const result: CampaignAttachment[] = [];
  for (let i = 0; i < rawAttachments.length && result.length < 15; i++) {
    const item = rawAttachments[i] as Partial<CampaignAttachment> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const description = String(item.description || '').trim().slice(0, 160);
    const url = normalizeOneDriveUrl(String(item.url || ''));
    if (!description || !url) continue;
    const rawId = String(item.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    const notes = String(item.notes || '').trim().slice(0, 300);
    result.push({
      id: rawId || `att-${i + 1}`,
      description,
      url,
      notes,
    });
  }
  return result;
}

function sanitizeVisualizationDataUrl(raw: unknown, maxLen: number): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (!val.startsWith('data:image/') || val.length < 15 || val.length > maxLen) {
    return '';
  }
  return val;
}

export function sanitizeCampaignVisualizationPayload(
  input: Partial<CampaignVisualizationInput>
): CampaignVisualizationInput {
  const adType: 'feed' | 'story' = input.adType === 'story' ? 'story' : 'feed';
  const feedFormat: 'single' | 'carousel' | 'video' =
    input.feedFormat === 'carousel'
      ? 'carousel'
      : input.feedFormat === 'video'
        ? 'video'
        : 'single';
  const device: 'desktop' | 'mobile' = input.device === 'mobile' ? 'mobile' : 'desktop';
  const aspectRatio: '1:1' | '4:5' | '1.91:1' =
    input.aspectRatio === '4:5' || input.aspectRatio === '1.91:1' ? input.aspectRatio : '1:1';

  const rawDuration = String(input.videoDuration || '').trim().slice(0, 16);
  const videoDuration = /^\d{1,2}:\d{2}$/.test(rawDuration) ? rawDuration : '';

  const clampCount = (n: unknown, fallback: number) => {
    const num = Math.round(Number(n));
    if (!Number.isFinite(num)) return fallback;
    return Math.min(1_000_000, Math.max(0, num));
  };

  const rawCards = Array.isArray(input.carouselCards) ? input.carouselCards : [];
  const carouselCards: CampaignVisualizationCard[] = rawCards.slice(0, 10).map((card, i) => {
    const rawId = String(card?.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    return {
      id: rawId || `card-${i + 1}`,
      imageUrl: sanitizeVisualizationDataUrl(card?.imageUrl, 85_000),
      planNote: String(card?.planNote || '').trim().slice(0, 500),
      headline: String(card?.headline || '').trim().slice(0, 120),
      description: String(card?.description || '').trim().slice(0, 180),
      ctaLabel: String(card?.ctaLabel || 'Научи повече').trim().slice(0, 40) || 'Научи повече',
    };
  });

  return {
    adType,
    feedFormat,
    device,
    darkMode: Boolean(input.darkMode),
    showAllCarousel: input.showAllCarousel !== false,
    aspectRatio,
    pageName: String(input.pageName || 'Landmark Creek Hotel & Wellness').trim().slice(0, 100),
    pageAvatarUrl: sanitizeVisualizationDataUrl(input.pageAvatarUrl, 25_000),
    sponsoredLabel: String(input.sponsoredLabel || 'Спонсорирано').trim().slice(0, 40) || 'Спонсорирано',
    primaryText: String(input.primaryText || '').slice(0, 1500),
    websiteDomain: String(input.websiteDomain || 'landmarkhotel.bg').trim().slice(0, 120),
    singleImageUrl: sanitizeVisualizationDataUrl(input.singleImageUrl, 160_000),
    singlePlanNote: String(input.singlePlanNote || '').trim().slice(0, 500),
    videoDuration,
    singleHeadline: String(input.singleHeadline || '').trim().slice(0, 120),
    singleDescription: String(input.singleDescription || '').trim().slice(0, 240),
    singleCta: String(input.singleCta || 'Резервирай').trim().slice(0, 40) || 'Резервирай',
    carouselCards,
    likesCount: clampCount(input.likesCount, 42),
    commentsCount: clampCount(input.commentsCount, 8),
    sharesCount: clampCount(input.sharesCount, 3),
  };
}

export function sanitizeCampaignPayload(input: CampaignInput): CampaignInput {
  const cleanDate = (val: string) => {
    const trimmed = (val || '').trim().slice(0, 10);
    return DATE_REGEX.test(trimmed) ? trimmed : '';
  };

  const status: CampaignStatus = CAMPAIGN_STATUSES.includes(input.status)
    ? input.status
    : 'Планира се';

  const channels = normalizeChannels(input.channels);
  const attachments = normalizeCampaignAttachments(input.attachments);
  const launchDate = cleanDate(input.launchDate);
  const prepStartDate = getReadinessDeadlineIso(launchDate);
  const campaignEndDate = cleanDate(input.campaignEndDate);
  const eventDate = cleanDate(input.eventDate);
  const eventEndDate = cleanDate(input.eventEndDate);
  const { month, year } = deriveMonthYearFromDate(eventDate, input.month, input.year, launchDate);

  return {
    visibility: input.visibility === 'private' ? 'private' : 'team',
    month,
    year,
    department: normalizeOptionalDepartment(input.department),
    eventType: (input.eventType || '').trim().slice(0, 80),
    title: (input.title || 'Нова кампания').trim().slice(0, 200) || 'Нова кампания',
    goal: (input.goal || '').trim().slice(0, 600),
    contentFormats: (input.contentFormats || '').trim().slice(0, 1000),
    attachments,
    audience: (input.audience || '').trim().slice(0, 200),
    target: normalizeTarget(input.target),
    channels,
    owner: normalizeOwnerName(input.owner || '').slice(0, 100),
    prepStartDate,
    launchDate,
    campaignEndDate,
    eventDate,
    eventEndDate,
    recurringYearly: Boolean(input.recurringYearly),
    recurringSeriesId: String(input.recurringSeriesId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128),
    budget: (input.budget || '').trim().slice(0, 60),
    completed: Boolean(input.completed),
    approved: Boolean(input.approved),
    status,
    results: (input.results || '').trim().slice(0, 1000),
    notes: (input.notes || '').trim().slice(0, 1000),
  };
}

export function normalizeTaskStages(rawStages: unknown): TaskStage[] {
  if (!Array.isArray(rawStages)) return [];
  const result: TaskStage[] = [];
  for (let i = 0; i < rawStages.length && result.length < 20; i++) {
    const item = rawStages[i] as Partial<TaskStage> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const title = String(item.title || '').trim().slice(0, 160);
    const trimmedDate = String(item.dueDate || '').trim().slice(0, 10);
    const dueDate = DATE_REGEX.test(trimmedDate) ? trimmedDate : '';
    if (!title && !dueDate) continue;
    const rawId = String(item.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    result.push({
      id: rawId || `st-${i + 1}`,
      title,
      dueDate,
      done: Boolean(item.done),
    });
  }
  return result;
}

export function sanitizeTaskPayload(input: HotelTaskInput): HotelTaskInput {
  const trimmedDate = (input.taskDate || '').trim().slice(0, 10);
  const taskDate = DATE_REGEX.test(trimmedDate) ? trimmedDate : '';
  const { month, year } = deriveMonthYearFromDate(taskDate, input.month, input.year);

  const stages = normalizeTaskStages(input.stages);

  return {
    visibility: input.visibility === 'private' ? 'private' : 'team',
    month,
    year,
    title: (input.title || 'Нова задача').trim().slice(0, 200) || 'Нова задача',
    goal: (input.goal || '').trim().slice(0, 600),
    department: normalizeDepartment(input.department),
    owner: normalizeOwnerName(input.owner || '').slice(0, 100),
    taskDate,
    recurringYearly: Boolean(input.recurringYearly),
    stages,
    completed: Boolean(input.completed) && stages.every((st) => st.done),
    approved: Boolean(input.approved),
    notes: (input.notes || '').trim().slice(0, 1000),
  };
}

export function normalizeStaffRole(rawRole: unknown): StaffRole {
  const val = String(rawRole || '').trim();
  return (STAFF_ROLES as readonly string[]).includes(val) ? (val as StaffRole) : 'Служител';
}

export function sanitizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9._@-]/g, '')
    .slice(0, 60);
}

export function usernameToAuthEmail(rawUsername: string): string {
  const clean = sanitizeUsername(rawUsername);
  if (!clean) return '';
  return clean.includes('@') ? clean : `${clean}@staff.landmarkcreek.local`;
}

export function isValidAuthEmail(email: string): boolean {
  if (!email || email.length > 200) return false;
  return /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(
    email
  ) && !email.includes('..');
}

export function canonicalLoginKey(rawUsername: string): string {
  const clean = sanitizeUsername(rawUsername);
  if (!clean) return '';
  if (!clean.includes('@') && /^[0-9._-]+$/.test(clean)) {
    const digits = clean.replace(/\D/g, '');
    if (/^0\d{9}$/.test(digits)) {
      return `359${digits.slice(1)}`;
    }
    if (/^00359\d{9}$/.test(digits)) {
      return `359${digits.slice(5)}`;
    }
    if (/^359\d{9}$/.test(digits)) {
      return digits;
    }
  }
  return clean;
}

export function buildLoginEmailCandidates(rawUsername: string): string[] {
  const clean = sanitizeUsername(rawUsername);
  if (!clean) return [];

  const candidates: string[] = [];
  const add = (val: string) => {
    const email = usernameToAuthEmail(val);
    if (email && isValidAuthEmail(email) && !candidates.includes(email)) {
      candidates.push(email);
    }
  };

  add(clean);

  // Support interchangeable Bulgarian phone formats (+359..., 359..., 00359..., 089...)
  if (!clean.includes('@')) {
    const digits = clean.replace(/\D/g, '');
    if (digits && digits !== clean) {
      add(digits);
    }
    if (/^0\d{9}$/.test(digits)) {
      add(`359${digits.slice(1)}`);
    } else if (/^359\d{9}$/.test(digits)) {
      add(`0${digits.slice(3)}`);
    } else if (/^00359\d{9}$/.test(digits)) {
      add(`359${digits.slice(5)}`);
      add(`0${digits.slice(5)}`);
    }
  }

  return candidates;
}

const LATIN_TO_CYRILLIC_LOOKALIKES: Record<string, string> = {
  a: 'а',
  e: 'е',
  o: 'о',
  p: 'р',
  c: 'с',
  x: 'х',
  y: 'у',
  k: 'к',
  m: 'м',
  t: 'т',
  h: 'н',
  b: 'в',
};

function baseNormalizeOwnerName(raw: string): string {
  return String(raw || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\s\u00A0]+/g, ' ')
    .trim();
}

function baseOwnerComparisonKey(raw: string): string {
  return baseNormalizeOwnerName(raw)
    .toLocaleLowerCase('bg')
    .replace(/[aeopcxykmthb]/g, (ch) => LATIN_TO_CYRILLIC_LOOKALIKES[ch] || ch);
}

const OWNER_NAME_CORRECTIONS: Record<string, string> = {
  'любомир христев': 'Любомир Христов',
};

export function hasOwnerNameCorrection(raw: string): boolean {
  const cleaned = baseNormalizeOwnerName(raw);
  if (!cleaned) return false;
  return Boolean(OWNER_NAME_CORRECTIONS[baseOwnerComparisonKey(cleaned)]);
}

export function normalizeOwnerName(raw: string): string {
  const cleaned = baseNormalizeOwnerName(raw);
  if (!cleaned) return '';
  return OWNER_NAME_CORRECTIONS[baseOwnerComparisonKey(cleaned)] || cleaned;
}

export function ownerComparisonKey(raw: string): string {
  return baseOwnerComparisonKey(normalizeOwnerName(raw));
}

export function sanitizeStaffPayload(input: StaffMemberInput): StaffMemberInput {
  const cleanDate = (val?: string) => {
    const trimmed = String(val || '').trim().slice(0, 10);
    return DATE_REGEX.test(trimmed) ? trimmed : '';
  };

  const clean: StaffMemberInput = {
    fullName: normalizeOwnerName(input.fullName || '').slice(0, 120),
    department: normalizeDepartment(input.department),
    email1: (input.email1 || '').trim().toLowerCase().slice(0, 200),
    email2: (input.email2 || '').trim().toLowerCase().slice(0, 200),
    phone: (input.phone || '').trim().slice(0, 40),
    username: sanitizeUsername(input.username),
    role: normalizeStaffRole(input.role),
    hasPassword: Boolean(input.hasPassword),
    isActive: input.isActive !== false,
  };
  if (input.authUid) {
    clean.authUid = String(input.authUid).trim().slice(0, 128);
  }
  if (input.deactivatedAt !== undefined) {
    clean.deactivatedAt = cleanDate(input.deactivatedAt);
  }
  if (input.handedOverToStaffId !== undefined) {
    clean.handedOverToStaffId = String(input.handedOverToStaffId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128);
  }
  if (input.handedOverToName !== undefined) {
    clean.handedOverToName = normalizeOwnerName(input.handedOverToName || '').slice(0, 120);
  }
  if (input.mustChangePassword !== undefined) {
    clean.mustChangePassword = Boolean(input.mustChangePassword);
  }
  return clean;
}

function getMonthEndIso(year: number, month: number): string {
  const safeYear = Math.min(2035, Math.max(2025, Math.round(Number(year) || 2027)));
  const safeMonth = Math.min(12, Math.max(1, Math.round(Number(month) || 1)));
  const lastDay = new Date(safeYear, safeMonth, 0).getDate();
  return `${safeYear}-${String(safeMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function getLatestValidIso(candidates: (string | undefined)[]): string {
  let latest = '';
  for (const val of candidates) {
    const trimmed = String(val || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed) && trimmed > latest) {
      latest = trimmed;
    }
  }
  return latest;
}

export function getCampaignCutoffDate(campaign: Campaign): string {
  const latest = getLatestValidIso([
    campaign.eventEndDate,
    campaign.eventDate,
    campaign.campaignEndDate,
    campaign.launchDate,
  ]);
  return latest || getMonthEndIso(campaign.year, campaign.month);
}

export function getTaskCutoffDate(task: HotelTask): string {
  const latest = getLatestValidIso([
    task.taskDate,
    ...(task.stages || []).map((st) => st.dueDate),
  ]);
  return latest || getMonthEndIso(task.year, task.month);
}

export function shouldHandoverCampaign(
  campaign: Campaign,
  fromName: string,
  handoverDate: string
): boolean {
  const fromKey = ownerComparisonKey(fromName);
  if (!fromKey || !/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) return false;
  if (ownerComparisonKey(campaign.owner) !== fromKey) return false;
  if (campaign.status === 'Отменена') return false;
  return getCampaignCutoffDate(campaign) >= handoverDate;
}

export type TaskHandoverAction = 'transfer' | 'split-recurring' | 'keep' | 'unrelated';

export function classifyTaskForHandover(
  task: HotelTask,
  fromName: string,
  handoverDate: string
): TaskHandoverAction {
  const fromKey = ownerComparisonKey(fromName);
  if (!fromKey || !/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) return 'unrelated';
  if (ownerComparisonKey(task.owner) !== fromKey) return 'unrelated';
  if (getTaskCutoffDate(task) >= handoverDate) {
    return 'transfer';
  }
  if (task.recurringYearly) {
    const nextYear = getNextRecurringTaskYear(task, handoverDate);
    if (nextYear !== null) {
      return 'split-recurring';
    }
  }
  return 'keep';
}

export function getNextRecurringTaskYear(task: HotelTask, handoverDate: string): number | null {
  if (!task.recurringYearly || !/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) return null;
  const handoverYear = Number(handoverDate.slice(0, 4));
  const startYear = Math.max(task.year + 1, handoverYear);
  for (let yr = startYear; yr <= 2035; yr++) {
    const projected = projectTaskForYear(task, yr);
    if (getTaskCutoffDate(projected) >= handoverDate) {
      return yr;
    }
  }
  return null;
}

export function formatBgDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}`;
}

export function formatBgDateRange(startIso: string, endIso?: string): string {
  const hasStart = Boolean(startIso && /^\d{4}-\d{2}-\d{2}$/.test(startIso));
  const hasEnd = Boolean(endIso && /^\d{4}-\d{2}-\d{2}$/.test(endIso));
  if (!hasStart && !hasEnd) return '—';
  if (hasStart && (!hasEnd || startIso === endIso)) return formatBgDate(startIso);
  if (!hasStart && hasEnd) return formatBgDate(endIso!);
  return `${formatBgDate(startIso)} – ${formatBgDate(endIso!)}`;
}

export function shiftIsoYear(isoDate: string, yearDelta: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || yearDelta === 0) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const nextYear = y + yearDelta;
  const maxDay = new Date(nextYear, m, 0).getDate();
  const safeDay = Math.min(d, maxDay);
  return `${nextYear}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

export function buildCopiedCampaignForYear(
  source: Campaign,
  targetYear: number
): CampaignInput {
  const delta = targetYear - source.year;
  const nextLaunchDate = shiftIsoYear(source.launchDate, delta);
  const nextCampaignEndDate = shiftIsoYear(source.campaignEndDate, delta);
  const nextEventDate = shiftIsoYear(source.eventDate, delta);
  const { month, year } = deriveMonthYearFromDate(
    nextEventDate,
    source.month,
    targetYear,
    nextLaunchDate
  );

  return sanitizeCampaignPayload({
    visibility: source.visibility,
    month,
    year,
    department: source.department,
    eventType: source.eventType,
    title: source.title,
    goal: source.goal,
    contentFormats: source.contentFormats,
    attachments: normalizeCampaignAttachments(source.attachments),
    audience: source.audience,
    target: source.target,
    channels: [...source.channels],
    owner: source.owner,
    prepStartDate: getReadinessDeadlineIso(nextLaunchDate),
    launchDate: nextLaunchDate,
    campaignEndDate: nextCampaignEndDate,
    eventDate: nextEventDate,
    eventEndDate: '',
    recurringYearly: false,
    recurringSeriesId: '',
    budget: source.budget,
    completed: false,
    approved: false,
    status: 'Планира се',
    results: '',
    notes: source.notes,
  });
}

export function projectTaskForYear(task: HotelTask, targetYear: number): HotelTask {
  if (!task.recurringYearly || task.year === targetYear) return task;
  const delta = targetYear - task.year;
  return {
    ...task,
    year: targetYear,
    taskDate: shiftIsoYear(task.taskDate, delta),
    stages: task.stages.map((st) => ({
      ...st,
      dueDate: shiftIsoYear(st.dueDate, delta),
      done: false,
    })),
    completed: false,
    approved: false,
  };
}

export function expandIsoDateRange(startIso: string, endIso?: string, maxDays = 45): string[] {
  if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return [];
  if (!endIso || !/^\d{4}-\d{2}-\d{2}$/.test(endIso) || endIso <= startIso) {
    return [startIso];
  }
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  const totalDays = Math.min(maxDays, Math.floor((endUtc - startUtc) / 86_400_000) + 1);
  const result: string[] = [];
  for (let i = 0; i < totalDays; i++) {
    const dt = new Date(startUtc + i * 86_400_000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    result.push(`${y}-${m}-${d}`);
  }
  return result;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function subtractDaysIso(isoDate: string, days: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getReadinessDeadlineIso(launchDate: string): string {
  return subtractDaysIso(launchDate, 7);
}

export function formatBudgetEur(rawBudget?: string): string {
  const trimmed = (rawBudget || '').trim();
  if (!trimmed) return '0.00 €';

  // If the user explicitly entered another currency (e.g. лв., BGN, USD, $), keep it verbatim
  if (/(лв|bgn|usd|\$)/i.test(trimmed)) {
    return trimmed;
  }

  // Strip optional € / EUR suffix and whitespace to parse numeric amounts cleanly
  const cleaned = trimmed
    .replace(/(€|eur)/gi, '')
    .replace(/\s+/g, '')
    .replace(',', '.');

  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned);
    if (Number.isFinite(num)) {
      const [intPart, decPart] = num.toFixed(2).split('.');
      const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      return `${grouped}.${decPart} €`;
    }
  }

  return trimmed.includes('€') ? trimmed : `${trimmed} €`;
}

export function getCampaignDurationDays(
  launchDate?: string,
  campaignEndDate?: string
): number | null {
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  const start = (launchDate || '').trim();
  const end = (campaignEndDate || '').trim();
  if (!isoRe.test(start)) return null;
  if (isoRe.test(end)) {
    if (end < start) return null;
    const [sy, sm, sd] = start.split('-').map(Number);
    const [ey, em, ed] = end.split('-').map(Number);
    return Math.floor((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000) + 1;
  }
  return 1;
}

export function compareCampaignsChronologically(
  a: Pick<
    Campaign,
    'year' | 'month' | 'launchDate' | 'campaignEndDate' | 'eventDate' | 'eventEndDate' | 'prepStartDate' | 'title'
  >,
  b: Pick<
    Campaign,
    'year' | 'month' | 'launchDate' | 'campaignEndDate' | 'eventDate' | 'eventEndDate' | 'prepStartDate' | 'title'
  >
): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;

  const startA = a.launchDate || a.eventDate || a.prepStartDate || '9999-99-99';
  const startB = b.launchDate || b.eventDate || b.prepStartDate || '9999-99-99';
  if (startA !== startB) return startA.localeCompare(startB);

  const durA =
    getCampaignDurationDays(a.launchDate || a.eventDate, a.campaignEndDate || a.eventEndDate) ?? 0;
  const durB =
    getCampaignDurationDays(b.launchDate || b.eventDate, b.campaignEndDate || b.eventEndDate) ?? 0;
  if (durA !== durB) return durB - durA;

  return a.title.localeCompare(b.title, 'bg');
}
