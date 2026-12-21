import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PhysicsConcept } from '../../types';
import {
  CHAPTERS,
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
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Atom,
  Zap,
  Magnet,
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

type BranchId =
  | 'mechanics'
  | 'electrostatics'
  | 'magnetism'
  | 'optics'
  | 'waves-oscillations'
  | 'thermal'
  | 'modern'
  | 'experimental';

interface BranchMeta {
  id: BranchId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  accentTextDark: string;
  accentTextLight: string;
  activeBgDark: string;
  activeBgLight: string;
  activeBorderDark: string;
  activeBorderLight: string;
}

const BRANCH_LIST: BranchMeta[] = [
  {
    id: 'mechanics',
    label: 'Mechanics & Fluids',
    shortLabel: 'Mechanics',
    icon: <Atom className="w-3.5 h-3.5 text-cyan-500 shrink-0" />,
    accentTextDark: 'text-cyan-300',
    accentTextLight: 'text-cyan-800',
    activeBgDark: 'bg-cyan-500/12',
    activeBgLight: 'bg-cyan-50',
    activeBorderDark: 'border-cyan-500/35',
    activeBorderLight: 'border-cyan-300',
  },
  {
    id: 'electrostatics',
    label: 'Electrostatics & Circuits',
    shortLabel: 'Electrostatics',
    icon: <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
    accentTextDark: 'text-amber-300',
    accentTextLight: 'text-amber-800',
    activeBgDark: 'bg-amber-500/12',
    activeBgLight: 'bg-amber-50',
    activeBorderDark: 'border-amber-500/35',
    activeBorderLight: 'border-amber-300',
  },
  {
    id: 'magnetism',
    label: 'Magnetism & EMI / AC',
    shortLabel: 'Magnetism',
    icon: <Magnet className="w-3.5 h-3.5 text-indigo-400 shrink-0" />,
    accentTextDark: 'text-indigo-300',
    accentTextLight: 'text-indigo-800',
    activeBgDark: 'bg-indigo-500/12',
    activeBgLight: 'bg-indigo-50',
    activeBorderDark: 'border-indigo-500/35',
    activeBorderLight: 'border-indigo-300',
  },
  {
    id: 'optics',
    label: 'Ray & Wave Optics',
    shortLabel: 'Optics',
    icon: <Eye className="w-3.5 h-3.5 text-purple-400 shrink-0" />,
    accentTextDark: 'text-purple-300',
    accentTextLight: 'text-purple-800',
    activeBgDark: 'bg-purple-500/12',
    activeBgLight: 'bg-purple-50',
    activeBorderDark: 'border-purple-500/35',
    activeBorderLight: 'border-purple-300',
  },
  {
    id: 'waves-oscillations',
    label: 'Waves & Oscillations',
    shortLabel: 'Waves & SHM',
    icon: <Activity className="w-3.5 h-3.5 text-emerald-500 shrink-0" />,
    accentTextDark: 'text-emerald-300',
    accentTextLight: 'text-emerald-800',
    activeBgDark: 'bg-emerald-500/12',
    activeBgLight: 'bg-emerald-50',
    activeBorderDark: 'border-emerald-500/35',
    activeBorderLight: 'border-emerald-300',
  },
  {
    id: 'thermal',
    label: 'Thermal & Radiation',
    shortLabel: 'Thermal',
    icon: <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />,
    accentTextDark: 'text-orange-300',
    accentTextLight: 'text-orange-800',
    activeBgDark: 'bg-orange-500/12',
    activeBgLight: 'bg-orange-50',
    activeBorderDark: 'border-orange-500/35',
    activeBorderLight: 'border-orange-300',
  },
  {
    id: 'modern',
    label: 'Modern & Nuclear Physics',
    shortLabel: 'Modern Physics',
    icon: <Sun className="w-3.5 h-3.5 text-rose-500 shrink-0" />,
    accentTextDark: 'text-rose-300',
    accentTextLight: 'text-rose-800',
    activeBgDark: 'bg-rose-500/12',
    activeBgLight: 'bg-rose-50',
    activeBorderDark: 'border-rose-500/35',
    activeBorderLight: 'border-rose-300',
  },
  {
    id: 'experimental',
    label: 'Experimental Instruments',
    shortLabel: 'Experimental',
    icon: <Ruler className="w-3.5 h-3.5 text-sky-500 shrink-0" />,
    accentTextDark: 'text-sky-300',
    accentTextLight: 'text-sky-800',
    activeBgDark: 'bg-sky-500/12',
    activeBgLight: 'bg-sky-50',
    activeBorderDark: 'border-sky-500/35',
    activeBorderLight: 'border-sky-300',
  },
];

const ELECTROSTATICS_CHAPTER_IDS = new Set<string>([
  'electrostatics',
  'capacitance',
  'current-electricity',
]);

const MAGNETISM_CHAPTER_IDS = new Set<string>([
  'magnetism',
  'magnetism-matter',
  'emi-ac',
  'emi',
  'alternating-current',
  'em-waves',
]);

function getChapterBranchId(chapter: (typeof CHAPTERS)[number]): BranchId {
  if (ELECTROSTATICS_CHAPTER_IDS.has(chapter.id)) return 'electrostatics';
  if (MAGNETISM_CHAPTER_IDS.has(chapter.id)) return 'magnetism';
  if (
    chapter.category === 'mechanics' ||
    chapter.category === 'optics' ||
    chapter.category === 'waves-oscillations' ||
    chapter.category === 'thermal' ||
    chapter.category === 'modern' ||
    chapter.category === 'experimental'
  ) {
    return chapter.category;
  }
  return 'mechanics';
}

// Only chapters with at least 1 interactive simulation are navigable in the sidebar tree
const POPULATED_CHAPTERS = CHAPTERS.filter((ch) =>
  ALL_CONCEPTS.some((c) => c.chapterId === ch.id)
);

const POPULATED_BRANCHES = BRANCH_LIST.filter((branch) =>
  POPULATED_CHAPTERS.some((ch) => getChapterBranchId(ch) === branch.id)
);

// Chapters excluded from JEE Advanced theory syllabus (EM Waves IS in JEE Advanced 2026; Semiconductors & Logic Gates are not)
const JEE_MAIN_ONLY_CHAPTER_IDS = new Set<string>(['semiconductors']);

function chapterMatchesCurriculum(chapterId: string, curriculum: SyllabusCurriculum | 'all'): boolean {
  if (curriculum === 'all') return true;
  if (curriculum === 'cbse_11') return isClass11Chapter(chapterId);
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
  const [selectedBranch, setSelectedBranch] = useState<BranchId | 'all'>('all');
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

  // Track expanded state for segregated Physics Branches (default: only active concept's branch expanded)
  const activeConceptBranchId = useMemo<BranchId>(() => {
    const activeChapter = POPULATED_CHAPTERS.find((ch) => ch.id === currentConcept?.chapterId);
    return activeChapter ? getChapterBranchId(activeChapter) : 'mechanics';
  }, [currentConcept?.chapterId]);

  const [expandedBranches, setExpandedBranches] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    POPULATED_BRANCHES.forEach((b) => {
      init[b.id] = b.id === activeConceptBranchId;
    });
    return init;
  });

  // Track expanded state for individual chapters (default: only active concept's chapter expanded)
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    POPULATED_CHAPTERS.forEach((ch) => {
      init[ch.id] = ch.id === currentConcept?.chapterId;
    });
    return init;
  });

  // Auto-open active branch & chapter whenever currentConcept changes
  useEffect(() => {
    if (currentConcept?.chapterId) {
      setExpandedBranches((prev) => ({
        ...prev,
        [activeConceptBranchId]: true,
      }));
      setExpandedChapters((prev) => ({
        ...prev,
        [currentConcept.chapterId]: true,
      }));
    }
  }, [currentConcept?.chapterId, activeConceptBranchId]);

  const toggleBranch = (branchId: BranchId) => {
    setExpandedBranches((prev) => ({
      ...prev,
      [branchId]: !prev[branchId],
    }));
  };

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  const totalBranchCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    POPULATED_BRANCHES.forEach((b) => {
      counts[b.id] = 0;
    });
    POPULATED_CHAPTERS.forEach((ch) => {
      if (!chapterMatchesCurriculum(ch.id, selectedCurriculum)) return;
      if (selectedClass === 'class-11' && !isClass11Chapter(ch.id)) return;
      if (selectedClass === 'class-12' && !isClass12Chapter(ch.id)) return;
      const bId = getChapterBranchId(ch);
      counts.all += 1;
      counts[bId] = (counts[bId] || 0) + 1;
    });
    return counts;
  }, [selectedCurriculum, selectedClass]);

  const handleToggleBranchFilter = (branchId: BranchId | 'all') => {
    if (selectedBranch === branchId) {
      setSelectedBranch('all');
      return;
    }
    setSelectedBranch(branchId);
    if (branchId !== 'all') {
      setExpandedBranches((prev) => ({ ...prev, [branchId]: true }));
      if (selectedClass !== 'all') {
        const chaptersInClass = POPULATED_CHAPTERS.filter((ch) => {
          if (getChapterBranchId(ch) !== branchId) return false;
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

    if (nextClass === 'class-11' && selectedCurriculum === 'cbse_12') {
      setSelectedCurriculum('all');
    } else if (nextClass === 'class-12' && selectedCurriculum === 'cbse_11') {
      setSelectedCurriculum('all');
    }

    if (selectedBranch !== 'all' && nextClass !== 'all') {
      const chaptersInBranch = POPULATED_CHAPTERS.filter((ch) => {
        if (getChapterBranchId(ch) !== selectedBranch) return false;
        return nextClass === 'class-11' ? isClass11Chapter(ch.id) : isClass12Chapter(ch.id);
      });
      if (chaptersInBranch.length === 0) {
        setSelectedBranch('all');
      }
    }
  };

  const handleToggleCurriculum = (curId: SyllabusCurriculum | 'all') => {
    const nextCur = selectedCurriculum === curId && curId !== 'all' ? 'all' : curId;
    setSelectedCurriculum(nextCur);

    if (nextCur === 'cbse_11') {
      setSelectedClass('class-11');
      if (selectedBranch !== 'all') {
        const hasC11InBranch = POPULATED_CHAPTERS.some(
          (ch) => getChapterBranchId(ch) === selectedBranch && isClass11Chapter(ch.id)
        );
        if (!hasC11InBranch) {
          setSelectedBranch('all');
        }
      }
    } else if (nextCur === 'cbse_12') {
      setSelectedClass('class-12');
      if (selectedBranch !== 'all') {
        const hasC12InBranch = POPULATED_CHAPTERS.some(
          (ch) => getChapterBranchId(ch) === selectedBranch && isClass12Chapter(ch.id)
        );
        if (!hasC12InBranch) {
          setSelectedBranch('all');
        }
      }
    }
  };

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setSelectedBranch('all');
    setSelectedClass('all');
    setSelectedCurriculum('all');
    setActiveFilter('all');
  };

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCurriculum !== 'all') count += 1;
    if (selectedClass !== 'all') count += 1;
    if (selectedBranch !== 'all') count += 1;
    return count;
  }, [selectedCurriculum, selectedClass, selectedBranch]);

  const hasAnyFilter =
    Boolean(searchQuery.trim()) || activeFilter !== 'all' || activeAdvancedFilterCount > 0;

  // Close mobile drawer when Escape is pressed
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

  // Filter chapters & concepts, grouped cleanly by segregated Physics branches
  const groupedBranches = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return POPULATED_BRANCHES.map((branch) => {
      if (selectedBranch !== 'all' && branch.id !== selectedBranch) {
        return null;
      }

      const branchChapters = POPULATED_CHAPTERS.map((chapter) => {
        if (getChapterBranchId(chapter) !== branch.id) return null;
        if (!chapterMatchesCurriculum(chapter.id, selectedCurriculum)) return null;
        if (selectedClass === 'class-11' && !isClass11Chapter(chapter.id)) return null;
        if (selectedClass === 'class-12' && !isClass12Chapter(chapter.id)) return null;

        const chapterConcepts = ALL_CONCEPTS.filter((c) => {
          if (c.chapterId !== chapter.id) return false;
          if (activeFilter === 'saved' && !favorites.includes(c.id)) return false;
          if (activeFilter === 'completed' && !completedConcepts.includes(c.id)) return false;

          if (query) {
            const matchBranch =
              branch.label.toLowerCase().includes(query) ||
              branch.shortLabel.toLowerCase().includes(query);
            const matchTitle = c.title.toLowerCase().includes(query);
            const matchTopic = c.topic.toLowerCase().includes(query);
            const matchSubtitle = (c.subtitle || '').toLowerCase().includes(query);
            const matchChapter = chapter.name.toLowerCase().includes(query);
            const matchFormula = (c.formulas || []).some((f) => f.name.toLowerCase().includes(query));
            return matchBranch || matchTitle || matchTopic || matchSubtitle || matchChapter || matchFormula;
          }

          return true;
        });

        if (chapterConcepts.length === 0) return null;
        return { chapter, concepts: chapterConcepts };
      }).filter(Boolean) as { chapter: (typeof CHAPTERS)[number]; concepts: PhysicsConcept[] }[];

      if (branchChapters.length === 0) return null;

      const conceptCount = branchChapters.reduce((sum, item) => sum + item.concepts.length, 0);
      return {
        branch,
        chapters: branchChapters,
        conceptCount,
      };
    }).filter(Boolean) as {
      branch: BranchMeta;
      chapters: { chapter: (typeof CHAPTERS)[number]; concepts: PhysicsConcept[] }[];
      conceptCount: number;
    }[];
  }, [searchQuery, selectedBranch, selectedCurriculum, selectedClass, activeFilter, favorites, completedConcepts]);

  const allBranchesExpanded = useMemo(() => {
    if (groupedBranches.length === 0) return false;
    return groupedBranches.every(({ branch }) => Boolean(expandedBranches[branch.id]));
  }, [groupedBranches, expandedBranches]);

  const toggleExpandAllBranches = () => {
    const nextVal = !allBranchesExpanded;
    setExpandedBranches((prev) => {
      const next = { ...prev };
      groupedBranches.forEach(({ branch }) => {
        next[branch.id] = nextVal;
      });
      return next;
    });
    if (!nextVal) {
      setExpandedChapters((prev) => {
        const next = { ...prev };
        groupedBranches.forEach(({ chapters }) => {
          chapters.forEach(({ chapter }) => {
            next[chapter.id] = false;
          });
        });
        return next;
      });
    }
  };

  const sidebarClassCounts = useMemo(() => {
    let c11 = 0;
    let c12 = 0;
    POPULATED_CHAPTERS.forEach((ch) => {
      if (selectedBranch !== 'all' && getChapterBranchId(ch) !== selectedBranch) return;
      if (!chapterMatchesCurriculum(ch.id, selectedCurriculum)) return;
      if (isClass11Chapter(ch.id)) c11++;
      if (isClass12Chapter(ch.id)) c12++;
    });
    return {
      all: c11 + c12,
      class11: c11,
      class12: c12,
    };
  }, [selectedBranch, selectedCurriculum]);

  const totalMatchingChapters = useMemo(
    () => groupedBranches.reduce((acc, g) => acc + g.chapters.length, 0),
    [groupedBranches]
  );

  const totalMatchingConcepts = useMemo(
    () => groupedBranches.reduce((acc, g) => acc + g.conceptCount, 0),
    [groupedBranches]
  );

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
        return <Compass className="w-3.5 h-3.5 text-purple-500" />;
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
        className={`w-full ${compact ? 'px-2.5 py-1.5 min-h-[34px]' : 'px-2.5 py-2 min-h-[38px]'} rounded-lg text-left transition-colors flex items-center justify-between gap-2 group shrink-0 cursor-pointer ${
          isActive
            ? isCyberpunk
              ? 'bg-cyan-500/15 text-cyan-200'
              : isDark
              ? 'bg-cyan-500/15 text-cyan-200'
              : 'bg-cyan-50 text-cyan-900'
            : isDark
            ? 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="shrink-0">{renderSectionIcon(section.iconType)}</span>
          <span className="text-xs font-medium truncate">{section.title}</span>
        </div>
        <ArrowRight
          className={`w-3 h-3 shrink-0 transition-opacity ${
            isActive ? 'text-cyan-400 opacity-100' : 'text-zinc-400 opacity-0 group-hover:opacity-100'
          }`}
        />
      </button>
    );
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <div
      className={`flex flex-col h-full ${isMobile ? 'w-full pt-[env(safe-area-inset-top,0px)]' : 'w-[268px] shrink-0'} overflow-hidden`}
    >
      {/* 1. Compact Header */}
      <div
        className={`px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
          isDark ? 'border-white/[0.07] bg-[#0B0B12]' : 'border-slate-200 bg-slate-100/80'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Compass className={`w-4 h-4 shrink-0 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
          <div className="flex items-baseline gap-1.5 min-w-0">
            <h3 className={`text-xs font-bold truncate ${isDark ? 'text-zinc-100' : 'text-slate-900'}`}>
              Physics Branches
            </h3>
            <span className={`text-[11px] font-mono tabular-nums shrink-0 ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
              {POPULATED_BRANCHES.length} · {ALL_CONCEPTS.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          title={isMobile ? 'Close Sidebar' : 'Collapse Sidebar'}
          aria-label={isMobile ? 'Close Sidebar' : 'Collapse Sidebar'}
          className={`p-1.5 rounded-lg transition-colors shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer ${
            isDark
              ? 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
          }`}
        >
          {isMobile ? <X className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Inline PDF Download Feedback Banner */}
      {pdfNotice && (
        <div
          className={`mx-2.5 mt-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-2 shrink-0 ${
            pdfNotice.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-200'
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

      {/* 2. Slim Segmented Switch: Branches vs Page Jump */}
      <div
        className={`px-2.5 py-2 border-b shrink-0 ${
          isDark ? 'border-white/[0.06] bg-[#0A0A10]' : 'border-slate-200 bg-slate-50'
        }`}
      >
        <div
          className={`grid grid-cols-2 gap-1 p-0.5 rounded-lg border ${
            isDark ? 'bg-[#12121A] border-white/[0.06]' : 'bg-slate-200/70 border-slate-200'
          }`}
          role="tablist"
          aria-label="Sidebar Navigation Mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={navMode === 'syllabus'}
            onClick={() => setNavMode('syllabus')}
            className={`py-1 px-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 min-h-[32px] cursor-pointer whitespace-nowrap ${
              navMode === 'syllabus'
                ? isCyberpunk
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : isDark
                  ? 'bg-white/[0.1] text-white'
                  : 'bg-white text-slate-900 shadow-2xs'
                : isDark
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Branches</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={navMode === 'sections'}
            onClick={() => setNavMode('sections')}
            className={`py-1 px-2 rounded-md text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 min-h-[32px] cursor-pointer whitespace-nowrap ${
              navMode === 'sections'
                ? isCyberpunk
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : isDark
                  ? 'bg-white/[0.1] text-white'
                  : 'bg-white text-slate-900 shadow-2xs'
                : isDark
                ? 'text-zinc-400 hover:text-zinc-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>Page Jump</span>
          </button>
        </div>
      </div>

      {/* 3. Main Body */}
      {navMode === 'sections' ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 flex flex-col gap-1 custom-scrollbar">
          <div
            className={`px-2 py-1 text-[11px] font-medium flex items-center justify-between shrink-0 ${
              isDark ? 'text-zinc-400' : 'text-slate-500'
            }`}
          >
            <span className="truncate">
              {currentView === 'home'
                ? 'Home Sections'
                : currentView === 'arena'
                ? 'Questions Arena'
                : currentConcept.title}
            </span>
            <span className="font-mono tabular-nums shrink-0">
              {currentView === 'home' ? primaryHomeSections.length : currentSections.length}
            </span>
          </div>

          {currentView === 'home' ? (
            <>
              <div className="flex flex-col gap-0.5">
                {primaryHomeSections.map((section) => renderSectionButton(section, isMobile))}
              </div>

              {unitHomeSections.length > 0 && (
                <div className={`mt-2 pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200'}`}>
                  <button
                    type="button"
                    aria-expanded={isHomeUnitsExpanded}
                    onClick={() => setIsHomeUnitsExpanded((p) => !p)}
                    className={`w-full px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-300 hover:bg-white/[0.04]' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5 text-cyan-500" />
                      <span>All Units ({unitHomeSections.length})</span>
                    </span>
                    {isHomeUnitsExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                  </button>
                  {isHomeUnitsExpanded && (
                    <div className="mt-1 pl-2 flex flex-col gap-0.5">
                      {unitHomeSections.map((section) => renderSectionButton(section, isMobile, true))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-0.5">
              {currentSections.map((section) => renderSectionButton(section, isMobile))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Compact Search + Filter Bar */}
          <div
            className={`px-2.5 py-2 border-b shrink-0 flex flex-col gap-1.5 ${
              isDark ? 'border-white/[0.06] bg-[#0B0B10]' : 'border-slate-200 bg-slate-50/80'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <div className="relative flex items-center flex-1 min-w-0">
                <Search className="absolute left-2.5 w-3.5 h-3.5 text-zinc-400 pointer-events-none shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search branch or topic..."
                  aria-label="Search syllabus topics"
                  className={`w-full pl-8 pr-7 py-1 rounded-lg border text-base sm:text-xs transition-colors focus:outline-none focus:ring-1 min-h-[38px] sm:min-h-[32px] ${
                    isDark
                      ? 'bg-[#14141E] border-white/[0.08] text-zinc-200 placeholder-zinc-500 focus:border-cyan-500 focus:ring-cyan-500/30'
                      : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-cyan-500/30'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`absolute right-1.5 p-1 rounded ${
                      isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-expanded={isFiltersOpen}
                onClick={() => setIsFiltersOpen((prev) => !prev)}
                className={`px-2 py-1 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1 shrink-0 min-h-[38px] sm:min-h-[32px] cursor-pointer ${
                  isFiltersOpen || activeAdvancedFilterCount > 0
                    ? isDark
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                      : 'bg-cyan-100 text-cyan-900 border-cyan-300'
                    : isDark
                    ? 'bg-[#14141E] text-zinc-300 hover:text-white border-white/[0.08]'
                    : 'bg-white text-slate-700 hover:text-slate-900 border-slate-200'
                }`}
                title="Filter by Curriculum, Class & Branch"
                aria-label="Filter syllabus"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                {activeAdvancedFilterCount > 0 && (
                  <span className="font-mono text-[11px] tabular-nums">{activeAdvancedFilterCount}</span>
                )}
              </button>
            </div>

            {/* Quiet 1-line Filter Tabs: All / Saved / Done */}
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'all' as const, label: 'All', count: ALL_CONCEPTS.length },
                { id: 'saved' as const, label: 'Saved', count: favorites.length },
                { id: 'completed' as const, label: 'Done', count: completedConcepts.length },
              ].map((tab) => {
                const isTabActive = activeFilter === tab.id;
                return (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setActiveFilter(tab.id !== 'all' && activeFilter === tab.id ? 'all' : tab.id)}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap min-h-[30px] sm:min-h-[26px] cursor-pointer ${
                      isTabActive
                        ? isDark
                          ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                          : 'bg-cyan-100 text-cyan-900 font-semibold'
                        : isDark
                        ? 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] opacity-75 tabular-nums">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            {/* Collapsible Filter Drawer */}
            {isFiltersOpen && (
              <div
                className={`pt-2 mt-0.5 border-t space-y-2 animate-fadeIn ${
                  isDark ? 'border-white/[0.06]' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                    Curriculum &amp; Class
                  </span>
                  {hasAnyFilter && (
                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className={`text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                        isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'cbse_11', label: '11th' },
                    { id: 'cbse_12', label: '12th' },
                    { id: 'jee_main', label: 'Main' },
                    { id: 'jee_advanced', label: 'Adv' },
                  ].map((cur) => (
                    <button
                      type="button"
                      key={cur.id}
                      onClick={() => handleToggleCurriculum(cur.id as any)}
                      className={`py-1 rounded text-[11px] font-medium transition-colors min-h-[28px] cursor-pointer ${
                        selectedCurriculum === cur.id
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : isDark
                          ? 'bg-[#151520] text-zinc-400 hover:text-zinc-200'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      {cur.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'all' as const, label: `All (${sidebarClassCounts.all})` },
                    { id: 'class-11' as const, label: `11th (${sidebarClassCounts.class11})` },
                    { id: 'class-12' as const, label: `12th (${sidebarClassCounts.class12})` },
                  ].map((cls) => (
                    <button
                      type="button"
                      key={cls.id}
                      onClick={() => handleToggleClass(cls.id)}
                      className={`py-1 rounded text-[11px] font-medium transition-colors min-h-[28px] cursor-pointer ${
                        selectedClass === cls.id
                          ? isDark
                            ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                            : 'bg-cyan-100 text-cyan-900 font-semibold'
                          : isDark
                          ? 'bg-[#151520] text-zinc-400 hover:text-zinc-200'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      {cls.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <span className={`text-[11px] font-medium block ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                    Quick Branch Focus
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleBranchFilter('all')}
                      className={`px-2 py-1 rounded text-[11px] font-medium flex items-center justify-between cursor-pointer min-h-[28px] ${
                        selectedBranch === 'all'
                          ? isDark
                            ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                            : 'bg-cyan-100 text-cyan-900 font-semibold'
                          : isDark
                          ? 'bg-[#151520] text-zinc-400 hover:text-zinc-200'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      <span className="truncate">All Branches</span>
                      <span className="font-mono text-[10px] tabular-nums opacity-75">{totalBranchCounts.all}</span>
                    </button>
                    {POPULATED_BRANCHES.map((branch) => {
                      const isSel = selectedBranch === branch.id;
                      const cnt = totalBranchCounts[branch.id] || 0;
                      return (
                        <button
                          type="button"
                          key={branch.id}
                          onClick={() => handleToggleBranchFilter(branch.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium flex items-center justify-between gap-1 cursor-pointer min-h-[28px] ${
                            isSel
                              ? isDark
                                ? `${branch.activeBgDark} ${branch.accentTextDark} font-semibold`
                                : `${branch.activeBgLight} ${branch.accentTextLight} font-semibold`
                              : isDark
                              ? 'bg-[#151520] text-zinc-400 hover:text-zinc-200'
                              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
                          }`}
                        >
                          <span className="truncate">{branch.shortLabel}</span>
                          <span className="font-mono text-[10px] tabular-nums opacity-75 shrink-0">{cnt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Slim Summary & Expand/Collapse Bar */}
          <div
            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] shrink-0 ${
              isDark ? 'border-white/[0.04] text-zinc-400' : 'border-slate-200 text-slate-500'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="truncate tabular-nums">
                {groupedBranches.length} Branches · {totalMatchingChapters} Ch · {totalMatchingConcepts}
              </span>
              {hasAnyFilter && !isFiltersOpen && (
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className={`font-medium underline cursor-pointer shrink-0 ${
                    isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                  }`}
                >
                  Reset
                </button>
              )}
            </div>

            {groupedBranches.length > 0 && !searchQuery.trim() && activeFilter === 'all' && (
              <button
                type="button"
                onClick={toggleExpandAllBranches}
                className={`font-medium transition-colors flex items-center gap-1 hover:underline shrink-0 cursor-pointer ${
                  isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                }`}
              >
                <ChevronsUpDown className="w-3 h-3" />
                <span>{allBranchesExpanded ? 'Collapse' : 'Expand'}</span>
              </button>
            )}
          </div>

          {/* Segregated Physics Branches Tree (Branch -> Chapters -> Topics) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 py-2 flex flex-col gap-1 custom-scrollbar">
            {groupedBranches.length === 0 ? (
              <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2.5">
                <Filter className={`w-5 h-5 ${isDark ? 'text-zinc-500' : 'text-slate-400'}`} />
                <p className={`text-xs font-semibold ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                  {activeFilter === 'saved'
                    ? 'No saved topics yet'
                    : activeFilter === 'completed'
                    ? 'No completed topics yet'
                    : 'No matching branches or topics'}
                </p>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/30'
                      : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                  }`}
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              groupedBranches.map(({ branch, chapters, conceptCount }) => {
                const forceBranchOpen =
                  Boolean(searchQuery.trim()) ||
                  activeFilter !== 'all' ||
                  selectedBranch === branch.id;
                const isBranchExpanded = forceBranchOpen || (expandedBranches[branch.id] ?? false);
                const hasActiveInBranch = chapters.some(({ concepts }) =>
                  concepts.some((c) => c.id === currentConcept.id)
                );

                return (
                  <div
                    key={branch.id}
                    className={`rounded-xl border transition-colors overflow-hidden shrink-0 ${
                      hasActiveInBranch
                        ? isDark
                          ? `${branch.activeBgDark} ${branch.activeBorderDark}`
                          : `${branch.activeBgLight} ${branch.activeBorderLight}`
                        : isDark
                        ? 'border-white/[0.06] bg-[#101018]/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    {/* Branch Accordion Header */}
                    <button
                      type="button"
                      onClick={() => toggleBranch(branch.id)}
                      aria-expanded={isBranchExpanded}
                      className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors min-h-[40px] sm:min-h-[38px] cursor-pointer ${
                        isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {branch.icon}
                        <span
                          className={`text-xs font-bold truncate ${
                            hasActiveInBranch
                              ? isDark
                                ? branch.accentTextDark
                                : branch.accentTextLight
                              : isDark
                              ? 'text-zinc-100'
                              : 'text-slate-900'
                          }`}
                        >
                          {branch.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isDark ? 'text-zinc-400' : 'text-slate-500'
                          }`}
                        >
                          {chapters.length}ch · {conceptCount}
                        </span>
                        {isBranchExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                        )}
                      </div>
                    </button>

                    {/* Chapters inside Branch */}
                    {isBranchExpanded && (
                      <div
                        className={`border-t px-1.5 py-1 flex flex-col gap-0.5 ${
                          isDark
                            ? 'border-white/[0.05] bg-[#09090F]/80'
                            : 'border-slate-200/80 bg-slate-50/70'
                        }`}
                      >
                        {chapters.map(({ chapter, concepts }) => {
                          const forceChapterOpen =
                            Boolean(searchQuery.trim()) ||
                            activeFilter !== 'all' ||
                            chapters.length === 1;
                          const isChapterExpanded =
                            forceChapterOpen || (expandedChapters[chapter.id] ?? false);
                          const hasCurrentConcept = concepts.some((c) => c.id === currentConcept.id);

                          return (
                            <div key={chapter.id} className="flex flex-col">
                              <div
                                className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 min-h-[34px] group ${
                                  hasCurrentConcept
                                    ? isDark
                                      ? 'bg-white/[0.05] text-white'
                                      : 'bg-white text-slate-950 shadow-2xs'
                                    : isDark
                                    ? 'hover:bg-white/[0.03] text-zinc-300'
                                    : 'hover:bg-white text-slate-700'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleChapter(chapter.id)}
                                  aria-expanded={isChapterExpanded}
                                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  {isChapterExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                  )}
                                  <span className="text-[11.5px] font-semibold truncate">
                                    {chapter.name}
                                  </span>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <span
                                    className={`text-[10px] font-mono tabular-nums ${
                                      isDark ? 'text-zinc-500' : 'text-slate-400'
                                    }`}
                                  >
                                    {concepts.length}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      try {
                                        const { generateChapterPdf } = await import('../../utils/pdfGenerator');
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
                                    className={`p-1 rounded transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 cursor-pointer ${
                                      isDark
                                        ? 'text-zinc-400 hover:text-cyan-300 hover:bg-cyan-500/15'
                                        : 'text-slate-500 hover:text-cyan-700 hover:bg-cyan-100'
                                    }`}
                                    title={`Download ${chapter.name} PDF`}
                                    aria-label={`Download ${chapter.name} PDF`}
                                  >
                                    <Download className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              {/* Simulation Topics inside Chapter */}
                              {isChapterExpanded && (
                                <div className="pl-5 pr-0.5 py-0.5 flex flex-col gap-0.5">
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
                                        className={`w-full px-2 py-1.5 rounded-lg text-left text-[11.5px] transition-colors flex items-center justify-between gap-1.5 min-h-[34px] sm:min-h-[30px] cursor-pointer ${
                                          isSelected
                                            ? isCyberpunk
                                              ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                                              : isDark
                                              ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                                              : 'bg-cyan-100 text-cyan-900 font-semibold'
                                            : isDark
                                            ? 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                                            : 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/60'
                                        }`}
                                        title={concept.title}
                                      >
                                        <span className="truncate flex-1">{concept.title}</span>
                                        {(isFav || isDone) && (
                                          <span className="flex items-center gap-1 shrink-0">
                                            {isFav && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
                                            {isDone && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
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

      {/* 4. Ultra-Clean Slim Footer */}
      <div
        className={`px-2.5 py-2 border-t shrink-0 flex flex-col gap-1.5 ${
          isMobile ? 'pb-[max(0.65rem,env(safe-area-inset-bottom,0px))]' : ''
        } ${isDark ? 'border-white/[0.07] bg-[#0B0B12]' : 'border-slate-200 bg-slate-100/80'}`}
      >
        <div className="flex items-center gap-1">
          <div
            className={`flex-1 grid grid-cols-3 gap-0.5 p-0.5 rounded-lg border ${
              isDark ? 'bg-[#12121A] border-white/[0.06]' : 'bg-white border-slate-200'
            }`}
          >
            {[
              { id: 'home' as const, label: 'Home', icon: <Home className="w-3 h-3" /> },
              { id: 'lab' as const, label: 'Lab', icon: <Atom className="w-3 h-3" /> },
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
                  className={`py-1 px-1 rounded-md text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 min-h-[28px] cursor-pointer ${
                    isCurr
                      ? isCyberpunk
                        ? 'bg-cyan-500 text-slate-950 font-bold'
                        : isDark
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'bg-cyan-100 text-cyan-900'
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
              title="Open JEE Weightage Analytics"
              aria-label="Open JEE Weightage Analytics"
              className={`p-1.5 rounded-lg border transition-colors shrink-0 min-h-[30px] min-w-[30px] flex items-center justify-center cursor-pointer ${
                isDark
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            className={`flex-1 px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-colors min-h-[30px] cursor-pointer ${
              isCyberpunk
                ? 'bg-[#071024] text-cyan-300 border-cyan-500/30'
                : isDark
                ? 'bg-[#14141E] hover:bg-[#1C1C2A] text-zinc-300 border-white/[0.06]'
                : 'bg-white hover:bg-slate-200/60 text-slate-700 border-slate-200'
            }`}
            title="Switch Theme"
          >
            {isCyberpunk ? (
              <Zap className="w-3 h-3 text-cyan-400 shrink-0" />
            ) : isDark ? (
              <Sun className="w-3 h-3 text-amber-400 shrink-0" />
            ) : (
              <Moon className="w-3 h-3 text-indigo-600 shrink-0" />
            )}
            <span className="truncate">
              {isCyberpunk ? 'Cyberpunk' : isDark ? 'Dark' : 'Light'}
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
            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors min-h-[30px] shrink-0 cursor-pointer ${
              isDark
                ? 'bg-[#14141E] hover:bg-[#1C1C2A] text-cyan-300 border-white/[0.08]'
                : 'bg-white hover:bg-cyan-50 text-cyan-800 border-slate-200'
            }`}
            title="About Founder & Architecture"
          >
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
          <div className="lg:hidden fixed inset-0 z-40 flex">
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
              className={`relative z-10 w-[276px] max-w-[82vw] h-full flex flex-col backdrop-blur-md border-r shadow-2xl select-none ${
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
            ? 'w-[268px] opacity-100 pointer-events-auto'
            : 'w-0 max-w-0 opacity-0 pointer-events-none border-r-0'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>
    </>
  );
};

export const Sidebar = React.memo(SidebarComponent);
