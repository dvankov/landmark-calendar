import {
  type AlertPriority,
  type Campaign,
  type ComputedAlert,
  type NotificationSettings,
  formatBgDate,
  getReadinessDeadlineIso,
} from '../types/campaign';

function parseIsoToUtcDay(iso: string): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function classifyPriority(daysDiff: number, isApproval = false): AlertPriority {
  if (daysDiff < 0) return 'critical';
  if (isApproval && daysDiff <= 3) return 'critical';
  if (daysDiff === 0) return 'today';
  return 'upcoming';
}

export function computeCampaignAlerts(
  campaigns: Campaign[],
  settings: NotificationSettings,
  referenceDateIso: string
): ComputedAlert[] {
  const refDay = parseIsoToUtcDay(referenceDateIso);
  if (refDay === null) return [];

  const maxLead = settings.leadDays.length > 0 ? Math.max(...settings.leadDays) : 7;
  const nowIso = new Date().toISOString();
  const readSet = new Set(settings.readAlertIds || []);
  const snoozeMap = settings.snoozedUntilMap || {};

  const alerts: ComputedAlert[] = [];

  for (const c of campaigns) {
    const pushAlert = (
      stage: ComputedAlert['stage'],
      stageLabel: string,
      targetDate: string,
      daysDiff: number,
      message: string,
      isApproval = false
    ) => {
      const id = `${c.id}__${stage}__${targetDate}`;
      const snoozedUntil = snoozeMap[id];
      const isSnoozedActive = Boolean(snoozedUntil && snoozedUntil > nowIso);

      alerts.push({
        id,
        campaignId: c.id,
        campaignTitle: c.title,
        campaignStatus: c.status,
        department: c.department,
        owner: c.owner,
        stage,
        stageLabel,
        targetDate,
        daysDiff,
        priority: classifyPriority(daysDiff, isApproval),
        message,
        isRead: readSet.has(id),
        snoozedUntil: isSnoozedActive ? snoozedUntil : undefined,
      });
    };

    // 1. Readiness deadline reminder (2 weeks before campaign start)
    const readinessDate = getReadinessDeadlineIso(c.launchDate);
    if (settings.alertOnPrepStart && readinessDate) {
      const prepDay = parseIsoToUtcDay(readinessDate);
      if (prepDay !== null) {
        const diff = prepDay - refDay;
        if (diff >= 0 && diff <= maxLead) {
          const msg =
            diff === 0
              ? `Днес е крайният срок за готовност на материалите (7 дни преди старта).`
              : `Крайният срок за готовност е след ${diff} ${diff === 1 ? 'ден' : 'дни'} (${formatBgDate(readinessDate)}).`;
          pushAlert('prep', 'Краен срок за готовност', readinessDate, diff, msg);
        } else if (settings.alertOnOverdue && diff < 0 && diff >= -14) {
          pushAlert(
            'overdue',
            'Отминал срок за готовност',
            readinessDate,
            diff,
            `Крайният срок за готовност беше преди ${Math.abs(diff)} дни (${formatBgDate(readinessDate)}).`
          );
        }
      }
    }

    // 2. Campaign Launch / Ad Start reminder
    if (settings.alertOnLaunch && c.launchDate) {
      const launchDay = parseIsoToUtcDay(c.launchDate);
      if (launchDay !== null) {
        const diff = launchDay - refDay;
        if (diff >= 0 && diff <= maxLead) {
          const msg =
            diff === 0
              ? `Днес е насроченият старт на рекламната кампания.`
              : `Старт на рекламата след ${diff} ${diff === 1 ? 'ден' : 'дни'} (${formatBgDate(c.launchDate)}).`;
          pushAlert('launch', 'Старт на реклама', c.launchDate, diff, msg);
        } else if (settings.alertOnOverdue && diff < 0 && diff >= -14) {
          pushAlert(
            'overdue',
            'Отминал старт на кампания',
            c.launchDate,
            diff,
            `Стартът на рекламата беше преди ${Math.abs(diff)} дни (${formatBgDate(c.launchDate)}).`
          );
        }
      }
    }

    // 3. Campaign End Date reminder (wrap-up / reporting)
    if (settings.alertOnLaunch && c.campaignEndDate) {
      const endDay = parseIsoToUtcDay(c.campaignEndDate);
      if (endDay !== null) {
        const diff = endDay - refDay;
        if (diff >= 0 && diff <= Math.min(maxLead, 3)) {
          const msg =
            diff === 0
              ? `Кампанията приключва днес (${formatBgDate(c.campaignEndDate)}).`
              : `Кампанията приключва след ${diff} ${diff === 1 ? 'ден' : 'дни'} (${formatBgDate(c.campaignEndDate)}).`;
          pushAlert('campaign_end', 'Край на кампанията', c.campaignEndDate, diff, msg);
        }
      }
    }

    // 4. Event / Publication Date reminder
    if (settings.alertOnEventDate && c.eventDate) {
      const eventDay = parseIsoToUtcDay(c.eventDate);
      if (eventDay !== null) {
        const diff = eventDay - refDay;
        if (diff >= 0 && diff <= maxLead) {
          const dateText = formatBgDate(c.eventDate);
          const msg =
            diff === 0
              ? `Днес е датата на събитието (${dateText}).`
              : `Събитието предстои след ${diff} ${diff === 1 ? 'ден' : 'дни'} (${dateText}).`;
          pushAlert('event', 'Дата на събитието', c.eventDate, diff, msg);
        }
      }
    }
  }

  // Sort: Critical first, then Today, then Upcoming, then by closest date
  const priorityOrder: Record<AlertPriority, number> = {
    critical: 0,
    today: 1,
    upcoming: 2,
  };

  return alerts.sort((a, b) => {
    if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    }
    return a.daysDiff - b.daysDiff;
  });
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

const DISPATCHED_SESSION_KEY = 'lc_dispatched_browser_alerts_v1';

function getDispatchedSet(): Set<string> {
  try {
    const raw = sessionStorage.getItem(DISPATCHED_SESSION_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function saveDispatchedSet(set: Set<string>): void {
  try {
    sessionStorage.setItem(DISPATCHED_SESSION_KEY, JSON.stringify(Array.from(set).slice(-120)));
  } catch {
    // ignore storage limits
  }
}

export function dispatchBrowserAlerts(alerts: ComputedAlert[], enabled: boolean): number {
  if (!enabled) return 0;
  if (getBrowserNotificationPermission() !== 'granted') return 0;

  const dispatched = getDispatchedSet();
  let sentCount = 0;

  const urgentAlerts = alerts
    .filter((a) => !a.isRead && !a.snoozedUntil && (a.priority === 'critical' || a.priority === 'today'))
    .slice(0, 3);

  for (const alert of urgentAlerts) {
    if (dispatched.has(alert.id)) continue;
    try {
      new Notification(`Landmark Creek · ${alert.stageLabel}`, {
        body: `${alert.campaignTitle} — ${alert.message}`,
        tag: alert.id,
        icon: '/assets/landmark-logo.png',
      });
      dispatched.add(alert.id);
      sentCount++;
    } catch {
      // Some sandboxed iframes block Notification constructor silently
    }
  }

  if (sentCount > 0) {
    saveDispatchedSet(dispatched);
  }
  return sentCount;
}

export function sendTestBrowserNotification(): boolean {
  if (getBrowserNotificationPermission() !== 'granted') return false;
  try {
    new Notification('Landmark Creek · Тестово известие', {
      body: 'Автоматичните браузър известия за рекламния календар са активни и работят коректно.',
      tag: `lc-test-${Date.now()}`,
      icon: '/assets/landmark-logo.png',
    });
    return true;
  } catch {
    return false;
  }
}
