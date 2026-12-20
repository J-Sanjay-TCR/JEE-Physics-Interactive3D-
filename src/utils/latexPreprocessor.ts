/**
 * LaTeX Pre-processing and Delimiter Wrapping Engine
 *
 * Ensures all physics mathematical formulas are strictly normalized and wrapped in proper
 * LaTeX mathematical environments (\begin{equation} ... \end{equation} for display equations
 * and \( ... \) for inline expressions) rather than loose, unescaped, or degraded raw strings.
 *
 * Automatically converts raw Unicode math symbols (like θ, α, ω, λ, ·, ², ±, √) into
 * standard, publication-ready LaTeX syntax (\theta, \alpha, \omega, \lambda, \cdot, ^2, \pm, \sqrt{})
 * so that mathematical expressions render as genuine textbook equations.
 */

export type LatexDelimiterMode = 'equation' | 'inline';

const MATH_KEYWORD_REGEX = /^(?:sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|ln|log|exp|max|min|sqrt|const|constant|lim|det|arg|mod|diag|deg|grad|div|curl|with|when|else|and|for)$/i;

/**
 * Determines whether a string is a pure LaTeX math expression (renderable directly in KaTeX math mode)
 * vs. mixed English prose containing embedded physics notation/equations.
 */
export function isPureLatexExpression(raw: string): boolean {
  if (!raw) return false;
  const trimmed = String(raw).trim();
  if (!trimmed) return false;
  if (/^(?:JEE Trap|Trap Alert|Condition|Note|Hint|Derivation|Error analysis)\s*:/i.test(trimmed)) {
    return false;
  }

  // Strip braced text blocks and LaTeX macro names before inspecting bare English words
  const stripped = trimmed
    .replace(/\\(?:text|mathrm|mathbf|textit|textbf|mbox)\{[^{}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ');

  const englishWords = stripped
    .split(/\s+/)
    .filter((w) => /^[a-zA-Z]{4,}$/.test(w) && !MATH_KEYWORD_REGEX.test(w));

  if (englishWords.length >= 2) {
    return false;
  }

  return trimmed.startsWith('\\') || /[=^_<>≤≥≈∝±×·√]/.test(trimmed);
}

/**
 * Unicode Greek characters to standard LaTeX commands
 */
export const UNICODE_TO_LATEX_GREEK: Record<string, string> = {
  'θ': '\\theta',
  'Θ': '\\Theta',
  'ω': '\\omega',
  'Ω': '\\Omega',
  'λ': '\\lambda',
  'Λ': '\\Lambda',
  'α': '\\alpha',
  'β': '\\beta',
  'γ': '\\gamma',
  'Γ': '\\Gamma',
  'δ': '\\delta',
  'Δ': '\\Delta',
  '∆': '\\Delta',
  'ε': '\\varepsilon',
  'μ': '\\mu',
  'µ': '\\mu',
  'ν': '\\nu',
  'ρ': '\\rho',
  'σ': '\\sigma',
  'Σ': '\\Sigma',
  'τ': '\\tau',
  'φ': '\\phi',
  'Φ': '\\Phi',
  'ψ': '\\psi',
  'Ψ': '\\Psi',
  'η': '\\eta',
  'π': '\\pi',
  'Π': '\\Pi',
  'ζ': '\\zeta',
  'χ': '\\chi',
  'κ': '\\kappa',
  'ξ': '\\xi',
  'Ξ': '\\Xi',
};

const KNOWN_TEXT_SUBSCRIPTS = new Set([
  'nth',
  'up',
  'down',
  'net',
  'eff',
  'com',
  'ext',
  'rms',
  'avg',
  'mp',
  'mol',
  'absorbed',
  'reflected',
  'period',
  'ripple',
  'acc',
  'top',
  'bottom',
  'mid',
  'exp',
  'th',
  'neutron',
  'photo',
  'total',
  'res',
  'pivot',
  'input',
  'dc',
  'ac',
  'sat',
  'rel',
  'rad',
  'int',
  'min',
  'max',
  'rad,abs',
  'rad,ref',
  // Optics, waves, thermodynamics, modern physics & electronics subscripts
  'image',
  'obj',
  'lens',
  'medium',
  'rarer',
  'denser',
  'app',
  'real',
  'disp',
  'tube',
  'normal',
  'near',
  'mirror',
  'glass',
  'liq',
  'liquid',
  'air',
  'eq',
  'new',
  'source',
  'unpol',
  'transmitted',
  'secondary',
  'central',
  'vis',
  'crit',
  'threshold',
  'work',
  'bind',
  'rev',
  'fwd',
  'zener',
  'load',
  'line',
  'emit',
  'coll',
  'base',
  'core',
  'clad',
  'open',
  'closed',
  'first',
  'second',
  'beat',
  'sound',
  'obs',
  'src',
  'rest',
  'final',
  'initial',
  'cutoff',
  'apex',
  'slack',
  'strike',
  'incline',
  'gas',
  'ice',
  'water',
  'steam',
  'mix',
  'cal',
  'wire',
  'rod',
  'ring',
  'disc',
  'sphere',
  'shell',
  'cone',
  'cyl',
]);

const GREEK_SUBSCRIPT_NAMES = new Set([
  'alpha',
  'beta',
  'gamma',
  'delta',
  'theta',
  'lambda',
  'omega',
  'mu',
  'nu',
  'sigma',
  'phi',
  'psi',
  'tau',
  'rho',
  'eta',
  'kappa',
  'epsilon',
  'varepsilon',
]);

/**
 * Balanced parser for Unicode radical √[...] / √(...) / √\cmd / √x and ascii sqrt(...)
 */
function normalizeSquareRoots(input: string): string {
  let out = '';
  let i = 0;

  while (i < input.length) {
    const isUnicodeSqrt = input[i] === '√';
    const isAsciiSqrt =
      input.startsWith('sqrt', i) &&
      (i === 0 || !/[\\a-zA-Z]/.test(input[i - 1])) &&
      /^\s*[(\[]/.test(input.slice(i + 4));

    if (!isUnicodeSqrt && !isAsciiSqrt) {
      out += input[i];
      i++;
      continue;
    }

    let j = i + (isUnicodeSqrt ? 1 : 4);
    while (j < input.length && /\s/.test(input[j])) j++;

    const opener = input[j];
    if (opener === '(' || opener === '[') {
      let depth = 0;
      let k = j;
      let endIdx = -1;
      while (k < input.length) {
        const ch = input[k];
        if (ch === '(' || ch === '[') depth++;
        else if (ch === ')' || ch === ']') {
          depth--;
          if (depth === 0) {
            endIdx = k;
            break;
          }
        }
        k++;
      }

      if (endIdx !== -1) {
        const inner = normalizeSquareRoots(input.slice(j + 1, endIdx).trim());
        out += `\\sqrt{${inner}}`;
        i = endIdx + 1;
        continue;
      }
    }

    if (isUnicodeSqrt) {
      if (input[j] === '{') {
        let depth = 0;
        let k = j;
        let endIdx = -1;
        while (k < input.length) {
          if (input[k] === '{') depth++;
          else if (input[k] === '}') {
            depth--;
            if (depth === 0) {
              endIdx = k;
              break;
            }
          }
          k++;
        }
        if (endIdx !== -1) {
          const inner = normalizeSquareRoots(input.slice(j + 1, endIdx).trim());
          out += `\\sqrt{${inner}}`;
          i = endIdx + 1;
          continue;
        }
      }

      const atomMatch = input
        .slice(j)
        .match(/^(\\[a-zA-Z]+(?:_[a-zA-Z0-9]+|_\{\\?[a-zA-Z0-9]+\})?|[a-zA-Z0-9_.^]+)/);
      if (atomMatch) {
        out += `\\sqrt{${atomMatch[1]}}`;
        i = j + atomMatch[1].length;
        continue;
      }
    }

    out += input[i];
    i++;
  }

  return out;
}

/**
 * Helper to check if a slash-separated pair is an English prose ratio or SI unit
 * (e.g. "erect/virtual", "Degrees/Rad", "water/oil") rather than a math fraction.
 */
function isProseOrUnitPair(num: string, den: string): boolean {
  const n = num.trim();
  const d = den.trim();
  if (!n || !d) return true;

  // Both sides are pure alphabetical English words (no underscores, no numbers, no LaTeX commands)
  if (/^[a-zA-Z]{3,}$/.test(n) && /^[a-zA-Z]{3,}$/.test(d)) {
    return true;
  }

  // Known unit tokens (including single-letter SI units with prose words)
  const unitSet = new Set([
    'deg', 'degrees', 'rad', 'radians', 'm', 'cm', 'mm', 'nm', 'km', 's', 'ms', 'hr', 'h', 'min',
    'kg', 'g', 'mg', 'n', 'j', 'w', 'hz', 'pa', 'v', 'a', 'c', 'k', 't', 'wb', 'ev', 'mev', 'mol',
    'cal', 'atm', 'cc', 'lit', 'l',
  ]);
  const nLow = n.toLowerCase();
  const dLow = d.toLowerCase().replace(/\^.*$/, '');
  if (unitSet.has(nLow) && unitSet.has(dLow) && (n.length > 1 || d.length > 1 || nLow === 'w' && dLow === 'm')) {
    return true;
  }

  // Common prose alternatives
  if (/^(?:yes|no|true|false|real|virtual|erect|inverted|concave|convex|open|closed|plus|minus|left|right|up|down|in|out|hot|cold|fast|slow|light|dark|bright|warm|cool|peak|rms|avg|min|max)$/i.test(n)) {
    return true;
  }
  return false;
}

/**
 * Normalizes a raw physics formula into clean, standard LaTeX math syntax (without outer delimiters).
 */
export function formatToStandardLatexMath(rawFormula: string): string {
  if (!rawFormula) return '';

  let str = String(rawFormula).trim();

  // Strip existing outer delimiters if present
  str = str.replace(/^\\begin\{equation\*?\}[\s\n]*|[\s\n]*\\end\{equation\*?\}$/g, '').trim();
  if (/^\\begin\{align\*?\}/.test(str) && !str.includes('&') && !str.includes('\\\\')) {
    str = str.replace(/^\\begin\{align\*?\}[\s\n]*|[\s\n]*\\end\{align\*?\}$/g, '').trim();
  }
  str = str.replace(/^\\\(|\\\)$/g, '').trim();
  str = str.replace(/^\\\[|\\\]$/g, '').trim();
  str = str.replace(/^\$\$([\s\S]*?)\$\$$/g, '$1').trim();
  str = str.replace(/^\$([^$]*?)\$$/g, '$1').trim();

  // Preserve percentage signs cleanly in KaTeX math mode (never comment out trailing formula text!)
  str = str.replace(/(?<!\\)%/g, '\\%');

  // Normalize common physics spelling/command typos (e.g. "lamba" -> \lambda)
  str = str.replace(/\\?lamba\b/gi, ' \\lambda ');

  // Normalize typographic primes & minus dashes
  str = str.replace(/″/g, "''").replace(/′/g, "'").replace(/[−–—]/g, '-');

  // Normalize Unicode vulgar fractions & vector/geometric symbols
  str = str.replace(/_½/g, '_{1/2}');
  str = str.replace(/_¼/g, '_{1/4}');
  str = str.replace(/_¾/g, '_{3/4}');
  str = str.replace(/_∥/g, '_{\\parallel}');
  str = str.replace(/_⊥/g, '_{\\perp}');
  str = str.replace(/½/g, '\\frac{1}{2}');
  str = str.replace(/¼/g, '\\frac{1}{4}');
  str = str.replace(/¾/g, '\\frac{3}{4}');
  str = str.replace(/⅓/g, '\\frac{1}{3}');
  str = str.replace(/⅔/g, '\\frac{2}{3}');

  // Accented unit vectors & Angstrom BEFORE generic Greek/Unicode rules
  str = str.replace(/î/g, '\\hat{i}');
  str = str.replace(/ĵ/g, '\\hat{j}');
  str = str.replace(/(?<!\\text\{)\\AA\b/g, '\\text{Å}');
  str = str.replace(/(?<!\\text\{)Å/g, ' \\text{Å} ');
  str = str.replace(/\\text\{\s*\\text\{([^{}]*)\}\s*\}/g, '\\text{$1}');
  str = str.replace(/\\text\{\s*([^{}]*?)\s*\\text\{([^{}]*)\}\s*\}/g, '\\text{$1 $2}');

  // Operators & differential/vector calculus Unicode symbols
  str = str.replace(/∇/g, ' \\nabla ');
  str = str.replace(/∂/g, ' \\partial ');
  str = str.replace(/∫/g, ' \\int ');
  str = str.replace(/∮/g, ' \\oint ');
  str = str.replace(/∑/g, ' \\sum ');
  str = str.replace(/∥/g, ' \\parallel ');
  str = str.replace(/⊥/g, ' \\perp ');
  str = str.replace(/∠/g, ' \\angle ');
  str = str.replace(/[ℏħ]/g, ' \\hbar ');

  // 1. Convert Unicode Greek characters to proper LaTeX commands
  for (const [uChar, latexCmd] of Object.entries(UNICODE_TO_LATEX_GREEK)) {
    str = str.split(uChar).join(` ${latexCmd} `);
  }

  // 1b. Combining diacritics (e.g. ν̄ -> \bar{\nu}, k̂ -> \hat{k}, ṙ -> \dot{r}, θ̈ -> \ddot{\theta})
  str = str.replace(/(\\[a-zA-Z]+|[a-zA-Z])\s*[\u0304\u0305]/g, '\\bar{$1}');
  str = str.replace(/(\\[a-zA-Z]+|[a-zA-Z])\s*\u0302/g, '\\hat{$1}');
  str = str.replace(/(\\[a-zA-Z]+|[a-zA-Z])\s*\u20D7/g, '\\vec{$1}');
  str = str.replace(/(\\[a-zA-Z]+|[a-zA-Z])\s*\u0307/g, '\\dot{$1}');
  str = str.replace(/(\\[a-zA-Z]+|[a-zA-Z])\s*\u0308/g, '\\ddot{$1}');

  // 2. Normalize contiguous Unicode superscript runs to standard LaTeX (^2, ^{-5}, ^{17}, ^{56})
  const superCharMap: Record<string, string> = {
    '⁺': '+',
    '⁻': '-',
    '⁰': '0',
    '¹': '1',
    '²': '2',
    '³': '3',
    '⁴': '4',
    '⁵': '5',
    '⁶': '6',
    '⁷': '7',
    '⁸': '8',
    '⁹': '9',
    'ⁿ': 'n',
    'ⁱ': 'i',
  };
  str = str.replace(/([⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g, (match) => {
    const mapped = Array.from(match)
      .map((ch) => superCharMap[ch] ?? '')
      .join('');
    if (!mapped) return match;
    return mapped.length === 1 && mapped !== '+' && mapped !== '-'
      ? `^${mapped}`
      : `^{${mapped}}`;
  });

  // 3. Normalize contiguous Unicode subscript runs cleanly (e.g. log₁₀ -> log_{10}, m₁ -> m_1)
  const subCharMap: Record<string, string> = {
    '₀': '0',
    '₁': '1',
    '₂': '2',
    '₃': '3',
    '₄': '4',
    '₅': '5',
    '₆': '6',
    '₇': '7',
    '₈': '8',
    '₉': '9',
    'ₓ': 'x',
    'ᵧ': 'y',
    'ᵣ': 'r',
    'ₘ': 'm',
    'ₑ': 'e',
    'ₚ': 'p',
    'ₙ': 'n',
  };
  str = str.replace(/([₀₁₂₃₄₅₆₇₈₉ₓᵧᵣₘₑₚₙ]+)/g, (match) => {
    const mapped = Array.from(match)
      .map((ch) => subCharMap[ch] ?? '')
      .join('');
    if (!mapped) return match;
    return mapped.length === 1 ? `_${mapped}` : `_{${mapped}}`;
  });

  // Remove stray spaces between a LaTeX macro and an attached subscript/superscript (e.g. \lambda _1 -> \lambda_1, \delta _v -> \delta_v)
  str = str.replace(/(\\[a-zA-Z]+)\s+([_^])/g, '$1$2');

  // Group chained subscripts like n_v_1 or n_r_{1} into single valid subscript n_{v1}
  str = str.replace(/_([a-zA-Z0-9])_\{([^{}]+)\}/g, '_{$1$2}');
  str = str.replace(/_([a-zA-Z0-9])_([a-zA-Z0-9])/g, '_{$1$2}');

  // 4. Mathematical Operators & Symbols
  str = str.replace(/·/g, ' \\cdot ');
  str = str.replace(/×/g, ' \\times ');
  str = str.replace(/±/g, ' \\pm ');
  str = str.replace(/∓/g, ' \\mp ');
  str = str.replace(/≈/g, ' \\approx ');
  str = str.replace(/≡/g, ' \\equiv ');
  str = str.replace(/≠/g, ' \\neq ');
  str = str.replace(/≤/g, ' \\le ');
  str = str.replace(/≥/g, ' \\ge ');
  str = str.replace(/≪/g, ' \\ll ');
  str = str.replace(/≫/g, ' \\gg ');
  str = str.replace(/°/g, '^\\circ ');
  str = str.replace(/⟹/g, ' \\implies ');
  str = str.replace(/⟺/g, ' \\iff ');
  str = str.replace(/→/g, ' \\to ');
  str = str.replace(/∞/g, ' \\infty ');
  str = str.replace(/∝/g, ' \\propto ');

  // 5. Functions (convert plain text sin, cos, etc. to proper LaTeX operators without double-escaping \sin)
  str = str.replace(
    /(\\[a-zA-Z]+)|\b(arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|ln|log|exp)\b/g,
    (_match, existingCmd, fnName) => (existingCmd ? existingCmd : `\\${fnName} `)
  );

  // 6. Subscript naming patterns (H_max -> H_{\max}, M_mol -> M_{\text{mol}}, q_alpha -> q_\alpha)
  str = str.replace(/_1\/2\b/g, '_{1/2}');
  str = str.replace(/_max\b/g, '_{\\max}');
  str = str.replace(/_min\b/g, '_{\\min}');
  str = str.replace(/_nth\b/g, '_{n\\text{th}}');
  str = str.replace(/_com\b/g, '_{\\text{cm}}');
  str = str.replace(/_([a-zA-Z]{2,}(?:,[a-zA-Z]+)?)\b/g, (_full, word: string) => {
    const lower = word.toLowerCase();
    if (GREEK_SUBSCRIPT_NAMES.has(lower)) {
      return `_{\\${lower === 'epsilon' ? 'varepsilon' : lower}}`;
    }
    if (KNOWN_TEXT_SUBSCRIPTS.has(lower) || /^[a-z]{3,}(?:,[a-z]+)?$/.test(word)) {
      return `_{\\text{${word === 'com' ? 'cm' : word}}}`;
    }
    if (/^[a-z]{2}$/.test(word)) {
      return `_{\\text{${word}}}`;
    }
    return `_{${word}}`;
  });

  // 7. Balanced square roots (handles √[...], √(nested), √\nu, √V, sqrt(...))
  str = normalizeSquareRoots(str);

  // 8. Fractions: Protect \text{...} / \mathrm{...} and SI unit ratios before converting slash division
  const protectedChunks: string[] = [];
  const protect = (segment: string): string => {
    const idx = protectedChunks.length;
    protectedChunks.push(segment);
    return `__LATEX_PROTECTED_${idx}__`;
  };

  str = str.replace(/https?:\/\/\S+/g, (m) => protect(m));
  str = str.replace(/\\(?:text|mathrm|textbf|textit)\{[^{}]*\/[^{}]*\}/g, (m) => protect(m));
  str = str.replace(
    /\b(?:km\/h|m\/s(?:\^2|\^\{-?\d+\})?|rad\/s(?:\^2)?|rad\/m|rad\/rad\^?-?1?|kg\/m\^?3?|g\/cm\^?3?|J\/(?:kg|K|mol|s)|N\/(?:m(?:\^2)?|C)|W\/m\^?2?|C\/m(?:\^2|\^3)?|V\/m|eV\/c\^?2?|Degrees\s*\/\s*Rad)\b/gi,
    (m) => protect(m)
  );

  // Convert ASCII parenthesized exponents like ^(3/2) or ^(-1/2) -> ^{3/2} cleanly BEFORE script protection
  str = str.replace(/\^\(([^()]+)\)/g, '^{$1}');

  // Protect braced sub/superscript fractions like ^{3/2}, _{1/2} keeping the ^ or _ prefix outside
  str = str.replace(/([_^])(\{[^{}]*\/[^{}]*\})/g, (_m, sym, blk) => `${sym}${protect(blk)}`);

  // Normalize partial derivative ratios (e.g. \partial V / \partial x -> \frac{\partial V}{\partial x})
  str = str.replace(/\\partial\s*([a-zA-Z0-9_]+)\s*\/\s*\\partial\s*([a-zA-Z0-9_]+)/g, '\\frac{\\partial $1}{\\partial $2}');

  // Preserve f(m) units cleanly inside focal power denominator
  str = str.replace(/\/\s*f\s*\(\s*m\s*\)/g, '/ f_{\\text{m}}');

  // Wrap common upright English prefix words in formulas (e.g., Shift Δx, Dispersive Power ω)
  str = str.replace(/(?<!\\text\{)\b(Dispersive Power|Angular Dispersion|Magnifying Power|Apparent Shift|Shift)\s+(?=\\[a-zA-Z]+|[a-zA-Z])/g, '\\text{$1 }');

  // Convert bracketed top-level division e.g. [ sin(...) ] / [ sin(...) ] or (y * d) / [ (n - 1/2) * D ]
  str = str.replace(/\[([^\[\]]+)\]\s*\/\s*\[([^\[\]]+)\]/g, (_, a, b) => `\\frac{${a.trim()}}{${b.trim()}}`);
  str = str.replace(/\(([^()]+)\)\s*\/\s*\[([^\[\]]+)\]/g, (_, a, b) => `\\frac{${a.trim()}}{${b.trim()}}`);

  str = str.replace(/\(1\/2\)/g, '\\frac{1}{2}');
  str = str.replace(/(?<!_)\b1\/2\b/g, '\\frac{1}{2}');
  str = str.replace(/\(1\/4\)/g, '\\frac{1}{4}');
  str = str.replace(/(?<!_)\b1\/4\b/g, '\\frac{1}{4}');
  str = str.replace(/\(3\/4\)/g, '\\frac{3}{4}');
  str = str.replace(/(?<!_)\b3\/4\b/g, '\\frac{3}{4}');

  // Atomic math term + optional exponent suffix for parenthesized denominators like (R^2 + x^2)^{3/2}
  const EXP_SUFFIX = String.raw`(\^(?:__LATEX_PROTECTED_\d+__|\{(?:[^{}]|\{[^{}]*\})*\}|[a-zA-Z0-9-]+))?`;
  const ATOM = String.raw`(?:\\sqrt(?:\[[^\]]+\])?\{(?:[^{}]|\{[^{}]*\})*\}|(?:\\bar|\\hat|\\vec|\\dot|\\ddot)\{[^{}]*\}|\|[a-zA-Z0-9_.\^{}]+\||[a-zA-Z0-9_.\\]+(?:(?:\^|_)(?:__LATEX_PROTECTED_\d+__|\{(?:[^{}]|\{[^{}]*\})*\}|[a-zA-Z0-9_.\\]+))*)`;
  const parenOverParen = new RegExp(String.raw`\(([^()]+)\)\s*\/\s*\(([^()]+)\)${EXP_SUFFIX}`, 'g');
  const parenOverAtom = new RegExp(String.raw`\(([^()]+)\)\s*\/\s*(${ATOM})(?![a-zA-Z0-9_.\\{^])`, 'g');
  const atomOverParen = new RegExp(String.raw`(^|[^a-zA-Z0-9_.\\^])(${ATOM})\s*\/\s*\(([^()]+)\)${EXP_SUFFIX}`, 'g');
  const atomOverAtom = new RegExp(String.raw`(^|[^a-zA-Z0-9_.\\^])(${ATOM})\s*\/\s*(${ATOM})(?![a-zA-Z0-9_.\\{^])`, 'g');

  for (let pass = 0; pass < 3; pass++) {
    // (A) / (B)^k
    str = str.replace(parenOverParen, (_m, num, denInner, expSuffix) => {
      const cleanDen = expSuffix ? `(${denInner})${expSuffix}` : denInner;
      return `\\frac{${num}}{${cleanDen}}`;
    });
    // (A) / B
    str = str.replace(parenOverAtom, (m, num, den) => {
      if (den.includes('__LATEX_PROTECTED_')) return m;
      return `\\frac{${num}}{${den}}`;
    });
    // A / (B)^k
    str = str.replace(atomOverParen, (m, prefix, num, denInner, expSuffix) => {
      if (num.startsWith('\\frac') || num.includes('__LATEX_PROTECTED_')) return m;
      const cleanDen = expSuffix ? `(${denInner})${expSuffix}` : denInner;
      return `${prefix}\\frac{${num}}{${cleanDen}}`;
    });
    // Single term / single term (e.g. u^2 / g, 12.27 / \sqrt{V}, R / H_{\max})
    str = str.replace(atomOverAtom, (m, prefix, num, den) => {
      if (
        num.startsWith('\\frac') ||
        den.startsWith('\\frac') ||
        num.includes('__LATEX_PROTECTED_') ||
        den.includes('__LATEX_PROTECTED_') ||
        isProseOrUnitPair(num, den)
      ) {
        return m;
      }
      return `${prefix}\\frac{${num}}{${den}}`;
    });
  }

  // Restore protected blocks
  str = str.replace(/__LATEX_PROTECTED_(\d+)__/g, (_, idx) => protectedChunks[Number(idx)] ?? '');

  // Clean redundant whitespace
  str = str.replace(/\s+/g, ' ').trim();

  return str;
}

/**
 * Normalizes a raw mathematical string and wraps it in proper LaTeX delimiters.
 * Ensures consistent, publication-ready mathematical formatting.
 */
export function preprocessAndWrapFormula(
  rawFormula: string,
  mode: LatexDelimiterMode = 'equation'
): string {
  if (!rawFormula) return mode === 'equation' ? '\\begin{equation}\n\\end{equation}' : '\\(\\)';

  const cleaned = formatToStandardLatexMath(rawFormula);

  if (mode === 'equation') {
    return `\\begin{equation}\n  ${cleaned}\n\\end{equation}`;
  }
  return `\\(${cleaned}\\)`;
}

/**
 * Strips outer LaTeX delimiters to obtain raw inner mathematical expression
 */
export function unwrapFormula(formula: string): string {
  if (!formula) return '';
  let str = String(formula).trim();
  str = str.replace(/^\\begin\{equation\*?\}[\s\n]*|[\s\n]*\\end\{equation\*?\}$/g, '');
  str = str.replace(/^\\begin\{align\*?\}[\s\n]*|[\s\n]*\\end\{align\*?\}$/g, '');
  str = str.replace(/^\\\(|\\\)$/g, '');
  str = str.replace(/^\\\[|\\\]$/g, '');
  str = str.replace(/^\$\$|\$\$$/g, '');
  str = str.replace(/^\$|\$$/g, '');
  return str.trim();
}

/**
 * Inspects whether a formula string is wrapped in proper LaTeX delimiters
 */
export function isDelimitedFormula(formula: string): boolean {
  if (!formula) return false;
  const str = String(formula).trim();
  return (
    (/^\\begin\{equation\*?\}[\s\S]*\\end\{equation\*?\}$/.test(str)) ||
    (/^\\begin\{align\*?\}[\s\S]*\\end\{align\*?\}$/.test(str)) ||
    (/^\\\((\s*[\s\S]*?\s*)\\\)$/.test(str)) ||
    (/^\\\[(\s*[\s\S]*?\s*)\\\]$/.test(str))
  );
}
