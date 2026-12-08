import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Sparkles, X } from 'lucide-react';

interface OnboardingScreenProps {
  onComplete: (name: string) => void;
  onClose?: () => void;
  currentName?: string;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onComplete, onClose, currentName = '' }) => {
  const [name, setName] = useState(currentName);
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
    if (currentName) {
      setName(currentName);
    }
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, [currentName]);

  const handleConfirm = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      localStorage.setItem('ai_physics_user_name', trimmed);
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }
    onComplete(trimmed);
  };

  if (!mounted) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] w-screen h-screen bg-[#070709] flex flex-col items-center justify-center p-4 select-none"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' && currentName && onClose) {
          onClose();
        }
      }}
    >
      {/* Dynamic Background (pre-softened radial gradient to avoid expensive GPU blur passes) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(99, 102, 241, 0.16) 0%, rgba(99, 102, 241, 0.04) 45%, transparent 72%)',
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-20 pointer-events-none" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#0E1018]/95 border border-white/[0.08] p-8 rounded-3xl backdrop-blur-md relative z-10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {Boolean(currentName) && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-6 right-6 p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition-colors cursor-pointer"
            title="Close Profile"
            aria-label="Close Profile"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center mb-6 shadow-lg shadow-indigo-500/20">
          <Sparkles className="w-6 h-6 text-white" />
        </div>

        <h1 className="text-3xl font-bold text-white mb-2">Welcome to AI Physics Lab</h1>
        <p className="text-zinc-400 mb-8 leading-relaxed">
          Before we begin your interactive 3D physics journey, what should Nemo, your AI Tutor, call you?
        </p>

        {/* Div container preventing any native browser form submit and page reload */}
        <div className="space-y-4">
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                // Prevent bubbling to global window hotkeys and handle Enter safely
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleConfirm();
                }
              }}
              placeholder="Enter your name..."
              required
              autoFocus
              autoComplete="name"
              spellCheck={false}
              className="w-full bg-white/[0.03] border border-white/[0.1] rounded-xl px-5 py-4 text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors text-lg"
            />
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={!name.trim()}
            className="w-full bg-white text-black font-semibold rounded-xl px-5 py-4 flex items-center justify-center gap-2 hover:bg-zinc-200 active:scale-[0.98] transition-[background-color,transform] disabled:opacity-50 disabled:cursor-not-allowed group cursor-pointer"
          >
            <span>Start Learning</span>
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </button>

          <button
            type="button"
            onClick={() => {
              const guestName = 'Physics Scholar';
              try {
                localStorage.setItem('ai_physics_user_name', guestName);
              } catch {}
              onComplete(guestName);
            }}
            className="w-full py-2.5 text-xs text-zinc-400 hover:text-white transition font-medium text-center cursor-pointer"
          >
            Skip and explore as Guest →
          </button>
        </div>
      </motion.div>
    </div>
  );
};
