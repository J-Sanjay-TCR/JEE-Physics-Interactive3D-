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
  }, [isOpen]);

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

    const fabWidth = fabRef.current?.offsetWidth || 64;
    const fabHeight = fabRef.current?.offsetHeight || 64;

    const newX = dragStartRef.current.fabX + dx;
    const newY = dragStartRef.current.fabY + dy;

    const hasBottomNav = typeof window !== 'undefined' && window.innerWidth < 1024;
    const bottomSafeArea = isFocusMode ? 132 : hasBottomNav ? 94 : 20;

    // Constrain within safe viewport boundaries (top >= 86 clears sticky Header + NEMO badge)
    const clampedX = Math.min(Math.max(12, newX), window.innerWidth - fabWidth - 12);
    const clampedY = Math.min(Math.max(86, newY), window.innerHeight - fabHeight - bottomSafeArea);

    setPosition({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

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
      <div className={`fixed right-0 top-1/2 -translate-y-1/2 ${isFocusMode ? 'z-[55]' : 'z-[35]'} flex flex-col items-end gap-1`}>
        <button
          type="button"
          onClick={() => {
            unlockAudio();
            onOpenAiTutor();
          }}
          title="Open Nemo — AI Physics Tutor"
          aria-label="Open Nemo AI Physics Tutor"
          className="px-2 py-2.5 rounded-l-2xl bg-[#070B18]/95 hover:bg-cyan-950/90 border border-r-0 border-cyan-400/50 text-cyan-300 shadow-[0_0_18px_rgba(0,240,255,0.28)] flex flex-col items-center gap-1 transition active:scale-95 cursor-pointer"
        >
          <Bot className="w-4 h-4 text-cyan-300" />
          <span className="text-[9px] font-mono font-black tracking-widest [writing-mode:vertical-rl] rotate-180">
            NEMO
          </span>
        </button>
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          title="Restore Floating Nemo Orb"
          aria-label="Restore Floating Nemo Orb"
          className="px-1.5 py-1 rounded-l-lg bg-[#0c1222]/90 hover:bg-cyan-500/20 border border-r-0 border-white/15 text-[9px] font-mono text-zinc-400 hover:text-cyan-300 transition cursor-pointer"
        >
          Orb
        </button>
      </div>
    );
  }

  const isNearBottom = typeof window !== 'undefined' ? position.y > window.innerHeight - 170 : true;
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
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        touchAction: 'none',
      }}
      className={`fixed top-0 left-0 ${isFocusMode ? 'z-[55]' : 'z-[35]'} select-none p-2 ${
        isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab'
      } transition-transform duration-75`}
    >
      <div className="relative group flex flex-col items-center">
        {/* Upper Attention Badge: Floating AI TUTOR Pill */}
        <div
          className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 text-slate-950 text-[9px] font-black tracking-wider px-2.5 py-0.5 rounded-full shadow-[0_0_15px_rgba(34,211,238,0.7)] border border-white/60 pointer-events-none flex items-center gap-1.5 z-30 transition-transform overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent anim-ai-shimmer pointer-events-none" />
          <Sparkles className="w-2.5 h-2.5 fill-slate-950 text-slate-950 anim-ai-sparkle-spin shrink-0" />
          <span className="relative z-10 font-mono">NEMO AI</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399] animate-pulse shrink-0" />
        </div>

        {/* 1-Click Minimize to Edge Dock Toggle (prevents blocking underlying UI text/buttons) */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setIsMinimized(true);
          }}
          title="Dock Nemo to Screen Edge"
          aria-label="Minimize Nemo AI Tutor to Edge"
          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0C1020] hover:bg-cyan-500 text-zinc-300 hover:text-slate-950 border border-cyan-400/50 shadow-md flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition z-40 cursor-pointer"
        >
          <Minus className="w-3 h-3 stroke-[2.5]" />
        </button>

        {/* Dynamic Altitude Shadow under Floating Sphere */}
        <div className="absolute -bottom-2 w-10 sm:w-12 h-2.5 bg-cyan-900/40 rounded-[100%] blur-[4px] anim-ai-orb-shadow pointer-events-none" />

        {/* Ambient Cyan/Indigo Pulsing Quantum Halo (scale-only transform avoids blur re-rasterization) */}
        <div
          className="absolute -inset-2 rounded-full bg-gradient-to-tr from-cyan-500/30 via-sky-400/25 to-indigo-600/35 blur-md pointer-events-none transition-transform duration-300 group-hover:scale-110"
        />

        {/* Gyroscopic Quantum Orbit Ring (3D angled rotating halo) */}
        <div
          className="absolute inset-[-6px] rounded-full border border-cyan-400/40 pointer-events-none anim-ai-ring-spin"
          style={{
            borderWidth: '1.5px',
            borderStyle: 'dashed',
            boxShadow: '0 0 10px rgba(34, 211, 238, 0.3)',
          }}
        />

        {/* Orbiting Quantum Star Particle */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div className="w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_10px_#22d3ee] anim-ai-orbit-1" />
        </div>

        {/* ========================================================= */}
        {/* THE 3D FLOATING SPHERE WITH BRIGHT GLIMMERING EYES        */}
        {/* ========================================================= */}
        <button
          type="button"
          onClick={() => {
            if (!hasMovedRef.current) {
              unlockAudio();
              onOpenAiTutor();
            }
          }}
          aria-label="Open Nemo — AI Physics Tutor Companion"
          className="anim-ai-orb-float relative w-15 h-15 sm:w-17 sm:h-17 rounded-full p-[2px] flex items-center justify-center overflow-hidden transition-transform duration-200 group-hover:scale-105 active:scale-95 shadow-[0_8px_30px_rgba(0,240,255,0.4)] border border-cyan-400/80 ring-2 ring-cyan-400/30"
          style={{
            background: 'conic-gradient(from 180deg at 50% 50%, #00f0ff 0deg, #6366f1 120deg, #38bdf8 240deg, #00f0ff 360deg)',
            perspective: '600px',
          }}
        >
          {/* Deep Obsidian 3D Glass Sphere Body */}
          <div
            ref={sphereTiltRef}
            className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center transition-transform duration-200"
            style={{
              background: 'radial-gradient(circle at 35% 28%, #1a3258 0%, #0c1833 35%, #050a18 70%, #02040b 100%)',
              boxShadow: 'inset -3px -4px 10px rgba(99,102,241,0.5), inset 3px 3px 8px rgba(34,211,238,0.5)',
            }}
          >
            {/* Top-Left Glossy Glass Reflection Highlight */}
            <div
              className="absolute top-1.5 left-2 w-7 h-4.5 rounded-full pointer-events-none"
              style={{
                background: 'radial-gradient(ellipse at 40% 30%, rgba(255,255,255,0.85) 0%, rgba(34,211,238,0.4) 45%, transparent 75%)',
                transform: 'rotate(-25deg)',
              }}
            />

            {/* Bottom Inner Iridescent Ambient Glow */}
            <div
              className="absolute bottom-0 inset-x-0 h-4 pointer-events-none"
              style={{
                background: 'radial-gradient(ellipse at 50% 100%, rgba(34,211,238,0.45) 0%, transparent 80%)',
              }}
            />

            {/* Visor Plate for Eyes (Dark Luminous Recess) */}
            <div
              ref={visorRef}
              className="relative w-11 h-7 sm:w-12 sm:h-8 rounded-[18px] bg-[#030611]/90 border border-cyan-500/40 shadow-[inset_0_0_12px_rgba(0,240,255,0.3)] flex items-center justify-center gap-2.5 sm:gap-3 px-1 transition-transform duration-150 overflow-hidden"
            >
              {/* Scanline texture inside visor */}
              <div
                className="absolute inset-0 opacity-15 pointer-events-none"
                style={{
                  backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(34,211,238,0.8) 2px, rgba(34,211,238,0.8) 3px)',
                }}
              />

              {/* Cute Rosy Blushing Cheeks */}
              <div
                className={`absolute bottom-0.5 left-1.5 w-2 h-1 rounded-full bg-rose-400/60 blur-[0.8px] shadow-[0_0_6px_rgba(251,113,133,0.7)] transition-opacity duration-300 ${
                  isHovered || eyeEmotion === 'happy' ? 'opacity-95' : 'opacity-40'
                }`}
              />
              <div
                className={`absolute bottom-0.5 right-1.5 w-2 h-1 rounded-full bg-rose-400/60 blur-[0.8px] shadow-[0_0_6px_rgba(251,113,133,0.7)] transition-opacity duration-300 ${
                  isHovered || eyeEmotion === 'happy' ? 'opacity-95' : 'opacity-40'
                }`}
              />

              {/* ===================================== */}
              {/* FACE: EYES & CUTE SMILING MOUTH       */}
              {/* ===================================== */}
              <div
                ref={eyesRef}
                className="flex flex-col items-center justify-center transition-transform duration-150 ease-out z-10"
              >
                <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                  {/* LEFT EYE */}
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full flex items-center justify-center overflow-visible">
                    {isBlinking ? (
                      <div className="w-full h-full flex items-center justify-center anim-nemo-blink-spring">
                        <div
                          className="w-[88%] h-[44%] rounded-b-full border-b-[2.6px] border-cyan-200 anim-nemo-neon-blink"
                          style={{
                            filter: 'drop-shadow(0 0 3px #00f0ff)',
                          }}
                        />
                      </div>
                    ) : (
                      <div className="relative w-full h-full rounded-full flex items-center justify-center anim-nemo-cute-float">
                        <div
                          className="relative w-full h-full rounded-full border border-cyan-200/90 overflow-hidden anim-nemo-neon-eye"
                          style={{
                            background: 'radial-gradient(circle at 45% 38%, #ffffff 0%, #a5f3fc 22%, #00f0ff 52%, #0284c7 80%, #034975 100%)',
                            boxShadow: '0 0 7px #00f0ff, inset 0 0 4px #ffffff',
                          }}
                        >
                          {/* Spinning Holographic Quantum Ring */}
                          <div
                            className="absolute inset-[8%] rounded-full border border-dotted border-cyan-200/50 anim-nemo-holo-ring pointer-events-none"
                          />
                          {/* Cheerful Happy Bottom Light Reflection Smile Arc */}
                          <div
                            className="absolute bottom-[10%] inset-x-[15%] h-[36%] rounded-b-full border-b-[2px] border-white pointer-events-none anim-nemo-smile-arc"
                            style={{
                              boxShadow: '0 1px 3px rgba(255,255,255,0.9)',
                            }}
                          />
                          {/* Primary Specular Twinkle Gleam (Top-Left Starlet) */}
                          <div className="absolute top-[14%] left-[17%] w-[30%] h-[30%] rounded-full bg-white shadow-[0_0_3px_#ffffff] anim-nemo-star-gleam pointer-events-none" />
                          {/* Secondary Specular Micro Starlet Fleck */}
                          <div className="absolute bottom-[20%] right-[19%] w-[16%] h-[16%] rounded-full bg-cyan-100 shadow-[0_0_2px_#a5f3fc] anim-nemo-fleck-orbit pointer-events-none" />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* RIGHT EYE */}
                  <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full flex items-center justify-center overflow-visible">
                    {isBlinking ? (
                      <div className="w-full h-full flex items-center justify-center anim-nemo-blink-spring">
                        <div
                          className="w-[88%] h-[44%] rounded-b-full border-b-[2.6px] border-cyan-200 anim-nemo-neon-blink"
                          style={{
                            filter: 'drop-shadow(0 0 3px #00f0ff)',
                          }}
                        />
                      </div>
                    ) : (
                      <div className="relative w-full h-full rounded-full flex items-center justify-center anim-nemo-cute-float">
                        <div
                          className="relative w-full h-full rounded-full border border-cyan-200/90 overflow-hidden anim-nemo-neon-eye"
                          style={{
                            background: 'radial-gradient(circle at 45% 38%, #ffffff 0%, #a5f3fc 22%, #00f0ff 52%, #0284c7 80%, #034975 100%)',
                            boxShadow: '0 0 7px #00f0ff, inset 0 0 4px #ffffff',
                          }}
                        >
                          {/* Spinning Holographic Quantum Ring */}
                          <div
                            className="absolute inset-[8%] rounded-full border border-dotted border-cyan-200/50 anim-nemo-holo-ring pointer-events-none"
                          />
                          {/* Cheerful Happy Bottom Light Reflection Smile Arc */}
                          <div
                            className="absolute bottom-[10%] inset-x-[15%] h-[36%] rounded-b-full border-b-[2px] border-white pointer-events-none anim-nemo-smile-arc"
                            style={{
                              boxShadow: '0 1px 3px rgba(255,255,255,0.9)',
                            }}
                          />
                          {/* Primary Specular Twinkle Gleam (Top-Left Starlet) */}
                          <div className="absolute top-[14%] left-[17%] w-[30%] h-[30%] rounded-full bg-white shadow-[0_0_3px_#ffffff] anim-nemo-star-gleam pointer-events-none" />
                          {/* Secondary Specular Micro Starlet Fleck */}
                          <div className="absolute bottom-[20%] right-[19%] w-[16%] h-[16%] rounded-full bg-cyan-100 shadow-[0_0_2px_#a5f3fc] anim-nemo-fleck-orbit pointer-events-none" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* CUTE SMILING MOUTH */}
                <div className="mt-0.5 flex items-center justify-center">
                  <svg viewBox="0 0 20 10" className="w-3.5 h-1.5 overflow-visible drop-shadow-[0_0_6px_#22d3ee]">
                    <path
                      d="M 3 2 C 6 8, 14 8, 17 2"
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* Micro Antennas / Gyro Ear Nodes on sides */}
            <div className="absolute -left-0.5 top-1/2 -translate-y-1/2 w-1 h-2 rounded-l-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
            <div className="absolute -right-0.5 top-1/2 -translate-y-1/2 w-1 h-2 rounded-r-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />

            {/* Bottom Grip / Thruster Vent */}
            <div className="absolute bottom-1 w-3.5 h-1 rounded-full bg-cyan-400/80 shadow-[0_0_6px_#22d3ee] z-10 flex items-center justify-center">
              <div className="w-1.5 h-0.5 bg-white rounded-full animate-pulse" />
            </div>
          </div>
        </button>

        {/* Floating Tooltip Pill (viewport-edge aware so it never overflows left or bottom) */}
        {(isHovered || isDragging) && (
          <div
            className={`absolute ${
              isNearBottom ? 'bottom-full mb-3' : 'top-full mt-3'
            } ${
              isNearLeft ? 'left-0' : 'right-0'
            } w-max max-w-[min(300px,calc(100vw-28px))] bg-[#080B16]/95 backdrop-blur-md border border-cyan-500/60 px-3.5 py-2 rounded-2xl shadow-2xl flex items-center gap-3 pointer-events-none transition-opacity animate-in fade-in zoom-in-95 z-30`}
          >
            <div className="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-300 flex items-center justify-center border border-cyan-400/30 shadow-xs shrink-0">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="text-left min-w-0">
              <div className="text-[11.5px] font-bold text-white flex items-center gap-1.5 font-mono flex-wrap">
                <span>Nemo — AI Physics Tutor</span>
                <span className="text-[10px] text-cyan-300 font-normal">• Online</span>
              </div>
              <div className="text-[9.5px] text-zinc-300 mt-0.5 leading-snug whitespace-normal">
                Click Nemo to ask doubts, explore 3D calculus & step-by-step solutions
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const DraggableAiTutorFab = React.memo(DraggableAiTutorFabComponent);
