import React from 'react';
import { motion } from 'motion/react';
import { Volume2, VolumeX, Sparkles, Zap, Mic } from 'lucide-react';

interface AudioWaveformVisualizerProps {
  isPlaying?: boolean;
  isListening?: boolean;
  isStreaming?: boolean;
  audioLevel?: number; // 0 to 100
  voiceName?: string;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  onTogglePlay?: () => void;
  className?: string;
}

export const AudioWaveformVisualizer: React.FC<AudioWaveformVisualizerProps> = ({
  isPlaying = false,
  isListening = false,
  isStreaming = false,
  audioLevel = 0,
  voiceName = 'Neural',
  size = 'md',
  showLabel = true,
  onTogglePlay,
  className = '',
}) => {
  // 7 frequency bars with individual heights and animation delays
  const bars = [
    { minHeight: 4, maxHeight: 22, duration: 0.45, delay: 0.05, factor: 0.7 },
    { minHeight: 6, maxHeight: 28, duration: 0.35, delay: 0.15, factor: 0.9 },
    { minHeight: 8, maxHeight: 34, duration: 0.55, delay: 0.25, factor: 1.2 },
    { minHeight: 10, maxHeight: 38, duration: 0.4, delay: 0.1, factor: 1.4 },
    { minHeight: 8, maxHeight: 32, duration: 0.5, delay: 0.3, factor: 1.1 },
    { minHeight: 6, maxHeight: 26, duration: 0.38, delay: 0.18, factor: 0.85 },
    { minHeight: 4, maxHeight: 18, duration: 0.48, delay: 0.08, factor: 0.65 },
  ];

  const barWidth = size === 'sm' ? 'w-1' : size === 'lg' ? 'w-1.5' : 'w-1';
  const containerHeight = size === 'sm' ? 'h-6' : size === 'lg' ? 'h-9' : 'h-7';

  return (
    <div
      className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border transition-all duration-300 ${
        isListening
          ? 'bg-gradient-to-r from-emerald-950/70 via-teal-950/60 to-cyan-950/70 border-emerald-500/50 shadow-md shadow-emerald-500/20'
          : isPlaying || isStreaming
          ? 'bg-gradient-to-r from-cyan-950/60 via-indigo-950/50 to-purple-950/60 border-cyan-500/50 shadow-md shadow-cyan-500/20'
          : 'bg-[#0E101A] border-white/[0.08] text-zinc-400'
      } ${className}`}
    >
      {/* Speaker / Mic / Sparkle Status Icon */}
      <div className="relative flex items-center justify-center">
        {isListening ? (
          <Mic className="w-4 h-4 text-emerald-400 animate-pulse" />
        ) : isPlaying ? (
          <Volume2 className="w-4 h-4 text-cyan-400 animate-pulse" />
        ) : (
          <VolumeX className="w-4 h-4 text-zinc-500" />
        )}
        {(isPlaying || isListening) && (
          <span
            className={`absolute -top-1 -right-1 w-2 h-2 rounded-full animate-ping ${
              isListening ? 'bg-emerald-400' : 'bg-cyan-400'
            }`}
          />
        )}
      </div>

      {/* Animated CSS Audio Waveform Bars (composited scaleY, zero layout thrash) */}
      <div className={`flex items-end gap-1 ${containerHeight} px-1 py-0.5`}>
        {bars.map((bar, idx) => {
          const safeLevel = Number.isFinite(audioLevel) ? Math.max(0, Math.min(100, audioLevel)) : 0;
          const minScale = Math.max(0.14, bar.minHeight / 38);
          const maxScale = Math.min(1, bar.maxHeight / 38);
          const micScale = Math.min(
            maxScale,
            Math.max(minScale, (safeLevel / 100) * maxScale * bar.factor + 0.14)
          );

          return (
            <motion.div
              key={idx}
              className={`${barWidth} h-full origin-bottom rounded-full ${
                isListening
                  ? 'bg-gradient-to-t from-emerald-500 via-teal-400 to-cyan-300 shadow-xs shadow-emerald-400/40'
                  : isPlaying
                  ? 'bg-gradient-to-t from-cyan-500 via-teal-400 to-indigo-400 shadow-xs shadow-cyan-400/40'
                  : 'bg-zinc-700/60'
              }`}
              animate={
                isListening
                  ? {
                      scaleY: safeLevel > 5 ? micScale : [minScale, Math.min(1, minScale + 0.18), minScale],
                    }
                  : isPlaying
                  ? {
                      scaleY: [
                        minScale,
                        maxScale,
                        Math.min(1, minScale + 0.12),
                        maxScale * 0.8,
                        minScale,
                      ],
                    }
                  : {
                      scaleY: minScale,
                    }
              }
              transition={
                isListening
                  ? {
                      duration: 0.15,
                      ease: 'linear',
                    }
                  : isPlaying
                  ? {
                      duration: bar.duration,
                      repeat: Infinity,
                      repeatType: 'reverse',
                      ease: 'easeInOut',
                      delay: bar.delay,
                    }
                  : {
                      duration: 0.25,
                    }
              }
            />
          );
        })}
      </div>

      {/* Synchronized Status Label */}
      {showLabel && (
        <div className="flex flex-col text-left pl-1 border-l border-white/[0.1] leading-tight">
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
              isListening
                ? 'text-emerald-300'
                : isPlaying
                ? 'text-cyan-300'
                : isStreaming
                ? 'text-amber-300'
                : 'text-zinc-400'
            }`}
          >
            {isListening ? (
              <>
                <Zap className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
                <span>Listening...</span>
              </>
            ) : isPlaying ? (
              <>
                <Zap className="w-2.5 h-2.5 text-cyan-400 animate-spin" />
                <span>Voice Active</span>
              </>
            ) : isStreaming ? (
              <>
                <Sparkles className="w-2.5 h-2.5 text-amber-400 animate-pulse" />
                <span>Streaming Audio</span>
              </>
            ) : (
              <span>Voice Ready</span>
            )}
          </span>
          <span className="text-[9px] text-zinc-400 font-mono">
            {isListening ? 'Speak your doubt' : `${voiceName} • ${isPlaying ? 'Speaking...' : 'Standby'}`}
          </span>
        </div>
      )}
    </div>
  );
};
