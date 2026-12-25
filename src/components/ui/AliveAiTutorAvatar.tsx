import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrainCircuit, Mic, Volume2 } from 'lucide-react';
import { useDevicePerformance } from '../../utils/devicePerformance';
import { NEMO_THEMES, type NemoThemeId } from '../../utils/nemoTheme';
import { NemoOrbBody } from './NemoOrbBody';

export type TutorFaceReaction =
  | 'idle'
  | 'happy'
  | 'listening'
  | 'thinking'
  | 'answering'
  | 'speaking'
  | 'surprised';

export interface AliveAiTutorAvatarProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  reaction?: TutorFaceReaction;
  isListening?: boolean;
  isThinking?: boolean;
  isAnswering?: boolean;
  isSpeaking?: boolean;
  isSurprised?: boolean;
  isHappy?: boolean;
  interactive?: boolean;
  showHalo?: boolean;
  showOrbitRing?: boolean;
  showStatusBadge?: boolean;
  statusText?: string;
  accentThemeId?: NemoThemeId;
  className?: string;
  onClick?: () => void;
}

const AliveAiTutorAvatarComponent: React.FC<AliveAiTutorAvatarProps> = ({
  size = 'md',
  reaction,
  isListening = false,
  isThinking = false,
  isAnswering = false,
  isSpeaking = false,
  isSurprised = false,
  isHappy,
  interactive = true,
  showHalo = true,
  showOrbitRing = true,
  showStatusBadge = false,
  statusText,
  accentThemeId = 'ocean',
  className = '',
  onClick,
}) => {
  const accentTheme = NEMO_THEMES[accentThemeId] || NEMO_THEMES.ocean;
  const { isLowEnd, isCoarsePointer, prefersReducedMotion } = useDevicePerformance();

  const effectiveReaction: TutorFaceReaction =
    reaction ||
    (isSurprised
      ? 'surprised'
      : isSpeaking
      ? 'speaking'
      : isAnswering
      ? 'answering'
      : isThinking
      ? 'thinking'
      : isListening
      ? 'listening'
      : isHappy !== false
      ? 'happy'
      : 'idle');

  const [isBlinking, setIsBlinking] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [clickWink, setClickWink] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const sphereTiltRef = useRef<HTMLDivElement>(null);
  const visorRef = useRef<HTMLDivElement>(null);
  const eyesRef = useRef<HTMLDivElement>(null);
  const cachedRectRef = useRef<{ cx: number; cy: number; ts: number }>({ cx: 0, cy: 0, ts: 0 });
  const winkTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Natural organic blinking engine (respects prefers-reduced-motion)
  useEffect(() => {
    if (prefersReducedMotion) return;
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
        addTimer(() => {
          setIsBlinking(false);
          if (Math.random() < 0.22) {
            addTimer(() => {
              setIsBlinking(true);
              addTimer(() => setIsBlinking(false), 95);
            }, 145);
          }
        }, 125);
      }
      addTimer(triggerBlink, 3400 + Math.random() * 2600);
    };

    addTimer(triggerBlink, 3000);
    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, [prefersReducedMotion]);

  // Thinking micro-gaze animation
  useEffect(() => {
    if (effectiveReaction !== 'thinking' || prefersReducedMotion) {
      if (effectiveReaction !== 'thinking') applyGazeTransforms(0, 0, 0, 0, 0);
      return;
    }

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const wanderX = Math.sin(now / 700) * 1.4;
      const wanderY = -1.6 + Math.cos(now / 900) * 0.4;
      applyGazeTransforms(wanderX, wanderY, 3.0, wanderX * 1.8, wanderX * 0.4);
    }, 140);

    return () => clearInterval(interval);
  }, [effectiveReaction, prefersReducedMotion, applyGazeTransforms]);

  // Smooth pointer tracking (unified eyes + smile + visor parallax)
  useEffect(() => {
    if (size === 'xs' || !interactive || isLowEnd || isCoarsePointer || prefersReducedMotion) return;

    let rafId = 0;
    let lastUpdateMs = 0;
    let lastX = 0;
    let lastY = 0;

    const processPointer = () => {
      rafId = 0;
      if (!containerRef.current || isHovered || effectiveReaction === 'thinking') return;
      if (typeof document !== 'undefined' && document.hidden) return;

      try {
        const nowMs = performance.now();
        if (nowMs - cachedRectRef.current.ts > 500 || cachedRectRef.current.cx === 0) {
          const rect = containerRef.current.getBoundingClientRect();
          cachedRectRef.current = {
            cx: rect.left + rect.width / 2,
            cy: rect.top + rect.height / 2,
            ts: nowMs,
          };
        }

        const dx = lastX - cachedRectRef.current.cx;
        const dy = lastY - cachedRectRef.current.cy;
        const dist = Math.hypot(dx, dy);

        if (!Number.isFinite(dist) || dist < 1 || dist > 520) return;

        const maxOffset = size === 'sm' ? 1.8 : size === 'md' ? 2.4 : size === 'lg' ? 3.2 : 4.0;
        const falloff = Math.min(dist / 320, 1);
        const offsetX = (dx / dist) * maxOffset * falloff;
        const offsetY = (dy / dist) * maxOffset * falloff;

        applyGazeTransforms(
          offsetX,
          offsetY,
          -offsetY * 1.4,
          offsetX * 1.8,
          (dx / (window.innerWidth || 1000)) * 2.5
        );
      } catch {}
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isHovered || effectiveReaction === 'thinking') return;
      lastX = e.clientX;
      lastY = e.clientY;
      const now = performance.now();
      if (now - lastUpdateMs < 56 || rafId) return;
      lastUpdateMs = now;
      rafId = requestAnimationFrame(processPointer);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [isHovered, effectiveReaction, size, interactive, isLowEnd, isCoarsePointer, prefersReducedMotion, applyGazeTransforms]);

  useEffect(() => {
    return () => {
      if (winkTimeoutRef.current) clearTimeout(winkTimeoutRef.current);
    };
  }, []);

  const handleClick = () => {
    if (onClick) onClick();
    setClickWink(true);
    if (winkTimeoutRef.current) clearTimeout(winkTimeoutRef.current);
    winkTimeoutRef.current = setTimeout(() => setClickWink(false), 380);
  };

  // Consistent size presets (xs bumped to 32px so Nemo's identical face renders razor-sharp everywhere)
  const dimensionConfig = {
    xs: {
      sphere: 'w-8 h-8',
      pad: 'p-[1.5px]',
      halo: '-inset-1',
      ring: 'inset-[-3px]',
      innerRing: 'inset-[-1.5px]',
      star: 'w-1 h-1',
      isMicro: true,
    },
    sm: {
      sphere: 'w-11 h-11 sm:w-12 sm:h-12',
      pad: 'p-[2px]',
      halo: '-inset-1.5',
      ring: 'inset-[-4px]',
      innerRing: 'inset-[-2px]',
      star: 'w-1.5 h-1.5',
      isMicro: false,
    },
    md: {
      sphere: 'w-14 h-14 sm:w-15 sm:h-15',
      pad: 'p-[2px]',
      halo: '-inset-2',
      ring: 'inset-[-5px]',
      innerRing: 'inset-[-2.5px]',
      star: 'w-1.5 h-1.5',
      isMicro: false,
    },
    lg: {
      sphere: 'w-18 h-18 sm:w-20 sm:h-20',
      pad: 'p-[2.5px]',
      halo: '-inset-3',
      ring: 'inset-[-8px]',
      innerRing: 'inset-[-4px]',
      star: 'w-2 h-2',
      isMicro: false,
    },
    xl: {
      sphere: 'w-24 h-24 sm:w-28 sm:h-28',
      pad: 'p-[3px]',
      halo: '-inset-3.5',
      ring: 'inset-[-10px]',
      innerRing: 'inset-[-5px]',
      star: 'w-2.5 h-2.5',
      isMicro: false,
    },
  }[size];

  const isThinkingState = effectiveReaction === 'thinking';
  const isAnsweringState = effectiveReaction === 'answering' || effectiveReaction === 'speaking';
  const isListeningState = effectiveReaction === 'listening';

  const conicGradient = isThinkingState
    ? 'conic-gradient(from 180deg at 50% 50%, #c084fc 0deg, #6366f1 120deg, #ec4899 240deg, #c084fc 360deg)'
    : isListeningState
    ? 'conic-gradient(from 180deg at 50% 50%, #34d399 0deg, #22d3ee 120deg, #10b981 240deg, #34d399 360deg)'
    : `conic-gradient(from 180deg at 50% 50%, ${accentTheme.c1} 0deg, ${accentTheme.c2} 120deg, ${accentTheme.c3} 240deg, ${accentTheme.c1} 360deg)`;

  return (
    <div
      ref={containerRef}
      data-nemo-theme={accentThemeId}
      className={`relative inline-flex flex-col items-center select-none ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        applyGazeTransforms(0, 0, 0, 0, 0);
      }}
    >
      {/* Dynamic Ambient Breathing Glow Halo */}
      {showHalo && (
        <div
          aria-hidden="true"
          className={`absolute ${dimensionConfig.halo} rounded-full blur-md pointer-events-none transition-transform duration-300 ${
            isThinkingState
              ? 'bg-gradient-to-tr from-purple-500/40 via-indigo-500/30 to-pink-500/30'
              : isListeningState
              ? 'bg-gradient-to-tr from-emerald-500/40 via-cyan-400/30 to-teal-500/30'
              : 'nemo-orb-aura opacity-55'
          } ${isHovered ? 'scale-110' : ''}`}
        />
      )}

      {/* Matching 3D Gyroscopic Quantum Orbit Rings (identical sculpted style to floating orb) */}
      {showOrbitRing && size !== 'xs' && (
        <div aria-hidden="true" className="nemo-3d-stage absolute inset-0 pointer-events-none">
          <div
            className={`absolute ${dimensionConfig.ring} rounded-full border border-dashed ${
              isThinkingState
                ? 'border-purple-400/65 anim-ai-ring-spin'
                : isListeningState
                ? 'border-emerald-400/65 anim-ai-ring-spin'
                : 'nemo-gyro-ring-outer'
            }`}
          />
          <div
            className={`absolute ${dimensionConfig.innerRing} rounded-full border nemo-gyro-ring-inner`}
          />
          <div className="absolute inset-0 flex items-center justify-center" style={{ transform: 'rotateX(68deg) rotateY(16deg)' }}>
            <div
              className={`${dimensionConfig.star} rounded-full nemo-electron-3d-a`}
              style={{
                backgroundColor: isThinkingState ? '#d8b4fe' : isListeningState ? '#6ee7b7' : accentTheme.c1,
                boxShadow: `0 0 10px ${isThinkingState ? '#c084fc' : accentTheme.c1}`,
              }}
            />
          </div>
        </div>
      )}

      {/* Sculpted Unclipped Floating Side Acoustic Ear Pods & Crown Spark */}
      {size !== 'xs' && (
        <>
          <div
            aria-hidden="true"
            className="nemo-crown-node absolute -top-2 left-1/2 flex flex-col items-center pointer-events-none z-20"
          >
            <span
              className={`${size === 'xl' ? 'w-2.5 h-2.5' : 'w-1.5 h-1.5'} rounded-full border border-white/75`}
              style={{
                backgroundColor: isListeningState ? '#6ee7b7' : isThinkingState ? '#d8b4fe' : accentTheme.accentHover,
                boxShadow: `0 0 8px ${isThinkingState ? '#c084fc' : accentTheme.c1}`,
              }}
            />
            <span
              className={`${size === 'xl' ? 'h-2.5' : 'h-1.5'} w-[1.5px] -mt-0.5 rounded-full opacity-70`}
              style={{ backgroundColor: isListeningState ? '#34d399' : isThinkingState ? '#c084fc' : accentTheme.c1 }}
            />
          </div>
          <div
            aria-hidden="true"
            className={`nemo-ear-pod-left absolute ${size === 'xl' ? '-left-2 w-2.5 h-7' : '-left-1.5 w-2 h-4.5'} top-1/2 rounded-full border border-white/35 pointer-events-none z-20`}
            style={{
              background: `linear-gradient(180deg, ${accentTheme.accentHover} 0%, ${isThinkingState ? '#c084fc' : accentTheme.c1} 55%, ${accentTheme.c3} 100%)`,
              boxShadow: `0 0 8px ${accentTheme.glowRgba}`,
            }}
          />
          <div
            aria-hidden="true"
            className={`nemo-ear-pod-right absolute ${size === 'xl' ? '-right-2 w-2.5 h-7' : '-right-1.5 w-2 h-4.5'} top-1/2 rounded-full border border-white/35 pointer-events-none z-20`}
            style={{
              background: `linear-gradient(180deg, ${accentTheme.accentHover} 0%, ${isThinkingState ? '#c084fc' : accentTheme.c1} 55%, ${accentTheme.c3} 100%)`,
              boxShadow: `0 0 8px ${accentTheme.glowRgba}`,
            }}
          />
        </>
      )}

      {/* Canonical 3D Glass Sphere Shell & Face */}
      <button
        type="button"
        onClick={handleClick}
        disabled={!interactive}
        aria-label="Nemo — AI Physics Tutor Companion"
        className={`${dimensionConfig.sphere} ${dimensionConfig.pad} ${
          size === 'xs' ? '' : 'nemo-orb-shell'
        } relative rounded-full flex items-center justify-center overflow-hidden transition-transform duration-200 ${
          interactive ? 'cursor-pointer active:scale-95' : 'cursor-default'
        }`}
        style={{
          background: conicGradient,
          boxShadow: size === 'xs' ? `0 3px 10px -2px ${accentTheme.glowRgba}` : undefined,
          perspective: '650px',
        }}
      >
        <NemoOrbBody
          theme={accentTheme}
          mood={effectiveReaction}
          isHovered={isHovered}
          isBlinkingLeft={isBlinking || clickWink}
          isBlinkingRight={isBlinking}
          isMicro={dimensionConfig.isMicro}
          showInternalAurora={!dimensionConfig.isMicro && !isLowEnd}
          showCausticSheen={(size === 'lg' || size === 'xl') && !isLowEnd}
          reduceMotion={prefersReducedMotion}
          sphereTiltRef={sphereTiltRef}
          visorRef={visorRef}
          eyesRef={eyesRef}
        />
      </button>

      {/* Optional Status Badge */}
      {showStatusBadge && (
        <div
          className="mt-1.5 whitespace-nowrap bg-[#0a0e1c]/90 border px-2 py-0.5 rounded-full text-[10px] font-bold text-slate-100 shadow-sm flex items-center gap-1"
          style={{ borderColor: accentTheme.borderStrong }}
        >
          {isThinkingState ? (
            <>
              <BrainCircuit className="w-3 h-3 text-purple-400 animate-pulse" />
              <span>Thinking...</span>
            </>
          ) : isListeningState ? (
            <>
              <Mic className="w-3 h-3 text-emerald-400 animate-bounce" />
              <span>Listening...</span>
            </>
          ) : isAnsweringState ? (
            <>
              <Volume2 className="w-3 h-3" style={{ color: accentTheme.accentHover }} />
              <span>Explaining...</span>
            </>
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
              <span>{statusText || 'Nemo Online'}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const AliveAiTutorAvatar = React.memo(AliveAiTutorAvatarComponent);
