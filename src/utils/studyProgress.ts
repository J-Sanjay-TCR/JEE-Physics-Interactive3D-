import { PhysicsConcept, SpecialCase } from '../types';

export interface StudyProgressState {
  bookmarkedFormulaKeys: string[]; // `${conceptId}::${formulaIndex}`
  bookmarkedCaseIds: string[];
  weakFormulaKeys: string[]; // marked "Needs Review"
  weakChapterIds: string[]; // chapters flagged for revision
  reviewedChapterIds: string[]; // chapters opened/exported for revision
  streakDays: number;
  lastStudyDate: string; // YYYY-MM-DD
  todayStudyActions: number;
}

export const STUDY_PROGRESS_KEY = 'jee_study_progress_v1';
export const STUDY_PROGRESS_EVENT = 'jee_study_progress_updated';

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getDefaultState(): StudyProgressState {
  return {
    bookmarkedFormulaKeys: [],
    bookmarkedCaseIds: [],
    weakFormulaKeys: [],
    weakChapterIds: [],
    reviewedChapterIds: [],
    streakDays: 1,
    lastStudyDate: getTodayIso(),
    todayStudyActions: 0,
  };
}

function uniqueStrings(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return Array.from(new Set(val.filter((item): item is string => typeof item === 'string' && item.length > 0)));
}

export function makeFormulaKey(conceptId: string, formulaIndex: number): string {
  return `${conceptId}::${formulaIndex}`;
}

export function loadStudyProgress(): StudyProgressState {
  if (typeof window === 'undefined') return getDefaultState();
  const today = getTodayIso();
  try {
    const raw = window.localStorage.getItem(STUDY_PROGRESS_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    const state: StudyProgressState = {
      bookmarkedFormulaKeys: uniqueStrings(parsed?.bookmarkedFormulaKeys),
      bookmarkedCaseIds: uniqueStrings(parsed?.bookmarkedCaseIds),
      weakFormulaKeys: uniqueStrings(parsed?.weakFormulaKeys),
      weakChapterIds: uniqueStrings(parsed?.weakChapterIds),
      reviewedChapterIds: uniqueStrings(parsed?.reviewedChapterIds),
      streakDays: typeof parsed?.streakDays === 'number' && parsed.streakDays >= 1 ? parsed.streakDays : 1,
      lastStudyDate: typeof parsed?.lastStudyDate === 'string' ? parsed.lastStudyDate : today,
      todayStudyActions: typeof parsed?.todayStudyActions === 'number' && parsed.todayStudyActions >= 0 ? parsed.todayStudyActions : 0,
    };

    if (state.lastStudyDate !== today) {
      const prev = new Date(state.lastStudyDate);
      const curr = new Date(today);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 1 && state.todayStudyActions > 0) {
        state.streakDays += 1;
      } else if (diffDays > 1) {
        state.streakDays = 1;
      }
      state.todayStudyActions = 0;
      state.lastStudyDate = today;
    }

    return state;
  } catch {
    return getDefaultState();
  }
}

export function saveStudyProgress(state: StudyProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STUDY_PROGRESS_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(STUDY_PROGRESS_EVENT, { detail: state }));
  } catch {
    // ignore storage quota errors
  }
}

function bumpStreak(state: StudyProgressState): StudyProgressState {
  const today = getTodayIso();
  const next = { ...state };
  if (next.lastStudyDate !== today) {
    const prev = new Date(next.lastStudyDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    next.streakDays = diffDays === 1 ? next.streakDays + 1 : 1;
    next.lastStudyDate = today;
    next.todayStudyActions = 1;
  } else {
    next.todayStudyActions += 1;
  }
  return next;
}

export function recordStudyAction(chapterId?: string): StudyProgressState {
  const next = bumpStreak(loadStudyProgress());
  if (chapterId && !next.reviewedChapterIds.includes(chapterId)) {
    next.reviewedChapterIds = [...next.reviewedChapterIds, chapterId];
  }
  saveStudyProgress(next);
  return next;
}

export function toggleBookmarkedFormula(conceptId: string, formulaIndex: number): StudyProgressState {
  const key = makeFormulaKey(conceptId, formulaIndex);
  const current = bumpStreak(loadStudyProgress());
  const exists = current.bookmarkedFormulaKeys.includes(key);
  current.bookmarkedFormulaKeys = exists
    ? current.bookmarkedFormulaKeys.filter((k) => k !== key)
    : [...current.bookmarkedFormulaKeys, key];
  saveStudyProgress(current);
  return current;
}

export function toggleBookmarkedCase(caseId: string): StudyProgressState {
  const current = bumpStreak(loadStudyProgress());
  const exists = current.bookmarkedCaseIds.includes(caseId);
  current.bookmarkedCaseIds = exists
    ? current.bookmarkedCaseIds.filter((k) => k !== caseId)
    : [...current.bookmarkedCaseIds, caseId];
  saveStudyProgress(current);
  return current;
}

export function toggleWeakFormula(conceptId: string, formulaIndex: number): StudyProgressState {
  const key = makeFormulaKey(conceptId, formulaIndex);
  const current = bumpStreak(loadStudyProgress());
  const exists = current.weakFormulaKeys.includes(key);
  current.weakFormulaKeys = exists
    ? current.weakFormulaKeys.filter((k) => k !== key)
    : [...current.weakFormulaKeys, key];
  saveStudyProgress(current);
  return current;
}

export function toggleWeakChapter(chapterId: string): StudyProgressState {
  const current = bumpStreak(loadStudyProgress());
  const exists = current.weakChapterIds.includes(chapterId);
  current.weakChapterIds = exists
    ? current.weakChapterIds.filter((id) => id !== chapterId)
    : [...current.weakChapterIds, chapterId];
  saveStudyProgress(current);
  return current;
}

export function buildChapterRevisionMarkdown(
  chapterTitle: string,
  concepts: PhysicsConcept[]
): string {
  const lines: string[] = [
    `# ${chapterTitle} — Revision Notes & Formula Sheet`,
    '',
    `> Generated on ${new Date().toLocaleDateString()} · Compatible with Notion, Obsidian, and LaTeX viewers`,
    '',
  ];

  for (const concept of concepts) {
    lines.push(`## ${concept.title}`);
    if (concept.subtitle) {
      lines.push(`*${concept.subtitle}*`);
    }
    lines.push('');

    if (concept.formulas.length > 0) {
      lines.push('### Key Formulas');
      lines.push('');
      lines.push('| Formula Name | Equation | Notes |');
      lines.push('| :--- | :---: | :--- |');
      for (const f of concept.formulas) {
        const safeLatex = f.latex.replace(/\|/g, '\\lvert ');
        const safeExplain = f.explanation.replace(/\r?\n/g, ' ').replace(/\|/g, '/');
        lines.push(`| **${f.name}** | $${safeLatex}$ | ${safeExplain} |`);
      }
      lines.push('');
    }

    const cases: SpecialCase[] =
      concept.specialCases || concept.coachingModule?.subtopics.flatMap((st) => st.cases) || [];
    if (cases.length > 0) {
      lines.push('### Special Cases & Boundary Limits');
      lines.push('');
      for (const cs of cases.slice(0, 8)) {
        lines.push(`- **${cs.title}** — Condition: $${cs.conditionLatex}$ → Result: $${cs.formulaLatex}$`);
        if (cs.jeeTrapAlert) {
          lines.push(`  - *Exam Trap:* ${cs.jeeTrapAlert}`);
        }
      }
      lines.push('');
    }

    const traps = concept.jeeMain?.trapAlerts || [];
    if (traps.length > 0) {
      lines.push('> **Exam Traps to Avoid:**');
      for (const t of traps.slice(0, 4)) {
        lines.push(`> - ${t}`);
      }
      lines.push('');
    }

    lines.push('---');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function buildSavedRevisionMarkdown(
  formulas: Array<{
    concept: PhysicsConcept;
    name: string;
    latex: string;
    explanation: string;
    isWeak: boolean;
  }>,
  cases: Array<{
    concept: PhysicsConcept;
    caseItem: SpecialCase;
  }>
): string {
  const lines: string[] = [
    '# Saved Formula Sheet & Weak Topics',
    '',
    `> Exported on ${new Date().toLocaleDateString()} · ${formulas.length} formulas · ${cases.length} special cases`,
    '',
  ];

  if (formulas.length > 0) {
    lines.push('## Saved Formulas');
    lines.push('');
    lines.push('| Status | Topic | Formula | Equation | Meaning |');
    lines.push('| :---: | :--- | :--- | :---: | :--- |');
    for (const item of formulas) {
      const status = item.isWeak ? 'Review' : 'Saved';
      const safeLatex = item.latex.replace(/\|/g, '\\lvert ');
      const safeExplain = item.explanation.replace(/\r?\n/g, ' ').replace(/\|/g, '/');
      lines.push(`| ${status} | ${item.concept.title} | **${item.name}** | $${safeLatex}$ | ${safeExplain} |`);
    }
    lines.push('');
  }

  if (cases.length > 0) {
    lines.push('## Saved Special Cases');
    lines.push('');
    for (const item of cases) {
      lines.push(`- **${item.caseItem.title}** (${item.concept.title})`);
      lines.push(`  - Condition: $${item.caseItem.conditionLatex}$`);
      lines.push(`  - Result: $${item.caseItem.formulaLatex}$`);
      if (item.caseItem.jeeTrapAlert) {
        lines.push(`  - *Exam Trap:* ${item.caseItem.jeeTrapAlert}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function downloadMarkdownFile(filename: string, content: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.md') ? filename : `${filename}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, 5000);
}
