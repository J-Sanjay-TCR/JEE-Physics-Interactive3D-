import { formatToStandardLatexMath, isPureLatexExpression } from './latexPreprocessor';

/**
 * High-DPI Mathematical Equation Renderer for PDF generation.
 * Renders LaTeX and scientific physics formulas into crystal-clear, authentic
 * mathematical typography (true horizontal fraction bars, radicals with vinculum,
 * superscripts, subscripts, Greek letters, and math operators) onto high-DPI canvases
 * and embeds them as native PDF image XObjects into jsPDF.
 */

export interface MathRenderResult {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
}

export interface MathRenderOptions {
  fontSize?: number; // base font size in pixels (default: 14.5)
  scale?: number; // Canvas oversampling scale for print crispness (default: 4)
  textColor?: string; // Text & stroke color (default: '#0f172a')
  bgColor?: string; // Background color (default: 'transparent' or '#f8fafc')
  paddingX?: number; // Horizontal padding in pixels (default: 10)
  paddingY?: number; // Vertical padding in pixels (default: 5)
  fontFamily?: string;
  maxWidthMm?: number;
}

// LRU Cache so measurement + drawing share one PNG rasterization per formula
const PNG_RENDER_CACHE = new Map<string, MathRenderResult>();
const MAX_RENDER_CACHE = 350;

function setRenderCache(key: string, val: MathRenderResult) {
  if (PNG_RENDER_CACHE.size >= MAX_RENDER_CACHE) {
    const oldestKey = PNG_RENDER_CACHE.keys().next().value;
    if (oldestKey !== undefined) PNG_RENDER_CACHE.delete(oldestKey);
  }
  PNG_RENDER_CACHE.set(key, val);
}

// Unicode mappings for Greek letters and mathematical symbols
const GREEK_MAP: Record<string, string> = {
  theta: 'θ',
  Theta: 'Θ',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  Gamma: 'Γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  Lambda: 'Λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  Xi: 'Ξ',
  pi: 'π',
  Pi: 'Π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'φ',
  Phi: 'Φ',
  chi: 'χ',
  psi: 'ψ',
  Psi: 'Ψ',
  omega: 'ω',
  Omega: 'Ω',
};

const SYMBOL_MAP: Record<string, string> = {
  pm: '±',
  mp: '∓',
  times: '×',
  cdot: '·',
  div: '÷',
  ast: '*',
  star: '★',
  circ: '°',
  degree: '°',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  neq: '≠',
  ne: '≠',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  ll: '≪',
  gg: '≫',
  subset: '⊂',
  supset: '⊃',
  subseteq: '⊆',
  supseteq: '⊇',
  in: '∈',
  notin: '∉',
  ni: '∋',
  forall: '∀',
  exists: '∃',
  nabla: '∇',
  partial: '∂',
  infty: '∞',
  aleph: 'ℵ',
  hbar: 'ℏ',
  ell: 'ℓ',
  AA: 'Å',
  Re: 'ℜ',
  Im: 'ℑ',
  wp: '℘',
  emptyset: '∅',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  implies: '⟹',
  iff: '⟺',
  Leftrightarrow: '⇔',
  leftrightarrow: '↔',
  uparrow: '↑',
  downarrow: '↓',
  updownarrow: '↕',
  int: '∫',
  iint: '∬',
  iiint: '∭',
  oint: '∮',
  sum: '∑',
  prod: '∏',
  coprod: '∐',
  propto: '∝',
  angle: '∠',
  perp: '⊥',
  parallel: '∥',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  'n': 'ⁿ',
  'i': 'ⁱ',
  'x': 'ˣ',
  'y': 'ʸ',
  'z': 'ᶻ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  'a': 'ₐ',
  'e': 'ₑ',
  'h': 'ₕ',
  'i': 'ᵢ',
  'j': 'ⱼ',
  'k': 'ₖ',
  'l': 'ₗ',
  'm': 'ₘ',
  'n': 'ₙ',
  'o': 'ₒ',
  'p': 'ₚ',
  'r': 'ᵣ',
  's': 'ₛ',
  't': 'ₜ',
  'u': 'ᵤ',
  'v': 'ᵥ',
  'x': 'ₓ',
  'y': 'ᵧ',
  'z': '₂',
};

// Recognized mathematical functions (rendered upright / roman)
const MATH_FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'sinh', 'cosh', 'tanh', 'coth',
  'arcsin', 'arccos', 'arctan',
  'ln', 'log', 'exp', 'lg',
  'lim', 'max', 'min', 'inf', 'sup',
  'det', 'dim', 'ker', 'deg', 'gcd',
  'hom', 'arg', 'opt', 'avg', 'rms',
  'net', 'total', 'ext', 'int', 'photo', 'sat', 'strike', 'slack',
  'top', 'bottom', 'apex', 'rest', 'rad', 'rel', 'incline', 'com', 'eff',
]);

const KNOWN_TEXT_WORD_TOKENS = new Set([
  'Diopters',
  'Relaxed eye at ∞',
  'At near point D',
  'At infinity',
  'in meters',
]);

/**
 * Checks whether a formula contains natural English sentence clauses mixed with math
 * (e.g., Special Case "Cut transverse along vertical diameter: each half has focal length f_new = 2·f...")
 */
function hasLongProseSentence(raw: string): boolean {
  const cleaned = raw
    .replace(/\\(?:text|mathrm|textbf|textit)\{[^{}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ');
  // 4 or more consecutive multi-char English words without math operators
  return /\b[a-zA-Z]{3,}(?:\s+[a-zA-Z]{2,}){3,}\b/.test(cleaned);
}

/**
 * Preprocesses a raw formula string into standard LaTeX tokens for uniform parsing.
 */
export function preprocessFormula(formula: string): string {
  if (!formula) return '';
  let str = String(formula).trim();

  // Strip outer wrappers cleanly
  str = str.replace(/\\begin\{[^{}]*\}|\\end\{[^{}]*\}/g, '').trim();
  str = str.replace(/\\boxed\{([^{}]*)\}/g, '$1');

  // Protect parenthetical English labels in formulas like (Diopters), (Relaxed eye at ∞), (At infinity)
  const labelProtected: string[] = [];
  str = str.replace(
    /\((Diopters|Relaxed eye at [^)]+|At near point [^)]+|At infinity|in meters|unitless)\)/gi,
    (full, inner) => {
      const idx = labelProtected.length;
      labelProtected.push(`\\;\\text{(${inner})}`);
      return `__LBL_PROT_${idx}__`;
    }
  );

  // Use shared canonical LaTeX normalizer (properly braces multi-char subscripts like h_{\text{image}},
  // stacks all fractions a/b -> \frac{a}{b}, normalizes square roots, Greek, powers, etc.)
  str = formatToStandardLatexMath(str);

  // Restore protected labels
  str = str.replace(/__LBL_PROT_(\d+)__/g, (_, idx) => labelProtected[Number(idx)] ?? '');

  // Clean layout-specific formatting wrappers for canvas math engine
  str = str.replace(/\\%/g, '%');
  str = str.replace(/\\text\{\s*\\AA\s*\}/g, '\\text{Å}');
  str = str.replace(/\\AA\b/g, '\\text{Å}');
  str = str.replace(/\\(?:mathrm|mathit|mathbf)\{([^{}]*)\}/g, '\\text{$1}');
  str = str.replace(/\\(?:left|right)\s*([()[\]|.])/g, '$1');
  str = str.replace(/\\(?:left|right)\s*\\([{}|])/g, '$1');
  str = str.replace(/\\(?:left|right)\b/g, '');
  str = str.replace(/\\quad|\\qquad/g, '  ');
  str = str.replace(/\\[,;!]/g, ' ');
  str = str.replace(/\\max\b/g, '\\text{max}');
  str = str.replace(/\\min\b/g, '\\text{min}');

  // Clean double spaces
  str = str.replace(/\s+/g, ' ').trim();
  return str;
}

export function formatLatexToMathText(input: string): string {
  if (!input) return '';
  let str = String(input).trim();

  // Strip LaTeX math delimiters
  str = str.replace(/\$\$/g, '').replace(/\$/g, '');
  str = str.replace(/^\\\[|\\\]$/g, '');
  str = str.replace(/^\\\(|\\\)$/g, '');

  // Strip LaTeX environment wrappers
  str = str.replace(/\\begin\{[^{}]*\}|\\end\{[^{}]*\}/g, '');
  str = str.replace(/\\boxed\{([^{}]*)\}/g, '$1');
  str = str.replace(/\\mathbf\{([^{}]*)\}/g, '$1');
  str = str.replace(/\\mathrm\{([^{}]*)\}/g, '$1');
  str = str.replace(/\\mathit\{([^{}]*)\}/g, '$1');
  str = str.replace(/\\mathbb\{([^{}]*)\}/g, '$1');
  str = str.replace(/\\boldsymbol\{([^{}]*)\}/g, '$1');

  // Handle escaped percent e.g. \% -> %
  str = str.replace(/\\%/g, '%');

  // Repeatedly peel text wrappers (handles nested \text{...} or \mathrm{...})
  let textMatch = true;
  let maxTextLoops = 6;
  while (textMatch && maxTextLoops-- > 0) {
    textMatch = false;
    if (/\\(?:text|mathrm|mathbf|mathit)\{([^{}]*)\}/.test(str)) {
      str = str.replace(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]*)\}/g, '$1');
      textMatch = true;
    }
  }

  // Bracket wrappers
  str = str.replace(/\\left\(|\\right\)/g, (m) => (m.includes('(') ? '(' : ')'));
  str = str.replace(/\\left\[|\\right\]/g, (m) => (m.includes('[') ? '[' : ']'));
  str = str.replace(/\\left\\\{|\\right\\\}/g, (m) => (m.includes('{') ? '{' : '}'));
  str = str.replace(/\\left|\\right/g, '');
  str = str.replace(/\\quad|\\qquad/g, '   ');
  str = str.replace(/\\,|\\;|\\!/g, ' ');
  str = str.replace(/\\\\[0-9a-zA-Z]*|\\\\/g, '  |  ');

  // Clean common LaTeX operators in indices
  str = str.replace(/\\max\b/g, 'max');
  str = str.replace(/\\min\b/g, 'min');
  str = str.replace(/\\prime\b/g, '′');

  // Fractions: Common pre-baked fractions
  str = str.replace(/\\frac\{1\}\{2\}/g, '½');
  str = str.replace(/\\frac\{1\}\{4\}/g, '¼');
  str = str.replace(/\\frac\{3\}\{4\}/g, '¾');
  str = str.replace(/\(1\/2\)/g, '½');

  // Robust balanced brace parser for \frac{numerator}{denominator}
  let fracFound = true;
  let maxFracLoops = 10;
  while (fracFound && maxFracLoops-- > 0) {
    fracFound = false;
    const idx = str.indexOf('\\frac');
    if (idx !== -1) {
      let p = idx + 5;
      while (p < str.length && /\s/.test(str[p])) p++;
      if (str[p] === '{') {
        let depth = 0;
        const numStart = p + 1;
        let numEnd = -1;
        for (let j = p; j < str.length; j++) {
          if (str[j] === '{') depth++;
          else if (str[j] === '}') {
            depth--;
            if (depth === 0) {
              numEnd = j;
              break;
            }
          }
        }
        if (numEnd !== -1) {
          let denP = numEnd + 1;
          while (denP < str.length && /\s/.test(str[denP])) denP++;
          if (str[denP] === '{') {
            let denDepth = 0;
            const denStart = denP + 1;
            let denEnd = -1;
            for (let k = denP; k < str.length; k++) {
              if (str[k] === '{') denDepth++;
              else if (str[k] === '}') {
                denDepth--;
                if (denDepth === 0) {
                  denEnd = k;
                  break;
                }
              }
            }
            if (denEnd !== -1) {
              const num = str.substring(numStart, numEnd).trim();
              const den = str.substring(denStart, denEnd).trim();
              const isSimpleNum = /^[a-zA-Z0-9\\]+$/.test(num);
              const isSimpleDen = /^[a-zA-Z0-9\\]+$/.test(den);
              const fmtNum = isSimpleNum ? num : `(${num})`;
              const fmtDen = isSimpleDen ? den : `(${den})`;
              str = str.substring(0, idx) + `${fmtNum}/${fmtDen}` + str.substring(denEnd + 1);
              fracFound = true;
            }
          }
        }
      }
    }
  }

  // Fallback regex for remaining simple fractions
  str = str.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');

  // Robust balanced brace parser for \sqrt{...}
  let sqrtFound = true;
  let maxSqrtLoops = 8;
  while (sqrtFound && maxSqrtLoops-- > 0) {
    sqrtFound = false;
    const sIdx = str.indexOf('\\sqrt');
    if (sIdx !== -1) {
      let p = sIdx + 5;
      while (p < str.length && /\s/.test(str[p])) p++;
      let nRoot = '';
      if (str[p] === '[') {
        const closeB = str.indexOf(']', p);
        if (closeB !== -1) {
          nRoot = str.substring(p + 1, closeB);
          p = closeB + 1;
          while (p < str.length && /\s/.test(str[p])) p++;
        }
      }
      if (str[p] === '{') {
        let depth = 0;
        const radStart = p + 1;
        let radEnd = -1;
        for (let j = p; j < str.length; j++) {
          if (str[j] === '{') depth++;
          else if (str[j] === '}') {
            depth--;
            if (depth === 0) {
              radEnd = j;
              break;
            }
          }
        }
        if (radEnd !== -1) {
          const rad = str.substring(radStart, radEnd).trim();
          const prefix = nRoot ? `${nRoot}√` : '√';
          str = str.substring(0, sIdx) + `${prefix}(${rad})` + str.substring(radEnd + 1);
          sqrtFound = true;
        }
      }
    }
  }

  // Square roots fallback
  str = str.replace(/\\sqrt\[([^{}]+)\]\{([^{}]+)\}/g, '$1√($2)');
  str = str.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  str = str.replace(/\\sqrt\s*([a-zA-Z0-9])/g, '√$1');

  // Vectors
  str = str.replace(/\\vec\{([^{}]+)\}/g, '$1⃗');
  str = str.replace(/\\hat\{([^{}]+)\}/g, '$1̂');

  // Greek letters (add space after if immediately followed by letter so Δx stays "Δx" or words stay spaced)
  for (const [key, val] of Object.entries(GREEK_MAP)) {
    const re = new RegExp(`\\\\${key}\\b`, 'g');
    str = str.replace(re, val);
  }

  // Math symbols
  for (const [key, val] of Object.entries(SYMBOL_MAP)) {
    const re = new RegExp(`\\\\${key}\\b`, 'g');
    str = str.replace(re, ` ${val} `);
  }

  // Superscripts: x^2 -> x², x^{2} -> x²
  str = str.replace(/\^\{([^{}]+)\}|\^([0-9a-zA-Z+-])/g, (_, p1, p2) => {
    const content = p1 || p2;
    let converted = '';
    for (const ch of content) {
      converted += SUPERSCRIPT_MAP[ch] || `^${ch}`;
    }
    return converted;
  });

  // Subscripts: x_1 -> x₁, x_{max} -> xₘₐₓ
  str = str.replace(/_\{([^{}]+)\}|_([0-9a-zA-Z+-])/g, (_, p1, p2) => {
    const content = p1 || p2;
    let converted = '';
    for (const ch of content) {
      converted += SUBSCRIPT_MAP[ch] || `_${ch}`;
    }
    return converted;
  });

  // Clean extra backslashes and redundant braces
  str = str.replace(/\\([a-zA-Z]+)/g, '$1');
  str = str.replace(/\{|\}/g, '');
  str = str.replace(/\s+/g, ' ').trim();

  // Normalize minus signs (use real mathematical minus U+2212 where appropriate)
  str = str.replace(/ - /g, ' − ');

  return str;
}

/**
 * Formats LaTeX/Unicode equations inside prose metadata (Conditions, Shortcuts, Traps, Constants)
 * while keeping multi-char subscripts intact as _{sub} and superscripts as ^{sup}
 * so the vector PDF rich-text renderer draws cohesive subscripts (e.g. n_{liq}, f_{eq}) without phonetic splitting.
 */
export function formatLatexToRichProse(input: string): string {
  if (!input) return '';
  let str = String(input).trim();

  str = str.replace(/\$\$/g, '').replace(/\$/g, '');
  str = str.replace(/^\\\[|\\\]$/g, '');
  str = str.replace(/^\\\(|\\\)$/g, '');
  str = str.replace(/\\begin\{[^{}]*\}|\\end\{[^{}]*\}/g, '');
  str = str.replace(/\\boxed\{([^{}]*)\}/g, '$1');
  str = str.replace(/\\%/g, '%');

  let textMatch = true;
  let maxTextLoops = 6;
  while (textMatch && maxTextLoops-- > 0) {
    textMatch = false;
    if (/\\(?:text|mathrm|mathbf|mathit|mathbb|boldsymbol)\{([^{}]*)\}/.test(str)) {
      str = str.replace(/\\(?:text|mathrm|mathbf|mathit|mathbb|boldsymbol)\{([^{}]*)\}/g, '$1');
      textMatch = true;
    }
  }

  str = str.replace(/\\left\(|\\right\)/g, (m) => (m.includes('(') ? '(' : ')'));
  str = str.replace(/\\left\[|\\right\]/g, (m) => (m.includes('[') ? '[' : ']'));
  str = str.replace(/\\left\\\{|\\right\\\}/g, (m) => (m.includes('{') ? '{' : '}'));
  str = str.replace(/\\left|\\right/g, '');
  str = str.replace(/\\quad|\\qquad/g, '   ');
  str = str.replace(/\\,|\\;|\\!/g, ' ');
  str = str.replace(/\\\\[0-9a-zA-Z]*|\\\\/g, '  |  ');
  str = str.replace(/\\max\b/g, 'max').replace(/\\min\b/g, 'min').replace(/\\prime\b/g, "'");

  // Balanced \frac{num}{den} -> num/den cleanly
  let fracFound = true;
  let maxFracLoops = 10;
  while (fracFound && maxFracLoops-- > 0) {
    fracFound = false;
    const idx = str.indexOf('\\frac');
    if (idx !== -1) {
      let p = idx + 5;
      while (p < str.length && /\s/.test(str[p])) p++;
      if (str[p] === '{') {
        let depth = 0, numEnd = -1;
        for (let j = p; j < str.length; j++) {
          if (str[j] === '{') depth++;
          else if (str[j] === '}') { depth--; if (depth === 0) { numEnd = j; break; } }
        }
        if (numEnd !== -1) {
          let denP = numEnd + 1;
          while (denP < str.length && /\s/.test(str[denP])) denP++;
          if (str[denP] === '{') {
            let denDepth = 0, denEnd = -1;
            for (let k = denP; k < str.length; k++) {
              if (str[k] === '{') denDepth++;
              else if (str[k] === '}') { denDepth--; if (denDepth === 0) { denEnd = k; break; } }
            }
            if (denEnd !== -1) {
              const num = str.substring(p + 1, numEnd).trim();
              const den = str.substring(denP + 1, denEnd).trim();
              const fN = /^[a-zA-Z0-9\\_{}]+$/.test(num) ? num : `(${num})`;
              const fD = /^[a-zA-Z0-9\\_{}]+$/.test(den) ? den : `(${den})`;
              str = str.substring(0, idx) + `${fN}/${fD}` + str.substring(denEnd + 1);
              fracFound = true;
            }
          }
        }
      }
    }
  }

  str = str.replace(/\\sqrt\[([^{}]+)\]\{([^{}]+)\}/g, '$1√($2)');
  str = str.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  str = str.replace(/\\sqrt\s*([a-zA-Z0-9])/g, '√$1');
  str = str.replace(/\\vec\{([^{}]+)\}/g, '$1').replace(/\\hat\{([^{}]+)\}/g, '$1_hat');

  for (const [key, val] of Object.entries(GREEK_MAP)) {
    str = str.replace(new RegExp(`\\\\${key}\\b`, 'g'), val);
  }
  for (const [key, val] of Object.entries(SYMBOL_MAP)) {
    str = str.replace(new RegExp(`\\\\${key}\\b`, 'g'), ` ${val} `);
  }

  // Convert Unicode superscripts & subscripts into cohesive ASCII ^{...} / _{...} tags (zero half-split!)
  const revSup: Record<string, string> = {
    '⁺': '+', '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n', 'ⁱ': 'i', 'ˣ': 'x', 'ʸ': 'y', 'ᶻ': 'z',
  };
  str = str.replace(/([⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱˣʸᶻ]+)/g, (m) => `^{${Array.from(m).map((c) => revSup[c] ?? c).join('')}}`);

  const revSub: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
    '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
    'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n',
    'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x', 'ᵧ': 'y',
  };
  str = str.replace(/([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓᵧ]+)/g, (m) => `_{${Array.from(m).map((c) => revSub[c] ?? c).join('')}}`);

  // Strip leftover slashes except sub/sup braces
  str = str.replace(/\\([a-zA-Z]+)/g, '$1');
  str = str.replace(/_\{([^{}]+)\}/g, '__SUBOPEN__$1__SUBCLOSE__');
  str = str.replace(/\^\{([^{}]+)\}/g, '__SUPOPEN__$1__SUPCLOSE__');
  str = str.replace(/\{|\}/g, '');
  str = str.replace(/__SUBOPEN__/g, '_{').replace(/__SUBCLOSE__/g, '}');
  str = str.replace(/__SUPOPEN__/g, '^{').replace(/__SUPCLOSE__/g, '}');

  // Merge adjacent subscript groups e.g. _v_{1} -> _{v1}
  str = str.replace(/_([a-zA-Z0-9])_\{([^{}]+)\}/g, '_{$1$2}');
  str = str.replace(/_\{([^{}]+)\}_\{([^{}]+)\}/g, '_{$1$2}');
  str = str.replace(/_([a-zA-Z0-9])_([a-zA-Z0-9])/g, '_{$1$2}');

  str = str.replace(/ - /g, ' − ');
  return str.replace(/\s+/g, ' ').trim();
}

/* =========================================================================
   MATHEMATICAL LAYOUT & CANVAS RENDERING ENGINE
   ========================================================================= */

interface LayoutBox {
  width: number;
  height: number;
  ascent: number;
  descent: number;
  draw: (ctx: CanvasRenderingContext2D, x: number, yBaseline: number) => void;
}

function getMathFont(fontSize: number, isItalic = true, isBold = false, isSans = false): string {
  const style = isItalic ? 'italic ' : 'normal ';
  const weight = isBold ? 'bold ' : 'normal ';
  if (isSans) {
    return `${style}${weight}${fontSize}px "Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
  }
  return `${style}${weight}${fontSize}px "Cambria Math", "Times New Roman", "DejaVu Serif", "Nimbus Roman No9 L", serif`;
}

/**
 * Stacks an array of LayoutBoxes vertically with crisp alignment and spacing
 */
function stackVerticalBoxes(rows: LayoutBox[], lineGap: number): LayoutBox {
  if (rows.length === 0) {
    return { width: 0, height: 10, ascent: 8, descent: 2, draw: () => {} };
  }
  if (rows.length === 1) return rows[0];

  const maxW = Math.max(...rows.map((r) => r.width));
  let totalH = 0;
  rows.forEach((r, idx) => {
    totalH += r.height + (idx < rows.length - 1 ? lineGap : 0);
  });

  const ascent = rows[0].ascent;
  const descent = totalH - ascent;

  return {
    width: maxW,
    height: totalH,
    ascent,
    descent,
    draw: (ctx, startX, firstBaselineY) => {
      let curTop = firstBaselineY - rows[0].ascent;
      rows.forEach((row, idx) => {
        row.draw(ctx, startX, curTop + row.ascent);
        curTop += row.height + (idx < rows.length - 1 ? lineGap : 0);
      });
    },
  };
}

/**
 * Top-level responsive math wrapper: wraps multi-clause formulas into clean balanced lines
 * if single-line width exceeds maxWidthPx.
 */
function buildResponsiveMathLayout(
  rawInput: string,
  cleanExpr: string,
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D,
  maxWidthPx?: number
): LayoutBox {
  // Handle mixed prose + inline equations gracefully (e.g., Special Case cards)
  if (hasLongProseSentence(rawInput)) {
    return buildMixedProseMathLayout(rawInput, fontSize * 0.9, textColor, ctx, maxWidthPx || 520);
  }

  const singleBox = buildMathLayout(cleanExpr, fontSize, textColor, ctx);
  if (!maxWidthPx || singleBox.width <= maxWidthPx) {
    return singleBox;
  }

  // Try splitting on top-level semicolons / commas / implication arrows first
  const primaryChunks = splitTopLevelKeepDelim(cleanExpr, [';', '\\implies', ',']);
  if (primaryChunks.length > 1) {
    const lineBoxes = packChunksIntoLines(primaryChunks, fontSize, textColor, ctx, maxWidthPx);
    if (lineBoxes.length > 1) {
      return stackVerticalBoxes(lineBoxes, fontSize * 0.55);
    }
  }

  // If a single long chained equality exceeds width (e.g. "1/f = ... = ..."), split before secondary '='
  const eqChunks = splitTopLevelBeforeEquals(cleanExpr);
  if (eqChunks.length > 2) {
    const groupedEq: string[] = [`${eqChunks[0]} ${eqChunks[1]}`];
    for (let k = 2; k < eqChunks.length; k++) groupedEq.push(eqChunks[k]);
    const lineBoxes = packChunksIntoLines(groupedEq, fontSize, textColor, ctx, maxWidthPx, fontSize * 1.1);
    if (lineBoxes.length > 1) {
      return stackVerticalBoxes(lineBoxes, fontSize * 0.55);
    }
  }

  return singleBox;
}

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

function packChunksIntoLines(
  chunks: string[],
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D,
  maxWidthPx: number,
  indentPx = 0
): LayoutBox[] {
  const lines: LayoutBox[] = [];
  let currentExpr = '';
  let currentBox: LayoutBox | null = null;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const candidateExpr = currentExpr ? `${currentExpr} ${chunk}` : chunk;
    const candidateBox = buildMathLayout(candidateExpr, fontSize, textColor, ctx);
    const effectiveMax = lines.length > 0 && indentPx > 0 ? maxWidthPx - indentPx : maxWidthPx;

    if (currentBox && candidateBox.width > effectiveMax) {
      if (lines.length > 0 && indentPx > 0) {
        lines.push(indentBox(currentBox, indentPx));
      } else {
        lines.push(currentBox);
      }
      currentExpr = chunk;
      currentBox = buildMathLayout(chunk, fontSize, textColor, ctx);
    } else {
      currentExpr = candidateExpr;
      currentBox = candidateBox;
    }
  }
  if (currentBox) {
    if (lines.length > 0 && indentPx > 0) {
      lines.push(indentBox(currentBox, indentPx));
    } else {
      lines.push(currentBox);
    }
  }
  return lines;
}

function indentBox(box: LayoutBox, indentPx: number): LayoutBox {
  return {
    width: box.width + indentPx,
    height: box.height,
    ascent: box.ascent,
    descent: box.descent,
    draw: (ctx, x, yB) => box.draw(ctx, x + indentPx, yB),
  };
}

/**
 * Renders mixed English prose + embedded physics formulas (used for Special Cases like "Cut transverse...")
 */
function buildMixedProseMathLayout(
  rawInput: string,
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D,
  maxWidthPx: number
): LayoutBox {
  const clauses = rawInput
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const rowBoxes: LayoutBox[] = [];
  for (const clause of clauses) {
    // Split on prose vs short math tokens containing '=', '_', '^', '/', '·'
    const tokenRegex = /([a-zA-Z][a-zA-Z0-9_]*\s*(?:=|≈|≤|≥)\s*[^,.;]+|[a-zA-Z0-9_]+\/[a-zA-Z0-9_]+)/g;
    const pieces: { isMath: boolean; text: string }[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(clause)) !== null) {
      if (match.index > lastIdx) {
        pieces.push({ isMath: false, text: clause.slice(lastIdx, match.index) });
      }
      pieces.push({ isMath: true, text: match[0] });
      lastIdx = tokenRegex.lastIndex;
    }
    if (lastIdx < clause.length) {
      pieces.push({ isMath: false, text: clause.slice(lastIdx) });
    }

    // Word-wrap prose pieces and inline math boxes cleanly onto lines
    let lineItems: LayoutBox[] = [];
    let lineW = 0;

    const flushLine = () => {
      if (lineItems.length > 0) {
        rowBoxes.push(combineHorizontalBoxes(lineItems));
        lineItems = [];
        lineW = 0;
      }
    };

    const bulletPrefix = clauses.length > 1 ? '• ' : '';
    if (bulletPrefix) {
      const bBox = createSansTextBox(bulletPrefix, fontSize, textColor, true, ctx);
      lineItems.push(bBox);
      lineW += bBox.width;
    }

    for (const piece of pieces) {
      if (piece.isMath) {
        const cleanM = preprocessFormula(piece.text);
        const mBox = buildMathLayout(cleanM, fontSize * 1.05, textColor, ctx);
        if (lineW > 0 && lineW + mBox.width > maxWidthPx) {
          flushLine();
        }
        lineItems.push(mBox);
        lineW += mBox.width;
      } else {
        // Word-by-word wrap for upright sans prose
        const words = piece.text.split(/(\s+)/);
        for (const w of words) {
          if (!w) continue;
          const isBoldLabel = w.endsWith(':');
          const wBox = createSansTextBox(w, fontSize, textColor, isBoldLabel, ctx);
          if (lineW > 0 && !/^\s+$/.test(w) && lineW + wBox.width > maxWidthPx) {
            flushLine();
          }
          if (!(lineItems.length === 0 && /^\s+$/.test(w))) {
            lineItems.push(wBox);
            lineW += wBox.width;
          }
        }
      }
    }
    flushLine();
  }

  return stackVerticalBoxes(rowBoxes, fontSize * 0.45);
}

function createSansTextBox(
  text: string,
  fontSize: number,
  color: string,
  isBold: boolean,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  ctx.font = getMathFont(fontSize, false, isBold, true);
  const width = ctx.measureText(text).width;
  return {
    width,
    height: fontSize * 1.15,
    ascent: fontSize * 0.85,
    descent: fontSize * 0.3,
    draw: (c, x, yB) => {
      c.font = getMathFont(fontSize, false, isBold, true);
      c.fillStyle = color;
      c.fillText(text, x, yB);
    },
  };
}

/**
 * Tokenizes a mathematical formula expression into structured layout boxes
 */
function buildMathLayout(
  expression: string,
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  const expr = expression.trim();
  if (!expr) {
    return {
      width: 0,
      height: fontSize,
      ascent: fontSize * 0.8,
      descent: fontSize * 0.2,
      draw: () => {},
    };
  }

  // 1. Check for top-level comma or semicolon or \quad separation
  const parts = splitTopLevel(expr, [', \\quad', '\\quad', ',', ';']);
  if (parts.length > 1) {
    const childBoxes: LayoutBox[] = [];
    parts.forEach((part, idx) => {
      const trimmedPart = part.trim();
      if (!trimmedPart) return;
      childBoxes.push(buildMathLayout(trimmedPart, fontSize, textColor, ctx));
      if (idx < parts.length - 1) {
        const delimUsed = expr.includes(';') ? ';  ' : ',  ';
        ctx.font = getMathFont(fontSize, false, false);
        const sepW = ctx.measureText(delimUsed).width;
        const symChar = delimUsed[0];
        childBoxes.push({
          width: sepW,
          height: fontSize,
          ascent: fontSize * 0.8,
          descent: fontSize * 0.2,
          draw: (c, x, yB) => {
            c.font = getMathFont(fontSize, false, false);
            c.fillStyle = textColor;
            c.fillText(symChar, x, yB);
          },
        });
      }
    });
    return combineHorizontalBoxes(childBoxes);
  }

  // 2. Parse general expression tokens sequentially
  const items: LayoutBox[] = [];
  let i = 0;

  while (i < expr.length) {
    // Skip whitespace
    if (/\s/.test(expr[i])) {
      items.push({
        width: fontSize * 0.22,
        height: fontSize,
        ascent: fontSize * 0.8,
        descent: fontSize * 0.2,
        draw: () => {},
      });
      i++;
      continue;
    }

    // Fraction: \frac{num}{den}
    if (expr.startsWith('\\frac', i)) {
      i += 5;
      while (i < expr.length && /\s/.test(expr[i])) i++;
      const numStr = extractEnclosedBraces(expr, i);
      i += numStr.rawLength;
      while (i < expr.length && /\s/.test(expr[i])) i++;
      const denStr = extractEnclosedBraces(expr, i);
      i += denStr.rawLength;

      const fracBox = createFractionBox(numStr.content, denStr.content, fontSize, textColor, ctx);
      items.push(fracBox);
      continue;
    }

    // Square Root: \sqrt{radicand} or \sqrt[n]{radicand}
    if (expr.startsWith('\\sqrt', i)) {
      i += 5;
      while (i < expr.length && /\s/.test(expr[i])) i++;
      let indexStr = '';
      if (expr[i] === '[') {
        const closeIdx = expr.indexOf(']', i);
        if (closeIdx !== -1) {
          indexStr = expr.substring(i + 1, closeIdx);
          i = closeIdx + 1;
        }
      }
      while (i < expr.length && /\s/.test(expr[i])) i++;
      const rad = extractEnclosedBraces(expr, i);
      i += rad.rawLength;

      const sqrtBox = createSqrtBox(rad.content, indexStr, fontSize, textColor, ctx);
      items.push(sqrtBox);
      continue;
    }

    // Vector, Hat, Bar, Overline, Dot, Ddot
    if (
      expr.startsWith('\\vec', i) ||
      expr.startsWith('\\hat', i) ||
      expr.startsWith('\\bar', i) ||
      expr.startsWith('\\overline', i) ||
      expr.startsWith('\\dot', i) ||
      expr.startsWith('\\ddot', i)
    ) {
      const cmdMatch = expr.substring(i + 1).match(/^(overline|ddot|vec|hat|bar|dot)/);
      const cmd = cmdMatch ? cmdMatch[1] : 'vec';
      i += 1 + cmd.length;
      const target = extractEnclosedBraces(expr, i);
      i += target.rawLength;
      const inner = buildMathLayout(target.content, fontSize, textColor, ctx);
      const accentBox: LayoutBox = {
        width: inner.width,
        height: inner.height + fontSize * 0.28,
        ascent: inner.ascent + fontSize * 0.28,
        descent: inner.descent,
        draw: (c, x, yB) => {
          inner.draw(c, x, yB);
          c.save();
          c.strokeStyle = textColor;
          c.fillStyle = textColor;
          c.lineWidth = Math.max(0.9, fontSize * 0.065);
          const arrowY = yB - inner.ascent - fontSize * 0.13;
          const arrowW = Math.max(6, inner.width * 0.85);
          const startX = x + (inner.width - arrowW) / 2;
          if (cmd === 'hat') {
            c.beginPath();
            c.moveTo(startX, arrowY);
            c.lineTo(startX + arrowW / 2, arrowY - fontSize * 0.18);
            c.lineTo(startX + arrowW, arrowY);
            c.stroke();
          } else if (cmd === 'bar' || cmd === 'overline') {
            c.beginPath();
            c.moveTo(x + 1, arrowY);
            c.lineTo(x + inner.width - 1, arrowY);
            c.stroke();
          } else if (cmd === 'dot' || cmd === 'ddot') {
            const cy = arrowY - fontSize * 0.04;
            const r = Math.max(1.0, fontSize * 0.065);
            if (cmd === 'dot') {
              c.beginPath();
              c.arc(x + inner.width / 2, cy, r, 0, Math.PI * 2);
              c.fill();
            } else {
              c.beginPath();
              c.arc(x + inner.width / 2 - r * 1.8, cy, r, 0, Math.PI * 2);
              c.arc(x + inner.width / 2 + r * 1.8, cy, r, 0, Math.PI * 2);
              c.fill();
            }
          } else {
            c.beginPath();
            c.moveTo(startX, arrowY);
            c.lineTo(startX + arrowW, arrowY);
            c.stroke();
            c.beginPath();
            c.moveTo(startX + arrowW, arrowY);
            c.lineTo(startX + arrowW - fontSize * 0.2, arrowY - fontSize * 0.13);
            c.lineTo(startX + arrowW - fontSize * 0.2, arrowY + fontSize * 0.13);
            c.closePath();
            c.fill();
          }
          c.restore();
        },
      };
      items.push(accentBox);
      continue;
    }

    // Bare grouping braces { ... } unwrap silently without adding phantom delimiter padding
    if (expr[i] === '{') {
      const match = extractEnclosedBraces(expr, i);
      i += match.rawLength;
      items.push(buildMathLayout(match.content, fontSize, textColor, ctx));
      continue;
    }

    // Parenthesized or Bracketed Group: ( ... ) or [ ... ]
    if (expr[i] === '(' || expr[i] === '[') {
      const openCh = expr[i];
      const closeCh = openCh === '(' ? ')' : ']';
      const match = extractEnclosedDelimiters(expr, i, openCh, closeCh);
      i += match.rawLength;

      const inner = buildMathLayout(match.content, fontSize, textColor, ctx);
      const parenBox = wrapInDelimiters(inner, openCh, closeCh, fontSize, textColor, ctx);
      items.push(parenBox);
      continue;
    }

    // Subscript or Superscript attached to previous item or variable
    if (expr[i] === '^' || expr[i] === '_') {
      let supStr = '';
      let subStr = '';

      while (i < expr.length && (expr[i] === '^' || expr[i] === '_')) {
        const type = expr[i];
        i++;
        let content = '';
        if (expr[i] === '{') {
          const enc = extractEnclosedBraces(expr, i);
          content = enc.content;
          i += enc.rawLength;
        } else if (i < expr.length && !/\s/.test(expr[i])) {
          content = expr[i];
          i++;
        }
        if (type === '^') supStr = content;
        else subStr = content;
      }

      const prev = items.pop();
      if (prev) {
        items.push(attachScripts(prev, supStr, subStr, fontSize, textColor, ctx));
      } else {
        const dummy: LayoutBox = {
          width: 0,
          height: fontSize,
          ascent: fontSize * 0.8,
          descent: fontSize * 0.2,
          draw: () => {},
        };
        items.push(attachScripts(dummy, supStr, subStr, fontSize, textColor, ctx));
      }
      continue;
    }

    // Binary / Relational Operators (=, +, -, ±, ×, ·, \ll, \gg, etc.)
    const opMatch = matchOperator(expr, i);
    if (opMatch) {
      i += opMatch.length;
      items.push(createOperatorBox(opMatch.symbol, fontSize, textColor, ctx));
      continue;
    }

    // LaTeX Command (\sin, \theta, \alpha, \text{...}, etc.)
    if (expr[i] === '\\') {
      if (expr[i + 1] === '{' || expr[i + 1] === '}' || expr[i + 1] === '%') {
        const lit = expr[i + 1];
        i += 2;
        items.push(createTextBox(lit, fontSize, textColor, false, false, ctx));
        continue;
      }

      const cmdMatch = expr.substring(i + 1).match(/^[a-zA-Z]+/);
      if (cmdMatch) {
        const cmd = cmdMatch[0];
        i += 1 + cmd.length;

        if (cmd === 'left' || cmd === 'right' || cmd === 'displaystyle' || cmd === 'limits' || cmd === 'nolimits') {
          continue;
        }
        if (cmd === 'quad' || cmd === 'qquad') {
          items.push({ width: fontSize * 0.65, height: fontSize, ascent: fontSize * 0.8, descent: fontSize * 0.2, draw: () => {} });
          continue;
        }

        if (cmd === 'sum' || cmd === 'prod' || cmd === 'int' || cmd === 'oint') {
          const glyph = SYMBOL_MAP[cmd] || cmd;
          items.push(createTextBox(glyph, fontSize * 1.25, textColor, false, false, ctx));
          continue;
        }
        if (cmd === 'lim') {
          items.push(createTextBox('lim', fontSize, textColor, false, false, ctx));
          continue;
        }

        // Known multi-char upright math/text token
        if (MATH_FUNCTIONS.has(cmd.toLowerCase())) {
          items.push(createTextBox(cmd, fontSize, textColor, false, false, ctx));
          continue;
        }

        if (GREEK_MAP[cmd]) {
          const greekCh = GREEK_MAP[cmd];
          items.push(createTextBox(greekCh, fontSize, textColor, true, false, ctx));
          continue;
        }

        if (SYMBOL_MAP[cmd]) {
          const sym = SYMBOL_MAP[cmd];
          items.push(createOperatorBox(sym, fontSize, textColor, ctx));
          continue;
        }

        if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf') {
          while (i < expr.length && /\s/.test(expr[i])) i++;
          const t = extractEnclosedBraces(expr, i);
          i += t.rawLength;
          const cleanContent = t.content.replace(/\\AA/g, 'Å');
          items.push(createTextBox(cleanContent, fontSize, textColor, false, cmd === 'mathbf', ctx));
          continue;
        }

        items.push(createTextBox(cmd, fontSize, textColor, false, false, ctx));
        continue;
      } else {
        i++;
        continue;
      }
    }

    // Numbers (0, 1, 2, 45, 9.8) - rendered upright
    const numMatch = expr.substring(i).match(/^[0-9]+(\.[0-9]+)?/);
    if (numMatch) {
      const numStr = numMatch[0];
      i += numStr.length;
      items.push(createTextBox(numStr, fontSize, textColor, false, false, ctx));
      continue;
    }

    // Single Math Variable (e.g. u, v, t, x, y, g, m, R, H) - rendered italic
    const ch = expr[i];
    i++;
    const isLetter = /^[a-zA-Z]$/.test(ch);
    items.push(createTextBox(ch, fontSize, textColor, isLetter, false, ctx));
  }

  return combineHorizontalBoxes(items);
}

function combineHorizontalBoxes(boxes: LayoutBox[]): LayoutBox {
  if (boxes.length === 0) {
    return {
      width: 0,
      height: 10,
      ascent: 8,
      descent: 2,
      draw: () => {},
    };
  }

  let totalWidth = 0;
  let maxAscent = 0;
  let maxDescent = 0;

  for (const b of boxes) {
    totalWidth += b.width;
    if (b.ascent > maxAscent) maxAscent = b.ascent;
    if (b.descent > maxDescent) maxDescent = b.descent;
  }

  return {
    width: totalWidth,
    height: maxAscent + maxDescent,
    ascent: maxAscent,
    descent: maxDescent,
    draw: (ctx, startX, baselineY) => {
      let currX = startX;
      for (const b of boxes) {
        b.draw(ctx, currX, baselineY);
        currX += b.width;
      }
    },
  };
}

function createTextBox(
  text: string,
  fontSize: number,
  color: string,
  isItalic: boolean,
  isBold: boolean,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  ctx.font = getMathFont(fontSize, isItalic, isBold);
  const width = ctx.measureText(text).width;
  const ascent = fontSize * 0.78;
  const descent = fontSize * 0.24;

  return {
    width,
    height: fontSize * 1.02,
    ascent,
    descent,
    draw: (c, x, yB) => {
      c.font = getMathFont(fontSize, isItalic, isBold);
      c.fillStyle = color;
      c.fillText(text, x, yB);
    },
  };
}

function createOperatorBox(
  symbol: string,
  fontSize: number,
  color: string,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  ctx.font = getMathFont(fontSize, false, false);
  const symW = ctx.measureText(symbol).width;
  const pad = fontSize * 0.25;
  const totalW = symW + pad * 2;

  return {
    width: totalW,
    height: fontSize,
    ascent: fontSize * 0.78,
    descent: fontSize * 0.22,
    draw: (c, x, yB) => {
      c.font = getMathFont(fontSize, false, false);
      c.fillStyle = color;
      c.fillText(symbol, x + pad, yB);
    },
  };
}

function createFractionBox(
  numExpr: string,
  denExpr: string,
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  const subFontSize = Math.max(8, fontSize * 0.84);
  const numBox = buildMathLayout(numExpr, subFontSize, textColor, ctx);
  const denBox = buildMathLayout(denExpr, subFontSize, textColor, ctx);

  const padH = fontSize * 0.28;
  const width = Math.max(numBox.width, denBox.width) + padH * 2;
  const barThickness = Math.max(0.95, fontSize * 0.068);
  const barGap = fontSize * 0.16;
  const mathAxisOffset = fontSize * 0.26;

  // Center fraction bar vertically on the equation's math axis (height/2 of '=' operator)
  const ascent = numBox.height + barGap + barThickness / 2 + mathAxisOffset;
  const descent = Math.max(fontSize * 0.22, denBox.height + barGap + barThickness / 2 - mathAxisOffset);
  const height = ascent + descent;

  return {
    width,
    height,
    ascent,
    descent,
    draw: (c, x, yB) => {
      const barY = yB - mathAxisOffset;

      c.save();
      c.strokeStyle = textColor;
      c.lineWidth = barThickness;
      c.beginPath();
      c.moveTo(x + 1, barY);
      c.lineTo(x + width - 1, barY);
      c.stroke();
      c.restore();

      const numX = x + (width - numBox.width) / 2;
      const numBaseline = barY - barGap - numBox.descent;
      numBox.draw(c, numX, numBaseline);

      const denX = x + (width - denBox.width) / 2;
      const denBaseline = barY + barGap + denBox.ascent;
      denBox.draw(c, denX, denBaseline);
    },
  };
}

function createSqrtBox(
  radicandExpr: string,
  indexExpr: string,
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  const radBox = buildMathLayout(radicandExpr, fontSize, textColor, ctx);
  const barThickness = Math.max(0.95, fontSize * 0.068);
  const radW = fontSize * 0.58;
  const padR = fontSize * 0.14;
  const width = radW + radBox.width + padR;

  const topOverhead = fontSize * 0.22;
  const ascent = radBox.ascent + topOverhead;
  const descent = radBox.descent + fontSize * 0.08;
  const height = ascent + descent;

  return {
    width,
    height,
    ascent,
    descent,
    draw: (c, x, yB) => {
      const topY = yB - ascent + barThickness;
      const botY = yB + descent - barThickness;
      const hookX = x + fontSize * 0.08;
      const midX = x + fontSize * 0.32;
      const peakX = x + radW;

      c.save();
      c.strokeStyle = textColor;
      c.lineWidth = barThickness;
      c.lineCap = 'round';
      c.lineJoin = 'miter';

      c.beginPath();
      c.moveTo(hookX, yB - fontSize * 0.08);
      c.lineTo(midX, botY);
      c.lineTo(peakX, topY);
      c.lineTo(x + width, topY);
      c.stroke();
      c.restore();

      if (indexExpr) {
        c.save();
        c.font = getMathFont(fontSize * 0.55, false, false);
        c.fillStyle = textColor;
        c.fillText(indexExpr, x + fontSize * 0.04, topY + fontSize * 0.38);
        c.restore();
      }

      radBox.draw(c, peakX + fontSize * 0.05, yB);
    },
  };
}

function wrapInDelimiters(
  inner: LayoutBox,
  openDelim: string,
  closeDelim: string,
  fontSize: number,
  textColor: string,
  _ctx: CanvasRenderingContext2D
): LayoutBox {
  const delimW = fontSize * 0.32;
  const width = inner.width + delimW * 2;
  const ascent = inner.ascent;
  const descent = inner.descent;

  return {
    width,
    height: inner.height,
    ascent,
    descent,
    draw: (c, x, yB) => {
      const topY = yB - ascent + 1;
      const botY = yB + descent - 1;
      const h = botY - topY;

      c.save();
      c.strokeStyle = textColor;
      c.lineWidth = Math.max(0.85, fontSize * 0.062);
      c.lineCap = 'round';

      if (openDelim === '(') {
        c.beginPath();
        c.moveTo(x + delimW * 0.85, topY);
        c.bezierCurveTo(x + delimW * 0.15, topY + h * 0.25, x + delimW * 0.15, topY + h * 0.75, x + delimW * 0.85, botY);
        c.stroke();
      } else if (openDelim === '[') {
        c.beginPath();
        c.moveTo(x + delimW * 0.8, topY);
        c.lineTo(x + delimW * 0.22, topY);
        c.lineTo(x + delimW * 0.22, botY);
        c.lineTo(x + delimW * 0.8, botY);
        c.stroke();
      }

      inner.draw(c, x + delimW, yB);

      const rightX = x + width;
      if (closeDelim === ')') {
        c.beginPath();
        c.moveTo(rightX - delimW * 0.85, topY);
        c.bezierCurveTo(rightX - delimW * 0.15, topY + h * 0.25, rightX - delimW * 0.15, topY + h * 0.75, rightX - delimW * 0.85, botY);
        c.stroke();
      } else if (closeDelim === ']') {
        c.beginPath();
        c.moveTo(rightX - delimW * 0.8, topY);
        c.lineTo(rightX - delimW * 0.22, topY);
        c.lineTo(rightX - delimW * 0.22, botY);
        c.lineTo(rightX - delimW * 0.8, botY);
        c.stroke();
      }
      c.restore();
    },
  };
}

function attachScripts(
  target: LayoutBox,
  supStr: string,
  subStr: string,
  fontSize: number,
  textColor: string,
  ctx: CanvasRenderingContext2D
): LayoutBox {
  const scriptFontSize = Math.max(7.5, fontSize * 0.66);
  const supBox = supStr ? buildMathLayout(supStr, scriptFontSize, textColor, ctx) : null;
  const subBox = subStr ? buildMathLayout(subStr, scriptFontSize, textColor, ctx) : null;

  const scriptWidth = Math.max(supBox?.width || 0, subBox?.width || 0);
  const width = target.width + scriptWidth + fontSize * 0.07;

  const supLift = fontSize * 0.42;
  const subDrop = fontSize * 0.24;

  const ascent = Math.max(target.ascent, (supBox?.ascent || 0) + supLift);
  const descent = Math.max(target.descent, (subBox?.descent || 0) + subDrop);

  return {
    width,
    height: ascent + descent,
    ascent,
    descent,
    draw: (c, x, yB) => {
      target.draw(c, x, yB);
      const scriptX = x + target.width + fontSize * 0.03;
      if (supBox) {
        supBox.draw(c, scriptX, yB - supLift);
      }
      if (subBox) {
        subBox.draw(c, scriptX, yB + subDrop);
      }
    },
  };
}

/* =========================================================================
   PARSER UTILITY HELPERS
   ========================================================================= */

function extractEnclosedBraces(str: string, startIndex: number): { content: string; rawLength: number } {
  if (startIndex >= str.length) return { content: '', rawLength: 0 };
  let openIndex = startIndex;
  while (openIndex < str.length && /\s/.test(str[openIndex])) openIndex++;
  if (openIndex >= str.length) return { content: '', rawLength: str.length - startIndex };
  if (str[openIndex] !== '{') {
    const single = str[openIndex] || '';
    return { content: single, rawLength: openIndex - startIndex + single.length };
  }

  let depth = 0;
  let endIndex = -1;
  for (let i = openIndex; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        endIndex = i;
        break;
      }
    }
  }

  if (endIndex === -1) {
    return {
      content: str.substring(openIndex + 1),
      rawLength: Math.max(1, str.length - startIndex),
    };
  }

  const content = str.substring(openIndex + 1, endIndex);
  const rawLength = endIndex - startIndex + 1;
  return { content, rawLength };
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

  const content = str.substring(startIndex + 1, endIndex);
  const rawLength = endIndex - startIndex + 1;
  return { content, rawLength };
}

function splitTopLevel(str: string, delimiters: string[]): string[] {
  const results: string[] = [];
  let depth = 0;
  let lastIdx = 0;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    else if (ch === '}' || ch === ')' || ch === ']') depth--;
    else if (depth === 0) {
      for (const delim of delimiters) {
        if (str.startsWith(delim, i)) {
          results.push(str.substring(lastIdx, i));
          i += delim.length - 1;
          lastIdx = i + 1;
          break;
        }
      }
    }
  }

  if (lastIdx < str.length) {
    results.push(str.substring(lastIdx));
  }

  return results.length > 1 ? results : [str];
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

/* =========================================================================
   PUBLIC HIGH-DPI CANVAS IMAGE GENERATOR
   ========================================================================= */

export function renderMathFormulaToImage(
  formula: string,
  options: MathRenderOptions = {}
): MathRenderResult | null {
  if (typeof document === 'undefined') {
    return null;
  }

  try {
    const cleanFormula = preprocessFormula(formula);
    if (!cleanFormula) return null;

    const fontSize = options.fontSize || 14.5;
    const scale = options.scale || 4;
    const textColor = options.textColor || 'rgb(15, 23, 42)';
    const bgColor = options.bgColor || 'rgba(255, 255, 255, 0)';
    const padX = options.paddingX ?? 10;
    const padY = options.paddingY ?? 5;

    const cacheKey = `${formula}__${fontSize}__${scale}__${textColor}__${bgColor}__${options.maxWidthMm || 0}`;
    const cached = PNG_RENDER_CACHE.get(cacheKey);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const mmPerPx = 0.264583;
    const maxWidthPx = options.maxWidthMm ? Math.max(200, (options.maxWidthMm / mmPerPx) - padX * 2) : undefined;

    const mathBox = buildResponsiveMathLayout(formula, cleanFormula, fontSize, textColor, ctx, maxWidthPx);

    const totalW = Math.min(2000, Math.max(24, Math.ceil(mathBox.width + padX * 2)));
    const totalH = Math.min(800, Math.max(18, Math.ceil(mathBox.height + padY * 2)));

    canvas.width = Math.min(4096, Math.max(30, totalW * scale));
    canvas.height = Math.min(2048, Math.max(20, totalH * scale));

    const drawCtx = canvas.getContext('2d');
    if (!drawCtx) return null;

    drawCtx.scale(canvas.width / totalW, canvas.height / totalH);

    if (bgColor && bgColor !== 'transparent') {
      drawCtx.fillStyle = bgColor;
      drawCtx.fillRect(0, 0, totalW, totalH);
    }

    const startX = padX;
    const baselineY = padY + mathBox.ascent;
    mathBox.draw(drawCtx, startX, baselineY);

    let widthMm = totalW * mmPerPx;
    let heightMm = totalH * mmPerPx;

    if (options.maxWidthMm && widthMm > options.maxWidthMm) {
      const ratio = options.maxWidthMm / widthMm;
      widthMm = options.maxWidthMm;
      heightMm = heightMm * ratio;
    }

    const result: MathRenderResult = {
      dataUrl: canvas.toDataURL('image/png'),
      widthMm,
      heightMm,
      widthPx: totalW,
      heightPx: totalH,
    };
    setRenderCache(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('Canvas math render fallback triggered:', err);
    return null;
  }
}

export function measureMathFormulaBox(formula: string, widthMm: number): number {
  if (typeof document !== 'undefined') {
    const mathImg = renderMathFormulaToImage(formula, {
      maxWidthMm: widthMm - 6,
      fontSize: 14.5,
      scale: 4,
    });
    if (mathImg) {
      return Math.max(6.4, mathImg.heightMm + 2.4);
    }
  }
  return 7.5;
}

export function drawMathFormulaBox(
  doc: any,
  formula: string,
  x: number,
  y: number,
  width: number,
  textColor: number[] = [15, 23, 42],
  themeBg: number[] = [241, 245, 249],
  themeBorder: number[] = [203, 213, 225]
): number {
  const mathImg = renderMathFormulaToImage(formula, {
    maxWidthMm: width - 6,
    fontSize: 14.5,
    scale: 4,
    textColor: `rgb(${textColor[0]}, ${textColor[1]}, ${textColor[2]})`,
  });

  if (mathImg) {
    const fBoxH = Math.max(6.4, mathImg.heightMm + 2.4);
    doc.setFillColor(themeBg[0], themeBg[1], themeBg[2]);
    doc.setDrawColor(themeBorder[0], themeBorder[1], themeBorder[2]);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, width, fBoxH, 0.8, 0.8, 'FD');

    const imgX = x + 3;
    const imgY = y + (fBoxH - mathImg.heightMm) / 2;
    doc.addImage(mathImg.dataUrl, 'PNG', imgX, imgY, mathImg.widthMm, mathImg.heightMm);
    return fBoxH;
  }

  // Fallback for non-browser environment
  const mathText = formatLatexToMathText(formula);
  doc.setFont('times', 'italic');
  doc.setFontSize(8);
  const fLines = doc.splitTextToSize(mathText, width - 8);
  const fBoxH = Math.max(5.5, fLines.length * 3.8 + 2.5);

  doc.setFillColor(themeBg[0], themeBg[1], themeBg[2]);
  doc.setDrawColor(themeBorder[0], themeBorder[1], themeBorder[2]);
  doc.setLineWidth(0.2);
  doc.roundedRect(x, y, width, fBoxH, 0.8, 0.8, 'FD');

  doc.setTextColor(textColor[0], textColor[1], textColor[2]);
  fLines.forEach((fl: string, flIdx: number) => {
    doc.text(fl, x + 4, y + 3.4 + flIdx * 3.8);
  });

  return fBoxH;
}


