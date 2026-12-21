import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Latex } from './Latex';
import {
  Sparkles,
  AlertTriangle,
  Lightbulb,
  Copy,
  Check,
  Table2,
  BookmarkCheck,
  Sigma,
  Code2,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { copyToClipboard } from '../../utils/clipboard';

interface MathMarkdownProps {
  content: string;
  className?: string;
  isStreaming?: boolean;
}

type TableAlignment = 'left' | 'center' | 'right';
type CalloutSubtype = 'trap' | 'shortcut' | 'concept' | 'answer' | 'summary' | 'info';

type ParsedElement =
  | { type: 'header'; level: number; text: string }
  | { type: 'blockquote'; lines: string[]; subtype: CalloutSubtype; label?: string }
  | { type: 'math-block'; text: string; kind: 'equation' | 'derivation' | 'piecewise' | 'matrix' }
  | { type: 'code-block'; text: string; language?: string }
  | { type: 'bullet-list'; items: string[] }
  | { type: 'ordered-list'; items: Array<{ num: number; text: string }> }
  | { type: 'derivation-step'; level: number; text: string }
  | {
      type: 'table';
      headers: string[];
      alignments: TableAlignment[];
      rows: string[][];
      rawMarkdown: string;
    }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

const BLOCK_MATH_ENV_NAMES =
  'equation\\*?|align\\*?|aligned\\*?|gather\\*?|gathered|split|cases|dcases|rcases|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|array';

const SINGLE_LINE_ENV_REGEX = new RegExp(`^\\\\begin\\{(${BLOCK_MATH_ENV_NAMES})\\}[\\s\\S]*\\\\end\\{\\1\\}$`);
const ENV_START_REGEX = new RegExp(`^\\\\begin\\{(${BLOCK_MATH_ENV_NAMES})\\}`);

/**
 * Splits a Markdown table row on unescaped `|` delimiters ONLY when outside:
 * - inline math `$...$` or `$$...$$`
 * - inline code spans `` `...` ``
 * - `\left| ... \right|` or `\|`
 */
function parseMarkdownTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  let inMath = false;
  let inCode = false;
  let mathDelimiterLen = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const prev = i > 0 ? s[i - 1] : '';

    if (ch === '`' && !inMath && prev !== '\\') {
      inCode = !inCode;
      current += ch;
      continue;
    }

    if (ch === '$' && !inCode && prev !== '\\') {
      if (!inMath) {
        inMath = true;
        if (s[i + 1] === '$') {
          mathDelimiterLen = 2;
          current += '$$';
          i++;
        } else {
          mathDelimiterLen = 1;
          current += '$';
        }
        continue;
      } else {
        if (mathDelimiterLen === 2 && s[i + 1] === '$') {
          inMath = false;
          mathDelimiterLen = 0;
          current += '$$';
          i++;
          continue;
        }
        if (mathDelimiterLen === 1) {
          inMath = false;
          mathDelimiterLen = 0;
          current += '$';
          continue;
        }
      }
    }

    if (ch === '|' && !inMath && !inCode && prev !== '\\') {
      cells.push(current.trim());
      current = '';
      continue;
    }

    if (ch === '\\' && s[i + 1] === '|' && !inMath && !inCode) {
      current += '|';
      i++;
      continue;
    }

    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const normalized = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const parts = normalized.split('|').map((p) => p.trim());
  if (parts.length < 1) return false;
  return parts.every((p) => /^:?-{2,}:?$/.test(p));
}

function parseTableAlignments(line: string): TableAlignment[] {
  const normalized = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return normalized.split('|').map((cell) => {
    const t = cell.trim();
    const left = t.startsWith(':');
    const right = t.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function classifyMathBlock(tex: string): 'equation' | 'derivation' | 'piecewise' | 'matrix' {
  if (/\\begin\{(?:cases|dcases|rcases)\}/.test(tex)) return 'piecewise';
  if (/\\begin\{(?:pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|matrix)\}/.test(tex)) return 'matrix';
  if (/\\begin\{(?:align\*?|aligned\*?|gather\*?|gathered|split)\}/.test(tex) || /\\\\/.test(tex)) {
    return 'derivation';
  }
  return 'equation';
}

function classifyBlockquote(lines: string[]): { subtype: CalloutSubtype; label?: string } {
  const first = lines[0] || '';
  if (/\b(?:exam trap|trap|warning|danger|caution|common mistake|mistake)\b/i.test(first)) {
    return { subtype: 'trap', label: 'Exam Trap' };
  }
  if (/\b(?:shortcut|trick|pro[- ]?tip|jee tip|tip|hack)\b/i.test(first)) {
    return { subtype: 'shortcut', label: 'Pro Shortcut' };
  }
  if (/\b(?:final answer|answer)\s*:/i.test(first)) {
    return { subtype: 'answer', label: 'Final Answer' };
  }
  if (/\b(?:key concept|key insight|key takeaway|remember|golden rule|core idea)\b/i.test(first)) {
    return { subtype: 'concept', label: 'Key Concept' };
  }
  if (/\b(?:summary|recap|takeaway|in short)\b/i.test(first)) {
    return { subtype: 'summary', label: 'Summary' };
  }
  return { subtype: 'info' };
}

const MathMarkdownComponent: React.FC<MathMarkdownProps> = ({
  content,
  className = '',
  isStreaming = false,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const parsedElements = useMemo<ParsedElement[]>(() => {
    if (!content) return [];

    const lines = content.split('\n');
    const elements: ParsedElement[] = [];

    let mathMode: null | 'dollar' | 'bracket' | 'env' = null;
    let blockMathBuffer: string[] = [];
    let mathEnvEndRegex: RegExp | null = null;
    let inCodeBlock = false;
    let codeLanguage: string | undefined;
    let codeBlockBuffer: string[] = [];

    let pendingBullets: string[] = [];
    let pendingOrdered: Array<{ num: number; text: string }> = [];
    let pendingQuote: string[] = [];

    const flushListsAndQuotes = () => {
      if (pendingBullets.length > 0) {
        elements.push({ type: 'bullet-list', items: pendingBullets });
        pendingBullets = [];
      }
      if (pendingOrdered.length > 0) {
        elements.push({ type: 'ordered-list', items: pendingOrdered });
        pendingOrdered = [];
      }
      if (pendingQuote.length > 0) {
        const { subtype, label } = classifyBlockquote(pendingQuote);
        elements.push({ type: 'blockquote', lines: pendingQuote, subtype, label });
        pendingQuote = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Handle fenced code blocks ```lang ... ```
      if (trimmed.startsWith('```')) {
        if (!inCodeBlock) {
          flushListsAndQuotes();
          inCodeBlock = true;
          const lang = trimmed.slice(3).trim();
          codeLanguage = lang ? lang.toLowerCase() : undefined;
          codeBlockBuffer = [];
        } else {
          elements.push({
            type: 'code-block',
            text: codeBlockBuffer.join('\n'),
            language: codeLanguage,
          });
          inCodeBlock = false;
          codeLanguage = undefined;
          codeBlockBuffer = [];
        }
        continue;
      }

      if (inCodeBlock) {
        codeBlockBuffer.push(line);
        continue;
      }

      // Single-line $$...$$
      if (
        !mathMode &&
        trimmed.startsWith('$$') &&
        trimmed.endsWith('$$') &&
        trimmed.length >= 4 &&
        !trimmed.slice(2, -2).includes('$$')
      ) {
        flushListsAndQuotes();
        const tex = trimmed.slice(2, -2).trim();
        elements.push({ type: 'math-block', text: tex, kind: classifyMathBlock(tex) });
        continue;
      }

      // Single-line \[...\]
      if (!mathMode && trimmed.startsWith('\\[') && trimmed.endsWith('\\]') && trimmed.length >= 4) {
        flushListsAndQuotes();
        const tex = trimmed.slice(2, -2).trim();
        elements.push({ type: 'math-block', text: tex, kind: classifyMathBlock(tex) });
        continue;
      }

      // Single-line \begin{...}...\end{...}
      if (!mathMode && SINGLE_LINE_ENV_REGEX.test(trimmed)) {
        flushListsAndQuotes();
        elements.push({ type: 'math-block', text: trimmed, kind: classifyMathBlock(trimmed) });
        continue;
      }

      // Multi-line $$ start
      if (!mathMode && trimmed.startsWith('$$')) {
        flushListsAndQuotes();
        mathMode = 'dollar';
        blockMathBuffer = [trimmed.slice(2)];
        continue;
      }

      // Multi-line \[ start
      if (!mathMode && trimmed.startsWith('\\[')) {
        flushListsAndQuotes();
        mathMode = 'bracket';
        blockMathBuffer = [trimmed.slice(2)];
        continue;
      }

      // Multi-line \begin{...} start
      const envStartMatch = !mathMode ? trimmed.match(ENV_START_REGEX) : null;
      if (envStartMatch) {
        flushListsAndQuotes();
        mathMode = 'env';
        const envName = envStartMatch[1].replace(/\*/g, '\\*');
        mathEnvEndRegex = new RegExp(`\\\\end\\{${envName}\\}$`);
        blockMathBuffer = [trimmed];
        continue;
      }

      if (mathMode) {
        if (mathMode === 'dollar' && trimmed.endsWith('$$')) {
          blockMathBuffer.push(trimmed.slice(0, -2));
          const tex = blockMathBuffer.join('\n').trim();
          elements.push({ type: 'math-block', text: tex, kind: classifyMathBlock(tex) });
          mathMode = null;
          blockMathBuffer = [];
        } else if (mathMode === 'bracket' && trimmed.endsWith('\\]')) {
          blockMathBuffer.push(trimmed.slice(0, -2));
          const tex = blockMathBuffer.join('\n').trim();
          elements.push({ type: 'math-block', text: tex, kind: classifyMathBlock(tex) });
          mathMode = null;
          blockMathBuffer = [];
        } else if (mathMode === 'env' && mathEnvEndRegex && mathEnvEndRegex.test(trimmed)) {
          blockMathBuffer.push(line);
          const tex = blockMathBuffer.join('\n').trim();
          elements.push({ type: 'math-block', text: tex, kind: classifyMathBlock(tex) });
          mathMode = null;
          mathEnvEndRegex = null;
          blockMathBuffer = [];
        } else {
          blockMathBuffer.push(line);
        }
        continue;
      }

      if (!trimmed) {
        flushListsAndQuotes();
        continue;
      }

      // Horizontal rule
      if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
        flushListsAndQuotes();
        elements.push({ type: 'hr' });
        continue;
      }

      // Multi-line Blockquote Grouping
      if (trimmed.startsWith('>')) {
        if (pendingBullets.length > 0 || pendingOrdered.length > 0) {
          flushListsAndQuotes();
        }
        pendingQuote.push(trimmed.replace(/^>\s?/, ''));
        continue;
      }

      // Flush open quote if line doesn't continue with >
      if (pendingQuote.length > 0) {
        const { subtype, label } = classifyBlockquote(pendingQuote);
        elements.push({ type: 'blockquote', lines: pendingQuote, subtype, label });
        pendingQuote = [];
      }

      // Markdown Tables (header line with | followed by separator |:---|---:|)
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
        flushListsAndQuotes();
        const headerRaw = lines[i];
        const sepRaw = lines[i + 1];
        const headers = parseMarkdownTableRow(headerRaw);
        const alignments = parseTableAlignments(sepRaw);
        const rows: string[][] = [];
        const rawLines = [headerRaw, sepRaw];
        i += 2;
        while (
          i < lines.length &&
          lines[i].trim().includes('|') &&
          !lines[i].trim().startsWith('```') &&
          !lines[i].trim().startsWith('>')
        ) {
          rawLines.push(lines[i]);
          rows.push(parseMarkdownTableRow(lines[i]));
          i++;
        }
        i--;
        elements.push({
          type: 'table',
          headers,
          alignments,
          rows,
          rawMarkdown: rawLines.join('\n'),
        });
        continue;
      }

      // Explicit "Step N:" derivation headers
      const stepMatch = trimmed.match(/^(?:###+\s*)?(?:\*\*)?Step\s*(\d+)\s*[:.)–-]\s*(?:\*\*)?\s*(.*)/i);
      if (stepMatch) {
        flushListsAndQuotes();
        elements.push({
          type: 'derivation-step',
          level: parseInt(stepMatch[1] || '1', 10),
          text: (stepMatch[2] || '').replace(/\*\*$/, '').trim() || trimmed.replace(/^#+\s*/, ''),
        });
        continue;
      }

      // Headers (#, ##, ###, ####)
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)/);
      if (headingMatch) {
        flushListsAndQuotes();
        elements.push({
          type: 'header',
          level: headingMatch[1].length,
          text: headingMatch[2].trim(),
        });
        continue;
      }

      // Bullet list items (- or * or •)
      if (/^[-*•]\s+/.test(trimmed)) {
        if (pendingOrdered.length > 0) {
          elements.push({ type: 'ordered-list', items: pendingOrdered });
          pendingOrdered = [];
        }
        pendingBullets.push(trimmed.replace(/^[-*•]\s+/, ''));
        continue;
      }

      // Numbered list items (1., 2., 3.)
      const orderedMatch = trimmed.match(/^(\d+)[.)]\s+(.*)/);
      if (orderedMatch) {
        if (pendingBullets.length > 0) {
          elements.push({ type: 'bullet-list', items: pendingBullets });
          pendingBullets = [];
        }
        pendingOrdered.push({
          num: parseInt(orderedMatch[1], 10),
          text: orderedMatch[2],
        });
        continue;
      }

      // Regular paragraph
      flushListsAndQuotes();
      elements.push({ type: 'paragraph', text: line });
    }

    flushListsAndQuotes();

    // Flush unclosed streaming block math / code block smoothly
    if (mathMode && blockMathBuffer.length > 0) {
      const residual = blockMathBuffer.join('\n').trim();
      if (residual) {
        elements.push({
          type: 'math-block',
          text: residual,
          kind: classifyMathBlock(residual),
        });
      }
    }
    if (inCodeBlock && codeBlockBuffer.length > 0) {
      elements.push({
        type: 'code-block',
        text: codeBlockBuffer.join('\n'),
        language: codeLanguage,
      });
    }

    return elements;
  }, [content]);

  const renderInline = (text: string) => <Latex className="inline">{text}</Latex>;

  const mathKindMeta = {
    equation: { label: 'Formula', icon: Sigma },
    derivation: { label: 'Derivation', icon: Sigma },
    piecewise: { label: 'Cases', icon: Sigma },
    matrix: { label: 'Matrix', icon: Sigma },
  } as const;

  const getAlignmentClass = (align: TableAlignment | undefined): string => {
    if (align === 'center') return 'text-center';
    if (align === 'right') return 'text-right';
    return 'text-left';
  };

  return (
    <div className={`nemo-md space-y-2.5 leading-relaxed font-sans ${className}`}>
      {parsedElements.map((el, idx) => {
        switch (el.type) {
          case 'header': {
            if (el.level === 1) {
              return (
                <h2 key={idx} className="nemo-md-h1">
                  {renderInline(el.text)}
                </h2>
              );
            }
            if (el.level === 2) {
              return (
                <h3 key={idx} className="nemo-md-h2">
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--nemo-accent-hover)' }}
                  />
                  <span>{renderInline(el.text)}</span>
                </h3>
              );
            }
            if (el.level === 3) {
              return (
                <h4 key={idx} className="nemo-md-h3">
                  <span
                    aria-hidden="true"
                    className="w-1 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--nemo-accent)' }}
                  />
                  <span>{renderInline(el.text)}</span>
                </h4>
              );
            }
            return (
              <h5 key={idx} className="nemo-md-h4">
                {renderInline(el.text)}
              </h5>
            );
          }

          case 'derivation-step':
            return (
              <div key={idx} className="nemo-step-row">
                <span className="nemo-step-badge">{el.level}</span>
                <span className="font-semibold text-white min-w-0 flex-1">
                  {renderInline(el.text)}
                </span>
              </div>
            );

          case 'math-block': {
            const meta = mathKindMeta[el.kind];
            const MathIcon = meta.icon;
            const copyId = `math-${idx}`;
            return (
              <div key={idx} className="nemo-math-card group">
                <div className="nemo-math-card-bar">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    <MathIcon className="w-3 h-3" style={{ color: 'var(--nemo-accent-hover)' }} />
                    <span>{meta.label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(el.text, copyId)}
                    className="nemo-card-copy-btn"
                    title="Copy LaTeX formula"
                    aria-label="Copy LaTeX formula"
                  >
                    {copiedKey === copyId ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>LaTeX</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="nemo-math-card-body nemo-scroll">
                  <Latex math={el.text} displayMode className="text-slate-100" />
                </div>
              </div>
            );
          }

          case 'code-block': {
            const copyId = `code-${idx}`;
            return (
              <div key={idx} className="nemo-code-card group">
                <div className="nemo-math-card-bar">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    <Code2 className="w-3 h-3" style={{ color: 'var(--nemo-accent-hover)' }} />
                    <span>{el.language || 'snippet'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(el.text, copyId)}
                    className="nemo-card-copy-btn"
                    title="Copy snippet"
                    aria-label="Copy snippet"
                  >
                    {copiedKey === copyId ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="nemo-code-pre nemo-scroll">{el.text}</pre>
              </div>
            );
          }

          case 'table': {
            const copyId = `table-${idx}`;
            return (
              <div key={idx} className="nemo-table-wrap group">
                <div className="nemo-table-bar">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    <Table2 className="w-3 h-3" style={{ color: 'var(--nemo-accent-hover)' }} />
                    <span>
                      Table · {el.rows.length} {el.rows.length === 1 ? 'row' : 'rows'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(el.rawMarkdown, copyId)}
                    className="nemo-card-copy-btn"
                    title="Copy table as Markdown"
                    aria-label="Copy table as Markdown"
                  >
                    {copiedKey === copyId ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="nemo-table-scroll nemo-scroll">
                  <table className="nemo-table">
                    <thead>
                      <tr>
                        {el.headers.map((h, hIdx) => (
                          <th key={hIdx} className={getAlignmentClass(el.alignments[hIdx])}>
                            {renderInline(h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {el.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {el.headers.map((_, cIdx) => (
                            <td key={cIdx} className={getAlignmentClass(el.alignments[cIdx])}>
                              {renderInline(row[cIdx] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          }

          case 'hr':
            return <hr key={idx} className="nemo-md-hr" />;

          case 'blockquote': {
            const Icon =
              el.subtype === 'trap'
                ? AlertTriangle
                : el.subtype === 'shortcut'
                ? Lightbulb
                : el.subtype === 'answer'
                ? CheckCircle2
                : el.subtype === 'concept'
                ? Sparkles
                : el.subtype === 'summary'
                ? BookmarkCheck
                : Info;

            return (
              <div key={idx} className={`nemo-callout nemo-callout-${el.subtype}`}>
                <Icon className="nemo-callout-icon w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  {el.lines.map((qLine, qIdx) => (
                    <p key={qIdx} className="!m-0 leading-relaxed">
                      {renderInline(qLine)}
                    </p>
                  ))}
                </div>
              </div>
            );
          }

          case 'bullet-list':
            return (
              <ul key={idx} className="nemo-md-ul">
                {el.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="nemo-md-li">
                    <span aria-hidden="true" className="nemo-md-bullet" />
                    <div className="flex-1 min-w-0 leading-relaxed">{renderInline(item)}</div>
                  </li>
                ))}
              </ul>
            );

          case 'ordered-list':
            return (
              <ol key={idx} className="nemo-md-ol">
                {el.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="nemo-md-li">
                    <span className="nemo-step-badge nemo-step-badge-sm">{item.num}</span>
                    <div className="flex-1 min-w-0 leading-relaxed">{renderInline(item.text)}</div>
                  </li>
                ))}
              </ol>
            );

          case 'paragraph':
          default:
            return (
              <p key={idx} className="leading-relaxed">
                {renderInline(el.text)}
              </p>
            );
        }
      })}
      {isStreaming && (
        <span aria-hidden="true" className="nemo-stream-cursor" />
      )}
    </div>
  );
};

export const MathMarkdown = React.memo(MathMarkdownComponent);
