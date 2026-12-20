import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PhysicsConcept } from '../../types';
import {
  Send,
  Square,
  X,
  RotateCcw,
  Camera,
  Copy,
  Check,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Play,
  Pause,
  Home,
  BookOpen,
  FileText,
  LineChart,
  HelpCircle,
  Compass,
  Award,
  Grid3X3,
  MoveUpRight,
  Maximize2,
  Calculator,
  ChevronDown,
  RefreshCw,
} from 'lucide-react';
import { MathMarkdown } from './MathMarkdown';
import { AliveAiTutorAvatar } from './AliveAiTutorAvatar';
import { captureLive3dScreen } from '../../utils/canvasCapture';
import { copyToClipboard } from '../../utils/clipboard';
import {
  detectNemoCommand,
  ExecutedNemoAction,
  LabTabKey,
  ModalType,
  SimControlAction,
} from '../../utils/nemoCommandEngine';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string | null;
  actionLabel?: string;
  isError?: boolean;
  retryPrompt?: string;
  timestamp?: number;
}

interface AiPhysicsTutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConcept: PhysicsConcept;
  currentParams: Record<string, number>;
  userName?: string;
  allConcepts?: PhysicsConcept[];
  initialQuestion?: string;
  initialScreenImage?: string | null;
  onClearInitialQuestion?: () => void;
  onSelectConcept?: (concept: PhysicsConcept) => void;
  currentView?: 'home' | 'lab' | 'arena';
  onNavigateTab?: (tab: LabTabKey) => void;
  onSetView?: (view: 'home' | 'lab' | 'arena') => void;
  onScrollToSection?: (sectionId: string) => void;
  onOpenFormulaHub?: () => void;
  onOpenPdfModal?: (chapterId?: string) => void;
  onOpenSyllabusDirectory?: () => void;
  onOpenAnalytics?: () => void;
  onOpenTutorial?: () => void;
  onOpenShortcuts?: () => void;
  onTogglePlay?: () => void;
  onResetSimulation?: () => void;
  onToggleVectors?: () => void;
  onToggleGrid?: () => void;
  onToggleTrajectory?: () => void;
  onToggleFocusMode?: () => void;
  onChangeSpeed?: (speed: number) => void;
  onChangeParam?: (key: string, value: number) => void;
  isPlaying?: boolean;
  showVectors?: boolean;
  showGrid?: boolean;
  showTrajectory?: boolean;
  isFocusMode?: boolean;
  speed?: number;
  activeLabTab?: string;
}

const CHAT_STORAGE_KEY = 'nemo_tutor_chat_v1';
const MAX_SAVED_MESSAGES = 30;

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function stripControlTags(text: string): string {
  return text
    .replace(/\[\[NAVIGATE:\s*[^\]]+\]\]/gi, '')
    .replace(/\[\[CONTROL:\s*[^\]]+\]\]/gi, '')
    .trim();
}

function loadSavedMessages(): ChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
      .slice(-MAX_SAVED_MESSAGES)
      .map((m: any) => ({
        id: typeof m.id === 'string' ? m.id : makeId(),
        role: m.role,
        text: m.text,
        actionLabel: typeof m.actionLabel === 'string' ? m.actionLabel : undefined,
        timestamp: typeof m.timestamp === 'number' ? m.timestamp : undefined,
      }));
  } catch {
    return [];
  }
}

export const AiPhysicsTutorModal: React.FC<AiPhysicsTutorModalProps> = ({
  isOpen,
  onClose,
  currentConcept,
  currentParams,
  userName,
  allConcepts = [],
  initialQuestion,
  initialScreenImage,
  onClearInitialQuestion,
  onSelectConcept,
  currentView = 'lab',
  onNavigateTab,
  onSetView,
  onScrollToSection,
  onOpenFormulaHub,
  onOpenPdfModal,
  onOpenSyllabusDirectory,
  onOpenAnalytics,
  onOpenTutorial,
  onOpenShortcuts,
  onTogglePlay,
  onResetSimulation,
  onToggleVectors,
  onToggleGrid,
  onToggleTrajectory,
  onToggleFocusMode,
  onChangeSpeed,
  onChangeParam,
  isPlaying = true,
  showVectors = true,
  showGrid = true,
  showTrajectory = true,
  isFocusMode = false,
  speed = 1,
  activeLabTab,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedMessages());
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isControlsOpen, setIsControlsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollAreaRef = useRef<HTMLElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const initialHandledRef = useRef<string>('');
  const userNearBottomRef = useRef<boolean>(true);

  // Save chat history cleanly (excluding base64 screenshots to protect quota)
  useEffect(() => {
    try {
      const compact = messages
        .filter((m) => m.text.trim().length > 0 && !m.isError)
        .slice(-MAX_SAVED_MESSAGES)
        .map(({ id, role, text, actionLabel, timestamp }) => ({
          id,
          role,
          text,
          actionLabel,
          timestamp,
        }));
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore storage errors gracefully
    }
  }, [messages]);

  // Auto-resize composer textarea (1–4 comfortable lines)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 120);
    el.style.height = `${Math.max(40, nextHeight)}px`;
  }, [inputText, isOpen]);

  // Smart scroll: stick to bottom only when student hasn't scrolled up to read earlier steps
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
    userNearBottomRef.current = true;
    setShowScrollBottom(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (userNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages, isOpen, isStreaming]);

  const handleScroll = useCallback(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    userNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && messages.length > 0);
  }, [messages.length]);

  // Stop any browser speech synthesis cleanly
  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setSpeakingId(null);
  }, []);

  // Focus input when opened & jump cleanly to latest message
  useEffect(() => {
    if (isOpen) {
      userNearBottomRef.current = true;
      const t = window.setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
        textareaRef.current?.focus();
      }, 160);
      return () => window.clearTimeout(t);
    } else {
      setIsControlsOpen(false);
      stopSpeaking();
    }
  }, [isOpen, stopSpeaking]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopSpeaking();
    };
  }, [stopSpeaking]);

  // Escape key closes controls drawer first, then modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isControlsOpen) {
          setIsControlsOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isControlsOpen, onClose]);

  const executeControlAction = useCallback(
    (action: SimControlAction): string => {
      switch (action) {
        case 'play':
          if (!isPlaying) onTogglePlay?.();
          return 'Started simulation';
        case 'pause':
          if (isPlaying) onTogglePlay?.();
          return 'Paused simulation';
        case 'toggle_play':
          onTogglePlay?.();
          return isPlaying ? 'Paused simulation' : 'Resumed simulation';
        case 'reset':
          onResetSimulation?.();
          return 'Reset simulation';
        case 'speed_up':
          onChangeSpeed?.(Math.min(2, Number((speed + 0.25).toFixed(2))));
          return 'Increased simulation speed';
        case 'slow_down':
          onChangeSpeed?.(Math.max(0.25, Number((speed - 0.25).toFixed(2))));
          return 'Slowed down simulation';
        case 'toggle_vectors':
          onToggleVectors?.();
          return showVectors ? 'Hid force vectors' : 'Showed force vectors';
        case 'toggle_grid':
          onToggleGrid?.();
          return showGrid ? 'Hid reference grid' : 'Showed reference grid';
        case 'toggle_trajectory':
          onToggleTrajectory?.();
          return showTrajectory ? 'Hid trajectory path' : 'Showed trajectory path';
        case 'toggle_focus':
          onToggleFocusMode?.();
          return isFocusMode ? 'Exited focus mode' : 'Entered focus mode';
      }
    },
    [
      isPlaying,
      showVectors,
      showGrid,
      showTrajectory,
      isFocusMode,
      speed,
      onTogglePlay,
      onResetSimulation,
      onChangeSpeed,
      onToggleVectors,
      onToggleGrid,
      onToggleTrajectory,
      onToggleFocusMode,
    ]
  );

  const executeModalAction = useCallback(
    (modal: ModalType): string => {
      switch (modal) {
        case 'formula_hub':
          onOpenFormulaHub?.();
          return 'Opened Formula Hub';
        case 'pdf_modal':
          onOpenPdfModal?.(currentConcept.chapterId);
          return 'Opened PDF Notes';
        case 'syllabus_directory':
          onOpenSyllabusDirectory?.();
          return 'Opened Syllabus Directory';
        case 'analytics':
          onOpenAnalytics?.();
          return 'Opened Analytics';
        case 'shortcuts':
          onOpenShortcuts?.();
          return 'Opened Keyboard Shortcuts';
        case 'tutorial':
          onOpenTutorial?.();
          return 'Started App Tour';
      }
    },
    [
      currentConcept.chapterId,
      onOpenAnalytics,
      onOpenFormulaHub,
      onOpenPdfModal,
      onOpenShortcuts,
      onOpenSyllabusDirectory,
      onOpenTutorial,
    ]
  );

  const runServerTags = useCallback(
    (rawText: string): string | undefined => {
      const labels: string[] = [];

      const navMatches = Array.from(rawText.matchAll(/\[\[NAVIGATE:\s*([^\]]+)\]\]/gi));
      for (const m of navMatches) {
        const target = m[1].trim().toLowerCase();
        if (target === 'home') {
          onSetView?.('home');
          labels.push('Opened Home');
        } else if (target === 'arena' || target === 'quiz') {
          onSetView?.('arena');
          labels.push('Opened Quiz Arena');
        } else if (target === 'syllabus') {
          onOpenSyllabusDirectory?.();
          labels.push('Opened Syllabus');
        } else if (target === 'formula-hub' || target === 'formulas') {
          onOpenFormulaHub?.();
          labels.push('Opened Formula Hub');
        } else if (target === 'pdf') {
          onOpenPdfModal?.(currentConcept.chapterId);
          labels.push('Opened PDF Notes');
        } else if (target === 'analytics') {
          onOpenAnalytics?.();
          labels.push('Opened Analytics');
        } else if (target === '3d') {
          onSetView?.('lab');
          onScrollToSection?.('section-viewport');
          labels.push('Focused 3D Lab');
        } else if (['controls', 'graphs', 'equations', 'coaching', 'jee', 'questions'].includes(target)) {
          onNavigateTab?.(target as LabTabKey);
          labels.push(`Opened ${target.charAt(0).toUpperCase() + target.slice(1)}`);
        }
      }

      const ctrlMatches = Array.from(rawText.matchAll(/\[\[CONTROL:\s*([^\]]+)\]\]/gi));
      for (const m of ctrlMatches) {
        const target = m[1].trim().toLowerCase();
        if (target === 'play') labels.push(executeControlAction('play'));
        else if (target === 'pause') labels.push(executeControlAction('pause'));
        else if (target === 'reset') labels.push(executeControlAction('reset'));
        else if (target === 'vectors') labels.push(executeControlAction('toggle_vectors'));
        else if (target === 'grid') labels.push(executeControlAction('toggle_grid'));
        else if (target === 'trajectory') labels.push(executeControlAction('toggle_trajectory'));
        else if (target === 'focus') labels.push(executeControlAction('toggle_focus'));
      }

      return labels.length > 0 ? labels.join(' · ') : undefined;
    },
    [
      currentConcept.chapterId,
      executeControlAction,
      onNavigateTab,
      onOpenAnalytics,
      onOpenFormulaHub,
      onOpenPdfModal,
      onOpenSyllabusDirectory,
      onScrollToSection,
      onSetView,
    ]
  );

  const handleStopGenerating = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleSend = useCallback(
    async (overrideText?: string, overrideImage?: string | null) => {
      const rawText = (overrideText ?? inputText).trim();
      const imageToSend = overrideImage !== undefined ? overrideImage : attachedImage;
      if (!rawText || isStreaming) return;

      setInputText('');
      setAttachedImage(null);
      setIsControlsOpen(false);
      stopSpeaking();
      userNearBottomRef.current = true;
      setShowScrollBottom(false);

      const userMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        text: rawText,
        imagePreview: imageToSend || null,
        timestamp: Date.now(),
      };
      const priorHistory = messages
        .filter((m) => !m.isError && m.text.trim().length > 0)
        .slice(-10)
        .map((m) => ({
          role: m.role,
          text: m.text,
        }));
      setMessages((prev) => [...prev, userMsg]);

      // Check local natural-language app navigation / simulation commands first (instant!)
      const cmd = detectNemoCommand(rawText, {
        currentConcept,
        currentParams,
        allConcepts,
        currentView,
        activeTab: activeLabTab,
        isPlaying,
        showVectors,
        showGrid,
        showTrajectory,
        isFocusMode,
        speed,
        userName,
      });

      if (cmd.isCommand && cmd.confidence >= 0.72 && !imageToSend) {
        let actionTaken: ExecutedNemoAction | undefined;
        let replyLabel = cmd.actionLabel;

        if (cmd.targetConcept && onSelectConcept) {
          onSelectConcept(cmd.targetConcept);
          replyLabel = `Switched to ${cmd.targetConcept.title}`;
          actionTaken = {
            id: makeId(),
            type: 'switch_concept',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        } else if (cmd.targetView && onSetView) {
          onSetView(cmd.targetView);
          replyLabel =
            cmd.targetView === 'home'
              ? 'Opened Home'
              : cmd.targetView === 'arena'
                ? 'Opened Quiz Arena'
                : 'Opened 3D Lab';
          actionTaken = {
            id: makeId(),
            type: 'navigate_view',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        } else if (cmd.targetTab && onNavigateTab) {
          onNavigateTab(cmd.targetTab);
          replyLabel = `Opened ${cmd.targetTab.charAt(0).toUpperCase() + cmd.targetTab.slice(1)} panel`;
          actionTaken = {
            id: makeId(),
            type: 'navigate_tab',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        } else if (cmd.targetModal) {
          replyLabel = executeModalAction(cmd.targetModal);
          actionTaken = {
            id: makeId(),
            type: 'open_modal',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        } else if (cmd.controlAction) {
          replyLabel = executeControlAction(cmd.controlAction);
          actionTaken = {
            id: makeId(),
            type: 'control_simulation',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        } else if (cmd.paramChange && onChangeParam) {
          onChangeParam(cmd.paramChange.key, cmd.paramChange.value);
          replyLabel = `Set ${cmd.paramChange.key} to ${cmd.paramChange.value}`;
          actionTaken = {
            id: makeId(),
            type: 'set_parameter',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        } else if (cmd.targetSectionId && onScrollToSection) {
          onScrollToSection(cmd.targetSectionId);
          replyLabel = cmd.actionLabel;
          actionTaken = {
            id: makeId(),
            type: 'navigate_section',
            title: replyLabel,
            description: '',
            timestamp: Date.now(),
          };
        }

        if (actionTaken) {
          const confirmText = cmd.spokenConfirmation
            ? cmd.spokenConfirmation
            : `Done${userName ? `, ${userName}` : ''}! I've taken care of that for you.`;
          setMessages((prev) => [
            ...prev,
            {
              id: makeId(),
              role: 'assistant',
              text: confirmText,
              actionLabel: replyLabel,
              timestamp: Date.now(),
            },
          ]);
          return;
        }
      }

      // Stream teaching-style response from server-side endpoint
      const assistantId = makeId();
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: 'assistant', text: '', timestamp: Date.now() },
      ]);
      setIsStreaming(true);

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch('/api/ai/ask-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            question: rawText,
            conceptTitle: currentConcept.title,
            currentParams,
            tutorMode: 'apparatus',
            history: priorHistory,
            thinkingMode: false,
            enableWebSearch: false,
            isVoiceInput: false,
            userName,
            screenImage: imageToSend || undefined,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';

          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith('data:')) continue;
            try {
              const payload = JSON.parse(line.slice(5).trim());
              if (payload.chunk) {
                accumulated += payload.chunk;
                const clean = stripControlTags(accumulated);
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: clean } : m))
                );
              }
              if (payload.done) {
                const finalRaw = payload.fullText || accumulated;
                const tagAction = runServerTags(finalRaw);
                const cleanFinal = stripControlTags(finalRaw);
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, text: cleanFinal || m.text, actionLabel: tagAction }
                      : m
                  )
                );
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId && !m.text.trim()
                ? { ...m, text: 'Stopped. Ask another question whenever you are ready.' }
                : m
            )
          );
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: "I couldn't reach the tutor right now. Check your connection and try again.",
                    isError: true,
                    retryPrompt: rawText,
                  }
                : m
            )
          );
        }
      } finally {
        setIsStreaming(false);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      inputText,
      attachedImage,
      isStreaming,
      messages,
      currentConcept,
      currentParams,
      allConcepts,
      currentView,
      activeLabTab,
      isPlaying,
      showVectors,
      showGrid,
      showTrajectory,
      isFocusMode,
      speed,
      userName,
      onSelectConcept,
      onSetView,
      onNavigateTab,
      onChangeParam,
      onScrollToSection,
      executeModalAction,
      executeControlAction,
      runServerTags,
      stopSpeaking,
    ]
  );

  // Trigger initial question passed from another panel (e.g. "Ask AI" button)
  useEffect(() => {
    if (!isOpen || !initialQuestion) return;
    const key = `${initialQuestion}|${Boolean(initialScreenImage)}`;
    if (initialHandledRef.current === key) return;
    initialHandledRef.current = key;
    handleSend(initialQuestion, initialScreenImage ?? null);
    onClearInitialQuestion?.();
  }, [isOpen, initialQuestion, initialScreenImage, handleSend, onClearInitialQuestion]);

  const handleAttachScreen = () => {
    try {
      const dataUrl = captureLive3dScreen();
      if (dataUrl) {
        setAttachedImage(dataUrl);
      }
    } catch {
      // Ignore capture failure gracefully
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    const ok = await copyToClipboard(msg.text);
    if (ok) {
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1600);
    }
  };

  const handleSpeakToggle = (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msg.id) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    try {
      const plain = msg.text.replace(/[\$#*`]/g, ' ').replace(/\s+/g, ' ').trim();
      const utter = new SpeechSynthesisUtterance(plain);
      utter.rate = 0.98;
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      setSpeakingId(msg.id);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingId(null);
    }
  };

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    stopSpeaking();
    setMessages([]);
    setAttachedImage(null);
    setInputText('');
    setShowScrollBottom(false);
    userNearBottomRef.current = true;
    initialHandledRef.current = '';
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {}
  };

  const quickPrompts = [
    `Explain ${currentConcept.title.split(' ')[0]} simply with an everyday example`,
    'Walk me through the main formula step by step',
    'What common exam mistake should I avoid here?',
    'Pause the simulation and open graphs',
  ];

  const followUpSuggestions = [
    'Explain that simpler',
    'Give a quick example',
    'Common exam trap?',
  ];

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const lastMessage = messages[messages.length - 1];
  const isWaitingForFirstToken = isStreaming && lastMessage?.role === 'assistant' && !lastMessage.text;
  const isWritingAnswer = isStreaming && lastMessage?.role === 'assistant' && Boolean(lastMessage.text);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 26, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-tutor-title"
            className="nemo-chat-panel relative w-full sm:max-w-2xl h-[92dvh] sm:h-[84dvh] sm:max-h-[780px] flex flex-col sm:rounded-3xl rounded-t-3xl overflow-hidden"
          >
            {/* Subtle animated top accent rim (accelerates gently while answering) */}
            <div
              aria-hidden="true"
              data-streaming={isStreaming ? 'true' : 'false'}
              className="nemo-panel-rim shrink-0"
            />

            {/* Minimal, alive header */}
            <header className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800/80 bg-[#0d1424]/92 backdrop-blur-sm">
              <div className="flex items-center gap-3 min-w-0">
                <div className="shrink-0">
                  <AliveAiTutorAvatar
                    size="xs"
                    isThinking={isWaitingForFirstToken}
                    isAnswering={isWritingAnswer}
                    isHappy={!isStreaming}
                    showHalo={true}
                    showOrbitRing={false}
                    interactive={false}
                  />
                </div>
                <div className="min-w-0">
                  <h2 id="ai-tutor-title" className="text-sm font-semibold text-white tracking-tight truncate">
                    Nemo Tutor
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    {isWaitingForFirstToken
                      ? 'Thinking through your doubt...'
                      : isWritingAnswer
                        ? 'Explaining step by step...'
                        : currentConcept.title}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleNewChat}
                    title="Start a new chat"
                    aria-label="Start a new chat"
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer min-h-[38px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline">New chat</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  title="Close tutor"
                  aria-label="Close tutor"
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Study-friendly conversation area */}
            <div className="relative flex-1 min-h-0 flex flex-col">
              <main
                ref={scrollAreaRef}
                onScroll={handleScroll}
                className="nemo-scroll flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-5 space-y-5"
              >
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-4 nemo-msg-in">
                    <div className="mb-4">
                      <AliveAiTutorAvatar
                        size="md"
                        isHappy={true}
                        showHalo={true}
                        showOrbitRing={true}
                        interactive={true}
                      />
                    </div>
                    <h3 className="text-lg font-semibold text-white mb-1.5 text-balance">
                      {userName ? `Hi ${userName}, what should we learn?` : 'Hi! What should we learn today?'}
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed mb-6">
                      Ask any physics doubt in plain words and I&apos;ll explain it step by step. You can also ask me to control the simulation or open any chapter.
                    </p>

                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                      {quickPrompts.map((prompt, idx) => (
                        <button
                          type="button"
                          key={prompt}
                          onClick={() => handleSend(prompt)}
                          style={{ animationDelay: `${idx * 45}ms` }}
                          className="nemo-action-chip nemo-chip-in p-3.5 rounded-2xl text-xs sm:text-[13px] leading-snug cursor-pointer min-h-[52px] text-left"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const isLatestAssistant =
                      msg.role === 'assistant' && idx === messages.length - 1 && !isStreaming && !msg.isError;

                    return (
                      <div
                        key={msg.id}
                        className={`nemo-msg-in flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <div
                            style={{
                              background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                            }}
                            className="max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-br-md text-white px-4 py-2.5 text-sm leading-relaxed shadow-md"
                          >
                            {msg.imagePreview && (
                              <img
                                src={msg.imagePreview}
                                alt="Attached lab screen"
                                className="w-48 max-w-full rounded-xl mb-2 border border-white/25"
                              />
                            )}
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          </div>
                        ) : (
                          <div className="w-full max-w-[96%] sm:max-w-[90%] flex items-start gap-2.5">
                            <div className="shrink-0 mt-0.5">
                              <AliveAiTutorAvatar
                                size="xs"
                                isThinking={isStreaming && idx === messages.length - 1 && !msg.text}
                                isAnswering={isStreaming && idx === messages.length - 1 && Boolean(msg.text)}
                                isHappy={!isStreaming}
                                showHalo={false}
                                showOrbitRing={false}
                                interactive={false}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              {msg.actionLabel && (
                                <div className="inline-flex items-center gap-1.5 mb-2 px-2.5 py-1 rounded-lg bg-emerald-500/12 border border-emerald-400/30 text-emerald-300 text-xs font-medium">
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span>{msg.actionLabel}</span>
                                </div>
                              )}

                              <div
                                className={`nemo-prose rounded-2xl rounded-tl-md px-4 py-3 text-sm ${
                                  msg.isError
                                    ? 'bg-rose-500/10 border border-rose-400/30 text-rose-200'
                                    : 'bg-slate-900/55 border border-slate-800/90 text-slate-200'
                                }`}
                              >
                                {msg.text ? (
                                  <MathMarkdown content={msg.text} />
                                ) : (
                                  <div className="flex items-center gap-1.5 py-1" aria-label="Thinking">
                                    <span className="nemo-typing-dot" />
                                    <span className="nemo-typing-dot" />
                                    <span className="nemo-typing-dot" />
                                  </div>
                                )}
                              </div>

                              {/* Clean utility actions when reply is ready */}
                              {msg.text && !isStreaming && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 pl-0.5">
                                  {msg.isError && msg.retryPrompt ? (
                                    <button
                                      type="button"
                                      onClick={() => handleSend(msg.retryPrompt)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/30 transition-colors cursor-pointer"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      <span>Try again</span>
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleCopy(msg)}
                                        title="Copy explanation"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors cursor-pointer"
                                      >
                                        {copiedId === msg.id ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSpeakToggle(msg)}
                                        title={speakingId === msg.id ? 'Stop reading' : 'Read aloud'}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors cursor-pointer"
                                      >
                                        {speakingId === msg.id ? (
                                          <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                                        ) : (
                                          <Volume2 className="w-3.5 h-3.5" />
                                        )}
                                        <span>{speakingId === msg.id ? 'Stop' : 'Read'}</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}

                              {/* Contextual 1-click study follow-ups after latest explanation */}
                              {isLatestAssistant && msg.text && !msg.actionLabel && (
                                <div className="flex flex-wrap gap-1.5 mt-2.5 pl-0.5">
                                  {followUpSuggestions.map((label, sIdx) => (
                                    <button
                                      type="button"
                                      key={label}
                                      onClick={() => handleSend(label)}
                                      style={{ animationDelay: `${sIdx * 55}ms` }}
                                      className="nemo-action-chip nemo-chip-in px-3 py-1.5 rounded-xl text-xs cursor-pointer whitespace-nowrap"
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </main>

              {/* Smart scroll-to-bottom button when reading earlier steps */}
              <AnimatePresence>
                {showScrollBottom && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 8, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.92 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => scrollToBottom('smooth')}
                    aria-label="Scroll to latest message"
                    title="Jump to latest"
                    className="absolute bottom-3 right-4 w-9 h-9 rounded-full bg-slate-900/92 hover:bg-slate-800 border border-slate-600/70 text-slate-200 shadow-lg flex items-center justify-center cursor-pointer transition-colors z-10"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Optional collapsible App Controls & Quick Navigation drawer */}
            <AnimatePresence>
              {isControlsOpen && (
                <motion.section
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="shrink-0 border-t border-slate-800/90 bg-[#090f1b] overflow-hidden"
                >
                  <div className="p-3.5 space-y-3">
                    <div>
                      <p className="text-xs font-medium text-slate-400 mb-2">
                        Simulation Controls
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onTogglePlay?.()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-100 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          <span>{isPlaying ? 'Pause' : 'Play'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onResetSimulation?.()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-100 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleVectors?.()}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                            showVectors
                              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                              : 'bg-slate-800/90 text-slate-300 border border-transparent'
                          }`}
                        >
                          <MoveUpRight className="w-3.5 h-3.5" />
                          <span>Vectors</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleGrid?.()}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                            showGrid
                              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                              : 'bg-slate-800/90 text-slate-300 border border-transparent'
                          }`}
                        >
                          <Grid3X3 className="w-3.5 h-3.5" />
                          <span>Grid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFocusMode?.()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-100 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Focus Mode</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-slate-400 mb-2">
                        Quick Navigation
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Home', icon: <Home className="w-3.5 h-3.5" />, onClick: () => { onSetView?.('home'); setIsControlsOpen(false); } },
                          { label: 'Graphs', icon: <LineChart className="w-3.5 h-3.5" />, onClick: () => { onNavigateTab?.('graphs'); setIsControlsOpen(false); } },
                          { label: 'Equations', icon: <Calculator className="w-3.5 h-3.5" />, onClick: () => { onNavigateTab?.('equations'); setIsControlsOpen(false); } },
                          { label: 'Practice Qs', icon: <HelpCircle className="w-3.5 h-3.5" />, onClick: () => { onNavigateTab?.('questions'); setIsControlsOpen(false); } },
                          { label: 'Formula Hub', icon: <BookOpen className="w-3.5 h-3.5" />, onClick: () => { onOpenFormulaHub?.(); setIsControlsOpen(false); } },
                          { label: 'Syllabus', icon: <Compass className="w-3.5 h-3.5" />, onClick: () => { onOpenSyllabusDirectory?.(); setIsControlsOpen(false); } },
                          { label: 'PDF Notes', icon: <FileText className="w-3.5 h-3.5" />, onClick: () => { onOpenPdfModal?.(currentConcept.chapterId); setIsControlsOpen(false); } },
                          { label: 'Quiz Arena', icon: <Award className="w-3.5 h-3.5" />, onClick: () => { onSetView?.('arena'); setIsControlsOpen(false); } },
                        ].map((item) => (
                          <button
                            type="button"
                            key={item.label}
                            onClick={item.onClick}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800/85 hover:bg-slate-700 text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            {item.icon}
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* Clean, compact message composer with auto-grow & Stop button */}
            <footer className="shrink-0 p-3 sm:px-4 border-t border-slate-800/85 bg-[#0d1424]/95 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {attachedImage && (
                <div className="mb-2 inline-flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-slate-800/90 border border-slate-700/80 nemo-msg-in">
                  <img src={attachedImage} alt="3D snapshot" className="w-10 h-7 object-cover rounded-lg" />
                  <span className="text-xs text-slate-300">3D screen attached</span>
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    aria-label="Remove screenshot"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="nemo-composer-shell flex items-end gap-1.5 rounded-2xl px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => setIsControlsOpen((v) => !v)}
                  title="App controls and navigation"
                  aria-label="Toggle app controls and navigation"
                  aria-expanded={isControlsOpen}
                  className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center ${
                    isControlsOpen
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleAttachScreen}
                  title="Attach current 3D screen"
                  aria-label="Attach current 3D screen"
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Ask any physics doubt or give a command..."
                  className="flex-1 min-w-0 max-h-[120px] resize-none bg-transparent text-base sm:text-sm text-white placeholder-slate-400 focus:outline-none py-2 leading-snug"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    aria-label="Stop generating"
                    title="Stop generating"
                    className="p-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 transition-colors shrink-0 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={!inputText.trim()}
                    aria-label="Send message"
                    className="p-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800/90 disabled:text-slate-600 text-white transition-all duration-150 shrink-0 cursor-pointer disabled:cursor-not-allowed min-h-[40px] min-w-[40px] flex items-center justify-center active:scale-95"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
