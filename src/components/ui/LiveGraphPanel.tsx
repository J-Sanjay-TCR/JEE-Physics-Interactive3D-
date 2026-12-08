import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { GraphConfig } from '../../types';
import { LineChart, Info, Activity, Maximize2, Zap, Crosshair } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface LiveGraphPanelProps {
  graphConfigs: GraphConfig[];
  params: Record<string, number>;
  simTime: number;
}

interface HoveredData {
  x: number;
  y: number;
  canvasX: number;
  canvasY: number;
}

export const LiveGraphPanel: React.FC<LiveGraphPanelProps> = React.memo(({
  graphConfigs,
  params,
  simTime,
}) => {
  const { isDark } = useTheme();
  const [selectedGraphId, setSelectedGraphId] = useState<string>(
    graphConfigs[0]?.id || ''
  );
  const [hoveredPoint, setHoveredPoint] = useState<HoveredData | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 600, height: 240 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeConfig =
    graphConfigs.find((g) => g.id === selectedGraphId) || graphConfigs[0];

  useEffect(() => {
    if (!activeConfig && graphConfigs.length > 0) {
      setSelectedGraphId(graphConfigs[0].id);
    }
  }, [graphConfigs, activeConfig]);

  // Track container size for responsive, crisp Hi-DPI canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      try {
        const rect = el.getBoundingClientRect();
        if (rect.width > 50) {
          const nextW = Math.floor(rect.width);
          const nextH = Math.floor(Math.max(220, Math.min(260, rect.width * 0.42)));
          setContainerSize((prev) =>
            prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
          );
        }
      } catch {
        // Ignore measurement error
      }
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  // Allocate backing buffer ONLY when containerSize changes (never per-frame)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(containerSize.width * dpr));
      canvas.height = Math.max(1, Math.floor(containerSize.height * dpr));
    } catch {
      // Ignore backing buffer allocation errors
    }
  }, [containerSize]);

  // Compute curve points safely (strip non-finite values)
  const points = useMemo(() => {
    if (!activeConfig) return [];
    try {
      const raw = activeConfig.calc(params, simTime) || [];
      return raw.filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y));
    } catch {
      return [];
    }
  }, [activeConfig, params, simTime]);

  // Compute accurate analytical statistics in a single finite pass
  const analyticsStats = useMemo(() => {
    if (!points || points.length === 0) {
      return { current: 0, peak: 0, min: 0, avg: 0, peakX: 0 };
    }

    let min = Infinity;
    let max = -Infinity;
    let minX = Infinity;
    let maxX = -Infinity;
    let sum = 0;
    let peakX = points[0].x;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < min) min = p.y;
      if (p.y > max) {
        max = p.y;
        peakX = p.x;
      }
      sum += p.y;
    }

    const avg = sum / points.length;

    let current = points[points.length - 1]?.y ?? 0;
    if (activeConfig?.type === 'time-series') {
      const safeMaxX = Math.abs(maxX) > 1e-9 ? maxX : 1;
      const curX = ((simTime % safeMaxX) + safeMaxX) % safeMaxX;
      const tol = Math.max(1e-6, (maxX - minX) / points.length);
      const curPt = points.find((p) => Math.abs(p.x - curX) <= tol);
      if (curPt) current = curPt.y;
    }

    return {
      current: Number.isFinite(current) ? current : 0,
      peak: Number.isFinite(max) ? max : 0,
      min: Number.isFinite(min) ? min : 0,
      avg: Number.isFinite(avg) ? avg : 0,
      peakX: Number.isFinite(peakX) ? peakX : 0,
    };
  }, [points, activeConfig, simTime]);

  // Draw Graph on Canvas reusing pre-allocated High-DPI backing buffer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeConfig || points.length === 0) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = containerSize.width;
    const height = containerSize.height;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    let rawMinX = Infinity;
    let rawMaxX = -Infinity;
    let rawMinY = Infinity;
    let rawMaxY = -Infinity;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.x < rawMinX) rawMinX = p.x;
      if (p.x > rawMaxX) rawMaxX = p.x;
      if (p.y < rawMinY) rawMinY = p.y;
      if (p.y > rawMaxY) rawMaxY = p.y;
    }

    if (rawMinX === rawMaxX) {
      rawMinX -= 1;
      rawMaxX += 1;
    }
    if (rawMinY === rawMaxY) {
      rawMinY -= 1;
      rawMaxY += 1;
    }

    let minY = rawMinY;
    let maxY = rawMaxY;
    const ySpan = rawMaxY - rawMinY || 1;

    if (rawMinY >= 0) {
      minY = Math.max(0, rawMinY - ySpan * 0.05);
      maxY = rawMaxY + ySpan * 0.12;
    } else if (rawMaxY <= 0) {
      minY = rawMinY - ySpan * 0.12;
      maxY = Math.min(0, rawMaxY + ySpan * 0.05);
    } else {
      minY = rawMinY - ySpan * 0.1;
      maxY = rawMaxY + ySpan * 0.1;
    }

    let minX = rawMinX;
    let maxX = rawMaxX;
    if (rawMinX >= 0) {
      minX = Math.max(0, rawMinX);
      maxX = rawMaxX + (rawMaxX - rawMinX) * 0.04;
    }

    const padding = { top: 18, right: 20, bottom: 28, left: 54 };
    const graphWidth = Math.max(10, width - padding.left - padding.right);
    const graphHeight = Math.max(10, height - padding.top - padding.bottom);

    const toCanvasX = (x: number) =>
      padding.left + ((x - minX) / (maxX - minX)) * graphWidth;
    const toCanvasY = (y: number) =>
      height - padding.bottom - ((y - minY) / (maxY - minY)) * graphHeight;

    // 1. Subtle Oscilloscope Grid lines
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);

    const xTicks = width < 420 ? 4 : 6;
    for (let i = 0; i <= xTicks; i++) {
      const val = minX + (i / xTicks) * (maxX - minX);
      const cx = toCanvasX(val);

      ctx.strokeStyle = isDark ? 'rgba(6, 182, 212, 0.1)' : 'rgba(203, 213, 225, 0.8)';
      ctx.beginPath();
      ctx.moveTo(cx, padding.top);
      ctx.lineTo(cx, height - padding.bottom);
      ctx.stroke();

      // Tick Label
      ctx.fillStyle = isDark ? '#71717a' : '#64748b';
      ctx.font = '10px "Fira Code", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2),
        cx,
        height - padding.bottom + 16
      );
    }

    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const val = minY + (i / yTicks) * (maxY - minY);
      const cy = toCanvasY(val);

      ctx.strokeStyle = isDark ? 'rgba(6, 182, 212, 0.1)' : 'rgba(203, 213, 225, 0.8)';
      ctx.beginPath();
      ctx.moveTo(padding.left, cy);
      ctx.lineTo(width - padding.right, cy);
      ctx.stroke();

      // Tick Label
      ctx.fillStyle = isDark ? '#71717a' : '#64748b';
      ctx.font = '10px "Fira Code", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(
        Math.abs(val) >= 100 ? val.toFixed(0) : Math.abs(val) >= 10 ? val.toFixed(1) : val.toFixed(2),
        padding.left - 8,
        cy + 3
      );
    }
    ctx.setLineDash([]);

    // 2. Zero baseline highlight if within domain
    if (minY <= 0 && maxY >= 0) {
      const zeroY = toCanvasY(0);
      ctx.strokeStyle = isDark ? 'rgba(6, 182, 212, 0.4)' : 'rgba(14, 165, 233, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 2]);
      ctx.beginPath();
      ctx.moveTo(padding.left, zeroY);
      ctx.lineTo(width - padding.right, zeroY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. Axes Borders
    ctx.strokeStyle = isDark ? 'rgba(161, 161, 170, 0.4)' : 'rgba(100, 116, 139, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top);
    ctx.lineTo(padding.left, height - padding.bottom);
    ctx.lineTo(width - padding.right, height - padding.bottom);
    ctx.stroke();

    // 4. Gradient Fill under curve
    const mainColor = activeConfig.color || (isDark ? '#06b6d4' : '#0284c7');
    const areaGrad = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
    areaGrad.addColorStop(0, `${mainColor}40`);
    areaGrad.addColorStop(0.7, `${mainColor}12`);
    areaGrad.addColorStop(1, isDark ? 'rgba(6, 182, 212, 0)' : 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = areaGrad;
    ctx.beginPath();
    points.forEach((p, idx) => {
      const cx = toCanvasX(p.x);
      const cy = toCanvasY(p.y);
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.lineTo(toCanvasX(points[points.length - 1].x), height - padding.bottom);
    ctx.lineTo(toCanvasX(points[0].x), height - padding.bottom);
    ctx.closePath();
    ctx.fill();

    // 5. Data Curve Line (lightweight crisp stroke without expensive blur pass on high-freq redraws)
    ctx.save();
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();

    for (let idx = 0; idx < points.length; idx++) {
      const p = points[idx];
      const cx = toCanvasX(p.x);
      const cy = toCanvasY(p.y);
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.restore();

    // 6. Current Simulation Tracer Marker
    if (activeConfig.type === 'time-series') {
      const curX = simTime % (maxX || 1);
      const curPt =
        points.find(
          (p) => Math.abs(p.x - curX) <= (maxX - minX) / points.length
        ) || points[0];

      if (curPt) {
        const cx = toCanvasX(curPt.x);
        const cy = toCanvasY(curPt.y);

        // Outer pulsing wave
        ctx.strokeStyle = `${mainColor}66`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.stroke();

        // Inner glowing core
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    // 7. Interactive Hover Crosshair & Reticle
    if (hoveredPoint) {
      const hx = hoveredPoint.canvasX;
      const hy = hoveredPoint.canvasY;

      // Vertical guideline
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(hx, padding.top);
      ctx.lineTo(hx, height - padding.bottom);
      ctx.stroke();

      // Horizontal guideline
      ctx.beginPath();
      ctx.moveTo(padding.left, hy);
      ctx.lineTo(width - padding.right, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Point reticle ring
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [
    activeConfig,
    points,
    params,
    simTime,
    isDark,
    containerSize,
    hoveredPoint,
  ]);

  // Handle pointer tracking on canvas
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas || !activeConfig || points.length === 0) return;

      const rect = canvas.getBoundingClientRect();
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;

      const width = containerSize.width;
      const height = containerSize.height;
      const padding = { top: 18, right: 20, bottom: 28, left: 54 };
      const graphWidth = Math.max(10, width - padding.left - padding.right);
      const graphHeight = Math.max(10, height - padding.top - padding.bottom);

      if (
        clientX < padding.left ||
        clientX > width - padding.right ||
        clientY < padding.top ||
        clientY > height - padding.bottom
      ) {
        setHoveredPoint(null);
        return;
      }

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      if (minX === maxX) {
        minX -= 1;
        maxX += 1;
      }
      if (minX >= 0) {
        minX = 0;
        maxX += (maxX - minX) * 0.04;
      }
      if (minY === maxY) {
        minY -= 1;
        maxY += 1;
      }
      const ySpan = maxY - minY || 1;
      if (minY >= 0) {
        minY = Math.max(0, minY - ySpan * 0.05);
        maxY += ySpan * 0.12;
      } else if (maxY <= 0) {
        minY -= ySpan * 0.12;
        maxY = Math.min(0, maxY + ySpan * 0.05);
      } else {
        minY -= ySpan * 0.1;
        maxY += ySpan * 0.1;
      }

      const targetX = minX + ((clientX - padding.left) / graphWidth) * (maxX - minX);

      let closest = points[0];
      let minDist = Math.abs(points[0].x - targetX);

      for (let i = 1; i < points.length; i++) {
        const d = Math.abs(points[i].x - targetX);
        if (d < minDist) {
          minDist = d;
          closest = points[i];
        }
      }

      const canvasX = padding.left + ((closest.x - minX) / (maxX - minX)) * graphWidth;
      const canvasY = height - padding.bottom - ((closest.y - minY) / (maxY - minY)) * graphHeight;

      if (Number.isFinite(canvasX) && Number.isFinite(canvasY)) {
        setHoveredPoint({
          x: closest.x,
          y: closest.y,
          canvasX,
          canvasY,
        });
      }
    },
    [activeConfig, points, containerSize]
  );

  const handlePointerLeave = useCallback(() => {
    setHoveredPoint(null);
  }, []);

  if (!graphConfigs || graphConfigs.length === 0) {
    return (
      <div
        className={`rounded-2xl p-5 border text-center text-sm transition-colors ${
          isDark
            ? 'bg-[#111114]/90 border-white/[0.08] text-zinc-500'
            : 'bg-white border-slate-200 text-slate-500'
        }`}
      >
        <Info className="w-5 h-5 mx-auto mb-2 opacity-50" />
        No dynamic graph needed for this experimental setup.
      </div>
    );
  }

  return (
    <div
      className={`relative min-w-0 overflow-x-clip rounded-2xl p-4 sm:p-5 border shadow-xl flex flex-col gap-3.5 transition-colors overflow-hidden anim-graph-glow ${
        isDark
          ? 'bg-[#0B0D15] border-cyan-500/30 shadow-cyan-950/20'
          : 'bg-white border-slate-200 shadow-slate-200'
      }`}
    >
      {/* Background Cyber-Oscilloscope Scan Beam */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-400/10 to-transparent anim-graph-oscilloscope pointer-events-none" />

      {/* Header and Graph Tabs */}
      <div
        className={`relative z-10 flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b ${
          isDark ? 'border-white/[0.08]' : 'border-slate-200'
        }`}
      >
        <div
          className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
            isDark ? 'text-cyan-400' : 'text-slate-800'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-cyan-400 live-pulse-pip shrink-0" />
          <LineChart className="w-4 h-4 text-cyan-400 drop-shadow-[0_0_6px_#22d3ee]" />
          <span>Real-Time Physics Analytical Telemetry</span>
        </div>

        {graphConfigs.length > 1 && (
          <div
            className={`flex items-center gap-1 p-1 rounded-xl border overflow-x-auto max-w-full min-w-0 no-scrollbar ${
              isDark
                ? 'bg-[#07080E] border-white/[0.08]'
                : 'bg-slate-100 border-slate-300'
            }`}
          >
            {graphConfigs.map((g) => (
              <button
                key={g.id}
                onClick={() => {
                  setSelectedGraphId(g.id);
                  setHoveredPoint(null);
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition min-h-[30px] whitespace-nowrap ${
                  selectedGraphId === g.id
                    ? isDark
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 font-bold shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                      : 'bg-white text-cyan-800 border border-cyan-300 shadow-xs font-bold'
                    : isDark
                    ? 'text-zinc-400 hover:text-zinc-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g.title.split('(')[0].trim()}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Accurate Real-Time Analytics Metrics Strip */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div
          className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
            isDark
              ? 'bg-[#0E111C] border-cyan-500/20'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
            <Zap className={`w-3 h-3 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
            Live Value
          </span>
          <div className={`text-sm sm:text-base font-black font-mono ${isDark ? 'text-cyan-300' : 'text-cyan-700'}`}>
            {analyticsStats.current.toFixed(2)}{' '}
            <span className={`text-[10px] font-normal ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              {activeConfig?.yUnit}
            </span>
          </div>
        </div>

        <div
          className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
            isDark
              ? 'bg-[#0E111C] border-emerald-500/20'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
            <Maximize2 className={`w-3 h-3 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            Peak (Max)
          </span>
          <div className={`text-sm sm:text-base font-black font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
            {analyticsStats.peak.toFixed(2)}{' '}
            <span className={`text-[10px] font-normal ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              {activeConfig?.yUnit}
            </span>
          </div>
        </div>

        <div
          className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
            isDark
              ? 'bg-[#0E111C] border-indigo-500/20'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
            <Activity className={`w-3 h-3 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
            Minimum
          </span>
          <div className={`text-sm sm:text-base font-black font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
            {analyticsStats.min.toFixed(2)}{' '}
            <span className={`text-[10px] font-normal ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              {activeConfig?.yUnit}
            </span>
          </div>
        </div>

        <div
          className={`p-2 rounded-xl border flex flex-col gap-0.5 ${
            isDark
              ? 'bg-[#0E111C] border-purple-500/20'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
            <Crosshair className={`w-3 h-3 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
            Mean Avg
          </span>
          <div className={`text-sm sm:text-base font-black font-mono ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
            {analyticsStats.avg.toFixed(2)}{' '}
            <span className={`text-[10px] font-normal ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
              {activeConfig?.yUnit}
            </span>
          </div>
        </div>
      </div>

      {/* Dedicated Non-Overlapping Plot Frame with Structural Axis Header & Footer Strips */}
      <div
        className={`w-full rounded-xl border overflow-hidden flex flex-col transition-colors ${
          isDark
            ? 'bg-[#05060A] border-cyan-500/25 shadow-inner'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        {/* Top Y-Axis Header Strip */}
        <div
          className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[10.5px] font-bold tracking-wider ${
            isDark
              ? 'bg-cyan-950/35 border-cyan-500/15 text-cyan-300'
              : 'bg-slate-100/90 border-slate-200 text-slate-700'
          }`}
        >
          <span className="truncate">
            ↑ {activeConfig?.yLabel}{' '}
            <span className={`font-mono font-normal ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>({activeConfig?.yUnit})</span>
          </span>
          <span className={`text-[9.5px] font-mono shrink-0 ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
            Hover plot to inspect
          </span>
        </div>

        {/* High-Res Canvas Viewport */}
        <div
          ref={containerRef}
          className="relative w-full flex items-center justify-center cursor-crosshair cyber-graph-grid overflow-hidden"
          style={{ height: `${containerSize.height}px` }}
        >
          <canvas
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            className="w-full h-full block touch-none"
          />

          {/* Interactive Floating Tooltip HUD on Hover (flips smoothly below cursor near top edge) */}
          {hoveredPoint && (() => {
            const showBelow = hoveredPoint.canvasY < 70;
            return (
              <div
                className="absolute pointer-events-none z-30 transition-transform duration-75"
                style={{
                  left: `${Math.min(
                    Math.max(8, containerSize.width - 172),
                    Math.max(8, hoveredPoint.canvasX - 78)
                  )}px`,
                  top: showBelow
                    ? `${Math.min(containerSize.height - 58, hoveredPoint.canvasY + 14)}px`
                    : `${Math.max(8, hoveredPoint.canvasY - 56)}px`,
                }}
              >
                <div className="bg-[#090C16]/95 border border-cyan-400/60 rounded-xl px-2.5 py-1.5 shadow-[0_0_20px_rgba(6,182,212,0.4)] backdrop-blur-md text-[11px] text-zinc-100 flex flex-col gap-0.5 max-w-[164px]">
                  <div className="flex items-center gap-1.5 text-cyan-300 font-bold font-mono truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping shrink-0" />
                    <span className="truncate">{activeConfig?.yLabel}:</span>
                    <span className="text-white shrink-0">{hoveredPoint.y.toFixed(2)} {activeConfig?.yUnit}</span>
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono truncate">
                    <span>{activeConfig?.xLabel}:</span> {hoveredPoint.x.toFixed(2)} {activeConfig?.xUnit}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Bottom X-Axis Footer Strip */}
        <div
          className={`px-3 py-1 border-t flex items-center justify-end gap-2 text-[10.5px] font-bold tracking-wider ${
            isDark
              ? 'bg-cyan-950/35 border-cyan-500/15 text-cyan-300'
              : 'bg-slate-100/90 border-slate-200 text-slate-700'
          }`}
        >
          <span className="truncate">
            {activeConfig?.xLabel}{' '}
            <span className={`font-mono font-normal ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>({activeConfig?.xUnit})</span> →
          </span>
        </div>
      </div>
    </div>
  );
});

LiveGraphPanel.displayName = 'LiveGraphPanel';
