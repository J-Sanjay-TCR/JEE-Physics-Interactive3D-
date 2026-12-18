import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense } from 'react';
import { motion, AnimatePresence, type Variants } from 'motion/react';
import { PhysicsConcept } from './types';
import { ALL_CONCEPTS, getConceptById } from './data/allConcepts';
import { useTheme } from './context/ThemeContext';
import { ParameterControls } from './components/ui/ParameterControls';
import { Header } from './components/ui/Header';
import { Sidebar } from './components/ui/Sidebar';
import { HomePage } from './components/ui/HomePage';
import { MobileNavBottomSheet } from './components/ui/MobileNavBottomSheet';
import { DraggableAiTutorFab } from './components/ui/DraggableAiTutorFab';
import { SpotlightTutorialOverlay, startTutorial } from './components/ui/SpotlightTutorialOverlay';
import { GlobalErrorBoundary } from './components/ui/GlobalErrorBoundary';
import { CursorEffect } from './components/ui/CursorEffect';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { stopAllAudio } from './utils/audioPlayer';
import { getDevicePerformanceProfile } from './utils/devicePerformance';

const ThreePhysicsCanvas = React.lazy(() =>
  import('./components/canvas/ThreePhysicsCanvas').then((m) => ({ default: m.ThreePhysicsCanvas }))
);
const JeeQuestionsArena = React.lazy(() =>
  import('./components/arena/JeeQuestionsArena').then((m) => ({ default: m.JeeQuestionsArena }))
);
const CoachingModulePanel = React.lazy(() =>
  import('./components/ui/CoachingModulePanel').then((m) => ({ default: m.CoachingModulePanel }))
);
const LiveGraphPanel = React.lazy(() =>
  import('./components/ui/LiveGraphPanel').then((m) => ({ default: m.LiveGraphPanel }))
);
const EquationPanel = React.lazy(() =>
  import('./components/ui/EquationPanel').then((m) => ({ default: m.EquationPanel }))
);
const JeeInsightsPanel = React.lazy(() =>
  import('./components/ui/JeeInsightsPanel').then((m) => ({ default: m.JeeInsightsPanel }))
);
const QuestionArena = React.lazy(() =>
  import('./components/ui/QuestionArena').then((m) => ({ default: m.QuestionArena }))
);
const FormulaDirectoryModal = React.lazy(() =>
  import('./components/ui/FormulaDirectoryModal').then((m) => ({ default: m.FormulaDirectoryModal }))
);
const ChapterFormulaPdfModal = React.lazy(() =>
  import('./components/ui/ChapterFormulaPdfModal').then((m) => ({ default: m.ChapterFormulaPdfModal }))
);
const JeeSyllabusDirectoryModal = React.lazy(() =>
  import('./components/ui/JeeSyllabusDirectoryModal').then((m) => ({ default: m.JeeSyllabusDirectoryModal }))
);
const AiPhysicsTutorModal = React.lazy(() =>
  import('./components/ui/AiPhysicsTutorModal').then((m) => ({ default: m.AiPhysicsTutorModal }))
);
const JeeWeightageAnalyticsModal = React.lazy(() =>
  import('./components/ui/JeeWeightageAnalyticsModal').then((m) => ({ default: m.JeeWeightageAnalyticsModal }))
);
const UserTutorialModal = React.lazy(() =>
  import('./components/ui/UserTutorialModal').then((m) => ({ default: m.UserTutorialModal }))
);
const KeyboardShortcutsModal = React.lazy(() =>
  import('./components/ui/KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal }))
);
const FocusModeOverlay = React.lazy(() =>
  import('./components/ui/FocusModeOverlay').then((m) => ({ default: m.FocusModeOverlay }))
);
const GlobalPhysicsLoader = React.lazy(() =>
  import('./components/ui/GlobalPhysicsLoader').then((m) => ({ default: m.GlobalPhysicsLoader }))
);
const OnboardingScreen = React.lazy(() =>
  import('./components/ui/OnboardingScreen').then((m) => ({ default: m.OnboardingScreen }))
);
import {
  Menu,
  X,
  Sparkles,
  Info,
  CheckCircle,
  HelpCircle,
  TrendingUp,
  Sliders,
  LineChart,
  BookOpen,
  Award,
  Zap,
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Camera,
  Layers,
  Columns,
} from 'lucide-react';
import { ComparePreset, getComparisonPresets } from './data/comparisonPresets';
import { detectScreenMetrics, ScreenMetrics } from './utils/screenDetection';

// Framer Motion direction-aware slide variants for main panels (hoisted out of App to stay referentially stable)
const PANEL_SLIDE_VARIANTS: Variants = {
  initial: (direction: number) => ({
    x: direction >= 0 ? 44 : -44,
    opacity: 0,
    scale: 0.985,
  }),
  animate: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: {
      x: { type: 'spring' as const, stiffness: 340, damping: 28, mass: 0.7 },
      opacity: { duration: 0.22, ease: 'easeOut' as const },
      scale: { duration: 0.22, ease: 'easeOut' as const },
    },
  },
  exit: (direction: number) => ({
    x: direction >= 0 ? -36 : 36,
    opacity: 0,
    scale: 0.985,
    transition: {
      x: { duration: 0.18, ease: 'easeIn' as const },
      opacity: { duration: 0.15, ease: 'easeIn' as const },
      scale: { duration: 0.15 },
    },
  }),
};

export default function App() {
  const { isDark, isCyberpunk, theme, toggleTheme, cycleTheme, setTheme } = useTheme();
  const [userName, setUserName] = useState<string>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return localStorage.getItem('ai_physics_user_name') || '';
      }
    } catch {
      // In restricted iframes or private mode, localStorage may be blocked
    }
    return '';
  });
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(false);
  const [isLoadingScreenOpen, setIsLoadingScreenOpen] = useState(false);
  const [loadingSession, setLoadingSession] = useState(0);
  const [currentConcept, setCurrentConcept] = useState<PhysicsConcept>(ALL_CONCEPTS[0]);
  const currentConceptRef = useRef<PhysicsConcept>(currentConcept);
  currentConceptRef.current = currentConcept;
  const [currentView, setCurrentView] = useState<'home' | 'lab' | 'arena'>('home');
  const [showRestorePrompt, setShowRestorePrompt] = useState(false);
  const [savedSessionParams, setSavedSessionParams] = useState<Record<string, number> | null>(null);
  const [recoveryKey, setRecoveryKey] = useState(0);

  const sanitizeParamsForConcept = useCallback(
    (concept: PhysicsConcept, raw?: Record<string, number> | null): Record<string, number> => {
      const clean: Record<string, number> = {};
      concept.parameters.forEach((p) => {
        const candidate = raw && p.id in raw ? raw[p.id] : p.defaultVal;
        const num = typeof candidate === 'number' ? candidate : Number(candidate);
        if (Number.isFinite(num)) {
          clean[p.id] = Math.min(p.max, Math.max(p.min, num));
        } else {
          clean[p.id] = p.defaultVal;
        }
      });
      return clean;
    },
    []
  );

  // Parameters map for active simulation
  const [paramValues, setParamValues] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    ALL_CONCEPTS[0].parameters.forEach((p) => {
      initial[p.id] = p.defaultVal;
    });
    return initial;
  });
  const paramValuesRef = useRef<Record<string, number>>(paramValues);
  paramValuesRef.current = paramValues;

  // Split-Screen Comparative Mode State
  const [isSplitScreen, setIsSplitScreen] = useState(false);
  const [activeCompareTarget, setActiveCompareTarget] = useState<'A' | 'B'>('A');
  const [paramValuesB, setParamValuesB] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    ALL_CONCEPTS[0].parameters.forEach((p) => {
      initial[p.id] = p.defaultVal;
    });
    const presets = getComparisonPresets(ALL_CONCEPTS[0].simulationType);
    if (presets.length > 0 && presets[0].presetB) {
      return { ...initial, ...presets[0].presetB };
    }
    return initial;
  });
  const paramValuesBRef = useRef<Record<string, number>>(paramValuesB);
  paramValuesBRef.current = paramValuesB;
  const handleSelectConceptRef = useRef<(concept: PhysicsConcept, preset?: Record<string, number>) => void>(() => {});

  // Simulation Time & Controls (60fps ref drives WebGL directly; React state syncs at 10Hz to prevent root lag)
  const [simTime, setSimTime] = useState(0);
  const simTimeRef = useRef<number>(0);
  const resetSimClock = useCallback(() => {
    simTimeRef.current = 0;
    setSimTime(0);
  }, []);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1.0);

  // Viewport Toggles (persisted to localStorage)
  const [showVectors, setShowVectors] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jee_show_vectors');
      if (saved !== null) return JSON.parse(saved);
      const viewportSaved = localStorage.getItem('jee_viewport_settings');
      if (viewportSaved) {
        const parsed = JSON.parse(viewportSaved);
        if (typeof parsed.showVectors === 'boolean') return parsed.showVectors;
      }
      return true;
    } catch {
      return true;
    }
  });
  const [showLabels, setShowLabels] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jee_show_labels');
      if (saved !== null) return JSON.parse(saved);
      const viewportSaved = localStorage.getItem('jee_viewport_settings');
      if (viewportSaved) {
        const parsed = JSON.parse(viewportSaved);
        if (typeof parsed.showLabels === 'boolean') return parsed.showLabels;
      }
      return true;
    } catch {
      return true;
    }
  });
  const [showTrajectory, setShowTrajectory] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jee_show_trajectory');
      if (saved !== null) return JSON.parse(saved);
      const viewportSaved = localStorage.getItem('jee_viewport_settings');
      if (viewportSaved) {
        const parsed = JSON.parse(viewportSaved);
        if (typeof parsed.showTrajectory === 'boolean') return parsed.showTrajectory;
      }
      return true;
    } catch {
      return true;
    }
  });
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [isARMode, setIsARMode] = useState(false);
  const [bloomIntensity, setBloomIntensity] = useState<'vibrant' | 'subtle' | 'off'>(() => {
    try {
      const saved = localStorage.getItem('jee_cyberpunk_bloom');
      if (saved === 'vibrant' || saved === 'subtle' || saved === 'off') return saved;
      return getDevicePerformanceProfile().defaultBloom;
    } catch {
      return getDevicePerformanceProfile().defaultBloom;
    }
  });

  const handleBloomChange = useCallback((val: 'vibrant' | 'subtle' | 'off') => {
    setBloomIntensity(val);
    try {
      localStorage.setItem('jee_cyberpunk_bloom', val);
    } catch {}
  }, []);

  // Continuous Screen & Projector Metrics Auto-Detection Engine
  const [screenMetrics, setScreenMetrics] = useState<ScreenMetrics>(() => {
    return detectScreenMetrics();
  });

  // Projector mode: automatically true when screen aspect is 4:3 (or 16:10 on compact displays),
  // with user manual toggle capability
  const [isProjectorMode, setIsProjectorMode] = useState<boolean>(() => {
    try {
      const explicit = localStorage.getItem('jee_projector_mode_explicit');
      if (explicit) {
        return localStorage.getItem('jee_projector_mode') === 'true';
      }
      if (typeof window !== 'undefined') {
        const metrics = detectScreenMetrics(window.innerWidth, window.innerHeight);
        return metrics.isProjector43;
      }
      return false;
    } catch {
      return false;
    }
  });

  const [windowAspect, setWindowAspect] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerHeight > 0) {
      return window.innerWidth / window.innerHeight;
    }
    return 16 / 9;
  });

  const [windowWidth, setWindowWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth;
    }
    return 1280;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleWinResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      const metrics = detectScreenMetrics(w, h);
      setScreenMetrics(metrics);
      setWindowWidth(w);
      setWindowAspect(metrics.aspect);

      // Auto-adapt projector mode in real time if no explicit manual override is locked
      try {
        const explicit = localStorage.getItem('jee_projector_mode_explicit');
        if (!explicit) {
          setIsProjectorMode(metrics.isProjector43);
        }
      } catch {}
    };

    window.addEventListener('resize', handleWinResize);
    window.addEventListener('orientationchange', handleWinResize);
    // Initial sync
    handleWinResize();
    return () => {
      window.removeEventListener('resize', handleWinResize);
      window.removeEventListener('orientationchange', handleWinResize);
    };
  }, []);

  const handleToggleProjectorMode = useCallback(() => {
    setIsProjectorMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('jee_projector_mode', String(next));
        localStorage.setItem('jee_projector_mode_explicit', 'true');
      } catch {}
      return next;
    });
  }, []);

  // Navigation state
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isFocusDrawerOpen, setIsFocusDrawerOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768;
    }
    return false;
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1280;
    }
    return false;
  });
  const [isFormulaHubOpen, setIsFormulaHubOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfChapterId, setPdfChapterId] = useState<string | undefined>(undefined);
  const [isSyllabusDirectoryOpen, setIsSyllabusDirectoryOpen] = useState(false);
  const [isAiTutorOpen, setIsAiTutorOpen] = useState(false);
  const [hasOpenedAiTutor, setHasOpenedAiTutor] = useState(false);
  useEffect(() => {
    if (isAiTutorOpen && !hasOpenedAiTutor) {
      setHasOpenedAiTutor(true);
    }
  }, [isAiTutorOpen, hasOpenedAiTutor]);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(() => {
    try {
      const hasName = Boolean(localStorage.getItem('ai_physics_user_name'));
      const seen = localStorage.getItem('jee_physics_tutorial_seen') === 'true';
      return hasName && !seen;
    } catch {
      return false;
    }
  });

  const handleOpenPdfModal = useCallback((chapterId?: string) => {
    setPdfChapterId(chapterId || currentConceptRef.current.chapterId);
    setIsPdfModalOpen(true);
  }, []);
  const TAB_KEYS = ['controls', 'coaching', 'graphs', 'equations', 'jee', 'questions'] as const;
  type TabKey = typeof TAB_KEYS[number];
  const [activeTab, setActiveTab] = useState<TabKey>('controls');
  const [tabSlideDirection, setTabSlideDirection] = useState<number>(1);

  const handleTabSelect = useCallback((nextTab: TabKey) => {
    setActiveTab((prev) => {
      if (prev === nextTab) return prev;
      const prevIdx = TAB_KEYS.indexOf(prev);
      const nextIdx = TAB_KEYS.indexOf(nextTab);
      setTabSlideDirection(nextIdx >= prevIdx ? 1 : -1);
      return nextTab;
    });
  }, []);
  const [activeSectionId, setActiveSectionId] = useState<string>('home-hero-section');

  const mainScrollRef = useRef<HTMLDivElement>(null);

  const safePushHistoryState = useCallback((state: unknown, url: string) => {
    try {
      if (typeof window !== 'undefined' && window.history?.pushState) {
        window.history.pushState(state, '', url);
      }
    } catch {}
  }, []);

  const safeScrollToId = useCallback((id: string) => {
    try {
      const el = document.getElementById(id);
      if (!el) return;
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    } catch {}
  }, []);

  const scheduledTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scheduleSafeTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      scheduledTimersRef.current = scheduledTimersRef.current.filter((t) => t !== id);
      try {
        fn();
      } catch {}
    }, ms);
    scheduledTimersRef.current.push(id);
    return id;
  }, []);
  useEffect(() => {
    return () => {
      scheduledTimersRef.current.forEach((id) => clearTimeout(id));
      scheduledTimersRef.current = [];
    };
  }, []);

  // Reset scroll state on concept change or view switch to prevent messy scroll persistence
  useEffect(() => {
    const container = mainScrollRef.current;
    if (!container) return;
    try {
      container.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      try {
        container.scrollTop = 0;
      } catch {}
    }
  }, [currentConcept.id, currentView]);

  // Active section scroll tracking for Sidebar navigation synchronization
  const activeSectionIdRef = useRef(activeSectionId);
  activeSectionIdRef.current = activeSectionId;

  useEffect(() => {
    const container = mainScrollRef.current;
    if (!container) return;

    let ticking = false;
    let lastCheck = 0;

    const handleScroll = () => {
      const now = Date.now();
      if (now - lastCheck < 160) return; // Throttle to max ~6 checks per second to keep mobile scrolling buttery smooth
      lastCheck = now;

      if (!ticking) {
        requestAnimationFrame(() => {
          try {
            const sectionIds =
              currentView === 'home'
                ? [
                    'home-hero-section',
                    'home-flagship-section',
                    'home-chapters-grid',
                    'home-question-arena',
                    'home-pdf-section',
                    'home-founder-section',
                  ]
                : currentView === 'arena'
                ? [
                    'arena-header-banner',
                    'arena-progress-dashboard',
                    'arena-workspace-content',
                  ]
                : [
                    'section-top',
                    'section-3d',
                    `section-${activeTab}`,
                    'section-chapter-roadmap',
                  ];

            const containerRect = container.getBoundingClientRect();
            let current = sectionIds[0];

            for (const id of sectionIds) {
              const el = document.getElementById(id);
              if (el) {
                const rect = el.getBoundingClientRect();
                if (rect.top - containerRect.top <= 240) {
                  current = id;
                }
              }
            }
            if (current !== activeSectionIdRef.current) {
              activeSectionIdRef.current = current;
              setActiveSectionId(current);
            }
          } catch {} finally {
            ticking = false;
          }
        });
        ticking = true;
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => container.removeEventListener('scroll', handleScroll);
  }, [currentView, currentConcept.id, activeTab]);

  // Debounced ResizeObserver on main scroll container to prevent layout reflow thrashing during orientation changes
  useEffect(() => {
    const container = mainScrollRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let prevWidth = container.clientWidth;
    let prevHeight = container.clientHeight;

    const observer = new ResizeObserver((entries) => {
      try {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          // Ignore micro-fluctuations (sub-pixel rounding or shifts under 2px)
          if (Math.abs(width - prevWidth) < 2 && Math.abs(height - prevHeight) < 2) {
            continue;
          }
          prevWidth = width;
          prevHeight = height;

          // Clear previous debounce timer to batch rapid orientation flip frames
          if (debounceTimer) {
            clearTimeout(debounceTimer);
          }

          debounceTimer = setTimeout(() => {
            try {
              // Stabilization pass: recalculate active section smoothly once orientation finishes settling (120ms)
              const sectionIds =
                currentView === 'home'
                  ? [
                      'home-hero-section',
                      'home-flagship-section',
                      'home-chapters-grid',
                      'home-question-arena',
                      'home-pdf-section',
                      'home-founder-section',
                    ]
                  : currentView === 'arena'
                  ? [
                      'arena-header-banner',
                      'arena-progress-dashboard',
                      'arena-workspace-content',
                    ]
                  : [
                      'section-top',
                      'section-3d',
                      `section-${activeTab}`,
                      'section-chapter-roadmap',
                    ];

              const containerRect = container.getBoundingClientRect();
              let current = sectionIds[0];

              for (const id of sectionIds) {
                const el = document.getElementById(id);
                if (el) {
                  const rect = el.getBoundingClientRect();
                  if (rect.top - containerRect.top <= 240) {
                    current = id;
                  }
                }
              }

              if (current !== activeSectionIdRef.current) {
                activeSectionIdRef.current = current;
                setActiveSectionId(current);
              }

              // Dispatch event to inform child viewports (like Three.js canvas or graphs) that orientation has stabilized
              window.dispatchEvent(
                new CustomEvent('main-scroll-resize-stabilized', {
                  detail: { width, height },
                })
              );
            } catch {}
          }, 120);
        }
      } catch {}
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [currentView, activeTab]);

  // Browser Back/Forward history listener
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (e.state) {
        if (e.state.view) {
          setCurrentView(e.state.view);
        }
        if (e.state.conceptId) {
          const found = getConceptById(e.state.conceptId);
          if (found) setCurrentConcept(found);
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Global Keyboard Shortcuts (Press ? for Cheat Sheet, F for Focus, P for Play/Pause, S for Speed, etc.)
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      // Complete shield: When onboarding/registration is active or profile modal is open, completely suppress all global hotkeys
      if (!userName || isProfileModalOpen) {
        return;
      }

      // Ignore if user is currently typing in an input, textarea, select, or contenteditable
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.isContentEditable ||
          target.getAttribute('role') === 'textbox')
      ) {
        return;
      }

      // Escape to close active modal or exit Focus Mode
      if (e.key === 'Escape') {
        if (isShortcutsOpen) {
          e.preventDefault();
          setIsShortcutsOpen(false);
          return;
        }
        if (isAiTutorOpen) {
          e.preventDefault();
          setIsAiTutorOpen(false);
          return;
        }
        if (isPdfModalOpen) {
          e.preventDefault();
          setIsPdfModalOpen(false);
          return;
        }
        if (isFormulaHubOpen) {
          e.preventDefault();
          setIsFormulaHubOpen(false);
          return;
        }
        if (isSyllabusDirectoryOpen) {
          e.preventDefault();
          setIsSyllabusDirectoryOpen(false);
          return;
        }
        if (isTutorialOpen) {
          e.preventDefault();
          setIsTutorialOpen(false);
          return;
        }
        if (isARMode) {
          e.preventDefault();
          setIsARMode(false);
          return;
        }
        if (isFocusMode) {
          e.preventDefault();
          setIsFocusMode(false);
          return;
        }
        return;
      }

      // '?' or Shift + '/' to toggle Keyboard Shortcuts Cheat Sheet
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      // Avoid triggering single-key shortcuts when holding Ctrl / Cmd / Alt
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      // If in Focus Mode, let FocusModeOverlay exclusively handle shortcut keys to avoid dual-event conflicts
      if (isFocusMode) {
        if (e.key === 'Escape' || e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          setIsFocusMode(false);
        }
        return;
      }

      // 'A' or 'a' to toggle AR Mode (Camera Physical Environment Overlay)
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setIsARMode((prev) => !prev);
        return;
      }

      // 'F' or 'f' to toggle Focus Mode
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (currentView !== 'lab') {
          setCurrentView('lab');
        }
        setIsFocusMode((prev) => !prev);
        return;
      }

      // 'Space' for Play / Pause
      if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
        return;
      }

      // 'P' or 'p' for 4:3 Projector / Classroom Presentation Mode
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handleToggleProjectorMode();
        return;
      }

      // 'C' or 'c' for Split-Screen Comparison View
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        if (currentView !== 'lab') {
          setCurrentView('lab');
        }
        handleToggleSplitScreen();
        return;
      }

      // 'S' or 's' for Speed up / slow down simulation
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        const SPEEDS = [0.25, 0.5, 1.0, 1.5, 2.0];
        const currentIndex = SPEEDS.findIndex((s) => Math.abs(s - speed) < 0.05);
        if (e.shiftKey) {
          // Slow down (cycle backwards)
          const nextIndex = currentIndex <= 0 ? SPEEDS.length - 1 : currentIndex - 1;
          setSpeed(SPEEDS[nextIndex]);
        } else {
          // Speed up (cycle forwards)
          const nextIndex = currentIndex === -1 || currentIndex >= SPEEDS.length - 1 ? 0 : currentIndex + 1;
          setSpeed(SPEEDS[nextIndex]);
        }
        return;
      }

      // 'R' or 'r' for Reset simulation time
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetSimClock();
        return;
      }

      // '[' and ']' for Concept navigation
      if (e.key === '[' || e.key === ']') {
        e.preventDefault();
        const currentIndex = ALL_CONCEPTS.findIndex((c) => c.id === currentConcept.id);
        if (currentIndex !== -1) {
          const nextIndex =
            e.key === '['
              ? (currentIndex - 1 + ALL_CONCEPTS.length) % ALL_CONCEPTS.length
              : (currentIndex + 1) % ALL_CONCEPTS.length;
          handleSelectConceptRef.current(ALL_CONCEPTS[nextIndex]);
        }
        return;
      }

      // 3D Canvas visual toggles (persisted to localStorage)
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        setShowVectors((prev) => {
          const next = !prev;
          try {
            localStorage.setItem('jee_show_vectors', JSON.stringify(next));
            const cur = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
            localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...cur, showVectors: next }));
          } catch {}
          return next;
        });
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setShowLabels((prev) => {
          const next = !prev;
          try {
            localStorage.setItem('jee_show_labels', JSON.stringify(next));
            const cur = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
            localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...cur, showLabels: next }));
          } catch {}
          return next;
        });
        return;
      }
      if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        setShowTrajectory((prev) => {
          const next = !prev;
          try {
            localStorage.setItem('jee_show_trajectory', JSON.stringify(next));
            const cur = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
            localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...cur, showTrajectory: next }));
          } catch {}
          return next;
        });
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setShowGrid((prev) => !prev);
        return;
      }
      if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        setShowAxes((prev) => !prev);
        return;
      }

      // 'T' or 't' for AI Tutor (requires registered name)
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        if (isAiTutorOpen) {
          setIsAiTutorOpen(false);
        } else {
          handleOpenAiTutor();
        }
        return;
      }

      // 'U' or 'u' for Formula Hub
      if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        setIsFormulaHubOpen((prev) => !prev);
        return;
      }

      // 'D' or 'd' for PDF Sheets Modal
      if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleOpenPdfModal();
        return;
      }

      // 'M' or 'm' for Cycle Theme
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        cycleTheme();
        return;
      }

      // 'H' or 'h' for Home Overview
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setCurrentView('home');
        return;
      }

      // 'B' or 'b' for Toggle Sidebar
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
        return;
      }

      // '1' to '6' for Lab Sub-tabs
      const tabMap: Record<string, 'controls' | 'coaching' | 'equations' | 'graphs' | 'jee' | 'questions'> = {
        '1': 'controls',
        '2': 'coaching',
        '3': 'equations',
        '4': 'graphs',
        '5': 'jee',
        '6': 'questions',
      };
      if (tabMap[e.key]) {
        e.preventDefault();
        if (currentView !== 'lab') {
          setCurrentView('lab');
        }
        setActiveTab(tabMap[e.key]);
        return;
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [
    isShortcutsOpen,
    isAiTutorOpen,
    isPdfModalOpen,
    isFormulaHubOpen,
    isSyllabusDirectoryOpen,
    isTutorialOpen,
    isFocusMode,
    currentView,
    speed,
    currentConcept.id,
    cycleTheme,
    userName,
    isProfileModalOpen,
  ]);

  // Persistence (Favorites & Completed concepts)
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('jee_fav_concepts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // One-time sanitization: purge legacy hardcoded mock bookmarks
          // (projectile-motion and lcr-circuit) if the user never explicitly saved them
          const isLegacyDefault =
            (parsed.length === 2 && parsed.includes('projectile-motion') && parsed.includes('lcr-circuit')) ||
            (parsed.length === 1 && parsed[0] === 'projectile-motion');
          const hasUserExplicitlyFavorited = localStorage.getItem('jee_fav_user_explicit') === 'true';

          if (isLegacyDefault && !hasUserExplicitlyFavorited) {
            localStorage.removeItem('jee_fav_concepts');
            return [];
          }
          return parsed;
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [completedConcepts, setCompletedConcepts] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('jee_completed_concepts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Purge legacy hardcoded default mock completed array
          const isLegacyDefault = parsed.length === 1 && parsed[0] === 'projectile-motion';
          const hasUserExplicitlyCompleted = localStorage.getItem('jee_completed_user_explicit') === 'true';

          if (isLegacyDefault && !hasUserExplicitlyCompleted) {
            localStorage.removeItem('jee_completed_concepts');
            return [];
          }
          return parsed;
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const isModalBlocking =
    !userName ||
    isProfileModalOpen ||
    isAiTutorOpen ||
    isFormulaHubOpen ||
    isPdfModalOpen ||
    isSyllabusDirectoryOpen ||
    isAnalyticsOpen ||
    isShortcutsOpen ||
    isTutorialOpen;

  // Simulation runs cleanly at 60fps in simTimeRef; leaf HUD hooks sample it locally so root App never re-renders during playback!
  const lastTimeRef = useRef<number>(performance.now());
  useEffect(() => {
    if (!isPlaying) {
      setSimTime(simTimeRef.current);
      return;
    }
    if (currentView !== 'lab' || isModalBlocking) return;

    lastTimeRef.current = performance.now();
    let animId = 0;

    const handleVisibility = () => {
      lastTimeRef.current = performance.now();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    const loop = (now: number) => {
      const delta = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;

      const isTabHidden = typeof document !== 'undefined' && document.hidden;
      if (!isTabHidden) {
        const safeDelta = Math.min(Math.max(0, delta), 0.05);
        const next = simTimeRef.current + safeDelta * speed;
        simTimeRef.current = Number.isFinite(next) ? next : 0;
      }
      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
    return () => {
      if (animId) cancelAnimationFrame(animId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [isPlaying, speed, currentView, isModalBlocking]);

  const paramSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingParamSaveRef = useRef<{ conceptId: string; params: Record<string, number> } | null>(null);
  const flushPendingParamSave = useCallback(() => {
    if (paramSaveTimerRef.current) {
      clearTimeout(paramSaveTimerRef.current);
      paramSaveTimerRef.current = null;
    }
    const pending = pendingParamSaveRef.current;
    pendingParamSaveRef.current = null;
    if (pending) {
      try {
        localStorage.setItem(`jee_physics_params_${pending.conceptId}`, JSON.stringify(pending.params));
      } catch {}
    }
  }, []);

  useEffect(() => {
    return () => {
      flushPendingParamSave();
    };
  }, [flushPendingParamSave]);

  // Concept Change Handler
  const handleSelectConcept = useCallback((concept: PhysicsConcept, preset?: Record<string, number>) => {
    flushPendingParamSave();
    setCurrentConcept(concept);
    const defaultParams = sanitizeParamsForConcept(concept, null);

    if (preset) {
      const merged = sanitizeParamsForConcept(concept, { ...defaultParams, ...preset });
      setParamValues(merged);
      setShowRestorePrompt(false);
    } else {
      try {
        const saved = localStorage.getItem(`jee_physics_params_${concept.id}`);
        if (saved) {
          const parsed = sanitizeParamsForConcept(concept, JSON.parse(saved));
          let isDifferent = false;
          for (const key in parsed) {
            if (parsed[key] !== defaultParams[key]) {
              isDifferent = true;
              break;
            }
          }
          if (isDifferent) {
            setSavedSessionParams(parsed);
            setShowRestorePrompt(true);
          } else {
            setShowRestorePrompt(false);
          }
        } else {
          setShowRestorePrompt(false);
        }
      } catch {
        setShowRestorePrompt(false);
      }
      setParamValues(defaultParams);
    }

    // Initialize Setup B parameters
    const rawParamsB: Record<string, number> = { ...defaultParams };
    const presets = getComparisonPresets(concept.simulationType);
    if (presets.length > 0 && presets[0].presetB) {
      Object.assign(rawParamsB, presets[0].presetB);
    }
    setParamValuesB(sanitizeParamsForConcept(concept, rawParamsB));
    setActiveCompareTarget('A');

    resetSimClock();
    setCurrentView('lab');
    safePushHistoryState({ view: 'lab', conceptId: concept.id }, `#lab-${concept.id}`);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }

    setCompletedConcepts((prev) => {
      if (prev.includes(concept.id)) return prev;
      const updated = [...prev, concept.id];
      try {
        localStorage.setItem('jee_completed_concepts', JSON.stringify(updated));
        localStorage.setItem('jee_completed_user_explicit', 'true');
      } catch {}
      return updated;
    });
  }, [flushPendingParamSave, sanitizeParamsForConcept, resetSimClock, safePushHistoryState]);
  handleSelectConceptRef.current = handleSelectConcept;

  const handleSetView = useCallback((view: 'home' | 'lab' | 'arena') => {
    setCurrentView(view);
    safePushHistoryState({ view, conceptId: currentConceptRef.current.id }, `#${view}`);
  }, [safePushHistoryState]);

  const handleParamChange = useCallback((id: string, val: number | boolean) => {
    if (id === 'showVectors') {
      const boolVal = typeof val === 'boolean' ? val : Boolean(val);
      setShowVectors(boolVal);
      try {
        localStorage.setItem('jee_show_vectors', JSON.stringify(boolVal));
        const currentViewport = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
        localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...currentViewport, showVectors: boolVal }));
      } catch (e) {
        console.warn('Failed to save showVectors to localStorage', e);
      }
      return;
    }

    if (id === 'showLabels') {
      const boolVal = typeof val === 'boolean' ? val : Boolean(val);
      setShowLabels(boolVal);
      try {
        localStorage.setItem('jee_show_labels', JSON.stringify(boolVal));
        const currentViewport = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
        localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...currentViewport, showLabels: boolVal }));
      } catch (e) {
        console.warn('Failed to save showLabels to localStorage', e);
      }
      return;
    }

    if (id === 'showTrajectory') {
      const boolVal = typeof val === 'boolean' ? val : Boolean(val);
      setShowTrajectory(boolVal);
      try {
        localStorage.setItem('jee_show_trajectory', JSON.stringify(boolVal));
        const currentViewport = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
        localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...currentViewport, showTrajectory: boolVal }));
      } catch (e) {
        console.warn('Failed to save showTrajectory to localStorage', e);
      }
      return;
    }

    const activeConcept = currentConceptRef.current;
    const rawNum = typeof val === 'boolean' ? (val ? 1 : 0) : Number(val);
    if (!Number.isFinite(rawNum)) return;
    const paramMeta = activeConcept.parameters.find((p) => p.id === id);
    const numVal = paramMeta ? Math.min(paramMeta.max, Math.max(paramMeta.min, rawNum)) : rawNum;

    setParamValues((prev) => {
      const newParams = { ...prev, [id]: numVal };
      pendingParamSaveRef.current = { conceptId: activeConcept.id, params: newParams };
      if (paramSaveTimerRef.current) clearTimeout(paramSaveTimerRef.current);
      paramSaveTimerRef.current = setTimeout(() => {
        flushPendingParamSave();
      }, 250);
      return newParams;
    });
  }, [flushPendingParamSave]);

  const handleToggleSplitScreen = useCallback(() => {
    setIsSplitScreen((prev) => !prev);
  }, []);

  const handleParamChangeB = useCallback(
    (id: string, val: number) => {
      if (!Number.isFinite(val)) return;
      const paramMeta = currentConceptRef.current.parameters.find((p) => p.id === id);
      const clamped = paramMeta ? Math.min(paramMeta.max, Math.max(paramMeta.min, val)) : val;
      setParamValuesB((prev) => ({ ...prev, [id]: clamped }));
    },
    []
  );

  const handleCopyAtoB = useCallback(() => {
    setParamValuesB({ ...paramValuesRef.current });
  }, []);

  const handleSwapAB = useCallback(() => {
    const snapA = { ...paramValuesRef.current };
    const snapB = { ...paramValuesBRef.current };
    setParamValues(snapB);
    setParamValuesB(snapA);
  }, []);

  const handleApplyComparePreset = useCallback(
    (preset: ComparePreset) => {
      const activeConcept = currentConceptRef.current;
      if (preset.presetA) {
        setParamValues((prev) => sanitizeParamsForConcept(activeConcept, { ...prev, ...preset.presetA }));
      }
      if (preset.presetB) {
        setParamValuesB((prev) => sanitizeParamsForConcept(activeConcept, { ...prev, ...preset.presetB }));
      }
      resetSimClock();
    },
    [sanitizeParamsForConcept, resetSimClock]
  );

  const handleToggleVectors = useCallback((forceVal?: boolean) => {
    setShowVectors((prev) => {
      const next = forceVal !== undefined ? forceVal : !prev;
      try {
        localStorage.setItem('jee_show_vectors', JSON.stringify(next));
        const currentViewport = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
        localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...currentViewport, showVectors: next }));
      } catch (e) {
        console.warn('Failed to save showVectors to localStorage', e);
      }
      return next;
    });
  }, []);

  const handleToggleLabels = useCallback((forceVal?: boolean) => {
    setShowLabels((prev) => {
      const next = forceVal !== undefined ? forceVal : !prev;
      try {
        localStorage.setItem('jee_show_labels', JSON.stringify(next));
        const currentViewport = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
        localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...currentViewport, showLabels: next }));
      } catch (e) {
        console.warn('Failed to save showLabels to localStorage', e);
      }
      return next;
    });
  }, []);

  const handleToggleTrajectory = useCallback((forceVal?: boolean) => {
    setShowTrajectory((prev) => {
      const next = forceVal !== undefined ? forceVal : !prev;
      try {
        localStorage.setItem('jee_show_trajectory', JSON.stringify(next));
        const currentViewport = JSON.parse(localStorage.getItem('jee_viewport_settings') || '{}');
        localStorage.setItem('jee_viewport_settings', JSON.stringify({ ...currentViewport, showTrajectory: next }));
      } catch (e) {
        console.warn('Failed to save showTrajectory to localStorage', e);
      }
      return next;
    });
  }, []);

  const handleDisableTrajectory = useCallback(() => {
    handleToggleTrajectory(false);
  }, [handleToggleTrajectory]);

  const handleToggleGrid = useCallback(() => setShowGrid((p) => !p), []);
  const handleToggleAxes = useCallback(() => setShowAxes((p) => !p), []);
  const handleTogglePlay = useCallback(() => setIsPlaying((p) => !p), []);
  const handleToggleFocusMode = useCallback(() => setIsFocusMode((prev) => !prev), []);
  const handleEnterFocusMode = useCallback(() => setIsFocusMode(true), []);
  const handleExitFocusMode = useCallback(() => setIsFocusMode(false), []);
  const handleToggleAR = useCallback(() => setIsARMode((p) => !p), []);
  const handleToggleSidebar = useCallback(() => setIsSidebarOpen((p) => !p), []);

  const handleOpenProfile = useCallback(() => setIsProfileModalOpen(true), []);
  const handleOpenFormulaHub = useCallback(() => setIsFormulaHubOpen(true), []);
  const handleOpenSyllabusDirectory = useCallback(() => setIsSyllabusDirectoryOpen(true), []);
  const handleOpenAnalytics = useCallback(() => setIsAnalyticsOpen(true), []);
  const handleOpenShortcuts = useCallback(() => setIsShortcutsOpen(true), []);
  const handleOpenArena = useCallback(() => handleSetView('arena'), [handleSetView]);
  const handleSwitchToLabFromArena = useCallback(() => handleSetView('lab'), [handleSetView]);

  const handleApplyPresetToActive = useCallback(
    (preset: Record<string, number>) => {
      setParamValues((prev) => sanitizeParamsForConcept(currentConceptRef.current, { ...prev, ...preset }));
      resetSimClock();
    },
    [sanitizeParamsForConcept, resetSimClock]
  );

  const handleApplySpecialCase = useCallback(
    (preset: Record<string, number>) => {
      const activeConcept = currentConceptRef.current;
      if (isSplitScreen && activeCompareTarget === 'B') {
        setParamValuesB((prev) => sanitizeParamsForConcept(activeConcept, { ...prev, ...preset }));
      } else {
        setParamValues((prev) => sanitizeParamsForConcept(activeConcept, { ...prev, ...preset }));
      }
      resetSimClock();
    },
    [isSplitScreen, activeCompareTarget, sanitizeParamsForConcept, resetSimClock]
  );

  const handleSwitchToControlsTab = useCallback(() => handleTabSelect('controls'), [handleTabSelect]);

  const handleResetSimulation = useCallback(() => {
    resetSimClock();
  }, [resetSimClock]);

  // Full default simulation state recovery (for ErrorBoundary & recovery triggers)
  const handleFullSimulationRecovery = useCallback(() => {
    setRecoveryKey((prev) => prev + 1);
    const defaultConcept = ALL_CONCEPTS[0];
    setCurrentConcept(defaultConcept);
    const initialParams: Record<string, number> = {};
    defaultConcept.parameters.forEach((p) => {
      initialParams[p.id] = p.defaultVal;
    });
    setParamValues(initialParams);
    resetSimClock();
    setIsPlaying(true);
    setSpeed(1.0);
    handleParamChange('showVectors', true);
    handleParamChange('showLabels', true);
    handleParamChange('showTrajectory', true);
    setShowGrid(true);
    setShowAxes(true);
    setIsFocusMode(false);
  }, [resetSimClock, handleParamChange]);

  const handleToggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const nextFavs = prev.includes(id)
        ? prev.filter((f) => f !== id)
        : [...prev, id];
      try {
        localStorage.setItem('jee_fav_concepts', JSON.stringify(nextFavs));
        localStorage.setItem('jee_fav_user_explicit', 'true');
      } catch {}
      return nextFavs;
    });
  }, []);

  // Handle loader complete safely
  const handleLoaderComplete = useCallback(() => {
    setIsInitialLoading(false);
    setIsLoadingScreenOpen(false);
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('jee_initial_loaded', 'true');
      }
    } catch {}
  }, []);

  // Safe handler to launch calibration loading screen freshly
  const handleOpenLoadingScreen = useCallback(() => {
    setLoadingSession((prev) => prev + 1);
    setIsLoadingScreenOpen(true);
  }, []);

  // Expose switch to lab view on window for interactive tours
  useEffect(() => {
    (window as any).__switchToLabView = () => {
      setCurrentView('lab');
    };
    return () => {
      delete (window as any).__switchToLabView;
    };
  }, []);

  // Pending action after name registration is completed
  const [pendingActionAfterRegistration, setPendingActionAfterRegistration] = useState<
    'ai_tutor' | 'tutorial' | 'spotlight' | null
  >(null);

  // Guided Spotlight Tour Launcher
  const handleStartSpotlightTour = useCallback(() => {
    if (!userName) {
      setPendingActionAfterRegistration('spotlight');
      setIsProfileModalOpen(true);
      return;
    }
    if (currentView !== 'lab') {
      setCurrentView('lab');
      scheduleSafeTimeout(() => {
        startTutorial();
      }, 160);
    } else {
      startTutorial();
    }
  }, [currentView, userName, scheduleSafeTimeout]);

  // Safe handler to open AI Tutor modal (requires registered user)
  const handleOpenAiTutor = useCallback(
    (initialQuestion?: string) => {
      if (typeof initialQuestion === 'string' && initialQuestion.trim()) {
        setTutorInitialQuestion(initialQuestion);
      }
      if (!userName) {
        setPendingActionAfterRegistration('ai_tutor');
        setIsProfileModalOpen(true);
        return;
      }
      setIsAiTutorOpen(true);
    },
    [userName]
  );

  // Safe handler to open tutorial modal (requires registered user)
  const handleOpenTutorial = useCallback(() => {
    if (!userName) {
      setPendingActionAfterRegistration('tutorial');
      setIsProfileModalOpen(true);
      return;
    }
    setIsTutorialOpen(true);
  }, [userName]);

  // AI Physics Tutor initial query / snapshot state
  const [tutorInitialQuestion, setTutorInitialQuestion] = useState('');
  const [tutorInitialScreenImage, setTutorInitialScreenImage] = useState<string | null>(null);

  const chapterSiblings = useMemo(
    () => ALL_CONCEPTS.filter((c) => c.chapterId === currentConcept.chapterId),
    [currentConcept.chapterId]
  );

  const effectiveFocusMode = isFocusMode && currentView === 'lab';
  const effectiveSplitScreen = isSplitScreen && !effectiveFocusMode;
  const effectiveFocusDrawerOpen = effectiveFocusMode && isFocusDrawerOpen;
  const canvasSimTime = simTime;

  const presetPosX = currentConcept.cameraPreset?.position[0];
  const presetPosY = currentConcept.cameraPreset?.position[1];
  const presetPosZ = currentConcept.cameraPreset?.position[2];
  const presetTargetX = currentConcept.cameraPreset?.target[0];
  const presetTargetY = currentConcept.cameraPreset?.target[1];
  const presetTargetZ = currentConcept.cameraPreset?.target[2];

  const memoizedCameraPreset = useMemo(() => {
    if (
      presetPosX === undefined ||
      presetPosY === undefined ||
      presetPosZ === undefined ||
      presetTargetX === undefined ||
      presetTargetY === undefined ||
      presetTargetZ === undefined
    ) {
      return undefined;
    }
    return {
      position: [presetPosX, presetPosY, presetPosZ] as [number, number, number],
      target: [presetTargetX, presetTargetY, presetTargetZ] as [number, number, number],
    };
  }, [presetPosX, presetPosY, presetPosZ, presetTargetX, presetTargetY, presetTargetZ]);

  const threePhysicsCanvasProps = useMemo(
    () => ({
      simulationType: currentConcept.simulationType,
      conceptTitle: currentConcept.title,
      params: paramValues,
      simTime: canvasSimTime,
      showVectors,
      showLabels,
      showTrajectory,
      showGrid,
      showAxes,
      onToggleVectors: handleToggleVectors,
      onToggleLabels: handleToggleLabels,
      onToggleTrajectory: handleToggleTrajectory,
      onToggleGrid: handleToggleGrid,
      onToggleAxes: handleToggleAxes,
      cameraPreset: memoizedCameraPreset,
      isDark,
      isFocusMode: effectiveFocusMode,
      onToggleFocusMode: handleToggleFocusMode,
      isARMode,
      onToggleAR: handleToggleAR,
      bloomIntensity,
      onChangeBloom: handleBloomChange,
      onDisableTrajectory: handleDisableTrajectory,
      onOpenLoadingScreen: handleOpenLoadingScreen,
      isPlaying,
      onTogglePlay: handleTogglePlay,
      onReset: handleResetSimulation,
      speed,
      onChangeSpeed: setSpeed,
      isProjectorMode,
      onToggleProjectorMode: handleToggleProjectorMode,
      isSplitScreen: effectiveSplitScreen,
      paramsB: paramValuesB,
      onToggleSplitScreen: handleToggleSplitScreen,
      activeCompareTarget,
      onSelectCompareTarget: setActiveCompareTarget,
      onCopyAtoB: handleCopyAtoB,
      onSwapAB: handleSwapAB,
      onApplyComparePreset: handleApplyComparePreset,
      isFocusDrawerOpen: effectiveFocusDrawerOpen,
      simTimeRef,
      isOccluded: isModalBlocking,
    }),
    [
      currentConcept.simulationType,
      currentConcept.title,
      paramValues,
      canvasSimTime,
      showVectors,
      showLabels,
      showTrajectory,
      showGrid,
      showAxes,
      handleToggleVectors,
      handleToggleLabels,
      handleToggleTrajectory,
      handleToggleGrid,
      handleToggleAxes,
      memoizedCameraPreset,
      isDark,
      effectiveFocusMode,
      handleToggleFocusMode,
      isARMode,
      handleToggleAR,
      bloomIntensity,
      handleBloomChange,
      handleDisableTrajectory,
      handleOpenLoadingScreen,
      isPlaying,
      handleTogglePlay,
      handleResetSimulation,
      speed,
      isProjectorMode,
      handleToggleProjectorMode,
      effectiveSplitScreen,
      paramValuesB,
      handleToggleSplitScreen,
      activeCompareTarget,
      handleCopyAtoB,
      handleSwapAB,
      handleApplyComparePreset,
      effectiveFocusDrawerOpen,
      isModalBlocking,
    ]
  );


  return (
    <div className={`min-h-screen h-screen h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col transition-colors duration-200 ${
      isCyberpunk ? 'bg-[#030712] text-zinc-100' : isDark ? 'bg-[#0A0A0B] text-zinc-100' : 'bg-slate-50 text-slate-900'
    }`}>
      {/* On-Demand Laboratory Calibration Screen */}
      <AnimatePresence mode="wait">
        {isLoadingScreenOpen && (
          <Suspense fallback={null}>
            <GlobalPhysicsLoader
              key={`quantum-concept-loader-${currentConcept.id}-${loadingSession}`}
              onComplete={handleLoaderComplete}
              conceptTitle={currentView === 'lab' ? currentConcept.title : 'JEE 3D Physics Laboratory'}
              isInitial={false}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {(!userName || isProfileModalOpen) && (
        <Suspense fallback={null}>
          <OnboardingScreen
            currentName={userName}
            onClose={() => setIsProfileModalOpen(false)}
            onComplete={(name) => {
              try {
                localStorage.setItem('ai_physics_user_name', name);
              } catch (e) {
                console.warn(e);
              }
              setUserName(name);
              setIsProfileModalOpen(false);

              const pending = pendingActionAfterRegistration;
              setPendingActionAfterRegistration(null);

              if (pending === 'ai_tutor') {
                setIsAiTutorOpen(true);
              } else if (pending === 'spotlight') {
                if (currentView !== 'lab') {
                  setCurrentView('lab');
                  scheduleSafeTimeout(() => {
                    startTutorial();
                  }, 200);
                } else {
                  startTutorial();
                }
              } else if (pending === 'tutorial') {
                setIsTutorialOpen(true);
              }
            }}
          />
        </Suspense>
      )}
      {/* Top Navigation Header */}
      <Header
        currentConcept={currentConcept}
        onSelectConcept={handleSelectConcept}
        favorites={favorites}
        onToggleFavorite={handleToggleFavorite}
        isDark={isDark}
        onToggleDark={toggleTheme}
        userName={userName}
        onOpenProfile={handleOpenProfile}
        onOpenFormulaHub={handleOpenFormulaHub}
        onOpenPdfModal={handleOpenPdfModal}
        onOpenSyllabusDirectory={handleOpenSyllabusDirectory}
        onOpenAiTutor={handleOpenAiTutor}
        onOpenTutorial={handleOpenTutorial}
        onOpenSpotlightTour={handleStartSpotlightTour}
        onOpenAnalytics={handleOpenAnalytics}
        onOpenShortcuts={handleOpenShortcuts}
        onOpenLoadingScreen={handleOpenLoadingScreen}
        onToggleSidebar={handleToggleSidebar}
        isSidebarOpen={isSidebarOpen}
        currentView={currentView}
        onSetView={handleSetView}
        isProjectorMode={isProjectorMode}
        onToggleProjectorMode={handleToggleProjectorMode}
        screenMetrics={screenMetrics}
      />

      {/* Unified Main Application Body Container */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Unified Responsive Sidebar (Desktop docked + Mobile off-canvas drawer) */}
        <GlobalErrorBoundary variant="panel" label="Syllabus Sidebar">
          <Sidebar
            currentConcept={currentConcept}
            onSelectConcept={handleSelectConcept}
            favorites={favorites}
            completedConcepts={completedConcepts}
            isOpen={isSidebarOpen}
            onToggleOpen={handleToggleSidebar}
            onOpenAnalytics={handleOpenAnalytics}
            currentView={currentView}
            onSetView={handleSetView}
            activeTab={activeTab}
            onSetActiveTab={handleTabSelect}
            activeSectionId={activeSectionId}
          />
        </GlobalErrorBoundary>

        {/* Unified Global Scroll Container: native momentum scrollable on mobile */}
        <main
          id="main-scroll-container"
          ref={mainScrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${
            isAiTutorOpen && !isFocusMode
              ? 'pointer-events-none select-none opacity-30'
              : isAiTutorOpen
                ? 'pointer-events-none select-none'
                : ''
          }`}
          aria-hidden={isAiTutorOpen}
        >
          {currentView === 'home' ? (
            <GlobalErrorBoundary variant="panel" label="Home Dashboard">
              <HomePage
                onSelectConcept={handleSelectConcept}
                onOpenFormulaHub={handleOpenFormulaHub}
                onOpenPdfModal={handleOpenPdfModal}
                onOpenSyllabusDirectory={handleOpenSyllabusDirectory}
                onOpenAiTutor={handleOpenAiTutor}
                onOpenTutorial={handleStartSpotlightTour}
                onOpenAnalytics={handleOpenAnalytics}
                onOpenArena={handleOpenArena}
                completedConcepts={completedConcepts}
                favorites={favorites}
                onToggleFavorite={handleToggleFavorite}
              />
            </GlobalErrorBoundary>
          ) : currentView === 'arena' ? (
            <GlobalErrorBoundary variant="panel" label="JEE Questions Arena">
              <Suspense
                fallback={
                  <div className="p-10 text-center text-xs font-mono text-cyan-400">
                    Loading JEE Questions Arena...
                  </div>
                }
              >
                <JeeQuestionsArena
                  onAskAiTutor={handleOpenAiTutor}
                  onSwitchToLab={handleSwitchToLabFromArena}
                />
              </Suspense>
            </GlobalErrorBoundary>
          ) : (
            <div className="p-3 sm:p-5 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] lg:pb-10 flex flex-col gap-5 max-w-[1600px] mx-auto w-full min-w-0">

          {showRestorePrompt && savedSessionParams && (
            <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-3 sm:p-4 rounded-xl border mb-2 shrink-0 ${
              isCyberpunk 
                ? 'bg-amber-950/40 border-amber-500/30 text-amber-200' 
                : isDark 
                ? 'bg-amber-950/30 border-amber-500/20 text-amber-200' 
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 shrink-0 animate-pulse" />
                <span className="text-sm font-medium">Found a saved session for <strong>{currentConcept.title}</strong></span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowRestorePrompt(false)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg opacity-70 hover:opacity-100 transition-opacity"
                >
                  Dismiss
                </button>
                <button
                  onClick={() => {
                    setParamValues(sanitizeParamsForConcept(currentConcept, savedSessionParams));
                    setShowRestorePrompt(false);
                  }}
                  className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors shadow-sm ${
                    isCyberpunk ? 'bg-amber-500 text-black hover:bg-amber-400' : 'bg-amber-500 text-white hover:bg-amber-600'
                  }`}
                >
                  Restore Values
                </button>
              </div>
            </div>
          )}

          {/* Concept Header Banner - Responsive on Mobile & Desktop */}
          <div id="section-top" className={`flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border transition-colors shadow-sm shrink-0 ${
            isCyberpunk
              ? 'bg-[#060B18]/95 backdrop-blur-md border-cyan-500/30 text-zinc-100 shadow-[0_0_20px_rgba(0,240,255,0.06)]'
              : isDark
              ? 'bg-[#111114]/95 backdrop-blur-md border-white/[0.08] text-zinc-100'
              : 'bg-white/95 backdrop-blur-md border-slate-200/90 text-slate-900 shadow-slate-200/50'
          }`}>
            <div className="flex items-center justify-between gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen((p) => !p)}
                  className={`p-2 sm:px-3 sm:py-2 rounded-xl border transition flex items-center gap-1.5 shadow-xs shrink-0 min-h-[40px] active:scale-95 ${
                    isSidebarOpen
                      ? isCyberpunk
                        ? 'bg-[#0A1428] hover:bg-[#0E1C38] text-cyan-200 border-cyan-500/30'
                        : isDark
                        ? 'bg-[#1C1C24] hover:bg-[#242430] text-zinc-200 border-white/[0.08]'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      : isCyberpunk
                      ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-400/40 shadow-[0_0_10px_rgba(0,240,255,0.2)]'
                      : isDark
                      ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/30'
                      : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                  }`}
                  title={isSidebarOpen ? "Collapse Syllabus Navigation" : "Open Syllabus Navigation"}
                  aria-label="Toggle Syllabus Navigation"
                  aria-expanded={isSidebarOpen}
                >
                  {isSidebarOpen ? <PanelLeftClose className="w-4 h-4 text-cyan-400" /> : <Menu className="w-4 h-4 text-cyan-400" />}
                  <span className="text-xs font-semibold hidden md:inline">
                    {isSidebarOpen ? "Collapse" : "Syllabus"}
                  </span>
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className={`text-base sm:text-lg lg:text-xl font-extrabold tracking-tight truncate ${
                      isDark ? 'text-zinc-100' : 'text-slate-900'
                    }`}>
                      {currentConcept.title}
                    </h2>
                    {currentConcept.badge && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${
                        isCyberpunk
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40 shadow-[0_0_8px_rgba(0,240,255,0.25)] font-mono'
                          : isDark
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                          : 'bg-cyan-50 text-cyan-700 border-cyan-200'
                      }`}>
                        {currentConcept.badge}
                      </span>
                    )}
                  </div>
                  <p className={`text-[11px] sm:text-xs font-medium line-clamp-1 mt-0.5 ${
                    isDark ? 'text-zinc-400' : 'text-slate-500'
                  }`}>
                    {currentConcept.subtitle}
                  </p>
                </div>
              </div>

              {/* Mobile-only Focus Mode & AR View Buttons */}
              <div className="lg:hidden flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setIsARMode(!isARMode)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 min-h-[44px] min-w-[44px] ${
                    isARMode
                      ? 'bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                      : isCyberpunk
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_8px_rgba(16,185,129,0.2)]'
                      : isDark
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  }`}
                  title="Toggle AR View (Camera Overlay)"
                >
                  <Camera className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] hidden xs:inline">{isARMode ? 'Exit AR' : 'AR'}</span>
                </button>

                <button
                  onClick={handleToggleSplitScreen}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 min-h-[44px] min-w-[44px] ${
                    isSplitScreen
                      ? 'bg-gradient-to-r from-cyan-500 to-amber-500 text-black shadow-md font-bold'
                      : isCyberpunk
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                      : isDark
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      : 'bg-cyan-100 text-cyan-900 border border-cyan-300'
                  }`}
                  title="Toggle Split-Screen Comparison View"
                >
                  <Columns className="w-4 h-4 text-cyan-400" />
                  <span className="text-[11px] hidden xs:inline">Split</span>
                </button>

                <button
                  onClick={() => setIsFocusMode(true)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 min-h-[44px] min-w-[44px] ${
                    isCyberpunk
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-[0_0_8px_rgba(0,240,255,0.2)]'
                      : isDark
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      : 'bg-cyan-100 text-cyan-900 border border-cyan-300'
                  }`}
                  title="Focus Mode"
                >
                  <Maximize2 className="w-4 h-4 text-cyan-400" />
                  <span className="text-[11px] hidden xs:inline">Focus</span>
                </button>
              </div>
            </div>

            {/* Quick Action Navigation Tabs for Secondary Panels */}
            <div className="flex flex-col sm:flex-row sm:items-center lg:flex-wrap xl:flex-nowrap gap-2 w-full lg:w-auto min-w-0">
              {/* Desktop AR View Trigger Button */}
              <button
                onClick={() => setIsARMode(!isARMode)}
                className={`hidden lg:flex px-3 py-2 rounded-xl text-xs font-bold transition items-center gap-1.5 shadow-xs active:scale-95 shrink-0 ${
                  isARMode
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)] border border-emerald-400 font-bold'
                    : isCyberpunk
                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/40 font-mono shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                    : isDark
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}
                title={isARMode ? "Exit AR Mode (Return to 3D Stage)" : "AR View: Project 3D Simulation into physical room via device camera"}
              >
                <Camera className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isARMode ? 'Exit AR' : 'AR View'}</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                  isARMode ? 'bg-black/30 text-white animate-pulse' : 'bg-emerald-500/20 text-emerald-300'
                }`}>
                  {isARMode ? 'LIVE' : '3D AR'}
                </span>
              </button>

              {/* Desktop Split-Screen Comparison Mode Trigger Button */}
              <button
                onClick={handleToggleSplitScreen}
                className={`hidden lg:flex px-3 py-2 rounded-xl text-xs font-bold transition items-center gap-1.5 shadow-xs active:scale-95 shrink-0 ${
                  isSplitScreen
                    ? 'bg-gradient-to-r from-cyan-500 via-teal-500 to-amber-500 text-black shadow-[0_0_15px_rgba(0,240,255,0.4)] border border-cyan-300 font-black'
                    : isCyberpunk
                    ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/40 font-mono shadow-[0_0_10px_rgba(0,240,255,0.2)]'
                    : isDark
                    ? 'bg-[#14141B] hover:bg-[#1E1E28] text-zinc-300 border border-white/10'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
                }`}
                title="Split-Screen Comparison View (C) - Compare Two Parameter Sets Side-by-Side on One WebGL Canvas"
              >
                <Columns className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isSplitScreen ? 'Split Lab Active' : 'Split Lab'}</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                  isSplitScreen ? 'bg-black/30 text-white' : 'bg-cyan-500/20 text-cyan-300'
                }`}>
                  C
                </span>
              </button>

              {/* Desktop Focus Mode Trigger Button */}
              <button
                onClick={() => setIsFocusMode(true)}
                className={`hidden lg:flex px-3 py-2 rounded-xl text-xs font-bold transition items-center gap-1.5 shadow-xs active:scale-95 shrink-0 ${
                  isCyberpunk
                    ? 'bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 hover:from-cyan-500/35 hover:to-emerald-500/35 text-cyan-200 border border-cyan-400/40 shadow-[0_0_12px_rgba(0,240,255,0.25)] font-mono'
                    : isDark
                    ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 hover:from-cyan-500/30 hover:to-blue-500/30 text-cyan-300 border border-cyan-500/40'
                    : 'bg-cyan-100 hover:bg-cyan-200 text-cyan-900 border border-cyan-300'
                }`}
                title="Enter Focus Mode (F) - Full Screen 3D Lab with Floating HUD"
              >
                <Maximize2 className="w-3.5 h-3.5 text-cyan-400" />
                <span>Focus Mode</span>
                <span className="px-1 py-0.2 rounded bg-cyan-500/20 text-[10px] font-mono">F</span>
              </button>

              <div
                id="lab-tab-switcher"
                className={`flex items-center gap-1 p-1 rounded-xl border overflow-x-auto whitespace-nowrap scrollbar-none w-full lg:w-auto max-w-full min-w-0 ${
                isCyberpunk ? 'bg-[#060B18] border-cyan-500/25' : isDark ? 'bg-[#0A0A0E] border-white/[0.08]' : 'bg-slate-100 border-slate-200'
              }`}>
                <button
                  onClick={() => handleTabSelect('controls')}
                  className={`px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                    activeTab === 'controls'
                      ? isCyberpunk ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.4)] font-black' : 'bg-cyan-500 text-white shadow-sm font-bold'
                      : isCyberpunk ? 'text-zinc-400 hover:text-cyan-300 hover:bg-[#0C172E]' : isDark ? 'text-zinc-400 hover:text-zinc-200 hover:bg-[#16161C]' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Controls & HUD</span>
                </button>

                <button
                  onClick={() => handleTabSelect('coaching')}
                  className={`px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                    activeTab === 'coaching'
                      ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm font-bold'
                      : isDark ? 'text-amber-300/80 hover:text-amber-200 hover:bg-amber-950/20' : 'text-amber-700 hover:text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Coaching Module</span>
                </button>

                <button
                  onClick={() => handleTabSelect('graphs')}
                  className={`px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                    activeTab === 'graphs'
                      ? isCyberpunk ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.4)] font-black' : 'bg-cyan-500 text-white shadow-sm font-bold'
                      : isCyberpunk ? 'text-zinc-400 hover:text-cyan-300 hover:bg-[#0C172E]' : isDark ? 'text-zinc-400 hover:text-zinc-200 hover:bg-[#16161C]' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Graphs</span>
                </button>

                <button
                  onClick={() => handleTabSelect('equations')}
                  className={`px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                    activeTab === 'equations'
                      ? isCyberpunk ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.4)] font-black' : 'bg-cyan-500 text-white shadow-sm font-bold'
                      : isCyberpunk ? 'text-zinc-400 hover:text-cyan-300 hover:bg-[#0C172E]' : isDark ? 'text-zinc-400 hover:text-zinc-200 hover:bg-[#16161C]' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Equations</span>
                </button>

                <button
                  onClick={() => handleTabSelect('jee')}
                  className={`px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                    activeTab === 'jee'
                      ? isCyberpunk ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.4)] font-black' : 'bg-cyan-500 text-white shadow-sm font-bold'
                      : isCyberpunk ? 'text-zinc-400 hover:text-cyan-300 hover:bg-[#0C172E]' : isDark ? 'text-zinc-400 hover:text-zinc-200 hover:bg-[#16161C]' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>JEE Strategy</span>
                </button>

                <button
                  onClick={() => handleTabSelect('questions')}
                  className={`px-3 py-1.5 sm:py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                    activeTab === 'questions'
                      ? isCyberpunk ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-black shadow-[0_0_10px_rgba(0,240,255,0.4)] font-black' : 'bg-cyan-500 text-white shadow-sm font-bold'
                      : isCyberpunk ? 'text-zinc-400 hover:text-cyan-300 hover:bg-[#0C172E]' : isDark ? 'text-zinc-400 hover:text-zinc-200 hover:bg-[#16161C]' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Practice ({currentConcept.questions.length})</span>
                </button>
              </div>
            </div>
          </div>

          {/* Primary 3D Stage & Core Controls Grid (Auto-adjusts for Split-Screen, Sidebar width, 4:3 Projectors, Tablets, and Monitors) */}
          <div className={`grid grid-cols-1 ${
            isSplitScreen
              ? 'grid-cols-1'
              : isSidebarOpen
              ? 'xl:grid-cols-12'
              : isProjectorMode || screenMetrics.width >= 1024
              ? 'lg:grid-cols-12'
              : 'xl:grid-cols-12'
          } gap-4 sm:gap-5 items-start`}>
            {/* Left 3D Viewport (Full width in split-screen mode, stacks at 1024px when Sidebar is docked to avoid cramping, 7 cols otherwise) */}
            <div
              id="section-3d"
              className={`${
                isSplitScreen
                  ? 'w-full'
                  : isSidebarOpen
                  ? 'xl:col-span-7'
                  : isProjectorMode || screenMetrics.width >= 1024
                  ? 'lg:col-span-7 xl:col-span-7'
                  : 'xl:col-span-7'
              } w-full min-w-0 min-h-[290px] scroll-mt-20 ${
                isSplitScreen
                  ? 'h-[clamp(380px,54dvh,580px)]'
                  : isProjectorMode || screenMetrics.isProjector43
                  ? 'h-[clamp(300px,46svh,460px)]'
                  : screenMetrics.isCompactHeight
                  ? 'h-[clamp(310px,48svh,480px)]'
                  : screenMetrics.isMobile
                  ? 'h-[clamp(300px,45svh,395px)]'
                  : 'h-[360px] sm:h-[460px] lg:h-[clamp(420px,58dvh,560px)]'
              }`}
            >
              <GlobalErrorBoundary key={`canvas-boundary-${recoveryKey}`} onReset={handleFullSimulationRecovery}>
                <div
                  className={
                    isFocusMode && currentView === 'lab'
                      ? 'fixed inset-0 z-50 w-full h-[100dvh] bg-[#070709] flex flex-col overflow-hidden select-none'
                      : 'relative w-full h-full'
                  }
                >
                  <Suspense
                    fallback={
                      <div className="w-full h-full flex items-center justify-center bg-[#08090F] text-xs font-mono text-cyan-400">
                        Initializing 3D Physics Stage...
                      </div>
                    }
                  >
                    <ThreePhysicsCanvas
                      key={`three-canvas-${recoveryKey}`}
                      {...threePhysicsCanvasProps}
                    />
                  </Suspense>

                  {isFocusMode && currentView === 'lab' && (
                    <Suspense fallback={null}>
                      <FocusModeOverlay
                        concept={currentConcept}
                        params={paramValues}
                        onChangeParam={handleParamChange}
                        isPlaying={isPlaying}
                        onTogglePlay={handleTogglePlay}
                        onReset={handleResetSimulation}
                        speed={speed}
                        onChangeSpeed={setSpeed}
                        simTime={simTime}
                        simTimeRef={simTimeRef}
                        onExitFocusMode={handleExitFocusMode}
                        showVectors={showVectors}
                        showLabels={showLabels}
                        showTrajectory={showTrajectory}
                        showGrid={showGrid}
                        showAxes={showAxes}
                        onToggleVectors={handleToggleVectors}
                        onToggleLabels={handleToggleLabels}
                        onToggleTrajectory={handleToggleTrajectory}
                        onToggleGrid={handleToggleGrid}
                        onToggleAxes={handleToggleAxes}
                        isARMode={isARMode}
                        onToggleAR={handleToggleAR}
                        onApplyPreset={handleApplyPresetToActive}
                        onOpenShortcuts={handleOpenShortcuts}
                        onDrawerOpenChange={setIsFocusDrawerOpen}
                        isDark={isDark}
                      />
                    </Suspense>
                  )}
                </div>
              </GlobalErrorBoundary>
            </div>

            {/* Right Active Functional Panel (Full width in split-screen mode or when stacked beside docked Sidebar) */}
            <div
              id="section-controls"
              className={`${
                isSplitScreen
                  ? 'w-full'
                  : isSidebarOpen
                  ? 'xl:col-span-5'
                  : isProjectorMode || screenMetrics.width >= 1024
                  ? 'lg:col-span-5 xl:col-span-5'
                  : 'xl:col-span-5'
              } w-full min-w-0 flex flex-col gap-4 scroll-mt-20 overflow-x-clip`}
            >
              <GlobalErrorBoundary key={`lab-panel-${currentConcept.id}-${activeTab}`} variant="panel" label="Physics Analysis Panel">
              <Suspense
                fallback={
                  <div className="rounded-2xl p-6 border border-white/[0.08] bg-[#111114]/80 text-center text-xs font-mono text-cyan-400">
                    Loading physics panel...
                  </div>
                }
              >
              <AnimatePresence mode="wait" custom={tabSlideDirection} initial={false}>
                {activeTab === 'controls' && (
                  <motion.div
                    key="tab-controls"
                    custom={tabSlideDirection}
                    variants={PANEL_SLIDE_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="w-full"
                  >
                    <ParameterControls
                      parameters={currentConcept.parameters}
                      values={paramValues}
                      onChangeParam={handleParamChange}
                      isPlaying={isPlaying}
                      speed={speed}
                      onChangeSpeed={setSpeed}
                      concept={currentConcept}
                      simTime={simTime}
                      simTimeRef={simTimeRef}
                      specialCases={currentConcept.specialCases}
                      simulationType={currentConcept.simulationType}
                      bloomIntensity={bloomIntensity}
                      onChangeBloom={handleBloomChange}
                      isSplitScreen={isSplitScreen}
                      activeCompareTarget={activeCompareTarget}
                      onSelectCompareTarget={setActiveCompareTarget}
                      valuesB={paramValuesB}
                      onChangeParamB={handleParamChangeB}
                      onCopyAtoB={handleCopyAtoB}
                      onSwapAB={handleSwapAB}
                      onApplyComparePreset={handleApplyComparePreset}
                      onToggleSplitScreen={handleToggleSplitScreen}
                      onApplySpecialCase={handleApplySpecialCase}
                    />
                  </motion.div>
                )}

                {activeTab === 'coaching' && (
                  <motion.div
                    key="tab-coaching"
                    custom={tabSlideDirection}
                    variants={PANEL_SLIDE_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="w-full"
                  >
                    <CoachingModulePanel
                      concept={currentConcept}
                      onApplyPreset={handleApplyPresetToActive}
                      onSwitchToSimulation={handleSwitchToControlsTab}
                    />
                  </motion.div>
                )}

                {activeTab === 'graphs' && (
                  <motion.div
                    key="tab-graphs"
                    custom={tabSlideDirection}
                    variants={PANEL_SLIDE_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="w-full"
                  >
                    <LiveGraphPanel
                      graphConfigs={currentConcept.graphConfigs}
                      params={paramValues}
                      simTime={simTime}
                      simTimeRef={simTimeRef}
                      isPlaying={isPlaying}
                    />
                  </motion.div>
                )}

                {activeTab === 'equations' && (
                  <motion.div
                    key="tab-equations"
                    custom={tabSlideDirection}
                    variants={PANEL_SLIDE_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="w-full"
                  >
                    <EquationPanel
                      formulas={currentConcept.formulas}
                      assumptions={currentConcept.assumptions}
                      parameters={currentConcept.parameters}
                      currentParams={paramValues}
                      concept={currentConcept}
                      simTime={simTime}
                      simTimeRef={simTimeRef}
                      isPlaying={isPlaying}
                      onParamChange={handleParamChange}
                      conceptId={currentConcept.id}
                      chapterId={currentConcept.chapterId}
                      conceptTitle={currentConcept.title}
                      coachingModule={currentConcept.coachingModule}
                    />
                  </motion.div>
                )}

                {activeTab === 'jee' && (
                  <motion.div
                    key="tab-jee"
                    custom={tabSlideDirection}
                    variants={PANEL_SLIDE_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="w-full"
                  >
                    <JeeInsightsPanel
                      jeeMain={currentConcept.jeeMain}
                      jeeAdvanced={currentConcept.jeeAdvanced}
                      conceptTitle={currentConcept.title}
                      onOpenGlobalAnalytics={handleOpenAnalytics}
                      onClose={handleSwitchToControlsTab}
                    />
                  </motion.div>
                )}

                {activeTab === 'questions' && (
                  <motion.div
                    key="tab-questions"
                    custom={tabSlideDirection}
                    variants={PANEL_SLIDE_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="w-full"
                  >
                    <QuestionArena
                      questions={currentConcept.questions}
                      currentParams={paramValues}
                      conceptTitle={currentConcept.title}
                      chapterId={currentConcept.chapterId}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              </Suspense>
              </GlobalErrorBoundary>
            </div>
          </div>

          {/* Chapter Roadmap & Sibling Concepts Section */}
          <section
            id="section-chapter-roadmap"
            className={`rounded-2xl border p-4 sm:p-5 space-y-4 scroll-mt-20 transition shadow-sm ${
              isCyberpunk
                ? 'bg-[#060D1E]/90 border-cyan-500/30'
                : isDark
                ? 'bg-[#0E0E14] border-white/[0.08]'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3 border-inherit">
              <div>
                <h3 className={`text-sm sm:text-base font-bold flex items-center gap-2 ${
                  isDark ? 'text-zinc-100' : 'text-slate-900'
                }`}>
                  <Layers className="w-4 h-4 text-cyan-500" />
                  <span>Chapter Roadmap: Sibling Labs</span>
                </h3>
                <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                  Explore all interactive 3D simulations in this chapter module.
                </p>
              </div>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-cyan-500/10 text-cyan-400 border-cyan-500/20 font-bold self-start sm:self-auto">
                {chapterSiblings.length} Available
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {chapterSiblings.map((concept) => {
                const isCurrent = concept.id === currentConcept.id;
                return (
                  <button
                    key={`sibling-${concept.id}`}
                    onClick={() => {
                      if (!isCurrent) {
                        handleSelectConcept(concept);
                        scheduleSafeTimeout(() => {
                          safeScrollToId('section-top');
                        }, 40);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-2 min-h-[72px] ${
                      isCurrent
                        ? isCyberpunk
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                          : isDark
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-200'
                          : 'bg-cyan-50 border-cyan-400 text-cyan-950'
                        : isDark
                        ? 'bg-[#14141E] hover:bg-[#1C1C28] border-white/[0.06] text-zinc-300'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{concept.title}</span>
                      {isCurrent ? (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-cyan-500 text-black shrink-0">
                          Active
                        </span>
                      ) : concept.badge ? (
                        <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded shrink-0 ${
                          isDark ? 'bg-white/[0.06] text-zinc-400' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {concept.badge}
                        </span>
                      ) : null}
                    </div>
                    <p className={`text-[10.5px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                      {concept.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </main>
  </div>

      {/* Single WebGL Context Focus Mode runs seamlessly inside section-3d container above */}

      {/* Draggable Floating AI Physics Tutor Button - Always available on the app interface */}
      {!isInitialLoading && !isLoadingScreenOpen && !isAiTutorOpen && (
        <DraggableAiTutorFab
          onOpenAiTutor={handleOpenAiTutor}
          isOpen={isAiTutorOpen}
          isFocusMode={isFocusMode && currentView === 'lab'}
          isFocusDrawerOpen={isFocusMode && currentView === 'lab' && isFocusDrawerOpen}
        />
      )}

      {/* Global Formula & Law Hub Directory Modal */}
      {isFormulaHubOpen && (
        <GlobalErrorBoundary variant="panel" label="Formula Hub" onReset={() => setIsFormulaHubOpen(false)}>
          <Suspense fallback={null}>
            <FormulaDirectoryModal
              isOpen={isFormulaHubOpen}
              onClose={() => setIsFormulaHubOpen(false)}
              onSelectConcept={handleSelectConcept}
            />
          </Suspense>
        </GlobalErrorBoundary>
      )}

      {/* Downloadable PDF Formula Sheets Modal */}
      {isPdfModalOpen && (
        <GlobalErrorBoundary variant="panel" label="PDF Formula Viewer" onReset={() => setIsPdfModalOpen(false)}>
          <Suspense fallback={null}>
            <ChapterFormulaPdfModal
              isOpen={isPdfModalOpen}
              onClose={() => setIsPdfModalOpen(false)}
              initialChapterId={pdfChapterId}
              onSelectConcept={handleSelectConcept}
            />
          </Suspense>
        </GlobalErrorBoundary>
      )}

      {/* Complete JEE Syllabus & 3D Interactive Specs Directory Modal */}
      {isSyllabusDirectoryOpen && (
        <GlobalErrorBoundary variant="panel" label="JEE Syllabus Directory" onReset={() => setIsSyllabusDirectoryOpen(false)}>
          <Suspense fallback={null}>
            <JeeSyllabusDirectoryModal
              isOpen={isSyllabusDirectoryOpen}
              onClose={() => setIsSyllabusDirectoryOpen(false)}
              onSelectConcept={handleSelectConcept}
            />
          </Suspense>
        </GlobalErrorBoundary>
      )}

      {/* Global AI Physics Tutor & Instant Doubt Solver Modal (stays mounted once opened to preserve conversation state) */}
      {(isAiTutorOpen || hasOpenedAiTutor) && (
        <GlobalErrorBoundary variant="panel" label="Nemo AI Tutor" onReset={() => setIsAiTutorOpen(false)}>
          <Suspense fallback={null}>
            <AiPhysicsTutorModal
              isOpen={isAiTutorOpen && Boolean(userName)}
              onClose={() => setIsAiTutorOpen(false)}
              currentConcept={currentConcept}
              currentParams={paramValues}
              userName={userName}
              allConcepts={ALL_CONCEPTS}
              initialQuestion={tutorInitialQuestion}
              initialScreenImage={tutorInitialScreenImage}
              onClearInitialQuestion={() => {
                setTutorInitialQuestion('');
                setTutorInitialScreenImage(null);
              }}
              onSelectConcept={handleSelectConcept}
              currentView={currentView}
              onNavigateTab={(tab) => {
                setCurrentView('lab');
                setActiveTab(tab);
                scheduleSafeTimeout(() => {
                  safeScrollToId(`section-${tab}`);
                }, 60);
              }}
              onSetView={setCurrentView}
              onScrollToSection={(sectionId) => {
                setCurrentView('lab');
                scheduleSafeTimeout(() => {
                  safeScrollToId(sectionId);
                }, 60);
              }}
              onOpenFormulaHub={() => setIsFormulaHubOpen(true)}
              onOpenPdfModal={(chId) => handleOpenPdfModal(chId)}
              onOpenSyllabusDirectory={() => setIsSyllabusDirectoryOpen(true)}
              onOpenAnalytics={() => setIsAnalyticsOpen(true)}
              onOpenTutorial={() => {
                setIsTutorialOpen(true);
                handleStartSpotlightTour();
              }}
              onOpenShortcuts={() => setIsShortcutsOpen(true)}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onResetSimulation={handleResetSimulation}
              onToggleVectors={handleToggleVectors}
              onToggleGrid={() => setShowGrid((p) => !p)}
              onToggleTrajectory={handleToggleTrajectory}
              onToggleFocusMode={() => setIsFocusMode((p) => !p)}
              onChangeSpeed={setSpeed}
              onChangeParam={handleParamChange}
              isPlaying={isPlaying}
              showVectors={showVectors}
              showGrid={showGrid}
              showTrajectory={showTrajectory}
              isFocusMode={isFocusMode}
              speed={speed}
              activeLabTab={activeTab}
            />
          </Suspense>
        </GlobalErrorBoundary>
      )}

      {/* JEE Weightage Analytics Modal */}
      {isAnalyticsOpen && (
        <Suspense fallback={null}>
          <JeeWeightageAnalyticsModal isOpen={isAnalyticsOpen} onClose={() => setIsAnalyticsOpen(false)} />
        </Suspense>
      )}

      {/* Global Keyboard Shortcuts Cheat Sheet Modal */}
      {isShortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
          />
        </Suspense>
      )}

      {/* Interactive 3D Physics Lab User Tutorial Modal */}
      {!isInitialLoading && !isLoadingScreenOpen && isTutorialOpen && Boolean(userName) && (
        <Suspense fallback={null}>
          <UserTutorialModal
            isOpen={true}
            onClose={() => {
              setIsTutorialOpen(false);
              setCurrentView('home');
            }}
            onOpenAiTutor={handleOpenAiTutor}
            onOpenFormulaHub={() => setIsFormulaHubOpen(true)}
            onOpenPdfModal={() => handleOpenPdfModal()}
            onOpenSpotlightTour={handleStartSpotlightTour}
            onOpenQuestionArena={() => {
              setIsTutorialOpen(false);
              setCurrentView('lab');
              setActiveTab('questions');
            }}
          />
        </Suspense>
      )}

      {/* Animated Onboarding & Spotlight Walkthrough Overlay */}
      {!isInitialLoading && !isLoadingScreenOpen && <SpotlightTutorialOverlay />}

      {/* Touch-Friendly Context-Aware Mobile Bottom-Sheet Menu & Navigation Bar */}
      {!isInitialLoading && !isLoadingScreenOpen && !(isFocusMode && currentView === 'lab') && (
        <MobileNavBottomSheet
          currentView={currentView}
          onSetView={setCurrentView}
          currentConcept={currentConcept}
          onSelectConcept={handleSelectConcept}
          favorites={favorites}
          completedConcepts={completedConcepts}
          onToggleFavorite={handleToggleFavorite}
          paramValues={paramValues}
          onChangeParam={handleParamChange}
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onResetSimulation={handleResetSimulation}
          speed={speed}
          onChangeSpeed={setSpeed}
          simTime={simTime}
          simTimeRef={simTimeRef}
          showVectors={showVectors}
          showLabels={showLabels}
          showTrajectory={showTrajectory}
          showGrid={showGrid}
          showAxes={showAxes}
          onToggleVectors={handleToggleVectors}
          onToggleLabels={handleToggleLabels}
          onToggleTrajectory={handleToggleTrajectory}
          onToggleGrid={handleToggleGrid}
          onToggleAxes={handleToggleAxes}
          onOpenFormulaHub={handleOpenFormulaHub}
          onOpenPdfModal={handleOpenPdfModal}
          onOpenSyllabusDirectory={handleOpenSyllabusDirectory}
          onOpenAiTutor={handleOpenAiTutor}
          onOpenTutorial={handleOpenTutorial}
          onOpenAnalytics={handleOpenAnalytics}
          onEnterFocusMode={handleEnterFocusMode}
          onOpenShortcuts={handleOpenShortcuts}
          bloomIntensity={bloomIntensity}
          onChangeBloom={handleBloomChange}
        />
      )}

      {/* Global Offline Connectivity Status Toast */}
      <OfflineIndicator />

      {/* Global PC Cursor & Ambient Spotlight Effect */}
      <CursorEffect />
    </div>
  );
}
