import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CHAPTERS, CATEGORIES, ALL_CONCEPTS, isClass11Chapter, isClass12Chapter, CLASS_11_CHAPTER_IDS, CLASS_12_CHAPTER_IDS } from '../../data/allConcepts';
import { JEE_CHAPTER_SHEETS, JeeChapterSheet } from '../../data/jeeFormulaSheetData';
import { CategoryId, PhysicsConcept } from '../../types';
import {
  generateChapterPdf,
  generateMasterCompendiumPdf,
  buildChapterPdfDoc,
  findJeeSheet,
  PdfDocumentResult,
} from '../../utils/pdfGenerator';
import {
  validateChapterSheetData,
} from '../../utils/formulaValidator';
import { preprocessAndWrapFormula } from '../../utils/latexPreprocessor';
import { Latex } from './Latex';
import { useTheme } from '../../context/ThemeContext';
import {
  loadStudyProgress,
  toggleWeakChapter,
  recordStudyAction,
  buildChapterRevisionMarkdown,
  downloadMarkdownFile,
  STUDY_PROGRESS_EVENT,
  type StudyProgressState,
} from '../../utils/studyProgress';
import {
  Download,
  FileText,
  Search,
  X,
  Sparkles,
  BookOpen,
  Atom,
  Flame,
  Zap,
  Activity,
  Eye,
  Ruler,
  Printer,
  ChevronRight,
  ExternalLink,
  Layers,
  ArrowDownToLine,
  Check,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
  FileCheck,
  AlertTriangle,
  RotateCcw,
  CheckCheck,
  Wrench,
  Flag,
  FileDown,
} from 'lucide-react';

const MAX_CLIENT_PDF_CACHE = 12;
const clientPdfPreviewCache = new Map<string, { blob: Blob; pageCount: number; chapterName: string }>();

interface ChapterFormulaPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialChapterId?: string;
  onSelectConcept?: (concept: PhysicsConcept) => void;
}

export const ChapterFormulaPdfModal: React.FC<ChapterFormulaPdfModalProps> = ({
  isOpen,
  onClose,
  initialChapterId,
  onSelectConcept,
}) => {
  useTheme();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<'all' | 'class-11' | 'class-12'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePreviewChapterId, setActivePreviewChapterId] = useState<string>(
    initialChapterId || CHAPTERS[0].id
  );
  const [downloadingChapterId, setDownloadingChapterId] = useState<string | null>(null);
  const [downloadSuccessToast, setDownloadSuccessToast] = useState<{
    fileName: string;
    chapterName: string;
  } | null>(null);

  // View Mode: 'preview' (PDF thumbnail and sheet preview) or 'interactive' (KaTeX interactive guide)
  const [viewMode, setViewMode] = useState<'preview' | 'interactive'>('preview');

  // Preview format: 'sheet' (visual A4 mockup) or 'native' (embedded real vector PDF iframe)
  const [previewRenderType, setPreviewRenderType] = useState<'sheet' | 'native'>('sheet');

  // Page number for multi-page sheet preview
  const [activePage, setActivePage] = useState<number>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  // Generated PDF Document Result for Preview
  const [pdfDocResult, setPdfDocResult] = useState<PdfDocumentResult | null>(null);
  const [isGeneratingDoc, setIsGeneratingDoc] = useState<boolean>(false);
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [studyProgress, setStudyProgress] = useState<StudyProgressState>(() => loadStudyProgress());
  const prevBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const sync = () => setStudyProgress(loadStudyProgress());
    window.addEventListener(STUDY_PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(STUDY_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Pre-generation Validation & Try Again Handler
  const handleValidateAndRetry = () => {
    setIsValidating(true);
    try {
      const result = buildChapterPdfDoc(activePreviewChapterId);
      if (prevBlobUrlRef.current && prevBlobUrlRef.current !== result.blobUrl) {
        try {
          URL.revokeObjectURL(prevBlobUrlRef.current);
        } catch {
          // ignore
        }
      }
      prevBlobUrlRef.current = result.blobUrl;
      setPdfDocResult(result);
      const totalChecked = result.validationReport?.totalFormulasChecked || 0;
      const errorCount = result.validationReport?.errorCount || 0;
      if (errorCount === 0) {
        setValidationNotice(`Pre-generation validation verified: All ${totalChecked} formulas passed regex formatting checks with 0 errors!`);
      } else {
        setValidationNotice(`Validation auto-repaired formulas: ${totalChecked} formulas scanned, remaining errors: ${errorCount}.`);
      }
      setTimeout(() => setValidationNotice(null), 4500);
    } catch (err) {
      console.error('Validation & retry failed:', err);
      setValidationNotice('Validation error occurred while processing formulas.');
      setTimeout(() => setValidationNotice(null), 4000);
    } finally {
      setIsValidating(false);
    }
  };

  // When initialChapterId changes or modal opens
  useEffect(() => {
    if (initialChapterId) {
      setActivePreviewChapterId(initialChapterId);
    }
  }, [initialChapterId, isOpen]);

  // Generate PDF document result for thumbnail/preview whenever activePreviewChapterId changes
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6500);
    setIsGeneratingDoc(true);

    const chapterObj = CHAPTERS.find((c) => c.id === activePreviewChapterId) || CHAPTERS[0];

    const loadPdfPreview = async () => {
      // 0. Instant 0ms cache hit for previously previewed chapters
      const cached = clientPdfPreviewCache.get(activePreviewChapterId);
      if (cached && isMounted) {
        const blobUrl = URL.createObjectURL(cached.blob);
        if (prevBlobUrlRef.current && prevBlobUrlRef.current !== blobUrl) {
          try { URL.revokeObjectURL(prevBlobUrlRef.current); } catch {}
        }
        prevBlobUrlRef.current = blobUrl;
        setPdfDocResult({
          doc: null as any,
          blobUrl,
          fileName: `${activePreviewChapterId}-JEE-Formula-Sheet.pdf`,
          chapterName: cached.chapterName,
          categoryName: chapterObj.category,
          pageCount: cached.pageCount,
          validationReport: undefined,
        });
        setActivePage(1);
        setIsGeneratingDoc(false);
        return;
      }

      // 1. Primary path: Fetch server-side rendered LaTeX PDF with \begin{equation} precision
      try {
        const response = await fetch(
          `/api/pdf/chapter-formula?chapterId=${encodeURIComponent(activePreviewChapterId)}`,
          { signal: controller.signal }
        );
        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('pdf') && isMounted) {
          const blob = await response.blob();
          if (blob.size > 0 && isMounted) {
            const blobUrl = URL.createObjectURL(blob);
            const pageCountHeader = response.headers.get('X-Page-Count');
            const parsedCount = pageCountHeader ? parseInt(pageCountHeader, 10) : 2;
            const pageCount = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 2;
            const chapterNameHeader = response.headers.get('X-Chapter-Name');
            const chapterName = chapterNameHeader ? decodeURIComponent(chapterNameHeader) : chapterObj.name;
            const fileName = `${activePreviewChapterId}-JEE-Formula-Sheet.pdf`;

            if (clientPdfPreviewCache.size >= MAX_CLIENT_PDF_CACHE) {
              const oldest = clientPdfPreviewCache.keys().next().value;
              if (oldest !== undefined) clientPdfPreviewCache.delete(oldest);
            }
            clientPdfPreviewCache.set(activePreviewChapterId, { blob, pageCount, chapterName });

            if (prevBlobUrlRef.current && prevBlobUrlRef.current !== blobUrl) {
              try {
                URL.revokeObjectURL(prevBlobUrlRef.current);
              } catch {
                // ignore
              }
            }
            const jeeSheet = findJeeSheet(chapterObj.id, chapterObj.name);
            const conceptsForChapter = ALL_CONCEPTS.filter((c) => c.chapterId === chapterObj.id);
            const validationReport = validateChapterSheetData(
              chapterObj.id,
              chapterObj.name,
              jeeSheet
                ? {
                    coreFormulas: jeeSheet.coreFormulas,
                    specialCases: jeeSheet.specialCases,
                    shortcuts: jeeSheet.jeeQuickRevision?.shortcuts,
                    traps: jeeSheet.jeeQuickRevision?.trapsAndPitfalls,
                  }
                : {
                    coreFormulas: [
                      {
                        sectionTitle: 'Formulas',
                        items: conceptsForChapter.flatMap((c) =>
                          c.formulas.map((f) => ({
                            name: f.name,
                            formula: f.latex,
                            conditionOrMeaning: f.explanation,
                          }))
                        ),
                      },
                    ],
                    shortcuts: conceptsForChapter.flatMap((c) => c.jeeMain?.keyShortcuts || []),
                    traps: conceptsForChapter.flatMap((c) => c.jeeMain?.trapAlerts || []),
                  }
            );

            prevBlobUrlRef.current = blobUrl;
            setPdfDocResult({
              doc: null as any,
              blobUrl,
              fileName,
              chapterName,
              categoryName: chapterObj.category,
              pageCount,
              validationReport,
            });
            setActivePage(1);
            setIsGeneratingDoc(false);
            return;
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          console.warn('Server PDF preview notice, switching to client renderer:', err);
        }
      } finally {
        window.clearTimeout(timeoutId);
      }

      // 2. Client-side fallback if server endpoint is unreachable, timed out, or offline
      if (isMounted) {
        try {
          const result = buildChapterPdfDoc(activePreviewChapterId);
          if (prevBlobUrlRef.current && prevBlobUrlRef.current !== result.blobUrl) {
            try {
              URL.revokeObjectURL(prevBlobUrlRef.current);
            } catch {
              // ignore
            }
          }
          prevBlobUrlRef.current = result.blobUrl;
          setPdfDocResult(result);
          setActivePage(1);
        } catch (err) {
          console.error('Failed to build PDF preview doc:', err);
          setValidationNotice('Could not build PDF preview for this chapter. Try Interactive KaTeX Guide view.');
        } finally {
          if (isMounted) setIsGeneratingDoc(false);
        }
      }
    };

    loadPdfPreview();

    return () => {
      isMounted = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [activePreviewChapterId, isOpen]);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (prevBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(prevBlobUrlRef.current);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Category Icon Map
  const getCategoryIcon = (catId: CategoryId | string) => {
    switch (catId) {
      case 'mechanics':
        return Atom;
      case 'thermal':
        return Flame;
      case 'electromagnetism':
        return Zap;
      case 'waves-oscillations':
        return Activity;
      case 'optics':
        return Eye;
      case 'modern':
        return Sparkles;
      case 'experimental':
        return Ruler;
      default:
        return BookOpen;
    }
  };

  const totalCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: CHAPTERS.length };
    CATEGORIES.forEach((cat) => {
      counts[cat.id] = CHAPTERS.filter((ch) => ch.category === cat.id).length;
    });
    return counts;
  }, []);

  const handleToggleCategory = (catId: CategoryId | 'all') => {
    if (selectedCategory === catId) {
      setSelectedCategory('all');
    } else {
      setSelectedCategory(catId);
      if (selectedClass !== 'all' && catId !== 'all') {
        const hasChaptersInClass = CHAPTERS.some((ch) => {
          if (ch.category !== catId) return false;
          return selectedClass === 'class-11' ? isClass11Chapter(ch.id) : isClass12Chapter(ch.id);
        });
        if (!hasChaptersInClass) {
          setSelectedClass('all');
        }
      }
      const firstInCat = CHAPTERS.find((ch) => {
        if (catId !== 'all' && ch.category !== catId) return false;
        return true;
      });
      if (firstInCat) setActivePreviewChapterId(firstInCat.id);
    }
  };

  const handleToggleClass = (classId: 'all' | 'class-11' | 'class-12') => {
    const nextClass = selectedClass === classId && classId !== 'all' ? 'all' : classId;
    setSelectedClass(nextClass);
    if (selectedCategory !== 'all' && nextClass !== 'all') {
      const hasChaptersInCat = CHAPTERS.some((ch) => {
        if (ch.category !== selectedCategory) return false;
        return nextClass === 'class-11' ? isClass11Chapter(ch.id) : isClass12Chapter(ch.id);
      });
      if (!hasChaptersInCat) {
        setSelectedCategory('all');
      }
    }
  };

  // Filtered Chapters
  const filteredChapters = useMemo(() => {
    return CHAPTERS.filter((ch) => {
      const matchesCategory = selectedCategory === 'all' || ch.category === selectedCategory;
      let matchesClass = true;
      if (selectedClass === 'class-11') matchesClass = isClass11Chapter(ch.id);
      else if (selectedClass === 'class-12') matchesClass = isClass12Chapter(ch.id);

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q) ||
        ALL_CONCEPTS.some(
          (c) =>
            c.chapterId === ch.id &&
            (c.title.toLowerCase().includes(q) ||
              c.formulas.some((f) => f.name.toLowerCase().includes(q)))
        );

      return matchesCategory && matchesClass && matchesSearch;
    });
  }, [selectedCategory, selectedClass, searchQuery]);

  // Active Preview Chapter and its concepts
  const activeChapter = useMemo(() => {
    const foundInFiltered = filteredChapters.find((ch) => ch.id === activePreviewChapterId);
    if (foundInFiltered) return foundInFiltered;
    return filteredChapters[0] || CHAPTERS.find((ch) => ch.id === activePreviewChapterId) || CHAPTERS[0];
  }, [activePreviewChapterId, filteredChapters]);

  const activeConcepts = useMemo(() => {
    return ALL_CONCEPTS.filter((c) => c.chapterId === activeChapter.id);
  }, [activeChapter]);

  // Match JEE Chapter Sheet data if available
  const activeJeeSheet = useMemo<JeeChapterSheet | undefined>(() => {
    const normId = activeChapter.id.toLowerCase().trim();
    const normName = activeChapter.name.toLowerCase().trim();

    return JEE_CHAPTER_SHEETS.find((s) => {
      if (s.id.toLowerCase() === normId) return true;
      if (s.name.toLowerCase() === normName) return true;
      if (s.aliases.some((a) => a.toLowerCase() === normId || a.toLowerCase() === normName)) return true;
      if (normId.includes(s.id) || s.id.includes(normId)) return true;
      return false;
    });
  }, [activeChapter]);

  // Total pages estimated (minimum 2 for a full sheet)
  const totalPages = useMemo(() => {
    return Math.max(2, pdfDocResult?.pageCount || 2);
  }, [pdfDocResult]);

  // Handle Individual Chapter Download via Server-Side LaTeX-to-PDF Engine with timeout + client fallback
  const handleDownloadChapter = async (chapterId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDownloadingChapterId(chapterId);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch('/api/pdf/chapter-formula', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterId }),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('pdf')) {
        const blob = await response.blob();
        if (blob.size === 0) throw new Error('Empty PDF payload received');

        const contentDisposition = response.headers.get('Content-Disposition') || '';
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        const fileName = match ? match[1] : `${chapterId}-JEE-Formula-Sheet.pdf`;
        const chapterNameHeader = response.headers.get('X-Chapter-Name');
        const chapterObj = CHAPTERS.find((c) => c.id === chapterId) || activeChapter;
        const chapterName = chapterNameHeader ? decodeURIComponent(chapterNameHeader) : chapterObj.name;

        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL(downloadUrl);
          } catch {
            // ignore
          }
        }, 10000);

        setDownloadSuccessToast({
          fileName,
          chapterName,
        });
      } else {
        console.warn('Server PDF renderer non-PDF or non-200 response, using client generator fallback');
        const result = generateChapterPdf(chapterId);
        setDownloadSuccessToast(result);
      }
      window.setTimeout(() => setDownloadSuccessToast(null), 4500);
    } catch (err) {
      console.warn('Server PDF call notice, using client generator fallback:', err);
      try {
        const result = generateChapterPdf(chapterId);
        setDownloadSuccessToast(result);
        window.setTimeout(() => setDownloadSuccessToast(null), 4500);
      } catch (clientErr) {
        console.error('Failed to generate PDF:', clientErr);
        setValidationNotice('Unable to generate PDF on this device. Please try again.');
        window.setTimeout(() => setValidationNotice(null), 4000);
      }
    } finally {
      window.clearTimeout(timeoutId);
      window.setTimeout(() => setDownloadingChapterId(null), 500);
    }
  };

  // Handle Master Compendium Download via Server-Side LaTeX-to-PDF Engine
  const handleDownloadMaster = async () => {
    setDownloadingChapterId('master');
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 18000);

    try {
      const response = await fetch('/api/pdf/master-compendium', {
        method: 'POST',
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('pdf')) {
        const blob = await response.blob();
        if (blob.size === 0) throw new Error('Empty master PDF payload received');

        const contentDisposition = response.headers.get('Content-Disposition') || '';
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        const fileName = match ? match[1] : 'JEE-Physics-Master-18-Chapters-Formula-Sheet.pdf';

        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL(downloadUrl);
          } catch {
            // ignore
          }
        }, 10000);

        setDownloadSuccessToast({
          fileName,
          chapterName: 'Master 18-Chapter Compendium',
        });
      } else {
        const result = generateMasterCompendiumPdf();
        setDownloadSuccessToast({
          fileName: result.fileName,
          chapterName: 'Master 18-Chapter Compendium',
        });
      }
      window.setTimeout(() => setDownloadSuccessToast(null), 5000);
    } catch (err) {
      console.warn('Server master compendium notice, using client fallback:', err);
      try {
        const result = generateMasterCompendiumPdf();
        setDownloadSuccessToast({
          fileName: result.fileName,
          chapterName: 'Master 18-Chapter Compendium',
        });
        window.setTimeout(() => setDownloadSuccessToast(null), 5000);
      } catch (clientErr) {
        console.error('Failed to generate master compendium:', clientErr);
        setValidationNotice('Unable to export Master Compendium PDF.');
        window.setTimeout(() => setValidationNotice(null), 4000);
      }
    } finally {
      window.clearTimeout(timeoutId);
      window.setTimeout(() => setDownloadingChapterId(null), 700);
    }
  };

  // Safe Preview Print Action (never uses blocked window.open popups)
  const handleOpenPrintTab = () => {
    setPreviewRenderType('native');
    setValidationNotice('Opened full native Vector PDF reader below — use the toolbar print or download button inside.');
    window.setTimeout(() => setValidationNotice(null), 4000);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 lg:p-6 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] bg-black/85 backdrop-blur-md cursor-pointer overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="formula-pdf-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0D0E15] border border-white/[0.1] rounded-3xl w-full max-w-6xl flex flex-col h-[92vh] h-[92dvh] max-h-[92dvh] min-h-0 shadow-2xl overflow-hidden cursor-default text-zinc-200"
          >
            {/* Modal Header (calm dark studio) */}
            <div className="p-3.5 sm:p-5 border-b border-white/[0.08] bg-[#0f131e] flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                  <FileText className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 id="formula-pdf-title" className="text-base font-semibold text-white tracking-tight truncate">
                      Revision PDFs &amp; Notes
                    </h3>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                      <Printer className="w-3 h-3 text-slate-500" />
                      Vector LaTeX · {studyProgress.streakDays}d streak
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    Printable chapter sheets, SI units, boundary cases, and Markdown/LaTeX exports
                  </p>
                </div>
              </div>

              {/* Revision Export & Close Actions */}
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setStudyProgress(toggleWeakChapter(activeChapter.id))}
                  title="Flag active chapter as Needs Review"
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer min-h-[38px] sm:min-h-[36px] ${
                    studyProgress.weakChapterIds.includes(activeChapter.id)
                      ? 'bg-amber-500/15 text-amber-200 border-amber-400/35'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/[0.08]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">
                    {studyProgress.weakChapterIds.includes(activeChapter.id) ? 'Flagged' : 'Needs Review'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const md = buildChapterRevisionMarkdown(activeChapter.name, activeConcepts);
                    downloadMarkdownFile(`${activeChapter.id}-revision-notes.md`, md);
                    setStudyProgress(recordStudyAction(activeChapter.id));
                    setDownloadSuccessToast({
                      fileName: `${activeChapter.id}-revision-notes.md`,
                      chapterName: activeChapter.name,
                    });
                    window.setTimeout(() => setDownloadSuccessToast(null), 4000);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.1] transition-colors flex items-center gap-1.5 cursor-pointer min-h-[38px] sm:min-h-[36px]"
                  title="Export active chapter as Markdown + LaTeX notes"
                >
                  <FileDown className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Export .md</span>
                </button>

                <button
                  onClick={() => {
                    setStudyProgress(recordStudyAction());
                    handleDownloadMaster();
                  }}
                  disabled={downloadingChapterId === 'master'}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/35 text-sky-100 transition-colors flex items-center gap-1.5 active:scale-95 disabled:opacity-50 min-h-[38px] sm:min-h-[36px] cursor-pointer"
                  title="Download All Chapters combined into one Master Syllabus PDF"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">
                    {downloadingChapterId === 'master' ? 'Generating...' : 'Master PDF'}
                  </span>
                  <span className="sm:hidden">PDF</span>
                </button>

                <button
                  onClick={onClose}
                  className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-slate-400 hover:text-white border border-white/[0.08] transition-colors min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center cursor-pointer"
                  title="Close (Esc)"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Filter Bar: Portion toggle, Branch selector and search */}
            <div className="p-2.5 sm:px-5 py-2.5 bg-[#090A10] border-b border-white/[0.06] flex flex-col gap-2 shrink-0">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                {/* Class Portion Buttons */}
                <div className="flex items-center gap-1.5 p-1 rounded-xl border bg-black/40 border-white/[0.06] overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => handleToggleClass('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[38px] sm:min-h-[30px] ${
                      selectedClass === 'all'
                        ? 'bg-cyan-500 text-slate-950 font-black shadow-xs'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span>All Syllabus</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                      selectedClass === 'all' ? 'bg-slate-950/25 text-slate-950' : 'bg-white/10 text-zinc-400'
                    }`}>
                      {CHAPTERS.length}
                    </span>
                  </button>

                  <button
                    onClick={() => handleToggleClass('class-11')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[38px] sm:min-h-[30px] ${
                      selectedClass === 'class-11'
                        ? 'bg-blue-500 text-white font-black shadow-xs'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span>Class 11 Portion</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                      selectedClass === 'class-11' ? 'bg-white/25 text-white' : 'bg-white/10 text-zinc-400'
                    }`}>
                      {CLASS_11_CHAPTER_IDS.size}
                    </span>
                  </button>

                  <button
                    onClick={() => handleToggleClass('class-12')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[38px] sm:min-h-[30px] ${
                      selectedClass === 'class-12'
                        ? 'bg-purple-500 text-white font-black shadow-xs'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span>Class 12 Portion</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                      selectedClass === 'class-12' ? 'bg-white/25 text-white' : 'bg-white/10 text-zinc-400'
                    }`}>
                      {CLASS_12_CHAPTER_IDS.size}
                    </span>
                  </button>
                </div>

                {/* Search */}
                <div className="relative w-full sm:w-60 shrink-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Search chapters & formulas..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-[#12131D] border border-white/[0.08] rounded-xl text-base sm:text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-cyan-500 transition min-h-[42px] sm:min-h-[34px]"
                  />
                </div>
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                <button
                  onClick={() => handleToggleCategory('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap min-h-[38px] sm:min-h-[30px] flex items-center gap-1.5 ${
                    selectedCategory === 'all'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-xs'
                      : 'bg-white/[0.04] text-zinc-400 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  <span>All Branches</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                    selectedCategory === 'all' ? 'bg-cyan-400/25 text-cyan-200' : 'bg-white/10 text-zinc-400'
                  }`}>
                    {CHAPTERS.length}
                  </span>
                </button>
                {CATEGORIES.map((cat) => {
                  const Icon = getCategoryIcon(cat.id);
                  const isSelected = selectedCategory === cat.id;
                  const catCount = totalCategoryCounts[cat.id] || 0;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => handleToggleCategory(cat.id)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[38px] sm:min-h-[30px] ${
                        isSelected
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-xs'
                          : 'bg-white/[0.04] text-zinc-400 hover:text-white border border-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{cat.name.split(' ')[0]}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                        isSelected ? 'bg-cyan-400/25 text-cyan-200' : 'bg-white/10 text-zinc-400'
                      }`}>
                        {catCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Success Toast Notification when file is downloaded */}
            <AnimatePresence>
              {downloadSuccessToast && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-emerald-950/90 border-y border-emerald-500/40 px-4 py-2 flex items-center justify-between gap-3 text-xs text-emerald-200"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                    <span>
                      Successfully downloaded <strong>{downloadSuccessToast.fileName}</strong> to your <strong>Downloads folder</strong>!
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-400 hidden md:inline">
                    Clean Vector PDF Ready
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Main Body: Left Column (Chapters List) + Right Column (PDF Preview Stage) */}
            <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden bg-[#07080D]">
              {/* Left Column: Chapters List (4 cols on lg) */}
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.06] overflow-y-auto p-3 space-y-2 max-h-[28dvh] lg:max-h-none min-h-0 shrink-0 lg:shrink">
                <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider px-1 flex items-center justify-between">
                  <span>Chapters ({filteredChapters.length})</span>
                  <span className="text-cyan-400 font-mono">Live Preview</span>
                </div>

                {filteredChapters.length === 0 ? (
                  <div className="p-6 text-center text-zinc-500 space-y-2.5">
                    <FileText className="w-7 h-7 mx-auto opacity-40 text-zinc-400" />
                    <p className="text-xs">No chapters match your selected filters.</p>
                    <button
                      onClick={() => {
                        setSelectedClass('all');
                        setSelectedCategory('all');
                        setSearchQuery('');
                      }}
                      className="px-3 py-1 bg-cyan-500/20 text-cyan-300 rounded-lg text-xs font-bold border border-cyan-500/30 hover:bg-cyan-500/30 transition"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  filteredChapters.map((ch, idx) => {
                    const isSelected = ch.id === activeChapter.id;
                    const Icon = getCategoryIcon(ch.category);
                    const chConcepts = ALL_CONCEPTS.filter((c) => c.chapterId === ch.id);
                    const chSheet = findJeeSheet(ch.id, ch.name);
                    const totalFormulas = chSheet
                      ? chSheet.coreFormulas.reduce((acc, s) => acc + s.items.length, 0)
                      : chConcepts.reduce((acc, c) => acc + c.formulas.length, 0);
                    const isDownloading = downloadingChapterId === ch.id;
                    const isC11 = isClass11Chapter(ch.id);

                    return (
                      <div
                        key={ch.id}
                        onClick={() => setActivePreviewChapterId(ch.id)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer group ${
                          isSelected
                            ? 'bg-[#151726] border-cyan-500/60 shadow-md shadow-cyan-500/10'
                            : 'bg-[#0E0F17] hover:bg-[#13141F] border-white/[0.06] hover:border-white/[0.12]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                  : 'bg-white/[0.04] text-zinc-400 border border-white/[0.06]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </div>
                            <h4
                              className={`text-xs font-bold truncate ${
                                isSelected ? 'text-white' : 'text-zinc-200 group-hover:text-cyan-300'
                              }`}
                            >
                              {ch.name}
                            </h4>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${
                              isC11
                                ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                                : 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                            }`}>
                              {isC11 ? 'Class 11' : 'Class 12'}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-500">
                              #{idx + 1}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.04]">
                          <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                            <Layers className="w-3 h-3 text-zinc-400" />
                            {totalFormulas} Formulas
                          </span>

                          <button
                            onClick={(e) => handleDownloadChapter(ch.id, e)}
                            disabled={isDownloading}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 active:scale-95 ${
                              isDownloading
                                ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-500/50 animate-pulse'
                                : 'bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/30'
                            }`}
                            title={`Download ${ch.name} PDF`}
                          >
                            <Download className="w-2.5 h-2.5 shrink-0" />
                            <span>{isDownloading ? '...' : 'PDF'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Right Column: PDF Preview Stage with Thumbnail Bar (8 cols on lg) */}
              <div className="lg:col-span-8 flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#0B0C14]">
                {/* Mode & Toolbar Bar */}
                <div className="p-3 bg-[#11121E] border-b border-white/[0.08] flex items-center justify-between gap-2 flex-wrap shrink-0">
                  {/* Left: View Mode Toggle */}
                  <div className="flex items-center gap-1 bg-[#090A10] p-0.5 rounded-xl border border-white/[0.08] flex-wrap">
                    <button
                      onClick={() => setViewMode('preview')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 min-h-[38px] sm:min-h-[32px] ${
                        viewMode === 'preview'
                          ? 'bg-cyan-500 text-slate-950 shadow-xs'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <FileCheck className="w-3.5 h-3.5" />
                      <span>PDF Sheet Preview</span>
                    </button>

                    <button
                      onClick={() => setViewMode('interactive')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 min-h-[38px] sm:min-h-[32px] ${
                        viewMode === 'interactive'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Interactive Guide</span>
                    </button>
                  </div>

                  {/* Center/Right: Preview Controls when in Preview Mode */}
                  {viewMode === 'preview' && (
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Render Type: Mockup vs Native PDF */}
                      <div className="flex items-center gap-1 bg-[#090A10] p-0.5 rounded-lg border border-white/[0.06] text-[11px]">
                        <button
                          onClick={() => setPreviewRenderType('sheet')}
                          className={`px-2.5 py-1 rounded font-medium transition min-h-[34px] sm:min-h-[26px] ${
                            previewRenderType === 'sheet'
                              ? 'bg-white/15 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Vector Sheet
                        </button>
                        <button
                          onClick={() => setPreviewRenderType('native')}
                          className={`px-2.5 py-1 rounded font-medium transition min-h-[34px] sm:min-h-[26px] ${
                            previewRenderType === 'native'
                              ? 'bg-white/15 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Native PDF
                        </button>
                      </div>

                      {/* Zoom Controls (when in sheet mode) */}
                      {previewRenderType === 'sheet' && (
                        <div className="hidden sm:flex items-center gap-1 bg-[#090A10] p-0.5 rounded-lg border border-white/[0.06] text-xs">
                          <button
                            onClick={() => setZoomLevel((z) => Math.max(70, z - 15))}
                            className="p-1 text-zinc-400 hover:text-white rounded"
                            title="Zoom Out"
                          >
                            <ZoomOut className="w-3 h-3" />
                          </button>
                          <span className="px-1 text-[11px] font-mono text-zinc-300">{zoomLevel}%</span>
                          <button
                            onClick={() => setZoomLevel((z) => Math.min(130, z + 15))}
                            className="p-1 text-zinc-400 hover:text-white rounded"
                            title="Zoom In"
                          >
                            <ZoomIn className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      {/* Validate & Retry Button */}
                      <button
                        onClick={handleValidateAndRetry}
                        disabled={isValidating || isGeneratingDoc}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 transition text-xs flex items-center gap-1 active:scale-95 min-h-[38px] sm:min-h-[32px]"
                        title="Pre-Generation Regex Validation & Auto-Repair formatting check"
                      >
                        <RotateCcw className={`w-3.5 h-3.5 ${isValidating ? 'animate-spin' : ''}`} />
                        <span className="hidden sm:inline text-[11px] font-bold">
                          {isValidating ? 'Validating...' : 'Validate & Retry'}
                        </span>
                      </button>

                      {/* Open Full PDF in New Tab */}
                      <button
                        onClick={handleOpenPrintTab}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white border border-white/[0.08] transition text-xs flex items-center gap-1 min-h-[38px] sm:min-h-[32px]"
                        title="Open Raw PDF in New Browser Tab for Printing"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline text-[11px]">Print Tab</span>
                      </button>
                    </div>
                  )}

                  {/* Primary Download Button */}
                  <button
                    onClick={() => handleDownloadChapter(activeChapter.id)}
                    disabled={downloadingChapterId === activeChapter.id}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-cyan-500/20 transition flex items-center gap-1.5 shrink-0 active:scale-95 disabled:opacity-50 min-h-[40px] sm:min-h-[34px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {downloadingChapterId === activeChapter.id ? 'Saving PDF...' : 'Download PDF'}
                    </span>
                  </button>
                </div>

                {/* Body Content */}
                <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-4">
                  {viewMode === 'preview' ? (
                    <div className="space-y-4">
                      {/* Live Validation Alert Notification if triggered */}
                      {validationNotice && (
                        <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-400/50 text-emerald-200 text-xs flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2">
                          <div className="flex items-center gap-2">
                            <CheckCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span className="font-semibold">{validationNotice}</span>
                          </div>
                          <button
                            onClick={() => setValidationNotice(null)}
                            className="p-1 text-emerald-400 hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      {/* Document Summary & Pre-Generation Validation Status Card */}
                      <div className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-[#14162B] via-[#101222] to-[#0D0E1A] border border-cyan-500/30 flex items-center justify-between gap-3 flex-wrap">
                        <div className="space-y-0.5 min-w-0 max-w-full">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shrink-0">
                              {activeChapter.category.toUpperCase()}
                            </span>
                            <span className="text-[11px] text-zinc-400 font-mono truncate max-w-full">
                              📄 {pdfDocResult?.fileName || `${activeChapter.name}-JEE-Formula-Sheet.pdf`}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-base font-black text-white truncate">
                            {activeChapter.name}
                          </h3>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Pre-generation Regex Validation Status Badge */}
                          {pdfDocResult?.validationReport?.isReadyForPdf ? (
                            <div className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-medium text-emerald-300 flex items-center gap-1.5 shadow-xs">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Validation: 0 Format Errors</span>
                              <span className="text-[10px] text-emerald-400/80 font-mono">
                                ({pdfDocResult.validationReport.totalFormulasChecked} checked)
                              </span>
                            </div>
                          ) : (
                            <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-[11px] font-medium text-amber-300 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                              <span>Validation Alert ({pdfDocResult?.validationReport?.errorCount || 0} issues)</span>
                            </div>
                          )}

                          <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-zinc-300">
                            {totalPages} Pages • Vector Math PDF
                          </span>
                        </div>
                      </div>

                      {/* Pre-Generation Validation & Try Again Banner (if errors or user wants verification) */}
                      {pdfDocResult?.validationReport && !pdfDocResult.validationReport.isReadyForPdf && (
                        <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/40 space-y-2">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                              <AlertTriangle className="w-4 h-4 text-amber-400" />
                              <span>
                                Formatting Anomalies Detected ({pdfDocResult.validationReport.errorCount} items)
                              </span>
                            </div>
                            <button
                              onClick={handleValidateAndRetry}
                              disabled={isValidating}
                              className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
                            >
                              <Wrench className="w-3 h-3" />
                              <span>Auto-Repair & Try Again</span>
                            </button>
                          </div>
                          <ul className="text-[11px] text-amber-200/90 space-y-1 pl-4 list-disc">
                            {pdfDocResult.validationReport.details
                              .filter((d) => !d.result.isValid)
                              .slice(0, 3)
                              .map((d, idx) => (
                                <li key={idx}>
                                  <span className="font-semibold">{d.section} - {d.itemTitle}:</span>{' '}
                                  {d.result.errors.map((e) => e.message).join(', ')}
                                </li>
                              ))}
                          </ul>
                        </div>
                      )}

                      {/* PDF Thumbnail Strip (Miniature Page Selector) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400 font-semibold px-1">
                          <span className="flex items-center gap-1.5">
                            <Layers className="w-3 h-3 text-cyan-400" />
                            <span>PDF Page Thumbnails ({totalPages} Pages)</span>
                          </span>
                          <span className="text-[10px] text-zinc-500">Click a thumbnail to inspect</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {Array.from({ length: totalPages }).map((_, pIdx) => {
                            const pageNum = pIdx + 1;
                            const isActive = activePage === pageNum;

                            return (
                              <div
                                key={pageNum}
                                onClick={() => setActivePage(pageNum)}
                                className={`relative p-2 rounded-xl border transition-all cursor-pointer group flex flex-col items-center text-center ${
                                  isActive
                                    ? 'bg-[#181B2D] border-cyan-400 shadow-lg shadow-cyan-500/15 ring-1 ring-cyan-400/40'
                                    : 'bg-[#0E0F1A] hover:bg-[#141525] border-white/[0.08] hover:border-white/[0.16]'
                                }`}
                              >
                                {/* Miniature Page Mockup */}
                                <div className="w-full aspect-[210/297] rounded-md bg-white p-1.5 text-slate-900 flex flex-col justify-between overflow-hidden shadow-xs border border-slate-300">
                                  <div className="bg-[#0f172a] rounded-xs p-1 text-left">
                                    <div className="h-1 w-2/3 bg-cyan-400 rounded-full mb-0.5"></div>
                                    <div className="h-0.5 w-1/2 bg-slate-300 rounded-full"></div>
                                  </div>

                                  <div className="space-y-1 my-1">
                                    <div className="h-1.5 w-full bg-slate-100 rounded-xs border border-slate-200"></div>
                                    <div className="h-1.5 w-4/5 bg-slate-100 rounded-xs border border-slate-200"></div>
                                    <div className="h-1.5 w-full bg-emerald-50 rounded-xs border border-emerald-200"></div>
                                    {pageNum === 2 && (
                                      <div className="h-1.5 w-full bg-rose-50 rounded-xs border border-rose-200"></div>
                                    )}
                                  </div>

                                  <div className="border-t border-slate-200 pt-0.5 flex justify-between items-center text-[5px] text-slate-400 font-mono">
                                    <span>JEE 3D LAB</span>
                                    <span>P.{pageNum}</span>
                                  </div>
                                </div>

                                <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold">
                                  <span className={isActive ? 'text-cyan-300' : 'text-zinc-400'}>
                                    Page {pageNum}
                                  </span>
                                  {isActive && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></span>
                                  )}
                                </div>
                                <span className="text-[9px] text-zinc-500 truncate w-full">
                                  {pageNum === 1 ? 'Formulas & Definitions' : 'Special Cases, Shortcuts & Traps'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Main Preview Container */}
                      {previewRenderType === 'native' && pdfDocResult?.blobUrl ? (
                        <div className="rounded-2xl border border-white/10 overflow-hidden bg-slate-900 shadow-2xl">
                          <iframe
                            src={pdfDocResult.blobUrl}
                            title={`${activeChapter.name} PDF Preview`}
                            className="w-full h-[520px] bg-slate-900"
                          />
                        </div>
                      ) : (
                        /* High-Fidelity A4 Visual Sheet Mockup */
                        <div className="p-2 sm:p-4 overflow-auto max-h-[60dvh] bg-[#07080D]/80 rounded-2xl border border-white/[0.06] custom-scrollbar">
                          <div
                            style={{
                              marginBottom: zoomLevel > 100 ? `${Math.round(((zoomLevel - 100) / 100) * 640)}px` : '0px',
                              transform: `scale(${zoomLevel / 100})`,
                              transformOrigin: 'top center',
                            }}
                            className="mx-auto w-full max-w-[650px] min-h-[540px] sm:min-h-[820px] bg-white text-slate-900 rounded-lg shadow-2xl p-4 sm:p-8 flex flex-col justify-between transition-transform duration-150 relative border border-slate-300"
                          >
                            {/* Top Running Header Line */}
                            <div>
                              <div className="flex items-center justify-between text-[8px] font-semibold text-slate-500 pb-1 border-b border-cyan-500 mb-4">
                                <span className="tracking-wider">
                                  JEE 3D PHYSICS LAB • FORMULA & SHORTCUT REVISION SHEET
                                </span>
                                <span className="uppercase text-slate-700 font-bold">
                                  {activeChapter.name}
                                </span>
                              </div>

                              {/* Navy Banner */}
                              <div className="bg-[#0f172a] text-white p-4 rounded-md border-l-4 border-cyan-400 mb-4 shadow-xs">
                                <h2 className="text-base sm:text-lg font-black tracking-tight mb-0.5">
                                  {activeChapter.name}
                                </h2>
                                <p className="text-[10px] text-cyan-200 font-medium">
                                  {activeChapter.category.toUpperCase()} | Target: JEE Main & Advanced (Comprehensive)
                                </p>
                                <p className="text-[9px] text-slate-300 mt-1 leading-tight">
                                  {activeChapter.description}
                                </p>
                              </div>

                              {/* Content on Sheet (Dynamically paginated across all pages 1..N) */}
                              {activeJeeSheet ? (
                                <div className="space-y-3">
                                  {/* Definitions on Page 1 */}
                                  {activePage === 1 && activeJeeSheet.basicDefinitions && (
                                    <div className="space-y-1.5">
                                      <div className="text-[9px] font-bold text-indigo-950 uppercase border-b border-indigo-200 pb-0.5">
                                        1. Key Definitions & Dimensions
                                      </div>
                                      <div className="space-y-1">
                                        {activeJeeSheet.basicDefinitions.map((d, dIdx) => (
                                          <div key={dIdx} className="p-2 bg-slate-50 rounded border border-slate-200 text-[8.5px]">
                                            <div className="font-bold text-indigo-900">• <Latex>{d.term}</Latex>:</div>
                                            <div className="text-slate-700 leading-relaxed"><Latex>{d.definition}</Latex></div>
                                            <div className="text-slate-600 text-[7.5px] mt-0.5 flex items-center gap-1.5 flex-wrap">
                                              <span>Symbol: <Latex>{d.symbol}</Latex></span>
                                              <span>|</span>
                                              <span>SI Unit: <Latex>{d.siUnit}</Latex></span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Core Formulas distributed cleanly across pages */}
                                  {(() => {
                                    const allSecs = activeJeeSheet.coreFormulas || [];
                                    const pageSecs =
                                      activePage === 1
                                        ? allSecs.slice(0, 2)
                                        : activePage === totalPages
                                        ? allSecs.slice(2 + (activePage - 2) * 2)
                                        : allSecs.slice(2 + (activePage - 2) * 2, 2 + (activePage - 1) * 2);

                                    if (pageSecs.length === 0) return null;
                                    return (
                                      <div className="space-y-2">
                                        <div className="text-[9px] font-bold text-slate-900 uppercase border-b border-slate-200 pb-0.5">
                                          2. Governing Formulas & Conditions
                                        </div>
                                        {pageSecs.map((sec, sIdx) => (
                                          <div key={sIdx} className="space-y-1.5">
                                            <div className="text-[8.5px] font-bold text-indigo-950">
                                              § <Latex>{sec.sectionTitle}</Latex>
                                            </div>
                                            <div className="space-y-1.5">
                                              {(sec.items || []).map((item, iIdx) => {
                                                const wrappedFormula = preprocessAndWrapFormula(item.formula, 'equation');
                                                return (
                                                  <div key={iIdx} className="p-2 bg-slate-50 rounded border border-slate-200 space-y-1">
                                                    <div className="flex items-center justify-between gap-1">
                                                      <div className="text-[8.5px] font-bold text-slate-900">
                                                        • <Latex>{item.name}</Latex>:
                                                      </div>
                                                      <span className="text-[7.5px] font-mono font-semibold text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded border border-indigo-200">
                                                        (Eq. {sIdx + 1}.{iIdx + 1})
                                                      </span>
                                                    </div>
                                                    <div className="p-1.5 bg-white rounded border border-slate-300 text-[10px] text-slate-900 overflow-x-auto flex items-center justify-center min-h-[30px]">
                                                      <Latex math={wrappedFormula} displayMode />
                                                    </div>
                                                    <div className="text-[7.5px] text-slate-600 italic">
                                                      Condition: <Latex>{item.conditionOrMeaning}</Latex>{' '}
                                                      {item.siUnit ? <span>[<Latex>{item.siUnit}</Latex>]</span> : null}
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    );
                                  })()}

                                  {/* Final Page (or Page >= 2 when 2 pages): Special Cases, Shortcuts, Traps & Constants */}
                                  {activePage === totalPages && (
                                    <div className="space-y-2.5 pt-2">
                                      {/* Special Cases */}
                                      {activeJeeSheet.specialCases && activeJeeSheet.specialCases.length > 0 && (
                                        <div className="space-y-1.5">
                                          <div className="text-[9px] font-bold text-amber-900 uppercase border-b border-amber-200 pb-0.5">
                                            3. High-Yield Special Cases
                                          </div>
                                          {activeJeeSheet.specialCases.map((sc, scIdx) => {
                                            const wrappedSc = preprocessAndWrapFormula(sc.resultFormula, 'equation');
                                            return (
                                              <div key={scIdx} className="p-2 bg-amber-50 rounded border border-amber-200 text-[8px] space-y-0.5">
                                                <div className="flex items-center justify-between gap-1">
                                                  <div className="font-bold text-amber-950">
                                                    Case {scIdx + 1}: <Latex>{sc.title}</Latex>
                                                  </div>
                                                  <span className="text-[7px] font-mono font-semibold text-amber-800 bg-amber-100 px-1 py-0.5 rounded border border-amber-300 shrink-0">
                                                    Special Case
                                                  </span>
                                                </div>
                                                <div className="p-1 bg-amber-100/70 rounded border border-amber-200 text-[9.5px] text-amber-950 overflow-x-auto flex items-center justify-center min-h-[26px]">
                                                  <Latex math={wrappedSc} displayMode />
                                                </div>
                                                <div className="text-amber-800 italic">
                                                  Condition: <Latex>{sc.condition}</Latex> — <Latex>{sc.notes}</Latex>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}

                                      {/* Shortcuts */}
                                      {activeJeeSheet.jeeQuickRevision?.shortcuts && (
                                        <div className="p-2 bg-emerald-50 rounded border border-emerald-200 text-[8px] text-emerald-950 space-y-1">
                                          <div className="font-bold text-emerald-800 uppercase">⚡ High-Yield Shortcuts:</div>
                                          {activeJeeSheet.jeeQuickRevision.shortcuts.map((s, idx) => (
                                            <div key={idx} className="leading-snug">› <Latex>{s}</Latex></div>
                                          ))}
                                        </div>
                                      )}

                                      {/* Traps */}
                                      {activeJeeSheet.jeeQuickRevision?.trapsAndPitfalls && (
                                        <div className="p-2 bg-rose-50 rounded border border-rose-200 text-[8px] text-rose-950 space-y-1">
                                          <div className="font-bold text-rose-800 uppercase">⚠️ Exam Traps & Negative Marking:</div>
                                          {activeJeeSheet.jeeQuickRevision.trapsAndPitfalls.map((t, idx) => (
                                            <div key={idx} className="leading-snug">! <Latex>{t}</Latex></div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                /* Fallback concepts view (paginated cleanly across pages) */
                                <div className="space-y-3">
                                  {(activeConcepts.slice(
                                    (activePage - 1) * Math.max(1, Math.ceil(activeConcepts.length / totalPages)),
                                    activePage * Math.max(1, Math.ceil(activeConcepts.length / totalPages))
                                  )).map((concept, cIdx) => (
                                    <div key={concept.id} className="p-3 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                                      <div className="text-xs font-bold text-indigo-950">
                                        {cIdx + 1}. <Latex>{concept.title}</Latex>
                                      </div>
                                      <div className="space-y-1.5">
                                        {concept.formulas.map((f, fIdx) => {
                                          const wrappedConceptFormula = preprocessAndWrapFormula(f.latex, 'equation');
                                          return (
                                            <div key={fIdx} className="p-2 bg-white rounded border border-slate-200 space-y-1">
                                              <div className="flex items-center justify-between">
                                                <div className="text-[9px] font-bold text-slate-800">• <Latex>{f.name}</Latex>:</div>
                                                <span className="text-[7.5px] font-mono font-semibold text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded border border-indigo-200">
                                                  (Eq. {cIdx + 1}.{fIdx + 1})
                                                </span>
                                              </div>
                                              <div className="p-1.5 bg-white rounded border border-slate-300 text-[10px] text-slate-900 overflow-x-auto flex items-center justify-center min-h-[30px]">
                                                <Latex math={wrappedConceptFormula} displayMode />
                                              </div>
                                              <div className="text-[8px] text-slate-600 italic"><Latex>{f.explanation}</Latex></div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Running Footer Line */}
                            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[8px] text-slate-500 font-mono mt-6">
                              <span>Founded by Sanjay.J • JEE 3D Physics Lab</span>
                              <span>Page {activePage} of {totalPages}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Commit Download Bar */}
                      <div className="p-3.5 rounded-2xl bg-[#121320] border border-white/[0.08] flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-white">
                              Commit & Save Formula Sheet
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Clean, high-readability vector PDF download to your browser's Downloads folder
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDownloadChapter(activeChapter.id)}
                          disabled={downloadingChapterId === activeChapter.id}
                          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-extrabold text-xs shadow-lg shadow-cyan-500/20 transition flex items-center gap-2 active:scale-95 disabled:opacity-50 min-h-[42px] sm:min-h-[36px]"
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {downloadingChapterId === activeChapter.id
                              ? 'Exporting Vector PDF...'
                              : `Download ${activeChapter.name} PDF`}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Interactive KaTeX Breakdown Mode */
                    <div className="space-y-3">
                      <div className="p-4 rounded-2xl bg-[#11121F] border border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-white">
                            {activeChapter.name} — Interactive Formula Guide
                          </h3>
                          <p className="text-xs text-zinc-400">
                            Click 'Open in 3D Lab' on any topic to inspect dynamic 3D vectors & simulations
                          </p>
                        </div>
                        <button
                          onClick={() => handleDownloadChapter(activeChapter.id)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>
                      </div>

                      {/* If JEE Sheet present, show rich categories */}
                      {activeJeeSheet ? (
                        <div className="space-y-3">
                          {/* Core Formulas */}
                          {(activeJeeSheet.coreFormulas || []).map((sec, sIdx) => (
                            <div key={sIdx} className="p-4 rounded-2xl bg-[#11121F] border border-white/[0.08] space-y-3">
                              <h4 className="text-sm font-bold text-cyan-300">
                                Section {sIdx + 1}: {sec.sectionTitle}
                              </h4>
                              <div className="space-y-2">
                                {(sec.items || []).map((item, iIdx) => (
                                  <div key={iIdx} className="p-3 rounded-xl bg-[#161828] border border-white/[0.06] space-y-2">
                                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-200 gap-2">
                                      <span><Latex>{item.name}</Latex></span>
                                      {item.siUnit && (
                                        <span className="text-[10px] text-zinc-400 shrink-0">
                                          SI: <Latex>{item.siUnit}</Latex>
                                        </span>
                                      )}
                                    </div>
                                    <div className="py-2 px-3 rounded-lg bg-[#0E0F1A] border border-white/[0.04] text-center overflow-x-auto flex items-center justify-center min-h-[38px]">
                                      <Latex math={preprocessAndWrapFormula(item.formula, 'equation')} displayMode />
                                    </div>
                                    <div className="text-xs text-zinc-400">
                                      <strong>Condition:</strong> <Latex>{item.conditionOrMeaning}</Latex>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}

                          {/* Shortcuts & Traps */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {activeJeeSheet.jeeQuickRevision?.shortcuts && (
                              <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-500/25 space-y-2">
                                <div className="font-bold text-emerald-400 text-xs flex items-center gap-1.5">
                                  <span>⚡ JEE High-Yield Shortcuts:</span>
                                </div>
                                <div className="space-y-1.5 text-xs text-zinc-300">
                                  {(activeJeeSheet.jeeQuickRevision.shortcuts || []).map((s, idx) => (
                                    <div key={idx} className="leading-relaxed">› <Latex>{s}</Latex></div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {activeJeeSheet.jeeQuickRevision?.trapsAndPitfalls && (
                              <div className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-500/25 space-y-2">
                                <div className="font-bold text-rose-400 text-xs flex items-center gap-1.5">
                                  <span>⚠️ Negative Marking Trap Alerts:</span>
                                </div>
                                <div className="space-y-1.5 text-xs text-rose-200/90">
                                  {(activeJeeSheet.jeeQuickRevision.trapsAndPitfalls || []).map((t, idx) => (
                                    <div key={idx} className="leading-relaxed">! <Latex>{t}</Latex></div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        (activeConcepts || []).map((concept, cIdx) => (
                          <div
                            key={concept.id}
                            className="p-3.5 sm:p-4 rounded-2xl bg-[#11121F] border border-white/[0.08] space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded-md bg-indigo-500/20 text-indigo-300 text-xs font-bold flex items-center justify-center">
                                  {cIdx + 1}
                                </span>
                                <h4 className="text-xs sm:text-sm font-bold text-white">
                                  <Latex>{concept.title}</Latex>
                                </h4>
                              </div>

                              {onSelectConcept && (
                                <button
                                  onClick={() => {
                                    onSelectConcept(concept);
                                    onClose();
                                  }}
                                  className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 hover:underline"
                                >
                                  <span>Open in 3D Lab</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            <div className="space-y-2">
                              {(concept.formulas || []).map((f, fIdx) => (
                                <div
                                  key={fIdx}
                                  className="p-2.5 sm:p-3 rounded-xl bg-[#161828] border border-white/[0.06] space-y-1.5"
                                >
                                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-200">
                                    <span><Latex>{f.name}</Latex></span>
                                    <span className="text-[10px] text-zinc-500 font-mono">
                                      Formula #{fIdx + 1}
                                    </span>
                                  </div>
                                  <div className="py-1.5 px-2 rounded-lg bg-[#0E0F1A] border border-white/[0.04] text-center overflow-x-auto">
                                    <Latex
                                      math={f.latex}
                                      displayMode
                                      className="text-cyan-300 text-xs sm:text-sm"
                                    />
                                  </div>
                                  <div className="text-[11px] text-zinc-400 leading-relaxed">
                                    <Latex>{f.explanation}</Latex>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Information */}
            <div className="p-3 sm:px-5 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] border-t border-white/[0.08] bg-[#10111D] flex items-center justify-between gap-3 text-xs text-zinc-400 flex-wrap shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-[11px] sm:text-xs">
                  All PDF sheets are generated in vector quality directly in your browser and saved to your <strong>Downloads</strong> folder.
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownloadChapter(activeChapter.id)}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-bold border border-cyan-500/30 flex items-center gap-1.5 transition text-xs min-h-[40px] sm:min-h-[34px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {activeChapter.name}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
