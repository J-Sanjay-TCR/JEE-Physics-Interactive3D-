import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, Zap, Minus, Bot } from 'lucide-react';
import { unlockAudio } from '../../utils/audioPlayer';
import { useDevicePerformance } from '../../utils/devicePerformance';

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
  const [isMinimized, setIsMinimized] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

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

  // Store position { x, y } in pixels from top-left of viewport.
  const [position, setPosition] = useState<{ x: number; y: number }>(() =>
    computeSmartDefaultPos(isFocusMode, isFocusDrawerOpen)
  );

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

  // Autonomous Innocent Gaze Loop (disabled on low-end / reduced-motion; uses direct ref transforms)
  useEffect(() => {
    if (prefersReducedMotion || isLowEnd || isOpen) return;

    const idleGazePositions: Array<{ x: number; y: number; tiltZ: number; emotion: 'innocent' | 'curious' | 'wonder' }> = [
      { x: 0, y: 0, tiltZ: 0, emotion: 'innocent' },
      { x: 3.5, y: -2.5, tiltZ: 3, emotion: 'curious' },
      { x: -3.8, y: -1, tiltZ: -3.5, emotion: 'wonder' },
      { x: 0, y: 0, tiltZ: 0, emotion: 'innocent' },
      { x: 3.2, y: 1.5, tiltZ: 2, emotion: 'curious' },
      { x: -2.5, y: 2.8, tiltZ: -2, emotion: 'wonder' },
      { x: 0, y: -3.5, tiltZ: 0, emotion: 'curious' },
    ];

    let currentIdx = 0;
    const idleInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (Date.now() - lastInteractionTimeRef.current > 2400 && !isDragging && !isHovered) {
        currentIdx = (currentIdx + 1) % idleGazePositions.length;
        const target = idleGazePositions[currentIdx];
        applyGazeTransforms(target.x, target.y, -target.y * 1.5, target.x * 2.2, target.tiltZ);
        setEyeEmotion(target.emotion);
      }
    }, 3200);

    return () => clearInterval(idleInterval);
  }, [isDragging, isHovered, isOpen, isLowEnd, prefersReducedMotion, applyGazeTransforms]);

  // Organic Blinking Engine (pauses when hidden, low-end, or AI drawer open)
  useEffect(() => {
    if (isOpen || isLowEnd || prefersReducedMotion) return;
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

        const blinkDuration = 110;
        addTimer(() => {
          setIsBlinking(false);

          if (Math.random() < 0.25) {
            addTimer(() => {
              setIsBlinking(true);
              addTimer(() => {
                setIsBlinking(false);
              }, 90);
            }, 140);
          }
        }, blinkDuration);
      }

      const nextDelay = 3200 + Math.random() * 2800;
      addTimer(triggerBlink, nextDelay);
    };

    addTimer(triggerBlink, 3500);

    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, [isOpen, isLowEnd, prefersReducedMotion]);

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
        const clampedX = Math.min(Math.max(12, prev.x || smartPos.x), window.innerWidth - fabSize - 12);
        const clampedY = Math.min(Math.max(86, prev.y || smartPos.y), window.innerHeight - fabSize - minBottomClearance);
        return { x: clampedX, y: clampedY };
      });
    };

    updateDefaultPos();
    window.addEventListener('resize', updateDefaultPos);
    return () => window.removeEventListener('resize', updateDefaultPos);
  }, [isFocusMode, isFocusDrawerOpen, computeSmartDefaultPos]);

  // Drag handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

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
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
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
    const clampedX = Math.min(Math.max(12, newX), window.innerWidth - fabWidth - 12);
    const clampedY = Math.min(Math.max(86, newY), window.innerHeight - fabHeight - bottomSafeArea);

    setPosition({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    // Subtle magnetic edge snap when dropped close to left/right screen edge
    if (hasMovedRef.current && typeof window !== 'undefined') {
      const fabWidth = fabRef.current?.offsetWidth || 72;
      const rightLimit = window.innerWidth - fabWidth - 14;
      setPosition((prev) => {
        if (prev.x < 56) return { x: 14, y: prev.y };
        if (prev.x > rightLimit - 42) return { x: rightLimit, y: prev.y };
        return prev;
      });
      cachedRectRef.current.ts = 0;
    }

    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}

    dragStartRef.current = null;
  };

  if (isOpen) return null;

  // Compact docked edge handle when minimized OR when Focus Drawer fills narrow (<768px) viewport
  const isEffectiveMinimized = isMinimized || (isFocusMode && isFocusDrawerOpen && viewportWidth < 768);
  if (isEffectiveMinimized) {
    return (
      <div className={`fixed right-0 top-1/2 -translate-y-1/2 ${isFocusMode ? 'z-[55]' : 'z-[35]'} flex flex-col items-end gap-1.5`}>
        <button
          type="button"
          onClick={() => {
            unlockAudio();
            onOpenAiTutor();
          }}
          title="Open Nemo AI Tutor"
          aria-label="Open Nemo AI Physics Tutor"
          className="group relative px-2 py-3 rounded-l-2xl bg-[#070d1d]/92 hover:bg-[#0d1c3a] border border-r-0 border-cyan-400/45 text-cyan-200 shadow-[0_8px_28px_-6px_rgba(0,240,255,0.38)] flex flex-col items-center gap-1.5 transition-transform duration-200 hover:-translate-x-0.5 active:scale-95 cursor-pointer overflow-hidden"
        >
          <span
            aria-hidden="true"
            className="nemo-dock-edge-glow absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-gradient-to-b from-transparent via-cyan-300 to-transparent"
          />
          <Bot className="w-4 h-4 text-cyan-300 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-semibold tracking-[0.16em] [writing-mode:vertical-rl] rotate-180 text-slate-100">
            Nemo
          </span>
        </button>
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          title="Restore floating Nemo icon"
          aria-label="Restore floating Nemo icon"
          className="px-2 py-1 rounded-l-lg bg-[#0c1426]/92 hover:bg-cyan-500/20 border border-r-0 border-slate-600/50 text-[10px] font-medium text-slate-300 hover:text-cyan-200 transition-colors cursor-pointer"
        >
          Show
        </button>
      </div>
    );
  }

  const isNearBottom = typeof window !== 'undefined' ? position.y > window.innerHeight - 175 : true;
  const isNearLeft = typeof window !== 'undefined' ? position.x < Math.max(220, window.innerWidth * 0.55) : false;

  const auraTintClass =
    eyeEmotion === 'happy'
      ? 'from-teal-400/35 via-sky-400/25 to-indigo-500/35'
      : eyeEmotion === 'wonder'
        ? 'from-indigo-500/35 via-purple-400/25 to-cyan-400/35'
        : eyeEmotion === 'curious'
          ? 'from-sky-400/35 via-indigo-400/25 to-violet-500/35'
          : 'from-cyan-400/32 via-sky-400/24 to-indigo-500/34';

  const smilePath =
    isHovered || eyeEmotion === 'happy'
      ? 'M 2.5 2 C 6 9, 14 9, 17.5 2'
      : eyeEmotion === 'curious'
        ? 'M 4 3.5 C 7.5 7, 13.5 6.5, 16.5 3'
        : 'M 3.5 2.5 C 6.5 7.5, 13.5 7.5, 16.5 2.5';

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
        {/* Clean, refined floating micro-label */}
        <div
          aria-hidden="true"
          className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#070d1d]/92 text-slate-100 text-[10px] font-semibold tracking-wide px-2.5 py-0.5 rounded-full border border-cyan-300/35 shadow-[0_4px_14px_rgba(0,0,0,0.45)] pointer-events-none flex items-center gap-1 z-30 transition-transform duration-200 group-hover:-translate-y-0.5"
        >
          <Sparkles className="w-2.5 h-2.5 text-cyan-300 shrink-0" />
          <span>Nemo</span>
        </div>

        {/* 1-Click Minimize to Edge Dock */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setIsMinimized(true);
          }}
          title="Dock Nemo to screen edge"
          aria-label="Minimize Nemo AI Tutor to screen edge"
          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0b1326] hover:bg-cyan-400 text-slate-300 hover:text-slate-950 border border-cyan-300/45 shadow-md flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all duration-150 z-40 cursor-pointer"
        >
          <Minus className="w-3 h-3 stroke-[2.5]" />
        </button>

        {/* Grounded levitation shadow synced to orb bob */}
        <div
          aria-hidden="true"
          className="absolute -bottom-2.5 w-10 sm:w-12 h-2.5 bg-cyan-950/60 rounded-[100%] blur-[4px] anim-ai-orb-shadow pointer-events-none"
        />

        {/* Subtle expanding alive pulse ring */}
        <div
          aria-hidden="true"
          className="nemo-orb-ripple absolute -inset-1 rounded-full border border-cyan-300/45 pointer-events-none"
        />

        {/* Soft breathing aurora aura (compositor-only scale + opacity) */}
        <div
          aria-hidden="true"
          className={`nemo-orb-aura absolute -inset-2.5 rounded-full bg-gradient-to-tr ${auraTintClass} blur-md pointer-events-none transition-colors duration-500`}
        />

        {/* Outer 3D angled orbital gyro ring */}
        <div
          aria-hidden="true"
          className="nemo-gyro-ring-outer absolute -inset-[7px] rounded-full border border-dashed border-cyan-300/45 pointer-events-none"
        />

        {/* Inner counter-rotating subtle gyro ring */}
        <div
          aria-hidden="true"
          className="nemo-gyro-ring-inner absolute -inset-[4px] rounded-full border border-indigo-300/35 pointer-events-none"
        />

        {/* Orbiting luminous electron node */}
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_#67e8f9] anim-ai-orbit-1" />
        </div>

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
          className="nemo-orb-shell relative w-15 h-15 sm:w-17 sm:h-17 rounded-full p-[2.5px] flex items-center justify-center overflow-hidden group-hover:scale-[1.06] active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          style={{ perspective: '650px' }}
        >
          {/* Deep Obsidian 3D Glass Sphere Body */}
          <div
            ref={sphereTiltRef}
            className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center transition-transform duration-200"
            style={{
              background: 'radial-gradient(circle at 32% 24%, #1e3b68 0%, #0d1b38 38%, #050a18 72%, #02040b 100%)',
              boxShadow: 'inset -3px -5px 12px rgba(99,102,241,0.48), inset 3px 3px 9px rgba(34,211,238,0.45)',
            }}
          >
            {/* Periodic diagonal glass caustic sheen sweep */}
            <div
              aria-hidden="true"
              className="nemo-caustic-sheen absolute -inset-y-4 w-5 bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none z-20"
            />

            {/* Top-left glossy glass dome specular highlight */}
            <div
              aria-hidden="true"
              className="absolute top-1.5 left-2 w-7 h-4 rounded-full pointer-events-none"
              style={{
                background: 'radial-gradient(ellipse at 40% 30%, rgba(255,255,255,0.85) 0%, rgba(125,211,252,0.35) 48%, transparent 78%)',
                transform: 'rotate(-24deg)',
              }}
            />

            {/* Bottom inner iridescent rim bounce */}
            <div
              aria-hidden="true"
              className="absolute bottom-0 inset-x-0 h-4 pointer-events-none"
              style={{
                background: 'radial-gradient(ellipse at 50% 100%, rgba(45,212,191,0.42) 0%, transparent 80%)',
              }}
            />

            {/* Visor Plate for Eyes (Recessed Glass Display) */}
            <div
              ref={visorRef}
              className="relative w-11 h-7 sm:w-12 sm:h-8 rounded-[18px] bg-[#030714]/92 border border-cyan-400/40 shadow-[inset_0_0_12px_rgba(0,240,255,0.28)] flex items-center justify-center px-1 transition-transform duration-150 overflow-hidden"
            >
              {/* Soft scanline depth texture */}
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-[0.12] pointer-events-none"
                style={{
                  backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(34,211,238,0.8) 2px, rgba(34,211,238,0.8) 3px)',
                }}
              />

              {/* Warm reactive rosy cheeks */}
              <div
                aria-hidden="true"
                className={`absolute bottom-0.5 left-1.5 w-2 h-1 rounded-full bg-rose-400/70 blur-[0.8px] transition-opacity duration-300 ${
                  isHovered || eyeEmotion === 'happy' ? 'opacity-95' : 'opacity-35'
                }`}
              />
              <div
                aria-hidden="true"
                className={`absolute bottom-0.5 right-1.5 w-2 h-1 rounded-full bg-rose-400/70 blur-[0.8px] transition-opacity duration-300 ${
                  isHovered || eyeEmotion === 'happy' ? 'opacity-95' : 'opacity-35'
                }`}
              />

              {/* Expressive eyes & adaptive smile */}
              <div
                ref={eyesRef}
                className="flex flex-col items-center justify-center transition-transform duration-150 ease-out z-10"
              >
                <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full flex items-center justify-center overflow-visible"
                    >
                      {isBlinking ? (
                        <div className="w-full h-full flex items-center justify-center anim-nemo-blink-spring">
                          <div
                            className="w-[88%] h-[44%] rounded-b-full border-b-[2.6px] border-cyan-200 anim-nemo-neon-blink"
                            style={{ filter: 'drop-shadow(0 0 3px #00f0ff)' }}
                          />
                        </div>
                      ) : (
                        <div className="relative w-full h-full rounded-full flex items-center justify-center anim-nemo-cute-float">
                          <div
                            className="relative w-full h-full rounded-full border border-cyan-200/90 overflow-hidden anim-nemo-neon-eye"
                            style={{
                              background: 'radial-gradient(circle at 45% 38%, #ffffff 0%, #a5f3fc 24%, #00f0ff 54%, #0284c7 82%, #034975 100%)',
                              boxShadow: '0 0 7px #00f0ff, inset 0 0 4px #ffffff',
                            }}
                          >
                            <div className="absolute inset-[8%] rounded-full border border-dotted border-cyan-100/50 anim-nemo-holo-ring pointer-events-none" />
                            <div
                              className="absolute bottom-[10%] inset-x-[15%] h-[36%] rounded-b-full border-b-[2px] border-white pointer-events-none anim-nemo-smile-arc"
                              style={{ boxShadow: '0 1px 3px rgba(255,255,255,0.9)' }}
                            />
                            <div className="absolute top-[14%] left-[17%] w-[30%] h-[30%] rounded-full bg-white shadow-[0_0_3px_#ffffff] anim-nemo-star-gleam pointer-events-none" />
                            <div className="absolute bottom-[20%] right-[19%] w-[16%] h-[16%] rounded-full bg-cyan-100 shadow-[0_0_2px_#a5f3fc] anim-nemo-fleck-orbit pointer-events-none" />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Expressive smile adapts on hover / emotion */}
                <div className="mt-0.5 flex items-center justify-center">
                  <svg viewBox="0 0 20 10" className="w-3.5 h-1.5 overflow-visible drop-shadow-[0_0_5px_#22d3ee]">
                    <path
                      d={smilePath}
                      fill="none"
                      stroke="#7dd3fc"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      className="transition-all duration-200"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* Side acoustic ear nodes */}
            <div aria-hidden="true" className="absolute -left-0.5 top-1/2 -translate-y-1/2 w-1 h-2.5 rounded-l-full bg-cyan-300 shadow-[0_0_6px_#22d3ee]" />
            <div aria-hidden="true" className="absolute -right-0.5 top-1/2 -translate-y-1/2 w-1 h-2.5 rounded-r-full bg-cyan-300 shadow-[0_0_6px_#22d3ee]" />

            {/* Subtle hover-core rim light at base */}
            <div aria-hidden="true" className="absolute bottom-1 w-3.5 h-0.5 rounded-full bg-cyan-200/80 shadow-[0_0_6px_#22d3ee] z-10" />
          </div>
        </button>

        {/* Clean Hover / Drag Callout (viewport-edge aware) */}
        {(isHovered || isDragging) && (
          <div
            className={`absolute ${
              isNearBottom ? 'bottom-full mb-3' : 'top-full mt-3'
            } ${
              isNearLeft ? 'left-0' : 'right-0'
            } w-max max-w-[min(250px,calc(100vw-28px))] bg-[#080f1f]/95 border border-cyan-400/35 px-3.5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 pointer-events-none nemo-msg-in z-30`}
          >
            <div className="w-7 h-7 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center border border-cyan-400/25 shrink-0">
              <Zap className="w-3.5 h-3.5" />
            </div>
            <div className="text-left min-w-0">
              <div className="text-xs font-semibold text-white">
                {isDragging ? 'Drop near an edge to snap' : 'Ask Nemo Tutor'}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5 leading-snug whitespace-normal">
                {isDragging ? 'Release to park Nemo anywhere' : 'Step-by-step doubts & app control'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const DraggableAiTutorFab = React.memo(DraggableAiTutorFabComponent);
