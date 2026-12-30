import { useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
} from 'lucide-react';

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onPasswordSignIn: (username: string, password: string) => Promise<void>;
  error: string | null;
}

export function AuthScreen({
  onGoogleSignIn,
  onPasswordSignIn,
  error,
}: AuthScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingInMode, setSigningInMode] = useState<'password' | 'google' | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setSigningInMode('password');
    try {
      await onPasswordSignIn(username.trim(), password);
    } finally {
      setSigningInMode(null);
    }
  };

  const handleGoogleClick = async () => {
    setSigningInMode('google');
    try {
      await onGoogleSignIn();
    } finally {
      setSigningInMode(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] grid lg:grid-cols-12 items-stretch">
      {/* Left architectural showcase */}
      <div className="relative lg:col-span-7 min-h-[320px] lg:min-h-screen bg-[#132238] overflow-hidden flex flex-col justify-between p-8 lg:p-14">
        {!imgFailed ? (
          <img
            src="/assets/aistudio/Landmark_Creek_Hotel___Wellness__1__99275c37.jpg"
            alt="Landmark Creek Hotel & Wellness край Гребната база в Пловдив"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-[60%_center]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0D1829] via-[#132238] to-[#263B59]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0D1829]/85 via-[#132238]/25 to-[#0D1829]/35"
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/landmark-logo.png"
              alt="Landmark Creek Hotel & Wellness"
              className="w-12 h-12 rounded-full object-cover shrink-0 ring-1 ring-white/25 shadow-md"
            />
            <div>
              <span className="font-display text-2xl font-semibold tracking-tight text-white block leading-tight">
                Landmark Creek
              </span>
              <p className="text-xs text-[#DFCFAF] tracking-wide mt-0.5">
                Hotel &amp; Wellness · Пловдив
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-xl mt-16 lg:mt-0">
          <p className="text-sm font-medium text-[#DFCFAF] mb-3">
            Работен и рекламен календар
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-white leading-[1.15] mb-5">
            Календар за кампаниите и задачите на хотела
          </h1>
          <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-lg">
            Единно облачно пространство за екипа — месечен календар, годишна стратегия,
            оперативни задачи по отдели и автоматични известия за всяка дата.
          </p>
        </div>
      </div>

      {/* Right sign-in panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-8 sm:p-12 lg:p-16 bg-[#FAF8F4]">
        <div className="w-full max-w-md">
          <div className="mb-7">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#132238] mb-2">
              Вход за екипа
            </h2>
            <p className="text-sm text-[#5A6577] leading-relaxed">
              Влезте с вашето потребителско име и парола или с Google акаунт, за да достъпите
              работния календар в реално време.
            </p>
          </div>

          <div className="bg-white border border-[#E5DFD3] rounded-xl p-6 sm:p-7">
            {/* Team Username & Password Login Form */}
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-[#132238] mb-1.5"
                >
                  Потребителско име
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  maxLength={100}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Напр. ivan.petrov"
                  className="w-full text-sm bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] placeholder:text-[#8E96A4] focus:outline-none focus:border-[#B8924A]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#132238] mb-1.5"
                >
                  Парола
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    maxLength={100}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Въведете вашата парола"
                    className="w-full text-sm bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg pl-3.5 pr-10 py-2.5 text-[#132238] placeholder:text-[#8E96A4] focus:outline-none focus:border-[#B8924A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Скрий паролата' : 'Покажи паролата'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={signingInMode !== null}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {signingInMode === 'password' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                {signingInMode === 'password' ? 'Влизане...' : 'Вход в системата'}
              </button>
            </form>

            {/* Divider */}
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-[#E5DFD3]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-[11px] font-medium text-[#7A8494]">
                  или
                </span>
              </div>
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={signingInMode !== null}
              className="w-full flex items-center justify-center gap-3 px-5 py-2.5 bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] disabled:opacity-60 text-[#132238] text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {signingInMode === 'google' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.04c1.68 0 3.19.58 4.38 1.71l3.27-3.27C17.68 1.66 15.08.6 12 .6 7.31.6 3.27 3.29 1.32 7.21l3.82 2.97C6.06 7.26 8.79 5.04 12 5.04z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.16-1.99 3.71-4.93 3.71-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.14 14.82A7.18 7.18 0 0 1 4.77 12c0-.98.17-1.92.37-2.82L1.32 6.21A11.86 11.86 0 0 0 .1 12c0 1.94.46 3.77 1.22 5.4l3.82-2.58z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23.4c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.21 0-5.94-2.17-6.91-5.08L1.32 16.6C3.27 20.52 7.31 23.4 12 23.4z"
                  />
                </svg>
              )}
              {signingInMode === 'google' ? 'Свързване...' : 'Продължи с Google акаунт'}
            </button>

            {error && (
              <p className="mt-4 text-xs text-[#B4343B] bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-3.5 py-2.5 leading-relaxed">
                {error}
              </p>
            )}

            <div className="mt-6 pt-5 border-t border-[#E5DFD3] space-y-3">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-[#8F6D2E] mt-0.5 shrink-0" />
                <p className="text-xs text-[#5A6577] leading-relaxed">
                  Пълен годишен план на кампаниите и задачите по отдели
                </p>
              </div>
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-[#8F6D2E] mt-0.5 shrink-0" />
                <p className="text-xs text-[#5A6577] leading-relaxed">
                  Автоматични вътрешни и браузър известия за подготовка, одобрение и старт
                </p>
              </div>
              <div className="flex items-start gap-3">
                <Cloud className="w-4 h-4 text-[#8F6D2E] mt-0.5 shrink-0" />
                <p className="text-xs text-[#5A6577] leading-relaxed">
                  Споделена облачна база данни с контрол на статусите и подетапите
                </p>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#8F6D2E] mt-0.5 shrink-0" />
                <p className="text-xs text-[#5A6577] leading-relaxed">
                  Бърз експорт и импорт в CSV формат, съвместим с Excel
                </p>
              </div>
            </div>
          </div>

          <p className="mt-6 text-xs text-[#5A6577]">
            Landmark Creek Hotel &amp; Wellness · Гребна база, Пловдив
          </p>
        </div>
      </div>
    </div>
  );
}
