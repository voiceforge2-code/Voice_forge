import React, {Component, type ErrorInfo, type ReactNode} from 'react';
import {AlertTriangle, RefreshCw, Home, Trash2} from 'lucide-react';
import {loadUiLanguagePreference} from '../utils/gateAndStorage';
import {isRtlLanguage, tKey} from '../utils/i18n';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return {hasError: true, error, errorInfo: null};
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[VoiceForge ErrorBoundary] Uncaught rendering exception:', error, errorInfo);
    this.setState({errorInfo});
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleResetToHome = () => {
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.search = '';
        window.location.href = url.toString();
      } catch {
        window.location.reload();
      }
    }
  };

  private handleClearAndRecover = () => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.clear();
      } catch {
        // ignore
      }
      window.location.reload();
    }
  };

  public override render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const lang = loadUiLanguagePreference();
      const errorMessage = this.state.error?.message || tKey(lang, 'errorBoundary.unknownError');

      return (
        <div
          dir={isRtlLanguage(lang) ? 'rtl' : 'ltr'}
          className="min-h-screen bg-[#090C12] text-slate-100 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-[#11151E] border border-white/[0.08] rounded-xl p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold font-display text-slate-100">
                  {tKey(lang, 'errorBoundary.title')}
                </h1>
                <p className="text-xs text-slate-400">
                  {tKey(lang, 'errorBoundary.subtitle')}
                </p>
              </div>
            </div>

            <div className="bg-[#090C12] border border-white/[0.07] rounded-lg p-3.5 mb-6 text-xs font-mono text-rose-300 break-words max-h-36 overflow-y-auto">
              {errorMessage}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {tKey(lang, 'errorBoundary.reloadBtn')}
              </button>
              <button
                type="button"
                onClick={this.handleResetToHome}
                className="w-full sm:flex-1 py-2.5 px-4 rounded-lg border border-slate-800 bg-[#090C12] hover:bg-slate-800/70 text-slate-200 font-medium text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                {tKey(lang, 'errorBoundary.homeBtn')}
              </button>
            </div>

            <button
              type="button"
              onClick={this.handleClearAndRecover}
              className="mt-4 w-full text-center text-xs text-slate-500 hover:text-slate-300 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {tKey(lang, 'errorBoundary.clearCacheBtn')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
