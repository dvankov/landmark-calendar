import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import type { StaffMember } from '../types/campaign';

interface FirstLoginPasswordModalProps {
  member: StaffMember;
  onChangePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  onSkip: () => Promise<void>;
  onSignOut: () => void;
}

export function FirstLoginPasswordModal({
  member,
  onChangePassword,
  onSkip,
  onSignOut,
}: FirstLoginPasswordModalProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNew = newPassword.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (trimmedNew.length < 6) {
      setError('Новата парола трябва да съдържа поне 6 символа.');
      return;
    }
    if (trimmedNew !== trimmedConfirm) {
      setError('Двете въведени пароли не съвпадат.');
      return;
    }
    if (needsReauth && !currentPassword.trim()) {
      setError('Моля, въведете временната парола, с която влязохте.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onChangePassword(trimmedNew, needsReauth ? currentPassword.trim() : undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'REAUTH_REQUIRED') {
        setNeedsReauth(true);
        setError('За потвърждение въведете временната парола, с която влязохте.');
      } else {
        setError(msg || 'Неуспешна смяна на паролата. Моля, опитайте отново.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setError(null);
    setSkipping(true);
    try {
      await onSkip();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Възникна грешка. Моля, опитайте отново.'
      );
    } finally {
      setSkipping(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E5DFD3] rounded-2xl shadow-xl overflow-hidden">
        {/* Top Navy Header */}
        <div className="bg-[#132238] px-6 py-5 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-[#DFCFAF]" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#DFCFAF]">
                Първо влизане · {member.fullName}
              </p>
              <h1 className="font-display text-xl font-semibold mt-0.5 leading-snug">
                Задайте лична парола
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            disabled={submitting || skipping}
            aria-label="Изход"
            title="Изход"
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-[#5A6577] leading-relaxed">
            Администраторът зададе временна парола за вашия профил (
            <span className="font-mono text-[#132238]">{member.username}</span>). Имате{' '}
            <strong className="text-[#132238]">еднократна възможност</strong> при първото влизане да
            я смените с ваша лична парола.
          </p>

          {error && (
            <div className="text-xs text-[#B4343B] bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          {needsReauth && (
            <div>
              <label className="block text-xs font-medium text-[#132238] mb-1.5">
                Временна парола (текуща) *
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  maxLength={100}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Въведете временната парола"
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg pl-3.5 pr-9 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label={showCurrent ? 'Скрий паролата' : 'Покажи паролата'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#132238] mb-1.5">
              Нова лична парола *
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                autoComplete="new-password"
                minLength={6}
                maxLength={100}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Минимум 6 символа"
                className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg pl-3.5 pr-9 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? 'Скрий паролата' : 'Покажи паролата'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8494] hover:text-[#132238] cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#132238] mb-1.5">
              Потвърди новата парола *
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                minLength={6}
                maxLength={100}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Повторете новата парола"
                className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg pl-3.5 pr-9 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'Скрий паролата' : 'Покажи паролата'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8494] hover:text-[#132238] cursor-pointer"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={submitting || skipping}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[#DFCFAF]" />
              )}
              Запази новата парола
            </button>

            <button
              type="button"
              disabled={submitting || skipping}
              onClick={() => void handleSkip()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {skipping && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Продължи с временната парола (без смяна)
            </button>
          </div>

          <p className="text-[11px] text-[#7A8494] text-center leading-relaxed pt-1">
            След като потвърдите или пропуснете, промяна на паролата ще бъде възможна само от
            управителя.
          </p>
        </form>
      </div>
    </div>
  );
}
