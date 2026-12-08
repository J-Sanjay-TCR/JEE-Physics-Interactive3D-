import fs from 'fs';
import { jsPDF } from 'jspdf';
import { CHAPTERS, ALL_CONCEPTS, CATEGORIES } from '../src/data/allConcepts';
import { JEE_CHAPTER_SHEETS, JeeChapterSheet } from '../src/data/jeeFormulaSheetData';
import { formatToStandardLatexMath, preprocessAndWrapFormula } from '../src/utils/latexPreprocessor';
import { formatLatexToRichProse } from '../src/utils/mathPdfRenderer';
import { sanitizeUnicodeForPdf } from '../src/utils/pdfGenerator';

export interface ServerPdfResult {
  buffer: Buffer;
  fileName: string;
  chapterName: string;
  pageCount: number;
}

const PT_TO_MM = 0.352778;

/* =========================================================================
   FONT LOADING (NotoSerif + DejaVuSans FOR 100% UNICODE MATH & TEXTBOOK ITALICS)
   ========================================================================= */

let cachedNotoSerifReg: string | null = null;
let cachedNotoSerifBold: string | null = null;
let cachedNotoSerifItalic: string | null = null;
let cachedNotoSerifBoldItalic: string | null = null;
let cachedDejaVuSans: string | null = null;
let cachedDejaVuSansBold: string | null = null;

function readFontBase64(paths: string[]): string | null {
  for (const p of paths) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p).toString('base64');
    } catch {
      // ignore missing path
    }
  }
  return null;
}

export function loadServerPdfFonts(doc: jsPDF): { hasNotoSerif: boolean; hasDejaVuSans: boolean } {
  try {
    if (!cachedNotoSerifReg) {
      cachedNotoSerifReg = readFontBase64([
        '/usr/share/fonts/truetype/noto/NotoSerif-Regular.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
      ]);
    }
    if (!cachedNotoSerifBold) {
      cachedNotoSerifBold = readFontBase64([
        '/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
      ]);
    }
    if (!cachedNotoSerifItalic) {
      cachedNotoSerifItalic = readFontBase64([
        '/usr/share/fonts/truetype/noto/NotoSerif-Italic.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',
      ]);
    }
    if (!cachedNotoSerifBoldItalic) {
      cachedNotoSerifBoldItalic = readFontBase64([
        '/usr/share/fonts/truetype/noto/NotoSerif-BoldItalic.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf',
      ]);
    }
    if (!cachedDejaVuSans) {
      cachedDejaVuSans = readFontBase64([
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
      ]);
    }
    if (!cachedDejaVuSansBold) {
      cachedDejaVuSansBold = readFontBase64([
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
      ]);
    }

    let hasNotoSerif = false;
    let hasDejaVuSans = false;

    if (cachedNotoSerifReg) {
      doc.addFileToVFS('NotoSerif-Regular.ttf', cachedNotoSerifReg);
      doc.addFont('NotoSerif-Regular.ttf', 'NotoSerif', 'normal');
      hasNotoSerif = true;
      if (cachedNotoSerifBold) {
        doc.addFileToVFS('NotoSerif-Bold.ttf', cachedNotoSerifBold);
        doc.addFont('NotoSerif-Bold.ttf', 'NotoSerif', 'bold');
      }
      if (cachedNotoSerifItalic) {
        doc.addFileToVFS('NotoSerif-Italic.ttf', cachedNotoSerifItalic);
        doc.addFont('NotoSerif-Italic.ttf', 'NotoSerif', 'italic');
      }
      if (cachedNotoSerifBoldItalic) {
        doc.addFileToVFS('NotoSerif-BoldItalic.ttf', cachedNotoSerifBoldItalic);
        doc.addFont('NotoSerif-BoldItalic.ttf', 'NotoSerif', 'bolditalic');
      }
    }

    if (cachedDejaVuSans) {
      doc.addFileToVFS('DejaVuSans.ttf', cachedDejaVuSans);
      doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
      hasDejaVuSans = true;
      if (cachedDejaVuSansBold) {
        doc.addFileToVFS('DejaVuSans-Bold.ttf', cachedDejaVuSansBold);
        doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
      }
    }

    (doc as any)._hasNotoSerif = hasNotoSerif;
    (doc as any)._hasDejaVuSans = hasDejaVuSans;
    return { hasNotoSerif, hasDejaVuSans };
  } catch (err) {
    console.warn('Could not load server PDF TTF fonts:', err);
    return { hasNotoSerif: false, hasDejaVuSans: false };
  }
}

export function findJeeSheetOnServer(chapterId: string, chapterName: string): JeeChapterSheet | undefined {
  const normId = chapterId.toLowerCase().trim();
  const normName = chapterName.toLowerCase().trim();

  return JEE_CHAPTER_SHEETS.find((s) => {
    if (s.id.toLowerCase() === normId) return true;
    if (s.name.toLowerCase() === normName) return true;
    if (s.aliases.some((a) => a.toLowerCase() === normId || a.toLowerCase() === normName)) return true;
    if (normId.includes(s.id) || s.id.includes(normId)) return true;
    return false;
  });
}

/* =========================================================================
   MATH SYMBOL TABLES & SHARED NORMALIZATION
   ========================================================================= */

const GREEK_MAP: Record<string, string> = {
  theta: 'θ', Theta: 'Θ', alpha: 'α', beta: 'β', gamma: 'γ', Gamma: 'Γ',
  delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  iota: 'ι', kappa: 'κ', lambda: 'λ', Lambda: 'Λ', mu: 'μ', nu: 'ν',
  xi: 'ξ', Xi: 'Ξ', pi: 'π', Pi: 'Π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', Phi: 'Φ', chi: 'χ',
  psi: 'ψ', Psi: 'Ψ', omega: 'ω', Omega: 'Ω',
};

const SYMBOL_MAP: Record<string, string> = {
  pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷', ast: '*',
  circ: '°', degree: '°', approx: '≈', equiv: '≡', sim: '∼',
  neq: '≠', ne: '≠', leq: '≤', le: '≤', geq: '≥', ge: '≥',
  ll: '≪', gg: '≫', subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇',
  in: '∈', notin: '∉', forall: '∀', exists: '∃', nabla: '∇', partial: '∂',
  infty: '∞', ell: 'ℓ', AA: 'Å', to: '→', rightarrow: '→', leftarrow: '←',
  Rightarrow: '⇒', implies: '⟹', iff: '⟺', Leftrightarrow: '⇔',
  leftrightarrow: '↔', uparrow: '↑', downarrow: '↓', int: '∫', iint: '∬',
  oint: '∮', sum: '∑', prod: '∏', propto: '∝', angle: '∠', perp: '⊥', parallel: '∥',
};

const MATH_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'sinh', 'cosh', 'tanh', 'coth',
  'arcsin', 'arccos', 'arctan',
  'ln', 'log', 'exp', 'lg',
  'lim', 'max', 'min', 'inf', 'sup',
  'det', 'deg', 'arg', 'avg', 'rms',
  'net', 'total', 'ext', 'int', 'rel', 'com', 'eff',
]);

// Characters present in DejaVuSans that are absent from NotoSerif
const DEJAVU_SANS_ONLY_RE = /[∓≈≠≤≥≪≫⟹⟺⇒⇔→←↔↑↓∞∝√∫∬∮∑∏∂∇−∼≡⊂⊃⊆⊇∈∉∀∃∠⊥∥ℓ]/;

function setFontForSegment(
  doc: jsPDF,
  text: string,
  ptSize: number,
  preferSerif: boolean,
  italic = false,
  bold = false
) {
  const hasNotoSerif = (doc as any)._hasNotoSerif ?? false;
  const hasDejaVuSans = (doc as any)._hasDejaVuSans ?? false;

  if (preferSerif && hasNotoSerif && !DEJAVU_SANS_ONLY_RE.test(text)) {
    const style = bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal';
    doc.setFont('NotoSerif', style);
    doc.setFontSize(ptSize);
    return;
  }

  if (hasDejaVuSans) {
    doc.setFont('DejaVuSans', bold ? 'bold' : 'normal');
    doc.setFontSize(ptSize);
    return;
  }

  const fallbackFont = preferSerif ? 'times' : 'helvetica';
  const fallbackStyle = bold && italic ? 'bolditalic' : bold ? 'bold' : italic ? 'italic' : 'normal';
  doc.setFont(fallbackFont, fallbackStyle);
  doc.setFontSize(ptSize);
}

function measureSegmentWidthMm(
  doc: jsPDF,
  text: string,
  ptSize: number,
  preferSerif: boolean,
  italic = false,
  bold = false
): number {
  if (!text) return 0;
  let total = 0;
  // Split into contiguous runs that either need DejaVuSans or can use NotoSerif
  let run = '';
  let runNeedsSans = DEJAVU_SANS_ONLY_RE.test(text[0]);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const chNeedsSans = DEJAVU_SANS_ONLY_RE.test(ch);
    if (chNeedsSans !== runNeedsSans) {
      setFontForSegment(doc, run, ptSize, preferSerif, italic, bold);
      total += doc.getTextWidth(run);
      run = ch;
      runNeedsSans = chNeedsSans;
    } else {
      run += ch;
    }
  }
  if (run) {
    setFontForSegment(doc, run, ptSize, preferSerif, italic, bold);
    total += doc.getTextWidth(run);
  }
  return total;
}

function drawSegmentTextMm(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  ptSize: number,
  preferSerif: boolean,
  italic = false,
  bold = false
) {
  if (!text) return;
  let curX = x;
  let run = '';
  let runNeedsSans = DEJAVU_SANS_ONLY_RE.test(text[0]);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const chNeedsSans = DEJAVU_SANS_ONLY_RE.test(ch);
    if (chNeedsSans !== runNeedsSans) {
      setFontForSegment(doc, run, ptSize, preferSerif, italic, bold);
      doc.text(run, curX, y);
      curX += doc.getTextWidth(run);
      run = ch;
      runNeedsSans = chNeedsSans;
    } else {
      run += ch;
    }
  }
  if (run) {
    setFontForSegment(doc, run, ptSize, preferSerif, italic, bold);
    doc.text(run, curX, y);
  }
}

function preprocessServerFormula(formula: string): string {
  if (!formula) return '';
  let str = String(formula).trim();

  str = str.replace(/\\begin\{[^{}]*\}|\\end\{[^{}]*\}/g, '').trim();
  str = str.replace(/\\boxed\{([^{}]*)\}/g, '$1');

  const labelProtected: string[] = [];
  str = str.replace(
    /\((Diopters|Relaxed eye at [^)]+|At near point [^)]+|At infinity|in meters|unitless)\)/gi,
    (_full, inner) => {
      const idx = labelProtected.length;
      labelProtected.push(`  \\text{(${inner})}`);
      return `__LBL_PROT_${idx}__`;
    }
  );

  str = formatToStandardLatexMath(str);
  str = str.replace(/__LBL_PROT_(\d+)__/g, (_, idx) => labelProtected[Number(idx)] ?? '');

  str = str.replace(/\\%/g, '%');
  str = str.replace(/\\text\{\s*\\AA\s*\}/g, 'Å');
  str = str.replace(/\\AA\b/g, 'Å');
  str = str.replace(/\\(?:mathrm|mathit|mathbf)\{([^{}]*)\}/g, '\\text{$1}');
  str = str.replace(/\\(?:left|right)\s*([()[\]|.])/g, '$1');
  str = str.replace(/\\(?:left|right)\s*\\([{}|])/g, '$1');
  str = str.replace(/\\(?:left|right)\b/g, '');
  str = str.replace(/\\quad|\\qquad/g, '  ');
  str = str.replace(/\\[,;!]/g, ' ');
  str = str.replace(/\\max\b/g, '\\text{max}');
  str = str.replace(/\\min\b/g, '\\text{min}');

  return str.replace(/\s+/g, ' ').trim();
}

function hasLongProseSentence(raw: string): boolean {
  const cleaned = raw
    .replace(/\\(?:text|mathrm|textbf|textit)\{[^{}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ');
  return /\b[a-zA-Z]{3,}(?:\s+[a-zA-Z]{2,}){3,}\b/.test(cleaned);
}

/* =========================================================================
   RECURSIVE VECTOR PDF MATH LAYOUT ENGINE (100% VECTOR, ZERO RASTER BLUR)
   ========================================================================= */

interface PdfMathBox {
  width: number;   // mm
  ascent: number;  // mm above baseline
  descent: number; // mm below baseline
  height: number;  // ascent + descent in mm
  draw: (doc: jsPDF, x: number, yBaseline: number, color: number[]) => void;
}

function createTextMathBox(
  doc: jsPDF,
  text: string,
  ptSize: number,
  isItalic: boolean,
  isBold = false,
  preferSerif = true
): PdfMathBox {
  const emMm = ptSize * PT_TO_MM;
  const ascent = emMm * 0.74;
  const descent = emMm * 0.25;
  const width = measureSegmentWidthMm(doc, text, ptSize, preferSerif, isItalic, isBold);

  return {
    width,
    ascent,
    descent,
    height: ascent + descent,
    draw: (d, x, yBaseline, color) => {
      d.setTextColor(color[0], color[1], color[2]);
      drawSegmentTextMm(d, text, x, yBaseline, ptSize, preferSerif, isItalic, isBold);
    },
  };
}

function createHorizontalBoxes(boxes: PdfMathBox[]): PdfMathBox {
  if (boxes.length === 0) {
    return { width: 0, ascent: 2.2, descent: 0.7, height: 2.9, draw: () => {} };
  }
  if (boxes.length === 1) return boxes[0];

  const width = boxes.reduce((s, b) => s + b.width, 0);
  const ascent = Math.max(...boxes.map((b) => b.ascent));
  const descent = Math.max(...boxes.map((b) => b.descent));

  return {
    width,
    ascent,
    descent,
    height: ascent + descent,
    draw: (doc, startX, yBaseline, color) => {
      let curX = startX;
      for (const b of boxes) {
        b.draw(doc, curX, yBaseline, color);
        curX += b.width;
      }
    },
  };
}

function createStackedVerticalBoxes(rows: PdfMathBox[], lineGapMm: number): PdfMathBox {
  if (rows.length === 0) {
    return { width: 0, ascent: 2.2, descent: 0.7, height: 2.9, draw: () => {} };
  }
  if (rows.length === 1) return rows[0];

  const maxW = Math.max(...rows.map((r) => r.width));
  const totalH = rows.reduce((acc, r, i) => acc + r.height + (i < rows.length - 1 ? lineGapMm : 0), 0);
  const ascent = rows[0].ascent;
  const descent = totalH - ascent;

  return {
    width: maxW,
    ascent,
    descent,
    height: totalH,
    draw: (doc, startX, firstBaselineY, color) => {
      let curTop = firstBaselineY - rows[0].ascent;
      rows.forEach((row, i) => {
        row.draw(doc, startX, curTop + row.ascent, color);
        curTop += row.height + (i < rows.length - 1 ? lineGapMm : 0);
      });
    },
  };
}

function indentMathBox(box: PdfMathBox, indentMm: number): PdfMathBox {
  return {
    width: box.width + indentMm,
    ascent: box.ascent,
    descent: box.descent,
    height: box.height,
    draw: (doc, x, yB, color) => box.draw(doc, x + indentMm, yB, color),
  };
}

function createFractionMathBox(numBox: PdfMathBox, denBox: PdfMathBox, ptSize: number): PdfMathBox {
  const emMm = ptSize * PT_TO_MM;
  const padX = emMm * 0.22;
  const barThickness = Math.max(0.18, emMm * 0.055);
  const gapY = emMm * 0.14;
  const axisAboveBaseline = emMm * 0.28;

  const contentW = Math.max(numBox.width, denBox.width);
  const totalW = contentW + padX * 2;
  const ascent = axisAboveBaseline + gapY + numBox.height;
  const descent = Math.max(0.4, denBox.height + gapY - axisAboveBaseline);

  return {
    width: totalW + emMm * 0.12,
    ascent,
    descent,
    height: ascent + descent,
    draw: (doc, x, yBaseline, color) => {
      const axisY = yBaseline - axisAboveBaseline;
      const barStartX = x + emMm * 0.06;

      // Numerator centered cleanly above fraction bar
      const numX = barStartX + (totalW - numBox.width) / 2;
      const numBaseY = axisY - gapY - numBox.descent;
      numBox.draw(doc, numX, numBaseY, color);

      // Crisp horizontal fraction bar
      doc.setDrawColor(color[0], color[1], color[2]);
      doc.setLineWidth(barThickness);
      doc.line(barStartX, axisY, barStartX + totalW, axisY);

      // Denominator centered cleanly below fraction bar
      const denX = barStartX + (totalW - denBox.width) / 2;
      const denBaseY = axisY + gapY + denBox.ascent;
      denBox.draw(doc, denX, denBaseY, color);
    },
  };
}

function createRadicalMathBox(radBox: PdfMathBox, indexBox: PdfMathBox | null, ptSize: number): PdfMathBox {
  const emMm = ptSize * PT_TO_MM;
  const hookW = emMm * 0.62;
  const gapTop = emMm * 0.16;
  const padRight = emMm * 0.14;
  const lineW = Math.max(0.18, emMm * 0.055);

  const indexOffset = indexBox ? Math.max(0, indexBox.width - hookW * 0.35) : 0;
  const totalW = indexOffset + hookW + radBox.width + padRight;
  const ascent = radBox.ascent + gapTop;
  const descent = Math.max(radBox.descent, emMm * 0.22);

  return {
    width: totalW,
    ascent,
    descent,
    height: ascent + descent,
    draw: (doc, x, yBaseline, color) => {
      const topY = yBaseline - radBox.ascent - gapTop * 0.72;
      const bottomY = yBaseline + Math.min(radBox.descent, emMm * 0.14);
      const midY = (topY + bottomY) / 2 + emMm * 0.05;

      const symStartX = x + indexOffset;
      const valleyX = symStartX + hookW * 0.42;
      const peakX = symStartX + hookW * 0.85;
      const contentX = symStartX + hookW;

      doc.setDrawColor(color[0], color[1], color[2]);
      doc.setLineWidth(lineW);

      // Vector radical tick + V + vinculum bar
      doc.line(symStartX, midY, symStartX + hookW * 0.16, midY - emMm * 0.08);
      doc.line(symStartX + hookW * 0.16, midY - emMm * 0.08, valleyX, bottomY);
      doc.line(valleyX, bottomY, peakX, topY);
      doc.line(peakX, topY, contentX + radBox.width + padRight * 0.5, topY);

      if (indexBox) {
        indexBox.draw(doc, x, midY - emMm * 0.18, color);
      }

      radBox.draw(doc, contentX, yBaseline, color);
    },
  };
}

function createScriptMathBox(
  baseBox: PdfMathBox,
  subBox: PdfMathBox | null,
  supBox: PdfMathBox | null,
  ptSize: number
): PdfMathBox {
  const emMm = ptSize * PT_TO_MM;
  const supOffsetY = baseBox.ascent * 0.56;
  const subOffsetY = Math.max(baseBox.descent * 0.72, emMm * 0.28);

  const subW = subBox ? subBox.width : 0;
  const supW = supBox ? supBox.width : 0;
  const scriptW = Math.max(subW, supW);

  const ascent = Math.max(baseBox.ascent, supBox ? supOffsetY + supBox.ascent : 0);
  const descent = Math.max(baseBox.descent, subBox ? subOffsetY + subBox.descent : 0);

  return {
    width: baseBox.width + scriptW + emMm * 0.04,
    ascent,
    descent,
    height: ascent + descent,
    draw: (doc, x, yBaseline, color) => {
      baseBox.draw(doc, x, yBaseline, color);
      const sx = x + baseBox.width + emMm * 0.02;
      if (supBox) {
        supBox.draw(doc, sx, yBaseline - supOffsetY, color);
      }
      if (subBox) {
        subBox.draw(doc, sx, yBaseline + subOffsetY, color);
      }
    },
  };
}

function createAccentMathBox(baseBox: PdfMathBox, accentType: 'vec' | 'hat' | 'bar' | 'dot' | 'ddot' | 'tilde', ptSize: number): PdfMathBox {
  const emMm = ptSize * PT_TO_MM;
  const gap = emMm * 0.14;
  const accentH = accentType === 'hat' ? emMm * 0.24 : emMm * 0.2;
  const lineW = Math.max(0.16, emMm * 0.05);

  return {
    width: baseBox.width,
    ascent: baseBox.ascent + gap + accentH,
    descent: baseBox.descent,
    height: baseBox.height + gap + accentH,
    draw: (doc, x, yBaseline, color) => {
      baseBox.draw(doc, x, yBaseline, color);
      const topY = yBaseline - baseBox.ascent - gap;
      const cx = x + baseBox.width / 2;

      doc.setDrawColor(color[0], color[1], color[2]);
      doc.setFillColor(color[0], color[1], color[2]);
      doc.setLineWidth(lineW);

      if (accentType === 'vec') {
        const x1 = x + emMm * 0.06;
        const x2 = x + baseBox.width - emMm * 0.04;
        doc.line(x1, topY, x2, topY);
        doc.line(x2 - emMm * 0.16, topY - emMm * 0.1, x2, topY);
        doc.line(x2 - emMm * 0.16, topY + emMm * 0.1, x2, topY);
      } else if (accentType === 'hat') {
        const hw = Math.min(baseBox.width * 0.45, emMm * 0.26);
        doc.line(cx - hw, topY + emMm * 0.08, cx, topY - emMm * 0.12);
        doc.line(cx, topY - emMm * 0.12, cx + hw, topY + emMm * 0.08);
      } else if (accentType === 'bar') {
        doc.line(x + emMm * 0.06, topY, x + baseBox.width - emMm * 0.06, topY);
      } else if (accentType === 'dot') {
        doc.circle(cx, topY, Math.max(0.16, emMm * 0.055), 'F');
      } else if (accentType === 'ddot') {
        doc.circle(cx - emMm * 0.12, topY, Math.max(0.14, emMm * 0.05), 'F');
        doc.circle(cx + emMm * 0.12, topY, Math.max(0.14, emMm * 0.05), 'F');
      } else if (accentType === 'tilde') {
        const hw = Math.min(baseBox.width * 0.45, emMm * 0.26);
        doc.line(cx - hw, topY + 0.05, cx, topY - 0.08);
        doc.line(cx, topY - 0.08, cx + hw, topY + 0.05);
      }
    },
  };
}

function createDelimiterBox(
  doc: jsPDF,
  innerBox: PdfMathBox,
  openSym: string,
  closeSym: string,
  ptSize: number
): PdfMathBox {
  const emMm = ptSize * PT_TO_MM;
  // Scale delimiter proportionally when enclosing tall fractions/radicals
  const ratio = Math.max(1, innerBox.height / (emMm * 1.15));
  const scaledPt = ratio > 1.25 ? Math.min(ptSize * 1.9, ptSize * (0.85 + ratio * 0.45)) : ptSize;

  const openBox = createTextMathBox(doc, openSym, scaledPt, false, false, true);
  const closeBox = createTextMathBox(doc, closeSym, scaledPt, false, false, true);
  const padMm = ratio > 1.25 ? emMm * 0.1 : 0;

  const totalW = openBox.width + closeBox.width + innerBox.width + padMm * 2;
  const ascent = Math.max(innerBox.ascent, openBox.ascent);
  const descent = Math.max(innerBox.descent, openBox.descent);

  return {
    width: totalW,
    ascent,
    descent,
    height: ascent + descent,
    draw: (d, x, yBaseline, color) => {
      const midOffset = (innerBox.descent - innerBox.ascent) / 2;
      const delMidOffset = (openBox.descent - openBox.ascent) / 2;
      const delBaseY = ratio > 1.25 ? yBaseline + (midOffset - delMidOffset) * 0.82 : yBaseline;

      openBox.draw(d, x, delBaseY, color);
      innerBox.draw(d, x + openBox.width + padMm, yBaseline, color);
      closeBox.draw(d, x + openBox.width + padMm + innerBox.width + padMm, delBaseY, color);
    },
  };
}

function extractEnclosedDelimiters(
  str: string,
  startIndex: number,
  openChar: string,
  closeChar: string
): { content: string; rawLength: number } {
  let depth = 0;
  let endIndex = -1;
  for (let i = startIndex; i < str.length; i++) {
    if (str[i] === openChar) depth++;
    else if (str[i] === closeChar) {
      depth--;
      if (depth === 0) {
        endIndex = i;
        break;
      }
    }
  }
  if (endIndex === -1) {
    return {
      content: str.substring(startIndex + 1),
      rawLength: Math.max(1, str.length - startIndex),
    };
  }
  return {
    content: str.substring(startIndex + 1, endIndex),
    rawLength: endIndex - startIndex + 1,
  };
}

function readNextAtom(str: string, startIndex: number): { content: string; nextIndex: number } {
  let i = startIndex;
  while (i < str.length && str[i] === ' ') i++;
  if (i >= str.length) return { content: '', nextIndex: i };

  if (str[i] === '{') {
    const enc = extractEnclosedDelimiters(str, i, '{', '}');
    return { content: enc.content, nextIndex: i + enc.rawLength };
  }
  if (str[i] === '\\') {
    const cmdMatch = str.slice(i).match(/^\\[a-zA-Z]+/);
    if (cmdMatch) {
      return { content: cmdMatch[0], nextIndex: i + cmdMatch[0].length };
    }
  }
  return { content: str[i], nextIndex: i + 1 };
}

function matchOperator(str: string, index: number): { symbol: string; length: number } | null {
  const ops = [
    { prefix: '\\implies', symbol: '⟹' },
    { prefix: '\\iff', symbol: '⟺' },
    { prefix: '\\approx', symbol: '≈' },
    { prefix: '\\equiv', symbol: '≡' },
    { prefix: '\\propto', symbol: '∝' },
    { prefix: '\\times', symbol: '×' },
    { prefix: '\\cdot', symbol: '·' },
    { prefix: '\\neq', symbol: '≠' },
    { prefix: '\\leq', symbol: '≤' },
    { prefix: '\\geq', symbol: '≥' },
    { prefix: '\\sim', symbol: '∼' },
    { prefix: '\\pm', symbol: '±' },
    { prefix: '\\mp', symbol: '∓' },
    { prefix: '\\le', symbol: '≤' },
    { prefix: '\\ge', symbol: '≥' },
    { prefix: '\\ll', symbol: '≪' },
    { prefix: '\\gg', symbol: '≫' },
    { prefix: '\\to', symbol: '→' },
    { prefix: '<=>', symbol: '⟺' },
    { prefix: '==', symbol: '=' },
    { prefix: '<=', symbol: '≤' },
    { prefix: '>=', symbol: '≥' },
    { prefix: '!=', symbol: '≠' },
    { prefix: '~=', symbol: '≈' },
    { prefix: '=>', symbol: '⟹' },
    { prefix: '->', symbol: '→' },
    { prefix: '=', symbol: '=' },
    { prefix: '+', symbol: '+' },
    { prefix: '-', symbol: '−' },
    { prefix: '·', symbol: '·' },
    { prefix: '±', symbol: '±' },
    { prefix: '×', symbol: '×' },
    { prefix: '≈', symbol: '≈' },
    { prefix: '≠', symbol: '≠' },
    { prefix: '≤', symbol: '≤' },
    { prefix: '≥', symbol: '≥' },
    { prefix: '≪', symbol: '≪' },
    { prefix: '≫', symbol: '≫' },
    { prefix: '∝', symbol: '∝' },
    { prefix: '<', symbol: '<' },
    { prefix: '>', symbol: '>' },
  ];

  for (const op of ops) {
    if (str.startsWith(op.prefix, index)) {
      return { symbol: op.symbol, length: op.prefix.length };
    }
  }
  return null;
}

function parseSinglePdfAtom(
  expr: string,
  index: number,
  ptSize: number,
  doc: jsPDF
): { box: PdfMathBox; nextIndex: number } {
  const remaining = expr.slice(index);

  // 1. \frac{num}{den}
  if (remaining.startsWith('\\frac')) {
    let p = index + 5;
    while (p < expr.length && expr[p] === ' ') p++;
    const numAtom = readNextAtom(expr, p);
    p = numAtom.nextIndex;
    while (p < expr.length && expr[p] === ' ') p++;
    const denAtom = readNextAtom(expr, p);

    const subPt = Math.max(5.8, ptSize * 0.82);
    const numBox = buildPdfMathLayout(numAtom.content, subPt, doc);
    const denBox = buildPdfMathLayout(denAtom.content, subPt, doc);
    return {
      box: createFractionMathBox(numBox, denBox, ptSize),
      nextIndex: denAtom.nextIndex,
    };
  }

  // 2. \sqrt[n]{rad} or \sqrt{rad}
  if (remaining.startsWith('\\sqrt')) {
    let p = index + 5;
    while (p < expr.length && expr[p] === ' ') p++;
    let indexBox: PdfMathBox | null = null;
    if (expr[p] === '[') {
      const closeB = expr.indexOf(']', p);
      if (closeB !== -1) {
        indexBox = buildPdfMathLayout(expr.slice(p + 1, closeB), Math.max(5.0, ptSize * 0.6), doc);
        p = closeB + 1;
        while (p < expr.length && expr[p] === ' ') p++;
      }
    }
    const radAtom = readNextAtom(expr, p);
    const radBox = buildPdfMathLayout(radAtom.content, ptSize * 0.94, doc);
    return {
      box: createRadicalMathBox(radBox, indexBox, ptSize),
      nextIndex: radAtom.nextIndex,
    };
  }

  // 3. Vector accents
  const accentMatch = remaining.match(/^\\(vec|hat|bar|dot|ddot|tilde)\b/);
  if (accentMatch) {
    let p = index + accentMatch[0].length;
    while (p < expr.length && expr[p] === ' ') p++;
    const targetAtom = readNextAtom(expr, p);
    const targetBox = buildPdfMathLayout(targetAtom.content, ptSize, doc);
    return {
      box: createAccentMathBox(targetBox, accentMatch[1] as any, ptSize),
      nextIndex: targetAtom.nextIndex,
    };
  }

  // 4. \text{...}, \mathrm{...}, \mathbf{...}, \textbf{...}, \textit{...}
  const textCmdMatch = remaining.match(/^\\(text|mathrm|mathbf|textbf|textit)\{/);
  if (textCmdMatch) {
    const braceStart = index + textCmdMatch[0].length - 1;
    const enclosed = extractEnclosedDelimiters(expr, braceStart, '{', '}');
    const cleanText = enclosed.content.replace(/\\text\{\s*\\AA\s*\}/g, 'Å').replace(/\\AA\b/g, 'Å');
    const isBold = textCmdMatch[1] === 'mathbf' || textCmdMatch[1] === 'textbf';
    const isItalic = textCmdMatch[1] === 'textit';
    return {
      box: createTextMathBox(doc, cleanText, ptSize, isItalic, isBold, true),
      nextIndex: braceStart + enclosed.rawLength,
    };
  }

  // 5. Bare {...} group (silently unwrap cleanly)
  if (expr[index] === '{') {
    const enclosed = extractEnclosedDelimiters(expr, index, '{', '}');
    return {
      box: buildPdfMathLayout(enclosed.content, ptSize, doc),
      nextIndex: index + enclosed.rawLength,
    };
  }

  // 6. Parentheses (...) or [...]
  if (expr[index] === '(' || expr[index] === '[') {
    const open = expr[index];
    const close = open === '(' ? ')' : ']';
    const enclosed = extractEnclosedDelimiters(expr, index, open, close);
    const innerBox = buildPdfMathLayout(enclosed.content, ptSize, doc);
    return {
      box: createDelimiterBox(doc, innerBox, open, close, ptSize),
      nextIndex: index + enclosed.rawLength,
    };
  }

  // 7. Literal escaped braces \{ \} or \| or \, \;
  if (remaining.startsWith('\\{')) return { box: createTextMathBox(doc, '{', ptSize, false), nextIndex: index + 2 };
  if (remaining.startsWith('\\}')) return { box: createTextMathBox(doc, '}', ptSize, false), nextIndex: index + 2 };
  if (remaining.startsWith('\\|')) return { box: createTextMathBox(doc, '∥', ptSize, false), nextIndex: index + 2 };

  // 8. Relational / binary operators
  const opMatch = matchOperator(expr, index);
  if (opMatch) {
    const space = ` ${opMatch.symbol} `;
    return {
      box: createTextMathBox(doc, space, ptSize, false),
      nextIndex: index + opMatch.length,
    };
  }

  // 9. Backslash commands (Greek, math symbols, math functions)
  if (expr[index] === '\\') {
    const cmdMatch = remaining.match(/^\\([a-zA-Z]+)/);
    if (cmdMatch) {
      const cmd = cmdMatch[1];
      const nextPos = index + cmdMatch[0].length;
      if (GREEK_MAP[cmd]) {
        const isCapGreek = /^[A-Z]/.test(cmd);
        return { box: createTextMathBox(doc, GREEK_MAP[cmd], ptSize, !isCapGreek), nextIndex: nextPos };
      }
      if (SYMBOL_MAP[cmd]) {
        return { box: createTextMathBox(doc, ` ${SYMBOL_MAP[cmd]} `, ptSize, false), nextIndex: nextPos };
      }
      if (MATH_FUNCTIONS.has(cmd)) {
        return { box: createTextMathBox(doc, cmd, ptSize, false), nextIndex: nextPos };
      }
      return { box: createTextMathBox(doc, cmd, ptSize, false), nextIndex: nextPos };
    }
  }

  // 10. Recognized upright word functions without leading backslash
  const wordMatch = remaining.match(/^([a-zA-Z]+)/);
  if (wordMatch) {
    const word = wordMatch[1];
    if (MATH_FUNCTIONS.has(word)) {
      return {
        box: createTextMathBox(doc, word, ptSize, false),
        nextIndex: index + word.length,
      };
    }
  }

  // 11. Multi-digit numbers
  const numMatch = remaining.match(/^(\d+(?:\.\d+)?)/);
  if (numMatch) {
    return {
      box: createTextMathBox(doc, numMatch[1], ptSize, false),
      nextIndex: index + numMatch[1].length,
    };
  }

  // 12. Comma / Semicolon / Colon punctuation
  if (expr[index] === ',' || expr[index] === ';') {
    return {
      box: createTextMathBox(doc, `${expr[index]}  `, ptSize, false),
      nextIndex: index + 1,
    };
  }

  // 13. Single variable or character
  const ch = expr[index];
  const isItalicVar = /[a-zA-Z]/.test(ch);
  return {
    box: createTextMathBox(doc, ch, ptSize, isItalicVar),
    nextIndex: index + 1,
  };
}

function buildPdfMathLayout(expr: string, ptSize: number, doc: jsPDF): PdfMathBox {
  const trimmed = expr.trim();
  if (!trimmed) {
    return createTextMathBox(doc, '', ptSize, false);
  }

  const tokens: PdfMathBox[] = [];
  let i = 0;

  while (i < trimmed.length) {
    if (trimmed[i] === ' ') {
      tokens.push(createTextMathBox(doc, ' ', ptSize * 0.72, false));
      while (i < trimmed.length && trimmed[i] === ' ') i++;
      continue;
    }

    const atom = parseSinglePdfAtom(trimmed, i, ptSize, doc);
    i = atom.nextIndex;

    // Attach subscript and/or superscript in coordinate space (no phonetic tofu!)
    let subBox: PdfMathBox | null = null;
    let supBox: PdfMathBox | null = null;
    let keepChecking = true;

    while (keepChecking && i < trimmed.length) {
      keepChecking = false;
      let peekIdx = i;
      while (peekIdx < trimmed.length && trimmed[peekIdx] === ' ') peekIdx++;

      if (peekIdx < trimmed.length && trimmed[peekIdx] === '_') {
        keepChecking = true;
        i = peekIdx + 1;
        const subAtom = readNextAtom(trimmed, i);
        i = subAtom.nextIndex;
        const scriptPt = Math.max(5.2, ptSize * 0.72);
        const rawSub = subAtom.content.trim();
        if (/^[a-zA-Z]{2,}$/.test(rawSub) && !rawSub.startsWith('\\')) {
          subBox = createTextMathBox(doc, rawSub, scriptPt, false);
        } else {
          subBox = buildPdfMathLayout(rawSub, scriptPt, doc);
        }
      } else if (peekIdx < trimmed.length && trimmed[peekIdx] === '^') {
        keepChecking = true;
        i = peekIdx + 1;
        const supAtom = readNextAtom(trimmed, i);
        i = supAtom.nextIndex;
        const scriptPt = Math.max(5.2, ptSize * 0.72);
        supBox = buildPdfMathLayout(supAtom.content, scriptPt, doc);
      }
    }

    if (subBox || supBox) {
      tokens.push(createScriptMathBox(atom.box, subBox, supBox, ptSize));
    } else {
      tokens.push(atom.box);
    }
  }

  return createHorizontalBoxes(tokens);
}

/* =========================================================================
   RESPONSIVE MULTI-LINE MATH & MIXED-PROSE BUILDER
   ========================================================================= */

function splitTopLevelKeepDelim(str: string, delims: string[]): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    else if (ch === '}' || ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      for (const d of delims) {
        if (str.startsWith(d, i)) {
          const endPos = i + d.length;
          parts.push(str.slice(start, endPos).trim());
          start = endPos;
          i = endPos - 1;
          break;
        }
      }
    }
  }
  const rem = str.slice(start).trim();
  if (rem) parts.push(rem);
  return parts.filter(Boolean);
}

function splitTopLevelBeforeEquals(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    else if (ch === '}' || ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && ch === '=' && str[i - 1] !== '<' && str[i - 1] !== '>' && str[i - 1] !== '!') {
      const piece = str.slice(start, i).trim();
      if (piece) parts.push(piece);
      start = i;
    }
  }
  const rem = str.slice(start).trim();
  if (rem) parts.push(rem);
  return parts;
}

function packChunksIntoPdfLines(
  chunks: string[],
  ptSize: number,
  doc: jsPDF,
  maxWidthMm: number,
  indentMm = 0
): PdfMathBox[] {
  const lines: PdfMathBox[] = [];
  let currentExpr = '';
  let currentBox: PdfMathBox | null = null;

  for (const chunk of chunks) {
    const candidateExpr = currentExpr ? `${currentExpr} ${chunk}` : chunk;
    const candidateBox = buildPdfMathLayout(candidateExpr, ptSize, doc);
    const effectiveMax = lines.length > 0 && indentMm > 0 ? maxWidthMm - indentMm : maxWidthMm;

    if (currentBox && candidateBox.width > effectiveMax) {
      lines.push(lines.length > 0 && indentMm > 0 ? indentMathBox(currentBox, indentMm) : currentBox);
      currentExpr = chunk;
      currentBox = buildPdfMathLayout(chunk, ptSize, doc);
    } else {
      currentExpr = candidateExpr;
      currentBox = candidateBox;
    }
  }
  if (currentBox) {
    lines.push(lines.length > 0 && indentMm > 0 ? indentMathBox(currentBox, indentMm) : currentBox);
  }
  return lines;
}

function buildMixedProsePdfBox(
  rawInput: string,
  ptSize: number,
  doc: jsPDF,
  maxWidthMm: number
): PdfMathBox {
  const clauses = rawInput.split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
  const allRows: PdfMathBox[] = [];

  for (const clause of clauses) {
    const words = clause.split(/\s+/);
    let currentLine: PdfMathBox[] = [];
    let currentW = 0;

    for (let wi = 0; wi < words.length; wi++) {
      let token = words[wi];
      // Group simple math expressions like "f_new = 2·f," into one inline equation token
      if (/[=<>]|\\frac|\\sqrt/.test(token) || (wi + 1 < words.length && words[wi + 1] === '=')) {
        const mathParts: string[] = [token];
        while (wi + 1 < words.length) {
          const next = words[wi + 1];
          if (/^[=<>+\-·*/×^_\\0-9(]/.test(next) || (mathParts.length % 2 === 1 && /^[a-zA-Z0-9\\]/.test(next) && next.length <= 5)) {
            mathParts.push(next);
            wi++;
            if (next.endsWith(',')) break;
          } else {
            break;
          }
        }
        token = mathParts.join(' ');
      }

      const isMathToken = /[=<>_^\/\\·×±√]|\\frac|\\sqrt/.test(token) && !/^https?:/.test(token);
      const tokenBox = isMathToken
        ? buildPdfMathLayout(preprocessServerFormula(token), ptSize * 0.96, doc)
        : createTextMathBox(doc, token, ptSize * 0.9, false, false, false);

      const spaceW = ptSize * PT_TO_MM * 0.34;
      const spaceBox = createTextMathBox(doc, ' ', ptSize * 0.65, false, false, false);

      if (currentLine.length > 0 && currentW + spaceW + tokenBox.width > maxWidthMm) {
        allRows.push(createHorizontalBoxes(currentLine));
        currentLine = [tokenBox];
        currentW = tokenBox.width;
      } else {
        if (currentLine.length > 0) {
          currentLine.push(spaceBox);
          currentW += spaceW;
        }
        currentLine.push(tokenBox);
        currentW += tokenBox.width;
      }
    }
    if (currentLine.length > 0) {
      allRows.push(createHorizontalBoxes(currentLine));
    }
  }

  return createStackedVerticalBoxes(allRows, ptSize * PT_TO_MM * 0.42);
}

function buildResponsivePdfMathBox(
  rawFormula: string,
  ptSize: number,
  doc: jsPDF,
  maxWidthMm: number
): PdfMathBox {
  if (hasLongProseSentence(rawFormula)) {
    return buildMixedProsePdfBox(rawFormula, ptSize * 0.9, doc, maxWidthMm);
  }

  const cleanExpr = preprocessServerFormula(rawFormula);
  const singleBox = buildPdfMathLayout(cleanExpr, ptSize, doc);

  if (singleBox.width <= maxWidthMm) {
    return singleBox;
  }

  // Try soft line-wrap on semicolons / implications / commas
  const primaryChunks = splitTopLevelKeepDelim(cleanExpr, [';', '\\implies', ',']);
  if (primaryChunks.length > 1) {
    const lineBoxes = packChunksIntoPdfLines(primaryChunks, ptSize, doc, maxWidthMm);
    if (lineBoxes.length > 1) {
      return createStackedVerticalBoxes(lineBoxes, ptSize * PT_TO_MM * 0.55);
    }
  }

  // Try splitting chained equality before secondary '='
  const eqChunks = splitTopLevelBeforeEquals(cleanExpr);
  if (eqChunks.length > 2) {
    const grouped: string[] = [`${eqChunks[0]} ${eqChunks[1]}`];
    for (let k = 2; k < eqChunks.length; k++) grouped.push(eqChunks[k]);
    const lineBoxes = packChunksIntoPdfLines(grouped, ptSize, doc, maxWidthMm, ptSize * PT_TO_MM * 0.9);
    if (lineBoxes.length > 1) {
      return createStackedVerticalBoxes(lineBoxes, ptSize * PT_TO_MM * 0.55);
    }
  }

  // Fallback shrink slightly if still marginally wider than box
  if (singleBox.width > maxWidthMm) {
    const scalePt = Math.max(6.4, ptSize * (maxWidthMm / singleBox.width) * 0.96);
    return buildPdfMathLayout(cleanExpr, scalePt, doc);
  }

  return singleBox;
}

export function drawServerLatexFormulaBox(
  doc: jsPDF,
  rawFormula: string,
  x: number,
  y: number,
  width: number,
  options?: {
    eqNumber?: string;
    bgColor?: number[];
    borderColor?: number[];
    textColor?: number[];
    dryRun?: boolean;
  }
): number {
  const bg = options?.bgColor || [248, 250, 252];
  const border = options?.borderColor || [226, 232, 240];
  const textColor = options?.textColor || [15, 23, 42];
  const badgeReserve = options?.eqNumber ? 18 : 6;
  const maxContentWidth = Math.max(40, width - badgeReserve - 4);

  const mathBox = buildResponsivePdfMathBox(rawFormula, 10.2, doc, maxContentWidth);
  const padY = 2.0;
  const boxH = Math.max(7.2, mathBox.height + padY * 2);

  if (options?.dryRun) {
    return boxH;
  }

  doc.setFillColor(bg[0], bg[1], bg[2]);
  doc.setDrawColor(border[0], border[1], border[2]);
  doc.setLineWidth(0.2);
  doc.roundedRect(x, y, width, boxH, 0.8, 0.8, 'FD');

  if (options?.eqNumber) {
    setFontForSegment(doc, `(${options.eqNumber})`, 6.5, false, false, false);
    doc.setTextColor(100, 116, 139);
    doc.text(`(${options.eqNumber})`, x + width - 3.5, y + boxH / 2 + 0.8, { align: 'right' });
  }

  const startX = x + 3.5;
  const topOffset = (boxH - mathBox.height) / 2;
  const baselineY = y + topOffset + mathBox.ascent;
  mathBox.draw(doc, startX, baselineY, textColor);

  return boxH;
}

/* =========================================================================
   VECTOR INLINE RICH TEXT (TRUE SUBSCRIPTS/SUPERSCRIPTS IN PROSE/CONDITIONS)
   ========================================================================= */

interface RichSpan {
  text: string;
  script: 'normal' | 'sub' | 'sup';
  bold?: boolean;
}

function normalizeMathForServerRichProse(raw: string): string {
  let str = formatLatexToRichProse(raw);
  str = str.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...');
  return str.replace(/\s+/g, ' ').trim();
}

function parseServerRichSpans(raw: string): RichSpan[] {
  const spans: RichSpan[] = [];
  const regex = /(_\{([^{}]+)\}|_([a-zA-Z0-9]+)|\^\(([^()]+)\)|\^\{([^{}]+)\}|\^(-?\d+|[a-zA-Z]))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > last) {
      spans.push({ text: raw.slice(last, m.index), script: 'normal' });
    }
    const subVal = m[2] ?? m[3];
    const supVal = m[4] ?? m[5] ?? m[6];
    if (subVal !== undefined) spans.push({ text: subVal, script: 'sub' });
    else if (supVal !== undefined) spans.push({ text: supVal, script: 'sup' });
    last = regex.lastIndex;
  }
  if (last < raw.length) {
    spans.push({ text: raw.slice(last), script: 'normal' });
  }
  return spans;
}

function measureAndWrapServerRichText(
  doc: jsPDF,
  rawText: string,
  maxWidthMm: number,
  ptSize: number,
  boldPrefixLabel = true
): RichSpan[][] {
  const norm = normalizeMathForServerRichProse(rawText);
  const tokens = norm.split(/(\s+)/);
  const lines: RichSpan[][] = [];
  let curLine: RichSpan[] = [];
  let curW = 0;
  let seenColon = !boldPrefixLabel;

  const measureSpan = (sp: RichSpan): number => {
    const sz = sp.script === 'normal' ? ptSize : ptSize * 0.72;
    return measureSegmentWidthMm(doc, sp.text, sz, false, false, !!sp.bold);
  };

  for (const token of tokens) {
    if (!token) continue;
    if (/^\s+$/.test(token)) {
      if (curLine.length === 0) continue;
      const sp: RichSpan = { text: ' ', script: 'normal' };
      const w = measureSpan(sp);
      if (curW + w <= maxWidthMm) {
        curLine.push(sp);
        curW += w;
      }
      continue;
    }

    const isPrefix = !seenColon;
    if (token.endsWith(':')) seenColon = true;

    const unitSpans = parseServerRichSpans(token).map((sp) =>
      isPrefix && sp.script === 'normal' ? { ...sp, bold: true } : sp
    );
    const unitW = unitSpans.reduce((acc, s) => acc + measureSpan(s), 0);

    if (curLine.length > 0 && curW + unitW > maxWidthMm) {
      while (curLine.length > 0 && curLine[curLine.length - 1].text === ' ') curLine.pop();
      lines.push(curLine);
      curLine = [...unitSpans];
      curW = unitW;
    } else {
      curLine.push(...unitSpans);
      curW += unitW;
    }
  }

  if (curLine.length > 0) {
    while (curLine.length > 0 && curLine[curLine.length - 1].text === ' ') curLine.pop();
    if (curLine.length > 0) lines.push(curLine);
  }
  return lines.length > 0 ? lines : [[{ text: '', script: 'normal' }]];
}

function drawServerRichTextLines(
  doc: jsPDF,
  lines: RichSpan[][],
  x: number,
  startY: number,
  ptSize: number,
  lineHeightMm: number,
  color: number[]
) {
  doc.setTextColor(color[0], color[1], color[2]);
  const scriptPt = ptSize * 0.72;
  const subDrop = ptSize * 0.14;
  const supLift = ptSize * 0.16;

  lines.forEach((line, lIdx) => {
    let curX = x;
    const baseY = startY + lIdx * lineHeightMm;
    for (const sp of line) {
      const sz = sp.script === 'normal' ? ptSize : scriptPt;
      const drawY = sp.script === 'sub' ? baseY + subDrop : sp.script === 'sup' ? baseY - supLift : baseY;
      drawSegmentTextMm(doc, sp.text, curX, drawY, sz, false, false, !!sp.bold);
      curX += measureSegmentWidthMm(doc, sp.text, sz, false, false, !!sp.bold);
    }
  });
}

/* =========================================================================
   PUBLICATION-GRADE CHAPTER FORMULA SHEET PDF (SERVER GENERATOR)
   ========================================================================= */

export function generateServerChapterPdf(chapterId: string): ServerPdfResult {
  const chapter = CHAPTERS.find((ch) => ch.id === chapterId) || CHAPTERS[0];
  const concepts = ALL_CONCEPTS.filter((c) => c.chapterId === chapter.id);
  const category = CATEGORIES.find((cat) => cat.id === chapter.category);
  const jeeSheet = findJeeSheetOnServer(chapter.id, chapter.name);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  loadServerPdfFonts(doc);

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;
  let currentPage = 1;

  const primaryNavy = [15, 23, 42];
  const accentCyan = [6, 182, 212];
  const darkIndigo = [49, 46, 129];
  const textDark = [15, 23, 42];
  const textBody = [30, 41, 59];
  const textMuted = [71, 85, 105];
  const bgCard = [248, 250, 252];
  const cardBorder = [203, 213, 225];
  const emeraldDark = [6, 95, 70];
  const roseDark = [159, 18, 57];
  const amberDark = [146, 64, 14];

  const drawPageDecoration = () => {
    doc.setDrawColor(accentCyan[0], accentCyan[1], accentCyan[2]);
    doc.setLineWidth(0.4);
    doc.line(margin, 8.2, pageWidth - margin, 8.2);

    doc.setTextColor(textMuted[0], textMuted[1], textMuted[2]);
    drawSegmentTextMm(doc, 'JEE 3D PHYSICS LAB • FORMULA & SHORTCUT REVISION SHEET', margin, 6.4, 6.8, false, false, false);

    let rightHdr = `${sanitizeUnicodeForPdf(chapter.name.toUpperCase())} (${sanitizeUnicodeForPdf(category?.name || 'PHYSICS')})`;
    while (rightHdr.length > 18 && measureSegmentWidthMm(doc, rightHdr, 6.8, false, false, false) > 84) {
      rightHdr = rightHdr.slice(0, -4).trim() + '...';
    }
    const rightW = measureSegmentWidthMm(doc, rightHdr, 6.8, false, false, false);
    drawSegmentTextMm(doc, rightHdr, pageWidth - margin - rightW, 6.4, 6.8, false, false, false);

    doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 9, pageWidth - margin, pageHeight - 9);

    drawSegmentTextMm(doc, 'JEE Main & Advanced Physics Compendium • High-Yield Revision Sheet', margin, pageHeight - 5.5, 6.8, false, false, false);
    const pgStr = `Page ${currentPage}`;
    const pgW = measureSegmentWidthMm(doc, pgStr, 6.8, false, false, false);
    drawSegmentTextMm(doc, pgStr, pageWidth - margin - pgW, pageHeight - 5.5, 6.8, false, false, false);
  };

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin - 8) {
      drawPageDecoration();
      doc.addPage();
      currentPage++;
      y = margin + 2;
    }
  };

  // 1. TOP HEADER BANNER
  const bannerHeight = 22;
  doc.setFillColor(primaryNavy[0], primaryNavy[1], primaryNavy[2]);
  doc.roundedRect(margin, y, contentWidth, bannerHeight, 1.5, 1.5, 'F');

  doc.setFillColor(accentCyan[0], accentCyan[1], accentCyan[2]);
  doc.rect(margin, y, 2.8, bannerHeight, 'F');

  doc.setTextColor(255, 255, 255);
  drawSegmentTextMm(doc, sanitizeUnicodeForPdf(chapter.name), margin + 6, y + 7.2, 13.5, false, false, true);

  doc.setTextColor(accentCyan[0], accentCyan[1], accentCyan[2]);
  const weightInfo = (jeeSheet as any)?.jeeExamWeight ? `  |  WEIGHT: ${(jeeSheet as any).jeeExamWeight}` : '';
  drawSegmentTextMm(
    doc,
    `BRANCH: ${sanitizeUnicodeForPdf(category?.name || 'PHYSICS').toUpperCase()}  |  TARGET: JEE MAIN & ADVANCED${weightInfo}`,
    margin + 6,
    y + 12.6,
    7.2,
    false,
    false,
    true
  );

  doc.setTextColor(226, 232, 240);
  const descLines = measureAndWrapServerRichText(
    doc,
    chapter.description || 'Comprehensive exam-oriented formula reference sheet.',
    contentWidth - 10,
    7.2,
    false
  );
  drawServerRichTextLines(doc, descLines.slice(0, 2), margin + 6, y + 17.6, 7.2, 3.2, [226, 232, 240]);

  y += bannerHeight + 4;

  // 2. SECTION 1: FUNDAMENTAL DEFINITIONS & GOVERNING QUANTITIES
  if (jeeSheet && jeeSheet.basicDefinitions && jeeSheet.basicDefinitions.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(darkIndigo[0], darkIndigo[1], darkIndigo[2]);
    doc.roundedRect(margin, y, contentWidth, 5.8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '1. FUNDAMENTAL DEFINITIONS & GOVERNING QUANTITIES', margin + 3, y + 4.1, 7.5, false, false, true);
    y += 7.2;

    jeeSheet.basicDefinitions.forEach((def) => {
      const termClean = sanitizeUnicodeForPdf(def.term);
      const unitClean = normalizeMathForServerRichProse(def.siUnit);
      const rawSym = String(def.symbol || '').trim();
      const symIsMathBox = rawSym.length > 0 && (/[=<>\/_^{}√·×±⟹]/.test(rawSym) || rawSym.length > 14);

      const defRichLines = measureAndWrapServerRichText(doc, def.definition, contentWidth - 10, 7.2, false);
      const symBoxH = symIsMathBox
        ? drawServerLatexFormulaBox(doc, rawSym, 0, 0, contentWidth - 8, { dryRun: true })
        : 0;

      const rowHeight = 5.6 + defRichLines.length * 3.4 + (symIsMathBox ? symBoxH + 2.2 : 0) + 2.2;
      checkPageBreak(rowHeight + 1.5);

      doc.setFillColor(bgCard[0], bgCard[1], bgCard[2]);
      doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
      doc.setLineWidth(0.2);
      doc.roundedRect(margin, y, contentWidth, rowHeight, 1, 1, 'FD');

      doc.setFillColor(darkIndigo[0], darkIndigo[1], darkIndigo[2]);
      doc.rect(margin, y, 1.4, rowHeight, 'F');

      doc.setTextColor(darkIndigo[0], darkIndigo[1], darkIndigo[2]);
      drawSegmentTextMm(doc, `• ${termClean}`, margin + 3.5, y + 4.1, 7.6, false, false, true);

      const badgeText = symIsMathBox ? `SI: ${unitClean}` : `${rawSym}  |  SI: ${unitClean}`;
      const badgeLines = measureAndWrapServerRichText(doc, badgeText, 64, 6.6, false);
      const badgeW = badgeLines[0].reduce((acc, s) => {
        const sz = s.script === 'normal' ? 6.6 : 4.8;
        return acc + measureSegmentWidthMm(doc, s.text, sz, false, false, !!s.bold);
      }, 0);
      drawServerRichTextLines(doc, [badgeLines[0]], pageWidth - margin - 3.5 - badgeW, y + 4.1, 6.6, 3, textMuted);

      drawServerRichTextLines(doc, defRichLines, margin + 4, y + 7.9, 7.2, 3.4, textDark);

      if (symIsMathBox) {
        const boxY = y + 6.2 + defRichLines.length * 3.4 + 0.6;
        drawServerLatexFormulaBox(doc, rawSym, margin + 4, boxY, contentWidth - 8, {
          bgColor: [255, 255, 255],
          borderColor: [203, 213, 225],
          textColor: [15, 23, 42],
        });
      }

      y += rowHeight + 1.5;
    });

    y += 2;
  }

  // 3. SECTION 2: MASTER FORMULA VAULT
  const sectionsList = jeeSheet?.coreFormulas || (jeeSheet as any)?.sections || [];
  if (sectionsList.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(primaryNavy[0], primaryNavy[1], primaryNavy[2]);
    doc.roundedRect(margin, y, contentWidth, 5.8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '2. MASTER FORMULA VAULT (JEE MAIN & ADVANCED)', margin + 3, y + 4.1, 7.5, false, false, true);
    y += 7.2;

    sectionsList.forEach((sec: any, sIdx: number) => {
      checkPageBreak(18);

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
      doc.setLineWidth(0.2);
      doc.roundedRect(margin, y, contentWidth, 5.4, 0.8, 0.8, 'FD');

      doc.setTextColor(darkIndigo[0], darkIndigo[1], darkIndigo[2]);
      const secTitle = sec.sectionTitle || sec.title || `Section ${sIdx + 1}`;
      drawSegmentTextMm(doc, `§ ${sIdx + 1}. ${sanitizeUnicodeForPdf(secTitle)}`, margin + 3, y + 3.8, 7.5, false, false, true);
      y += 6.4;

      (sec.items || []).forEach((item: any, iIdx: number) => {
        const nameClean = sanitizeUnicodeForPdf(item.name);
        const unitClean = item.siUnit ? normalizeMathForServerRichProse(item.siUnit) : '';

        const formulaBlockH = drawServerLatexFormulaBox(doc, item.formula, 0, 0, contentWidth - 6, {
          eqNumber: `${sIdx + 1}.${iIdx + 1}`,
          dryRun: true,
        });

        const noteText = `Condition: ${item.conditionOrMeaning}${unitClean ? `   |   SI Unit: ${unitClean}` : ''}`;
        const nRichLines = measureAndWrapServerRichText(doc, noteText, contentWidth - 9, 6.9, true);
        const noteBlockH = nRichLines.length * 3.3;

        const totalCardH = 5.2 + formulaBlockH + noteBlockH + 2.8;
        checkPageBreak(totalCardH + 1);

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
        doc.setLineWidth(0.22);
        doc.roundedRect(margin, y, contentWidth, totalCardH, 1, 1, 'FD');

        doc.setFillColor(accentCyan[0], accentCyan[1], accentCyan[2]);
        doc.rect(margin, y, 1.4, totalCardH, 'F');

        doc.setTextColor(textDark[0], textDark[1], textDark[2]);
        drawSegmentTextMm(doc, `[${iIdx + 1}] ${nameClean}`, margin + 3.5, y + 3.9, 7.5, false, false, true);

        const eqTag = `Eq (${sIdx + 1}.${iIdx + 1})`;
        const eqTagW = measureSegmentWidthMm(doc, eqTag, 6.3, false, false, false);
        doc.setTextColor(textMuted[0], textMuted[1], textMuted[2]);
        drawSegmentTextMm(doc, eqTag, pageWidth - margin - 3.5 - eqTagW, y + 3.9, 6.3, false, false, false);

        const fBoxY = y + 5.2;
        drawServerLatexFormulaBox(doc, item.formula, margin + 3, fBoxY, contentWidth - 6, {
          eqNumber: `${sIdx + 1}.${iIdx + 1}`,
          bgColor: [248, 250, 252],
          borderColor: [226, 232, 240],
          textColor: [15, 23, 42],
        });

        const noteY = fBoxY + formulaBlockH + 2.8;
        drawServerRichTextLines(doc, nRichLines, margin + 3.5, noteY, 6.9, 3.3, textMuted);

        y += totalCardH + 1.5;
      });

      y += 1.5;
    });
  } else if (concepts.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(primaryNavy[0], primaryNavy[1], primaryNavy[2]);
    doc.roundedRect(margin, y, contentWidth, 5.8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '2. MASTER FORMULA VAULT (JEE MAIN & ADVANCED)', margin + 3, y + 4.1, 7.5, false, false, true);
    y += 7.2;

    concepts.forEach((concept, cIdx) => {
      checkPageBreak(18);
      doc.setFillColor(bgCard[0], bgCard[1], bgCard[2]);
      doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
      doc.roundedRect(margin, y, contentWidth, 5.6, 1, 1, 'FD');
      doc.setFillColor(darkIndigo[0], darkIndigo[1], darkIndigo[2]);
      doc.rect(margin, y, 1.4, 5.6, 'F');

      doc.setTextColor(darkIndigo[0], darkIndigo[1], darkIndigo[2]);
      drawSegmentTextMm(doc, `${cIdx + 1}. ${sanitizeUnicodeForPdf(concept.title)}`, margin + 3.5, y + 4.0, 7.8, false, false, true);
      y += 7;

      concept.formulas.forEach((f, fIdx) => {
        const formulaBlockH = drawServerLatexFormulaBox(doc, f.latex, 0, 0, contentWidth - 6, {
          eqNumber: `${cIdx + 1}.${fIdx + 1}`,
          dryRun: true,
        });
        const nRichLines = measureAndWrapServerRichText(doc, `Physical Meaning: ${f.explanation}`, contentWidth - 9, 6.9, true);
        const totalCardH = 5.2 + formulaBlockH + nRichLines.length * 3.3 + 2.8;
        checkPageBreak(totalCardH + 1);

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(cardBorder[0], cardBorder[1], cardBorder[2]);
        doc.roundedRect(margin, y, contentWidth, totalCardH, 1, 1, 'FD');
        doc.setFillColor(accentCyan[0], accentCyan[1], accentCyan[2]);
        doc.rect(margin, y, 1.4, totalCardH, 'F');

        doc.setTextColor(textDark[0], textDark[1], textDark[2]);
        const titleSpans = parseServerRichSpans(normalizeMathForServerRichProse(`• ${f.name}`)).map((sp) => ({
          ...sp,
          bold: true,
        }));
        drawServerRichTextLines(doc, [titleSpans], margin + 3.5, y + 3.9, 7.5, 3.4, textDark);

        const fBoxY = y + 5.2;
        drawServerLatexFormulaBox(doc, f.latex, margin + 3, fBoxY, contentWidth - 6, {
          eqNumber: `${cIdx + 1}.${fIdx + 1}`,
          bgColor: [248, 250, 252],
          borderColor: [226, 232, 240],
          textColor: [15, 23, 42],
        });

        drawServerRichTextLines(doc, nRichLines, margin + 3.5, fBoxY + formulaBlockH + 2.8, 6.9, 3.3, textMuted);
        y += totalCardH + 1.5;
      });
      y += 1.5;
    });
  }

  // 4. SECTION 3: SPECIAL CASES & BOUNDARY CONDITIONS
  if (jeeSheet && jeeSheet.specialCases && jeeSheet.specialCases.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(amberDark[0], amberDark[1], amberDark[2]);
    doc.roundedRect(margin, y, contentWidth, 5.8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '3. HIGH-YIELD SPECIAL CASES & BOUNDARY CONDITIONS', margin + 3, y + 4.1, 7.5, false, false, true);
    y += 7.2;

    jeeSheet.specialCases.forEach((sc, scIdx) => {
      const titleClean = sanitizeUnicodeForPdf(sc.title);
      const resHeight = drawServerLatexFormulaBox(doc, sc.resultFormula, 0, 0, contentWidth - 6, {
        eqNumber: `Case ${scIdx + 1}`,
        dryRun: true,
      });

      const noteRichLines = measureAndWrapServerRichText(
        doc,
        `Context: ${sc.condition}   |   Note: ${sc.notes}`,
        contentWidth - 9,
        6.9,
        true
      );
      const cardH = 5.2 + resHeight + noteRichLines.length * 3.3 + 2.8;
      checkPageBreak(cardH + 1);

      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(253, 230, 138);
      doc.setLineWidth(0.22);
      doc.roundedRect(margin, y, contentWidth, cardH, 1, 1, 'FD');

      doc.setFillColor(amberDark[0], amberDark[1], amberDark[2]);
      doc.rect(margin, y, 1.4, cardH, 'F');

      doc.setTextColor(amberDark[0], amberDark[1], amberDark[2]);
      drawSegmentTextMm(doc, `Case ${scIdx + 1}: ${titleClean}`, margin + 3.5, y + 3.9, 7.5, false, false, true);

      const rBoxY = y + 5.2;
      drawServerLatexFormulaBox(doc, sc.resultFormula, margin + 3, rBoxY, contentWidth - 6, {
        eqNumber: `Case ${scIdx + 1}`,
        bgColor: [254, 243, 199],
        borderColor: [252, 211, 77],
        textColor: [120, 53, 15],
      });

      drawServerRichTextLines(doc, noteRichLines, margin + 3.5, rBoxY + resHeight + 2.8, 6.9, 3.3, [146, 64, 14]);
      y += cardH + 1.5;
    });

    y += 2;
  }

  // 5. SECTION 4: HIGH-YIELD SHORTCUTS (ALL UP TO 6)
  const shortcuts = jeeSheet?.jeeQuickRevision?.shortcuts || concepts.flatMap((c) => c.jeeMain?.keyShortcuts || []);
  if (shortcuts.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(emeraldDark[0], emeraldDark[1], emeraldDark[2]);
    doc.roundedRect(margin, y, contentWidth, 5.8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '4. HIGH-YIELD JEE SHORTCUTS & RATIO TRICKS (TIME-SAVERS)', margin + 3, y + 4.1, 7.5, false, false, true);
    y += 7.2;

    shortcuts.slice(0, 6).forEach((sc, idx) => {
      const lines = measureAndWrapServerRichText(doc, sc, contentWidth - 13, 7.1, true);
      const cardH = lines.length * 3.5 + 3.4;
      checkPageBreak(cardH + 1);

      doc.setFillColor(236, 253, 245);
      doc.setDrawColor(167, 243, 208);
      doc.setLineWidth(0.2);
      doc.roundedRect(margin, y, contentWidth, cardH, 1, 1, 'FD');

      doc.setFillColor(emeraldDark[0], emeraldDark[1], emeraldDark[2]);
      doc.rect(margin, y, 1.4, cardH, 'F');

      doc.setTextColor(emeraldDark[0], emeraldDark[1], emeraldDark[2]);
      drawSegmentTextMm(doc, `S${idx + 1}.`, margin + 3.2, y + 3.8, 7.0, false, false, true);

      drawServerRichTextLines(doc, lines, margin + 9.5, y + 3.8, 7.1, 3.5, [6, 78, 59]);
      y += cardH + 1.2;
    });

    y += 2;
  }

  // 6. SECTION 5: EXAM TRAP ALERTS (ALL UP TO 6)
  const traps = jeeSheet?.jeeQuickRevision?.trapsAndPitfalls || concepts.flatMap((c) => c.jeeMain?.trapAlerts || []);
  if (traps.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(roseDark[0], roseDark[1], roseDark[2]);
    doc.roundedRect(margin, y, contentWidth, 5.8, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '5. EXAM TRAP ALERTS & NEGATIVE MARKING PITFALLS', margin + 3, y + 4.1, 7.5, false, false, true);
    y += 7.2;

    traps.slice(0, 6).forEach((tr, idx) => {
      const lines = measureAndWrapServerRichText(doc, tr, contentWidth - 13, 7.1, true);
      const cardH = lines.length * 3.5 + 3.4;
      checkPageBreak(cardH + 1);

      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(254, 202, 202);
      doc.setLineWidth(0.2);
      doc.roundedRect(margin, y, contentWidth, cardH, 1, 1, 'FD');

      doc.setFillColor(roseDark[0], roseDark[1], roseDark[2]);
      doc.rect(margin, y, 1.4, cardH, 'F');

      doc.setTextColor(roseDark[0], roseDark[1], roseDark[2]);
      drawSegmentTextMm(doc, `T${idx + 1}.`, margin + 3.2, y + 3.8, 7.0, false, false, true);

      drawServerRichTextLines(doc, lines, margin + 9.5, y + 3.8, 7.1, 3.5, [136, 19, 55]);
      y += cardH + 1.2;
    });

    y += 2;
  }

  // 7. SECTION 6: CONSTANTS & PARAMETERS TABLE
  const constants =
    jeeSheet?.unitsAndConstants ||
    concepts.flatMap((c) => c.parameters).slice(0, 6).map((p) => ({
      quantityOrConstant: p.label,
      symbol: p.symbol,
      valueOrFormula: `Range [${p.min}, ${p.max}], Default = ${p.defaultVal}`,
      siUnit: p.unit || 'unitless',
    }));

  if (constants && constants.length > 0) {
    checkPageBreak(22);

    doc.setFillColor(primaryNavy[0], primaryNavy[1], primaryNavy[2]);
    doc.roundedRect(margin, y, contentWidth, 5.6, 0.8, 0.8, 'F');
    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, '6. PHYSICAL CONSTANTS, SYMBOLS & SI UNITS TABLE', margin + 3, y + 3.9, 7.3, false, false, true);
    y += 6.4;

    doc.setFillColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 5, 'F');
    doc.setTextColor(15, 23, 42);
    drawSegmentTextMm(doc, 'Physical Quantity / Constant', margin + 3, y + 3.5, 6.8, false, false, true);
    drawSegmentTextMm(doc, 'Symbol', margin + 66, y + 3.5, 6.8, false, false, true);
    drawSegmentTextMm(doc, 'Standard Value / Formula', margin + 92, y + 3.5, 6.8, false, false, true);
    drawSegmentTextMm(doc, 'SI Unit', margin + 152, y + 3.5, 6.8, false, false, true);
    y += 5;

    constants.forEach((item, idx) => {
      const qLines = measureAndWrapServerRichText(doc, item.quantityOrConstant, 60, 6.6, false);
      const sLines = measureAndWrapServerRichText(doc, item.symbol, 23, 6.6, false);
      const vLines = measureAndWrapServerRichText(doc, item.valueOrFormula, 57, 6.6, false);
      const uLines = measureAndWrapServerRichText(doc, item.siUnit, 31, 6.6, false);

      const maxLines = Math.max(qLines.length, sLines.length, vLines.length, uLines.length, 1);
      const rowH = Math.max(5.4, maxLines * 3.3 + 2.2);

      checkPageBreak(rowH);

      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.15);
      doc.line(margin, y + rowH, margin + contentWidth, y + rowH);

      drawServerRichTextLines(doc, qLines, margin + 3, y + 3.5, 6.6, 3.3, textDark);
      drawServerRichTextLines(doc, sLines, margin + 66, y + 3.5, 6.6, 3.3, darkIndigo);
      drawServerRichTextLines(doc, vLines, margin + 92, y + 3.5, 6.6, 3.3, textBody);
      drawServerRichTextLines(doc, uLines, margin + 152, y + 3.5, 6.6, 3.3, darkIndigo);

      y += rowH;
    });
  }

  drawPageDecoration();

  const fileName = `${chapter.name.replace(/[^a-zA-Z0-9]/g, '-').replace(/-+/g, '-')}-JEE-Formula-Sheet.pdf`;
  const pdfArrayBuffer = doc.output('arraybuffer');
  const buffer = Buffer.from(pdfArrayBuffer);

  return {
    buffer,
    fileName,
    chapterName: chapter.name,
    pageCount: doc.getNumberOfPages(),
  };
}

/**
 * Generates the Master 18-Chapter Compendium PDF on the server with full vector math layout
 */
export function generateServerMasterPdf(): ServerPdfResult {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  loadServerPdfFonts(doc);

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;
  let currentPage = 1;

  const drawMasterPageDecoration = (chTitle = 'Master Compendium') => {
    doc.setDrawColor(6, 182, 212);
    doc.setLineWidth(0.4);
    doc.line(margin, 8.2, pageWidth - margin, 8.2);

    doc.setTextColor(100, 116, 139);
    drawSegmentTextMm(doc, `JEE 3D PHYSICS LAB • MASTER FORMULA COMPENDIUM (${CHAPTERS.length} CHAPTERS)`, margin, 6.4, 6.8, false, false, false);

    let rightHdr = sanitizeUnicodeForPdf(chTitle.toUpperCase());
    while (rightHdr.length > 16 && measureSegmentWidthMm(doc, rightHdr, 6.8, false, false, false) > 82) {
      rightHdr = rightHdr.slice(0, -4).trim() + '...';
    }
    const rw = measureSegmentWidthMm(doc, rightHdr, 6.8, false, false, false);
    drawSegmentTextMm(doc, rightHdr, pageWidth - margin - rw, 6.4, 6.8, false, false, false);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 9, pageWidth - margin, pageHeight - 9);

    drawSegmentTextMm(doc, `Complete ${CHAPTERS.length}-Chapter JEE Main & Advanced Physics Syllabus`, margin, pageHeight - 5.5, 6.8, false, false, false);
    const pgStr = `Page ${currentPage}`;
    const pgW = measureSegmentWidthMm(doc, pgStr, 6.8, false, false, false);
    drawSegmentTextMm(doc, pgStr, pageWidth - margin - pgW, pageHeight - 5.5, 6.8, false, false, false);
  };

  const checkPageBreak = (neededH: number, chTitle: string) => {
    if (y + neededH > pageHeight - margin - 8) {
      drawMasterPageDecoration(chTitle);
      doc.addPage();
      currentPage++;
      y = margin + 2;
    }
  };

  // Master Title Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'F');
  doc.setFillColor(6, 182, 212);
  doc.rect(margin, y, 3, 24, 'F');

  doc.setTextColor(255, 255, 255);
  drawSegmentTextMm(doc, 'JEE ADVANCED & MAIN PHYSICS', margin + 7, y + 8.5, 15, false, false, true);

  doc.setTextColor(203, 213, 225);
  drawSegmentTextMm(doc, `Complete ${CHAPTERS.length}-Chapter High-Yield Formula Compendium & Revision Guide`, margin + 7, y + 14.5, 8.5, false, false, false);

  doc.setTextColor(148, 163, 184);
  drawSegmentTextMm(doc, 'Vector LaTeX Equations, Special Cases, High-Yield Shortcuts & SI Units', margin + 7, y + 19.5, 7, false, false, false);

  y += 28;

  CHAPTERS.forEach((chapter, chIdx) => {
    const jeeSheet = findJeeSheetOnServer(chapter.id, chapter.name);
    checkPageBreak(20, chapter.name);

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin, y, contentWidth, 9, 1, 1, 'F');
    doc.setFillColor(6, 182, 212);
    doc.rect(margin, y, 2.5, 9, 'F');

    doc.setTextColor(255, 255, 255);
    drawSegmentTextMm(doc, `CHAPTER ${chIdx + 1}: ${sanitizeUnicodeForPdf(chapter.name).toUpperCase()}`, margin + 5, y + 6, 8.5, false, false, true);
    y += 12;

    const masterSections = jeeSheet?.coreFormulas || (jeeSheet as any)?.sections || [];
    if (masterSections.length > 0) {
      masterSections.forEach((sec: any, sIdx: number) => {
        checkPageBreak(12, chapter.name);

        doc.setFillColor(241, 245, 249);
        doc.roundedRect(margin, y, contentWidth, 5.5, 0.6, 0.6, 'F');
        doc.setTextColor(49, 46, 129);
        const secHeading = sec.sectionTitle || sec.title || `Section ${sIdx + 1}`;
        drawSegmentTextMm(doc, `${sIdx + 1}. ${sanitizeUnicodeForPdf(secHeading)}`, margin + 3, y + 4, 7.5, false, false, true);
        y += 7.2;

        (sec.items || []).forEach((item: any, iIdx: number) => {
          const nameClean = sanitizeUnicodeForPdf(item.name);
          const fBoxH = drawServerLatexFormulaBox(doc, item.formula, 0, 0, contentWidth - 4, {
            eqNumber: `${chIdx + 1}.${sIdx + 1}.${iIdx + 1}`,
            dryRun: true,
          });
          const condLines = measureAndWrapServerRichText(doc, `Condition: ${item.conditionOrMeaning}`, contentWidth - 8, 6.8, true);
          const totalH = 4.6 + fBoxH + condLines.length * 3.1 + 2.6;

          checkPageBreak(totalH, chapter.name);

          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.roundedRect(margin, y, contentWidth, totalH, 0.8, 0.8, 'FD');
          doc.setFillColor(6, 182, 212);
          doc.rect(margin, y, 1.2, totalH, 'F');

          doc.setTextColor(15, 23, 42);
          drawSegmentTextMm(doc, `[${iIdx + 1}] ${nameClean}`, margin + 3, y + 3.6, 7.3, false, false, true);

          const fY = y + 4.8;
          drawServerLatexFormulaBox(doc, item.formula, margin + 2, fY, contentWidth - 4, {
            eqNumber: `${chIdx + 1}.${sIdx + 1}.${iIdx + 1}`,
            bgColor: [248, 250, 252],
            borderColor: [226, 232, 240],
            textColor: [15, 23, 42],
          });

          drawServerRichTextLines(doc, condLines, margin + 3, fY + fBoxH + 2.5, 6.8, 3.1, [71, 85, 105]);
          y += totalH + 1.2;
        });

        y += 1.5;
      });
    }

    y += 4;
  });

  drawMasterPageDecoration(CHAPTERS[CHAPTERS.length - 1]?.name || 'Master Compendium');

  const fileName = `JEE-Physics-Master-${CHAPTERS.length}-Chapters-Formula-Sheet.pdf`;
  const pdfArrayBuffer = doc.output('arraybuffer');
  const buffer = Buffer.from(pdfArrayBuffer);

  return {
    buffer,
    fileName,
    chapterName: `Master ${CHAPTERS.length}-Chapter Compendium`,
    pageCount: doc.getNumberOfPages(),
  };
}
