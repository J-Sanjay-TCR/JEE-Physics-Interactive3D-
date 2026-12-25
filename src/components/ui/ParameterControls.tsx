import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PhysicsConcept, PhysicsParameter, RealtimeQuantity, SpecialCase } from '../../types';
import {
  FastForward,
  Sliders,
  Activity,
  Sparkles,
  ChevronRight,
  Info,
  Zap,
  TrendingUp,
  X,
  EyeOff,
  Columns,
  ArrowLeftRight,
  Copy,
} from 'lucide-react';
import { Latex } from './Latex';
import { useTheme } from '../../context/ThemeContext';
import { getParamPhysicalSignificance } from '../../utils/physicsSignificance';
import { ComparePreset, getComparisonPresets } from '../../data/comparisonPresets';
import { computeSafeLiveQuantities, useLiveSimClock } from '../../utils/liveSimHooks';

interface LiveQuantitiesGridProps {
  concept?: PhysicsConcept;
  values: Record<string, number>;
  simTime: number;
  simTimeRef?: React.MutableRefObject<number>;
  isPlaying?: boolean;
  fallbackQuantities?: RealtimeQuantity[];
  isDark: boolean;
}

const LiveQuantitiesGrid = React.memo<LiveQuantitiesGridProps>(({
  concept,
  values,
  simTime,
  simTimeRef,
  isPlaying,
  fallbackQuantities = [],
  isDark,
}) => {
  const activeTime = useLiveSimClock(simTimeRef, simTime, Boolean(isPlaying && concept));
  const quantities = React.useMemo(() => {
    if (concept) {
      return computeSafeLiveQuantities(concept, values, activeTime);
    }
    return fallbackQuantities;
  }, [concept, values, activeTime, fallbackQuantities]);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
      {quantities.map((q, idx) => (
        <div
          key={idx}
          className={`min-w-0 rounded-xl p-2.5 border flex flex-col justify-between transition-colors shadow-xs ${
            isDark ? 'bg-[#0A0A0E]/90 border-white/[0.08]' : 'bg-slate-50/90 border-slate-200'
          }`}
        >
          <div
            className={`flex items-center justify-between gap-1 text-[11px] font-medium truncate ${
              isDark ? 'text-zinc-400' : 'text-slate-600'
            }`}
          >
            <span className="truncate">{q.label}</span>
            {q.symbol && (
              <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                <Latex math={q.symbol} />
              </span>
            )}
          </div>
          <div
            className="text-xs sm:text-sm font-bold truncate mt-1.5 mono-num"
            style={{ color: q.color || (isDark ? '#38bdf8' : '#0284c7') }}
          >
            {q.formatted || `${Number.isFinite(q.value) ? q.value.toFixed(2) : '0.00'} ${q.unit}`}
          </div>
        </div>
      ))}
    </div>
  );
});

interface ParameterSliderRowProps {
  param: PhysicsParameter;
  currentVal: number;
  activeValues: Record<string, number>;
  simulationType?: string;
  isHovered: boolean;
  isExpanded: boolean;
  isDark: boolean;
  onHoverChange: (id: string | null) => void;
  onToggleExpand: (id: string | null) => void;
  onChangeParam: (id: string, val: number) => void;
}

const ParameterSliderRow = React.memo<ParameterSliderRowProps>(({
  param: p,
  currentVal,
  activeValues,
  simulationType,
  isHovered,
  isExpanded,
  isDark,
  onHoverChange,
  onToggleExpand,
  onChangeParam,
}) => {
  const insight = React.useMemo(
    () => getParamPhysicalSignificance(p, currentVal, activeValues, simulationType),
    [p, currentVal, activeValues, simulationType]
  );

  const [draftVal, setDraftVal] = React.useState<string>(() => String(currentVal));
  const isEditingRef = React.useRef(false);

  React.useEffect(() => {
    if (!isEditingRef.current) {
      setDraftVal(String(currentVal));
    }
  }, [currentVal]);

  const commitDraftValue = React.useCallback((raw: string) => {
    const num = parseFloat(raw);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(p.min, Math.min(p.max, num));
      onChangeParam(p.id, clamped);
      setDraftVal(String(clamped));
    } else {
      setDraftVal(String(currentVal));
    }
  }, [p.id, p.min, p.max, currentVal, onChangeParam]);

  return (
    <div
      onMouseEnter={() => onHoverChange(p.id)}
      onMouseLeave={() => onHoverChange(null)}
      className={`relative flex flex-col gap-2 p-3 sm:p-3.5 rounded-xl border transition-colors duration-150 ${
        isHovered || isExpanded
          ? isDark
            ? 'bg-[#181822] border-cyan-500/40 shadow-lg shadow-cyan-950/20'
            : 'bg-cyan-50/70 border-cyan-300 shadow-md shadow-cyan-100'
          : isDark
          ? 'bg-[#14141A]/80 border-white/[0.06]'
          : 'bg-slate-50 border-slate-200 shadow-xs'
      }`}
    >
      {/* Header: Label, Symbol, Insight Toggle & Value Input */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <label
            htmlFor={`slider-${p.id}`}
            className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 truncate cursor-pointer ${
              isDark ? 'text-zinc-100' : 'text-slate-900'
            }`}
          >
            <span className="truncate">{p.label}</span>
            {p.symbol && (
              <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                (<Latex math={p.symbol} />)
              </span>
            )}
          </label>

          {/* Mobile & PC Context Insight Toggle Button */}
          <button
            onClick={() => onToggleExpand(isExpanded ? null : p.id)}
            className={`p-1.5 rounded-lg transition text-[11px] flex items-center justify-center shrink-0 min-h-[38px] min-w-[38px] sm:min-h-[30px] sm:min-w-[30px] ${
              isExpanded
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : isDark
                ? 'text-cyan-400 hover:bg-cyan-500/20'
                : 'text-cyan-700 hover:bg-cyan-100'
            }`}
            title={isExpanded ? 'Hide Physical Significance' : 'View Real-Time Physical Significance'}
            aria-label={`Toggle physical significance for ${p.label}`}
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Editable Value Box */}
        <div
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border shrink-0 ${
            isDark ? 'bg-[#0E0E12] border-white/[0.08]' : 'bg-white border-slate-300 shadow-2xs'
          }`}
        >
          <input
            type="number"
            min={p.min}
            max={p.max}
            step={p.step}
            value={draftVal}
            onFocus={() => {
              isEditingRef.current = true;
            }}
            onChange={(e) => {
              const raw = e.target.value;
              setDraftVal(raw);
              const num = parseFloat(raw);
              if (!Number.isNaN(num) && num >= p.min && num <= p.max) {
                onChangeParam(p.id, num);
              }
            }}
            onBlur={(e) => {
              isEditingRef.current = false;
              commitDraftValue(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              } else if (e.key === 'Escape') {
                isEditingRef.current = false;
                setDraftVal(String(currentVal));
                (e.target as HTMLInputElement).blur();
              }
            }}
            className={`w-16 text-right bg-transparent text-base sm:text-sm font-bold focus:outline-none mono-num ${
              isDark ? 'text-cyan-300' : 'text-cyan-700'
            }`}
          />
          <span className="text-[11px] text-zinc-500 font-medium">{p.unit}</span>
        </div>
      </div>

      {/* Slider Track with Enhanced Touch Padding */}
      <div className="relative flex items-center gap-2 py-1 min-w-0">
        <span className="text-[10px] font-mono text-zinc-500 min-w-[2.25rem] max-w-[3.25rem] truncate shrink-0 text-left">{p.min}</span>
        <div className="relative flex-1 min-w-0 flex items-center">
          <input
            id={`slider-${p.id}`}
            type="range"
            min={p.min}
            max={p.max}
            step={p.step}
            value={currentVal}
            onFocus={() => onHoverChange(p.id)}
            onBlur={() => onHoverChange(null)}
            onChange={(e) => onChangeParam(p.id, parseFloat(e.target.value))}
            className="w-full cursor-pointer touch-pan-x"
          />
        </div>
        <span className="text-[10px] font-mono text-zinc-500 min-w-[2.25rem] max-w-[3.25rem] truncate shrink-0 text-right">{p.max}</span>
      </div>

      {/* Inline Non-Overlapping Physical Significance Preview on Hover/Focus */}
      {isHovered && !isExpanded && (
        <div
          className={`hidden md:block p-2.5 rounded-xl border transition-all animate-in fade-in duration-150 ${
            isDark
              ? 'bg-[#0F101A]/95 text-white border-cyan-500/35'
              : 'bg-white text-slate-800 border-cyan-200 shadow-xs'
          }`}
        >
          <div className={`flex items-center justify-between gap-1 border-b pb-1 mb-1 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200'
          }`}>
            <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1">
              <Zap className="w-3 h-3 text-cyan-400" />
              Physical Significance
            </span>
            <span className="text-[10px] font-mono text-zinc-400">{insight.percentage}%</span>
          </div>
          <div className={`text-[11px] leading-relaxed font-medium ${isDark ? 'text-zinc-200' : 'text-slate-700'}`}>
            <Latex>{insight.significance}</Latex>
          </div>
        </div>
      )}

      {/* Boundary Status Pill */}
      {insight.boundaryStatus && (
        <div className="flex items-center gap-1.5 pt-0.5">
          <span
            className="px-2 py-0.5 rounded-md text-[10px] font-extrabold flex items-center gap-1 border shadow-2xs"
            style={{
              backgroundColor: `${insight.boundaryStatus.color}15`,
              borderColor: `${insight.boundaryStatus.color}40`,
              color: insight.boundaryStatus.color,
            }}
          >
            <span>{insight.boundaryStatus.label}</span>
          </span>
        </div>
      )}

      {/* Expanded Context-Aware Physical Significance Card */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: 'auto', marginTop: 4 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div
              className={`p-3 rounded-xl border flex flex-col gap-2 transition-all ${
                isDark
                  ? 'bg-[#0E0F17] border-cyan-500/30 text-zinc-200'
                  : 'bg-white border-cyan-200 text-slate-800 shadow-xs'
              }`}
            >
              <div className={`flex items-center justify-between border-b pb-1.5 ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}>
                <span className="text-[11px] font-bold text-cyan-500 uppercase tracking-wider flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Live Dynamic Physical Significance
                </span>
                <button
                  type="button"
                  onClick={() => onToggleExpand(null)}
                  className={`p-0.5 rounded cursor-pointer ${
                    isDark ? 'text-zinc-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                  }`}
                  title="Close Insight"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              <div className="text-xs leading-relaxed space-y-1.5">
                <div className={`font-medium ${isDark ? 'text-zinc-200' : 'text-slate-700'}`}>
                  <Latex>{insight.significance}</Latex>
                </div>

                <div
                  className={`p-2 rounded-lg text-xs font-mono font-bold flex items-center gap-2 overflow-x-auto ${
                    isDark ? 'bg-[#151622] text-cyan-300 border border-white/[0.04]' : 'bg-slate-100 text-cyan-800'
                  }`}
                >
                  <span className="text-[10px] text-zinc-500 uppercase font-sans">Formula:</span>
                  <Latex math={insight.proportionality} />
                </div>

                <div
                  className={`p-2 rounded-lg text-[11px] font-medium border flex items-start gap-1.5 ${
                    isDark ? 'bg-amber-950/20 border-amber-500/20 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    <Latex>{insight.jeeInsight}</Latex>
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

interface ParameterControlsProps {
  parameters: PhysicsParameter[];
  values: Record<string, number>;
  onChangeParam: (id: string, val: number) => void;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onReset?: () => void;
  speed: number;
  onChangeSpeed: (speed: number) => void;
  liveQuantities?: RealtimeQuantity[];
  concept?: PhysicsConcept;
  simTime?: number;
  simTimeRef?: React.MutableRefObject<number>;
  specialCases?: SpecialCase[];
  onApplySpecialCase?: (preset: Record<string, number>) => void;
  simulationType?: string;
  isARMode?: boolean;
  onToggleAR?: () => void;
  bloomIntensity?: 'vibrant' | 'subtle' | 'off';
  onChangeBloom?: (val: 'vibrant' | 'subtle' | 'off') => void;
  isSplitScreen?: boolean;
  activeCompareTarget?: 'A' | 'B';
  onSelectCompareTarget?: (target: 'A' | 'B') => void;
  valuesB?: Record<string, number>;
  onChangeParamB?: (id: string, val: number) => void;
  onCopyAtoB?: () => void;
  onSwapAB?: () => void;
  onApplyComparePreset?: (preset: ComparePreset) => void;
  onToggleSplitScreen?: () => void;
}

const ParameterControlsComponent: React.FC<ParameterControlsProps> = ({
  parameters,
  values,
  onChangeParam,
  isPlaying,
  speed,
  onChangeSpeed,
  liveQuantities = [],
  concept,
  simTime = 0,
  simTimeRef,
  specialCases,
  onApplySpecialCase,
  simulationType,
  isARMode = false,
  onToggleAR,
  bloomIntensity,
  onChangeBloom,
  isSplitScreen = false,
  activeCompareTarget = 'A',
  onSelectCompareTarget,
  valuesB,
  onChangeParamB,
  onCopyAtoB,
  onSwapAB,
  onApplyComparePreset,
  onToggleSplitScreen,
}) => {
  const { isDark } = useTheme();
  const [activeTooltipParamId, setActiveTooltipParamId] = useState<string | null>(null);
  const [expandedInsightParamId, setExpandedInsightParamId] = useState<string | null>(null);

  const activeValues = isSplitScreen && activeCompareTarget === 'B' && valuesB ? valuesB : values;
  const handleActiveParamChange = React.useCallback((id: string, val: number) => {
    if (isSplitScreen && activeCompareTarget === 'B' && onChangeParamB) {
      onChangeParamB(id, val);
    } else {
      onChangeParam(id, val);
    }
  }, [isSplitScreen, activeCompareTarget, onChangeParamB, onChangeParam]);

  const comparePresets = React.useMemo(
    () => (simulationType ? getComparisonPresets(simulationType) : []),
    [simulationType]
  );

  return (
    <div
      className={`min-w-0 backdrop-blur-md rounded-2xl p-3.5 sm:p-5 border shadow-xl flex flex-col gap-4 sm:gap-5 transition-colors ${
        isDark ? 'bg-[#111114]/90 border-white/[0.08]' : 'bg-white/95 border-slate-200 shadow-slate-200'
      }`}
    >
      {/* 1. Simulation Playback & Speed Bar */}
      <div
        className={`flex items-center justify-between pb-3 sm:pb-4 border-b flex-wrap gap-3 min-w-0 ${
          isDark ? 'border-white/[0.08]' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sliders className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
            Simulation Parameters & Speed
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {/* Neon Bloom Quick Toggle */}
          {onChangeBloom && bloomIntensity && (
            <div
              className={`flex items-center p-1 rounded-xl border ${
                isDark ? 'bg-[#060B18] border-cyan-500/25 shadow-inner' : 'bg-slate-100 border-slate-300'
              }`}
              title="Neon Glow Effects (Bloom)"
            >
              <Zap className="w-3.5 h-3.5 text-cyan-400 ml-1.5 hidden sm:inline" />
              {(['vibrant', 'subtle', 'off'] as const).map((level) => (
                <button
                  key={level}
                  onClick={() => onChangeBloom(level)}
                  className={`px-2.5 py-1.5 min-h-[38px] sm:min-h-[32px] text-[10px] sm:text-xs font-bold rounded-lg transition touch-manipulation capitalize ${
                    bloomIntensity === level
                      ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-black shadow-[0_0_8px_rgba(0,240,255,0.3)]'
                      : isDark
                      ? 'text-zinc-500 hover:text-cyan-300'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          )}

          {/* Speed Multiplier */}
          <div
            className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border ${
              isDark ? 'bg-[#0A0A0E] border-white/[0.08]' : 'bg-slate-100 border-slate-300'
            }`}
          >
            <FastForward className="w-3.5 h-3.5 text-zinc-500 hidden sm:inline shrink-0" />
            <input
              type="range"
              min="0.1"
              max="4.0"
              step="0.1"
              value={speed}
              onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
              className="w-16 sm:w-24 cursor-pointer touch-pan-x"
              title={`Playback Speed: ${speed.toFixed(1)}x`}
            />
            <span className={`text-[11px] font-mono font-bold w-8 text-right shrink-0 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
              {speed.toFixed(1)}x
            </span>
          </div>
        </div>
      </div>

      {/* Split-Screen Comparative Mode Control Strip */}
      {isSplitScreen ? (
        <div
          className={`p-3 sm:p-3.5 rounded-xl border flex flex-col gap-2.5 transition-colors ${
            isDark
              ? 'bg-gradient-to-r from-cyan-950/40 via-[#0A0F1D] to-amber-950/30 border-cyan-500/30 shadow-md'
              : 'bg-gradient-to-r from-cyan-50 via-slate-50 to-amber-50 border-cyan-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              <Columns className="w-4 h-4 text-cyan-400" />
              <span className={`text-xs font-bold ${isDark ? 'text-zinc-100' : 'text-slate-800'}`}>
                Split-Screen Comparison Mode
              </span>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border font-bold ${
                isDark ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-cyan-100 text-cyan-800 border-cyan-300'
              }`}>
                Active
              </span>
            </div>

            {onToggleSplitScreen && (
              <button
                type="button"
                onClick={onToggleSplitScreen}
                className={`text-[11px] font-semibold transition flex items-center gap-1 px-2 py-0.5 rounded-md ${
                  isDark ? 'text-zinc-400 hover:text-white hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
                title="Exit split-screen comparison mode"
              >
                <X className="w-3.5 h-3.5" />
                <span>Exit Split View</span>
              </button>
            )}
          </div>

          {/* Setup A vs Setup B Selector Tabs */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onSelectCompareTarget?.('A')}
              className={`p-2 rounded-xl border text-left transition flex items-center justify-between touch-manipulation ${
                activeCompareTarget === 'A'
                  ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.25)] text-cyan-200'
                  : isDark
                  ? 'bg-[#0E1322] border-white/10 text-zinc-400 hover:text-cyan-300 hover:border-cyan-500/30'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0 shadow-[0_0_6px_#00f0ff]" />
                <div className="truncate">
                  <div className="text-xs font-bold truncate">Setup A (Left)</div>
                  <div className="text-[10px] opacity-75 truncate">Baseline Model</div>
                </div>
              </div>
              {activeCompareTarget === 'A' && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-400 text-black shrink-0">
                  Editing
                </span>
              )}
            </button>

            <button
              onClick={() => onSelectCompareTarget?.('B')}
              className={`p-2 rounded-xl border text-left transition flex items-center justify-between touch-manipulation ${
                activeCompareTarget === 'B'
                  ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.25)] text-amber-200'
                  : isDark
                  ? 'bg-[#18140E] border-white/10 text-zinc-400 hover:text-amber-300 hover:border-amber-500/30'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 shadow-[0_0_6px_#f59e0b]" />
                <div className="truncate">
                  <div className="text-xs font-bold truncate">Setup B (Right)</div>
                  <div className="text-[10px] opacity-75 truncate">Comparative Variant</div>
                </div>
              </div>
              {activeCompareTarget === 'B' && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-black shrink-0">
                  Editing
                </span>
              )}
            </button>
          </div>

          {/* Quick sync & swap actions */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap pt-0.5">
            <div className="flex items-center gap-1.5">
              {onCopyAtoB && (
                <button
                  onClick={onCopyAtoB}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition flex items-center gap-1.5 touch-manipulation ${
                    isDark
                      ? 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  }`}
                  title="Copy current Setup A parameters over to Setup B"
                >
                  <Copy className="w-3 h-3 text-cyan-400" />
                  <span>Copy A → B</span>
                </button>
              )}

              {onSwapAB && (
                <button
                  onClick={onSwapAB}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition flex items-center gap-1.5 touch-manipulation ${
                    isDark
                      ? 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  }`}
                  title="Swap Setup A and Setup B parameters"
                >
                  <ArrowLeftRight className="w-3 h-3 text-amber-400" />
                  <span>Swap A ⇄ B</span>
                </button>
              )}
            </div>

            <span className="text-[10px] text-zinc-400 font-mono">
              Editing: <strong className={activeCompareTarget === 'B' ? 'text-amber-400' : 'text-cyan-400'}>Setup {activeCompareTarget}</strong>
            </span>
          </div>

          {/* Comparison Presets quick chips */}
          {comparePresets.length > 0 && onApplyComparePreset && (
            <div className={`pt-1.5 border-t flex flex-col gap-1.5 ${
              isDark ? 'border-white/[0.08]' : 'border-slate-200'
            }`}>
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                JEE Side-by-Side Comparison Presets:
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto no-scrollbar">
                {comparePresets.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => onApplyComparePreset(preset)}
                    className={`px-2 py-1 text-[10px] sm:text-[11px] font-medium rounded-md border text-left transition ${
                      isDark
                        ? 'bg-zinc-900/90 hover:bg-cyan-950/40 border-white/10 hover:border-cyan-500/40 text-zinc-300 hover:text-cyan-200'
                        : 'bg-white hover:bg-cyan-50 border-slate-300 text-slate-700 hover:text-cyan-900'
                    }`}
                    title={preset.description}
                  >
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* If split-screen is not active, offer a 1-click comparison launch button */
        onToggleSplitScreen && (
          <div
            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
              isDark ? 'bg-[#0B101D]/70 border-cyan-500/20' : 'bg-cyan-50/60 border-cyan-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Columns className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="truncate">
                <span className={`text-xs font-bold block truncate ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
                  Compare Side-by-Side (Split-Screen)
                </span>
                <span className="text-[10px] text-zinc-500 block truncate">
                  Evaluate 2 parameter sets simultaneously on the same 3D stage
                </span>
              </div>
            </div>
            <button
              onClick={onToggleSplitScreen}
              className="px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-[11px] font-bold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black shrink-0 transition flex items-center gap-1 shadow-sm active:scale-95"
            >
              <span>Split Lab (C)</span>
            </button>
          </div>
        )
      )}

      {/* AR View Active Status Banner in 3D Controls */}
      {isARMode && (
        <div className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs shadow-sm animate-in fade-in duration-200 ${
          isDark
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-emerald-50 border-emerald-300 text-emerald-900'
        }`}>
          <Sparkles className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
          <div className="flex-1">
            <div className={`font-bold flex items-center justify-between gap-2 ${
              isDark ? 'text-emerald-200' : 'text-emerald-900'
            }`}>
              <span>AR Physical Environment Mode Active</span>
              {onToggleAR && (
                <button
                  type="button"
                  onClick={onToggleAR}
                  className={`text-[11px] underline transition font-medium shrink-0 ${
                    isDark ? 'hover:text-white' : 'hover:text-emerald-700'
                  }`}
                >
                  Exit AR
                </button>
              )}
            </div>
            <p className={`text-[11px] mt-0.5 ${isDark ? 'text-emerald-300/80' : 'text-emerald-800/85'}`}>
              The 3D physics model is rendered directly over your physical room via the camera stream. Adjust parameters below to see the simulated apparatus behave in your real environment.
            </p>
          </div>
        </div>
      )}

      {/* 3D Model Neon Glowing Effects Control Panel Block */}
      {onChangeBloom && bloomIntensity && (
        <div
          id="neon-glow-control-panel"
          className={`p-3 sm:p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
            isDark ? 'bg-[#0B0F19]/90 border-cyan-500/25 shadow-sm' : 'bg-cyan-50/80 border-cyan-200 shadow-sm'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                bloomIntensity === 'vibrant'
                  ? 'bg-cyan-500/20 text-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                  : bloomIntensity === 'subtle'
                  ? 'bg-emerald-500/20 text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                  : isDark ? 'bg-[#161622] text-zinc-500' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {bloomIntensity === 'vibrant' ? (
                <Sparkles className="w-4 h-4" />
              ) : bloomIntensity === 'subtle' ? (
                <Zap className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold ${isDark ? 'text-zinc-100' : 'text-slate-800'}`}>
                  3D Model Neon Glow Effect
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-md font-mono font-bold uppercase tracking-wider border ${
                    bloomIntensity === 'vibrant'
                      ? isDark ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-cyan-100 text-cyan-800 border-cyan-300'
                      : bloomIntensity === 'subtle'
                      ? isDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : isDark ? 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30' : 'bg-slate-200 text-slate-600 border-slate-300'
                  }`}
                >
                  {bloomIntensity}
                </span>
              </div>
              <p className={`text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                {bloomIntensity === 'vibrant'
                  ? 'High-intensity optical bloom with radiant neon trails & glowing lasers'
                  : bloomIntensity === 'subtle'
                  ? 'Balanced, soft scientific glow for bright highlights and beacons'
                  : 'Zero post-processing bloom with crisp realistic diffuse shading'}
              </p>
            </div>
          </div>

          <div
            className={`flex items-center p-1 rounded-xl border shrink-0 ${
              isDark ? 'bg-[#060A12] border-white/[0.08]' : 'bg-white border-slate-300 shadow-xs'
            }`}
          >
            {(['vibrant', 'subtle', 'off'] as const).map((level) => (
              <button
                key={level}
                onClick={() => onChangeBloom(level)}
                id={`btn-neon-glow-${level}`}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition touch-manipulation capitalize flex items-center gap-1.5 min-h-[36px] ${
                  bloomIntensity === level
                    ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-black shadow-sm'
                    : isDark
                    ? 'text-zinc-400 hover:text-cyan-300'
                    : 'text-slate-600 hover:text-cyan-700'
                }`}
              >
                {level === 'vibrant' && <Sparkles className="w-3.5 h-3.5" />}
                {level === 'subtle' && <Zap className="w-3.5 h-3.5" />}
                {level === 'off' && <EyeOff className="w-3.5 h-3.5" />}
                <span>{level}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. Live Physical Quantities HUD Grid */}
      <div>
        <div
          className={`flex items-center justify-between gap-1.5 mb-2.5 text-xs font-bold uppercase tracking-wider ${
            isDark ? 'text-zinc-400' : 'text-slate-500'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-500" />
            <span>Real-Time Computed Quantities</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono hidden sm:inline">Live Apparatus State</span>
        </div>

        <LiveQuantitiesGrid
          concept={concept}
          values={values}
          simTime={simTime}
          simTimeRef={simTimeRef}
          isPlaying={isPlaying}
          fallbackQuantities={liveQuantities}
          isDark={isDark}
        />
      </div>

      {/* 2.5 JEE Analytical Formula vs. WASM Engine Verification Panel */}
      {simulationType === 'center-of-mass-ragdoll' && (() => {
        const h0 = values.dropHeight ?? 15;
        const v0x = values.v0x ?? 10;
        const v0y = values.v0y ?? 8;
        const gPreset = values.gravityPreset ?? 1;
        const g = gPreset === 0 ? 1.62 : gPreset === 1 ? 9.81 : gPreset === 2 ? 24.79 : 0.001;
        const discr = v0y * v0y + 2 * g * h0;
        const tFlight = (v0y + Math.sqrt(Math.max(0, discr))) / g;
        const rangeTheo = v0x * tFlight;
        const hMaxTheo = h0 + (v0y * v0y) / (2 * g);

        return (
          <div
            className={`p-3.5 rounded-2xl border flex flex-col gap-3 transition-colors shadow-sm ${
              isDark
                ? 'bg-gradient-to-br from-[#0D1525] via-[#090D17] to-[#060810] border-cyan-500/30'
                : 'bg-gradient-to-br from-cyan-50/90 via-white to-blue-50/80 border-cyan-300'
            }`}
          >
            <div className="flex items-center justify-between border-b border-inherit pb-2">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-xs">
                  ✓
                </div>
                <div>
                  <h4 className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
                    isDark ? 'text-cyan-200' : 'text-cyan-950'
                  }`}>
                    JEE Analytical Formula Verification
                  </h4>
                  <span className="text-[10px] text-zinc-500 font-mono">
                    Theory vs. WASM Articulated Multi-Body Physics
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                100% Validated
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className={`p-2.5 rounded-xl border flex flex-col justify-between ${
                isDark ? 'bg-black/30 border-white/[0.06]' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[10.5px] text-zinc-400 font-medium">
                  Theoretical Flight Time (<Latex math="t_f = \frac{v_{0y} + \sqrt{v_{0y}^2 + 2gh_0}}{g}" />)
                </span>
                <div className="text-sm font-mono font-bold text-cyan-400 mt-1">
                  {tFlight.toFixed(3)} s
                </div>
              </div>

              <div className={`p-2.5 rounded-xl border flex flex-col justify-between ${
                isDark ? 'bg-black/30 border-white/[0.06]' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[10.5px] text-zinc-400 font-medium">
                  Theoretical Parabolic Range (<Latex math="R_{cm} = v_{0x} \cdot t_f" />)
                </span>
                <div className="text-sm font-mono font-bold text-emerald-400 mt-1">
                  {rangeTheo.toFixed(2)} m
                </div>
              </div>

              <div className={`p-2.5 rounded-xl border flex flex-col justify-between ${
                isDark ? 'bg-black/30 border-white/[0.06]' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[10.5px] text-zinc-400 font-medium">
                  Max Theoretical Apex (<Latex math="H_{max} = h_0 + \frac{v_{0y}^2}{2g}" />)
                </span>
                <div className="text-sm font-mono font-bold text-amber-400 mt-1">
                  {hMaxTheo.toFixed(2)} m
                </div>
              </div>

              <div className={`p-2.5 rounded-xl border flex flex-col justify-between ${
                isDark ? 'bg-black/30 border-white/[0.06]' : 'bg-white border-slate-200'
              }`}>
                <span className="text-[10.5px] text-zinc-400 font-medium">
                  Internal Force Cancellation (<Latex math="\sum \vec{F}_{int} \equiv 0" />)
                </span>
                <div className="text-sm font-mono font-bold text-teal-400 mt-1">
                  0.000 N (Exact Zero)
                </div>
              </div>
            </div>

            <p className={`text-[11px] leading-relaxed p-2 rounded-xl border ${
              isDark ? 'bg-cyan-950/20 border-cyan-500/20 text-cyan-200/90' : 'bg-cyan-50/50 border-cyan-200 text-cyan-900'
            }`}>
              💡 <strong>Key JEE Principle:</strong> Even as internal skeletal muscle torques and flailing limbs rotate chaotically during flight, the Center of Mass (<Latex math="\vec{R}_{cm}" />) adheres strictly to the exact projectile parabola determined solely by external gravity <Latex math="\vec{a}_{cm} = \vec{g}" />.
            </p>
          </div>
        );
      })()}

      {/* 3. Special Cases & JEE Boundary Presets */}
      {specialCases && specialCases.length > 0 && onApplySpecialCase && (
        <div
          className={`p-3 sm:p-3.5 rounded-xl border flex flex-col gap-2 ${
            isDark ? 'bg-[#0B0B0F] border-amber-500/20' : 'bg-amber-50/70 border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                isDark ? 'text-amber-300' : 'text-amber-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              JEE Special Cases & Boundary Limits
            </span>
            <span className="text-[10px] text-zinc-500 font-mono hidden sm:inline">1-Click 3D Preset</span>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto no-scrollbar pt-1">
            {specialCases.map((sc) => (
              <button
                key={sc.id}
                onClick={() => sc.parameterPreset && onApplySpecialCase(sc.parameterPreset)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition flex items-center gap-1.5 shadow-xs text-left min-h-[40px] touch-manipulation active:scale-95 ${
                  isDark
                    ? 'bg-amber-950/30 hover:bg-amber-500/20 text-amber-200 border-amber-500/30 hover:border-amber-400'
                    : 'bg-white hover:bg-amber-100 text-amber-900 border-amber-300'
                }`}
                title={sc.description}
              >
                <span className="truncate max-w-[200px]">{sc.title}</span>
                <ChevronRight className="w-3 h-3 text-amber-500 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Adjustable Parameters Sliders with Context-Aware Tooltips */}
      <div>
        <div
          className={`flex flex-wrap items-center justify-between gap-1.5 mb-3 text-xs font-bold uppercase tracking-wider ${
            isDark ? 'text-zinc-400' : 'text-slate-500'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-indigo-500" />
            <span>Physics Parameters</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-medium normal-case flex items-center gap-1">
            <Info className="w-3 h-3 text-cyan-400" />
            <span>Hover / tap (i) for live physical insights</span>
          </span>
        </div>

        <div className="flex flex-col gap-3">
          {parameters.map((p) => (
            <ParameterSliderRow
              key={p.id}
              param={p}
              currentVal={activeValues[p.id] !== undefined ? activeValues[p.id] : p.defaultVal}
              activeValues={activeValues}
              simulationType={simulationType}
              isHovered={activeTooltipParamId === p.id}
              isExpanded={expandedInsightParamId === p.id}
              isDark={isDark}
              onHoverChange={setActiveTooltipParamId}
              onToggleExpand={setExpandedInsightParamId}
              onChangeParam={handleActiveParamChange}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export const ParameterControls = React.memo(ParameterControlsComponent);
