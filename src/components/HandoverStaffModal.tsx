import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  canonicalLoginKey,
  classifyTaskForHandover,
  formatBgDate,
  getCampaignCutoffDate,
  getTaskCutoffDate,
  getTodayIso,
  ownerComparisonKey,
  sanitizeUsername,
  shouldHandoverCampaign,
  type Campaign,
  type HotelTask,
  type StaffMember,
} from '../types/campaign';
import { BgDateInput } from './BgDateInput';

export type HandoverTarget =
  | { mode: 'existing'; toMember: StaffMember }
  | {
      mode: 'new';
      fullName: string;
      phone: string;
      username: string;
      password: string;
    };

interface HandoverStaffModalProps {
  open: boolean;
  initialFromMember: StaffMember | null;
  activeMembers: StaffMember[];
  campaigns: Campaign[];
  tasks: HotelTask[];
  submitting: boolean;
  onClose: () => void;
  onConfirm: (
    fromMember: StaffMember,
    target: HandoverTarget,
    handoverDate: string
  ) => Promise<void>;
}

export function HandoverStaffModal({
  open,
  initialFromMember,
  activeMembers,
  campaigns,
  tasks,
  submitting,
  onClose,
  onConfirm,
}: HandoverStaffModalProps) {
  const [fromId, setFromId] = useState('');
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new');
  const [toId, setToId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [copiedNewPass, setCopiedNewPass] = useState(false);
  const [handoverDate, setHandoverDate] = useState(() => getTodayIso());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setHandoverDate(getTodayIso());
    setNewFullName('');
    setNewPassword('');
    setShowNewPassword(false);
    setCopiedNewPass(false);

    const initialFrom =
      initialFromMember && activeMembers.some((m) => m.id === initialFromMember.id)
        ? initialFromMember
        : activeMembers[0] || null;

    setFromId(initialFrom?.id || '');
    setNewUsername(initialFrom?.username || '');
    setNewPhone(initialFrom?.phone || '');
    setTargetMode('new');

    const firstSuccessor = activeMembers.find((m) => m.id !== initialFrom?.id)?.id || '';
    setToId(firstSuccessor);
  }, [open, initialFromMember, activeMembers]);

  const fromMember = useMemo(
    () => activeMembers.find((m) => m.id === fromId) || null,
    [activeMembers, fromId]
  );

  // When departing employee changes, sync pre-filled company phone/username and distinct existing successor
  const handleSelectFromId = (nextFromId: string) => {
    setFromId(nextFromId);
    const chosen = activeMembers.find((m) => m.id === nextFromId);
    if (chosen) {
      setNewUsername(chosen.username);
      setNewPhone(chosen.phone);
    }
    if (toId === nextFromId) {
      const next = activeMembers.find((m) => m.id !== nextFromId)?.id || '';
      setToId(next);
    }
  };

  const toMember = useMemo(
    () => activeMembers.find((m) => m.id === toId) || null,
    [activeMembers, toId]
  );

  const successorOptions = useMemo(
    () => activeMembers.filter((m) => m.id !== fromId),
    [activeMembers, fromId]
  );

  const targetDisplayName =
    targetMode === 'new' ? newFullName.trim() || 'новия служител' : toMember?.fullName || '';

  const preview = useMemo(() => {
    if (!fromMember || !/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) {
      return {
        transferCampaigns: [] as Campaign[],
        keepCampaignsCount: 0,
        transferTasks: [] as { task: HotelTask; isRecurringSplit: boolean }[],
        keepTasksCount: 0,
      };
    }

    const fromKey = ownerComparisonKey(fromMember.fullName);
    const transferCampaigns: Campaign[] = [];
    let keepCampaignsCount = 0;

    for (const c of campaigns) {
      if (ownerComparisonKey(c.owner) !== fromKey) continue;
      if (shouldHandoverCampaign(c, fromMember.fullName, handoverDate)) {
        transferCampaigns.push(c);
      } else {
        keepCampaignsCount++;
      }
    }

    const transferTasks: { task: HotelTask; isRecurringSplit: boolean }[] = [];
    let keepTasksCount = 0;

    for (const t of tasks) {
      const action = classifyTaskForHandover(t, fromMember.fullName, handoverDate);
      if (action === 'transfer') {
        transferTasks.push({ task: t, isRecurringSplit: false });
      } else if (action === 'split-recurring') {
        transferTasks.push({ task: t, isRecurringSplit: true });
        keepTasksCount++;
      } else if (action === 'keep') {
        keepTasksCount++;
      }
    }

    transferCampaigns.sort((a, b) =>
      getCampaignCutoffDate(a).localeCompare(getCampaignCutoffDate(b))
    );
    transferTasks.sort((a, b) =>
      getTaskCutoffDate(a.task).localeCompare(getTaskCutoffDate(b.task))
    );

    return {
      transferCampaigns,
      keepCampaignsCount,
      transferTasks,
      keepTasksCount,
    };
  }, [fromMember, handoverDate, campaigns, tasks]);

  if (!open) return null;

  const previewItems = [
    ...preview.transferCampaigns.map((c) => ({
      id: `c-${c.id}`,
      kind: 'Кампания' as const,
      title: c.title,
      date: getCampaignCutoffDate(c),
      note: '',
    })),
    ...preview.transferTasks.map(({ task, isRecurringSplit }) => ({
      id: `t-${task.id}`,
      kind: 'Задача' as const,
      title: task.title,
      date: getTaskCutoffDate(task),
      note: isRecurringSplit ? 'Ежегодна — миналата остава, бъдещите се прехвърлят' : '',
    })),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromMember) {
      setError('Моля, изберете напускащ служител.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) {
      setError('Моля, изберете валидна дата на прехвърляне (дд.мм.гггг).');
      return;
    }

    let target: HandoverTarget;
    if (targetMode === 'new') {
      const trimmedName = newFullName.trim();
      if (!trimmedName) {
        setError('Моля, въведете двете имена на новия служител.');
        return;
      }
      const cleanUser = sanitizeUsername(newUsername);
      if (cleanUser.length < 2) {
        setError('Потребителското име (служебен телефон) трябва да съдържа поне 2 символа.');
        return;
      }
      // Allow reusing the departing employee's phone, but block duplicating another active employee's phone
      const canonicalNew = canonicalLoginKey(cleanUser);
      const conflict = activeMembers.some(
        (m) => m.id !== fromMember.id && canonicalLoginKey(m.username) === canonicalNew
      );
      if (conflict) {
        setError('Този служебен телефон / потребителско име се използва от друг активен служител.');
        return;
      }
      const trimmedPass = newPassword.trim();
      if (trimmedPass.length < 6) {
        setError('Моля, задайте нова парола за вход с дължина поне 6 символа.');
        return;
      }
      target = {
        mode: 'new',
        fullName: trimmedName,
        phone: newPhone.trim() || fromMember.phone,
        username: cleanUser,
        password: trimmedPass,
      };
    } else {
      if (!toMember || toMember.id === fromMember.id) {
        setError('Моля, изберете заместващ служител.');
        return;
      }
      target = { mode: 'existing', toMember };
    }

    setError(null);
    try {
      await onConfirm(fromMember, target, handoverDate);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Неуспешно прехвърляне на задълженията. Моля, опитайте отново.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0D1829]/55 backdrop-blur-[1px]"
        onClick={submitting ? undefined : onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="handover-modal-title"
        className="relative z-10 w-full max-w-2xl bg-[#FAF8F4] rounded-2xl shadow-2xl border border-[#E5DFD3] flex flex-col max-h-[90vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5DFD3] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FAF3E0] border border-[#DFC68E] flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-5 h-5 text-[#8F6D2E]" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#8F6D2E]">Напускане и приемственост</p>
              <h2
                id="handover-modal-title"
                className="font-display text-xl font-semibold text-[#132238] mt-0.5 leading-tight"
              >
                Прехвърляне на задълженията
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Затвори прозореца"
            className="p-2 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div className="text-xs text-[#B4343B] bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          {activeMembers.length === 0 ? (
            <div className="bg-[#FEF6E8] border border-[#F0D39E] rounded-xl p-4 flex items-start gap-3 text-xs text-[#8F4D0F]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C27815]" />
              <p className="leading-relaxed">
                Няма активни потребители, чиито задължения да бъдат прехвърлени.
              </p>
            </div>
          ) : (
            <>
              {/* Departing employee & cutoff date */}
              <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#132238] mb-1.5">
                      <UserMinus className="w-3.5 h-3.5 text-[#B4343B]" />
                      Напускащ служител *
                    </label>
                    <select
                      value={fromId}
                      onChange={(e) => handleSelectFromId(e.target.value)}
                      disabled={submitting}
                      className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
                    >
                      {activeMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.department})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#132238] mb-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#8F6D2E]" />
                      Дата на прехвърляне *
                    </label>
                    <BgDateInput
                      value={handoverDate}
                      onChange={setHandoverDate}
                      allowClear={false}
                      ariaLabel="Дата на прехвърляне"
                    />
                  </div>
                </div>

                {/* Target Mode Selector */}
                <div className="pt-2 border-t border-[#EFEAE0] space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#132238]">
                      Кой поема задълженията? *
                    </span>
                    <div className="inline-flex items-center bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg p-0.5 self-start">
                      <button
                        type="button"
                        onClick={() => setTargetMode('new')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium rounded-md transition-colors cursor-pointer ${
                          targetMode === 'new'
                            ? 'bg-[#132238] text-white'
                            : 'text-[#5A6577] hover:text-[#132238]'
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Нов служител (същият телефон)
                      </button>
                      <button
                        type="button"
                        disabled={successorOptions.length === 0}
                        onClick={() => setTargetMode('existing')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          targetMode === 'existing'
                            ? 'bg-[#132238] text-white'
                            : 'text-[#5A6577] hover:text-[#132238]'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Съществуващ служител
                      </button>
                    </div>
                  </div>

                  {targetMode === 'new' ? (
                    <div className="bg-[#FAF8F4] border border-[#E5DFD3] rounded-xl p-4 space-y-3.5">
                      <p className="text-[11.5px] text-[#5A6577] leading-relaxed">
                        Новият служител наследява автоматично отдела (
                        <strong className="text-[#132238]">{fromMember?.department}</strong>),
                        правата (<strong className="text-[#132238]">{fromMember?.role}</strong>),
                        служебните имейли и служебния телефон за вход, но с{' '}
                        <strong className="text-[#132238]">нова парола</strong>.
                      </p>

                      <div className="grid sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-medium text-[#132238] mb-1.5">
                            Двете имена на новия служител *
                          </label>
                          <input
                            type="text"
                            required={targetMode === 'new'}
                            maxLength={120}
                            value={newFullName}
                            onChange={(e) => setNewFullName(e.target.value)}
                            placeholder="Напр. Георги Димитров"
                            className="w-full text-xs bg-white border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                          />
                        </div>

                        <div>
                          <label className="flex items-center gap-1 text-xs font-medium text-[#132238] mb-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-[#8F6D2E]" />
                            Временна парола за вход *
                          </label>
                          <div className="relative">
                            <input
                              type={showNewPassword ? 'text' : 'password'}
                              required={targetMode === 'new'}
                              autoComplete="new-password"
                              minLength={6}
                              maxLength={100}
                              value={newPassword}
                              onChange={(e) => {
                                setNewPassword(e.target.value);
                                setCopiedNewPass(false);
                              }}
                              placeholder="Минимум 6 символа"
                              className="w-full text-xs bg-white border border-[#E5DFD3] rounded-lg pl-3 pr-16 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                            />
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                              {newPassword.trim().length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(newPassword.trim());
                                    setCopiedNewPass(true);
                                    window.setTimeout(() => setCopiedNewPass(false), 2000);
                                  }}
                                  aria-label="Копирай паролата"
                                  title="Копирай временната парола"
                                  className="p-1 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                                >
                                  {copiedNewPass ? (
                                    <Check className="w-3.5 h-3.5 text-[#1E7A55]" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setShowNewPassword((prev) => !prev)}
                                aria-label={showNewPassword ? 'Скрий паролата' : 'Покажи паролата'}
                                className="p-1 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                              >
                                {showNewPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                            Потребителско име (служебен телефон) *
                          </label>
                          <input
                            type="text"
                            required={targetMode === 'new'}
                            maxLength={60}
                            value={newUsername}
                            onChange={(e) => setNewUsername(e.target.value)}
                            className="w-full text-xs font-mono bg-white border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                            Телефон за контакт
                          </label>
                          <input
                            type="tel"
                            maxLength={40}
                            value={newPhone}
                            onChange={(e) => setNewPhone(e.target.value)}
                            className="w-full text-xs font-mono tabular-nums bg-white border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#132238] mb-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#1E7A55]" />
                        Изберете активен служител *
                      </label>
                      <select
                        value={toId}
                        onChange={(e) => setToId(e.target.value)}
                        disabled={submitting}
                        className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
                      >
                        {successorOptions.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName} ({m.department})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Impact Summary */}
              {fromMember && (
                <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="bg-[#ECF7F1] border border-[#A9D9BF] rounded-lg p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B6B4A]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        Прехвърлят се към {targetDisplayName}
                      </div>
                      <p className="text-[11px] text-[#1B6B4A]/85 mt-1">
                        От {formatBgDate(handoverDate)} нататък:
                      </p>
                      <div className="mt-2 flex items-baseline gap-4 font-mono tabular-nums text-[#132238]">
                        <div>
                          <span className="text-lg font-bold">
                            {preview.transferCampaigns.length}
                          </span>{' '}
                          <span className="font-sans text-xs text-[#5A6577]">
                            {preview.transferCampaigns.length === 1 ? 'кампания' : 'кампании'}
                          </span>
                        </div>
                        <div>
                          <span className="text-lg font-bold">{preview.transferTasks.length}</span>{' '}
                          <span className="font-sans text-xs text-[#5A6577]">
                            {preview.transferTasks.length === 1 ? 'задача' : 'задачи'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#132238]">
                        <History className="w-4 h-4 shrink-0 text-[#8F6D2E]" />
                        Остават в историята на {fromMember.fullName}
                      </div>
                      <p className="text-[11px] text-[#5A6577] mt-1">
                        Минали периоди преди {formatBgDate(handoverDate)}:
                      </p>
                      <div className="mt-2 flex items-baseline gap-4 font-mono tabular-nums text-[#132238]">
                        <div>
                          <span className="text-lg font-bold">{preview.keepCampaignsCount}</span>{' '}
                          <span className="font-sans text-xs text-[#5A6577]">
                            {preview.keepCampaignsCount === 1 ? 'кампания' : 'кампании'}
                          </span>
                        </div>
                        <div>
                          <span className="text-lg font-bold">{preview.keepTasksCount}</span>{' '}
                          <span className="font-sans text-xs text-[#5A6577]">
                            {preview.keepTasksCount === 1 ? 'задача' : 'задачи'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {previewItems.length > 0 && (
                    <div>
                      <p className="text-[11px] font-semibold text-[#5A6577] mb-2">
                        Записи, които ще преминат към {targetDisplayName}:
                      </p>
                      <div className="max-h-40 overflow-y-auto divide-y divide-[#EFEAE0] border border-[#EFEAE0] rounded-lg bg-[#FAF8F4]">
                        {previewItems.slice(0, 12).map((item) => (
                          <div
                            key={item.id}
                            className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="text-[11px] font-medium text-[#8F6D2E] mr-2">
                                {item.kind}
                              </span>
                              <span className="text-[#132238] font-medium truncate">
                                {item.title}
                              </span>
                              {item.note && (
                                <p className="text-[11px] text-[#5A6577] mt-0.5">{item.note}</p>
                              )}
                            </div>
                            <span className="font-mono tabular-nums text-[11px] text-[#5A6577] shrink-0">
                              {formatBgDate(item.date)}
                            </span>
                          </div>
                        ))}
                        {previewItems.length > 12 && (
                          <div className="px-3 py-2 text-[11px] text-[#5A6577] text-center">
                            + още {previewItems.length - 12} записа
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="bg-[#FEF6E8] border border-[#F0D39E] rounded-lg px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#8F4D0F]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C27815]" />
                    <p className="leading-relaxed">
                      Профилът на <strong className="text-[#132238]">{fromMember.fullName}</strong>{' '}
                      ще бъде преместен в{' '}
                      <strong className="text-[#132238]">„Неактивни профили“</strong>, а старата му
                      парола ще спре да работи веднага. Новият служител ще влиза със същия служебен
                      телефон и новата парола.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Отказ
            </button>
            {activeMembers.length >= 1 && (
              <button
                type="submit"
                disabled={submitting || !fromMember}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                )}
                Прехвърли и деактивирай стария профил
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
