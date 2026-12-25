import React from 'react';
import { motion } from 'motion/react';
import type { NemoThemePreset } from '../../utils/nemoTheme';

export type NemoMood =
  | 'idle'
  | 'happy'
  | 'curious'
  | 'wonder'
  | 'listening'
  | 'thinking'
  | 'answering'
  | 'speaking'
  | 'surprised';

export interface NemoOrbBodyProps {
  theme: NemoThemePreset;
  mood?: NemoMood;
  isHovered?: boolean;
  isBlinkingLeft?: boolean;
  isBlinkingRight?: boolean;
  isMicro?: boolean;
  showInternalAurora?: boolean;
  showCausticSheen?: boolean;
  reduceMotion?: boolean;
  sphereTiltRef?: React.RefObject<HTMLDivElement | null>;
  visorRef?: React.RefObject<HTMLDivElement | null>;
  eyesRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Single canonical Nemo face & glass sphere body shared across:
 * - Floating draggable orb (DraggableAiTutorFab)
 * - Docked right-edge tab (DraggableAiTutorFab minimized state)
 * - Chat modal header, welcome hero, and message avatars (AliveAiTutorAvatar)
 *
 * Uses pure percentage geometry so Nemo's visor, eyes, cheeks, and smile look
 * mathematically identical at every size from 28px to 112px.
 */
export const NemoOrbBody: React.FC<NemoOrbBodyProps> = ({
  theme,
  mood = 'happy',
  isHovered = false,
  isBlinkingLeft = false,
  isBlinkingRight = false,
  isMicro = false,
  showInternalAurora = true,
  showCausticSheen = false,
  reduceMotion = false,
  sphereTiltRef,
  visorRef,
  eyesRef,
}) => {
  const isThinking = mood === 'thinking';
  const isAnswering = mood === 'answering' || mood === 'speaking';
  const isListening = mood === 'listening';
  const isSurprised = mood === 'surprised';
  const isHappy = mood === 'happy' || isHovered;
  const isCurious = mood === 'curious';

  // Keep Nemo's signature identity consistent across moods; only subtle accent shifts when thinking/listening
  const eyePrimary = isThinking ? '#c084fc' : theme.c1;
  const eyeHighlight = isThinking ? '#f0abfc' : theme.accentHover;
  const eyeDeep = isThinking ? '#7e22ce' : theme.c3;
  const eyeGlow = isThinking ? 'rgba(192, 132, 252, 0.56)' : theme.glowRgba;

  const visorBorder = isThinking
    ? 'rgba(192, 132, 252, 0.62)'
    : isListening
    ? 'rgba(52, 211, 153, 0.62)'
    : isHovered
    ? theme.accentHover
    : theme.borderStrong;

  const visorBg = isThinking
    ? 'radial-gradient(ellipse 95% 80% at 50% 24%, #1f1238 0%, #0b0618 58%, #04020b 100%)'
    : 'radial-gradient(ellipse 95% 80% at 50% 22%, rgba(22, 34, 58, 0.96) 0%, rgba(6, 11, 24, 0.98) 58%, #02050c 100%)';

  const baseGlowColor = isListening ? '#34d399' : isThinking ? '#c084fc' : theme.accentHover;

  const smilePath = isHovered || isHappy
    ? 'M 2.8 2.6 C 7.2 12.4, 20.8 12.4, 25.2 2.6'
    : isCurious
    ? 'M 5 4.2 C 9.8 9.8, 18.6 9.2, 23 3.6'
    : 'M 4 3.5 C 8.5 11.2, 19.5 11.2, 24 3.5';

  const renderEye = (blinking: boolean) => {
    if (blinking) {
      return (
        <div className="w-full h-full flex items-center justify-center anim-nemo-blink-spring">
          <div
            className="w-[88%] h-[44%] rounded-b-full anim-nemo-neon-blink"
            style={{
              borderBottomStyle: 'solid',
              borderBottomWidth: isMicro ? '1.8px' : '2.6px',
              borderColor: eyeHighlight,
              filter: `drop-shadow(0 0 3px ${eyePrimary})`,
            }}
          />
        </div>
      );
    }

    return (
      <div
        className={`relative w-full h-full rounded-full flex items-center justify-center anim-nemo-cute-float ${
          isSurprised ? 'scale-110' : ''
        } transition-transform duration-150`}
      >
        <div
          className="relative w-full h-full rounded-full border border-white/75 overflow-hidden"
          style={{
            background: `radial-gradient(circle at 45% 38%, #ffffff 0%, ${eyeHighlight} 26%, ${eyePrimary} 58%, ${eyeDeep} 94%)`,
            boxShadow: isMicro
              ? `0 0 5px ${eyeGlow}, inset 0 0 2.5px #ffffff`
              : `0 0 8px ${eyeGlow}, inset 0 0 4px #ffffff`,
          }}
        >
          {!isMicro && (
            <div className="absolute inset-[9%] rounded-full border border-dotted border-white/55 anim-nemo-holo-ring pointer-events-none" />
          )}
          {/* Signature joyful lower specular smile arc inside each eye */}
          <div
            className="absolute bottom-[10%] inset-x-[15%] h-[36%] rounded-b-full border-white pointer-events-none anim-nemo-smile-arc"
            style={{
              borderBottomStyle: 'solid',
              borderBottomWidth: isMicro ? '1.1px' : '2px',
              boxShadow: '0 1px 2px rgba(255,255,255,0.85)',
            }}
          />
          {/* Primary top-left starlet gleam */}
          <div className="absolute top-[14%] left-[17%] w-[30%] h-[30%] rounded-full bg-white shadow-[0_0_3px_#ffffff] anim-nemo-star-gleam pointer-events-none" />
          {/* Secondary micro starlet fleck */}
          <div className="absolute bottom-[20%] right-[19%] w-[16%] h-[16%] rounded-full bg-white/90 anim-nemo-fleck-orbit pointer-events-none" />
        </div>
      </div>
    );
  };

  return (
    <div
      ref={sphereTiltRef}
      className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center transition-transform duration-200"
      style={{
        background: isThinking
          ? 'radial-gradient(circle at 32% 24%, #2d184d 0%, #150b28 45%, #070312 80%, #020108 100%)'
          : `radial-gradient(circle at 32% 24%, ${theme.surfaceInput} 0%, #0b1428 45%, #040812 80%, #020308 100%)`,
        boxShadow: isThinking
          ? 'inset -3px -5px 14px rgba(192,132,252,0.52), inset 3px 3px 10px rgba(129,140,248,0.38)'
          : `inset -3px -5px 14px ${theme.glowRgba}, inset 3px 3px 10px ${theme.accentSoft}`,
      }}
    >
      {/* Internal swirling aurora core */}
      {showInternalAurora && !reduceMotion && !isMicro && (
        <div
          aria-hidden="true"
          className="nemo-orb-core-aurora absolute -inset-2 rounded-full opacity-55 pointer-events-none"
        />
      )}

      {/* Periodic diagonal glass caustic sheen sweep */}
      {showCausticSheen && !reduceMotion && !isMicro && (
        <div
          aria-hidden="true"
          className="nemo-caustic-sheen absolute -inset-y-4 w-5 bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none z-20"
        />
      )}

      {/* Top-left glossy glass dome specular highlight (percentage scaled) */}
      <div
        aria-hidden="true"
        className="absolute top-[8%] left-[12%] w-[44%] h-[26%] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 40% 30%, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.18) 52%, transparent 78%)',
          transform: 'rotate(-24deg)',
        }}
      />

      {/* Bottom inner iridescent rim bounce */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 inset-x-0 h-[28%] pointer-events-none"
        style={{
          background: `radial-gradient(ellipse at 50% 100%, ${eyeGlow} 0%, transparent 80%)`,
        }}
      />

      {/* Signature Curved Sapphire OLED Visor Plate (identical ratio at every size) */}
      <div
        ref={visorRef}
        className="relative w-[78%] h-[58%] border flex items-center justify-center overflow-hidden transition-[border-color,box-shadow] duration-200"
        style={{
          borderRadius: '34% / 44%',
          background: visorBg,
          borderColor: visorBorder,
          borderWidth: isMicro ? '1px' : '1.25px',
          boxShadow: isMicro
            ? `inset 0 0.5px 1px rgba(255,255,255,0.22), inset 0 0 6px ${eyeGlow}`
            : isHovered
            ? `0 3px 12px rgba(0,0,0,0.7), inset 0 1px 1.5px rgba(255,255,255,0.3), inset 0 0 14px ${eyeGlow}`
            : `0 2px 10px rgba(0,0,0,0.68), inset 0 1px 1px rgba(255,255,255,0.22), inset 0 0 10px ${eyeGlow}`,
        }}
      >
        {/* Curved glass top specular arc & subtle micro-scanlines */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: isMicro
              ? 'linear-gradient(162deg, rgba(255,255,255,0.16) 0%, transparent 44%)'
              : `linear-gradient(162deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 24%, transparent 44%, transparent 78%, ${theme.accentSoft} 100%), repeating-linear-gradient(0deg, transparent, transparent 2.5px, ${eyePrimary}14 2.5px, ${eyePrimary}14 3px)`,
          }}
        />

        {/* Rosy blushing cheeks (exact percentage symmetry) */}
        <div
          aria-hidden="true"
          className={`absolute bottom-[13%] left-[9%] w-[15%] h-[13%] rounded-full bg-rose-400/65 pointer-events-none transition-opacity duration-300 ${
            isMicro ? 'blur-[0.6px]' : 'blur-[1.2px]'
          } ${isHappy || isAnswering ? 'opacity-90' : 'opacity-35'}`}
        />
        <div
          aria-hidden="true"
          className={`absolute bottom-[13%] right-[9%] w-[15%] h-[13%] rounded-full bg-rose-400/65 pointer-events-none transition-opacity duration-300 ${
            isMicro ? 'blur-[0.6px]' : 'blur-[1.2px]'
          } ${isHappy || isAnswering ? 'opacity-90' : 'opacity-35'}`}
        />

        {/* Unified Eyes + Brows + Smile Container (always move together harmoniously during gaze!) */}
        <div
          ref={eyesRef}
          className="relative w-full h-full flex flex-col items-center justify-center transition-transform duration-150 ease-out z-10"
        >
          {/* Subtle expressive micro-brows (gives Nemo unmistakable Pixar-like curiosity & warmth) */}
          {!isMicro && (
            <div className="w-full flex items-center justify-center gap-[22%] mb-[3%] pointer-events-none">
              <div
                className="w-[18%] h-[2px] rounded-full transition-transform duration-200"
                style={{
                  backgroundColor: eyeHighlight,
                  opacity: isHappy || isCurious || isThinking || isSurprised ? 0.8 : 0.42,
                  boxShadow: `0 0 4px ${eyeGlow}`,
                  transform: isSurprised
                    ? 'translateY(-2px) rotate(-10deg)'
                    : isThinking
                    ? 'translateY(-1px) rotate(12deg)'
                    : isCurious
                    ? 'translateY(-1.5px) rotate(-14deg)'
                    : isHappy
                    ? 'translateY(-1px) rotate(-6deg)'
                    : 'rotate(-4deg)',
                }}
              />
              <div
                className="w-[18%] h-[2px] rounded-full transition-transform duration-200"
                style={{
                  backgroundColor: eyeHighlight,
                  opacity: isHappy || isCurious || isThinking || isSurprised ? 0.8 : 0.42,
                  boxShadow: `0 0 4px ${eyeGlow}`,
                  transform: isSurprised
                    ? 'translateY(-2px) rotate(10deg)'
                    : isThinking
                    ? 'translateY(0px) rotate(-6deg)'
                    : isCurious
                    ? 'translateY(0px) rotate(4deg)'
                    : isHappy
                    ? 'translateY(-1px) rotate(6deg)'
                    : 'rotate(4deg)',
                }}
              />
            </div>
          )}

          {/* Eyes Row */}
          <div className="w-full flex items-center justify-center gap-[15%]">
            <div className="w-[29%] aspect-square rounded-full flex items-center justify-center overflow-visible">
              {renderEye(isBlinkingLeft)}
            </div>
            <div className="w-[29%] aspect-square rounded-full flex items-center justify-center overflow-visible">
              {renderEye(isBlinkingRight)}
            </div>
          </div>

          {/* Luminous Mouth / Smile Row */}
          <div className="w-full flex items-center justify-center mt-[6%]">
            {isAnswering ? (
              <svg
                viewBox="0 0 28 14"
                className="w-[34%] h-auto overflow-visible"
                style={{
                  filter: `drop-shadow(0 0 ${isMicro ? '2px' : '4px'} ${eyePrimary}) drop-shadow(0 0 1px rgba(255,255,255,0.85))`,
                }}
              >
                <motion.path
                  animate={
                    reduceMotion
                      ? undefined
                      : {
                          d: [
                            'M 4 3.5 C 8 10.5, 20 10.5, 24 3.5',
                            'M 4 4.5 C 8 13, 20 13, 24 4.5',
                            'M 4 3.5 C 8 10.5, 20 10.5, 24 3.5',
                          ],
                        }
                  }
                  transition={{ repeat: Infinity, duration: 0.36, ease: 'easeInOut' }}
                  d="M 4 3.5 C 8 10.5, 20 10.5, 24 3.5"
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
            ) : isThinking ? (
              <div
                className="w-[10%] aspect-square rounded-full bg-purple-200"
                style={{ boxShadow: '0 0 4px #c084fc' }}
              />
            ) : isListening ? (
              <div className="flex items-center justify-center gap-[12%] w-[26%] aspect-[2.2/1]">
                <span className="w-[22%] h-[60%] bg-emerald-400 rounded-full animate-pulse" />
                <span className="w-[22%] h-full bg-emerald-300 rounded-full animate-pulse" />
                <span className="w-[22%] h-[60%] bg-emerald-400 rounded-full animate-pulse" />
              </div>
            ) : isSurprised ? (
              <div
                className="w-[12%] aspect-square rounded-full border border-white/90 bg-slate-900/50"
                style={{ boxShadow: `0 0 4px ${eyePrimary}` }}
              />
            ) : (
              <svg
                viewBox="0 0 28 14"
                className={`w-[34%] h-auto overflow-visible transition-transform duration-200 ${
                  isHovered ? 'scale-110' : 'scale-100'
                }`}
                style={{
                  filter: `drop-shadow(0 0 ${isMicro ? '2px' : '4.5px'} ${eyePrimary}) drop-shadow(0 0 1px rgba(255,255,255,0.85))`,
                }}
              >
                <motion.path
                  animate={
                    reduceMotion || isMicro
                      ? undefined
                      : isHovered
                      ? { d: 'M 2.8 2.6 C 7.2 12.4, 20.8 12.4, 25.2 2.6' }
                      : {
                          d: [
                            smilePath,
                            isCurious
                              ? 'M 4.6 4 C 9.8 10.6, 18.6 9.8, 23.4 3.4'
                              : 'M 3.2 3 C 8 12.2, 20 12.2, 24.8 3',
                            smilePath,
                          ],
                        }
                  }
                  transition={
                    isHovered
                      ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                      : { repeat: Infinity, duration: 3.6, ease: 'easeInOut' }
                  }
                  d={smilePath}
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Base hover-core thruster rim light */}
      <div
        aria-hidden="true"
        className="absolute bottom-[5%] w-[26%] h-[4%] rounded-full opacity-90 z-10"
        style={{ backgroundColor: baseGlowColor, boxShadow: `0 0 8px ${eyePrimary}` }}
      />
    </div>
  );
};
