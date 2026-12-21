import React, { useState, useMemo, useEffect, useRef, useDeferredValue } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ALL_CONCEPTS, isClass11Chapter, isClass12Chapter } from '../../data/allConcepts';
import { PhysicsConcept, SpecialCase } from '../../types';
import { Latex } from './Latex';
import { isPureLatexExpression } from '../../utils/latexPreprocessor';
import { copyToClipboard } from '../../utils/clipboard';
import { generateChapterPdf } from '../../utils/pdfGenerator';
import {
  loadStudyProgress,
  makeFormulaKey,
  toggleBookmarkedFormula,
  toggleBookmarkedCase,
  toggleWeakFormula,
  recordStudyAction,
  buildChapterRevisionMarkdown,
  buildSavedRevisionMarkdown,
  downloadMarkdownFile,
  STUDY_PROGRESS_EVENT,
  type StudyProgressState,
} from '../../utils/studyProgress';
import {
  Search,
  X,
  BookOpen,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  Zap,
  Flame,
  Atom,
  Eye,
  Activity,
  Ruler,
  AlertTriangle,
  ArrowRight,
  Download,
  CheckCircle2,
  Bookmark,
  Flag,
  FileDown,
} from 'lucide-react';

interface FormulaDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectConcept: (concept: PhysicsConcept, preset?: Record<string, number>) => void;
}

export const FormulaDirectoryModal: React.FC<FormulaDirectoryModalProps> = ({
  isOpen,
  onClose,
  onSelectConcept,
}) => {
  const [viewMode, setViewMode] = useState<'formulas' | 'cases' | 'saved'>('formulas');
  const [savedFilter, setSavedFilter] = useState<'all' | 'weak'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<'all' | 'class-11' | 'class-12'>('all');
  const [visibleGroupCount, setVisibleGroupCount] = useState(6);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const [downloadingChapterId, setDownloadingChapterId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [studyProgress, setStudyProgress] = useState<StudyProgressState>(() => loadStudyProgress());

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dlResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3600);
  };

  useEffect(() => {
    const sync = () => setStudyProgress(loadStudyProgress());
    window.addEventListener(STUDY_PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(STUDY_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (dlResetTimerRef.current) clearTimeout(dlResetTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setStudyProgress(loadStudyProgress());
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleDownloadChapterPdf = (chapterId: string) => {
    setDownloadingChapterId(chapterId);
    try {
      const res = generateChapterPdf(chapterId);
      setStudyProgress(recordStudyAction(chapterId));
      showToast(`Saved ${res.fileName}`);
    } catch (e) {
      console.error(e);
      showToast('Could not generate PDF sheet right now.');
    } finally {
      if (dlResetTimerRef.current) clearTimeout(dlResetTimerRef.current);
      dlResetTimerRef.current = setTimeout(() => setDownloadingChapterId(null), 400);
    }
  };

  const handleExportChapterMarkdown = (chapterId: string, label: string) => {
    const concepts = ALL_CONCEPTS.filter((c) => c.chapterId === chapterId);
    if (concepts.length === 0) return;
    const md = buildChapterRevisionMarkdown(label, concepts);
    downloadMarkdownFile(`${chapterId}-revision-notes.md`, md);
    setStudyProgress(recordStudyAction(chapterId));
    showToast(`Exported ${chapterId}-revision-notes.md`);
  };

  const allFormulas = useMemo(() => {
    const list: {
      formula: { name: string; latex: string; explanation: string; keyVariables?: string[] };
      concept: PhysicsConcept;
      index: number;
      key: string;
    }[] = [];
    ALL_CONCEPTS.forEach((c) => {
      c.formulas.forEach((f, idx) => {
        list.push({ formula: f, concept: c, index: idx, key: makeFormulaKey(c.id, idx) });
      });
    });
    return list;
  }, []);

  const allCases = useMemo(() => {
    const list: { caseItem: SpecialCase; concept: PhysicsConcept }[] = [];
    ALL_CONCEPTS.forEach((c) => {
      const cases = c.specialCases || c.coachingModule?.subtopics.flatMap((st) => st.cases) || [];
      cases.forEach((cs) => list.push({ caseItem: cs, concept: c }));
    });
    return list;
  }, []);

  useEffect(() => {
    setVisibleGroupCount(6);
  }, [viewMode, savedFilter, selectedCategory, selectedClass, deferredSearchQuery]);

  const bookmarkedFormulaSet = useMemo(
    () => new Set(studyProgress.bookmarkedFormulaKeys),
    [studyProgress.bookmarkedFormulaKeys]
  );

  const weakFormulaSet = useMemo(
    () => new Set(studyProgress.weakFormulaKeys),
    [studyProgress.weakFormulaKeys]
  );

  const bookmarkedCaseSet = useMemo(
    () => new Set(studyProgress.bookmarkedCaseIds),
    [studyProgress.bookmarkedCaseIds]
  );

  const savedFormulaItems = useMemo(() => {
    return allFormulas.filter((item) => {
      if (savedFilter === 'weak') return weakFormulaSet.has(item.key);
      return bookmarkedFormulaSet.has(item.key) || weakFormulaSet.has(item.key);
    });
  }, [allFormulas, bookmarkedFormulaSet, weakFormulaSet, savedFilter]);

  const savedCaseItems = useMemo(() => {
    if (savedFilter === 'weak') return [];
    return allCases.filter((item) => bookmarkedCaseSet.has(item.caseItem.id));
  }, [allCases, bookmarkedCaseSet, savedFilter]);

  const totalSavedCount = useMemo(() => {
    const uniqueFormulaKeys = new Set([
      ...studyProgress.bookmarkedFormulaKeys,
      ...studyProgress.weakFormulaKeys,
    ]);
    return uniqueFormulaKeys.size + studyProgress.bookmarkedCaseIds.length;
  }, [studyProgress]);

  const handleExportSavedNotes = () => {
    const weakSet = new Set(studyProgress.weakFormulaKeys);
    const md = buildSavedRevisionMarkdown(
      savedFormulaItems.map((item) => ({
        concept: item.concept,
        name: item.formula.name,
        latex: item.formula.latex,
        explanation: item.formula.explanation,
        isWeak: weakSet.has(item.key),
      })),
      savedCaseItems
    );
    downloadMarkdownFile('saved-physics-revision-sheet.md', md);
    setStudyProgress(recordStudyAction());
    showToast('Exported saved-physics-revision-sheet.md');
  };

  const matchClass = (chapterId: string) => {
    if (selectedClass === 'class-11') return isClass11Chapter(chapterId);
    if (selectedClass === 'class-12') return isClass12Chapter(chapterId);
    return true;
  };

  const categories = useMemo(() => {
    const source =
      viewMode === 'formulas' ? allFormulas : viewMode === 'cases' ? allCases : [...savedFormulaItems, ...savedCaseItems];
    const getCount = (catId: string) =>
      source.filter(
        (item) => (catId === 'all' || item.concept.category === catId) && matchClass(item.concept.chapterId)
      ).length;

    return [
      { id: 'all', label: 'All Chapters', count: getCount('all'), icon: BookOpen },
      { id: 'mechanics', label: 'Mechanics', count: getCount('mechanics'), icon: Atom },
      { id: 'thermal', label: 'Thermal', count: getCount('thermal'), icon: Flame },
      { id: 'electromagnetism', label: 'Electrodynamics', count: getCount('electromagnetism'), icon: Zap },
      { id: 'waves-oscillations', label: 'Waves & SHM', count: getCount('waves-oscillations'), icon: Activity },
      { id: 'optics', label: 'Optics', count: getCount('optics'), icon: Eye },
      { id: 'modern', label: 'Modern Physics', count: getCount('modern'), icon: Sparkles },
      { id: 'experimental', label: 'Experimental', count: getCount('experimental'), icon: Ruler },
    ];
  }, [allFormulas, allCases, savedFormulaItems, savedCaseItems, viewMode, selectedClass]);

  const filteredFormulas = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase().trim();
    const list = viewMode === 'saved' ? savedFormulaItems : allFormulas;
    return list.filter((item) => {
      if (selectedCategory !== 'all' && item.concept.category !== selectedCategory) return false;
      if (!matchClass(item.concept.chapterId)) return false;
      if (!q) return true;
      return (
        item.formula.name.toLowerCase().includes(q) ||
        item.formula.latex.toLowerCase().includes(q) ||
        item.formula.explanation.toLowerCase().includes(q) ||
        item.concept.title.toLowerCase().includes(q) ||
        item.concept.topic.toLowerCase().includes(q)
      );
    });
  }, [allFormulas, savedFormulaItems, viewMode, selectedCategory, selectedClass, deferredSearchQuery]);

  const groupedFormulas = useMemo(() => {
    const map = new Map<string, { concept: PhysicsConcept; items: typeof filteredFormulas }>();
    filteredFormulas.forEach((item) => {
      const existing = map.get(item.concept.id);
      if (existing) existing.items.push(item);
      else map.set(item.concept.id, { concept: item.concept, items: [item] });
    });
    return Array.from(map.values());
  }, [filteredFormulas]);

  const filteredCases = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase().trim();
    const list = viewMode === 'saved' ? savedCaseItems : allCases;
    return list.filter((item) => {
      if (selectedCategory !== 'all' && item.concept.category !== selectedCategory) return false;
      if (!matchClass(item.concept.chapterId)) return false;
      if (!q) return true;
      return (
        item.caseItem.title.toLowerCase().includes(q) ||
        item.caseItem.description.toLowerCase().includes(q) ||
        item.caseItem.conditionLatex.toLowerCase().includes(q) ||
        item.caseItem.formulaLatex.toLowerCase().includes(q) ||
        item.concept.title.toLowerCase().includes(q)
      );
    });
  }, [allCases, savedCaseItems, viewMode, selectedCategory, selectedClass, deferredSearchQuery]);

  const groupedCases = useMemo(() => {
    const map = new Map<string, { concept: PhysicsConcept; items: typeof filteredCases }>();
    filteredCases.forEach((item) => {
      const existing = map.get(item.concept.id);
      if (existing) existing.items.push(item);
      else map.set(item.concept.id, { concept: item.concept, items: [item] });
    });
    return Array.from(map.values());
  }, [filteredCases]);

  const handleCopy = async (latex: string, id: string) => {
    const ok = await copyToClipboard(latex);
    if (ok) {
      setCopiedIndex(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedIndex(null), 1800);
    }
  };

  const selectedCategoryObj = categories.find((c) => c.id === selectedCategory) || categories[0];

  const renderFormulaCard = (item: (typeof allFormulas)[number]) => {
    const isCopied = copiedIndex === item.key;
    const isSaved = bookmarkedFormulaSet.has(item.key);
    const isWeak = weakFormulaSet.has(item.key);

    return (
      <article
        key={item.key}
        className={`nemo-lazy-card min-w-0 p-4 rounded-2xl bg-[#101520] border transition-colors flex flex-col justify-between ${
          isWeak
            ? 'border-amber-400/40'
            : isSaved
            ? 'border-sky-400/35'
            : 'border-white/[0.08] hover:border-white/[0.18]'
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-100 leading-snug">
              <Latex>{item.formula.name}</Latex>
            </h4>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setStudyProgress(toggleWeakFormula(item.concept.id, item.index))}
                title={isWeak ? 'Remove Needs Review flag' : 'Mark as Needs Review'}
                aria-label={isWeak ? 'Remove Needs Review flag' : 'Mark as Needs Review'}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  isWeak
                    ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                    : 'bg-white/[0.03] text-slate-400 hover:text-amber-200 border-transparent hover:border-white/[0.1]'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setStudyProgress(toggleBookmarkedFormula(item.concept.id, item.index))}
                title={isSaved ? 'Remove bookmark' : 'Bookmark formula'}
                aria-label={isSaved ? 'Remove bookmark' : 'Bookmark formula'}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-sky-500/15 text-sky-300 border-sky-400/35'
                    : 'bg-white/[0.03] text-slate-400 hover:text-sky-200 border-transparent hover:border-white/[0.1]'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => handleCopy(item.formula.latex, item.key)}
                title="Copy LaTeX"
                aria-label="Copy LaTeX formula"
                className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.09] text-slate-400 hover:text-white border border-transparent hover:border-white/[0.1] transition-colors cursor-pointer"
              >
                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Calm single-bordered textbook equation stage */}
          <div className="px-3.5 py-3 rounded-xl bg-[#080c14] border border-white/[0.07] flex items-center justify-center overflow-x-auto nemo-scroll">
            <Latex math={item.formula.latex} displayMode className="text-sm sm:text-base text-slate-100" />
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            <Latex>{item.formula.explanation}</Latex>
          </p>

          {item.formula.keyVariables && item.formula.keyVariables.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-400">
              <span className="text-slate-500 font-medium">Symbols:</span>
              {item.formula.keyVariables.map((v, i) => (
                <span key={i} className="px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-200">
                  <Latex>{v}</Latex>
                </span>
              ))}
            </div>
          )}

          {item.concept.jeeMain?.trapAlerts?.[0] && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/[0.07] border-l-2 border-amber-400/70 text-[11px] text-amber-100/90 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                <strong className="text-amber-300 font-semibold">Exam Trap:</strong>{' '}
                <Latex>{item.concept.jeeMain.trapAlerts[0]}</Latex>
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
          <span className="text-slate-400 truncate">
            {isWeak ? 'Flagged for review' : item.concept.badge}
          </span>
          <button
            type="button"
            onClick={() => {
              onSelectConcept(item.concept);
              onClose();
            }}
            className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-medium cursor-pointer shrink-0"
          >
            <span>Open Lab</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </article>
    );
  };

  const renderCaseCard = (item: (typeof allCases)[number]) => {
    const isSaved = bookmarkedCaseSet.has(item.caseItem.id);
    return (
      <article
        key={item.caseItem.id}
        className={`nemo-lazy-card min-w-0 p-4 rounded-2xl bg-[#101520] border transition-colors flex flex-col justify-between ${
          isSaved ? 'border-sky-400/35' : 'border-white/[0.08] hover:border-white/[0.18]'
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
                {item.caseItem.categoryTag || 'Boundary Case'}
              </span>
              <h4 className="text-sm font-semibold text-slate-100 leading-snug">
                <Latex>{item.caseItem.title}</Latex>
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setStudyProgress(toggleBookmarkedCase(item.caseItem.id))}
              title={isSaved ? 'Remove bookmark' : 'Bookmark case'}
              aria-label={isSaved ? 'Remove bookmark' : 'Bookmark case'}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                isSaved
                  ? 'bg-sky-500/15 text-sky-300 border-sky-400/35'
                  : 'bg-white/[0.03] text-slate-400 hover:text-sky-200 border-transparent hover:border-white/[0.1]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>

          <div className="bg-[#080c14] p-3 rounded-xl border border-white/[0.07] space-y-2">
            <div className="text-xs text-slate-200 flex items-center gap-2 overflow-x-auto nemo-scroll">
              <span className="text-slate-500 text-[10px] uppercase font-semibold shrink-0">When</span>
              {isPureLatexExpression(item.caseItem.conditionLatex) ? (
                <Latex math={item.caseItem.conditionLatex} className="text-sky-200" />
              ) : (
                <Latex className="text-sky-200">{item.caseItem.conditionLatex}</Latex>
              )}
            </div>
            <div className="text-xs text-slate-100 border-t border-white/[0.06] pt-2 flex items-center gap-2 overflow-x-auto nemo-scroll">
              <span className="text-slate-500 text-[10px] uppercase font-semibold shrink-0">Result</span>
              {isPureLatexExpression(item.caseItem.formulaLatex) ? (
                <Latex math={item.caseItem.formulaLatex} className="text-white" />
              ) : (
                <Latex className="text-white">{item.caseItem.formulaLatex}</Latex>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            <Latex>{item.caseItem.description}</Latex>
          </p>

          {item.caseItem.jeeTrapAlert && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/[0.07] border-l-2 border-rose-400/70 text-[11px] text-rose-100/90 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                <strong className="text-rose-300 font-semibold">Exam Trap:</strong>{' '}
                <Latex>{item.caseItem.jeeTrapAlert}</Latex>
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-400 truncate">{item.concept.title}</span>
          <button
            type="button"
            onClick={() => {
              onSelectConcept(item.concept, item.caseItem.parameterPreset);
              onClose();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-sky-500/20 text-sky-200 border border-white/[0.08] font-medium transition-colors cursor-pointer shrink-0"
          >
            <span>Simulate Case</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="formula-hub-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-7xl h-[92dvh] max-h-[920px] min-h-0 bg-[#0b0e16] border border-white/[0.11] rounded-2xl flex flex-col shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100"
          >
            {/* Calm Studio Header */}
            <header className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-[#0f131e] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/12 border border-sky-400/25 text-sky-300 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h2 id="formula-hub-title" className="text-base font-semibold text-white tracking-tight truncate">
                      Formula Hub &amp; Notes
                    </h2>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      {studyProgress.streakDays}d streak
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    Textbook equations, special cases, saved bookmarks, and revision exports
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <div className="flex items-center gap-0.5 bg-[#080b12] p-1 rounded-xl border border-white/[0.08]">
                  {(
                    [
                      { id: 'formulas', label: `Formulas (${allFormulas.length})` },
                      { id: 'cases', label: `Cases (${allCases.length})` },
                      { id: 'saved', label: `Saved (${totalSavedCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewMode(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        viewMode === tab.id
                          ? 'bg-sky-500/18 text-sky-200 border border-sky-400/30'
                          : 'text-slate-400 hover:text-slate-100 border border-transparent'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] border border-white/[0.08] transition-colors cursor-pointer"
                  title="Close (Esc)"
                  aria-label="Close Formula Hub"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Master-Detail Body */}
            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
              {/* Left Sidebar */}
              <aside className="w-full md:w-60 lg:w-64 max-h-[30dvh] md:max-h-none min-h-0 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#0d111a] flex flex-col shrink-0">
                <div className="p-3 border-b border-white/[0.06] shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search formulas ( / )"
                      className="w-full pl-8 pr-7 py-2 bg-[#080b12] border border-white/[0.09] rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400/60 transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 p-1 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-2 border-b border-white/[0.06] shrink-0">
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#080b12] border border-white/[0.06]">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'class-11', label: '11th' },
                        { id: 'class-12', label: '12th' },
                      ] as const
                    ).map((cls) => (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => setSelectedClass(cls.id)}
                        className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          selectedClass === cls.id
                            ? 'bg-white/[0.1] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {cls.label}
                      </button>
                    ))}
                  </div>
                </div>

                <nav className="flex-1 min-h-0 overflow-y-auto nemo-scroll p-2 space-y-0.5">
                  {categories.map((cat) => {
                    const Icon = cat.icon;
                    const active = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/14 text-sky-200 border border-sky-400/25 font-medium'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{cat.label}</span>
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">{cat.count}</span>
                      </button>
                    );
                  })}
                </nav>
              </aside>

              {/* Main Content */}
              <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#090c13] overflow-hidden">
                {/* Sub-header Bar */}
                <div className="px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#0c1018] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">{selectedCategoryObj.label}</span>
                    {viewMode === 'saved' && (
                      <div className="flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          onClick={() => setSavedFilter('all')}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                            savedFilter === 'all'
                              ? 'bg-sky-500/18 text-sky-200'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          All Saved
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavedFilter('weak')}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                            savedFilter === 'weak'
                              ? 'bg-amber-500/18 text-amber-200'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Needs Review ({studyProgress.weakFormulaKeys.length})
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {viewMode === 'saved' && totalSavedCount > 0 && (
                      <button
                        type="button"
                        onClick={handleExportSavedNotes}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 text-xs font-medium cursor-pointer transition-colors"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Export Notes (.md)</span>
                      </button>
                    )}
                    <span className="text-xs text-slate-400">
                      {viewMode === 'cases'
                        ? `${filteredCases.length} cases`
                        : viewMode === 'saved'
                        ? `${filteredFormulas.length + filteredCases.length} saved`
                        : `${filteredFormulas.length} formulas`}
                    </span>
                  </div>
                </div>

                {/* Cards Region */}
                <div className="flex-1 min-h-0 overflow-y-auto nemo-scroll p-4 sm:p-6 space-y-7">
                  {viewMode === 'saved' && filteredFormulas.length === 0 && filteredCases.length === 0 ? (
                    <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center space-y-2.5 max-w-sm mx-auto">
                      <Bookmark className="w-9 h-9 text-slate-600" />
                      <p className="text-sm font-medium text-slate-200">
                        {savedFilter === 'weak' ? 'No weak formulas flagged yet' : 'Your revision deck is empty'}
                      </p>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Bookmark any equation or flag a formula as Needs Review to build your own downloadable revision sheet.
                      </p>
                    </div>
                  ) : viewMode === 'cases' ? (
                    groupedCases.length === 0 ? (
                      <div className="text-center py-16 text-sm text-slate-400">No special cases match your filter.</div>
                    ) : (
                      <>
                        {groupedCases.slice(0, visibleGroupCount).map((group) => (
                          <section key={group.concept.id} className="space-y-3">
                            <div className="flex items-center justify-between pb-2 border-b border-white/[0.08] gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[11px] font-medium text-slate-500">
                                  {isClass11Chapter(group.concept.chapterId) ? 'Class 11' : 'Class 12'}
                                </span>
                                <span className="text-slate-600">·</span>
                                <h3 className="text-sm font-semibold text-white truncate">{group.concept.title}</h3>
                              </div>
                              <span className="text-xs text-slate-500">{group.items.length} cases</span>
                            </div>
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                              {group.items.map(renderCaseCard)}
                            </div>
                          </section>
                        ))}
                        {groupedCases.length > visibleGroupCount && (
                          <div className="pt-2 flex justify-center">
                            <button
                              type="button"
                              onClick={() => setVisibleGroupCount((prev) => prev + 6)}
                              className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                            >
                              Show more topics ({groupedCases.length - visibleGroupCount} remaining)
                            </button>
                          </div>
                        )}
                      </>
                    )
                  ) : (
                    <>
                      {groupedFormulas.slice(0, visibleGroupCount).map((group) => (
                        <section key={group.concept.id} className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between pb-2 border-b border-white/[0.08] gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[11px] font-medium text-slate-500">
                                {isClass11Chapter(group.concept.chapterId) ? 'Class 11' : 'Class 12'}
                              </span>
                              <span className="text-slate-600">·</span>
                              <h3 className="text-sm font-semibold text-white truncate">{group.concept.title}</h3>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleExportChapterMarkdown(group.concept.chapterId, group.concept.title)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-200 text-[11px] font-medium transition-colors cursor-pointer"
                                title="Export chapter notes as Markdown + LaTeX"
                              >
                                <FileDown className="w-3 h-3" />
                                <span>.md</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadChapterPdf(group.concept.chapterId)}
                                disabled={downloadingChapterId === group.concept.chapterId}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/14 hover:bg-sky-500/24 border border-sky-400/28 text-sky-200 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                                title="Download printable PDF formula sheet"
                              >
                                <Download className="w-3 h-3" />
                                <span>{downloadingChapterId === group.concept.chapterId ? 'Saving...' : 'PDF'}</span>
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                            {group.items.map(renderFormulaCard)}
                          </div>
                        </section>
                      ))}

                      {groupedFormulas.length > visibleGroupCount && (
                        <div className="pt-2 flex justify-center">
                          <button
                            type="button"
                            onClick={() => setVisibleGroupCount((prev) => prev + 6)}
                            className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                          >
                            Show more topics ({groupedFormulas.length - visibleGroupCount} remaining)
                          </button>
                        </div>
                      )}

                      {viewMode === 'saved' && groupedCases.length > 0 && (
                        <section className="space-y-3 pt-2">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 border-b border-white/[0.08] pb-2">
                            Saved Special Cases
                          </h3>
                          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                            {filteredCases.map(renderCaseCard)}
                          </div>
                        </section>
                      )}

                      {viewMode === 'formulas' && groupedFormulas.length === 0 && (
                        <div className="text-center py-16 text-sm text-slate-400">
                          No formulas match your filter.
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Subtle Toast */}
            <AnimatePresence>
              {toast && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="mx-4 sm:mx-6 my-2 px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-emerald-200 text-xs flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    {toast}
                  </span>
                  <button type="button" onClick={() => setToast(null)} className="text-emerald-300 hover:text-white cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Minimal Studio Footer */}
            <footer className="px-4 sm:px-6 py-2.5 border-t border-white/[0.08] bg-[#0f131e] flex items-center justify-between text-[11px] text-slate-400 shrink-0">
              <span>Saved locally on this device · Press / to search · Esc to close</span>
              <span className="hidden sm:inline">{studyProgress.reviewedChapterIds.length} chapters exported</span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
