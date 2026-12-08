import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PhysicsConcept, CategoryId } from '../../types';
import {
  CHAPTERS,
  CATEGORIES,
  ALL_CONCEPTS,
  isClass11Chapter,
  isClass12Chapter,
} from '../../data/allConcepts';
import { SyllabusCurriculum } from '../../data/jeeSyllabusDirectory';
import {
  getHomePageSections,
  getLabPageSections,
  getArenaPageSections,
  PageSectionItem,
} from '../../data/navigationRegistry';
import { useTheme } from '../../context/ThemeContext';
import { generateChapterPdf } from '../../utils/pdfGenerator';
import {
  Sparkles,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Atom,
  Zap,
  Activity,
  Eye,
  Sun,
  Moon,
  Ruler,
  Star,
  Flame,
  Search,
  X,
  ChevronsUpDown,
  BookOpen,
  Filter,
  PanelLeftClose,
  Download,
  FileText,
  Sliders,
  SlidersHorizontal,
  Layers,
  ArrowRight,
  LayoutGrid,
  TrendingUp,
  Home,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';

interface SidebarProps {
  currentConcept: PhysicsConcept;
  onSelectConcept: (concept: PhysicsConcept) => void;
  favorites: string[];
  completedConcepts: string[];
  isOpen: boolean;
  onToggleOpen: () => void;
  onOpenAnalytics?: () => void;
  currentView?: 'home' | 'lab' | 'arena';
  onSetView?: (view: 'home' | 'lab' | 'arena') => void;
  activeTab?: string;
  onSetActiveTab?: (tab: 'controls' | 'coaching' | 'graphs' | 'equations' | 'jee' | 'questions') => void;
  activeSectionId?: string;
}

const CATEGORY_CONFIG: Record<
  CategoryId,
  {
    label: string;
    icon: React.ReactNode;
    darkColor: string;
    lightColor: string;
    darkBg: string;
    lightBg: string;
    darkBorder: string;
    lightBorder: string;
  }
> = {
  mechanics: {
    label: 'Mechanics',
    icon: <Atom className="w-3.5 h-3.5 text-cyan-500 shrink-0" />,
    darkColor: 'text-cyan-300',
    lightColor: 'text-cyan-800',
    darkBg: 'bg-cyan-500/15',
    lightBg: 'bg-cyan-50',
    darkBorder: 'border-cyan-500/40',
    lightBorder: 'border-cyan-400',
  },
  thermal: {
    label: 'Thermal',
    icon: <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />,
    darkColor: 'text-orange-300',
    lightColor: 'text-orange-800',
    darkBg: 'bg-orange-500/15',
    lightBg: 'bg-orange-50',
    darkBorder: 'border-orange-500/40',
    lightBorder: 'border-orange-400',
  },
  electromagnetism: {
    label: 'Electrodynamics',
    icon: <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
    darkColor: 'text-amber-300',
    lightColor: 'text-amber-800',
    darkBg: 'bg-amber-500/15',
    lightBg: 'bg-amber-50',
    darkBorder: 'border-amber-500/40',
    lightBorder: 'border-amber-400',
  },
  'waves-oscillations': {
    label: 'Waves & SHM',
    icon: <Activity className="w-3.5 h-3.5 text-emerald-500 shrink-0" />,
    darkColor: 'text-emerald-300',
    lightColor: 'text-emerald-800',
    darkBg: 'bg-emerald-500/15',
    lightBg: 'bg-emerald-50',
    darkBorder: 'border-emerald-500/40',
    lightBorder: 'border-emerald-400',
  },
  optics: {
    label: 'Optics',
    icon: <Eye className="w-3.5 h-3.5 text-purple-500 shrink-0" />,
    darkColor: 'text-purple-300',
    lightColor: 'text-purple-800',
    darkBg: 'bg-purple-500/15',
    lightBg: 'bg-purple-50',
    darkBorder: 'border-purple-500/40',
    lightBorder: 'border-purple-400',
  },
  modern: {
    label: 'Modern Physics',
    icon: <Sun className="w-3.5 h-3.5 text-rose-500 shrink-0" />,
    darkColor: 'text-rose-300',
    lightColor: 'text-rose-800',
    darkBg: 'bg-rose-500/15',
    lightBg: 'bg-rose-50',
    darkBorder: 'border-rose-500/40',
    lightBorder: 'border-rose-400',
  },
  experimental: {
    label: 'Experimental',
    icon: <Ruler className="w-3.5 h-3.5 text-blue-500 shrink-0" />,
    darkColor: 'text-blue-300',
    lightColor: 'text-blue-800',
    darkBg: 'bg-blue-500/15',
    lightBg: 'bg-blue-50',
    darkBorder: 'border-blue-500/40',
    lightBorder: 'border-blue-400',
  },
};

// Only chapters with at least 1 interactive simulation are navigable in the sidebar tree
const POPULATED_CHAPTERS = CHAPTERS.filter((ch) =>
  ALL_CONCEPTS.some((c) => c.chapterId === ch.id)
);

const POPULATED_CATEGORIES = CATEGORIES.filter((cat) =>
  POPULATED_CHAPTERS.some((ch) => ch.category === cat.id)
);

// Chapters excluded from JEE Advanced theory syllabus (all populated chapters are in JEE Main)
const JEE_MAIN_ONLY_CHAPTER_IDS = new Set<string>(['semiconductors', 'em-waves']);

function chapterMatchesCurriculum(chapterId: string, curriculum: SyllabusCurriculum | 'all'): boolean {
  if (curriculum === 'all') return true;
  if (curriculum === 'cbse_12') return isClass12Chapter(chapterId);
  if (curriculum === 'jee_main') return true;
  if (curriculum === 'jee_advanced') return !JEE_MAIN_ONLY_CHAPTER_IDS.has(chapterId);
  return true;
}

const SidebarComponent: React.FC<SidebarProps> = ({
  currentConcept,
  onSelectConcept,
  favorites,
  completedConcepts,
  isOpen,
  onToggleOpen,
  onOpenAnalytics,
  currentView = 'lab',
  onSetView,
  onSetActiveTab,
  activeSectionId = '',
}) => {
  const { isDark, isCyberpunk, toggleTheme } = useTheme();
  const [navMode, setNavMode] = useState<'sections' | 'syllabus'>('syllabus');
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isHomeUnitsExpanded, setIsHomeUnitsExpanded] = useState(false);
  const [selectedCurriculum, setSelectedCurriculum] = useState<SyllabusCurriculum | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [selectedClass, setSelectedClass] = useState<'all' | 'class-11' | 'class-12'>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'saved' | 'completed'>('all');
  const [pdfNotice, setPdfNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  };

  const safeScrollToId = (elementId: string, block: ScrollLogicalPosition = 'start') => {
    try {
      if (typeof document === 'undefined') return;
      const el = document.getElementById(elementId);
      if (!el || typeof el.scrollIntoView !== 'function') return;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block });
    } catch {
      try {
        document.getElementById(elementId)?.scrollIntoView();
      } catch {}
    }
  };

  const totalCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    POPULATED_CATEGORIES.forEach((cat) => {
      counts[cat.id] = 0;
    });
    POPULATED_CHAPTERS.forEach((ch) => {
      if (!chapterMatchesCurriculum(ch.id, selectedCurriculum)) return;
      if (selectedClass === 'class-11' && !isClass11Chapter(ch.id)) return;
      if (selectedClass === 'class-12' && !isClass12Chapter(ch.id)) return;
      counts.all += 1;
      counts[ch.category] = (counts[ch.category] || 0) + 1;
    });
    return counts;
  }, [selectedCurriculum, selectedClass]);

  const handleToggleCategory = (catId: CategoryId | 'all') => {
    if (selectedCategory === catId) {
      setSelectedCategory('all');
      return;
    }
    setSelectedCategory(catId);
    if (catId !== 'all') {
      // Auto-expand chapters in the chosen branch so concepts are immediately visible
      setExpandedChapters((prev) => {
        const next = { ...prev };
        POPULATED_CHAPTERS.forEach((ch) => {
          if (ch.category === catId) {
            next[ch.id] = true;
          }
        });
        return next;
      });

      // Keep class filter consistent if selected class has zero chapters in this branch
      if (selectedClass !== 'all') {
        const chaptersInClass = POPULATED_CHAPTERS.filter((ch) => {
          if (ch.category !== catId) return false;
          return selectedClass === 'class-11' ? isClass11Chapter(ch.id) : isClass12Chapter(ch.id);
        });
        if (chaptersInClass.length === 0) {
          setSelectedClass('all');
        }
      }
    }
  };

  const handleToggleClass = (classId: 'all' | 'class-11' | 'class-12') => {
    const nextClass = selectedClass === classId && classId !== 'all' ? 'all' : classId;
    setSelectedClass(nextClass);

    // If user chooses Class 11 while CBSE Class 12 curriculum is active, reset curriculum to 'all'
    if (nextClass === 'class-11' && selectedCurriculum === 'cbse_12') {
      setSelectedCurriculum('all');
    }

    if (selectedCategory !== 'all' && nextClass !== 'all') {
      const chaptersInCat = POPULATED_CHAPTERS.filter((ch) => {
        if (ch.category !== selectedCategory) return false;
        return nextClass === 'class-11' ? isClass11Chapter(ch.id) : isClass12Chapter(ch.id);
      });
      if (chaptersInCat.length === 0) {
        setSelectedCategory('all');
      }
    }
  };

  const handleToggleCurriculum = (curId: SyllabusCurriculum | 'all') => {
    const nextCur = selectedCurriculum === curId && curId !== 'all' ? 'all' : curId;
    setSelectedCurriculum(nextCur);

    if (nextCur === 'cbse_12') {
      setSelectedClass('class-12');
      // If active branch has no Class 12 chapters (e.g. Thermal), clear branch so user isn't stranded
      if (selectedCategory !== 'all') {
        const hasC12InBranch = POPULATED_CHAPTERS.some(
          (ch) => ch.category === selectedCategory && isClass12Chapter(ch.id)
        );
        if (!hasC12InBranch) {
          setSelectedCategory('all');
        }
      }
    }
  };

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedClass('all');
    setSelectedCurriculum('all');
    setActiveFilter('all');
  };

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCurriculum !== 'all') count += 1;
    if (selectedClass !== 'all') count += 1;
    if (selectedCategory !== 'all') count += 1;
    return count;
  }, [selectedCurriculum, selectedClass, selectedCategory]);

  const hasAnyFilter =
    Boolean(searchQuery.trim()) || activeFilter !== 'all' || activeAdvancedFilterCount > 0;

  // Track expanded state for populated chapters
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    POPULATED_CHAPTERS.forEach((ch) => {
      init[ch.id] = false;
    });
    if (currentConcept?.chapterId) {
      init[currentConcept.chapterId] = true;
    }
    return init;
  });

  // Ensure active concept's chapter is expanded when concept changes
  useEffect(() => {
    if (currentConcept?.chapterId) {
      setExpandedChapters((prev) => ({
        ...prev,
        [currentConcept.chapterId]: true,
      }));
    }
  }, [currentConcept?.chapterId]);

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  // Keyboard shortcut listener: close mobile drawer when Escape is pressed
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          onToggleOpen();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onToggleOpen]);

  // Dynamically compute sections for the active view
  const currentSections: PageSectionItem[] = useMemo(() => {
    if (currentView === 'home') return getHomePageSections();
    if (currentView === 'arena') return getArenaPageSections();
    return getLabPageSections(currentConcept);
  }, [currentView, currentConcept]);

  const primaryHomeSections = useMemo(
    () => currentSections.filter((s) => !s.id.startsWith('syllabus-card-')),
    [currentSections]
  );

  const unitHomeSections = useMemo(
    () => currentSections.filter((s) => s.id.startsWith('syllabus-card-')),
    [currentSections]
  );

  // Filter chapters & concepts based on search, branch, curriculum, class, and status
  const filteredData = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return POPULATED_CHAPTERS.map((chapter) => {
      if (selectedCategory !== 'all' && chapter.category !== selectedCategory) {
        return null;
      }

      if (!chapterMatchesCurriculum(chapter.id, selectedCurriculum)) {
        return null;
      }

      if (selectedClass === 'class-11' && !isClass11Chapter(chapter.id)) {
        return null;
      }
      if (selectedClass === 'class-12' && !isClass12Chapter(chapter.id)) {
        return null;
      }

      const chapterConcepts = ALL_CONCEPTS.filter((c) => {
        if (c.chapterId !== chapter.id) return false;
        if (activeFilter === 'saved' && !favorites.includes(c.id)) return false;
        if (activeFilter === 'completed' && !completedConcepts.includes(c.id)) return false;

        if (query) {
          const matchTitle = c.title.toLowerCase().includes(query);
          const matchTopic = c.topic.toLowerCase().includes(query);
          const matchSubtitle = (c.subtitle || '').toLowerCase().includes(query);
          const matchChapter = chapter.name.toLowerCase().includes(query);
          const matchFormula = (c.formulas || []).some((f) => f.name.toLowerCase().includes(query));
          return matchTitle || matchTopic || matchSubtitle || matchChapter || matchFormula;
        }

        return true;
      });

      if (chapterConcepts.length === 0) return null;

      return {
        chapter,
        concepts: chapterConcepts,
      };
    }).filter(Boolean) as { chapter: (typeof CHAPTERS)[0]; concepts: PhysicsConcept[] }[];
  }, [searchQuery, selectedCategory, selectedCurriculum, selectedClass, activeFilter, favorites, completedConcepts]);

  const allVisibleExpanded = useMemo(() => {
    if (filteredData.length === 0) return false;
    return filteredData.every(({ chapter }) => Boolean(expandedChapters[chapter.id]));
  }, [filteredData, expandedChapters]);

  const toggleExpandAllVisible = () => {
    const nextVal = !allVisibleExpanded;
    setExpandedChapters((prev) => {
      const next = { ...prev };
      filteredData.forEach(({ chapter }) => {
        next[chapter.id] = nextVal;
      });
      return next;
    });
  };

  const sidebarClassCounts = useMemo(() => {
    let c11 = 0;
    let c12 = 0;
    POPULATED_CHAPTERS.forEach((ch) => {
      if (selectedCategory !== 'all' && ch.category !== selectedCategory) return;
      if (!chapterMatchesCurriculum(ch.id, selectedCurriculum)) return;
      if (isClass11Chapter(ch.id)) c11++;
      if (isClass12Chapter(ch.id)) c12++;
    });
    return {
      all: c11 + c12,
      class11: c11,
      class12: c12,
    };
  }, [selectedCategory, selectedCurriculum]);

  const totalMatchingConcepts = useMemo(() => {
    return filteredData.reduce((acc, item) => acc + item.concepts.length, 0);
  }, [filteredData]);

  // Smooth scroll helper for sections
  const scrollToSection = (sectionId: string, tabKey?: string, isMobile = false) => {
    if (tabKey && onSetActiveTab) {
      onSetActiveTab(tabKey as any);
    }

    scheduleTimeout(() => {
      safeScrollToId(sectionId, 'start');
    }, 45);

    if (isMobile) {
      onToggleOpen();
    }
  };

  const renderSectionIcon = (iconType: PageSectionItem['iconType']) => {
    switch (iconType) {
      case 'hero':
        return <Compass className="w-3.5 h-3.5 text-cyan-500" />;
      case 'flagship':
        return <Flame className="w-3.5 h-3.5 text-amber-500" />;
      case 'chapter':
        return <BookOpen className="w-3.5 h-3.5 text-blue-500" />;
      case 'pdf':
        return <FileText className="w-3.5 h-3.5 text-emerald-500" />;
      case 'founder':
        return <Sparkles className="w-3.5 h-3.5 text-purple-500" />;
      case 'header':
        return <Activity className="w-3.5 h-3.5 text-cyan-500" />;
      case 'viewport':
        return <Atom className="w-3.5 h-3.5 text-teal-500" />;
      case 'controls':
        return <Sliders className="w-3.5 h-3.5 text-cyan-500" />;
      case 'coaching':
        return <BookOpen className="w-3.5 h-3.5 text-purple-500" />;
      case 'graphs':
        return <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />;
      case 'equations':
        return <Ruler className="w-3.5 h-3.5 text-amber-500" />;
      case 'jee':
        return <Star className="w-3.5 h-3.5 text-rose-500" />;
      case 'questions':
        return <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />;
      case 'roadmap':
        return <Layers className="w-3.5 h-3.5 text-indigo-500" />;
      default:
        return <Atom className="w-3.5 h-3.5 text-cyan-500" />;
    }
  };

  const renderSectionButton = (section: PageSectionItem, isMobile: boolean, compact = false) => {
    const isActive = activeSectionId === section.id;
    return (
      <button
        type="button"
        key={section.id}
        onClick={() => scrollToSection(section.id, section.tabKey, isMobile)}
        className={`w-full ${compact ? 'p-2 min-h-[38px]' : 'p-2.5 min-h-[42px]'} rounded-xl text-left transition-colors flex items-center justify-between gap-2 group shrink-0 border ${
          isActive
            ? isCyberpunk
              ? 'bg-gradient-to-r from-cyan-950/80 to-blue-950/60 border-cyan-400/60 text-cyan-100 shadow-xs'
              : isDark
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-100 shadow-xs'
              : 'bg-cyan-50 border-cyan-400 text-cyan-950 shadow-2xs'
            : isDark
            ? 'bg-[#12121A] hover:bg-[#1A1A24] border-white/[0.06] text-zinc-300 hover:text-white'
            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 hover:text-slate-900 shadow-2xs'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
              isActive
                ? isDark
                  ? 'bg-cyan-500/20 border-cyan-400/50'
                  : 'bg-cyan-100 border-cyan-300'
                : isDark
                ? 'bg-white/[0.04] border-white/[0.06]'
                : 'bg-slate-100 border-slate-200'
            }`}
          >
            {renderSectionIcon(section.iconType)}
          </div>
          <div className="min-w-0 flex-1">
            <span
              className={`block text-xs font-bold truncate ${
                isActive
                  ? isDark
                    ? 'text-cyan-200'
                    : 'text-cyan-900'
                  : isDark
                  ? 'text-zinc-200'
                  : 'text-slate-800'
              }`}
            >
              {section.title}
            </span>
            {!compact && section.subtitle && (
              <p className={`text-[10px] truncate mt-0.5 ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                {section.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {section.badge && (
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                isActive
                  ? isDark
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                    : 'bg-cyan-100 text-cyan-900 border-cyan-300'
                  : isDark
                  ? 'bg-white/[0.04] text-zinc-400 border-white/[0.06]'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {section.badge}
            </span>
          )}
          <ArrowRight
            className={`w-3.5 h-3.5 transition-opacity ${
              isActive
                ? 'text-cyan-500 opacity-100'
                : 'text-zinc-400 opacity-0 group-hover:opacity-100'
            }`}
          />
        </div>
      </button>
    );
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <div className={`flex flex-col h-full ${isMobile ? 'w-full' : 'w-80 shrink-0'} overflow-hidden`}>
      {/* 1. Compact Sidebar Header */}
      <div
        className={`px-3.5 py-3 border-b flex items-center justify-between gap-2.5 shrink-0 ${
          isDark ? 'border-white/[0.08] bg-[#0E0E16]' : 'border-slate-200 bg-slate-100'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 shadow-xs ${
              isDark
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
                : 'bg-cyan-50 border-cyan-300 text-cyan-700'
            }`}
          >
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className={`text-xs sm:text-sm font-bold truncate tracking-tight ${isDark ? 'text-zinc-100' : 'text-slate-900'}`}>
                Syllabus Navigator
              </h3>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold border shrink-0 ${
                  isDark
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                    : 'bg-cyan-100 text-cyan-800 border-cyan-300'
                }`}
              >
                {ALL_CONCEPTS.length}
              </span>
            </div>
            <p className={`text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              {POPULATED_CHAPTERS.length} Chapters • 3D Modules
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          title={isMobile ? 'Close Syllabus Drawer' : 'Collapse Syllabus Navigation'}
          aria-label={isMobile ? 'Close Syllabus Drawer' : 'Collapse Syllabus Navigation'}
          className={`p-2 rounded-xl border transition-colors shadow-2xs shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer ${
            isDark
              ? 'bg-[#1A1A24] hover:bg-[#242432] text-zinc-400 hover:text-zinc-100 border-white/[0.08]'
              : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border-slate-200'
          }`}
        >
          {isMobile ? <X className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Inline PDF Download Feedback Banner */}
      {pdfNotice && (
        <div
          className={`mx-3 mt-2.5 px-3 py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-2 shrink-0 ${
            pdfNotice.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/95 border-rose-500/40 text-rose-200'
          }`}
        >
          <span className="truncate">{pdfNotice.text}</span>
          <button
            type="button"
            onClick={() => setPdfNotice(null)}
            className="text-current opacity-80 hover:opacity-100 shrink-0"
            aria-label="Dismiss PDF notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Clean Mode Segmented Switcher: All Chapters vs Page Sections */}
      <div
        className={`p-2 border-b shrink-0 ${
          isDark ? 'bg-[#0A0A10] border-white/[0.06]' : 'bg-slate-100/90 border-slate-200'
        }`}
      >
        <div
          className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${
            isDark ? 'bg-[#12121A] border-white/[0.06]' : 'bg-slate-200/70 border-slate-300/70'
          }`}
          role="tablist"
          aria-label="Sidebar Navigation Mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={navMode === 'syllabus'}
            onClick={() => setNavMode('syllabus')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[34px] cursor-pointer ${
              navMode === 'syllabus'
                ? isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 shadow-xs'
                  : isDark
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 shadow-xs'
                  : 'bg-white text-cyan-900 border border-slate-200 shadow-xs'
                : isDark
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Chapters</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={navMode === 'sections'}
            onClick={() => setNavMode('sections')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[34px] cursor-pointer ${
              navMode === 'sections'
                ? isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 shadow-xs'
                  : isDark
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 shadow-xs'
                  : 'bg-white text-cyan-900 border border-slate-200 shadow-xs'
                : isDark
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Page Jump</span>
          </button>
        </div>
      </div>

      {/* 3. Conditional View Content */}
      {navMode === 'sections' ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 flex flex-col gap-2 custom-scrollbar">
          <div
            className={`px-1.5 py-1 text-[11px] font-semibold flex items-center justify-between shrink-0 ${
              isDark ? 'text-zinc-400' : 'text-slate-600'
            }`}
          >
            <span className="truncate">
              {currentView === 'home'
                ? 'Home Page Sections'
                : currentView === 'arena'
                ? 'Questions Arena'
                : `Lab: ${currentConcept.title}`}
            </span>
            <span className={`text-[10px] font-mono font-bold shrink-0 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
              {currentView === 'home' ? primaryHomeSections.length : currentSections.length} Sections
            </span>
          </div>

          {currentView === 'home' ? (
            <>
              <div className="flex flex-col gap-1.5">
                {primaryHomeSections.map((section) => renderSectionButton(section, isMobile))}
              </div>

              {/* Collapsible Toggle for the 23 Syllabus Card Jump Links */}
              {unitHomeSections.length > 0 && (
                <div
                  className={`mt-1 rounded-xl border overflow-hidden ${
                    isDark ? 'border-white/[0.06] bg-[#0F1017]' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isHomeUnitsExpanded}
                    onClick={() => setIsHomeUnitsExpanded((p) => !p)}
                    className={`w-full px-3 py-2 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-200 hover:bg-white/[0.04]' : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-cyan-500" />
                      <span>Syllabus Units ({unitHomeSections.length})</span>
                    </span>
                    {isHomeUnitsExpanded ? (
                      <ChevronDown className="w-4 h-4 text-zinc-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-zinc-400" />
                    )}
                  </button>
                  {isHomeUnitsExpanded && (
                    <div className="p-2 pt-1 flex flex-col gap-1 border-t border-inherit">
                      {unitHomeSections.map((section) => renderSectionButton(section, isMobile, true))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-1.5">
              {currentSections.map((section) => renderSectionButton(section, isMobile))}
            </div>
          )}
        </div>
      ) : (
        /* Clean Syllabus Tree with Collapsible Filter Toggle Drawer */
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Compact Control Bar: Search + Filter Drawer Toggle + Quick Status Pills */}
          <div
            className={`p-2.5 border-b shrink-0 flex flex-col gap-2 ${
              isDark ? 'border-white/[0.06] bg-[#0B0B10]' : 'border-slate-200 bg-slate-50'
            }`}
          >
            {/* Row 1: Search Input + Filters Drawer Toggle */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex items-center flex-1 min-w-0">
                <Search className="absolute left-2.5 w-3.5 h-3.5 text-zinc-400 pointer-events-none shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search topics, formulas..."
                  aria-label="Search syllabus topics"
                  className={`w-full pl-8 pr-7 py-1.5 rounded-xl border text-xs transition-colors focus:outline-none focus:ring-1 min-h-[34px] ${
                    isDark
                      ? 'bg-[#14141E] border-white/[0.08] text-zinc-200 placeholder-zinc-500 focus:border-cyan-500 focus:ring-cyan-500/30'
                      : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-cyan-500/30'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`absolute right-1.5 p-1 rounded-md ${
                      isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Collapsible Filters Toggle Button */}
              <button
                type="button"
                aria-expanded={isFiltersOpen}
                onClick={() => setIsFiltersOpen((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 min-h-[34px] cursor-pointer ${
                  isFiltersOpen || activeAdvancedFilterCount > 0
                    ? isDark
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                      : 'bg-cyan-100 text-cyan-900 border-cyan-300'
                    : isDark
                    ? 'bg-[#14141E] text-zinc-300 hover:text-white border-white/[0.08]'
                    : 'bg-white text-slate-700 hover:text-slate-900 border-slate-200'
                }`}
                title="Toggle Curriculum, Class & Branch Filters"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Filters</span>
                {activeAdvancedFilterCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                      isDark ? 'bg-cyan-400 text-slate-950' : 'bg-cyan-700 text-white'
                    }`}
                  >
                    {activeAdvancedFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Row 2: Quick Filter Segmented Row (All / Saved / Done) */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 whitespace-nowrap min-h-[30px] cursor-pointer ${
                  activeFilter === 'all'
                    ? 'bg-cyan-500 text-slate-950 font-bold shadow-2xs'
                    : isDark
                    ? 'bg-[#14141E] text-zinc-400 hover:text-zinc-200 border border-white/[0.05]'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                }`}
              >
                <span>All</span>
                <span
                  className={`text-[10px] px-1.5 rounded-full font-mono font-bold ${
                    activeFilter === 'all'
                      ? 'bg-slate-950/20 text-slate-950'
                      : isDark
                      ? 'bg-white/[0.08] text-zinc-300'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {ALL_CONCEPTS.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveFilter(activeFilter === 'saved' ? 'all' : 'saved')}
                className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 whitespace-nowrap min-h-[30px] cursor-pointer ${
                  activeFilter === 'saved'
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-2xs'
                    : isDark
                    ? 'bg-[#14141E] text-zinc-400 hover:text-amber-300 border border-white/[0.05]'
                    : 'bg-white text-slate-600 hover:text-amber-700 border border-slate-200'
                }`}
              >
                <Star className="w-3 h-3 fill-current shrink-0 text-amber-500" />
                <span>Saved</span>
                <span
                  className={`text-[10px] px-1.5 rounded-full font-mono font-bold ${
                    activeFilter === 'saved'
                      ? 'bg-slate-950/20 text-slate-950'
                      : isDark
                      ? 'bg-white/[0.08] text-zinc-300'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {favorites.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveFilter(activeFilter === 'completed' ? 'all' : 'completed')}
                className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 whitespace-nowrap min-h-[30px] cursor-pointer ${
                  activeFilter === 'completed'
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-2xs'
                    : isDark
                    ? 'bg-[#14141E] text-zinc-400 hover:text-emerald-300 border border-white/[0.05]'
                    : 'bg-white text-slate-600 hover:text-emerald-700 border border-slate-200'
                }`}
              >
                <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-500" />
                <span>Done</span>
                <span
                  className={`text-[10px] px-1.5 rounded-full font-mono font-bold ${
                    activeFilter === 'completed'
                      ? 'bg-slate-950/20 text-slate-950'
                      : isDark
                      ? 'bg-white/[0.08] text-zinc-300'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {completedConcepts.length}
                </span>
              </button>
            </div>

            {/* Collapsible Tidy Filters Drawer */}
            {isFiltersOpen && (
              <div
                className={`p-2.5 rounded-xl border space-y-2.5 animate-fadeIn ${
                  isDark ? 'bg-[#101018] border-white/[0.08]' : 'bg-white border-slate-200 shadow-2xs'
                }`}
              >
                {/* Curriculum Filter */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                      Curriculum
                    </span>
                    {hasAnyFilter && (
                      <button
                        type="button"
                        onClick={handleResetAllFilters}
                        className={`text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                          isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                        }`}
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'cbse_12', label: 'CBSE 12' },
                      { id: 'jee_main', label: 'JEE Main' },
                      { id: 'jee_advanced', label: 'JEE Adv' },
                    ].map((cur) => (
                      <button
                        type="button"
                        key={cur.id}
                        onClick={() => handleToggleCurriculum(cur.id as any)}
                        className={`py-1 px-1 rounded-md text-[10px] font-bold transition-colors text-center min-h-[26px] cursor-pointer ${
                          selectedCurriculum === cur.id
                            ? 'bg-cyan-500 text-slate-950 font-black'
                            : isDark
                            ? 'bg-[#161622] text-zinc-400 hover:text-zinc-200 border border-white/[0.05]'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                        }`}
                      >
                        {cur.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Class Portion Filter */}
                <div className="space-y-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                    Class Portion
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleClass('all')}
                      className={`py-1 px-1 rounded-md text-[10px] font-bold transition-colors text-center min-h-[26px] cursor-pointer ${
                        selectedClass === 'all'
                          ? isDark
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            : 'bg-cyan-100 text-cyan-900 border border-cyan-300'
                          : isDark
                          ? 'bg-[#161622] text-zinc-400 hover:text-zinc-200 border border-white/[0.05]'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      All ({sidebarClassCounts.all})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleClass('class-11')}
                      className={`py-1 px-1 rounded-md text-[10px] font-bold transition-colors text-center min-h-[26px] cursor-pointer ${
                        selectedClass === 'class-11'
                          ? isDark
                            ? 'bg-blue-500/25 text-blue-300 border border-blue-400/50'
                            : 'bg-blue-100 text-blue-900 border border-blue-300'
                          : isDark
                          ? 'bg-[#161622] text-zinc-400 hover:text-zinc-200 border border-white/[0.05]'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      Class 11 ({sidebarClassCounts.class11})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleClass('class-12')}
                      className={`py-1 px-1 rounded-md text-[10px] font-bold transition-colors text-center min-h-[26px] cursor-pointer ${
                        selectedClass === 'class-12'
                          ? isDark
                            ? 'bg-purple-500/25 text-purple-300 border border-purple-400/50'
                            : 'bg-purple-100 text-purple-900 border border-purple-300'
                          : isDark
                          ? 'bg-[#161622] text-zinc-400 hover:text-zinc-200 border border-white/[0.05]'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      Class 12 ({sidebarClassCounts.class12})
                    </button>
                  </div>
                </div>

                {/* Physics Branch Filter (Clean 2-Column Wrap Grid) */}
                <div className="space-y-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                    Physics Branch
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleCategory('all')}
                      className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold transition-colors flex items-center justify-between border cursor-pointer ${
                        selectedCategory === 'all'
                          ? isDark
                            ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40 font-bold'
                            : 'bg-cyan-50 text-cyan-900 border-cyan-400 font-bold'
                          : isDark
                          ? 'bg-[#161622] text-zinc-400 hover:text-zinc-200 border-white/[0.05]'
                          : 'bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200'
                      }`}
                    >
                      <span className="truncate">All Units</span>
                      <span className="font-mono text-[10px] opacity-80">{totalCategoryCounts.all}</span>
                    </button>

                    {POPULATED_CATEGORIES.map((cat) => {
                      const config = CATEGORY_CONFIG[cat.id];
                      if (!config) return null;
                      const isSelected = selectedCategory === cat.id;
                      const count = totalCategoryCounts[cat.id] || 0;
                      return (
                        <button
                          type="button"
                          key={cat.id}
                          onClick={() => handleToggleCategory(cat.id)}
                          className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold transition-colors flex items-center justify-between gap-1 border cursor-pointer ${
                            isSelected
                              ? isDark
                                ? `${config.darkBg} ${config.darkColor} ${config.darkBorder} font-bold`
                                : `${config.lightBg} ${config.lightColor} ${config.lightBorder} font-bold`
                              : isDark
                              ? 'bg-[#161622] text-zinc-400 hover:text-zinc-200 border-white/[0.05]'
                              : 'bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-1 min-w-0 truncate">
                            {config.icon}
                            <span className="truncate">{config.label}</span>
                          </span>
                          <span className="font-mono text-[10px] opacity-80 shrink-0">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Action Summary Bar (Count + Smart Expand/Collapse Toggle) */}
          <div
            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] shrink-0 ${
              isDark ? 'bg-[#09090D] border-white/[0.04] text-zinc-400' : 'bg-slate-100/70 border-slate-200 text-slate-600'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`font-semibold truncate ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                {filteredData.length} Ch · {totalMatchingConcepts} {totalMatchingConcepts === 1 ? 'Topic' : 'Topics'}
              </span>
              {hasAnyFilter && !isFiltersOpen && (
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className={`text-[10px] font-bold underline cursor-pointer shrink-0 ${
                    isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                  }`}
                >
                  Reset
                </button>
              )}
            </div>

            {filteredData.length > 0 && (
              searchQuery.trim() || activeFilter !== 'all' ? (
                <span className={`text-[10px] font-semibold shrink-0 ${isDark ? 'text-cyan-400/90' : 'text-cyan-700'}`}>
                  Auto-expanded
                </span>
              ) : (
                <button
                  type="button"
                  onClick={toggleExpandAllVisible}
                  className={`font-semibold transition-colors flex items-center gap-1 hover:underline min-h-[26px] shrink-0 cursor-pointer ${
                    isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                  }`}
                >
                  <ChevronsUpDown className="w-3 h-3" />
                  <span>{allVisibleExpanded ? 'Collapse All' : 'Expand All'}</span>
                </button>
              )
            )}
          </div>

          {/* Chapters & Concepts Accordion List */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 flex flex-col gap-2 custom-scrollbar">
            {filteredData.length === 0 ? (
              <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${
                    isDark ? 'bg-[#14141E] border-white/[0.08] text-zinc-500' : 'bg-slate-100 border-slate-200 text-slate-400'
                  }`}
                >
                  <Filter className="w-5 h-5" />
                </div>
                <div>
                  <p className={`text-xs font-bold ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                    {activeFilter === 'saved'
                      ? 'No bookmarked experiments yet'
                      : activeFilter === 'completed'
                      ? 'No completed experiments yet'
                      : 'No matching topics found'}
                  </p>
                  <p className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
                    {activeFilter === 'saved'
                      ? 'Bookmark any concept to save it here.'
                      : activeFilter === 'completed'
                      ? 'Explore simulations and solve problems to track progress.'
                      : 'Try clearing search or resetting filters.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/30'
                      : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                  }`}
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredData.map(({ chapter, concepts }) => {
                // Auto-expand matching chapters during active text search or saved/completed filter
                const forceOpenByFilter = Boolean(searchQuery.trim()) || activeFilter !== 'all';
                const isExpanded = forceOpenByFilter || (expandedChapters[chapter.id] ?? false);
                const categoryConfig = CATEGORY_CONFIG[chapter.category];
                const hasCurrentConcept = concepts.some((c) => c.id === currentConcept.id);

                return (
                  <div
                    key={chapter.id}
                    className={`rounded-2xl border transition-[background-color,border-color,box-shadow] duration-200 overflow-hidden shrink-0 ${
                      hasCurrentConcept
                        ? isDark
                          ? 'bg-[#12121A] border-cyan-500/40 shadow-sm'
                          : 'bg-cyan-50/60 border-cyan-400 shadow-2xs'
                        : isDark
                        ? 'bg-[#121218] border-white/[0.07] hover:border-white/[0.14]'
                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                    }`}
                  >
                    {/* Chapter Accordion Header */}
                    <div
                      className={`w-full px-2.5 py-2 text-left flex items-center justify-between gap-2 transition-colors min-h-[42px] shrink-0 ${
                        isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleChapter(chapter.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
                        aria-expanded={isExpanded}
                      >
                        <div className="shrink-0">{categoryConfig?.icon}</div>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-xs font-bold group-hover:text-cyan-500 transition-colors ${
                              isDark ? 'text-zinc-100' : 'text-slate-900'
                            }`}
                          >
                            {chapter.name}
                          </span>
                          <span className={`text-[10px] block truncate ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                            {categoryConfig?.label} • {concepts.length} {concepts.length === 1 ? 'Topic' : 'Topics'}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            try {
                              const res = generateChapterPdf(chapter.id);
                              setPdfNotice({ type: 'success', text: `Downloaded ${res.fileName}` });
                              scheduleTimeout(() => setPdfNotice(null), 3500);
                            } catch (err: any) {
                              console.error(err);
                              setPdfNotice({
                                type: 'error',
                                text: err?.message || `Failed to export ${chapter.name} PDF`,
                              });
                              scheduleTimeout(() => setPdfNotice(null), 4500);
                            }
                          }}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isDark
                              ? 'bg-white/[0.04] hover:bg-cyan-500/20 text-zinc-400 hover:text-cyan-300 border-white/[0.06]'
                              : 'bg-slate-100 hover:bg-cyan-100 text-slate-600 hover:text-cyan-800 border-slate-200'
                          }`}
                          title={`Download ${chapter.name} PDF formula sheet`}
                          aria-label={`Download ${chapter.name} PDF`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleChapter(chapter.id)}
                          aria-label={isExpanded ? `Collapse ${chapter.name}` : `Expand ${chapter.name}`}
                          className={`p-1 rounded-md transition-colors cursor-pointer ${
                            isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Concepts List inside Chapter */}
                    {isExpanded && (
                      <div
                        className={`p-1.5 flex flex-col gap-1 border-t ${
                          isDark ? 'bg-[#09090E]/90 border-white/[0.05]' : 'bg-slate-50/80 border-slate-200'
                        }`}
                      >
                        {concepts.map((concept) => {
                          const isSelected = concept.id === currentConcept.id;
                          const isFav = favorites.includes(concept.id);
                          const isDone = completedConcepts.includes(concept.id);

                          return (
                            <button
                              type="button"
                              key={`side-${chapter.id}-${concept.id}`}
                              onClick={() => {
                                onSelectConcept(concept);
                                if (currentView !== 'lab') {
                                  onSetView?.('lab');
                                }
                                scheduleTimeout(() => {
                                  safeScrollToId('section-top', 'start');
                                }, 50);
                                if (isMobile) {
                                  onToggleOpen();
                                }
                              }}
                              className={`w-full px-2.5 py-2 rounded-xl text-left text-xs transition-colors flex items-center justify-between gap-2 min-h-[40px] shrink-0 cursor-pointer border ${
                                isSelected
                                  ? isDark
                                    ? 'bg-gradient-to-r from-cyan-500/20 to-blue-600/15 border-cyan-500/50 text-cyan-100 shadow-xs font-semibold'
                                    : 'bg-cyan-100 border-cyan-400 text-cyan-950 font-semibold shadow-2xs'
                                  : isDark
                                  ? 'bg-[#15151F]/70 hover:bg-[#1C1C28] border-white/[0.04] hover:border-white/[0.12] text-zinc-300 hover:text-white'
                                  : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isSelected
                                      ? 'bg-cyan-400'
                                      : isDark
                                      ? 'bg-zinc-600'
                                      : 'bg-slate-300'
                                  }`}
                                />

                                <div className="min-w-0 flex-1">
                                  <span
                                    className={`block truncate leading-snug text-xs ${
                                      isSelected
                                        ? isDark
                                          ? 'font-bold text-cyan-200'
                                          : 'font-bold text-cyan-900'
                                        : isDark
                                        ? 'font-medium text-zinc-200'
                                        : 'font-medium text-slate-800'
                                    }`}
                                  >
                                    {concept.title}
                                  </span>
                                  <span
                                    className={`block text-[10px] truncate ${
                                      isDark ? 'text-zinc-400' : 'text-slate-500'
                                    }`}
                                  >
                                    {concept.topic}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {isFav && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />}
                                {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 4. Compact 2-Row Sticky Footer: View Switcher + Theme & Founder Strip */}
      <div
        className={`p-2.5 border-t shrink-0 flex flex-col gap-2 ${
          isDark ? 'border-white/[0.08] bg-[#0E0E14]' : 'border-slate-200 bg-slate-100'
        }`}
      >
        {/* Row 1: Workspace Quick Switcher + Analytics */}
        <div className="flex items-center gap-1.5">
          <div
            className={`flex-1 grid grid-cols-3 gap-1 p-0.5 rounded-xl border ${
              isDark ? 'bg-[#14141E] border-white/[0.06]' : 'bg-white border-slate-200'
            }`}
          >
            {[
              { id: 'home' as const, label: 'Home', icon: <Home className="w-3 h-3" /> },
              { id: 'lab' as const, label: '3D Lab', icon: <Atom className="w-3 h-3" /> },
              { id: 'arena' as const, label: 'Arena', icon: <HelpCircle className="w-3 h-3" /> },
            ].map((v) => {
              const isCurr = currentView === v.id;
              return (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => {
                    onSetView?.(v.id);
                    if (isMobile) onToggleOpen();
                  }}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 min-h-[30px] cursor-pointer ${
                    isCurr
                      ? isCyberpunk
                        ? 'bg-cyan-500 text-slate-950 font-black'
                        : isDark
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'bg-cyan-100 text-cyan-900 border border-cyan-300'
                      : isDark
                      ? 'text-zinc-400 hover:text-zinc-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {v.icon}
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          {onOpenAnalytics && (
            <button
              type="button"
              onClick={() => {
                onOpenAnalytics();
                if (isMobile) onToggleOpen();
              }}
              title="Open JEE Weightage & Analytics Hub"
              aria-label="Open JEE Weightage & Analytics Hub"
              className={`p-2 rounded-xl border transition-colors shrink-0 min-h-[34px] min-w-[34px] flex items-center justify-center cursor-pointer ${
                isDark
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Row 2: Compact Theme Toggle + Founder Attribution Trigger */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            className={`flex-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-1.5 transition-colors min-h-[34px] cursor-pointer ${
              isCyberpunk
                ? 'bg-[#060D20] text-cyan-300 border-cyan-500/40'
                : isDark
                ? 'bg-[#15151F] hover:bg-[#1E1E2C] text-zinc-300 border-white/[0.06]'
                : 'bg-white hover:bg-slate-200 text-slate-700 border-slate-300'
            }`}
            title="Cycle Theme (Cyberpunk, Dark, Light)"
          >
            <span className="flex items-center gap-1.5 truncate">
              {isCyberpunk ? (
                <Zap className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              ) : isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              )}
              <span className="truncate font-bold">
                {isCyberpunk ? 'Cyberpunk' : isDark ? 'Dark Mode' : 'Light Mode'}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentView !== 'home' && onSetView) {
                onSetView('home');
              }
              scheduleTimeout(() => {
                safeScrollToId('home-founder-section', 'start');
              }, 100);
              if (isMobile) {
                onToggleOpen();
              }
            }}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-colors min-h-[34px] shrink-0 cursor-pointer ${
              isCyberpunk
                ? 'bg-cyan-950/60 hover:bg-cyan-900/70 text-cyan-200 border-cyan-500/40'
                : isDark
                ? 'bg-[#15151F] hover:bg-[#1E1E2C] text-cyan-300 border-cyan-500/25'
                : 'bg-white hover:bg-cyan-50 text-cyan-800 border-cyan-300'
            }`}
            title="View Founder's Mission & Architecture"
          >
            <span className="w-4 h-4 rounded-md bg-gradient-to-tr from-cyan-400 to-indigo-600 text-slate-950 font-black text-[9px] flex items-center justify-center shrink-0">
              SJ
            </span>
            <span>Sanjay.J</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Drawer (Visible on screens < lg when isOpen) */}
      <AnimatePresence>
        {isOpen && (
          <div className="lg:hidden fixed inset-0 z-[70] flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onToggleOpen}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`relative z-10 w-80 max-w-[85vw] h-full flex flex-col backdrop-blur-md border-r shadow-2xl select-none ${
                isCyberpunk
                  ? 'bg-[#060D20]/98 border-cyan-500/30 text-zinc-100'
                  : isDark
                  ? 'bg-[#0A0A10]/98 border-white/[0.1] text-zinc-100'
                  : 'bg-slate-50/98 border-slate-200 text-slate-900'
              }`}
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop Docked Sidebar */}
      <aside
        aria-hidden={!isOpen}
        className={`hidden lg:flex relative inset-y-0 left-0 z-10 h-full max-h-none flex-col backdrop-blur-md border-r transition-[width,opacity] duration-300 ease-in-out shrink-0 select-none overflow-hidden ${
          isCyberpunk
            ? 'bg-[#060D20]/95 border-cyan-500/20 text-zinc-100'
            : isDark
            ? 'bg-[#0A0A10]/95 border-white/[0.08] text-zinc-100'
            : 'bg-slate-50/95 border-slate-200 text-slate-900'
        } ${
          isOpen
            ? 'w-80 opacity-100 pointer-events-auto'
            : 'w-0 max-w-0 opacity-0 pointer-events-none border-r-0'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>
    </>
  );
};

export const Sidebar = React.memo(SidebarComponent);
