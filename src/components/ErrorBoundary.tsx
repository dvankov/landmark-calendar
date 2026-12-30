import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Възникна неочаквана грешка при връзката с облачната база данни.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.includes('Quota exceeded')) {
          readable =
            'Дневният безплатен лимит на Firestore е достигнат и ще се обнови утре.';
        } else if (parsed.error.includes('Missing or insufficient permissions')) {
          readable =
            'Нямате достатъчни права за тази операция. Уверете се, че сте влезли с потвърден Google акаунт.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5DFD3] rounded-xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-[#FDF0F0] text-[#B4343B] flex items-center justify-center mx-auto mb-5">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#132238] mb-2">
              Възникна проблем
            </h1>
            <p className="text-sm text-[#5A6577] leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#132238] text-white text-sm font-medium rounded-lg hover:bg-[#1E3352] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Презареди приложението
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
