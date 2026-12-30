import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  formatBgDate,
  getTodayIso,
  type Campaign,
  type ComputedAlert,
  type NotificationSettings,
} from '../types/campaign';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendTestBrowserNotification,
} from '../lib/notifications';
import { BgDateInput } from './BgDateInput';

interface NotificationsViewProps {
  alerts: ComputedAlert[];
  campaigns: Campaign[];
  settings: NotificationSettings;
  referenceDate: string;
  onChangeReferenceDate: (isoDate: string) => void;
  onUpdateSettings: (next: NotificationSettings) => Promise<void>;
  onOpenCampaign: (campaign: Campaign) => void;
  onRunManualCheck: () => void;
  onNotifyToast: (type: 'success' | 'info' | 'error', message: string) => void;
}

const LEAD_DAY_OPTIONS = [14, 7, 3, 1, 0];

const DATE_PRESETS = [
  { label: 'Днес', value: () => getTodayIso() },
  { label: 'Св. Валентин 2027', value: () => '2027-02-11' },
  { label: 'Великден 2027', value: () => '2027-04-28' },
  { label: 'Лято / Басейн 2027', value: () => '2027-06-02' },
  { label: 'Black Friday 2027', value: () => '2027-11-20' },
];

export function NotificationsView({
  alerts,
  campaigns,
  settings,
  referenceDate,
  onChangeReferenceDate,
  onUpdateSettings,
  onOpenCampaign,
  onRunManualCheck,
  onNotifyToast,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<'active' | 'archive'>('active');
  const [permission, setPermission] = useState(() => getBrowserNotificationPermission());
  const [saving, setSaving] = useState(false);

  const campaignMap = useMemo(() => new Map(campaigns.map((c) => [c.id, c])), [campaigns]);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => !a.isRead && !a.snoozedUntil),
    [alerts]
  );

  const archivedAlerts = useMemo(
    () => alerts.filter((a) => a.isRead || Boolean(a.snoozedUntil)),
    [alerts]
  );

  const groupedActive = useMemo(
    () => ({
      critical: activeAlerts.filter((a) => a.priority === 'critical'),
      today: activeAlerts.filter((a) => a.priority === 'today'),
      upcoming: activeAlerts.filter((a) => a.priority === 'upcoming'),
    }),
    [activeAlerts]
  );

  const saveSettings = async (patch: Partial<NotificationSettings>, successMsg?: string) => {
    setSaving(true);
    try {
      await onUpdateSettings({ ...settings, ...patch });
      if (successMsg) onNotifyToast('success', successMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowser = async () => {
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      await saveSettings({ browserEnabled: true }, 'Браузър известията са активирани.');
      sendTestBrowserNotification();
    } else if (result === 'denied') {
      onNotifyToast(
        'error',
        'Браузърът блокира известията. Разрешете ги от иконата за настройки до адреса.'
      );
    } else {
      onNotifyToast('info', 'Този браузър или прозорец не поддържа системни нотификации.');
    }
  };

  const handleToggleBrowser = async () => {
    if (!settings.browserEnabled && permission !== 'granted') {
      await handleEnableBrowser();
      return;
    }
    await saveSettings(
      { browserEnabled: !settings.browserEnabled },
      !settings.browserEnabled
        ? 'Браузър известията са включени.'
        : 'Браузър известията са изключени.'
    );
  };

  const handleTestNotification = () => {
    if (permission !== 'granted') {
      void handleEnableBrowser();
      return;
    }
    const ok = sendTestBrowserNotification();
    if (ok) {
      onNotifyToast('success', 'Изпратено е тестово браузър известие.');
    } else {
      onNotifyToast('error', 'Неуспешно изпращане на браузър известие в тази среда.');
    }
  };

  const handleToggleLeadDay = async (day: number) => {
    const exists = settings.leadDays.includes(day);
    const next = exists
      ? settings.leadDays.filter((d) => d !== day)
      : [...settings.leadDays, day].sort((a, b) => b - a);
    if (next.length === 0) {
      onNotifyToast('info', 'Оставете поне един праг за напомняне.');
      return;
    }
    await saveSettings({ leadDays: next });
  };

  const handleMarkRead = async (alertId: string) => {
    const nextRead = Array.from(new Set([...settings.readAlertIds, alertId]));
    await saveSettings({ readAlertIds: nextRead });
  };

  const handleMarkAllRead = async () => {
    const nextRead = Array.from(
      new Set([...settings.readAlertIds, ...activeAlerts.map((a) => a.id)])
    );
    await saveSettings(
      { readAlertIds: nextRead },
      'Всички активни известия са отбелязани като прочетени.'
    );
  };

  const handleSnooze = async (alertId: string) => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await saveSettings(
      { snoozedUntilMap: { ...settings.snoozedUntilMap, [alertId]: tomorrow } },
      'Известието е отложено за 24 часа.'
    );
  };

  const handleRestoreAlert = async (alertId: string) => {
    const nextRead = settings.readAlertIds.filter((id) => id !== alertId);
    const nextSnooze = { ...settings.snoozedUntilMap };
    delete nextSnooze[alertId];
    await saveSettings({ readAlertIds: nextRead, snoozedUntilMap: nextSnooze });
  };

  const renderAlertCard = (alert: ComputedAlert, isArchived = false) => {
    const camp = campaignMap.get(alert.campaignId);

    const priorityLabel =
      alert.priority === 'critical'
        ? 'Спешно'
        : alert.priority === 'today'
          ? 'Днес'
          : 'Предстоящо';

    const priorityColor =
      alert.priority === 'critical'
        ? 'text-[#B4343B]'
        : alert.priority === 'today'
          ? 'text-[#8F6D2E]'
          : 'text-[#1E7A55]';

    return (
      <div
        key={alert.id}
        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF8F4]/70 transition-colors"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mb-1">
            <span className={`font-semibold ${priorityColor}`}>{priorityLabel}</span>
            <span className="text-[#C5BEB0]">·</span>
            <span className="font-medium text-[#132238]">{alert.stageLabel}</span>
            <span className="text-[#C5BEB0]">·</span>
            <span className="font-mono tabular-nums text-[#5A6577]">
              {formatBgDate(alert.targetDate)}
            </span>
          </div>

          <h4 className="text-sm font-semibold text-[#132238] leading-snug">
            {alert.campaignTitle}
          </h4>
          <p className="text-xs text-[#5A6577] mt-1 leading-relaxed">{alert.message}</p>
          <p className="text-[12.5px] text-[#7A8494] mt-1.5">
            {alert.department} · Отговорник: {alert.owner}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {camp && (
            <button
              type="button"
              onClick={() => onOpenCampaign(camp)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#132238] bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Отвори
            </button>
          )}
          {!isArchived ? (
            <>
              <button
                type="button"
                onClick={() => void handleSnooze(alert.id)}
                title="Отложи за 24 часа"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] hover:bg-[#F3EFE7] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                24ч
              </button>
              <button
                type="button"
                onClick={() => void handleMarkRead(alert.id)}
                title="Отбележи като прочетено"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1E7A55] hover:bg-[#ECF7F1] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Готово
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void handleRestoreAlert(alert.id)}
              className="px-3 py-1.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Върни в активни
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Browser Notification Control Strip */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[#132238] text-[#DFCFAF] flex items-center justify-center shrink-0">
            {settings.browserEnabled && permission === 'granted' ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#132238]">
              Автоматични известия и браузър нотификации
            </h2>
            <p className="text-xs text-[#5A6577] mt-1 leading-relaxed">
              Системата следи сроковете за подготовка, одобрение, старт и събития в реално време.{' '}
              <span className="font-medium text-[#132238]">
                Статус на браузъра:{' '}
                {permission === 'granted'
                  ? 'Разрешени'
                  : permission === 'denied'
                    ? 'Блокирани от браузъра'
                    : permission === 'unsupported'
                      ? 'Не се поддържат'
                      : 'Не са активирани'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleBrowser}
            disabled={saving}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              settings.browserEnabled && permission === 'granted'
                ? 'bg-[#ECF7F1] text-[#1B6B4A] border border-[#A9D9BF] hover:bg-[#DFF2E7]'
                : 'bg-[#132238] text-white hover:bg-[#1E3352]'
            }`}
          >
            {settings.browserEnabled && permission === 'granted' ? (
              <>
                <BellOff className="w-3.5 h-3.5" />
                Изключи браузър известия
              </>
            ) : (
              <>
                <BellRing className="w-3.5 h-3.5" />
                Активирай браузър известия
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleTestNotification}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#132238] bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Тестово известие
          </button>

          <button
            type="button"
            onClick={onRunManualCheck}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#8F6D2E] bg-[#FAF3E0]/70 hover:bg-[#FAF3E0] border border-[#E5D3A6] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Провери сега
          </button>
        </div>
      </div>

      {/* Main 2-column split: Alerts Inbox + Rules Configuration */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Left: Alerts List */}
        <div className="xl:col-span-8 space-y-4">
          {/* Date Preview / Simulation bar */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-medium text-[#5A6577]">Референтна дата:</span>
              <BgDateInput
                ariaLabel="Референтна дата"
                allowClear={false}
                value={referenceDate}
                onChange={(nextIso) => nextIso && onChangeReferenceDate(nextIso)}
                className="w-36"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DATE_PRESETS.map((preset) => {
                const target = preset.value();
                const isSelected = referenceDate === target;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChangeReferenceDate(target)}
                    className={`px-2.5 py-1 text-[12.5px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#132238] text-white'
                        : 'bg-[#FAF8F4] text-[#5A6577] hover:text-[#132238] border border-[#E5DFD3]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inbox container */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EFEAE0] flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F3EFE7] rounded-lg">
                <button
                  type="button"
                  onClick={() => setTab('active')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'active'
                      ? 'bg-white text-[#132238] shadow-xs'
                      : 'text-[#5A6577] hover:text-[#132238]'
                  }`}
                >
                  Активни ({activeAlerts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('archive')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'archive'
                      ? 'bg-white text-[#132238] shadow-xs'
                      : 'text-[#5A6577] hover:text-[#132238]'
                  }`}
                >
                  Прочетени и отложени ({archivedAlerts.length})
                </button>
              </div>

              {tab === 'active' && activeAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-4 h-4" />
                  Прочети всички
                </button>
              )}
            </div>

            {tab === 'active' ? (
              activeAlerts.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="font-display text-lg font-medium text-[#132238] mb-1">
                    Няма активни известия за {formatBgDate(referenceDate)}
                  </p>
                  <p className="text-xs text-[#5A6577] max-w-md mx-auto leading-relaxed">
                    Всички кампании в избрания прозорец са под контрол. Можете да тествате
                    бъдещи празнични кампании чрез бутоните за референтна дата по-горе.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#EFEAE0]">
                  {groupedActive.critical.map((a) => renderAlertCard(a))}
                  {groupedActive.today.map((a) => renderAlertCard(a))}
                  {groupedActive.upcoming.map((a) => renderAlertCard(a))}
                </div>
              )
            ) : archivedAlerts.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#5A6577]">
                Няма прочетени или отложени известия.
              </div>
            ) : (
              <div className="divide-y divide-[#EFEAE0]">
                {archivedAlerts.map((a) => renderAlertCard(a, true))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Notification Rules Settings */}
        <div className="xl:col-span-4 bg-white border border-[#E5DFD3] rounded-xl p-6 space-y-6">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#132238]">
              Правила за напомняния
            </h3>
            <p className="text-xs text-[#5A6577] mt-1 leading-relaxed">
              Настройките се запазват във вашия облачен профил и определят кога да се задействат
              автоматичните известия.
            </p>
          </div>

          {/* Lead days selection */}
          <div className="space-y-2.5 pt-4 border-t border-[#EFEAE0]">
            <p className="text-xs font-semibold text-[#132238]">
              Колко дни по-рано да напомня
            </p>
            <div className="flex flex-wrap gap-2">
              {LEAD_DAY_OPTIONS.map((d) => {
                const selected = settings.leadDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => void handleToggleLeadDay(d)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap font-mono tabular-nums ${
                      selected
                        ? 'bg-[#132238] text-white border-[#132238]'
                        : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238]'
                    }`}
                  >
                    {d === 0 ? 'В деня' : `${d} дни`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trigger toggles */}
          <div className="space-y-3 pt-4 border-t border-[#EFEAE0]">
            <p className="text-xs font-semibold text-[#132238]">Етапи за проследяване</p>

            {(
              [
                {
                  key: 'alertOnPrepStart',
                  title: 'Краен срок за готовност (-7 дни)',
                  desc: 'Напомняне 7 дни преди старта на рекламната кампания.',
                },
                {
                  key: 'alertOnLaunch',
                  title: 'Старт на рекламна кампания',
                  desc: 'Сигнал преди пускане и при приключване на рекламите в каналите.',
                },
                {
                  key: 'alertOnEventDate',
                  title: 'Дата на празник / събитие',
                  desc: 'Напомняне в навечерието и деня на самото събитие.',
                },
                {
                  key: 'alertOnOverdue',
                  title: 'Отминали срокове',
                  desc: 'Предупреждение за кампании с наскоро отминала стартова дата.',
                },
              ] as const
            ).map((item) => {
              const checked = settings[item.key];
              return (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-3 cursor-pointer py-1"
                >
                  <div>
                    <span className="text-xs font-medium text-[#132238] block">
                      {item.title}
                    </span>
                    <span className="text-[12.5px] text-[#5A6577] leading-snug block mt-0.5">
                      {item.desc}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => void saveSettings({ [item.key]: !checked })}
                    className="mt-1 h-4 w-4 rounded border-[#C5BEB0] accent-[#132238] cursor-pointer shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
