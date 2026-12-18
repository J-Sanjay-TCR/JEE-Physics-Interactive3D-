import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useTheme } from '../../context/ThemeContext';

interface PWAInstallButtonProps {
  variant?: 'toolbar' | 'menu-item';
  onActionComplete?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'toolbar',
  onActionComplete,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { isDark, isCyberpunk } = useTheme();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Automatically suppress when already running in standalone mode
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      onActionComplete?.();
      return;
    }
    setShowGuideModal(true);
  };

  const guideModal = showGuideModal && typeof document !== 'undefined' ? createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto">
      <div
        className={`w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl border p-5 shadow-2xl ${
          isCyberpunk
            ? 'bg-[#040816] border-cyan-500/40 text-zinc-100'
            : isDark
            ? 'bg-[#121218] border-white/[0.14] text-zinc-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold">
            {isIOS ? 'Install on iPhone / iPad' : 'Install JEE 3D Physics Lab'}
          </h3>
          <button
            type="button"
            onClick={() => {
              setShowGuideModal(false);
              onActionComplete?.();
            }}
            aria-label="Close install guide"
            className={`p-1.5 rounded-lg min-w-[40px] min-h-[40px] flex items-center justify-center ${
              isDark ? 'text-zinc-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol
            className={`mt-3 space-y-2 text-sm list-decimal list-inside ${
              isDark ? 'text-zinc-300' : 'text-slate-600'
            }`}
          >
            <li>
              Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong> to launch JEE 3D Physics Lab full-screen.
            </li>
          </ol>
        ) : (
          <ol
            className={`mt-3 space-y-2 text-sm list-decimal list-inside ${
              isDark ? 'text-zinc-300' : 'text-slate-600'
            }`}
          >
            <li>
              Open this app directly in a full browser tab (outside any embedded preview frame).
            </li>
            <li>
              Click the <strong>Install</strong> icon in your browser&apos;s address bar, or open the browser menu and select <strong>Install JEE 3D Physics Lab</strong>.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => {
            setShowGuideModal(false);
            onActionComplete?.();
          }}
          className={`mt-4 w-full rounded-xl py-2.5 min-h-[44px] text-sm font-semibold transition cursor-pointer ${
            isCyberpunk
              ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40'
              : isDark
              ? 'bg-white/10 hover:bg-white/15 text-white'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
          }`}
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
  ) : null;

  // Menu-item variant inside Header's Tools menu (always discoverable when not yet installed)
  if (variant === 'menu-item') {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center justify-between gap-2.5 ${
            isCyberpunk
              ? 'hover:bg-cyan-500/15 text-cyan-200'
              : isDark
              ? 'hover:bg-white/[0.06] text-zinc-200'
              : 'hover:bg-slate-100 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-xs">Install App (PWA)</div>
              <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                {isInstallable
                  ? 'Ready for 1-click desktop & mobile install'
                  : isIOS
                  ? 'Add to iPhone / iPad Home Screen'
                  : 'Standalone offline-ready physics studio'}
              </div>
            </div>
          </div>
          {isInstallable && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
              READY
            </span>
          )}
        </button>
        {guideModal}
      </>
    );
  }

  // Primary toolbar button: Chromium / Android / Desktop native install flow
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={handleInstallClick}
        title="Install JEE 3D Physics Lab as an app"
        className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-bold transition shadow-xs active:scale-95 shrink-0 cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] ${
          isCyberpunk
            ? 'bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 hover:from-cyan-500/35 hover:to-emerald-500/35 text-cyan-200 border-cyan-400/50 shadow-[0_0_12px_rgba(0,240,255,0.22)]'
            : isDark
            ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border-cyan-500/40'
            : 'bg-cyan-600 hover:bg-cyan-700 text-white border-cyan-700'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  // Primary toolbar button: iOS Safari guided install flow
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          title="Install JEE 3D Physics Lab on iPhone or iPad"
          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition shrink-0 cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] ${
            isCyberpunk
              ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border-cyan-400/40'
              : isDark
              ? 'bg-[#14141C] hover:bg-[#1C1C26] text-cyan-300 border-white/[0.12]'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
          }`}
        >
          <Share className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Install</span>
        </button>
        {guideModal}
      </>
    );
  }

  return null;
};
