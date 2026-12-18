import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  RefreshCw,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
  variant?: 'fullscreen' | 'panel';
  label?: string;
}

export interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
  recoveryKey: number;
  isRecovering: boolean;
}

export class GlobalErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  private recoveryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
      recoveryKey: 0,
      isRecovering: false,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const normalized =
      error instanceof Error
        ? error
        : new Error(typeof error === 'string' ? error : 'Unexpected rendering error');
    return { hasError: true, error: normalized };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    try {
      console.error(`[${this.props.label || 'Physics Studio'}] Caught Runtime Exception:`, error, errorInfo);
    } catch {
      // Ignore console errors in restricted WebViews
    }
    this.setState({ errorInfo });
  }

  componentWillUnmount() {
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }
  }

  handleRecoverAndReset = () => {
    this.setState({ isRecovering: true });

    // 1. Clear any transient simulation or corrupt parameter cache
    try {
      sessionStorage.removeItem('current_sim_params');
      sessionStorage.removeItem('active_concept_id');
      // Clean any corrupted concept parameters from localStorage
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('jee_physics_params_')) {
          try {
            const val = localStorage.getItem(key);
            if (!val || val === 'undefined' || val === 'null') {
              localStorage.removeItem(key);
            }
          } catch {}
        }
      }
    } catch {
      // Ignore storage errors
    }

    // 2. Call optional reset callback from App
    if (this.props.onReset) {
      try {
        this.props.onReset();
      } catch (err) {
        console.warn('onReset callback failed:', err);
      }
    }

    // 3. Reset internal error boundary state with incremented key to discard old fiber
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
    }
    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = null;
      this.setState((prev): ErrorBoundaryState => ({
        hasError: false,
        error: null,
        errorInfo: null,
        showDetails: false,
        recoveryKey: prev.recoveryKey + 1,
        isRecovering: false,
      }));
    }, 60);
  };

  handleHardRefresh = () => {
    try {
      sessionStorage.clear();
      // Remove broken params
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith('jee_physics_params_')) {
          localStorage.removeItem(k);
        }
      });
    } catch {
      // Ignore
    }

    if (this.props.onReset) {
      try {
        this.props.onReset();
      } catch {}
    }

    // Safe reload attempting location.reload() with in-memory fallback for iframes
    try {
      if (typeof window !== 'undefined' && window.location) {
        window.location.reload();
      }
    } catch {
      // In-memory fallback if reload blocked in sandboxed iframe
      this.setState((prev): ErrorBoundaryState => ({
        hasError: false,
        error: null,
        errorInfo: null,
        showDetails: false,
        recoveryKey: prev.recoveryKey + 1,
        isRecovering: false,
      }));
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.variant === 'panel') {
        const panelName = this.props.label || 'Studio Panel';
        return (
          <div className="w-full rounded-2xl border border-rose-500/35 bg-[#11121C] text-zinc-100 p-4 sm:p-5 shadow-xl space-y-3 select-none">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                    Isolated Panel Recovery
                  </span>
                  <h3 className="text-sm font-bold text-white truncate">
                    {panelName} Interrupted
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                    A localized rendering glitch was isolated so the rest of your physics studio remains unaffected.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleRecoverAndReset}
                disabled={this.state.isRecovering}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${this.state.isRecovering ? 'animate-spin' : ''}`} />
                <span>{this.state.isRecovering ? 'Recovering...' : `Recover ${panelName}`}</span>
              </button>
              <button
                type="button"
                onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 text-xs font-semibold border border-white/[0.08] flex items-center gap-1 transition"
              >
                <span>{this.state.showDetails ? 'Hide Error' : 'Details'}</span>
                {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {this.state.showDetails && (
              <div className="p-2.5 bg-[#090A0F] border border-white/[0.06] rounded-xl text-[11px] font-mono text-rose-300/90 max-h-28 overflow-y-auto select-text">
                {this.state.error?.message || this.state.error?.toString() || 'Unexpected rendering error'}
              </div>
            )}
          </div>
        );
      }

      return (
        <div className="min-h-screen min-h-[100dvh] bg-[#07070A] text-white flex items-center justify-center p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] select-none font-sans">
          <div className="max-w-xl w-full max-h-[92dvh] overflow-y-auto bg-[#11121C] border border-rose-500/30 rounded-3xl p-5 sm:p-8 shadow-2xl shadow-rose-950/40 relative backdrop-blur-xl animate-fadeIn">
            {/* Ambient Background Glow */}
            <div
              className="absolute -top-24 -right-24 w-64 h-64 rounded-full pointer-events-none"
              style={{ background: 'radial-gradient(circle, rgba(244, 63, 94, 0.14) 0%, transparent 70%)' }}
            />
            <div
              className="absolute -bottom-24 -left-24 w-64 h-64 rounded-full pointer-events-none"
              style={{ background: 'radial-gradient(circle, rgba(245, 158, 11, 0.14) 0%, transparent 70%)' }}
            />

            {/* Error Header */}
            <div className="flex items-start gap-4 mb-6 relative z-10">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0 shadow-lg shadow-rose-500/10">
                <AlertTriangle className="w-6 h-6 animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    WebGL / Runtime Exception
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  Simulation Pipeline Interrupted
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  An unexpected numerical overflow or WebGL render buffer error occurred.
                  Your JEE physics progress is safe.
                </p>
              </div>
            </div>

            {/* Recovery Action Card */}
            <div className="bg-[#171829] border border-white/[0.08] rounded-2xl p-4 sm:p-5 mb-6 space-y-3 relative z-10">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Instant Self-Healing Recovery</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Clicking <strong className="text-white">"Recover & Reset"</strong> resets the 3D physics scene, normalizes parameter bounds, restarts the simulation loop, and restores standard canonical presets without losing your page session.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                <button
                  id="recover-reset-btn"
                  type="button"
                  onClick={this.handleRecoverAndReset}
                  disabled={this.state.isRecovering}
                  className="flex-1 px-4 py-3 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  <RotateCcw className={`w-4 h-4 ${this.state.isRecovering ? 'animate-spin' : ''}`} />
                  <span>{this.state.isRecovering ? 'Restoring Simulation...' : 'Recover & Reset Simulation'}</span>
                </button>

                <button
                  type="button"
                  onClick={this.handleHardRefresh}
                  className="px-4 py-3 rounded-xl bg-[#1F2138] hover:bg-[#282B49] text-zinc-200 hover:text-white border border-white/[0.1] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Full Refresh</span>
                </button>
              </div>
            </div>

            {/* Error Diagnostics Toggle */}
            <div className="relative z-10">
              <button
                onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                className="w-full flex items-center justify-between text-xs text-zinc-400 hover:text-zinc-200 py-1.5 transition"
              >
                <span className="font-mono text-[11px]">Technical Diagnostics & Stack</span>
                {this.state.showDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {this.state.showDetails && (
                <div className="mt-2 p-3 bg-[#0A0A0F] border border-white/[0.06] rounded-xl text-[11px] font-mono text-rose-300/90 max-h-40 overflow-y-auto space-y-2 select-text">
                  <div className="font-bold text-rose-400">
                    {this.state.error?.toString()}
                  </div>
                  {this.state.errorInfo?.componentStack && (
                    <pre className="text-[10px] text-zinc-500 whitespace-pre-wrap">
                      {this.state.errorInfo.componentStack}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.recoveryKey}>
        {this.props.children}
      </React.Fragment>
    );
  }
}
