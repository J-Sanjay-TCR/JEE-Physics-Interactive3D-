import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { PhysicsConcept } from '../../types';
import { ALL_CONCEPTS } from '../../data/allConcepts';
import { useTheme } from '../../context/ThemeContext';
import { SmartSearchToolbar } from './SmartSearchToolbar';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Search,
  Sparkles,
  BookOpen,
  Sun,
  Moon,
  Compass,
  Atom,
  Menu,
  Zap,
  HelpCircle,
  Home,
  Layers,
  X,
  Download,
  ChevronDown,
  Keyboard,
  TrendingUp,
  MoreVertical,
  Award,
  MousePointer,
  Tv,
} from 'lucide-react';
import { ScreenMetrics } from '../../utils/screenDetection';

interface HeaderProps {
  currentConcept: PhysicsConcept;
  onSelectConcept: (concept: PhysicsConcept) => void;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  isDark?: boolean;
  onToggleDark?: () => void;
  onOpenFormulaHub?: () => void;
  onOpenPdfModal?: (chapterId?: string) => void;
  onOpenSyllabusDirectory?: () => void;
  onOpenAiTutor?: () => void;
  onOpenTutorial?: () => void;
  onOpenSpotlightTour?: () => void;
  onOpenShortcuts?: () => void;
  onOpenAnalytics?: () => void;
  onOpenLoadingScreen?: () => void;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  currentView?: 'home' | 'lab' | 'arena';
  onSetView?: (view: 'home' | 'lab' | 'arena') => void;
  userName?: string;
  onOpenProfile?: () => void;
  isProjectorMode?: boolean;
  onToggleProjectorMode?: () => void;
  screenMetrics?: ScreenMetrics;
}

const HeaderComponent: React.FC<HeaderProps> = ({
  onSelectConcept,
  onOpenFormulaHub,
  onOpenPdfModal,
  onOpenSyllabusDirectory,
  onOpenTutorial,
  onOpenSpotlightTour,
  onOpenShortcuts,
  onOpenAnalytics,
  onToggleSidebar,
  isSidebarOpen,
  currentView = 'home',
  onSetView,
  userName,
  onOpenProfile,
  isProjectorMode = false,
  onToggleProjectorMode,
  screenMetrics,
}) => {
  const { isDark, isCyberpunk, cycleTheme } = useTheme();
  const [isMobileSearchModalOpen, setIsMobileSearchModalOpen] = useState(false);
  const [isMoreToolsOpen, setIsMoreToolsOpen] = useState(false);
  const moreToolsRef = useRef<HTMLDivElement>(null);

  const [isCursorEnabled, setIsCursorEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jee_custom_cursor') !== 'false';
    } catch {
      return true;
    }
  });

  const handleToggleCursor = () => {
    const next = !isCursorEnabled;
    setIsCursorEnabled(next);
    try {
      localStorage.setItem('jee_custom_cursor', String(next));
    } catch {}
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('jee-toggle-cursor', { detail: { enabled: next } }));
      }
    } catch {}
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      try {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (moreToolsRef.current && !moreToolsRef.current.contains(target)) {
          setIsMoreToolsOpen(false);
        }
      } catch {}
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header
      id="header-navbar"
      className={`sticky top-0 z-30 backdrop-blur-xl border-b transition-colors px-2.5 sm:px-4 lg:px-6 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-4 ${
      isCyberpunk
        ? 'bg-[#030712]/92 border-cyan-500/20 text-zinc-100 shadow-[0_4px_25px_rgba(0,240,255,0.06)]'
        : isDark 
        ? 'bg-[#0A0A0B]/90 border-white/[0.08] text-zinc-100' 
        : 'bg-white/90 border-slate-200/90 text-slate-900 shadow-xs'
    }`}>
      {/* Brand Logo & Title */}
      <div className="flex items-center gap-2 min-w-0 flex-1 md:flex-initial md:shrink">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={isSidebarOpen ? "Collapse Syllabus Navigation" : "Open Syllabus Navigation"}
            aria-label="Toggle Syllabus Navigation"
            aria-expanded={Boolean(isSidebarOpen)}
            className={`p-2 rounded-xl border transition shadow-xs flex items-center gap-1.5 text-xs font-semibold shrink-0 min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] justify-center ${
              isSidebarOpen
                ? isCyberpunk
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                  : isDark
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-xs'
                  : 'bg-cyan-100 text-cyan-800 border-cyan-300 font-bold shadow-xs'
                : isCyberpunk
                ? 'bg-[#0A1020] hover:bg-[#101A30] text-zinc-300 hover:text-cyan-300 border-cyan-500/20'
                : isDark
                ? 'bg-[#14141C] hover:bg-[#1C1C26] text-zinc-300 hover:text-white border-white/[0.08]'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-950 border-slate-200'
            }`}
          >
            <Menu className={`w-4 h-4 ${isCyberpunk ? 'text-cyan-400' : 'text-cyan-500'}`} />
            <span className="hidden xl:inline text-xs">Syllabus</span>
          </button>
        )}

        <button
          onClick={() => onSetView?.('home')}
          className="flex items-center gap-1.5 sm:gap-2.5 text-left group min-w-0"
          title="Return to Home Dashboard"
        >
          <div className={`w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 rounded-xl flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition ${
            isCyberpunk
              ? 'bg-gradient-to-tr from-cyan-400 via-teal-500 to-emerald-400 shadow-[0_0_18px_rgba(0,240,255,0.45)] text-black'
              : 'bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 shadow-md shadow-cyan-500/20'
          }`}>
            <Atom className={`w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 animate-spin-slow ${isCyberpunk ? 'text-slate-950 stroke-[2.5]' : ''}`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <h1 className={`font-extrabold text-xs sm:text-sm lg:text-base xl:text-lg tracking-tight transition truncate max-w-[112px] xs:max-w-[135px] sm:max-w-[165px] md:max-w-[185px] xl:max-w-none ${
                isCyberpunk
                  ? 'text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-teal-200 to-emerald-300 font-mono'
                  : isDark ? 'text-zinc-100 group-hover:text-cyan-400' : 'text-slate-900 group-hover:text-cyan-600'
              }`}>
                JEE 3D Physics Lab
              </h1>
              <span className={`hidden 2xl:inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                isCyberpunk
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30 shadow-[0_0_8px_rgba(0,240,255,0.2)]'
                  : isDark ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-cyan-50 text-cyan-700 border-cyan-200'
              }`}>
                {isCyberpunk ? '⚡ SYNAPSE HUD' : 'JEE Main & Adv'}
              </span>
              <div className={`hidden 2xl:flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                isCyberpunk
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300 shadow-[0_0_8px_rgba(0,255,157,0.2)]'
                  : isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}>
                <Sparkles className="w-2.5 h-2.5 text-emerald-400" />
                <span>Founder: <strong className={isDark ? "text-emerald-200" : "text-emerald-900"}>Sanjay.J</strong></span>
              </div>
            </div>
            <p className={`text-[10px] sm:text-[11px] font-medium hidden xl:block truncate ${
              isDark ? 'text-zinc-400' : 'text-slate-500'
            }`}>
              Interactive 3D Simulations & Coaching • Founded by <span className={isCyberpunk ? "text-cyan-300 font-semibold" : isDark ? "text-cyan-300 font-semibold" : "text-cyan-700 font-semibold"}>Sanjay.J</span>
            </p>
          </div>
        </button>
      </div>

      {/* View Mode Switcher (Tablet & Desktop — Mobile uses bottom navigation bar to prevent narrow-screen header collision) */}
      {onSetView && (
        <div className={`hidden md:flex items-center p-1 rounded-xl border shrink-0 ${
          isCyberpunk
            ? 'bg-[#060B18] border-cyan-500/25 shadow-inner'
            : isDark ? 'bg-[#12121A] border-white/[0.08]' : 'bg-slate-100 border-slate-200'
        }`}>
          <button
            onClick={() => onSetView('home')}
            className={`px-2 sm:px-2.5 xl:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 sm:gap-1.5 ${
              currentView === 'home'
                ? isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-black font-extrabold shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm shadow-cyan-500/20'
                : isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Home Dashboard"
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline lg:hidden">Home</span>
            <span className="hidden lg:inline">Home Hub</span>
          </button>
          <button
            onClick={() => onSetView('lab')}
            className={`px-2 sm:px-2.5 xl:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 sm:gap-1.5 cursor-pointer ${
              currentView === 'lab'
                ? isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-black font-extrabold shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm shadow-cyan-500/20'
                : isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-600 hover:text-slate-900'
            }`}
            title="3D Physics Studio"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline lg:hidden">3D Lab</span>
            <span className="hidden lg:inline">3D Studio</span>
          </button>
          <button
            onClick={() => onSetView('arena')}
            className={`px-2 sm:px-2.5 xl:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 sm:gap-1.5 cursor-pointer ${
              currentView === 'arena'
                ? isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-black font-extrabold shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm shadow-cyan-500/20'
                : isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Open JEE Questions Arena (2015-2026 Archive & Mocks)"
          >
            <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden sm:inline lg:hidden">Arena</span>
            <span className="hidden lg:inline">JEE Arena</span>
            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono hidden 2xl:inline border ${
              isDark
                ? 'bg-purple-500/20 text-purple-300 border-purple-400/30'
                : 'bg-purple-100 text-purple-800 border-purple-300'
            }`}>
              '15–'26
            </span>
          </button>
        </div>
      )}

      {/* Global Intelligent Physics Search Toolbar */}
      <div className="hidden lg:block flex-1 min-w-[160px] max-w-xs xl:max-w-md mx-1 xl:mx-2">
        <SmartSearchToolbar
          allConcepts={ALL_CONCEPTS}
          onSelectConcept={onSelectConcept}
          onSetView={onSetView}
        />
      </div>

      {/* Action Tools */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Mobile Search Button */}
        <button
          onClick={() => setIsMobileSearchModalOpen(true)}
          className={`lg:hidden p-2 rounded-xl border transition flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] ${
            isCyberpunk
              ? 'bg-[#060B18] border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20'
              : isDark
              ? 'bg-[#121216] border-white/[0.08] text-zinc-300 hover:text-white hover:bg-[#1A1A22]'
              : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200'
          }`}
          title="Search Formulas & Concepts"
          aria-label="Search Formulas & Concepts"
        >
          <Search className="w-4 h-4 text-cyan-400" />
        </button>

        {/* PWA In-App Install Button (auto-hides when already installed in standalone mode) */}
        <PWAInstallButton />

        {/* Primary Direct Action Buttons */}
        {onOpenPdfModal && (
          <button
            onClick={() => onOpenPdfModal()}
            className={`hidden 2xl:flex px-2.5 sm:px-3 py-1.5 rounded-xl border transition items-center gap-1.5 text-xs font-semibold shadow-xs shrink-0 ${
              isCyberpunk
                ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-400/40 shadow-[0_0_10px_rgba(0,240,255,0.2)]'
                : isDark
                ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/35'
                : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border-cyan-300'
            }`}
            title="Download JEE Chapter-Wise PDF Formula Sheets"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>PDF Sheets</span>
          </button>
        )}

        {onOpenFormulaHub && (
          <button
            id="header-formula-btn"
            onClick={onOpenFormulaHub}
            className={`hidden lg:flex px-2.5 sm:px-3 py-1.5 rounded-xl border transition items-center gap-1.5 text-xs font-semibold shadow-xs shrink-0 ${
              isCyberpunk
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/40 shadow-[0_0_10px_rgba(0,255,157,0.2)]'
                : isDark
                ? 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border-cyan-200'
            }`}
            title="Open Complete JEE Physics Formula & Law Hub"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden xl:inline">Formulas</span>
          </button>
        )}

        {onOpenAnalytics && (
          <button
            onClick={onOpenAnalytics}
            className={`hidden 2xl:flex px-2.5 sm:px-3 py-1.5 rounded-xl border transition items-center gap-1.5 text-xs font-semibold shadow-xs shrink-0 ${
              isCyberpunk
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/40 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                : isDark
                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
            }`}
            title="Open JEE Physics Weightage & Score Intelligence Hub"
          >
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            <span>Analytics</span>
          </button>
        )}

        {/* Student Profile Identity Button */}
        {onOpenProfile && (
          <button
            type="button"
            onClick={onOpenProfile}
            className={`flex px-2.5 py-2 rounded-xl border transition items-center justify-center gap-1.5 text-xs font-semibold shadow-xs shrink-0 cursor-pointer min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] ${
              userName
                ? isCyberpunk
                  ? 'bg-cyan-950/70 hover:bg-cyan-900/80 text-cyan-200 border-cyan-400/40 shadow-[0_0_10px_rgba(0,240,255,0.15)]'
                  : isDark
                  ? 'bg-[#181824] hover:bg-[#202030] text-zinc-200 border-white/[0.12]'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200 shadow-sm'
                : isDark
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
            }`}
            title={userName ? `Registered Student: ${userName} (Click to view/edit profile)` : 'Register Student Profile'}
            aria-label={userName ? `Student Profile: ${userName}` : 'Register Student Profile'}
          >
            <div className="w-5 h-5 xs:w-4 xs:h-4 rounded-full bg-gradient-to-tr from-cyan-400 to-emerald-400 flex items-center justify-center text-[10px] text-black font-black uppercase shrink-0">
              {userName ? userName.charAt(0) : '?'}
            </div>
            <span className="hidden xs:inline max-w-[72px] md:max-w-[90px] xl:max-w-[120px] truncate font-medium">
              {userName || 'Register'}
            </span>
          </button>
        )}

        {/* Dynamic Screen Profile & 4:3 Projector Auto-Calibration Badge */}
        {onToggleProjectorMode && (
          <button
            type="button"
            onClick={onToggleProjectorMode}
            className={`hidden md:flex px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl border transition-[background-color,border-color,color,transform] items-center gap-1.5 shadow-xs active:scale-95 min-h-[38px] sm:min-h-[40px] shrink-0 ${
              isProjectorMode || (screenMetrics && screenMetrics.isProjector43)
                ? isDark
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                  : 'bg-amber-100 text-amber-900 border-amber-400 shadow-xs'
                : isDark
                ? 'bg-[#14141C] border-white/[0.08] text-zinc-300 hover:text-white hover:bg-[#1C1C26]'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200'
            }`}
            title={`Detected Screen: ${screenMetrics ? screenMetrics.profileLabel : 'Adaptive Display'} (${screenMetrics ? screenMetrics.width : ''}×${screenMetrics ? screenMetrics.height : ''}, Ratio ${screenMetrics ? screenMetrics.aspect : ''}). ${isProjectorMode ? 'Projector Calibration Active' : 'Click to calibrate for 4:3 Classroom Projectors'}.`}
            aria-label="Toggle Projector Mode"
          >
            <div className="relative flex items-center justify-center">
              <Tv className={`w-3.5 h-3.5 ${isProjectorMode || (screenMetrics && screenMetrics.isProjector43) ? 'text-amber-500' : 'text-cyan-500'}`} />
              <span className={`absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full ${
                isProjectorMode || (screenMetrics && screenMetrics.isProjector43) ? 'bg-amber-400 ring-2 ring-amber-400/30' : 'bg-emerald-400'
              }`} />
            </div>
            <span className="hidden 2xl:inline text-xs font-bold">
              {screenMetrics?.badgeText || (isProjectorMode ? '4:3 Projector' : 'Screen Auto')}
            </span>
            <span className={`px-1 py-0.5 rounded text-[10px] font-mono font-bold ${
              isProjectorMode || (screenMetrics && screenMetrics.isProjector43)
                ? isDark ? 'bg-amber-500/30 text-amber-200' : 'bg-amber-200 text-amber-950'
                : isDark ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/20' : 'bg-cyan-100 text-cyan-800 border border-cyan-300'
            }`}>
              {isProjectorMode ? '4:3 ON' : screenMetrics ? `${screenMetrics.aspect}:1` : 'AUTO'}
            </span>
          </button>
        )}

        {/* Consolidated "More Tools" Menu */}
        <div ref={moreToolsRef} className="relative">
          <button
            type="button"
            onClick={() => setIsMoreToolsOpen(!isMoreToolsOpen)}
            aria-expanded={isMoreToolsOpen}
            title="More Physics Tools, Syllabus Directory, Guided Tour, Shortcuts & Calibration"
            aria-label="More Physics Tools"
            className={`px-2.5 py-2 rounded-xl border transition-[background-color,border-color,color,transform] flex items-center gap-1.5 shadow-xs active:scale-95 min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] justify-center shrink-0 ${
              isMoreToolsOpen
                ? isCyberpunk
                  ? 'bg-cyan-500/25 text-cyan-300 border-cyan-400/50 shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                  : isDark
                  ? 'bg-white/[0.12] text-white border-white/[0.2]'
                  : 'bg-slate-200 text-slate-900 border-slate-300'
                : isCyberpunk
                ? 'bg-[#060B18] border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/15'
                : isDark
                ? 'bg-[#14141C] border-white/[0.08] text-zinc-300 hover:text-white hover:bg-[#1C1C26]'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950 hover:bg-slate-200'
            }`}
          >
            <MoreVertical className="w-4 h-4 sm:hidden text-cyan-500" />
            <Layers className="w-3.5 h-3.5 hidden sm:block text-cyan-500" />
            <span className="hidden sm:inline text-xs font-bold">Tools</span>
            <ChevronDown className={`w-3 h-3 transition-transform ${isMoreToolsOpen ? 'rotate-180 text-cyan-400' : 'opacity-70'}`} />
          </button>

          {/* More Tools Dropdown */}
          {isMoreToolsOpen && (
            <div className={`absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-1rem)] rounded-2xl border shadow-2xl backdrop-blur-md p-1.5 z-50 flex flex-col gap-1 max-h-[85dvh] overflow-y-auto animate-in fade-in zoom-in-95 ${
              isCyberpunk
                ? 'bg-[#040816]/98 border-cyan-500/40 text-zinc-100 shadow-[0_10px_40px_rgba(0,0,0,0.85)] divide-y divide-cyan-950/40'
                : isDark
                ? 'bg-[#121218]/98 border-white/[0.14] text-zinc-100 shadow-2xl divide-y divide-white/[0.05]'
                : 'bg-white/98 border-slate-200 text-slate-900 shadow-2xl divide-y divide-slate-100'
            }`}>
              <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-400 font-mono flex items-center justify-between">
                <span>Physics Resources & Labs</span>
                <span className="text-[9px] text-zinc-500 font-sans">Quick Access</span>
              </div>

              <div className="flex flex-col gap-0.5 pt-1">
                {onOpenPdfModal && (
                  <button
                    onClick={() => {
                      onOpenPdfModal();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-cyan-500/15 text-cyan-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                      <Download className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">Chapter PDF Sheets</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>High-yield revision notes & formulas</div>
                    </div>
                  </button>
                )}

                {onOpenFormulaHub && (
                  <button
                    onClick={() => {
                      onOpenFormulaHub();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-cyan-500/15 text-cyan-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <BookOpen className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">Formula & Law Hub</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>150+ master formulas & boundary cases</div>
                    </div>
                  </button>
                )}

                {onOpenAnalytics && (
                  <button
                    onClick={() => {
                      onOpenAnalytics();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-emerald-500/15 text-emerald-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <TrendingUp className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">JEE Weightage Analytics</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>10-year exam trend intelligence</div>
                    </div>
                  </button>
                )}

                {onOpenSyllabusDirectory && (
                  <button
                    onClick={() => {
                      onOpenSyllabusDirectory();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-fuchsia-500/15 text-fuchsia-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-fuchsia-500/20 text-fuchsia-400 flex items-center justify-center shrink-0">
                      <Layers className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">Syllabus & 3D Specs</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Full curriculum matrix & parameters</div>
                    </div>
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-0.5 pt-1">
                {onOpenSpotlightTour && (
                  <button
                    onClick={() => {
                      onOpenSpotlightTour();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-cyan-500/15 text-cyan-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">Interactive Spotlight Tour</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Guided walk-through of 3D features</div>
                    </div>
                  </button>
                )}

                {onOpenTutorial && (
                  <button
                    onClick={() => {
                      onOpenTutorial();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-indigo-500/15 text-indigo-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                      <HelpCircle className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">Step-by-Step Tutorial</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Learn how to experiment effectively</div>
                    </div>
                  </button>
                )}

                {onOpenShortcuts && (
                  <button
                    onClick={() => {
                      onOpenShortcuts();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center gap-2.5 ${
                      isCyberpunk ? 'hover:bg-cyan-500/15 text-cyan-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-white/10 text-zinc-300 flex items-center justify-center shrink-0">
                      <Keyboard className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-xs">Keyboard Shortcuts</div>
                        <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Hotkeys for power users</div>
                      </div>
                      <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${
                        isDark ? 'bg-black/30 border-white/10 text-zinc-300' : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}>?</kbd>
                    </div>
                  </button>
                )}

                {/* Quantum HUD Cursor Toggle */}
                <button
                  type="button"
                  onClick={handleToggleCursor}
                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center justify-between gap-2.5 ${
                    isCyberpunk ? 'hover:bg-cyan-500/15 text-cyan-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                      <MousePointer className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs">Quantum HUD Cursor</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                        {isCursorEnabled ? 'Active (zero latency)' : 'Disabled (standard OS)'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 border ${
                      isCursorEnabled
                        ? isDark
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : isDark
                        ? 'bg-white/10 text-zinc-400 border-white/10'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                    }`}
                  >
                    {isCursorEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* 4:3 Projector & Classroom Display Mode */}
                {onToggleProjectorMode && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleProjectorMode();
                      setIsMoreToolsOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center justify-between gap-2.5 ${
                      isCyberpunk ? 'hover:bg-amber-500/15 text-amber-200' : isDark ? 'hover:bg-white/[0.06] text-zinc-200' : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                        <Tv className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs">4:3 Projector Mode</div>
                        <div className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                          {isProjectorMode ? '4:3 Presentation Calibration ON' : 'Optimize for 4:3 projectors'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 border ${
                        isProjectorMode
                          ? isDark
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                          : isDark
                          ? 'bg-white/10 text-zinc-400 border-white/10'
                          : 'bg-slate-100 text-slate-600 border-slate-300'
                      }`}
                    >
                      {isProjectorMode ? '4:3 ON' : 'AUTO'}
                    </span>
                  </button>
                )}

                {/* Install App (PWA) Menu Action */}
                <PWAInstallButton
                  variant="menu-item"
                  onActionComplete={() => setIsMoreToolsOpen(false)}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Search & Quick Tools Modal Overlay — Portaled to body to escape sticky header backdrop-blur stacking context */}
      {isMobileSearchModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex flex-col p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] animate-fadeIn lg:hidden">
          <div className={`rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] min-h-0 ${
            isCyberpunk
              ? 'bg-[#030712] border-cyan-500/30'
              : isDark ? 'bg-[#121218] border-white/[0.12]' : 'bg-white border-slate-200'
          }`}>
            <div className={`p-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${
              isCyberpunk
                ? 'border-cyan-500/25 bg-[#060B18]'
                : isDark ? 'border-white/[0.08] bg-[#161622]' : 'border-slate-200 bg-slate-50'
            }`}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-400 to-emerald-400 p-[1px]">
                  <div className="w-full h-full rounded-[11px] bg-[#050914] flex items-center justify-center">
                    <Search className="w-4 h-4 text-cyan-300" />
                  </div>
                </div>
                <div>
                  <h3 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Smart Physics Search</h3>
                  <p className={`text-[10px] ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Search acronyms, formulas & 3D labs</p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileSearchModalOpen(false)}
                className={`p-2 rounded-xl cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center ${isDark ? 'text-zinc-400 hover:text-zinc-100' : 'text-slate-500 hover:text-slate-900'}`}
                aria-label="Close search"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Actions in Mobile Modal */}
            <div className={`p-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
              isCyberpunk
                ? 'bg-[#040814] border-cyan-500/20'
                : isDark ? 'bg-[#0E0E14] border-white/[0.05]' : 'bg-slate-100/70 border-slate-200'
            }`}>
              <span className={`text-[11px] font-semibold ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>HUD Theme:</span>
              <button
                onClick={cycleTheme}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer min-h-[40px] ${
                  isCyberpunk
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40 shadow-[0_0_10px_rgba(0,240,255,0.2)]'
                    : isDark
                    ? 'bg-amber-400/10 text-amber-300 border-amber-400/30'
                    : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                }`}
              >
                {isCyberpunk ? <Zap className="w-3.5 h-3.5 text-cyan-400 fill-current" /> : isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
                <span>{isCyberpunk ? 'Cyberpunk Synapse' : isDark ? 'Switch to Light' : 'Switch to Synapse'}</span>
              </button>
            </div>

            <div className="p-3 flex-1 min-h-0 overflow-y-auto">
              <SmartSearchToolbar
                allConcepts={ALL_CONCEPTS}
                onSelectConcept={onSelectConcept}
                onSetView={onSetView}
                isMobileModal={true}
                onCloseMobileModal={() => setIsMobileSearchModalOpen(false)}
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
  );
};

export const Header = React.memo(HeaderComponent);


