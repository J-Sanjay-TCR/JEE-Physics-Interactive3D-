import React, { useMemo } from 'react';
import katex from 'katex';
import { formatToStandardLatexMath } from '../../utils/latexPreprocessor';

interface LatexProps {
  children?: string;
  math?: string;
  displayMode?: boolean;
  block?: boolean;
  className?: string;
}

const MATH_DELIMITER_REGEX = /(\$\$[\s\S]*?\$\$|\$[^$]+?\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;

const KATEX_ENV_REGEX =
  /^\\begin\{(equation\*?|align\*?|aligned\*?|gather\*?|gathered|split|cases|dcases|rcases|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|array)\}[\s\S]*\\end\{\1\}$/;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const MAX_KATEX_CACHE = 800;
const katexSafeCache = new Map<string, string>();
const renderedLatexCache = new Map<string, string>();

function setBoundedCache(cache: Map<string, string>, key: string, value: string): void {
  if (cache.size >= MAX_KATEX_CACHE) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

function renderKatexSafe(formula: string, displayMode: boolean): string {
  const cleanFormula = formatToStandardLatexMath(formula);
  const cacheKey = `${displayMode ? '1' : '0'}|${cleanFormula}`;
  const cached = katexSafeCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let result: string;
  try {
    const out = katex.renderToString(cleanFormula, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
    result = out.replace(/#cc0000/gi, '#38bdf8');
  } catch {
    result = `<span class="katex-fallback font-mono text-cyan-400">${escapeHtml(cleanFormula)}</span>`;
  }
  setBoundedCache(katexSafeCache, cacheKey, result);
  return result;
}

/**
 * Enriches ONLY plain-prose text segments (never existing $...$ math blocks)
 * with genuine KaTeX mathematical notation using Private-Use-Area (PUA) tokens
 * so sequential regex passes NEVER double-wrap $\theta$ into $\$\theta$$.
 */
function enrichProseSegmentWithLatex(prose: string): string {
  if (!prose) return '';

  const mathTokens: string[] = [];
  const codeSpans: string[] = [];

  const pushMath = (innerLatex: string): string => {
    const idx = mathTokens.length;
    mathTokens.push(innerLatex);
    return `\uE000${idx}\uE001`;
  };

  // Protect inline markdown code spans `...` so code snippets aren't altered
  let s = prose.replace(/`([^`]+)`/g, (_, inner: string) => {
    const idx = codeSpans.length;
    codeSpans.push(inner);
    return `\uE002${idx}\uE003`;
  });

  // 1. Subscripted physics quantities in plain prose (e.g., H_max, R_max, v_0, T_1/2, T_½, v_rms, q_alpha)
  s = s.replace(
    /\b(H_max|R_max|v_max|v_min|v_rms|v_avg|v_mp|v_cm|a_cm|I_cm|F_net|g_eff|M_mol|k_B|B_H|R_H|Z_eff|v_0|v_x|v_y|v_t|v_r|a_c|a_t|a_r|p_x|p_y|N_0|I_0|r_0|a_0|V_0|E_n|r_n|m_e|m_p|m_n|m_1|m_2|n_1|n_2|f_s|f_k|T_1\/2|T_½|mu_s|mu_k|mu_0|epsilon_0|lambda_0|lambda_dB|theta_c|theta_0|q_alpha|K_alpha)\b/g,
    (token) => {
      const normalized = token
        .replace(/^mu_/, '\\mu_')
        .replace(/^epsilon_/, '\\varepsilon_')
        .replace(/^lambda_/, '\\lambda_')
        .replace(/^theta_/, '\\theta_')
        .replace(/_alpha$/, '_\\alpha')
        .replace(/_(1\/2|½)$/, '_{1/2}')
        .replace(/_max$/, '_{\\max}')
        .replace(/_min$/, '_{\\min}')
        .replace(/_rms$/, '_{\\text{rms}}')
        .replace(/_avg$/, '_{\\text{avg}}')
        .replace(/_mp$/, '_{\\text{mp}}')
        .replace(/_mol$/, '_{\\text{mol}}')
        .replace(/_net$/, '_{\\text{net}}')
        .replace(/_eff$/, '_{\\text{eff}}')
        .replace(/_cm$/, '_{\\text{cm}}')
        .replace(/_dB$/, '_{\\text{dB}}');
      return pushMath(normalized);
    }
  );

  // 2. Bare escaped LaTeX commands left unwrapped in prose (e.g. \theta, \\theta, \lambda, \omega, \Delta)
  s = s.replace(
    /(?:\\\\|\\)(theta|Theta|lambda|Lambda|omega|Omega|alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|mu|nu|rho|sigma|Sigma|tau|phi|Phi|psi|Psi|eta|kappa|zeta|xi|Xi|chi|hbar|infty|approx|neq|le|ge|propto|cdot|times|pm|implies|iff|to)\b/g,
    (_, cmd: string) => pushMath(`\\${cmd}`)
  );

  // 3. Unicode Greek & standalone operator symbols -> token
  const unicodeGreekMap: Record<string, string> = {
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
    'κ': '\\kappa',
    'ζ': '\\zeta',
    'ξ': '\\xi',
    'χ': '\\chi',
    'ℏ': '\\hbar',
    'ħ': '\\hbar',
    '∞': '\\infty',
    '∝': '\\propto',
    '≈': '\\approx',
    '≠': '\\neq',
    '≤': '\\le',
    '≥': '\\ge',
  };

  for (const [char, cmd] of Object.entries(unicodeGreekMap)) {
    if (s.includes(char)) {
      s = s.split(char).join(pushMath(cmd));
    }
  }

  // 4. Plain-English unformatted/misspelled physics Greek words in prose ("lamba", "lambda", "theta", "omega", etc.)
  const wordToLatex: Record<string, string> = {
    lamba: '\\lambda',
    lambda: '\\lambda',
    Lambda: '\\Lambda',
    theta: '\\theta',
    Theta: '\\Theta',
    omega: '\\omega',
    Omega: '\\Omega',
    alpha: '\\alpha',
    beta: '\\beta',
    gamma: '\\gamma',
    Gamma: '\\Gamma',
    delta: '\\delta',
    Delta: '\\Delta',
    epsilon: '\\varepsilon',
    varepsilon: '\\varepsilon',
    sigma: '\\sigma',
    Sigma: '\\Sigma',
    tau: '\\tau',
    phi: '\\phi',
    Phi: '\\Phi',
    psi: '\\psi',
    Psi: '\\Psi',
    kappa: '\\kappa',
    zeta: '\\zeta',
    hbar: '\\hbar',
  };

  s = s.replace(
    /\b(lamba|lambda|Lambda|theta|Theta|omega|Omega|alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|sigma|Sigma|tau|phi|Phi|psi|Psi|kappa|zeta|hbar)\b/g,
    (word) => (wordToLatex[word] ? pushMath(wordToLatex[word]) : word)
  );

  // Contextual mu / nu / rho / eta / chi when used with math operators or subscript/primes
  s = s.replace(
    /\b(mu|nu|rho|eta|chi)(?=\s*(?:[=<>≈≠≤≥·×/+\-₀₁₂]|['′]))/g,
    (_, w: string) => pushMath(`\\${w}`)
  );

  // 5. Degrees: 45° -> $45^\circ$
  s = s.replace(/(^|[^$0-9])(\d+(?:\.\d+)?)°/g, (_, pre: string, deg: string) => `${pre}${pushMath(`${deg}^\\circ`)}`);
  s = s.replace(/^(\d+(?:\.\d+)?)°/g, (_, deg: string) => pushMath(`${deg}^\\circ`));

  // 6. Scientific notation & SI unit powers in prose (including bare kg·m·s^-2, N·m^-2)
  s = s.replace(/\b10\^(-?\d+)\b/g, (_, exp: string) => pushMath(`10^{${exp}}`));
  s = s.replace(
    /\b(m\/s|kg·m\/s|rad\/s|cm\/s|km\/h|kg\/m|cm|km|mm|nm|kg|Hz|Pa|Wb|eV)\^(-?\d+)\b/g,
    (_, unit: string, exp: string) => pushMath(`\\text{${unit}}^{${exp}}`)
  );
  s = s.replace(
    /(^|[\s·×(])(s|m|N|J|W|C|V|K|A|T)\^(-?\d+)\b/g,
    (_, pre: string, unit: string, exp: string) => `${pre}${pushMath(`\\text{${unit}}^{${exp}}`)}`
  );

  // 7. Contiguous Unicode superscript & subscript runs outside math blocks (e.g. 10⁻⁶, 10¹⁰, log₁₀)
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
  };
  s = s.replace(/10([⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (full, sup: string) => {
    const exp = Array.from(sup)
      .map((c) => superCharMap[c] ?? '')
      .join('');
    return exp ? pushMath(`10^{${exp}}`) : full;
  });
  s = s.replace(/([⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (full) => {
    const exp = Array.from(full)
      .map((c) => superCharMap[c] ?? '')
      .join('');
    return exp ? pushMath(`^{${exp}}`) : full;
  });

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
  };
  s = s.replace(/([₀₁₂₃₄₅₆₇₈₉]+)/g, (full) => {
    const sub = Array.from(full)
      .map((c) => subCharMap[c] ?? '')
      .join('');
    return sub ? pushMath(`_{${sub}}`) : full;
  });

  // 8. Arrows in prose
  s = s
    .replace(/<=>|⟺/g, () => pushMath('\\iff'))
    .replace(/=>|⟹/g, () => pushMath('\\implies'))
    .replace(/(^|\s)->(\s|$)/g, (_, pre: string, post: string) => `${pre}${pushMath('\\to')}${post}`)
    .replace(/→/g, () => pushMath('\\to'));

  // Restore tokens cleanly at the very end so no regex ever saw `$` inside mathTokens!
  s = s.replace(/\uE000(\d+)\uE001/g, (_, idx) => `$${mathTokens[Number(idx)] ?? ''}$`);
  s = s.replace(/\uE002(\d+)\uE003/g, (_, idx) => `\`${codeSpans[Number(idx)] ?? ''}\``);

  return s;
}

/**
 * Formats plain prose with safe HTML escaping, inline code pills, bold, italics, and newlines.
 */
function renderPlainProseHtml(prosePart: string): string {
  return escapeHtml(prosePart)
    .replace(
      /`([^`]+)`/g,
      '<code class="px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 font-mono text-[0.92em] text-cyan-400">$1</code>'
    )
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-bold">$1</strong>')
    .replace(/(^|[^\*])\*([^\*\n]+?)\*(?!\*)/g, '$1<em class="italic">$2</em>')
    .replace(/\n\n/g, '<br /><br />')
    .replace(/\n/g, '<br />');
}

const LatexComponent: React.FC<LatexProps> = ({
  children,
  math,
  displayMode = false,
  block = false,
  className = '',
}) => {
  const isDisplay = displayMode || block;
  const rawInput = (math !== undefined ? math : children) || '';
  const hasMathProp = math !== undefined;

  const renderedContent = useMemo(() => {
    const text = String(rawInput).trim();
    if (!text) return '';

    const fullKey = `${isDisplay ? '1' : '0'}|${hasMathProp ? '1' : '0'}|${text}`;
    const cachedFull = renderedLatexCache.get(fullKey);
    if (cachedFull !== undefined) return cachedFull;

    const finalize = (html: string): string => {
      setBoundedCache(renderedLatexCache, fullKey, html);
      return html;
    };

    // Case 1: Environment equations like \begin{equation}...\end{equation}, \begin{aligned}..., \begin{cases}...
    if (KATEX_ENV_REGEX.test(text)) {
      return finalize(renderKatexSafe(text, true));
    }

    // Case 2: Pure standalone formula wrapped in $$...$$ or \[...\]
    if (
      (text.startsWith('$$') && text.endsWith('$$') && text.length >= 4 && !text.slice(2, -2).includes('$$')) ||
      (text.startsWith('\\[') && text.endsWith('\\]') && text.length >= 4 && !text.slice(2, -2).includes('\\['))
    ) {
      return finalize(renderKatexSafe(text.slice(2, -2).trim(), true));
    }

    // Case 3: Pure standalone formula wrapped in $...$ or \(...\) with no text outside
    if (
      (text.startsWith('$') && text.endsWith('$') && text.length >= 2 && !text.slice(1, -1).includes('$')) ||
      (text.startsWith('\\(') && text.endsWith('\\)') && text.length >= 4 && !text.slice(2, -2).includes('\\('))
    ) {
      return finalize(renderKatexSafe(text.slice(text.startsWith('$') ? 1 : 2, text.startsWith('$') ? -1 : -2).trim(), isDisplay));
    }

    // Case 4: Un-delimited equation passed explicitly via <Latex math="..." />
    // Always treat math= prop as math unless it explicitly mixes inline prose + $...$ delimiters.
    if (hasMathProp) {
      const hasMixedDelimitedProse =
        /(?<!\\)\$[^$]+\$[\s\S]*[a-zA-Z]{2,}/.test(text) ||
        /[a-zA-Z]{2,}[\s\S]*(?<!\\)\$[^$]+\$/.test(text);
      if (!hasMixedDelimitedProse) {
        return finalize(renderKatexSafe(text, isDisplay));
      }
    }

    // Protect escaped dollar signs (\$ -> \uE006) so currency or literal \$ doesn't falsely open math mode
    const protectedDollars = text.replace(/\\\$/g, '\uE006');
    const existingSegments = protectedDollars.split(MATH_DELIMITER_REGEX);

    // Build an assembled markdown prose string where every rendered KaTeX snippet is represented by
    // \uE004{id}\uE005 so cross-math formatting like **Force ($F = ma$)** wraps cleanly without orphan **!
    const katexHtmlTokens: string[] = [];
    const pushRenderedMath = (innerLatex: string, blockMath: boolean): string => {
      const id = katexHtmlTokens.length;
      katexHtmlTokens.push(renderKatexSafe(innerLatex.replace(/\uE006/g, '\\$'), blockMath));
      return `\uE004${id}\uE005`;
    };

    const assembledChunks: string[] = [];
    for (const seg of existingSegments) {
      if (!seg) continue;

      const isBlockMath =
        (seg.startsWith('$$') && seg.endsWith('$$') && seg.length >= 4) ||
        (seg.startsWith('\\[') && seg.endsWith('\\]') && seg.length >= 4);
      const isInlineMath =
        (seg.startsWith('$') && seg.endsWith('$') && seg.length >= 2) ||
        (seg.startsWith('\\(') && seg.endsWith('\\)') && seg.length >= 4);

      if (isBlockMath || isInlineMath) {
        const inner =
          seg.startsWith('$') && !seg.startsWith('$$') ? seg.slice(1, -1).trim() : seg.slice(2, -2).trim();
        assembledChunks.push(pushRenderedMath(inner, isBlockMath || isDisplay));
        continue;
      }

      // Check if an un-delimited pure math expression was passed via children
      const segWords = seg.trim().split(/\s+/);
      const segLooksLikeProse =
        segWords.length > 3 && segWords.some((w) => /^[a-zA-Z]{4,}$/.test(w));

      if (existingSegments.length === 1 && !segLooksLikeProse && (seg.startsWith('\\') || /[=^_]/.test(seg))) {
        return finalize(renderKatexSafe(seg.replace(/\uE006/g, '\\$'), isDisplay));
      }

      // Plain prose segment: enrich physics tokens into $...$ and convert them into tokens
      const enriched = enrichProseSegmentWithLatex(seg);
      const subParts = enriched.split(MATH_DELIMITER_REGEX);

      for (const sub of subParts) {
        if (!sub) continue;
        const subBlock =
          (sub.startsWith('$$') && sub.endsWith('$$') && sub.length >= 4) ||
          (sub.startsWith('\\[') && sub.endsWith('\\]') && sub.length >= 4);
        const subInline =
          (sub.startsWith('$') && sub.endsWith('$') && sub.length >= 2) ||
          (sub.startsWith('\\(') && sub.endsWith('\\)') && sub.length >= 4);

        if (subBlock || subInline) {
          const inner =
            sub.startsWith('$') && !sub.startsWith('$$') ? sub.slice(1, -1).trim() : sub.slice(2, -2).trim();
          assembledChunks.push(pushRenderedMath(inner, subBlock || isDisplay));
        } else {
          assembledChunks.push(sub.replace(/\uE006/g, '$'));
        }
      }
    }

    const proseHtml = renderPlainProseHtml(assembledChunks.join(''));
    return finalize(proseHtml.replace(/\uE004(\d+)\uE005/g, (_, idx) => katexHtmlTokens[Number(idx)] ?? ''));
  }, [rawInput, hasMathProp, isDisplay]);

  if (!rawInput || !String(rawInput).trim()) return null;

  return (
    <span
      className={`latex-container ${isDisplay ? 'my-2 block text-center' : 'inline'} ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedContent }}
    />
  );
};

export const Latex = React.memo(LatexComponent);
