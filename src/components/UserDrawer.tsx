import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Save,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  DEPARTMENTS,
  STAFF_ROLES,
  canonicalLoginKey,
  formatBgDate,
  normalizeDepartment,
  normalizeStaffRole,
  sanitizeUsername,
  type StaffMember,
  type StaffMemberInput,
  type StaffRole,
} from '../types/campaign';
import { sendStaffPasswordReset } from '../lib/staffService';

interface UserDrawerProps {
  open: boolean;
  member: StaffMember | null; // null = create mode
  existingUsernames: { id: string; username: string }[];
  onClose: () => void;
  onSave: (
    input: StaffMemberInput,
    password: string,
    existingId?: string
  ) => Promise<void>;
  onDelete?: (memberId: string) => Promise<void>;
  onReactivate?: (member: StaffMember) => Promise<void>;
}

const ROLE_DESCRIPTIONS: Record<StaffRole, string> = {
  Управител: 'Пълен достъп, одобрения и управление на потребители',
  Мениджър: 'Управление на кампании, задачи и екипи по отдели',
  Служител: 'Преглед и изпълнение на възложени задачи и етапи',
};

function buildEmptyUserForm(): StaffMemberInput {
  return {
    fullName: '',
    department: DEPARTMENTS[0],
    email1: '',
    email2: '',
    phone: '',
    username: '',
    role: 'Служител',
    hasPassword: false,
    isActive: true,
  };
}

export function UserDrawer({
  open,
  member,
  existingUsernames,
  onClose,
  onSave,
  onDelete,
  onReactivate,
}: UserDrawerProps) {
  const [form, setForm] = useState<StaffMemberInput>(() => buildEmptyUserForm());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reactivating, setReactivating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setResetNotice(null);
    setConfirmDelete(false);
    setPassword('');
    setShowPassword(false);
    setCopiedPass(false);
    if (member) {
      setForm({
        fullName: member.fullName,
        department: normalizeDepartment(member.department),
        email1: member.email1,
        email2: member.email2,
        phone: member.phone,
        username: member.username,
        role: normalizeStaffRole(member.role),
        hasPassword: Boolean(member.hasPassword),
        authUid: member.authUid,
        isActive: member.isActive !== false,
        deactivatedAt: member.deactivatedAt || '',
        handedOverToStaffId: member.handedOverToStaffId || '',
        handedOverToName: member.handedOverToName || '',
        mustChangePassword: Boolean(member.mustChangePassword),
      });
    } else {
      setForm(buildEmptyUserForm());
    }
  }, [open, member]);

  if (!open) return null;

  const isDeactivated = Boolean(member && member.isActive === false);
  const cleanUsernamePreview = sanitizeUsername(form.username);
  const usernameChanged = Boolean(
    member && canonicalLoginKey(cleanUsernamePreview) !== canonicalLoginKey(member.username)
  );
  const isInactiveLogin = Boolean(member && !isDeactivated && !member.authUid);
  const isRealEmailUsername = Boolean(
    member &&
      member.username.includes('@') &&
      !member.username.endsWith('@staff.landmarkcreek.local')
  );

  const handleReactivate = async () => {
    if (!member || !onReactivate) return;
    setError(null);
    setReactivating(true);
    try {
      await onReactivate(member);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Неуспешно възстановяване на потребителския профил.'
      );
    } finally {
      setReactivating(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!member) return;
    setError(null);
    setResetNotice(null);
    setSendingReset(true);
    try {
      await sendStaffPasswordReset(member.username);
      setResetNotice(`Изпратен е имейл за смяна на паролата до ${member.username}.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Неуспешно изпращане на имейл за възстановяване на паролата.'
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.fullName.trim();
    if (!trimmedName) {
      setError('Моля, въведете двете имена на потребителя.');
      return;
    }

    const cleanUsername = sanitizeUsername(form.username);
    if (cleanUsername.length < 2) {
      setError('Потребителското име (телефон или логин) трябва да съдържа поне 2 символа.');
      return;
    }

    const canonicalNew = canonicalLoginKey(cleanUsername);
    const duplicate = existingUsernames.some(
      (item) => canonicalLoginKey(item.username) === canonicalNew && item.id !== member?.id
    );
    if (duplicate) {
      setError(
        'Този служебен телефон / потребителско име се използва от друг активен служител. Ако служителят напуска, използвайте „Прехвърли задълженията“, за да го смените директно.'
      );
      return;
    }

    const trimmedPassword = password.trim();
    if (!member && trimmedPassword.length < 6) {
      setError('Моля, задайте парола с дължина поне 6 символа.');
      return;
    }
    if (usernameChanged && trimmedPassword.length < 6) {
      setError(
        'При смяна на потребителското име задайте парола (минимум 6 символа), за да се активира новият вход.'
      );
      return;
    }
    if (member && trimmedPassword.length > 0 && trimmedPassword.length < 6) {
      setError('Новата парола трябва да съдържа поне 6 символа.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (form.email1.trim() && !emailRegex.test(form.email1.trim())) {
      setError('Моля, въведете валиден имейл за известяване 1.');
      return;
    }
    if (form.email2.trim() && !emailRegex.test(form.email2.trim())) {
      setError('Моля, въведете валиден имейл за известяване 2.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave(
        {
          ...form,
          fullName: trimmedName,
          username: cleanUsername,
        },
        trimmedPassword,
        member?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Грешка при запис на потребителя.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!member || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(member.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#0D1829]/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-drawer-title"
        className="relative z-10 w-full max-w-2xl bg-[#FAF8F4] h-full shadow-2xl border-l border-[#E5DFD3] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5DFD3] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E]">
              {member ? 'Редакция на потребител' : 'Нов потребител в екипа'}
            </p>
            <h2
              id="user-drawer-title"
              className="font-display text-2xl font-semibold text-[#132238] mt-0.5 leading-tight"
            >
              {member ? member.fullName : 'Добавяне на потребител'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Затвори панела"
            className="p-2 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {error && (
            <div className="text-xs text-[#B4343B] bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          {isDeactivated && member && (
            <div className="bg-[#FEF6E8] border border-[#F0D39E] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#8F4D0F]">
                <UserX className="w-4 h-4 shrink-0 mt-0.5 text-[#C27815]" />
                <div className="leading-relaxed">
                  <p className="font-semibold text-[#132238]">
                    Неактивен профил (напуснал служител)
                  </p>
                  <p className="mt-0.5">
                    {member.deactivatedAt
                      ? `Деактивиран на ${formatBgDate(member.deactivatedAt)}. `
                      : ''}
                    {member.handedOverToName
                      ? `Задълженията са прехвърлени към ${member.handedOverToName}.`
                      : 'Достъпът до системата е спрян.'}
                  </p>
                </div>
              </div>
              {onReactivate && (
                <button
                  type="button"
                  disabled={reactivating}
                  onClick={() => void handleReactivate()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1B6B4A] bg-[#ECF7F1] hover:bg-[#DFF1E7] border border-[#A9D9BF] rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {reactivating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5" />
                  )}
                  Възстанови профила
                </button>
              )}
            </div>
          )}

          {/* Core Identity & Role Card */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Двете имена *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Напр. Иван Петров"
                  className="w-full text-sm bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Отдел
                </label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full text-sm bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#132238] mb-2">
                Права за достъп *
              </label>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {STAFF_ROLES.map((roleOption) => {
                  const active = form.role === roleOption;
                  return (
                    <button
                      key={roleOption}
                      type="button"
                      onClick={() => setForm({ ...form, role: roleOption })}
                      aria-pressed={active}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#132238] text-white border-[#132238]'
                          : 'bg-[#FAF8F4] text-[#132238] border-[#E5DFD3] hover:border-[#B8924A]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Shield
                          className={`w-3.5 h-3.5 ${active ? 'text-[#DFCFAF]' : 'text-[#8F6D2E]'}`}
                        />
                        {roleOption}
                      </span>
                      <span
                        className={`block text-[11px] mt-1 leading-snug ${
                          active ? 'text-white/75' : 'text-[#5A6577]'
                        }`}
                      >
                        {ROLE_DESCRIPTIONS[roleOption]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Notification Emails & Phone Card */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <h3 className="text-xs font-semibold text-[#132238]">
              Контакти и известяване
            </h3>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                  Мейл за известяване 1
                </label>
                <input
                  type="email"
                  maxLength={200}
                  value={form.email1}
                  onChange={(e) => setForm({ ...form, email1: e.target.value })}
                  placeholder="name@landmarkhotel.bg"
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                  Мейл за известяване 2
                </label>
                <input
                  type="email"
                  maxLength={200}
                  value={form.email2}
                  onChange={(e) => setForm({ ...form, email2: e.target.value })}
                  placeholder="Допълнителен имейл (по избор)"
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
              </div>
            </div>

            <div className="sm:w-1/2 sm:pr-2">
              <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                Телефон
              </label>
              <input
                type="tel"
                maxLength={40}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+359 88 ..."
                className="w-full text-xs font-mono tabular-nums bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] placeholder:font-sans focus:outline-none focus:border-[#B8924A]"
              />
            </div>
          </div>

          {/* Login Credentials Card */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#132238] inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#8F6D2E]" />
                Данни за вход (Логин)
              </h3>
              {member && (
                <span
                  className={`text-[11px] font-medium ${
                    isDeactivated
                      ? 'text-[#8F6D2E]'
                      : member.authUid
                        ? member.mustChangePassword
                          ? 'text-[#C27815]'
                          : 'text-[#1E7A55]'
                        : member.hasPassword
                          ? 'text-[#B4343B]'
                          : 'text-[#8E96A4]'
                  }`}
                >
                  {isDeactivated
                    ? 'Спрян достъп'
                    : member.authUid
                      ? member.mustChangePassword
                        ? 'Временна парола (очаква първи вход)'
                        : 'Активен логин'
                      : member.hasPassword
                        ? 'Неактивен логин'
                        : 'Няма зададена парола'}
                </span>
              )}
            </div>

            {isInactiveLogin && (
              <div className="flex items-start gap-2.5 text-xs text-[#8F4D0F] bg-[#FEF6E8] border border-[#F0D39E] rounded-lg px-3.5 py-2.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C27815]" />
                <span>
                  Този потребител все още няма активиран профил за вход и не може да се логне.
                  Въведете парола (минимум 6 символа) и натиснете „Запази промените“, за да
                  активирате достъпа му.
                </span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                  Потребителско име *
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  maxLength={60}
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="089... или +35989..."
                  className="w-full text-xs font-mono bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
                {form.username.trim() && form.username.trim() !== cleanUsernamePreview && (
                  <p className="text-[11px] text-[#5A6577] mt-1">
                    Ще се запише като:{' '}
                    <span className="font-mono font-medium text-[#132238]">
                      {cleanUsernamePreview || '—'}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                  {!member
                    ? 'Временна парола за логин *'
                    : isInactiveLogin || usernameChanged
                      ? 'Временна парола за активиране *'
                      : 'Нова временна парола (по избор)'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!member || usernameChanged}
                    autoComplete="new-password"
                    minLength={!member || usernameChanged ? 6 : undefined}
                    maxLength={100}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setCopiedPass(false);
                    }}
                    placeholder={
                      !member || isInactiveLogin || usernameChanged
                        ? 'Минимум 6 символа'
                        : 'Оставете празно без промяна'
                    }
                    className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg pl-3.5 pr-16 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {password.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(password.trim());
                          setCopiedPass(true);
                          window.setTimeout(() => setCopiedPass(false), 2000);
                        }}
                        aria-label="Копирай паролата"
                        title="Копирай временната парола"
                        className="p-1 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                      >
                        {copiedPass ? (
                          <Check className="w-3.5 h-3.5 text-[#1E7A55]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Скрий паролата' : 'Покажи паролата'}
                      className="p-1 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {isRealEmailUsername && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={sendingReset}
                  onClick={() => void handleSendResetEmail()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F6D2E] hover:text-[#132238] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {sendingReset ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  Изпрати имейл за смяна на парола
                </button>
                {resetNotice && (
                  <span className="text-[11px] font-medium text-[#1E7A55]">{resetNotice}</span>
                )}
              </div>
            )}

            <p className="text-[11px] text-[#5A6577] leading-relaxed">
              При задаване или смяна на парола старата спира да работи веднага, а служителят получава{' '}
              <strong className="text-[#132238]">еднократна възможност</strong> да я смени с лична
              парола при първото си влизане. Входът работи както с{' '}
              <span className="font-mono">089...</span>, така и с{' '}
              <span className="font-mono">+35989...</span>.
            </p>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-4">
            <div>
              {member && onDelete && (
                <>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B4343B] hover:bg-[#FDF0F0] rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Изтрий потребителя
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        disabled={saving}
                        className="px-3 py-2 text-xs font-medium bg-[#B4343B] text-white rounded-lg hover:bg-[#99282E] transition-colors cursor-pointer"
                      >
                        Потвърди изтриване
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 text-xs font-medium text-[#5A6577] hover:text-[#132238] cursor-pointer"
                      >
                        Отказ
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer"
              >
                Отказ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {member ? 'Запази промените' : 'Създай потребител'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
