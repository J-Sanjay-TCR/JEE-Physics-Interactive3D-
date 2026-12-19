import React, { useState, useMemo, useEffect, useRef, Suspense } from 'react';
import { PhysicsConcept } from '../../types';
import { ALL_CONCEPTS, CHAPTERS, CATEGORIES } from '../../data/allConcepts';
import {
  JEE_SYLLABUS_DIRECTORY,
  JeeChapterSyllabusItem,
  SyllabusCurriculum,
  ChapterSubtopicItem,
} from '../../data/jeeSyllabusDirectory';
import { useTheme } from '../../context/ThemeContext';
import { Latex } from './Latex';
import { copyToClipboard } from '../../utils/clipboard';

const LazyChapterPdfSection = React.lazy(() =>
  import('./ChapterPdfSection').then((m) => ({ default: m.ChapterPdfSection }))
);
const LazyJeeQuestionsArena = React.lazy(() =>
  import('../arena/JeeQuestionsArena').then((m) => ({ default: m.JeeQuestionsArena }))
);
import {
  Atom,
  Sparkles,
  ArrowRight,
  Compass,
  Zap,
  BookOpen,
  Sliders,
  Award,
  Layers,
  CheckCircle2,
  Bookmark,
  Play,
  RotateCcw,
  TrendingUp,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Activity,
  Bot,
  Flame,
  HelpCircle,
  Download,
  FileText,
  Printer,
  Sun,
  Moon,
  Eye,
  Ruler,
  Quote,
  Cpu,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  Code,
  Terminal,
  Search,
  GraduationCap,
  FileCheck2,
} from 'lucide-react';

interface HomePageProps {
  onSelectConcept: (concept: PhysicsConcept, preset?: Record<string, number>) => void;
  onOpenFormulaHub: () => void;
  onOpenPdfModal?: (chapterId?: string) => void;
  onOpenSyllabusDirectory?: () => void;
  onOpenAiTutor: (initialQuestion?: string) => void;
  onOpenTutorial: () => void;
  onOpenAnalytics: () => void;
  onOpenArena?: () => void;
  completedConcepts: string[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
}

const CLASS_11_CHAPTER_IDS = new Set([
  'units-dimensions',
  'vectors-math',
  'kinematics',
  'laws-of-motion',
  'work-energy-power',
  'com-momentum',
  'rotational-motion',
  'gravitation',
  'properties-matter',
  'fluid-mechanics',
  'thermal-properties',
  'kinetic-theory-gases',
  'thermodynamics',
  'heat-transfer',
  'oscillations',
  'waves',
  'experimental-physics',
]);

const CLASS_12_CHAPTER_IDS = new Set([
  'electrostatics',
  'capacitance',
  'current-electricity',
  'magnetism',
  'magnetism-matter',
  'emi-ac',
  'em-waves',
  'ray-optics',
  'wave-optics',
  'modern-physics',
  'atomic-physics',
  'nuclear-physics',
  'semiconductors',
]);

const CATEGORY_META: Record<string, { label: string; icon: React.ReactNode; color: string; badge: string }> = {
  mechanics: {
    label: 'Mechanics & Fluids',
    icon: <Atom className="w-3.5 h-3.5" />,
    color: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  electromagnetism: {
    label: 'Electrodynamics',
    icon: <Zap className="w-3.5 h-3.5" />,
    color: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  thermal: {
    label: 'Thermal & Heat',
    icon: <Flame className="w-3.5 h-3.5" />,
    color: 'text-orange-400 border-orange-500/30 bg-orange-500/10',
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
  'waves-oscillations': {
    label: 'Waves & SHM',
    icon: <Activity className="w-3.5 h-3.5" />,
    color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  optics: {
    label: 'Ray & Wave Optics',
    icon: <Eye className="w-3.5 h-3.5" />,
    color: 'text-purple-400 border-purple-500/30 bg-purple-500/10',
    badge: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
  modern: {
    label: 'Modern Physics',
    icon: <Sun className="w-3.5 h-3.5" />,
    color: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  experimental: {
    label: 'Experimental',
    icon: <Ruler className="w-3.5 h-3.5" />,
    color: 'text-blue-400 border-blue-500/30 bg-blue-500/10',
    badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
};

const HomePageComponent: React.FC<HomePageProps> = ({
  onSelectConcept,
  onOpenFormulaHub,
  onOpenPdfModal,
  onOpenSyllabusDirectory,
  onOpenAiTutor,
  onOpenTutorial,
  onOpenAnalytics,
  onOpenArena,
  completedConcepts,
  favorites,
  onToggleFavorite,
}) => {
  const { isDark, isCyberpunk, theme, cycleTheme } = useTheme();
  const [selectedCurriculum, setSelectedCurriculum] = useState<SyllabusCurriculum | 'all'>('all');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<'all' | 'class-11' | 'class-12'>('all');
  const [syllabusSearch, setSyllabusSearch] = useState<string>('');
  const [expandedSyllabusChapters, setExpandedSyllabusChapters] = useState<Record<string, boolean>>({});
  const [expandedDerivations, setExpandedDerivations] = useState<Record<string, boolean>>({});
  const [cbseDerivationsOnly, setCbseDerivationsOnly] = useState<boolean>(false);
  const [copiedDerivation, setCopiedDerivation] = useState<string | null>(null);
  const [showAllChapters, setShowAllChapters] = useState<boolean>(false);
  const [showFounderManifesto, setShowFounderManifesto] = useState<boolean>(false);
  const [copiedManifesto, setCopiedManifesto] = useState<boolean>(false);
  const manifestoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (manifestoTimerRef.current) clearTimeout(manifestoTimerRef.current);
    };
  }, []);

  const toggleChapterExpanded = (chapterId: string) => {
    setExpandedSyllabusChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  const toggleDerivationsExpanded = (chapterId: string) => {
    setExpandedDerivations((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  const handleSelectCurriculum = (curriculum: SyllabusCurriculum | 'all') => {
    setSelectedCurriculum(curriculum);
    if (curriculum === 'cbse_11') {
      setSelectedClass('class-11');
    } else if (curriculum === 'cbse_12') {
      setSelectedClass('class-12');
    }
  };

  const curriculumCounts = useMemo(() => {
    return {
      all: JEE_SYLLABUS_DIRECTORY.length,
      cbse_11: JEE_SYLLABUS_DIRECTORY.filter((c) => c.curricula.includes('cbse_11')).length,
      cbse_12: JEE_SYLLABUS_DIRECTORY.filter((c) => c.curricula.includes('cbse_12')).length,
      jee_main: JEE_SYLLABUS_DIRECTORY.filter((c) => c.curricula.includes('jee_main')).length,
      jee_advanced: JEE_SYLLABUS_DIRECTORY.filter((c) => c.curricula.includes('jee_advanced')).length,
    };
  }, []);

  const filteredSyllabus = useMemo(() => {
    return JEE_SYLLABUS_DIRECTORY.filter((item) => {
      // 1. Curriculum filter
      if (selectedCurriculum !== 'all') {
        if (!item.curricula.includes(selectedCurriculum)) return false;
      }

      // 2. Class filter
      if (selectedClass === 'class-11' && item.class_level !== 'class-11') return false;
      if (selectedClass === 'class-12' && item.class_level !== 'class-12') return false;

      // 3. Category/Unit filter
      if (selectedBranch !== 'all') {
        const unitMatches =
          (selectedBranch === 'mechanics' && (item.unit_name === 'Mechanics' || item.unit_name === 'Experimental Physics')) ||
          (selectedBranch === 'thermal' && item.unit_name === 'Thermal Physics') ||
          (selectedBranch === 'electromagnetism' && item.unit_name === 'Electricity & Magnetism') ||
          (selectedBranch === 'waves-oscillations' && item.unit_name === 'Waves & Oscillations') ||
          (selectedBranch === 'optics' && item.unit_name === 'Optics') ||
          (selectedBranch === 'modern' && (item.unit_name === 'Modern Physics' || item.unit_name === 'Semiconductors & Devices')) ||
          (selectedBranch === 'experimental' && item.unit_name === 'Experimental Physics');
        if (!unitMatches) return false;
      }

      // 4. CBSE derivation filter
      if (cbseDerivationsOnly && (!item.board_derivations || item.board_derivations.length === 0)) {
        return false;
      }

      // 5. Search query
      const q = syllabusSearch.toLowerCase().trim();
      if (q) {
        const matchChapter = item.chapter_name.toLowerCase().includes(q);
        const matchUnit = item.unit_name.toLowerCase().includes(q);
        const matchExpl = item.core_explanation.toLowerCase().includes(q);
        const matchSub = item.subtopics.some(
          (st) =>
            st.title.toLowerCase().includes(q) ||
            st.description.toLowerCase().includes(q) ||
            (st.coaching_tip && st.coaching_tip.toLowerCase().includes(q))
        );
        const matchDeriv = (item.board_derivations || []).some((d) => d.toLowerCase().includes(q));
        if (!matchChapter && !matchUnit && !matchExpl && !matchSub && !matchDeriv) return false;
      }

      return true;
    });
  }, [selectedCurriculum, selectedClass, selectedBranch, cbseDerivationsOnly, syllabusSearch]);

  const totalSyllabusSubtopics = useMemo(() => {
    return filteredSyllabus.reduce((acc, c) => acc + c.subtopics.length, 0);
  }, [filteredSyllabus]);

  // Featured flagship 3D concepts for hero showcase
  const featuredConcepts = [
    {
      id: 'youngs-double-slit',
      tag: 'Flagship Wave Optics',
      badgeColor: isCyberpunk
        ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/40 shadow-[0_0_10px_rgba(217,70,239,0.2)]'
        : isDark ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' : 'bg-indigo-50 text-indigo-700 border-indigo-200',
      gradient: isCyberpunk
        ? 'from-fuchsia-950/40 via-cyan-950/30 to-[#030712]'
        : isDark ? 'from-indigo-900/40 via-purple-950/30 to-[#0F0F14]' : 'from-indigo-50 via-white to-slate-50',
    },
    {
      id: 'projectile-motion',
      tag: 'High Yield Mechanics',
      badgeColor: isCyberpunk
        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40 shadow-[0_0_10px_rgba(0,240,255,0.2)]'
        : isDark ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' : 'bg-cyan-50 text-cyan-700 border-cyan-200',
      gradient: isCyberpunk
        ? 'from-cyan-950/50 via-[#061022] to-[#030712]'
        : isDark ? 'from-cyan-900/40 via-blue-950/30 to-[#0F0F14]' : 'from-cyan-50 via-white to-slate-50',
    },
    {
      id: 'lcr-circuit',
      tag: 'AC Resonance Matrix',
      badgeColor: isCyberpunk
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40 shadow-[0_0_10px_rgba(0,255,157,0.2)]'
        : isDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      gradient: isCyberpunk
        ? 'from-emerald-950/40 via-cyan-950/30 to-[#030712]'
        : isDark ? 'from-emerald-900/40 via-teal-950/30 to-[#0F0F14]' : 'from-emerald-50 via-white to-slate-50',
    },
    {
      id: 'photoelectric-effect',
      tag: 'Modern Physics',
      badgeColor: isCyberpunk
        ? 'bg-amber-500/20 text-amber-300 border-amber-400/40 shadow-[0_0_10px_rgba(245,158,11,0.2)]'
        : isDark ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200',
      gradient: isCyberpunk
        ? 'from-amber-950/40 via-orange-950/30 to-[#030712]'
        : isDark ? 'from-amber-900/40 via-orange-950/30 to-[#0F0F14]' : 'from-amber-50 via-white to-slate-50',
    },
  ];

  const filteredChapters = useMemo(() => {
    return CHAPTERS.filter((ch) => {
      let matchesCategory = true;
      if (selectedBranch !== 'all') {
        matchesCategory = ch.category === selectedBranch;
      }

      let matchesClass = true;
      if (selectedClass === 'class-11') {
        matchesClass = CLASS_11_CHAPTER_IDS.has(ch.id);
      } else if (selectedClass === 'class-12') {
        matchesClass = CLASS_12_CHAPTER_IDS.has(ch.id);
      }

      return matchesCategory && matchesClass;
    });
  }, [selectedBranch, selectedClass]);

  const totalCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: CHAPTERS.length };
    CHAPTERS.forEach((ch) => {
      counts[ch.category] = (counts[ch.category] || 0) + 1;
    });
    return counts;
  }, []);

  const handleToggleCategory = (catId: string) => {
    if (selectedBranch === catId) {
      setSelectedBranch('all');
    } else {
      setSelectedBranch(catId);
      if (selectedClass !== 'all' && catId !== 'all') {
        const hasChaptersInClass = CHAPTERS.some((ch) => {
          if (ch.category !== catId) return false;
          return selectedClass === 'class-11'
            ? CLASS_11_CHAPTER_IDS.has(ch.id)
            : CLASS_12_CHAPTER_IDS.has(ch.id);
        });
        if (!hasChaptersInClass) {
          const inC11 = CHAPTERS.some((ch) => ch.category === catId && CLASS_11_CHAPTER_IDS.has(ch.id));
          const inC12 = CHAPTERS.some((ch) => ch.category === catId && CLASS_12_CHAPTER_IDS.has(ch.id));
          if (inC11 && !inC12) {
            setSelectedClass('class-11');
          } else if (inC12 && !inC11) {
            setSelectedClass('class-12');
          } else {
            setSelectedClass('all');
          }
        }
      }
    }
  };

  const handleToggleClass = (classId: 'all' | 'class-11' | 'class-12') => {
    const nextClass = selectedClass === classId && classId !== 'all' ? 'all' : classId;
    setSelectedClass(nextClass);
    if (selectedBranch !== 'all' && nextClass !== 'all') {
      const hasChaptersInCategory = CHAPTERS.some((ch) => {
        if (ch.category !== selectedBranch) return false;
        return nextClass === 'class-11'
          ? CLASS_11_CHAPTER_IDS.has(ch.id)
          : CLASS_12_CHAPTER_IDS.has(ch.id);
      });
      if (!hasChaptersInCategory) {
        setSelectedBranch('all');
      }
    }
  };

  const classCounts = useMemo(() => {
    let c11 = 0;
    let c12 = 0;
    CHAPTERS.forEach((ch) => {
      const matchesCategory = selectedBranch === 'all' || ch.category === selectedBranch;
      if (matchesCategory) {
        if (CLASS_11_CHAPTER_IDS.has(ch.id)) c11++;
        if (CLASS_12_CHAPTER_IDS.has(ch.id)) c12++;
      }
    });
    return {
      all: selectedBranch === 'all' ? CHAPTERS.length : CHAPTERS.filter((c) => c.category === selectedBranch).length,
      class11: c11,
      class12: c12,
    };
  }, [selectedBranch]);

  return (
    <div className={`w-full min-w-0 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-10 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] lg:pb-10 space-y-8 sm:space-y-10 transition-colors ${
      isCyberpunk
        ? 'text-zinc-100'
        : isDark ? 'text-zinc-100' : 'text-slate-900'
    }`}>
      {/* Hero Presentation Banner */}
      <section
        id="home-hero-section"
        className={`relative overflow-hidden rounded-3xl border p-6 sm:p-10 lg:p-12 shadow-2xl transition-colors scroll-mt-20 hud-bracket-card ${
        isCyberpunk
          ? 'bg-gradient-to-b from-[#061024] via-[#040916] to-[#030712] border-cyan-500/30 shadow-[0_0_40px_rgba(0,240,255,0.12)]'
          : isDark
          ? 'bg-gradient-to-b from-[#121422] via-[#0D0E17] to-[#070709] border-white/[0.08]'
          : 'bg-gradient-to-b from-cyan-50/70 via-white to-slate-50 border-slate-200/80 shadow-slate-200'
      }`}>
        {/* Advanced Dynamic Multi-Layer Physics Aurora & Quantum Grid */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
          {/* Subtle cyber coordinate grid */}
          <div className="absolute inset-0 cyber-graph-grid opacity-35" />

          {/* Floating Kinetic Glow Blob 1 (soft radial gradient — zero blur compositing) */}
          <div
            className="absolute -top-24 -left-20 w-96 h-96 rounded-full anim-physics-aurora"
            style={{
              background: 'radial-gradient(circle, rgba(6, 182, 212, 0.24) 0%, rgba(20, 184, 166, 0.1) 42%, transparent 72%)',
            }}
          />

          {/* Floating Kinetic Glow Blob 2 */}
          <div
            className="absolute -bottom-24 -right-16 w-[420px] h-[420px] rounded-full anim-physics-aurora-reverse"
            style={{
              background: 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, rgba(168, 85, 247, 0.1) 42%, transparent 72%)',
            }}
          />

          {/* Center Subtle Quantum Wave */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[350px] rounded-full anim-harmonic-float"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(34, 211, 238, 0.08) 0%, transparent 70%)',
            }}
          />

          {/* Periodic High-Precision Laser Beam Scan across top border */}
          <div className="absolute top-0 left-0 w-48 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent anim-laser-beam" />
        </div>

        <div className="relative z-10 max-w-4xl space-y-5 sm:space-y-6">
          {/* Clean Editorial Studio Identity & Attribution Strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-semibold">
            <span className={`inline-flex items-center gap-1.5 font-mono tracking-wide ${
              isCyberpunk ? 'text-cyan-300' : isDark ? 'text-cyan-400' : 'text-cyan-700'
            }`}>
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isCyberpunk ? 'SYNAPSE HUD • 3D PHYSICS LAB' : 'Interactive 3D Physics Lab • JEE Main & Adv'}</span>
            </span>
            <span aria-hidden="true" className={isDark ? 'text-zinc-600' : 'text-slate-400'}>·</span>
            <span className={`inline-flex items-center gap-1.5 ${
              isDark ? 'text-emerald-300' : 'text-emerald-800'
            }`}>
              <Award className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Founded &amp; Engineered by{' '}
                <strong className={`font-black underline decoration-emerald-400/80 decoration-2 underline-offset-2 ${isDark ? 'text-emerald-100' : 'text-emerald-950'}`}>
                  Sanjay.J
                </strong>
              </span>
            </span>
          </div>

          {/* Main Display Headline with animated flowing gradient */}
          <div className="space-y-3">
            <h1 className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight text-balance ${
              isCyberpunk ? 'text-white' : isDark ? 'text-white' : 'text-slate-950'
            }`}>
              See Physics in <span className="bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-500 bg-clip-text text-transparent anim-hero-text-pan">3D Dimensions</span>. Interact, Calculate, Master.
            </h1>
            <p className={`text-xs sm:text-base lg:text-lg max-w-2xl leading-relaxed ${
              isCyberpunk ? 'text-zinc-300' : isDark ? 'text-zinc-300/90' : 'text-slate-600'
            }`}>
              Explore 360° orbital spatial mechanics, wave interference envelopes, vector fields, and high-frequency JEE coaching modules with 150+ live formulas, boundary limits, and instant doubt resolution.
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-2">
            <button
              type="button"
              onClick={() => ALL_CONCEPTS[0] && onSelectConcept(ALL_CONCEPTS[0])}
              className={`px-5 py-3 rounded-2xl font-black text-xs sm:text-sm transition-[transform,box-shadow,background-color] flex items-center gap-2 hover:scale-[1.02] active:scale-[0.98] min-h-[44px] ${
                isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 text-black shadow-[0_0_20px_rgba(0,240,255,0.4)]'
                  : 'bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white shadow-xl shadow-cyan-500/25'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Launch 3D Physics Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {onOpenSyllabusDirectory && (
              <button
                type="button"
                onClick={onOpenSyllabusDirectory}
                className={`px-4 py-3 rounded-2xl border font-semibold text-xs sm:text-sm transition-[background-color,border-color,color] flex items-center gap-2 min-h-[44px] ${
                  isCyberpunk
                    ? 'bg-fuchsia-950/50 hover:bg-fuchsia-900/60 text-fuchsia-300 border-fuchsia-500/40 shadow-[0_0_12px_rgba(217,70,239,0.25)]'
                    : isDark
                    ? 'bg-fuchsia-950/40 hover:bg-fuchsia-900/60 text-fuchsia-200 border-fuchsia-500/30'
                    : 'bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200 shadow-xs'
                }`}
              >
                <Layers className="w-4 h-4 text-fuchsia-400" />
                <span>Syllabus & 3D Specs</span>
              </button>
            )}

            {onOpenArena && (
              <button
                type="button"
                onClick={onOpenArena}
                className={`px-4 py-3 rounded-2xl border font-semibold text-xs sm:text-sm transition-[background-color,border-color,color] flex items-center gap-2 min-h-[44px] ${
                  isCyberpunk
                    ? 'bg-purple-950/50 hover:bg-purple-900/60 text-purple-300 border-purple-500/40 shadow-[0_0_12px_rgba(217,70,239,0.25)]'
                    : isDark
                    ? 'bg-purple-950/40 hover:bg-purple-900/60 text-purple-200 border-purple-500/30'
                    : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200 shadow-xs'
                }`}
              >
                <HelpCircle className="w-4 h-4 text-purple-400" />
                <span>JEE Question Arena (PYQs)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => (onOpenPdfModal ? onOpenPdfModal() : onOpenFormulaHub())}
              className={`px-4 py-3 rounded-2xl border font-semibold text-xs sm:text-sm transition-[background-color,border-color,color] flex items-center gap-2 min-h-[44px] ${
                isCyberpunk
                  ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-400/40 shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                  : isDark
                  ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/40 shadow-xs'
                  : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300 shadow-xs'
              }`}
            >
              <Download className="w-4 h-4 text-cyan-400" />
              <span>Download PDF Formula Sheets</span>
            </button>

            <button
              type="button"
              onClick={onOpenFormulaHub}
              className={`px-4 py-3 rounded-2xl border font-semibold text-xs sm:text-sm transition-[background-color,border-color,color] flex items-center gap-2 min-h-[44px] ${
                isCyberpunk
                  ? 'bg-[#060B18] hover:bg-[#0A1224] text-cyan-300 border-cyan-500/30'
                  : isDark
                  ? 'bg-[#14141E] hover:bg-[#1C1C2A] text-cyan-300 border-cyan-500/30'
                  : 'bg-white hover:bg-cyan-50 text-cyan-700 border-cyan-200 shadow-xs'
              }`}
            >
              <BookOpen className="w-4 h-4 text-cyan-400" />
              <span>150+ Formulas & Special Cases</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAiTutor()}
              className={`px-4 py-3 rounded-2xl border font-semibold text-xs sm:text-sm transition-[background-color,border-color,color] flex items-center gap-2 min-h-[44px] ${
                isCyberpunk
                  ? 'bg-purple-950/50 hover:bg-purple-900/60 text-purple-200 border-purple-500/40 shadow-[0_0_12px_rgba(168,85,247,0.2)]'
                  : isDark
                  ? 'bg-indigo-950/40 hover:bg-indigo-900/60 text-indigo-200 border-indigo-500/30'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 shadow-xs'
              }`}
            >
              <Bot className="w-4 h-4 text-purple-400" />
              <span>Ask AI Physics Tutor</span>
            </button>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className={`px-4 py-3 rounded-2xl border font-black text-xs sm:text-sm transition-[transform,background-color,border-color,color] flex items-center gap-2 min-h-[44px] hover:scale-[1.02] active:scale-[0.98] ${
                isCyberpunk
                  ? 'bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border-emerald-400/50 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                  : isDark
                  ? 'bg-gradient-to-r from-emerald-950/50 to-teal-950/40 hover:from-emerald-900/60 hover:to-teal-900/50 text-emerald-300 border-emerald-500/40 shadow-sm'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 shadow-xs'
              }`}
            >
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>JEE Weightage & Analytics Hub</span>
              <span className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${
                isDark
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}>
                2026 Ready
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenTutorial}
              className={`px-3.5 py-3 rounded-2xl border font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2 min-h-[44px] ${
                isCyberpunk
                  ? 'bg-[#060B18] hover:bg-[#0A1224] text-zinc-300 border-cyan-500/20'
                  : isDark
                  ? 'bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 border-white/[0.08]'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-xs'
              }`}
            >
              <HelpCircle className="w-4 h-4 text-cyan-400" />
              <span>Tutorial</span>
            </button>

            {/* Prominent Theme Toggle in Hero */}
            <button
              type="button"
              onClick={cycleTheme}
              className={`px-3.5 py-3 rounded-2xl border font-bold text-xs sm:text-sm transition-[background-color,border-color,color,transform] flex items-center gap-2 min-h-[44px] shadow-xs active:scale-95 ${
                isCyberpunk
                  ? 'bg-gradient-to-r from-cyan-950/90 to-emerald-950/90 text-cyan-200 border-cyan-400/50 shadow-[0_0_15px_rgba(0,240,255,0.25)] font-mono'
                  : isDark
                  ? 'bg-amber-400/10 hover:bg-amber-400/20 text-amber-300 border-amber-400/30'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-200'
              }`}
              title="Toggle Theme (Cyberpunk Synapse, Dark, Light)"
            >
              {isCyberpunk ? <Zap className="w-4 h-4 text-cyan-400 fill-current" /> : isDark ? <Sun className="w-4 h-4 text-amber-400 animate-spin-slow" /> : <Moon className="w-4 h-4 text-indigo-600" />}
              <span>Theme: {isCyberpunk ? 'Cyberpunk Synapse' : isDark ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>

          {/* Quick Metrics Bar */}
          <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-4 border-t ${
            isCyberpunk ? 'border-cyan-500/20' : isDark ? 'border-white/[0.06]' : 'border-slate-200'
          }`}>
            <div className={`p-3 rounded-xl border transition-[transform,border-color,box-shadow] duration-300 hover:scale-[1.02] ${isCyberpunk ? 'bg-[#060B18]/90 border-cyan-500/30 hover:border-cyan-400 hover:shadow-[0_0_15px_rgba(0,240,255,0.2)]' : isDark ? 'bg-white/[0.02] border-white/[0.06] hover:border-cyan-500/40 hover:bg-white/[0.04]' : 'bg-white border-slate-200/80 shadow-xs hover:border-cyan-400'}`}>
              <span className={`text-xl sm:text-2xl font-black font-mono ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>{CHAPTERS.length}</span>
              <p className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Physics Chapters ({JEE_SYLLABUS_DIRECTORY.length} Units)</p>
            </div>
            <div className={`p-3 rounded-xl border transition-[transform,border-color,box-shadow] duration-300 hover:scale-[1.02] ${isCyberpunk ? 'bg-[#060B18]/90 border-cyan-500/30 hover:border-emerald-400 hover:shadow-[0_0_15px_rgba(0,255,157,0.2)]' : isDark ? 'bg-white/[0.02] border-white/[0.06] hover:border-emerald-500/40 hover:bg-white/[0.04]' : 'bg-white border-slate-200/80 shadow-xs hover:border-emerald-400'}`}>
              <span className={`text-xl sm:text-2xl font-black font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>228+</span>
              <p className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Official Subtopics</p>
            </div>
            <div className={`p-3 rounded-xl border transition-[transform,border-color,box-shadow] duration-300 hover:scale-[1.02] ${isCyberpunk ? 'bg-[#060B18]/90 border-cyan-500/30 hover:border-cyan-400 hover:shadow-[0_0_15px_rgba(0,240,255,0.2)]' : isDark ? 'bg-white/[0.02] border-white/[0.06] hover:border-cyan-500/40 hover:bg-white/[0.04]' : 'bg-white border-slate-200/80 shadow-xs hover:border-cyan-400'}`}>
              <span className={`text-xl sm:text-2xl font-black font-mono ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>350+</span>
              <p className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Formulas &amp; Derivations</p>
            </div>
            <div className={`p-3 rounded-xl border transition-[transform,border-color,box-shadow] duration-300 hover:scale-[1.02] ${isCyberpunk ? 'bg-[#060B18]/90 border-cyan-500/30 hover:border-amber-400 hover:shadow-[0_0_15px_rgba(245,158,11,0.2)]' : isDark ? 'bg-white/[0.02] border-white/[0.06] hover:border-amber-500/40 hover:bg-white/[0.04]' : 'bg-white border-slate-200/80 shadow-xs hover:border-amber-400'}`}>
              <span className={`text-xl sm:text-2xl font-black font-mono ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>360°</span>
              <p className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>Orbital 3D Viewports</p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Flagship 3D Simulations */}
      <section id="home-flagship-section" className="space-y-4 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className={`text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2 ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              <Flame className="w-5 h-5 text-amber-500" />
              Flagship 3D Interactive Simulations
            </h2>
            <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              High-frequency JEE Advanced concepts with real-time vector projections and parameter controls.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenFormulaHub}
            className="text-xs font-semibold text-cyan-500 hover:text-cyan-600 flex items-center gap-1 self-start sm:self-auto min-h-[32px]"
          >
            <span>View all in Formula Hub</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {featuredConcepts.map((item) => {
            const concept = ALL_CONCEPTS.find((c) => c.id === item.id) || ALL_CONCEPTS[0];
            if (!concept) return null;
            const isFav = favorites.includes(concept.id);

            return (
              <div
                key={`featured-${item.id}`}
                className={`min-w-0 physics-glass-card hud-bracket-card group relative rounded-2xl bg-gradient-to-b ${item.gradient} border p-5 flex flex-col justify-between gap-4 transition-[transform,border-color,box-shadow] duration-300 hover:shadow-2xl hover:-translate-y-1.5 ${
                  isDark
                    ? 'border-white/[0.08] hover:border-cyan-400/50 hover:shadow-cyan-500/20'
                    : 'border-slate-200 hover:border-cyan-400 hover:shadow-cyan-500/15'
                }`}
              >
                {/* Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.badgeColor}`}>
                      {item.tag}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(concept.id);
                      }}
                      className="p-1 rounded-lg text-zinc-400 hover:text-amber-500 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
                      title={isFav ? 'Remove bookmark' : 'Bookmark concept'}
                      aria-label={isFav ? 'Remove bookmark' : 'Bookmark concept'}
                    >
                      <Bookmark className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-500' : ''}`} />
                    </button>
                  </div>

                  <h3 className={`text-base font-bold transition-colors group-hover:text-cyan-500 ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}>
                    {concept.title}
                  </h3>
                  <p className={`text-xs line-clamp-2 leading-relaxed ${
                    isDark ? 'text-zinc-400' : 'text-slate-600'
                  }`}>
                    {concept.description}
                  </p>
                </div>

                {/* Primary Formula Preview */}
                {concept.formulas[0] && (
                  <div className={`p-2.5 rounded-xl border text-center overflow-x-auto no-scrollbar ${
                    isDark ? 'bg-[#0B0B10] border-white/[0.06]' : 'bg-slate-100 border-slate-200'
                  }`}>
                    <span className="text-[10px] text-zinc-500 font-mono block mb-0.5">
                      {concept.formulas[0].name}
                    </span>
                    <div className={`text-xs ${isDark ? 'text-cyan-200' : 'text-cyan-800'}`}>
                      <Latex math={concept.formulas[0].latex} />
                    </div>
                  </div>
                )}

                {/* Action Launch */}
                <button
                  type="button"
                  onClick={() => onSelectConcept(concept)}
                  className={`w-full py-2.5 px-3 rounded-xl border font-bold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm min-h-[44px] ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-cyan-500 text-zinc-200 hover:text-slate-950 border-white/[0.08] hover:border-cyan-400'
                      : 'bg-white hover:bg-cyan-500 text-slate-800 hover:text-slate-950 border-slate-200 hover:border-cyan-500'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Launch 3D Lab</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Complete Physics Syllabus & Curriculum Hub (CBSE 12 & JEE) */}
      <section id="home-chapters-grid" className="space-y-6 scroll-mt-20">
        <div className={`flex flex-col gap-4 border-b pb-5 ${
          isDark ? 'border-white/[0.08]' : 'border-slate-200'
        }`}>
          {/* Main Title & Curriculum Switcher Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                  isCyberpunk
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40 shadow-[0_0_10px_rgba(0,240,255,0.2)]'
                    : isDark ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' : 'bg-cyan-100 text-cyan-800 border-cyan-300'
                }`}>
                  Official NTA &amp; CBSE Academic Curriculum
                </span>
                <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                  {filteredSyllabus.length} Chapters &bull; {totalSyllabusSubtopics} Subtopics
                </span>
              </div>
              <h2 className={`text-xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}>
                <BookOpen className="w-6 h-6 text-cyan-500" />
                <span>Complete Physics Syllabus &amp; 3D Lab Matrix</span>
              </h2>
              <p className={`text-xs sm:text-sm mt-1 max-w-3xl leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                Switch between dedicated tabbed views for <strong>CBSE Class 12 Boards</strong> (with 70-mark theory distribution &amp; mandatory derivations) and <strong>JEE Main &amp; Advanced</strong> (with high-yield weightages, coaching traps, and 10 full subtopics per chapter).
              </p>
            </div>

            {/* CURRICULUM SELECTOR TABS (CBSE Class 12 vs JEE Main vs JEE Advanced vs All) */}
            <div className={`p-1.5 rounded-2xl border flex items-center gap-1.5 flex-wrap shrink-0 ${
              isCyberpunk
                ? 'bg-[#060D1E] border-cyan-500/30 shadow-[0_0_15px_rgba(0,240,255,0.15)]'
                : isDark
                ? 'bg-[#0f1019] border-white/10'
                : 'bg-slate-100 border-slate-300'
            }`}>
              {[
                { id: 'all', label: 'All Syllabi', badge: `${curriculumCounts.all} Ch`, icon: <Layers className="w-3.5 h-3.5" /> },
                { id: 'cbse_11', label: 'CBSE 11', badge: `${curriculumCounts.cbse_11} Ch`, icon: <GraduationCap className="w-3.5 h-3.5" /> },
                { id: 'cbse_12', label: 'CBSE 12 Boards', badge: `${curriculumCounts.cbse_12} Ch • 70M`, icon: <GraduationCap className="w-3.5 h-3.5" /> },
                { id: 'jee_main', label: 'JEE Main 2026', badge: `${curriculumCounts.jee_main} Ch`, icon: <Sparkles className="w-3.5 h-3.5" /> },
                { id: 'jee_advanced', label: 'JEE Advanced', badge: `${curriculumCounts.jee_advanced} Ch`, icon: <Flame className="w-3.5 h-3.5" /> },
              ].map((cur) => {
                const isActive = selectedCurriculum === cur.id;
                return (
                  <button
                    type="button"
                    key={cur.id}
                    onClick={() => handleSelectCurriculum(cur.id as any)}
                    className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap min-h-[42px] sm:min-h-[36px] ${
                      isActive
                        ? isCyberpunk
                          ? 'bg-cyan-500 text-slate-950 shadow-[0_0_15px_rgba(0,240,255,0.4)] font-black'
                          : isDark
                          ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black shadow-md'
                          : 'bg-cyan-600 text-white shadow-md font-bold'
                        : isDark
                        ? 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    <span>{cur.icon}</span>
                    <span>{cur.label}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono font-bold ${
                      isActive
                        ? isDark
                          ? 'bg-slate-950/20 text-slate-950'
                          : 'bg-white/25 text-white'
                        : isDark ? 'bg-white/10 text-zinc-400' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {cur.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Secondary Filters Bar: Class Portion + Unit Categories + Search */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2">
            {/* Class Portion Buttons */}
            <div className={`flex items-center gap-1.5 p-1 rounded-xl border shrink-0 overflow-x-auto no-scrollbar ${
              isDark ? 'bg-[#101017] border-white/[0.08]' : 'bg-slate-100 border-slate-200'
            }`}>
              {[
                { id: 'all', label: 'All Classes', count: classCounts.all },
                { id: 'class-11', label: 'Class 11', count: classCounts.class11 },
                { id: 'class-12', label: 'Class 12', count: classCounts.class12 },
              ].map((cTab) => (
                <button
                  type="button"
                  key={cTab.id}
                  onClick={() => handleToggleClass(cTab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] whitespace-nowrap ${
                    selectedClass === cTab.id
                      ? isDark
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/30'
                        : 'bg-blue-600 text-white shadow-sm'
                      : isDark
                      ? 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <span>{cTab.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    selectedClass === cTab.id
                      ? 'bg-white/20 text-white'
                      : isDark
                      ? 'bg-white/[0.06] text-zinc-400'
                      : 'bg-slate-200 text-slate-700'
                  }`}>
                    {cTab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search Input & CBSE Derivations Filter Button */}
            <div className="flex items-center gap-2 flex-1 min-w-0 max-w-xl">
              <div className={`relative flex-1 min-w-0 rounded-xl border flex items-center px-3 py-1.5 ${
                isDark ? 'bg-black/40 border-white/10 text-white' : 'bg-white border-slate-300 text-slate-900'
              }`}>
                <Search className="w-4 h-4 text-zinc-400 shrink-0 mr-2" />
                <input
                  type="text"
                  placeholder="Search 23 chapters, 228 subtopics, formulas, derivations..."
                  value={syllabusSearch}
                  onChange={(e) => setSyllabusSearch(e.target.value)}
                  className="bg-transparent border-none outline-hidden text-base sm:text-xs w-full min-h-[32px] placeholder-zinc-500"
                />
                {syllabusSearch && (
                  <button
                    type="button"
                    onClick={() => setSyllabusSearch('')}
                    className={`p-1.5 text-xs ${isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-slate-500 hover:text-slate-800'}`}
                    aria-label="Clear search"
                  >
                    &times;
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setCbseDerivationsOnly(!cbseDerivationsOnly)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 min-h-[44px] sm:min-h-[36px] ${
                  cbseDerivationsOnly
                    ? 'bg-purple-600 text-white border-purple-400 shadow-sm'
                    : isDark
                    ? 'bg-[#101017] text-zinc-300 border-white/10 hover:border-purple-400/40'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-purple-400'
                }`}
                title="Filter chapters with official CBSE Board Derivations"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-purple-400" />
                <span className="hidden sm:inline">Derivations Only</span>
              </button>
            </div>
          </div>

          {/* Unit / Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: 'all', label: 'All Units', icon: <Layers className="w-3.5 h-3.5" /> },
              { id: 'mechanics', label: 'Mechanics & Fluids', icon: <Atom className="w-3.5 h-3.5" /> },
              { id: 'electromagnetism', label: 'Electrodynamics & Magnetism', icon: <Zap className="w-3.5 h-3.5" /> },
              { id: 'thermal', label: 'Thermal & Thermodynamics', icon: <Flame className="w-3.5 h-3.5" /> },
              { id: 'waves-oscillations', label: 'Waves & Oscillations', icon: <Activity className="w-3.5 h-3.5" /> },
              { id: 'optics', label: 'Ray & Wave Optics', icon: <Eye className="w-3.5 h-3.5" /> },
              { id: 'modern', label: 'Modern & Semiconductors', icon: <Sun className="w-3.5 h-3.5" /> },
              { id: 'experimental', label: 'Experimental Physics', icon: <Ruler className="w-3.5 h-3.5" /> },
            ].map((tab) => {
              const isActive = selectedBranch === tab.id;
              return (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => handleToggleCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 border min-h-[40px] sm:min-h-[36px] ${
                    isActive
                      ? isCyberpunk
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60 shadow-[0_0_12px_rgba(0,240,255,0.25)] font-bold'
                        : isDark
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50 shadow-xs font-bold'
                        : 'bg-cyan-50 text-cyan-900 border-cyan-400 shadow-xs font-bold'
                      : isDark
                      ? 'bg-[#101017] text-zinc-400 border-white/[0.06] hover:text-zinc-200 hover:border-white/[0.12]'
                      : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <span className={isActive ? 'text-cyan-400' : 'text-zinc-400'}>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dedicated CBSE Class 12 Board Exam Blueprint Banner */}
          {selectedCurriculum === 'cbse_12' && (
            <div className={`p-4 sm:p-5 rounded-2xl border transition-colors ${
              isCyberpunk
                ? 'bg-gradient-to-r from-purple-950/40 via-[#0a071e] to-[#040914] border-purple-500/30 shadow-[0_0_30px_rgba(168,85,247,0.15)]'
                : isDark
                ? 'bg-gradient-to-r from-purple-950/30 via-indigo-950/20 to-zinc-900 border-purple-500/30'
                : 'bg-gradient-to-r from-purple-50 via-indigo-50 to-white border-purple-200 shadow-sm'
            }`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                      isDark
                        ? 'bg-purple-500/20 text-purple-300 border-purple-400/40'
                        : 'bg-purple-100 text-purple-900 border-purple-300'
                    }`}>
                      Official CBSE Academic Year Blueprint
                    </span>
                    <span className={`text-xs font-bold font-mono ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                      Theory: 70 Marks &bull; Practical: 30 Marks
                    </span>
                  </div>
                  <h3 className={`text-base sm:text-lg font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    CBSE Class 12 Physics Official Unit-Wise Marks Distribution
                  </h3>
                  <p className={`text-xs max-w-2xl leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                    Master all 14 NCERT chapters with verified board derivations (Lens Maker&apos;s formula, Gauss&apos;s law applications, LCR resonance, and Bohr&apos;s atom postulates) and high-frequency numerical patterns.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setCbseDerivationsOnly(!cbseDerivationsOnly);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                      cbseDerivationsOnly
                        ? 'bg-purple-600 text-white border-purple-400'
                        : isDark
                        ? 'bg-purple-950/50 hover:bg-purple-900/60 text-purple-300 border-purple-500/30'
                        : 'bg-purple-100 hover:bg-purple-200 text-purple-800 border-purple-300'
                    }`}
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>{cbseDerivationsOnly ? 'Showing All Topics' : 'Filter 50+ Board Derivations'}</span>
                  </button>
                </div>
              </div>

              {/* Marks Distribution Cards Grid */}
              <div className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 mt-3 border-t text-xs ${
                isDark ? 'border-purple-500/20' : 'border-purple-200'
              }`}>
                {[
                  { marks: '16 Marks', title: 'Electrostatics & Current', sub: 'NCERT Chapters 1, 2, 3', span: '' },
                  { marks: '17 Marks', title: 'Magnetic Effects & EMI/AC', sub: 'NCERT Chapters 4, 5, 6, 7', span: '' },
                  { marks: '18 Marks', title: 'EM Waves & Optics', sub: 'NCERT Chapters 8, 9, 10', span: '' },
                  { marks: '12 Marks', title: 'Dual Nature, Atoms & Nuclei', sub: 'NCERT Chapters 11, 12, 13', span: '' },
                  { marks: '7 Marks', title: 'Electronic Devices', sub: 'NCERT Chapter 14 (Semiconductors)', span: 'col-span-2 sm:col-span-1' },
                ].map((unit) => (
                  <div
                    key={unit.title}
                    className={`p-2.5 rounded-xl border ${unit.span} ${
                      isDark ? 'bg-purple-500/10 border-purple-500/20' : 'bg-white/90 border-purple-200 shadow-2xs'
                    }`}
                  >
                    <span className={`font-mono text-xs font-black ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                      {unit.marks}
                    </span>
                    <p className={`text-[11px] font-semibold mt-0.5 ${isDark ? 'text-zinc-300' : 'text-slate-800'}`}>
                      {unit.title}
                    </p>
                    <span className={`text-[10px] ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                      {unit.sub}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Empty state if search or filter yields no results */}
        {filteredSyllabus.length === 0 ? (
          <div className={`p-10 rounded-2xl border text-center space-y-3 ${
            isDark ? 'bg-[#0E0E14] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
          }`}>
            <p className={`text-sm ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              No syllabus chapters match the current search query or curriculum filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCurriculum('all');
                setSelectedBranch('all');
                setSelectedClass('all');
                setSyllabusSearch('');
                setCbseDerivationsOnly(false);
              }}
              className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          /* ================= COMPREHENSIVE SYLLABUS CARDS GRID ================= */
          (() => {
            const hasActiveFilter =
              Boolean(syllabusSearch.trim()) ||
              selectedCurriculum !== 'all' ||
              selectedBranch !== 'all' ||
              selectedClass !== 'all' ||
              cbseDerivationsOnly;
            const INITIAL_CHAPTER_CAP = 9;
            const shouldTruncate = !hasActiveFilter && !showAllChapters && filteredSyllabus.length > INITIAL_CHAPTER_CAP;
            const visibleSyllabus = shouldTruncate
              ? filteredSyllabus.slice(0, INITIAL_CHAPTER_CAP)
              : filteredSyllabus;

            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {visibleSyllabus.map((chapter) => {
                    const matchingConcept = ALL_CONCEPTS.find((c) => c.id === chapter.conceptId) || ALL_CONCEPTS[0];
                    const isExpanded = Boolean(expandedSyllabusChapters[chapter.id]);
                    const isDerivExpanded = Boolean(expandedDerivations[chapter.id]);
                    const subtopicsToShow = isExpanded ? chapter.subtopics : chapter.subtopics.slice(0, 3);
                    const isC11 = chapter.class_level === 'class-11';

              return (
                <div
                  key={chapter.id}
                  id={`syllabus-card-${chapter.id}`}
                  className={`min-w-0 physics-glass-card rounded-2xl border overflow-hidden flex flex-col justify-between transition-[border-color,box-shadow] duration-300 shadow-xl hover:shadow-2xl scroll-mt-20 ${
                    isCyberpunk
                      ? 'bg-[#060D1E]/95 border-cyan-500/25 hover:border-cyan-400/50 hover:shadow-[0_0_30px_rgba(0,240,255,0.12)]'
                      : isDark
                      ? 'bg-[#0c0d16] border-white/[0.08] hover:border-cyan-500/40'
                      : 'bg-white border-slate-200/90 hover:border-cyan-400 shadow-slate-200'
                  }`}
                >
                  {/* Card Header: Unit Name, NCERT Ch, Weightages, Class Level */}
                  <div className={`p-4 sm:p-5 border-b space-y-3 ${
                    isCyberpunk
                      ? 'bg-[#081329]/80 border-cyan-500/20'
                      : isDark
                      ? 'bg-[#121320] border-white/[0.06]'
                      : 'bg-slate-50 border-slate-200'
                  }`}>
                    {/* Top Badges Row */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Unit Badge */}
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border flex items-center gap-1 ${
                          isCyberpunk
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40'
                            : isDark
                            ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}>
                          <Atom className="w-3 h-3 text-cyan-500" />
                          <span>{chapter.unit_name}</span>
                        </span>

                        {/* Class Level Badge */}
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                          isC11
                            ? isDark
                              ? 'bg-blue-500/20 text-blue-300 border-blue-400/40'
                              : 'bg-blue-100 text-blue-800 border-blue-300'
                            : isDark
                            ? 'bg-purple-500/20 text-purple-300 border-purple-400/40'
                            : 'bg-purple-100 text-purple-800 border-purple-300'
                        }`}>
                          {isC11 ? 'Class 11' : 'Class 12'}
                        </span>

                        {/* NCERT Chapter Number */}
                        {chapter.ncert_chapter_number && (
                          <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold border ${
                            isDark ? 'bg-black/40 text-zinc-300 border-white/10' : 'bg-white text-slate-700 border-slate-300'
                          }`}>
                            NCERT Ch {chapter.ncert_chapter_number}
                          </span>
                        )}
                      </div>

                      {/* Weightage Badges */}
                      <div className="flex items-center gap-1.5">
                        {chapter.weightage_marks_cbse && (
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono border ${
                            isDark
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}>
                            CBSE: {chapter.weightage_marks_cbse}M
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono border ${
                          isDark
                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                            : 'bg-cyan-100 text-cyan-800 border-cyan-300'
                        }`}>
                          JEE: {chapter.weightage_percent_jee}%
                        </span>
                      </div>
                    </div>

                    {/* Chapter Title */}
                    <div>
                      <h3 className={`text-base sm:text-lg font-black tracking-tight leading-snug ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}>
                        {chapter.chapter_name}
                      </h3>
                      <p className={`text-xs mt-1 leading-relaxed line-clamp-2 ${
                        isDark ? 'text-zinc-400' : 'text-slate-600'
                      }`}>
                        {chapter.core_explanation}
                      </p>
                    </div>

                    {/* Quick 3D Simulation Launch Banner inside header */}
                    <div className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${
                      isCyberpunk
                        ? 'bg-[#030814] border-cyan-500/30'
                        : isDark
                        ? 'bg-[#0a0b12] border-white/[0.06]'
                        : 'bg-white border-slate-200'
                    }`}>
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider block">
                            Interactive 3D Physics Simulation
                          </span>
                          <span className={`text-xs font-bold truncate block ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                            {matchingConcept.title}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectConcept(matchingConcept)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-black transition-colors flex items-center gap-1.5 shrink-0 shadow-sm active:scale-95 min-h-[38px] sm:min-h-[34px] ${
                          isCyberpunk
                            ? 'bg-cyan-500 text-slate-950 border-cyan-400 hover:bg-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                            : 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-500'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Launch 3D</span>
                      </button>
                    </div>
                  </div>

                  {/* SUBTOPICS ROADMAP SECTION (All 10 Topics) */}
                  <div className={`p-4 sm:p-5 flex-1 space-y-3 ${
                    isDark ? 'bg-transparent' : 'bg-slate-50/50'
                  }`}>
                    <div className={`flex items-center justify-between gap-2 border-b pb-2 ${
                      isDark ? 'border-white/[0.06]' : 'border-slate-200'
                    }`}>
                      <div className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                        <span className={`text-xs font-bold ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                          Official Syllabus Topics ({chapter.subtopics.length} Subtopics)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleChapterExpanded(chapter.id)}
                        className={`text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                          isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                        }`}
                      >
                        <span>{isExpanded ? 'Collapse' : `View All ${chapter.subtopics.length} Topics`}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Subtopics List */}
                    <div className="space-y-2.5">
                      {subtopicsToShow.map((st) => {
                        const targetConcept = st.linkedConceptId
                          ? ALL_CONCEPTS.find((c) => c.id === st.linkedConceptId) || matchingConcept
                          : matchingConcept;

                        return (
                          <div
                            key={st.id}
                            className={`p-2.5 rounded-xl border transition-colors ${
                              isCyberpunk
                                ? 'bg-[#050B18]/70 border-cyan-500/20 hover:border-cyan-400/40'
                                : isDark
                                ? 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]'
                                : 'bg-white border-slate-200/80 hover:border-slate-300'
                            }`}
                          >
                            {/* Topic Title & Badges */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`text-[10px] font-mono font-bold ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
                                    #{st.topic_number}
                                  </span>
                                  <h4 className={`text-xs font-bold ${isDark ? 'text-zinc-200' : 'text-slate-900'}`}>
                                    {st.title}
                                  </h4>
                                </div>
                                <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                                  {st.description}
                                </p>
                              </div>

                              {/* Importance Tags */}
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                {st.cbse_importance && (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                    st.cbse_importance === 'Derivation'
                                      ? isDark ? 'bg-purple-500/20 text-purple-300 border-purple-400/30' : 'bg-purple-100 text-purple-800 border-purple-300'
                                      : st.cbse_importance === 'Definition'
                                      ? isDark ? 'bg-blue-500/20 text-blue-300 border-blue-400/30' : 'bg-blue-100 text-blue-800 border-blue-300'
                                      : isDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  }`}>
                                    {st.cbse_importance}
                                  </span>
                                )}
                                {st.jee_importance && (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                    st.jee_importance === 'Mains-Must'
                                      ? isDark ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30' : 'bg-cyan-100 text-cyan-800 border-cyan-300'
                                      : st.jee_importance === 'Trap-Prone'
                                      ? isDark ? 'bg-rose-500/20 text-rose-300 border-rose-400/30' : 'bg-rose-100 text-rose-800 border-rose-300'
                                      : isDark ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30' : 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                  }`}>
                                    {st.jee_importance}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* LaTeX Formula (if present) */}
                            {st.key_formula_latex && (
                              <div className={`mt-2 p-1.5 rounded-lg border text-center overflow-x-auto no-scrollbar ${
                                isDark ? 'bg-black/50 border-white/[0.04]' : 'bg-slate-100 border-slate-200'
                              }`}>
                                <div className={`text-[11px] ${isDark ? 'text-cyan-300' : 'text-cyan-800'}`}>
                                  <Latex math={st.key_formula_latex} />
                                </div>
                              </div>
                            )}

                            {/* Coaching Tip & 3D Lab Launch link */}
                            <div className={`flex items-center justify-between gap-2 mt-2 pt-1.5 border-t text-[10px] ${
                              isDark ? 'border-white/[0.04]' : 'border-slate-200'
                            }`}>
                              {st.coaching_tip ? (
                                <span className={`italic truncate flex-1 ${isDark ? 'text-amber-300/90' : 'text-amber-700'}`}>
                                  💡 {st.coaching_tip}
                                </span>
                              ) : (
                                <span className={isDark ? 'text-zinc-500' : 'text-slate-500'}>Core syllabus concept</span>
                              )}
                              <button
                                type="button"
                                onClick={() => onSelectConcept(targetConcept)}
                                className={`font-bold shrink-0 flex items-center gap-0.5 min-h-[24px] ${
                                  isDark ? 'text-cyan-400 hover:text-cyan-300' : 'text-cyan-700 hover:text-cyan-900'
                                }`}
                              >
                                <span>3D Lab</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {!isExpanded && chapter.subtopics.length > 3 && (
                      <button
                        type="button"
                        onClick={() => toggleChapterExpanded(chapter.id)}
                        className={`w-full py-2 px-3 rounded-xl border text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] ${
                          isDark
                            ? 'bg-white/[0.04] hover:bg-white/[0.08] text-cyan-300 border-white/[0.08]'
                            : 'bg-white hover:bg-slate-100 text-cyan-800 border-slate-300'
                        }`}
                      >
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Show all {chapter.subtopics.length} topics for {chapter.chapter_name}</span>
                      </button>
                    )}

                    {/* CBSE MANDATORY BOARD DERIVATIONS PANEL */}
                    {chapter.board_derivations && chapter.board_derivations.length > 0 && (
                      <div className={`p-3 rounded-xl border mt-3 ${
                        isDark ? 'bg-purple-950/20 border-purple-500/25' : 'bg-purple-50/70 border-purple-200'
                      }`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <FileCheck2 className={`w-3.5 h-3.5 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
                            <span className={`text-xs font-bold ${isDark ? 'text-purple-300' : 'text-purple-900'}`}>
                              CBSE Board Derivations ({chapter.board_derivations.length})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleDerivationsExpanded(chapter.id)}
                            className={`text-[11px] font-semibold flex items-center gap-1 min-h-[32px] px-2 rounded-lg ${
                              isDark ? 'text-purple-400 hover:text-purple-300' : 'text-purple-700 hover:text-purple-900'
                            }`}
                          >
                            <span>{isDerivExpanded ? 'Hide' : 'View'}</span>
                            {isDerivExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        {isDerivExpanded && (
                          <div className={`mt-2.5 space-y-1.5 pt-2 border-t text-[11px] ${
                            isDark ? 'border-purple-500/20' : 'border-purple-200'
                          }`}>
                            {chapter.board_derivations.map((deriv, dIdx) => (
                              <div key={dIdx} className={`flex items-start gap-1.5 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                                <span className="leading-snug">{deriv}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer: Quick Actions */}
                  <div className={`p-3 sm:p-4 border-t text-xs flex items-center justify-between gap-2 flex-wrap ${
                    isDark ? 'bg-black/30 border-white/[0.04]' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => (onOpenPdfModal ? onOpenPdfModal(matchingConcept.chapterId) : onOpenFormulaHub())}
                        className={`text-[11px] font-semibold flex items-center gap-1 min-h-[36px] px-1.5 rounded-lg ${
                          isDark ? 'text-zinc-400 hover:text-cyan-400' : 'text-slate-600 hover:text-cyan-700'
                        }`}
                        title={`Download ${chapter.chapter_name} PDF sheet`}
                      >
                        <Download className="w-3 h-3" />
                        <span>PDF Sheet</span>
                      </button>
                      {onOpenArena && (
                        <button
                          type="button"
                          onClick={onOpenArena}
                          className={`text-[11px] font-semibold flex items-center gap-1 min-h-[36px] px-1.5 rounded-lg ${
                            isDark ? 'text-zinc-400 hover:text-purple-400' : 'text-slate-600 hover:text-purple-700'
                          }`}
                          title="Practice official PYQs"
                        >
                          <HelpCircle className="w-3 h-3" />
                          <span>PYQs</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectConcept(matchingConcept)}
                      className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] ${
                        isCyberpunk
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40 hover:bg-cyan-500 hover:text-slate-950'
                          : isDark
                          ? 'bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-zinc-200 border-white/10'
                          : 'bg-white hover:bg-cyan-600 hover:text-white text-slate-800 border-slate-300'
                      }`}
                    >
                      <span>Explore 3D Lab</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
                </div>

                {!hasActiveFilter && filteredSyllabus.length > INITIAL_CHAPTER_CAP && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllChapters((prev) => !prev)}
                      className={`px-5 py-2.5 rounded-xl border text-xs font-bold transition-colors flex items-center gap-2 min-h-[44px] cursor-pointer ${
                        isCyberpunk
                          ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-400/40'
                          : isDark
                          ? 'bg-[#12131F] hover:bg-[#191B2C] text-cyan-300 border-white/10'
                          : 'bg-white hover:bg-slate-100 text-cyan-800 border-slate-300 shadow-xs'
                      }`}
                    >
                      {showAllChapters ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>Collapse to Top {INITIAL_CHAPTER_CAP} Chapters</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>Show All {filteredSyllabus.length} Syllabus Chapters ({filteredSyllabus.length - INITIAL_CHAPTER_CAP} more)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })()
        )}
      </section>

      {/* ================= JEE QUESTION ARENA DIRECT HOME PANEL ================= */}
      <section id="home-question-arena" className="space-y-4 scroll-mt-20">
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${
          isDark ? 'border-white/[0.08]' : 'border-slate-200'
        }`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
              <h2 className={`text-xl sm:text-2xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                JEE Questions Arena & Mock Simulator
              </h2>
              <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                isDark
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                  : 'bg-cyan-100 text-cyan-800 border-cyan-300'
              }`}>
                2015–2026 Archive
              </span>
            </div>
            <p className={`text-xs sm:text-sm ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              Official JEE Main & Advanced questions bank with live progress donut charts, topic-wise drills, and timed mock simulator.
            </p>
          </div>
          {onOpenArena && (
            <button
              type="button"
              onClick={onOpenArena}
              className={`px-4 py-2 rounded-xl text-xs font-mono font-bold border flex items-center gap-2 transition-colors cursor-pointer self-start sm:self-auto shrink-0 shadow-sm min-h-[42px] ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border-white/[0.1]'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              <span>Full Screen Arena</span>
              <ArrowRight className="w-3.5 h-3.5 text-cyan-500" />
            </button>
          )}
        </div>

        {/* Embedded JEE Questions Arena Component */}
        <div className={`rounded-3xl border overflow-hidden shadow-2xl bg-[#030611] ${
          isDark ? 'border-white/[0.08]' : 'border-slate-300'
        }`}>
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs font-mono text-cyan-400">
                Loading JEE Questions Arena...
              </div>
            }
          >
            <LazyJeeQuestionsArena
              onAskAiTutor={(questionText) => onOpenAiTutor(questionText)}
              onSwitchToLab={() => ALL_CONCEPTS[0] && onSelectConcept(ALL_CONCEPTS[0])}
              isEmbedded={true}
              onOpenFullScreen={onOpenArena}
            />
          </Suspense>
        </div>
      </section>

      {/* Dedicated Downloadable PDF Formula Sheets Section */}
      <Suspense
        fallback={
          <div className="p-8 rounded-2xl border border-white/[0.08] text-center text-xs font-mono text-zinc-400">
            Loading Chapter PDF Sheets...
          </div>
        }
      >
        <LazyChapterPdfSection
          onSelectConcept={onSelectConcept}
          onOpenPdfModal={onOpenPdfModal}
        />
      </Suspense>

      {/* ================= ULTRA-ELEVATED FOUNDED BY SANJAY PANEL ================= */}
      <section
        id="home-founder-section"
        className={`relative overflow-hidden rounded-3xl border p-5 sm:p-10 transition-colors shadow-2xl scroll-mt-20 ${
          isCyberpunk
            ? 'bg-gradient-to-br from-[#030714] via-[#06142e] to-[#02050f] border-cyan-400/40 shadow-[0_0_50px_rgba(0,240,255,0.18)]'
            : isDark
            ? 'bg-gradient-to-br from-[#0d1224] via-[#090d1a] to-[#05070e] border-cyan-500/30 shadow-[0_0_50px_rgba(0,0,0,0.7)]'
            : 'bg-gradient-to-br from-cyan-50/95 via-sky-50/70 to-indigo-50/90 border-cyan-300/80 shadow-2xl shadow-cyan-100'
        }`}
      >
        {/* Glow ambient background mesh & Cyber scanlines (radial gradients for zero blur repaints) */}
        <div
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(6, 182, 212, 0.16) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(99, 102, 241, 0.16) 0%, transparent 70%)' }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-500/10 via-transparent to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#00f0ff08_1px,transparent_1px),linear-gradient(to_bottom,#00f0ff08_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none opacity-40" />

        <div className="relative z-10 space-y-8">
          {/* Header & Founder Monogram */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 pb-6 border-b border-cyan-500/20">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 sm:gap-6 min-w-0">
              {/* Orbital Ring Avatar */}
              <div className="relative shrink-0 group anim-harmonic-float">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-tr from-cyan-400 via-blue-600 to-indigo-600 flex items-center justify-center text-slate-950 font-black text-2xl sm:text-3xl shadow-xl shadow-cyan-500/40 ring-4 ring-cyan-400/30 group-hover:ring-cyan-300 transition-[box-shadow] duration-300 relative">
                  SJ
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-400 rounded-full border-2 border-slate-950 animate-ping" />
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-400 rounded-full border-2 border-slate-950" />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-slate-950 p-1.5 rounded-xl shadow-md flex items-center justify-center ring-2 ring-slate-950" title="Verified Creator & Physics Architect">
                  <ShieldCheck className="w-4 h-4 text-slate-950 fill-current" />
                </div>
              </div>

              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest border flex items-center gap-1.5 ${
                    isCyberpunk
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-400/50 shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                      : isDark
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-cyan-100 text-cyan-800 border-cyan-300 shadow-xs'
                  }`}>
                    <Sparkles className="w-3 h-3 text-cyan-400 animate-spin" />
                    Founded by Sanjay
                  </span>
                  <h3 className={`text-2xl sm:text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Sanjay.J
                  </h3>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${
                    isDark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 shadow-xs' : 'bg-emerald-100 text-emerald-900 border-emerald-300 shadow-xs'
                  }`}>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Chief Physics Architect &amp; Simulation Engineer
                  </span>
                </div>

                <p className={`text-xs sm:text-sm font-medium ${isDark ? 'text-cyan-200/90' : 'text-cyan-900'}`}>
                  JEE Main &amp; Advanced 3D Spatial Interactive Framework • Conceived &amp; Engineered by Sanjay.J
                </p>

                {/* Micro Tech Tags */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {[
                    { label: 'Three.js WebGL', icon: '🌐' },
                    { label: 'Rapier Physics WASM', icon: '⚡' },
                    { label: 'KaTeX MathML Engine', icon: '📐' },
                    { label: '60 FPS Vector Resolvers', icon: '🎯' },
                    { label: '2014-2026 PYQ Shift Intelligence', icon: '📊' },
                  ].map((tech) => (
                    <span
                      key={tech.label}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1 transition-[transform,border-color,color] hover:scale-105 ${
                        isCyberpunk
                          ? 'bg-[#061026] text-zinc-300 border-cyan-500/25 hover:border-cyan-400 hover:text-cyan-300'
                          : isDark
                          ? 'bg-[#121422] text-zinc-300 border-white/10 hover:border-white/20'
                          : 'bg-white text-slate-700 border-slate-200 shadow-2xs hover:border-cyan-400'
                      }`}
                    >
                      <span>{tech.icon}</span>
                      <span>{tech.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Action Triggers */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={() => ALL_CONCEPTS[0] && onSelectConcept(ALL_CONCEPTS[0])}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 hover:from-cyan-300 hover:to-blue-400 text-white font-black text-xs shadow-lg shadow-cyan-500/30 transition-[transform,box-shadow,background-color] flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] min-h-[42px]"
              >
                <Compass className="w-4 h-4" />
                <span>Launch 3D Lab</span>
              </button>

              <button
                type="button"
                onClick={onOpenAnalytics}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border font-bold text-xs transition-colors flex items-center justify-center gap-2 min-h-[42px] ${
                  isDark
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30 shadow-xs'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                }`}
              >
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>Weightage Hub</span>
              </button>

              <button
                type="button"
                onClick={() => (onOpenPdfModal ? onOpenPdfModal() : onOpenFormulaHub())}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border font-bold text-xs transition-colors flex items-center justify-center gap-2 min-h-[42px] ${
                  isDark
                    ? 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border-white/[0.1]'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 shadow-2xs'
                }`}
              >
                <Download className="w-4 h-4 text-cyan-400" />
                <span>PDF Sheets</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFounderManifesto(!showFounderManifesto)}
                className={`flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl border font-bold text-xs transition-colors flex items-center justify-center gap-1.5 min-h-[42px] ${
                  showFounderManifesto
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/20'
                    : isDark
                    ? 'bg-cyan-950/30 hover:bg-cyan-900/40 text-cyan-300 border-cyan-500/30'
                    : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                }`}
                title="View Sanjay's Architectural Blueprint & Physics Thesis"
              >
                <Code className="w-4 h-4" />
                <span>{showFounderManifesto ? 'Hide Blueprint' : 'Architect Manifesto'}</span>
              </button>
            </div>
          </div>

          {/* Key Metrics Strip (4 Live Highlights) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {[
              { label: 'Interactive 3D Syllabus', val: `${ALL_CONCEPTS.length} Interactive Labs`, sub: 'Full 3D Apparatus Coverage', color: isDark ? 'text-cyan-400' : 'text-cyan-700' },
              { label: 'Client Physics Simulation', val: '60 FPS WASM', sub: 'Zero Lag Euler Integrators', color: isDark ? 'text-emerald-400' : 'text-emerald-700' },
              { label: 'Parametric Solvers', val: '150+ Calculators', sub: 'Live KaTeX LaTeX Evaluation', color: isDark ? 'text-purple-400' : 'text-purple-700' },
              { label: 'Historical Exam Depth', val: '12-Year PYQs', sub: '2014-2026 NTA Shift Matrix', color: isDark ? 'text-amber-400' : 'text-amber-700' },
            ].map((m) => (
              <div
                key={m.label}
                className={`p-3.5 sm:p-4 rounded-2xl border transition-colors ${
                  isCyberpunk
                    ? 'bg-[#050c1e]/90 border-cyan-500/25 shadow-xs'
                    : isDark
                    ? 'bg-[#101322]/80 border-white/[0.08]'
                    : 'bg-white/90 border-cyan-200/80 shadow-xs'
                }`}
              >
                <div className={`text-base sm:text-lg font-black tracking-tight ${m.color}`}>
                  {m.val}
                </div>
                <div className={`text-xs font-bold mt-0.5 ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                  {m.label}
                </div>
                <div className={`text-[10px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                  {m.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Vision Quote Block */}
          <div className={`p-4 sm:p-5 rounded-2xl border relative ${
            isDark ? 'bg-black/50 border-white/[0.08]' : 'bg-white/90 border-cyan-200/80 shadow-xs'
          }`}>
            <Quote className="w-8 h-8 text-cyan-400/30 absolute top-3 right-3 pointer-events-none" />
            <p className={`text-sm sm:text-base leading-relaxed italic pr-10 sm:pr-12 ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
              &ldquo;When you can visualize vectors rotating in 3D space, feel momentum transfers through real-time collisions, and inspect the phase lag in an AC circuit dynamically, physics transforms from an intimidating test into pure intuition.&rdquo;
            </p>
            <div className={`mt-2.5 text-xs font-black flex items-center gap-2 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
              <span>— Sanjay.J, Founder &amp; Chief Physics Architect</span>
              <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-cyan-400' : 'bg-cyan-700'}`} />
            </div>
          </div>

          {/* Expandable Architect Manifesto / Pedagogical Blueprint */}
          {showFounderManifesto && (
            <div
              className={`p-5 sm:p-6 rounded-2xl border space-y-4 animate-in fade-in zoom-in-95 duration-200 ${
                isCyberpunk
                  ? 'bg-[#040a1c] border-cyan-500/40 shadow-[0_0_30px_rgba(0,240,255,0.15)]'
                  : isDark
                  ? 'bg-[#0e111e] border-cyan-500/30 shadow-xl'
                  : 'bg-white border-cyan-300 shadow-xl'
              }`}
            >
              <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${
                isDark ? 'border-white/10' : 'border-slate-200'
              }`}>
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                    isDark ? 'bg-cyan-500/20 text-cyan-300' : 'bg-cyan-100 text-cyan-800'
                  }`}>
                    <Terminal className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className={`text-sm font-black flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Sanjay's Engineering Blueprint &amp; Pedagogical Thesis
                    </h4>
                    <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                      Foundational design patterns behind the 3D WebGL physics engine and JEE coaching syllabus
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const manifestoText = `JEE Main & Advanced 3D Interactive Lab Directory
Founded and Engineered by Sanjay.J
Architectural Principles:
1. Spatial 3D Calculus: Transforming 2D static diagrams into tactile 360° orbital manifolds.
2. Numerical Precision: Client-side Verlet & Euler solvers executing at 60 FPS without server latency.
3. Parametric LaTeX Grounding: Real-time LaTeX re-rendering with dynamic boundary conditions.
4. PYQ Intelligence: Grounded on 12-year shift trends (2014-2026).`;
                    void copyToClipboard(manifestoText).then((ok) => {
                      if (!ok) return;
                      setCopiedManifesto(true);
                      if (manifestoTimerRef.current) clearTimeout(manifestoTimerRef.current);
                      manifestoTimerRef.current = setTimeout(() => setCopiedManifesto(false), 2500);
                    });
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors self-start sm:self-auto ${
                    copiedManifesto
                      ? isDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : isDark ? 'bg-white/10 hover:bg-white/15 text-zinc-200 border-white/10' : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  }`}
                >
                  {copiedManifesto ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedManifesto ? 'Copied Specs!' : 'Copy Architecture Specs'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className={`p-4 rounded-xl border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                  <h5 className={`font-bold mb-1.5 flex items-center gap-1.5 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
                    <span>1. Why 2D Chalkboards Fail</span>
                  </h5>
                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-slate-600'}`}>
                    JEE Advanced problems rarely live in 1D. Concepts like rolling with slipping, angular momentum conservation about moving axes, and 3D electromagnetic induction demand dynamic visualization of coordinate frames and non-orthogonal vector projections.
                  </p>
                </div>

                <div className={`p-4 rounded-xl border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                  <h5 className={`font-bold mb-1.5 flex items-center gap-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    <span>2. 60 FPS Numerical Integration</span>
                  </h5>
                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-slate-600'}`}>
                    Rather than relying on static formulas, every simulation runs numerical integration (Euler/Verlet algorithms). Dragging a friction slider dynamically adjusts contact impulses, normal reaction dissipation, and damping curves in real-time.
                  </p>
                </div>

                <div className={`p-4 rounded-xl border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                  <h5 className={`font-bold mb-1.5 flex items-center gap-1.5 ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                    <span>3. PYQ Shift Alignment</span>
                  </h5>
                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-slate-600'}`}>
                    Every apparatus is matched against high-yield questions from the past 12 years of NTA Main and IIT Advanced papers, highlighting trap answers, boundary pitfalls, and quick dimensional verification techniques.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 4 Architectural Pillars Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`p-4 rounded-2xl border transition-[transform,border-color,box-shadow] hover:scale-[1.02] ${
              isCyberpunk
                ? 'bg-[#050e22] border-cyan-500/25 hover:border-cyan-400/50 hover:shadow-[0_0_20px_rgba(0,240,255,0.15)]'
                : isDark
                ? 'bg-[#111320] border-cyan-500/20 hover:border-cyan-500/40'
                : 'bg-white border-cyan-200/80 shadow-xs hover:border-cyan-400'
            }`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-sm shadow-xs">
                  🌐
                </div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Tactile 3D Calculus
                </h4>
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                360° orbital control, vector resolution (v&#8407;&#8339;, v&#8407;&#8345;, a&#8407;&#8345;, a&#8407;&#8337;), curvature radius &rho;, and dynamic force vectors.
              </p>
            </div>

            <div className={`p-4 rounded-2xl border transition-[transform,border-color,box-shadow] hover:scale-[1.02] ${
              isCyberpunk
                ? 'bg-[#050e22] border-emerald-500/25 hover:border-emerald-400/50 hover:shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                : isDark
                ? 'bg-[#111320] border-emerald-500/20 hover:border-emerald-500/40'
                : 'bg-white border-emerald-200/80 shadow-xs hover:border-emerald-400'
            }`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm shadow-xs">
                  ⚡
                </div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Rapier WASM Engine
                </h4>
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                True 60 FPS numerical physics with ragdoll kinematics, impulse collision dynamics, and kinetic friction dissipation.
              </p>
            </div>

            <div className={`p-4 rounded-2xl border transition-[transform,border-color,box-shadow] hover:scale-[1.02] ${
              isCyberpunk
                ? 'bg-[#050e22] border-indigo-500/25 hover:border-indigo-400/50 hover:shadow-[0_0_20px_rgba(99,102,241,0.15)]'
                : isDark
                ? 'bg-[#111320] border-indigo-500/20 hover:border-indigo-500/40'
                : 'bg-white border-indigo-200/80 shadow-xs hover:border-indigo-400'
            }`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-sm shadow-xs">
                  📐
                </div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  150+ Parametric Solvers
                </h4>
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                Live parametric formula solvers with dynamic LaTeX rendering, unit dimensional verification, and negative-marking trap alerts.
              </p>
            </div>

            <div className={`p-4 rounded-2xl border transition-[transform,border-color,box-shadow] hover:scale-[1.02] ${
              isCyberpunk
                ? 'bg-[#050e22] border-amber-500/25 hover:border-amber-400/50 hover:shadow-[0_0_20px_rgba(245,158,11,0.15)]'
                : isDark
                ? 'bg-[#111320] border-amber-500/20 hover:border-amber-500/40'
                : 'bg-white border-amber-200/80 shadow-xs hover:border-amber-400'
            }`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-sm shadow-xs">
                  🎯
                </div>
                <h4 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  12-Yr PYQ Intelligence
                </h4>
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                12-year PYQ frequency heatmaps, priority scoring tiers (Tiers 1-3), and personalized target score planners.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export const HomePage = React.memo(HomePageComponent);
