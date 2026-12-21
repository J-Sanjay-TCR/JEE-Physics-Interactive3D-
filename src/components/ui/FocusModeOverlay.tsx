import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, type Variants } from 'motion/react';
import { PhysicsConcept, RealtimeQuantity } from '../../types';
import {
  Minimize2,
  Maximize2,
  RotateCcw,
  Sliders,
  LineChart,
  BookOpen,
  Sparkles,
  TrendingUp,
  Tag,
  Grid,
  Compass,
  ChevronRight,
  Keyboard,
  Camera,
  ZoomIn,
  ZoomOut,
  Target,
  AlertTriangle,
  Flame,
  CheckCircle2,
} from 'lucide-react';
import { Latex } from './Latex';
import { LiveGraphPanel } from './LiveGraphPanel';
import { computeSafeLiveQuantities, useLiveSimClock } from '../../utils/liveSimHooks';

interface FocusBottomTelemetryBarProps {
  concept: PhysicsConcept;
  params: Record<string, number>;
  simTime: number;
  simTimeRef?: React.MutableRefObject<number>;
  isPlaying?: boolean;
  fallbackQuantities?: RealtimeQuantity[];
  isDrawerOpen: boolean;
  onToggleDrawer: () => void;
}

const FocusBottomTelemetryBar = React.memo<FocusBottomTelemetryBarProps>(({
  concept,
  params,
  simTime,
  simTimeRef,
  isPlaying,
  fallbackQuantities = [],
  isDrawerOpen,
  onToggleDrawer,
}) => {
  const activeTime = useLiveSimClock(simTimeRef, simTime, Boolean(isPlaying));
  const computedQuantities = React.useMemo(() => {
    const q = computeSafeLiveQuantities(concept, params, activeTime);
    return q.length > 0 ? q : fallbackQuantities;
  }, [concept, params, activeTime, fallbackQuantities]);

  return (
    <div className="flex items-end justify-between gap-2 sm:gap-3 pointer-events-auto flex-nowrap shrink-0 pb-[4.35rem] sm:pb-[4.75rem] min-w-0 max-w-full">
      {/* Quick Drawer & Time Status */}
      <div className="flex items-center gap-1.5 sm:gap-2 bg-[#0C0D14]/96 p-1.5 sm:p-2 rounded-2xl border border-white/[0.14] shadow-2xl shrink-0">
        <div className="px-2 sm:px-3 py-1.5 rounded-xl bg-[#161622] border border-white/[0.08] font-mono text-xs text-cyan-300 font-bold flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px]">
          <span className="text-zinc-500 font-sans text-[10px]">TIME</span>
          <span>{activeTime.toFixed(2)}s</span>
        </div>
        <button
          type="button"
          onClick={onToggleDrawer}
          className="px-2.5 sm:px-3 py-1.5 min-h-[38px] sm:min-h-[34px] rounded-xl bg-[#161622] hover:bg-[#202030] text-zinc-300 hover:text-white border border-white/[0.08] transition text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          title="Toggle Control Drawer (D)"
        >
          <Sliders className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="hidden xs:inline">{isDrawerOpen ? 'Close Drawer' : 'Parameters (D)'}</span>
          <span className="xs:hidden">{isDrawerOpen ? 'Close' : 'Params'}</span>
        </button>
      </div>

      {/* Live Telemetry Quantities HUD Pills */}
      {computedQuantities.length > 0 && (
        <div className="flex items-center gap-2 bg-[#0C0D14]/96 p-1.5 sm:p-2 rounded-2xl border border-white/[0.14] shadow-2xl min-w-0 max-w-full overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 px-2 text-[10px] font-bold text-zinc-400 uppercase tracking-wider shrink-0 hidden sm:flex">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live Telemetry:</span>
          </div>

          {computedQuantities.map((q, idx) => (
            <div
              key={idx}
              className="px-2.5 py-1 sm:py-1.5 rounded-xl bg-[#161622] border border-white/[0.08] flex items-center gap-1.5 text-xs shrink-0"
            >
              <span className="text-zinc-400 text-[11px] font-medium">{q.label}:</span>
              <span className="font-mono font-bold text-cyan-300 text-xs">
                {typeof q.value === 'number' ? q.value.toFixed(2) : q.value}
              </span>
              <span className="text-zinc-500 text-[10px]">{q.unit}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

interface FocusModeOverlayProps {
  concept: PhysicsConcept;
  params: Record<string, number>;
  onChangeParam: (id: string, val: number) => void;
  liveQuantities?: RealtimeQuantity[];
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onReset?: () => void;
  speed?: number;
  onChangeSpeed?: (speed: number) => void;
  simTime: number;
  simTimeRef?: React.MutableRefObject<number>;
  onExitFocusMode: () => void;
  showVectors: boolean;
  showLabels: boolean;
  showTrajectory: boolean;
  showGrid: boolean;
  showAxes: boolean;
  onToggleVectors: () => void;
  onToggleLabels: () => void;
  onToggleTrajectory: () => void;
  onToggleGrid: () => void;
  onToggleAxes: () => void;
  onApplyPreset: (preset: Record<string, number>) => void;
  onOpenShortcuts?: () => void;
  isDark?: boolean;
  isARMode?: boolean;
  onToggleAR?: () => void;
  onDrawerOpenChange?: (open: boolean) => void;
}

const FocusModeOverlayComponent: React.FC<FocusModeOverlayProps> = ({
  concept,
  params,
  onChangeParam,
  liveQuantities = [],
  isPlaying,
  onTogglePlay,
  onReset,
  speed,
  onChangeSpeed,
  simTime,
  simTimeRef,
  onExitFocusMode,
  showVectors,
  showLabels,
  showTrajectory,
  showGrid,
  showAxes,
  onToggleVectors,
  onToggleLabels,
  onToggleTrajectory,
  onToggleGrid,
  onToggleAxes,
  onApplyPreset,
  onOpenShortcuts,
  isARMode = false,
  onToggleAR,
  onDrawerOpenChange,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768;
    }
    return false;
  });

  useEffect(() => {
    onDrawerOpenChange?.(isDrawerOpen);
  }, [isDrawerOpen, onDrawerOpenChange]);
  const DRAWER_TABS = ['params', 'graphs', 'equations', 'jee'] as const;
  type DrawerTabKey = typeof DRAWER_TABS[number];
  const [drawerTab, setDrawerTab] = useState<DrawerTabKey>('params');
  const [drawerDirection, setDrawerDirection] = useState<number>(1);

  const handleDrawerTabSelect = (nextTab: DrawerTabKey) => {
    setDrawerTab((prev) => {
      if (prev === nextTab) return prev;
      const prevIdx = DRAWER_TABS.indexOf(prev);
      const nextIdx = DRAWER_TABS.indexOf(nextTab);
      setDrawerDirection(nextIdx >= prevIdx ? 1 : -1);
      return nextTab;
    });
  };

  const drawerSlideVariants: Variants = {
    initial: (direction: number) => ({
      x: direction >= 0 ? 32 : -32,
      opacity: 0,
      scale: 0.985,
    }),
    animate: {
      x: 0,
      opacity: 1,
      scale: 1,
      transition: {
        x: { type: 'spring' as const, stiffness: 350, damping: 28, mass: 0.7 },
        opacity: { duration: 0.22, ease: 'easeOut' as const },
        scale: { duration: 0.22, ease: 'easeOut' as const },
      },
    },
    exit: (direction: number) => ({
      x: direction >= 0 ? -26 : 26,
      opacity: 0,
      scale: 0.985,
      transition: {
        x: { duration: 0.16, ease: 'easeIn' as const },
        opacity: { duration: 0.14, ease: 'easeIn' as const },
        scale: { duration: 0.14 },
      },
    }),
  };
  const [activeCamPreset, setActiveCamPreset] = useState<'3d' | 'front' | 'top' | 'side'>('3d');
  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);

  // Speed levels available in simulation
  const SPEEDS = [0.25, 0.5, 1.0, 1.5, 2.0];

  const handleCameraPreset = (view: '3d' | 'front' | 'top' | 'side') => {
    setActiveCamPreset(view);
    window.dispatchEvent(new CustomEvent('physics-canvas-camera-preset', { detail: view }));
  };

  const handleResetCamera = () => {
    setActiveCamPreset('3d');
    window.dispatchEvent(new CustomEvent('physics-canvas-reset-camera'));
  };

  const handleZoom = (factor: number) => {
    window.dispatchEvent(new CustomEvent('physics-canvas-zoom', { detail: factor }));
  };

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Synchronize fullscreen state if changed externally
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    const handleCameraResetSync = () => {
      setActiveCamPreset('3d');
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('physics-canvas-camera-reset-complete', handleCameraResetSync);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('physics-canvas-camera-reset-complete', handleCameraResetSync);
    };
  }, []);

  // Global hotkeys for immersive lab experience
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.key === 'Escape' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        onExitFocusMode();
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        onOpenShortcuts?.();
      } else if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        onTogglePlay?.();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        onReset?.();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        if (onChangeSpeed && speed !== undefined) {
          const currentIndex = SPEEDS.findIndex((s) => Math.abs(s - speed) < 0.05);
          if (e.shiftKey) {
            // Slow down (cycle backwards)
            const nextIndex = currentIndex <= 0 ? SPEEDS.length - 1 : currentIndex - 1;
            onChangeSpeed(SPEEDS[nextIndex]);
          } else {
            // Speed up (cycle forwards)
            const nextIndex = currentIndex === -1 || currentIndex >= SPEEDS.length - 1 ? 0 : currentIndex + 1;
            onChangeSpeed(SPEEDS[nextIndex]);
          }
        }
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        onToggleVectors();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        onToggleLabels();
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        onToggleTrajectory();
      } else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        onToggleGrid();
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        onToggleAxes();
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        onToggleAR?.();
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setIsDrawerOpen((prev) => !prev);
      } else if (e.key === '1') {
        e.preventDefault();
        handleDrawerTabSelect('params');
        setIsDrawerOpen(true);
      } else if (e.key === '2') {
        e.preventDefault();
        handleDrawerTabSelect('graphs');
        setIsDrawerOpen(true);
      } else if (e.key === '3') {
        e.preventDefault();
        handleDrawerTabSelect('equations');
        setIsDrawerOpen(true);
      } else if (e.key === '4') {
        e.preventDefault();
        handleDrawerTabSelect('jee');
        setIsDrawerOpen(true);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoom(0.82);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoom(1.22);
      } else if (e.key === '0') {
        e.preventDefault();
        handleResetCamera();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onExitFocusMode,
    onTogglePlay,
    onReset,
    speed,
    onChangeSpeed,
    onToggleVectors,
    onToggleLabels,
    onToggleTrajectory,
    onToggleGrid,
    onToggleAxes,
    onToggleAR,
    onOpenShortcuts,
  ]);

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] px-2.5 sm:p-4 overflow-hidden z-[25] select-none">
      {/* 1. TOP FLOATING ISLAND BAR */}
      <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center justify-between gap-2 sm:gap-3 pointer-events-auto shrink-0 min-w-0">
        {/* Left: Concept Title & Focus Mode Badge */}
        <div className="flex items-center gap-2 sm:gap-3 bg-[#0C0D14]/96 p-2 sm:px-3.5 sm:py-2 rounded-2xl border border-white/[0.14] shadow-2xl max-w-full sm:max-w-[36%] lg:max-w-[40%] min-w-0 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-slate-950 font-bold shadow-lg shadow-cyan-500/20 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>

          <div className="min-w-0 pr-1 sm:pr-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-extrabold text-white truncate tracking-tight">
                {concept.title}
              </h2>
              <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                Focus Mode (F)
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 truncate hidden md:block">
              {concept.topic} • {concept.subtitle}
            </p>
          </div>
        </div>

        {/* Center/Right: Visual Layer Toggles, Camera Presets, and Lab Controls */}
        <div className="flex items-center gap-1.5 bg-[#0C0D14]/96 p-1.5 rounded-2xl border border-white/[0.14] shadow-2xl flex-nowrap overflow-x-auto no-scrollbar max-w-full min-w-0">
          {/* Camera View Angle Presets */}
          <div className="flex items-center gap-0.5 bg-[#14141E] p-1 rounded-xl border border-white/[0.08] shrink-0">
            {(['3d', 'front', 'top', 'side'] as const).map((view) => (
              <button
                key={view}
                onClick={() => handleCameraPreset(view)}
                title={`Switch camera to ${view.toUpperCase()} angle`}
                className={`px-2.5 py-1.5 min-h-[34px] sm:min-h-[28px] rounded-lg text-[10px] font-bold uppercase transition ${
                  activeCamPreset === view
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
                }`}
              >
                {view}
              </button>
            ))}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleResetCamera();
              }}
              aria-label="Reset Camera & Recenter View"
              title="Reset Camera & Recenter View (0)"
              className="p-1.5 min-h-[34px] min-w-[34px] sm:min-h-[28px] sm:min-w-[28px] rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-white/[0.06] transition flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Quick Canvas Zoom Controls */}
          <div className="flex items-center gap-0.5 bg-[#14141E] p-1 rounded-xl border border-white/[0.08] shrink-0">
            <button
              onClick={() => handleZoom(0.82)}
              title="Zoom In (+ or Scroll Up)"
              className="p-1.5 min-h-[34px] min-w-[34px] sm:min-h-[28px] sm:min-w-[28px] rounded-lg text-zinc-400 hover:text-cyan-300 hover:bg-white/[0.06] transition flex items-center justify-center"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => handleZoom(1.22)}
              title="Zoom Out (- or Scroll Down)"
              className="p-1.5 min-h-[34px] min-w-[34px] sm:min-h-[28px] sm:min-w-[28px] rounded-lg text-zinc-400 hover:text-cyan-300 hover:bg-white/[0.06] transition flex items-center justify-center"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-5 w-px bg-white/[0.12] mx-0.5 hidden sm:block" />

          {/* Vectors */}
          <button
            onClick={onToggleVectors}
            title="Toggle Vectors (V)"
            className={`p-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
              showVectors
                ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="hidden lg:inline text-[11px]">Vectors</span>
          </button>

          {/* Labels */}
          <button
            onClick={onToggleLabels}
            title="Toggle Labels (L)"
            className={`p-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
              showLabels
                ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40 shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span className="hidden lg:inline text-[11px]">Labels</span>
          </button>

          {/* Trajectory Path */}
          <button
            onClick={onToggleTrajectory}
            title="Toggle Trajectory Path (O)"
            className={`p-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
              showTrajectory
                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline text-[11px]">Path</span>
          </button>

          {/* Grid */}
          <button
            onClick={onToggleGrid}
            title="Toggle Floor Grid (G)"
            className={`p-2 rounded-xl text-xs transition ${
              showGrid
                ? 'bg-white/15 text-zinc-100 border border-white/20'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          {/* Axes */}
          <button
            onClick={onToggleAxes}
            title="Toggle Coordinate Axes (X)"
            className={`p-2 rounded-xl text-xs transition ${
              showAxes
                ? 'bg-white/15 text-zinc-100 border border-white/20'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
          </button>

          <div className="h-5 w-px bg-white/[0.12] mx-0.5" />

          {/* Shortcuts Cheat Sheet */}
          {onOpenShortcuts && (
            <button
              onClick={onOpenShortcuts}
              title="Keyboard Shortcuts (?)"
              className="p-2 rounded-xl text-xs text-zinc-300 hover:text-white hover:bg-white/10 transition border border-transparent hover:border-white/15"
              aria-label="Keyboard Shortcuts"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>
          )}

          {/* AR View Toggle in Focus Mode */}
          {onToggleAR && (
            <button
              onClick={onToggleAR}
              title={isARMode ? "Exit AR View (A)" : "Enter AR View (A) - Camera Overlay in Physical Room"}
              className={`px-3 py-2 min-h-[38px] sm:min-h-[34px] rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                isARMode
                  ? 'bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)] border border-emerald-400'
                  : 'bg-emerald-500/20 text-emerald-300 hover:text-white hover:bg-emerald-500/30 border border-emerald-500/30'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{isARMode ? 'Exit AR' : 'AR View'}</span>
            </button>
          )}

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            className="p-2 min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] rounded-xl text-xs text-zinc-300 hover:text-white hover:bg-white/10 transition border border-transparent hover:border-white/15 shrink-0 flex items-center justify-center"
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {/* Drawer Toggle */}
          <button
            onClick={() => setIsDrawerOpen(!isDrawerOpen)}
            title={isDrawerOpen ? "Hide Overlay Drawer (D)" : "Open Controls & Graphs Overlay (D)"}
            className={`px-3 py-2 min-h-[38px] sm:min-h-[34px] rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
              isDrawerOpen
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                : 'bg-white/10 text-zinc-200 hover:bg-white/20 border border-white/[0.1]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isDrawerOpen ? 'Hide Drawer' : 'Controls & Graphs'}</span>
          </button>

          {/* Exit Focus Mode Button */}
          <button
            onClick={onExitFocusMode}
            title="Exit Focus Mode (Esc or F)"
            className="px-3 py-2 min-h-[38px] sm:min-h-[34px] rounded-xl text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 transition flex items-center gap-1.5 shadow-md shadow-rose-950/30 shrink-0 whitespace-nowrap"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Exit Focus</span>
          </button>
        </div>
      </div>

      {/* 2. MIDDLE FLEX STAGE & COLLAPSIBLE RIGHT DRAWER (Never overlaps Top Bar or Bottom Telemetry) */}
      <div className="flex-1 min-h-0 relative my-2 flex justify-end items-stretch pointer-events-none">
        <div
          className={`w-full sm:w-96 max-w-full min-w-0 h-full max-h-full pointer-events-auto transition-all duration-300 ease-in-out flex flex-col min-h-0 z-30 ${
            isDrawerOpen
              ? 'translate-x-0 opacity-100'
              : 'translate-x-[110%] opacity-0 pointer-events-none'
          }`}
        >
          <div className="h-full min-h-0 bg-[#0C0D14]/97 rounded-3xl border border-white/[0.14] shadow-2xl flex flex-col overflow-hidden text-zinc-100">
          {/* Drawer Header & Tabs */}
          <div className="p-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-[#12131C]">
            <div className="flex items-center gap-1 bg-[#08080C] p-1 rounded-xl border border-white/[0.08] overflow-x-auto no-scrollbar min-w-0">
              <button
                onClick={() => handleDrawerTabSelect('params')}
                className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-[30px] rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                  drawerTab === 'params'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Sliders</span>
              </button>
              <button
                onClick={() => handleDrawerTabSelect('graphs')}
                className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-[30px] rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                  drawerTab === 'graphs'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <LineChart className="w-3.5 h-3.5" />
                <span>Graphs</span>
              </button>
              <button
                onClick={() => handleDrawerTabSelect('equations')}
                className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-[30px] rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                  drawerTab === 'equations'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Formulas</span>
              </button>
              <button
                onClick={() => handleDrawerTabSelect('jee')}
                className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-[30px] rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                  drawerTab === 'jee'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-sm font-extrabold'
                    : 'text-amber-400 hover:text-amber-300'
                }`}
              >
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span>JEE Insights</span>
              </button>
            </div>

            <button
              onClick={() => setIsDrawerOpen(false)}
              className="p-2 min-h-[38px] min-w-[38px] rounded-xl text-zinc-400 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] transition shrink-0 flex items-center justify-center"
              title="Minimize Overlay Drawer (D)"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Content Area */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar">
            <AnimatePresence mode="wait" custom={drawerDirection} initial={false}>
              {drawerTab === 'params' && (
                <motion.div
                  key="drawer-tab-params"
                  custom={drawerDirection}
                  variants={drawerSlideVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-4"
                >
                {/* Special Case Presets if available */}
                {concept.specialCases && concept.specialCases.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Boundary & Critical Cases</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {concept.specialCases.map((sc) => (
                        <button
                          key={sc.id}
                          onClick={() => sc.parameterPreset && onApplyPreset(sc.parameterPreset)}
                          className="p-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 text-left transition flex items-center justify-between gap-2 group"
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-amber-200 block truncate group-hover:text-amber-100">
                              {sc.title}
                            </span>
                            <span className="text-[10px] text-amber-300/70 block truncate">
                              {sc.description}
                            </span>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-amber-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Parameters Sliders List */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                    <span>Physics Parameters</span>
                    <span className="text-cyan-400 font-mono text-[10px]">
                      {concept.parameters.length} Variables
                    </span>
                  </div>

                  {concept.parameters.map((p) => {
                    const val = params[p.id] ?? p.defaultVal;
                    return (
                      <div
                        key={p.id}
                        className="p-3 rounded-2xl bg-[#14141E] border border-white/[0.08] space-y-2 hover:border-white/[0.15] transition"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-zinc-200 truncate pr-2">
                            {p.label}
                          </span>
                          <span className="font-mono font-bold text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded-md border border-cyan-500/20 text-[11px] shrink-0">
                            {val.toFixed(2)} {p.unit}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <input
                            type="range"
                            min={p.min}
                            max={p.max}
                            step={p.step}
                            value={val}
                            onChange={(e) => onChangeParam(p.id, parseFloat(e.target.value))}
                            className="flex-1 h-1.5 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
                          <span>{p.min} {p.unit}</span>
                          <span className="text-zinc-400">
                            <Latex math={p.symbol} />
                          </span>
                          <span>{p.max} {p.unit}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {drawerTab === 'graphs' && (
              <motion.div
                key="drawer-tab-graphs"
                custom={drawerDirection}
                variants={drawerSlideVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-3"
              >
                <div className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Real-Time Analytical Curve</span>
                </div>
                <div className="w-full">
                  <LiveGraphPanel
                    graphConfigs={concept.graphConfigs}
                    params={params}
                    simTime={simTime}
                    simTimeRef={simTimeRef}
                    isPlaying={Boolean(isPlaying && isDrawerOpen && drawerTab === 'graphs')}
                  />
                </div>
              </motion.div>
            )}

            {drawerTab === 'equations' && (
              <motion.div
                key="drawer-tab-equations"
                custom={drawerDirection}
                variants={drawerSlideVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-3"
              >
                <div className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Governing Laws & Equations</span>
                </div>
                <div className="space-y-2.5">
                  {concept.formulas.map((f, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-[#14141E] border border-white/[0.08] space-y-1.5"
                    >
                      <div className="text-xs font-bold text-zinc-200">{f.name}</div>
                      <div className="p-2 rounded-xl bg-[#0A0A0E] border border-white/[0.06] text-center overflow-x-auto">
                        <Latex math={f.latex} className="text-cyan-300 font-mono text-xs" />
                      </div>
                      <p className="text-[11px] text-zinc-400">{f.explanation}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {drawerTab === 'jee' && (
              <motion.div
                key="drawer-tab-jee"
                custom={drawerDirection}
                variants={drawerSlideVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-4"
              >
                {/* Weightage & Frequency */}
                <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-transparent border border-amber-500/30 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                      <Flame className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-amber-200">JEE Exam Weightage</div>
                      <div className="text-[10px] text-zinc-400">Past 10 Years Question Frequency</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs">
                    {concept.jeeMain.weightage}
                  </span>
                </div>

                {/* Key Shortcuts */}
                {concept.jeeMain.keyShortcuts && concept.jeeMain.keyShortcuts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Speed Tricks & Shortcuts</span>
                    </div>
                    <div className="space-y-1.5">
                      {concept.jeeMain.keyShortcuts.map((sc, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200"
                        >
                          {sc}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Trap Alerts */}
                {concept.jeeMain.trapAlerts && concept.jeeMain.trapAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Trap Alerts & Negative Marks</span>
                    </div>
                    <div className="space-y-1.5">
                      {concept.jeeMain.trapAlerts.map((trap, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-200"
                        >
                          {trap}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Question Patterns */}
                {concept.jeeMain.commonPatterns && concept.jeeMain.commonPatterns.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-400 uppercase tracking-wider">
                      <Target className="w-3.5 h-3.5" />
                      <span>Frequent Question Archetypes</span>
                    </div>
                    <div className="space-y-1.5">
                      {concept.jeeMain.commonPatterns.map((pat, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-xl bg-[#14141E] border border-white/[0.08] text-xs text-zinc-300"
                        >
                          {pat}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Advanced Multi-concept Links */}
                {concept.jeeAdvanced.multiConceptLinks && concept.jeeAdvanced.multiConceptLinks.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-purple-400 uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>JEE Advanced Integrations</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {concept.jeeAdvanced.multiConceptLinks.map((link, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300 text-[11px] font-semibold"
                        >
                          {link}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        </div>
        </div>
      </div>

      {/* 3. BOTTOM FLOATING TELEMETRY & DRAWER STATUS (Elevated cleanly above Playback Dock) */}
      <FocusBottomTelemetryBar
        concept={concept}
        params={params}
        simTime={simTime}
        simTimeRef={simTimeRef}
        isPlaying={isPlaying}
        fallbackQuantities={liveQuantities}
        isDrawerOpen={isDrawerOpen}
        onToggleDrawer={() => setIsDrawerOpen((prev) => !prev)}
      />
    </div>
  );
};

export const FocusModeOverlay = React.memo(FocusModeOverlayComponent);
