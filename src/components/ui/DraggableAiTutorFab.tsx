import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, Zap, Minus } from 'lucide-react';
import { unlockAudio } from '../../utils/audioPlayer';
import { useDevicePerformance } from '../../utils/devicePerformance';
import {
  loadNemoTheme,
  NEMO_THEME_EVENT,
  NEMO_THEMES,
  isValidNemoTheme,
  type NemoThemeId,
} from '../../utils/nemoTheme';
import { NemoOrbBody } from './NemoOrbBody';

const FAB_POS_STORAGE_KEY = 'nemo_fab_pos_v1';

interface DraggableAiTutorFabProps {
  onOpenAiTutor: () => void;
  isOpen?: boolean;
  isFocusMode?: boolean;
  isFocusDrawerOpen?: boolean;
}

const DraggableAiTutorFabComponent: React.FC<DraggableAiTutorFabProps> = ({
  onOpenAiTutor,
  isOpen = false,
  isFocusMode = false,
  isFocusDrawerOpen = false,
}) => {
  const { isLowEnd, isCoarsePointer, prefersReducedMotion } = useDevicePerformance();
  const [nemoThemeId, setNemoThemeId] = useState<NemoThemeId>(() => loadNemoTheme());
  const nemoTheme = NEMO_THEMES[nemoThemeId];
  const [isMinimized, setIsMinimized] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  useEffect(() => {
    const handleThemeChange = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (isValidNemoTheme(detail)) {
        setNemoThemeId(detail);
      } else {
        setNemoThemeId(loadNemoTheme());
      }
    };
    const handleStorage = () => setNemoThemeId(loadNemoTheme());
    window.addEventListener(NEMO_THEME_EVENT, handleThemeChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(NEMO_THEME_EVENT, handleThemeChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const computeSmartDefaultPos = useCallback(
    (focusMode: boolean, drawerOpen: boolean) => {
      if (typeof window === 'undefined') return { x: 300, y: 550 };
      const w = window.innerWidth;
      const h = window.innerHeight;
      const hasBottomNav = w < 1024;
      const fabSize = w < 640 ? 60 : 70;
      const bottomSafePadding = focusMode ? 140 : hasBottomNav ? 100 : 28;
      // In Focus Mode (>=768px) with right drawer open (w-96 = 384px + 16px margin), park cleanly to the LEFT of the drawer
      const initialX =
        focusMode && drawerOpen && w >= 768
          ? Math.max(16, w - 384 - fabSize - 34)
          : Math.max(16, w - fabSize - (hasBottomNav ? 16 : 24));
      const initialY = Math.max(86, h - fabSize - bottomSafePadding);
      return { x: initialX, y: initialY };
    },
    []
  );

  // Store position { x, y } in pixels from top-left of viewport (persisted & clamped safely).
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    const fallback = computeSmartDefaultPos(isFocusMode, isFocusDrawerOpen);
    if (typeof window === 'undefined' || isFocusMode) return fallback;
    try {
      const raw = window.localStorage.getItem(FAB_POS_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const fabSize = w < 640 ? 60 : 70;
        const minBottom = w < 1024 ? 94 : 20;
        return {
          x: Math.min(Math.max(12, parsed.x), Math.max(12, w - fabSize - 12)),
          y: Math.min(Math.max(86, parsed.y), Math.max(86, h - fabSize - minBottom)),
        };
      }
    } catch {}
    return fallback;
  });

  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const dragStartRef = useRef<{ startX: number; startY: number; fabX: number; fabY: number } | null>(null);
  const hasMovedRef = useRef<boolean>(false);
  const hasUserDraggedRef = useRef<boolean>(false);
  const fabRef = useRef<HTMLDivElement>(null);
  const sphereTiltRef = useRef<HTMLDivElement>(null);
  const visorRef = useRef<HTMLDivElement>(null);
  const eyesRef = useRef<HTMLDivElement>(null);
  const cachedRectRef = useRef<{ cx: number; cy: number; ts: number }>({ cx: 0, cy: 0, ts: 0 });

  const applyGazeTransforms = useCallback((ox: number, oy: number, rx: number, ry: number, rz: number) => {
    if (sphereTiltRef.current) {
      sphereTiltRef.current.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    }
    if (visorRef.current) {
      visorRef.current.style.transform = `translate3d(${(ox * 0.4).toFixed(2)}px, ${(oy * 0.4).toFixed(2)}px, 0)`;
    }
    if (eyesRef.current) {
      eyesRef.current.style.transform = `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0)`;
    }
  }, []);

  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [eyeEmotion, setEyeEmotion] = useState<'innocent' | 'curious' | 'happy' | 'wonder'>('innocent');
  const lastInteractionTimeRef = useRef<number>(Date.now());

  // Autonomous Innocent Gaze Loop (respects prefers-reduced-motion; lightweight direct ref transforms)
  useEffect(() => {
    if (prefersReducedMotion || isOpen) return;

    const idleGazePositions: Array<{ x: number; y: number; tiltZ: number; emotion: 'innocent' | 'curious' | 'wonder' }> = [
      { x: 0, y: 0, tiltZ: 0, emotion: 'innocent' },
      { x: 3.8, y: -2.2, tiltZ: 4, emotion: 'curious' },
      { x: -4.0, y: -1.2, tiltZ: -4.2, emotion: 'wonder' },
      { x: 0, y: 0.4, tiltZ: 0, emotion: 'innocent' },
      { x: 3.4, y: 1.8, tiltZ: 2.8, emotion: 'curious' },
      { x: -2.8, y: 2.6, tiltZ: -2.6, emotion: 'wonder' },
      { x: 0, y: -3.4, tiltZ: 1.5, emotion: 'curious' },
    ];

    let currentIdx = 0;
    const idleInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastInteractionTimeRef.current > 1800 && !isDragging && !isHovered) {
        currentIdx = (currentIdx + 1) % idleGazePositions.length;
        const target = idleGazePositions[currentIdx];
        applyGazeTransforms(target.x, target.y, -target.y * 1.6, target.x * 2.4, target.tiltZ);
        setEyeEmotion(target.emotion);
      }
    }, 2400);

    return () => clearInterval(idleInterval);
  }, [isDragging, isHovered, isOpen, prefersReducedMotion, applyGazeTransforms]);

  // Organic Blinking Engine (pauses when hidden, reduced-motion, or AI drawer open)
  useEffect(() => {
    if (isOpen || prefersReducedMotion) return;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const addTimer = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    };

    const triggerBlink = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        setIsBlinking(true);

        const blinkDuration = 120;
        addTimer(() => {
          setIsBlinking(false);

          if (Math.random() < 0.28) {
            addTimer(() => {
              setIsBlinking(true);
              addTimer(() => {
                setIsBlinking(false);
              }, 95);
            }, 135);
          }
        }, blinkDuration);
      }

      const nextDelay = 2600 + Math.random() * 2400;
      addTimer(triggerBlink, nextDelay);
    };

    addTimer(triggerBlink, 1800);

    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, [isOpen, prefersReducedMotion]);

  // Zero-re-render Gaze Tracking via cached rect & direct DOM transform updates
  useEffect(() => {
    if (isOpen || isMinimized || isLowEnd || isCoarsePointer || prefersReducedMotion) return;

    let rafId = 0;
    let lastUpdateMs = 0;
    let lastX = 0;
    let lastY = 0;

    const processPointer = () => {
      rafId = 0;
      if (isDragging || (typeof document !== 'undefined' && document.hidden)) return;
      const fabEl = fabRef.current;
      if (!fabEl) return;

      try {
        const nowMs = performance.now();
        if (nowMs - cachedRectRef.current.ts > 500 || cachedRectRef.current.cx === 0) {
          const rect = fabEl.getBoundingClientRect();
          cachedRectRef.current = {
            cx: rect.left + rect.width / 2,
            cy: rect.top + rect.height / 2,
            ts: nowMs,
          };
        }

        const dx = lastX - cachedRectRef.current.cx;
        const dy = lastY - cachedRectRef.current.cy;
        const dist = Math.hypot(dx, dy);

        if (!Number.isFinite(dist) || dist < 1) return;

        const maxOffset = 4.2;
        const falloffFactor = Math.min(dist / 380, 1);
        const offsetX = (dx / dist) * maxOffset * falloffFactor;
        const offsetY = (dy / dist) * maxOffset * falloffFactor;

        applyGazeTransforms(
          offsetX,
          offsetY,
          -offsetY * 1.8,
          offsetX * 2.5,
          (dx / (window.innerWidth || 1000)) * 4
        );
      } catch {}
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) return;
      lastX = e.clientX;
      lastY = e.clientY;
      const now = performance.now();
      lastInteractionTimeRef.current = Date.now();
      if (now - lastUpdateMs < 56 || rafId) return;
      lastUpdateMs = now;
      rafId = requestAnimationFrame(processPointer);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [isDragging, isOpen, isMinimized, isLowEnd, isCoarsePointer, prefersReducedMotion, applyGazeTransforms]);

  // Window Resize & Mode Change Clamping (auto-reposition out of drawer/telemetry when mode switches)
  useEffect(() => {
    const updateDefaultPos = () => {
      if (typeof window === 'undefined') return;
      setViewportWidth(window.innerWidth);
      const hasBottomNav = window.innerWidth < 1024;
      const fabSize = window.innerWidth < 640 ? 60 : 70;
      const minBottomClearance = isFocusMode ? 132 : hasBottomNav ? 94 : 20;
      const smartPos = computeSmartDefaultPos(isFocusMode, isFocusDrawerOpen);

      setPosition((prev) => {
        if (!hasUserDraggedRef.current || isFocusMode) {
          return smartPos;
        }
        const safeX = Number.isFinite(prev.x) ? prev.x : smartPos.x;
        const safeY = Number.isFinite(prev.y) ? prev.y : smartPos.y;
        const clampedX = Math.min(Math.max(12, safeX), Math.max(12, window.innerWidth - fabSize - 12));
        const clampedY = Math.min(Math.max(86, safeY), Math.max(86, window.innerHeight - fabSize - minBottomClearance));
        return { x: clampedX, y: clampedY };
      });
    };

    // Hydrate dragged flag safely from localStorage on mount
    try {
      if (window.localStorage.getItem(FAB_POS_STORAGE_KEY)) {
        hasUserDraggedRef.current = true;
      }
    } catch {}

    updateDefaultPos();
    window.addEventListener('resize', updateDefaultPos);
    return () => window.removeEventListener('resize', updateDefaultPos);
  }, [isFocusMode, isFocusDrawerOpen, computeSmartDefaultPos]);

  // Drag handlers (capture on container so eye/SVG children never break drag)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement)?.closest('[data-nemo-no-drag="true"]')) return;

    unlockAudio();

    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      fabX: position.x,
      fabY: position.y,
    };
    hasMovedRef.current = false;
    setIsDragging(true);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !isDragging) return;

    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;

    if (Math.hypot(dx, dy) > 5) {
      hasMovedRef.current = true;
      hasUserDraggedRef.current = true;
    }

    const fabWidth = fabRef.current?.offsetWidth || 72;
    const fabHeight = fabRef.current?.offsetHeight || 72;

    const newX = dragStartRef.current.fabX + dx;
    const newY = dragStartRef.current.fabY + dy;

    const hasBottomNav = typeof window !== 'undefined' && window.innerWidth < 1024;
    const bottomSafeArea = isFocusMode ? 132 : hasBottomNav ? 94 : 20;

    // Constrain within safe viewport boundaries (top >= 86 clears sticky Header + label)
    const clampedX = Math.min(Math.max(12, newX), Math.max(12, window.innerWidth - fabWidth - 12));
    const clampedY = Math.min(Math.max(86, newY), Math.max(86, window.innerHeight - fabHeight - bottomSafeArea));

    setPosition({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    // Subtle magnetic edge snap + persist position when dropped close to left/right edge
    if (hasMovedRef.current && typeof window !== 'undefined') {
      const fabWidth = fabRef.current?.offsetWidth || 72;
      const rightLimit = Math.max(14, window.innerWidth - fabWidth - 14);
      setPosition((prev) => {
        const snapped =
          prev.x < 56
            ? { x: 14, y: prev.y }
            : prev.x > rightLimit - 42
            ? { x: rightLimit, y: prev.y }
            : prev;
        if (!isFocusMode) {
          try {
            window.localStorage.setItem(FAB_POS_STORAGE_KEY, JSON.stringify(snapped));
          } catch {}
        }
        return snapped;
      });
      cachedRectRef.current.ts = 0;
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    dragStartRef.current = null;
  };

  if (isOpen) return null;

  // Compact docked edge handle when minimized OR when Focus Drawer fills narrow (<768px) viewport
  const isEffectiveMinimized = isMinimized || (isFocusMode && isFocusDrawerOpen && viewportWidth < 768);
  if (isEffectiveMinimized) {
    return (
      <div
        data-nemo-theme={nemoThemeId}
        className={`fixed right-0 top-1/2 -translate-y-1/2 ${isFocusMode ? 'z-[55]' : 'z-[35]'} flex flex-col items-end gap-1.5`}
      >
        <button
          type="button"
          onClick={() => {
            unlockAudio();
            onOpenAiTutor();
          }}
          title="Open Nemo AI Tutor"
          aria-label="Open Nemo AI Physics Tutor"
          style={{
            borderColor: nemoTheme.borderStrong,
            boxShadow: `0 10px 28px -6px ${nemoTheme.glowRgba}`,
          }}
          className="group relative px-2.5 py-3 rounded-l-2xl bg-[#070d1d]/94 hover:bg-[#0d1c3a] border border-r-0 text-slate-100 flex flex-col items-center gap-1.5 transition-transform duration-200 hover:-translate-x-0.5 active:scale-95 cursor-pointer overflow-hidden"
        >
          <span
            aria-hidden="true"
            className="nemo-dock-edge-glow absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full"
          />
          <div className="w-7 h-7 rounded-full p-[1.5px] nemo-orb-shell shrink-0 pointer-events-none">
            <NemoOrbBody
              theme={nemoTheme}
              mood="happy"
              isMicro={true}
              showInternalAurora={false}
              showCausticSheen={false}
              reduceMotion={isLowEnd || prefersReducedMotion}
            />
          </div>
          <span className="text-[10px] font-semibold tracking-[0.16em] [writing-mode:vertical-rl] rotate-180 text-slate-100">
            Nemo
          </span>
        </button>
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          title="Restore floating Nemo icon"
          aria-label="Restore floating Nemo icon"
          className="px-2 py-1 rounded-l-lg bg-[#0c1426]/92 hover:bg-white/10 border border-r-0 border-slate-600/50 text-[10px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          Show
        </button>
      </div>
    );
  }

  const isNearBottom = typeof window !== 'undefined' ? position.y > window.innerHeight - 175 : true;
  const isNearLeft = typeof window !== 'undefined' ? position.x < Math.max(220, window.innerWidth * 0.55) : false;

  return (
    <div
      id="draggable-ai-tutor-fab"
      ref={fabRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onMouseEnter={() => {
        setIsHovered(true);
        setEyeEmotion('happy');
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        setEyeEmotion('innocent');
      }}
      data-nemo-theme={nemoThemeId}
      data-dragging={isDragging ? 'true' : 'false'}
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        touchAction: 'none',
      }}
      className={`nemo-fab-spring fixed top-0 left-0 ${isFocusMode ? 'z-[55]' : 'z-[35]'} select-none p-2 ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      <div className="relative group flex flex-col items-center">
        {/* Clean, refined floating micro-label tinted to match theme */}
        <div
          aria-hidden="true"
          style={{ borderColor: nemoTheme.borderStrong }}
          className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#070d1d]/92 text-slate-100 text-[10px] font-semibold tracking-wide px-2.5 py-0.5 rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] pointer-events-none flex items-center gap-1 z-30 transition-transform duration-200 group-hover:-translate-y-0.5"
        >
          <Sparkles style={{ color: nemoTheme.c1 }} className="w-2.5 h-2.5 shrink-0" />
          <span>Nemo</span>
        </div>

        {/* 1-Click Minimize to Edge Dock */}
        <button
          type="button"
          data-nemo-no-drag="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setIsMinimized(true);
          }}
          title="Dock Nemo to screen edge"
          aria-label="Minimize Nemo AI Tutor to screen edge"
          style={{ borderColor: nemoTheme.borderStrong }}
          className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0b1326] hover:bg-white text-slate-300 hover:text-slate-950 border shadow-md flex items-center justify-center transition-all duration-150 z-40 cursor-pointer ${
            isDragging ? 'opacity-0 pointer-events-none' : 'opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <Minus className="w-3 h-3 stroke-[2.5]" />
        </button>

        {/* Grounded levitation shadow synced to orb bob */}
        <div
          aria-hidden="true"
          style={{ background: nemoTheme.glowRgba }}
          className="absolute -bottom-2.5 w-10 sm:w-12 h-2.5 opacity-45 rounded-[100%] blur-[5px] anim-ai-orb-shadow pointer-events-none"
        />

        {/* Dual staggered expanding alive pulse ripples */}
        <div
          aria-hidden="true"
          className="nemo-orb-ripple absolute -inset-1 rounded-full border pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="nemo-orb-ripple-2 absolute -inset-1 rounded-full border pointer-events-none"
        />

        {/* Soft breathing aurora aura */}
        <div
          aria-hidden="true"
          className="nemo-orb-aura absolute -inset-3 rounded-full blur-md pointer-events-none"
        />

        {/* True 3D perspective stage for dual angled Saturn-like gyro rings & orbiting electrons */}
        <div aria-hidden="true" className="nemo-3d-stage absolute inset-0 pointer-events-none">
          <div className="nemo-gyro-ring-outer absolute -inset-[10px] rounded-full border border-dashed" />
          <div className="nemo-gyro-ring-inner absolute -inset-[5px] rounded-full border" />
          <div className="absolute inset-0 flex items-center justify-center" style={{ transform: 'rotateX(68deg) rotateY(16deg)' }}>
            <div
              style={{ backgroundColor: nemoTheme.c1, boxShadow: `0 0 12px ${nemoTheme.c1}, 0 0 4px #ffffff` }}
              className="w-2 h-2 rounded-full nemo-electron-3d-a"
            />
          </div>
          <div className="absolute inset-0 flex items-center justify-center" style={{ transform: 'rotateX(58deg) rotateY(-26deg)' }}>
            <div
              style={{ backgroundColor: nemoTheme.c3, boxShadow: `0 0 10px ${nemoTheme.c3}, 0 0 3px #ffffff` }}
              className="w-1.5 h-1.5 rounded-full nemo-electron-3d-b"
            />
          </div>
        </div>

        {/* Floating Crown Quantum Antenna Spark (unclipped sculpted silhouette) */}
        <div
          aria-hidden="true"
          className="nemo-crown-node absolute -top-2 left-1/2 flex flex-col items-center pointer-events-none z-20"
        >
          <span
            className="w-2 h-2 rounded-full border border-white/80"
            style={{ backgroundColor: nemoTheme.accentHover, boxShadow: `0 0 10px ${nemoTheme.c1}` }}
          />
          <span
            className="w-[1.5px] h-2 -mt-0.5 rounded-full opacity-70"
            style={{ backgroundColor: nemoTheme.c1 }}
          />
        </div>

        {/* Sculpted Unclipped Floating Side Acoustic Ear Pods */}
        <div
          aria-hidden="true"
          className="nemo-ear-pod-left absolute -left-[7px] top-1/2 w-[9px] h-[22px] rounded-full border border-white/40 pointer-events-none z-20"
          style={{
            background: `linear-gradient(180deg, ${nemoTheme.accentHover} 0%, ${nemoTheme.c1} 50%, ${nemoTheme.c3} 100%)`,
            boxShadow: `0 0 10px ${nemoTheme.glowRgba}`,
          }}
        />
        <div
          aria-hidden="true"
          className="nemo-ear-pod-right absolute -right-[7px] top-1/2 w-[9px] h-[22px] rounded-full border border-white/40 pointer-events-none z-20"
          style={{
            background: `linear-gradient(180deg, ${nemoTheme.accentHover} 0%, ${nemoTheme.c1} 50%, ${nemoTheme.c3} 100%)`,
            boxShadow: `0 0 10px ${nemoTheme.glowRgba}`,
          }}
        />

        {/* ========================================================= */}
        {/* 3D ALIVE ORB WITH ANIMATED @property BORDER & EXPRESSIVE EYES */}
        {/* ========================================================= */}
        <button
          type="button"
          onClick={() => {
            if (!hasMovedRef.current) {
              unlockAudio();
              onOpenAiTutor();
            }
          }}
          data-emotion={eyeEmotion}
          data-dragging={isDragging ? 'true' : 'false'}
          aria-label="Open Nemo — AI Physics Tutor"
          className="nemo-orb-shell relative w-15 h-15 sm:w-17 sm:h-17 rounded-full p-[2.5px] flex items-center justify-center overflow-hidden active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--nemo-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          style={{ perspective: '650px' }}
        >
          {/* Canonical Nemo Glass Sphere & Face (identical to chat header, welcome hero, and message bubbles) */}
          <NemoOrbBody
            theme={nemoTheme}
            mood={eyeEmotion === 'innocent' ? 'happy' : eyeEmotion}
            isHovered={isHovered}
            isBlinkingLeft={isBlinking}
            isBlinkingRight={isBlinking}
            showInternalAurora={!isLowEnd}
            showCausticSheen={!isLowEnd}
            reduceMotion={prefersReducedMotion}
            sphereTiltRef={sphereTiltRef}
            visorRef={visorRef}
            eyesRef={eyesRef}
          />
        </button>

        {/* Clean Hover / Drag Callout (viewport-edge aware) */}
        {(isHovered || isDragging) && (
          <div
            style={{ borderColor: nemoTheme.borderStrong }}
            className={`absolute ${
              isNearBottom ? 'bottom-full mb-3' : 'top-full mt-3'
            } ${
              isNearLeft ? 'left-0' : 'right-0'
            } w-max max-w-[min(255px,calc(100vw-28px))] bg-[#080f1f]/95 border px-3.5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 pointer-events-none nemo-msg-in z-30`}
          >
            <div
              style={{
                backgroundColor: nemoTheme.accentSoft,
                color: nemoTheme.accentHover,
                borderColor: nemoTheme.borderStrong,
              }}
              className="w-7 h-7 rounded-xl flex items-center justify-center border shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
            </div>
            <div className="text-left min-w-0">
              <div className="text-xs font-semibold text-white">
                {isDragging ? 'Drop near an edge to snap' : 'Ask Nemo Tutor'}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5 leading-snug whitespace-normal">
                {isDragging ? 'Release to park Nemo anywhere' : 'Step-by-step doubts & lab control'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const DraggableAiTutorFab = React.memo(DraggableAiTutorFabComponent);
