import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PhysicsConcept } from '../../types';
import {
  Bot,
  Sparkles,
  Send,
  X,
  Zap,
  BookOpen,
  Check,
  Copy,
  LogOut,
  Layers,
  Calculator,
  Lightbulb,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Globe,
  BrainCircuit,
  ExternalLink,
  Database,
  Trash2,
  Camera,
  Eye,
  ChevronDown,
  Navigation,
  Compass,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  RotateCcw,
  Sliders,
  LineChart,
  Award,
  HelpCircle,
  FolderArchive,
  LayoutDashboard,
} from 'lucide-react';
import { MathMarkdown } from './MathMarkdown';
import { Latex } from './Latex';
import { formatToStandardLatexMath } from '../../utils/latexPreprocessor';
import { getConceptDerivation, ConceptDerivationData } from '../../data/conceptDerivations';
import { captureLive3dScreen } from '../../utils/canvasCapture';
import { copyToClipboard } from '../../utils/clipboard';
import {
  playPcmBase64,
  speakWithBrowser,
  stopAllAudio,
  triggerBargeIn,
  playTutorVoice,
  unlockAudio,
  StreamAudioPlayer,
  getVoiceCacheStats,
  clearVoiceCache,
  VoiceCacheStats,
} from '../../utils/audioPlayer';
import { AudioWaveformVisualizer } from './AudioWaveformVisualizer';
import { speechLock, safelyDestroySpeechRecognition } from '../../utils/speechLock';
import { AliveAiTutorAvatar } from './AliveAiTutorAvatar';
import {
  detectNemoCommand,
  findMatchingConcept,
  NemoCommandResult,
  ExecutedNemoAction,
  LabTabKey,
  ModalType,
  SimControlAction,
  NemoCommandContext,
} from '../../utils/nemoCommandEngine';

interface WebSource {
  title: string;
  uri: string;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  isVoiceInput?: boolean;
  thinkingModeActive?: boolean;
  webSources?: WebSource[];
  executedAction?: ExecutedNemoAction;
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
  // Advanced App Navigation & Control Callbacks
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
  currentView = 'home',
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
  isPlaying = false,
  showVectors = true,
  showGrid = true,
  showTrajectory = true,
  isFocusMode = false,
  speed = 1,
  activeLabTab = 'controls',
}) => {
  const [tutorTab, setTutorTab] = useState<'chat' | 'derivation' | 'shortcuts'>('chat');
  const [tutorMode, setTutorMode] = useState<'general' | 'apparatus'>('general');
  const [question, setQuestion] = useState('');
  const [isConceptDropdownOpen, setIsConceptDropdownOpen] = useState(false);
  const [isDocked, setIsDocked] = useState<boolean>(false);
  const [activeDerivationConcept, setActiveDerivationConcept] = useState<PhysicsConcept>(currentConcept);
  const [isDerivationPickerOpen, setIsDerivationPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [liveCapturedSnapshot, setLiveCapturedSnapshot] = useState<string | null>(null);

  // Advanced Mode Switches
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>('Kore'); // Default to soothing Kore voice
  const [thinkingMode, setThinkingMode] = useState<boolean>(true); // Default ON for deep JEE Advanced reasoning
  const [enableWebSearch, setEnableWebSearch] = useState<boolean>(true); // Access external data from the web
  const [autoVoiceResponse, setAutoVoiceResponse] = useState<boolean>(true); // Auto-speak when voice asked
  const [voiceTone, setVoiceTone] = useState<'friendly' | 'coach'>('friendly');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1.03);

  // Voice Recording & Dual-Engine Speech Recognition State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const isManuallyStoppedRef = useRef<boolean>(true);
  const restartTimerRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const accumulatedTranscriptRef = useRef<string>('');
  const speechSilenceTimerRef = useRef<any>(null);

  // Audio Playback & Voice Cache State
  const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState<boolean>(false);
  const [showVoiceCacheModal, setShowVoiceCacheModal] = useState<boolean>(false);
  const [voiceCacheStats, setVoiceCacheStats] = useState<VoiceCacheStats>(getVoiceCacheStats());
  const activeStreamPlayerRef = useRef<StreamAudioPlayer | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const playingMessageIndexRef = useRef<number | null>(null);
  const isGeneratingVoiceRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const wasOpenRef = useRef<boolean>(false);
  const trackedTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  playingMessageIndexRef.current = playingMessageIndex;
  isGeneratingVoiceRef.current = isGeneratingVoice;

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    trackedTimersRef.current.push(id);
    return id;
  };

  // Instant Barge-In State & Feedback
  const [isBargeInActive, setIsBargeInActive] = useState<boolean>(false);
  const [bargeInReason, setBargeInReason] = useState<string>('Voice Interrupted');
  const bargeInTimerRef = useRef<any>(null);

  const refreshCacheStats = () => {
    setVoiceCacheStats(getVoiceCacheStats());
  };

  const handleClearCache = () => {
    const updated = clearVoiceCache();
    setVoiceCacheStats(updated);
  };

  const inputRef = useRef<HTMLInputElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  /**
   * Instant Barge-In Interruption Handler (<0.5ms)
   * Instantly stops audio playback, cancels speech synthesis, halts lookahead queues,
   * aborts ongoing streaming requests, and resets SpeechRecognition object state when
   * a user starts speaking over the tutor.
   */
  const handleBargeIn = (reason = 'user_interrupted') => {
    let wasActive = false;

    // 1. Immediately kill running StreamAudioPlayer instance
    if (activeStreamPlayerRef.current) {
      try {
        activeStreamPlayerRef.current.stop();
      } catch (e) {}
      activeStreamPlayerRef.current = null;
      wasActive = true;
    }

    // 2. Clear playing message highlight (read via refs to prevent stale SpeechRecognition closures)
    if (playingMessageIndexRef.current !== null) {
      wasActive = true;
      playingMessageIndexRef.current = null;
      if (isMountedRef.current) setPlayingMessageIndex(null);
    }

    if (isGeneratingVoiceRef.current) {
      wasActive = true;
      isGeneratingVoiceRef.current = false;
      if (isMountedRef.current) setIsGeneratingVoice(false);
    }

    // 3. Cut off all Web Audio buffers and browser speech synthesis synchronously
    triggerBargeIn();

    // 4. Cancel stream reader and abort in-flight streaming fetch if still streaming tokens
    if (streamReaderRef.current) {
      try {
        streamReaderRef.current.cancel().catch(() => {});
      } catch (e) {}
      streamReaderRef.current = null;
    }
    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch (e) {}
      abortControllerRef.current = null;
      if (isMountedRef.current) setLoading(false);
      wasActive = true;
    }

    // 5. Reset SpeechRecognition object state if user interrupted while speaking over tutor
    // This purges any audio bleed / echo from tutor's speaker output and begins listening cleanly
    if (reason === 'live_voice_interruption' || reason === 'interrupt_button') {
      if (!isManuallyStoppedRef.current && recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
        accumulatedTranscriptRef.current = '';
        if (isMountedRef.current) setQuestion('');
      }
    }

    // 6. Provide responsive visual feedback to user
    if (wasActive && isMountedRef.current && reason !== 'modal_unmounted') {
      setIsBargeInActive(true);
      const readableReason =
        reason === 'live_voice_interruption'
          ? '⚡ Spoken Voice Interruption: Tutor paused to listen!'
          : reason === 'interrupt_button'
          ? '⚡ Tutor Interrupted: Ready for your next doubt'
          : reason === 'typing_input'
          ? '⚡ Typing Interruption: Audio paused'
          : '⚡ Tutor Interrupted';

      setBargeInReason(readableReason);

      if (bargeInTimerRef.current) clearTimeout(bargeInTimerRef.current);
      bargeInTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setIsBargeInActive(false);
      }, 2600);
    }
  };

  // Clean up mic streams and audio analysers safely
  const cleanupMicStreams = () => {
    isManuallyStoppedRef.current = true;
    speechLock.release('modal');
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (speechSilenceTimerRef.current) {
      clearTimeout(speechSilenceTimerRef.current);
      speechSilenceTimerRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {}
      });
      micStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try {
        audioContextRef.current.close();
      } catch (e) {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);

    // CRITICAL: Safely dismantle recognition so no trailing onend can restart it!
    safelyDestroySpeechRecognition(recognitionRef.current);
    recognitionRef.current = null;
  };

  /**
   * Helper to detect if speech is a trailing incomplete clause or filler sound
   */
  const isIncompleteFragment = (text: string): boolean => {
    const trimmed = text.trim().toLowerCase();
    if (!trimmed) return true;

    // Single filler noises
    const singleFillers = ['uh', 'um', 'ah', 'oh', 'er', 'hmm', 'huh', 'a', 'the', 'so', 'ok', 'okay', 'like'];
    const words = trimmed.split(/\s+/);
    if (words.length === 1 && singleFillers.includes(words[0])) {
      return true;
    }

    // Trailing open connectors or prepositions where user is mid-thought
    const trailingConnectors = [
      'and', 'or', 'but', 'because', 'what if', 'so', 'where', 'if', 'when', 'with',
      'like', 'calculate', 'derivative of', 'integral of', 'in', 'at', 'to', 'for',
      'then', 'since', 'which', 'that', 'how to', 'why is', 'such as', 'is', 'are',
      'the', 'a', 'an', 'of', 'as', 'than', 'into', 'about', 'from', 'between', 'during'
    ];

    const lastWord = words[words.length - 1];
    const lastTwoWords = words.slice(-2).join(' ');

    if (trailingConnectors.includes(lastWord) || trailingConnectors.includes(lastTwoWords)) {
      return true;
    }

    return false;
  };

  /**
   * Computes dynamic debounce delay in ms based on sentence completeness
   */
  const getDebounceDelayForSpeech = (text: string): number => {
    const trimmed = text.trim();
    if (!trimmed) return 2500;

    const words = trimmed.split(/\s+/);

    // If terminated with punctuation marks (?, ., !), the student has concluded their sentence
    if (/[?.!]$/.test(trimmed)) {
      return 1500;
    }

    // If it's a trailing fragment or very short query (<= 2 words), allow extra pause time
    if (isIncompleteFragment(trimmed) || words.length <= 2) {
      return 3000;
    }

    // Standard complete statement threshold
    return 2200;
  };

  /**
   * Schedules debounced speech finalization to avoid processing partial sentence fragments
   */
  const scheduleDebouncedSpeechProcessing = (transcript: string) => {
    if (isManuallyStoppedRef.current) return;

    if (speechSilenceTimerRef.current) {
      clearTimeout(speechSilenceTimerRef.current);
      speechSilenceTimerRef.current = null;
    }

    const trimmed = transcript.trim();
    if (!trimmed || trimmed.length < 2) return;

    const delay = getDebounceDelayForSpeech(trimmed);

    speechSilenceTimerRef.current = setTimeout(() => {
      if (!isManuallyStoppedRef.current && accumulatedTranscriptRef.current.trim().length > 1) {
        const candidate = accumulatedTranscriptRef.current.trim();
        // If trailing connector detected after delay, extend once with a grace window if student might still speak
        if (isIncompleteFragment(candidate) && candidate.split(/\s+/).length <= 2) {
          speechSilenceTimerRef.current = setTimeout(() => {
            if (!isManuallyStoppedRef.current && accumulatedTranscriptRef.current.trim().length > 1) {
              stopVoiceRecording(true);
            }
          }, 1800);
          return;
        }
        stopVoiceRecording(true);
      }
    }, delay);
  };

  /**
   * Stop voice recording and process speech input with dual-engine fallback
   */
  const stopVoiceRecording = async (shouldSend = true) => {
    isManuallyStoppedRef.current = true;
    setIsRecording(false);

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    if (speechSilenceTimerRef.current) {
      clearTimeout(speechSilenceTimerRef.current);
      speechSilenceTimerRef.current = null;
    }

    // 1. Stop SpeechRecognition engine safely without allowing phantom loops
    safelyDestroySpeechRecognition(recognitionRef.current);
    recognitionRef.current = null;

    // 2. Stop MediaRecorder engine and capture audio blobs
    let recordedAudioBlob: Blob | null = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        const recorder = mediaRecorderRef.current;
        await new Promise<void>((resolve) => {
          recorder.onstop = () => {
            if (audioChunksRef.current.length > 0) {
              recordedAudioBlob = new Blob(audioChunksRef.current, {
                type: recorder?.mimeType || 'audio/webm',
              });
            }
            resolve();
          };
          recorder.stop();
        });
      } catch (e) {
        console.warn('Error stopping MediaRecorder:', e);
      }
    }
    mediaRecorderRef.current = null;

    // Safety fallback: if audio chunks exist but blob was not yet assembled
    if (!recordedAudioBlob && audioChunksRef.current.length > 0) {
      recordedAudioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    }

    // Cleanup mic stream
    cleanupMicStreams();

    if (!shouldSend) return;

    const processTranscribedSpeech = (transcript: string) => {
      const trimmed = transcript.trim();
      if (!trimmed) return;

      // Check if it asks to inspect the screen/simulation
      const isScreenQuery = /\b(?:screen|look|see|what's happening|explain this|view|cannon|barrel|trajectory|ammunition|ball|projectile)\b/i.test(trimmed);
      const screenImg = isScreenQuery ? captureLive3dScreen() : null;

      setQuestion(trimmed);
      handleSend(trimmed, true, screenImg);
      accumulatedTranscriptRef.current = '';
    };

    const speechText = accumulatedTranscriptRef.current.trim();

    // Verify speech text has meaningful content (not just a single noise artifact)
    if (speechText.length > 1) {
      const words = speechText.split(/\s+/);
      const isSingleFiller = words.length === 1 && ['uh', 'um', 'ah', 'oh', 'a', 'the'].includes(words[0].toLowerCase());
      if (!isSingleFiller) {
        processTranscribedSpeech(speechText);
        return;
      }
    }

    // If Web Speech API had no result or failed, fallback to Gemini Multimodal Audio Transcriber
    if (recordedAudioBlob && (recordedAudioBlob as Blob).size > 500) {
      setIsTranscribing(true);
      setSpeechError(null);

      try {
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve, reject) => {
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(recordedAudioBlob as Blob);
        });

        const dataUrl = await base64Promise;
        const res = await fetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: dataUrl,
            mimeType: (recordedAudioBlob as Blob).type || 'audio/webm',
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.transcript && data.transcript.trim()) {
            const finalTranscript = data.transcript.trim();
            processTranscribedSpeech(finalTranscript);
            setIsTranscribing(false);
            return;
          }
        }
      } catch (err) {
        console.error('Error during fallback audio transcription:', err);
      } finally {
        setIsTranscribing(false);
      }
    }

    // If no speech was detected
    if (!speechText) {
      setSpeechError('No speech detected. Please speak closer to your microphone or type your question.');
      scheduleTimeout(() => {
        if (isMountedRef.current) setSpeechError(null);
      }, 4000);
    }
  };

  /**
   * Initializes and binds Web Speech API recognition instance with resilient error recovery
   * and automatic restart loop listeners.
   */
  const bindSpeechRecognitionInstance = () => {
    if (isManuallyStoppedRef.current) return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn('[Web Speech API] SpeechRecognition not natively supported on this browser.');
      return;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
        recognitionRef.current = null;
      }

      // Claim microphone lock exclusively for the tutor modal
      speechLock.acquire('modal');

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsRecording(true);
        setSpeechError(null);
        speechLock.resetErrors();
      };

      // Native audio and speech onset events for instant barge-in (reads refs to avoid stale closures)
      recognition.onaudiostart = () => {
        if (playingMessageIndexRef.current !== null || isGeneratingVoiceRef.current) {
          handleBargeIn('live_voice_interruption');
        }
      };

      recognition.onspeechstart = () => {
        if (playingMessageIndexRef.current !== null || isGeneratingVoiceRef.current) {
          handleBargeIn('live_voice_interruption');
        }
      };

      recognition.onsoundstart = () => {
        if (playingMessageIndexRef.current !== null || isGeneratingVoiceRef.current) {
          handleBargeIn('live_voice_interruption');
        }
      };

      recognition.onresult = (event: any) => {
        if (playingMessageIndexRef.current !== null || isGeneratingVoiceRef.current) {
          handleBargeIn('live_voice_interruption');
        }

        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalTranscript += res[0].transcript + ' ';
          } else {
            interimTranscript += res[0].transcript;
          }
        }

        const combined = (finalTranscript + interimTranscript).trim();

        if (combined) {
          accumulatedTranscriptRef.current = combined;
          setQuestion(combined);

          // Intelligent debounced processing: wait for user to conclude their thought or sentence
          scheduleDebouncedSpeechProcessing(combined);
        }
      };

      // Error handler with clean termination (never loops or thrashes)
      recognition.onerror = (event: any) => {
        const err = event.error;
        console.warn('[Web Speech API] Recognition error encountered:', err);

        if (err === 'not-allowed' || err === 'service-not-allowed') {
          setSpeechError('Microphone permission blocked. Please allow microphone access in your browser settings.');
          stopVoiceRecording(false);
        } else if (err === 'audio-capture') {
          setSpeechError('No microphone detected or audio capture is unavailable.');
          stopVoiceRecording(false);
        } else if (err === 'no-speech') {
          // If the user already spoke something, finalize and process it; otherwise stop cleanly
          if (accumulatedTranscriptRef.current.trim().length > 1) {
            stopVoiceRecording(true);
          } else {
            setSpeechError('No speech detected. Tap the mic and speak your doubt.');
            stopVoiceRecording(false);
          }
        } else if (err === 'network') {
          console.warn('[Web Speech API] Network error on browser speech recognition, cascading to Gemini audio transcription...');
          stopVoiceRecording(true);
        } else {
          if (accumulatedTranscriptRef.current.trim().length > 1 || audioChunksRef.current.length > 0) {
            stopVoiceRecording(true);
          } else {
            stopVoiceRecording(false);
          }
        }
      };

      // End event listener - strictly finalize or clean up without infinite auto-restart loops
      recognition.onend = () => {
        if (!isManuallyStoppedRef.current) {
          if (accumulatedTranscriptRef.current.trim().length > 1) {
            stopVoiceRecording(true);
          } else {
            stopVoiceRecording(false);
          }
        } else {
          cleanupMicStreams();
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (recErr: any) {
      console.warn('[Web Speech API] Could not start SpeechRecognition instance:', recErr);
      cleanupMicStreams();
    }
  };

  /**
   * Starts microphone capture, initializes live audio meter, and runs dual speech engines
   */
  const startVoiceRecording = async () => {
    isManuallyStoppedRef.current = false;
    handleBargeIn('mic_activated');
    unlockAudio();

    setSpeechError(null);
    accumulatedTranscriptRef.current = '';
    audioChunksRef.current = [];

    try {
      // 1. Explicitly request and bind user microphone stream
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      // 2. Setup Web Audio Analyser for Realtime Volume Meter & Live Barge-In VAD
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let consecutiveVoiceFrames = 0;

        const updateAudioMeter = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);

          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const average = sum / dataArray.length;
          const normalized = Math.min(100, Math.round((average / 128) * 100));
          setAudioLevel(normalized);

          // Live Voice Activity Detection for Barge-In while AI is speaking
          if (normalized > 18) {
            consecutiveVoiceFrames++;
            if (consecutiveVoiceFrames >= 2) {
              if (playingMessageIndexRef.current !== null || isGeneratingVoiceRef.current) {
                handleBargeIn('live_voice_interruption');
              }
              // If user is vocalizing and there is pending transcript, refresh debounce to prevent cutoffs
              if (accumulatedTranscriptRef.current && accumulatedTranscriptRef.current.trim().length > 1) {
                scheduleDebouncedSpeechProcessing(accumulatedTranscriptRef.current);
              }
            }
          } else {
            consecutiveVoiceFrames = 0;
          }

          animFrameRef.current = requestAnimationFrame(updateAudioMeter);
        };
        updateAudioMeter();
      } catch (audioErr) {
        console.warn('Could not initialize audio visualizer analyser:', audioErr);
      }

      // 3. Initialize MediaRecorder for high-accuracy fallback recording
      try {
        const options = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? { mimeType: 'audio/webm;codecs=opus' }
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? { mimeType: 'audio/mp4' }
          : undefined;

        const mediaRecorder = new MediaRecorder(stream, options);
        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };
        mediaRecorderRef.current = mediaRecorder;
        mediaRecorder.start(250); // Slice chunks every 250ms
      } catch (mrErr) {
        console.warn('MediaRecorder not available or supported:', mrErr);
      }

      // 4. Initialize Web Speech API Recognition with listener loop
      bindSpeechRecognitionInstance();

      setIsRecording(true);
    } catch (err: any) {
      console.error('Error accessing microphone:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setSpeechError('Microphone permission blocked. Please allow microphone access in your browser settings.');
      } else {
        setSpeechError('Could not connect to microphone. Please check your audio device.');
      }
      cleanupMicStreams();
      setIsRecording(false);
      isManuallyStoppedRef.current = true;
    }
  };

  /**
   * Toggle Voice Recording state
   */
  const toggleVoiceRecording = () => {
    if (isRecording) {
      stopVoiceRecording(true);
    } else {
      startVoiceRecording();
    }
  };

  // Sync active derivation concept when current concept changes
  useEffect(() => {
    setActiveDerivationConcept(currentConcept);
  }, [currentConcept.id]);

  // Derivation data for active concept
  const derivation = useMemo(() => {
    return getConceptDerivation(activeDerivationConcept.id);
  }, [activeDerivationConcept.id]);

  // Initial welcome greeting - Dual Mode (Universal General Physics Chat by default + Live 3D Apparatus)
  const initialGreeting = useMemo(() => {
    const greetingStr = userName
      ? `Hey ${userName}! I'm **Nemo**, your AI Physics Tutor & Lab Mentor!`
      : `Hey there! I'm **Nemo**, your AI Physics Tutor & Lab Mentor!`;

    if (tutorMode === 'general') {
      return `${greetingStr}

You're in **General Physics Chat Mode** *(Default)* — ask me **any physics question** across **Mechanics, Electromagnetism, Thermodynamics, Optics, Quantum Mechanics, Relativity, Fluid Dynamics, or JEE/CBSE Numericals**, completely independent of the background simulation!

### 🌌 Universal Physics Capabilities:
- **Concept Deep Dives & Derivations:** First-principles calculus proofs with crisp $\\KaTeX$ equations (e.g., $\\Delta x \\cdot \\Delta p \\ge \\frac{\\hbar}{2}$, $E^2 = (pc)^2 + (m_0 c^2)^2$).
- **Problem Solving & Exam Traps:** Numericals, dimensional checks, graphical intuition, and JEE Main/Advanced shortcuts.
- **Want Live Lab Context?** Switch anytime to **Live 3D Apparatus** mode above to inspect or control the active 3D simulation (**${currentConcept.title}**).

Type your question or tap **Voice Doubt** to speak freely!`;
    }

    const formulasList = currentConcept.formulas
      .slice(0, 2)
      .map((f) => `**${f.name}:**\n$$${formatToStandardLatexMath(f.latex)}$$`)
      .join('\n\n');

    return `${greetingStr} You're now in **Live 3D Apparatus Mode** for **${currentConcept.title}** *(and you can still ask any general physics question across other topics anytime!)*.

### 📐 Active Apparatus Master Equations:
${formulasList}

🎙️ **Interactive Lab & Voice Controls:**
- *"Inspect live 3D parameters and verify state"* or click **Inspect Screen**
- *"Navigate to derivations"* / *"Go to Analytical Graphs"* / *"Open Practice Arena"*
- *"Play simulation"* / *"Pause"* / *"Reset"* / *"Toggle vectors"*
- *"Dock Nemo to side"* to inspect the 3D apparatus live alongside our chat!`;
  }, [tutorMode, currentConcept, userName]);

  // Safety guard: if modal opens without a registered name, close immediately
  useEffect(() => {
    if (isOpen && !userName) {
      onClose();
    }
  }, [isOpen, userName, onClose]);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: initialGreeting,
    },
  ]);

  // Refresh welcome greeting only if user has not started a multi-turn chat yet (preserve history when switching modes/concepts)
  useEffect(() => {
    setMessages((prev) =>
      prev.length <= 1
        ? [
            {
              role: 'assistant',
              text: initialGreeting,
            },
          ]
        : prev
    );
  }, [initialGreeting]);

  // Clean up all audio, timers, and recording resources on permanent unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (bargeInTimerRef.current) {
        clearTimeout(bargeInTimerRef.current);
        bargeInTimerRef.current = null;
      }
      trackedTimersRef.current.forEach((t) => clearTimeout(t));
      trackedTimersRef.current = [];
      handleBargeIn('modal_unmounted');
      stopVoiceRecording(false);
      cleanupMicStreams();
    };
  }, []);

  // Cleanup audio, recording & body scroll lock when closing or opening modal
  useEffect(() => {
    const prevOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;

    if (!isOpen) {
      if (prevOpen) {
        handleBargeIn('modal_closed');
        stopVoiceRecording(false);
        cleanupMicStreams();
      }
      return;
    }

    // Prevent background scrolling when AI tutor is open
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 300);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Focus input
  useEffect(() => {
    if (isOpen && tutorTab === 'chat') {
      const t = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(t);
    }
  }, [isOpen, tutorTab]);

  // Scroll to bottom on message
  useEffect(() => {
    if (isOpen && tutorTab === 'chat') {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen, tutorTab]);

  // Play voice response for a message with Neural Voice
  const playVoiceResponse = async (text: string, msgIndex: number) => {
    if (playingMessageIndex === msgIndex) {
      handleBargeIn('voice_play_toggle');
      return;
    }

    unlockAudio();
    handleBargeIn('play_voice_start');
    setPlayingMessageIndex(msgIndex);
    setIsGeneratingVoice(true);

    try {
      await playTutorVoice(
        text,
        () => {
          setIsGeneratingVoice(false);
          setPlayingMessageIndex(msgIndex);
        },
        () => {
          setIsGeneratingVoice(false);
          setPlayingMessageIndex(null);
          refreshCacheStats();
        },
        { voice: selectedVoiceName, rate: voiceSpeed, pitch: 1.05 }
      );
    } catch (err) {
      console.error('Error playing tutor voice:', err);
      setIsGeneratingVoice(false);
      setPlayingMessageIndex(null);
    }
  };

  const quickPrompts = useMemo(() => {
    if (tutorMode === 'general') {
      return [
        `Explain Heisenberg's Uncertainty Principle and Δx·Δp ≥ ℏ/2 intuitively`,
        `Why does time dilate at relativistic speeds? Derive γ = 1/√(1 - v²/c²)`,
        `Compare Carnot engine efficiency vs reversible processes on a P-V diagram`,
        `How do Maxwell's equations predict electromagnetic waves travel at c?`,
        `Derive Bernoulli's theorem from the work-energy theorem in fluids`,
        `What's the #1 trap across JEE Physics mechanics & electrostatics?`,
      ];
    }
    return [
      `Right, so why does this formula actually work in real life?`,
      `What's the #1 trap that catches almost everyone in JEE on this topic?`,
      `Give me a 30-second shortcut to crack questions on this topic`,
      `Derive core equations step-by-step with real-life analogies`,
      `Who founded this app, and what is its aim & motto?`,
      `What are the full specifications & features of this app?`,
    ];
  }, [tutorMode]);

  // Trigger initial question when modal opened by wake-word, screen inspect, or hands-free command
  useEffect(() => {
    if (isOpen && initialQuestion) {
      if (initialScreenImage) {
        setTutorMode('apparatus');
      }
      handleSend(initialQuestion, true, initialScreenImage);
      onClearInitialQuestion?.();
    }
  }, [isOpen, initialQuestion]);

  const handleSend = async (customText?: string, wasVoiceInput = false, screenImage?: string | null) => {
    const textToSend = customText || question;
    if (!textToSend.trim() || loading) return;

    // Determine visual inspection: explicit screenImage, manual snapshot, or explicit screen-inspection phrasing
    const mentionsVision =
      tutorMode === 'apparatus'
        ? /\b(?:screen|viewport|inspect|what's happening on|look at my 3d|live 3d|attached)\b/i.test(textToSend)
        : /\b(?:inspect.*screen|look at.*3d|capture.*screen|on my 3d screen|inspect active 3d)\b/i.test(textToSend);
    const activeScreenImage = screenImage !== undefined ? screenImage : (liveCapturedSnapshot || (mentionsVision ? captureLive3dScreen() : null));
    const effectiveTutorMode: 'general' | 'apparatus' = activeScreenImage ? 'apparatus' : tutorMode;
    setLiveCapturedSnapshot(null);

    // Capture prior conversation history before appending current turn
    const historyPayload = messages
      .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    // Barge-in: cut off any playing audio or stream immediately
    handleBargeIn('new_question');
    unlockAudio();

    // 1. Detect command intent for app navigation, derivations, or simulation controls
    const commandContext: NemoCommandContext = {
      currentConcept,
      currentParams,
      allConcepts,
      currentView,
      activeTab: activeLabTab,
      tutorMode: effectiveTutorMode,
      isPlaying,
      showVectors,
      showGrid,
      showTrajectory,
      isFocusMode,
      speed,
      userName,
    };

    const cmd = detectNemoCommand(textToSend, commandContext);
    let initialExecutedAction: ExecutedNemoAction | undefined = undefined;

    if (cmd.isCommand) {
      // Execute the navigation or control action safely inside try/catch!
      try {
        if (cmd.actionType === 'navigate_derivation') {
          setTutorTab('derivation');
          if (cmd.targetConcept) {
            setActiveDerivationConcept(cmd.targetConcept);
          }
          if (onNavigateTab) {
            onNavigateTab('equations');
          }
          if (onScrollToSection) {
            onScrollToSection('section-equations');
          }
          if (typeof window !== 'undefined' && window.innerWidth >= 640) {
            setIsDocked(true);
          }
        } else if (cmd.actionType === 'navigate_tab' && cmd.targetTab) {
          setTutorTab('chat');
          if (onNavigateTab) onNavigateTab(cmd.targetTab);
          if (cmd.targetSectionId && onScrollToSection) onScrollToSection(cmd.targetSectionId);
          if (typeof window !== 'undefined') {
            if (window.innerWidth >= 640) setIsDocked(true);
            else onClose();
          }
        } else if (cmd.actionType === 'navigate_section' && cmd.targetSectionId) {
          if (onScrollToSection) onScrollToSection(cmd.targetSectionId);
          if (typeof window !== 'undefined') {
            if (window.innerWidth >= 640) setIsDocked(true);
            else onClose();
          }
        } else if (cmd.actionType === 'navigate_view' && cmd.targetView) {
          if (onSetView) onSetView(cmd.targetView);
          if (typeof window !== 'undefined') {
            if (window.innerWidth >= 640) setIsDocked(true);
            else onClose();
          }
        } else if (cmd.actionType === 'open_modal' && cmd.targetModal) {
          if (cmd.targetModal === 'formula_hub') onOpenFormulaHub?.();
          else if (cmd.targetModal === 'pdf_modal') onOpenPdfModal?.();
          else if (cmd.targetModal === 'syllabus_directory') onOpenSyllabusDirectory?.();
          else if (cmd.targetModal === 'analytics') onOpenAnalytics?.();
          else if (cmd.targetModal === 'shortcuts') onOpenShortcuts?.();
          else if (cmd.targetModal === 'tutorial') onOpenTutorial?.();
        } else if (cmd.actionType === 'switch_concept' && cmd.targetConcept) {
          if (onSelectConcept) onSelectConcept(cmd.targetConcept);
          if (onSetView) onSetView('lab');
          if (typeof window !== 'undefined') {
            if (window.innerWidth >= 640) setIsDocked(true);
            else onClose();
          }
        } else if (cmd.actionType === 'control_simulation' && cmd.controlAction) {
          if (cmd.controlAction === 'play') {
            if (!isPlaying) onTogglePlay?.();
          } else if (cmd.controlAction === 'pause') {
            if (isPlaying) onTogglePlay?.();
          } else if (cmd.controlAction === 'toggle_play') {
            onTogglePlay?.();
          } else if (cmd.controlAction === 'reset') {
            onResetSimulation?.();
          } else if (cmd.controlAction === 'toggle_vectors') {
            onToggleVectors?.();
          } else if (cmd.controlAction === 'toggle_grid') {
            onToggleGrid?.();
          } else if (cmd.controlAction === 'toggle_trajectory') {
            onToggleTrajectory?.();
          } else if (cmd.controlAction === 'toggle_focus') {
            onToggleFocusMode?.();
          } else if (cmd.controlAction === 'speed_up') {
            onChangeSpeed?.(Math.min(3, (speed || 1) + 0.5));
          } else if (cmd.controlAction === 'slow_down') {
            onChangeSpeed?.(Math.max(0.2, (speed || 1) - 0.5));
          }
        }
      } catch (cmdErr) {
        console.warn('[Nemo Command] Action execution warning:', cmdErr);
      }

      initialExecutedAction = {
        id: `act-${Date.now()}`,
        type: cmd.actionType!,
        title: cmd.actionLabel,
        description: cmd.spokenConfirmation,
        target: cmd.targetSectionId || cmd.targetTab || cmd.targetModal || cmd.targetConcept?.title,
        badge: cmd.actionType === 'navigate_derivation' ? 'Derivation' : 'Command Executed',
        timestamp: Date.now(),
      };
    } else {
      setTutorTab('chat');
    }

    const userMsg: Message = { role: 'user', text: textToSend, isVoiceInput: wasVoiceInput };
    const assistantMsgIndex = messages.length + 1;

    // Placeholder assistant message for live real-time token streaming
    const initialAssistantMsg: Message = {
      role: 'assistant',
      text: '',
      thinkingModeActive: thinkingMode,
      executedAction: initialExecutedAction,
    };

    const newMessages: Message[] = [...messages, userMsg, initialAssistantMsg];
    setMessages(newMessages);
    setQuestion('');
    setLoading(true);

    const shouldPlayVoice = wasVoiceInput || autoVoiceResponse;

    let streamPlayer: StreamAudioPlayer | null = null;

    if (shouldPlayVoice) {
      setPlayingMessageIndex(assistantMsgIndex);
      setIsGeneratingVoice(true);
      streamPlayer = new StreamAudioPlayer({
        voice: selectedVoiceName,
        rate: voiceSpeed,
        pitch: 1.05,
        onStart: () => {
          setIsGeneratingVoice(false);
          setPlayingMessageIndex(assistantMsgIndex);
        },
        onEnd: () => {
          setIsGeneratingVoice(false);
          setPlayingMessageIndex(null);
          activeStreamPlayerRef.current = null;
          refreshCacheStats();
        },
      });
      activeStreamPlayerRef.current = streamPlayer;
    }

    let finalText = '';

    // Create abort controller for in-flight cancellation
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const response = await fetch('/api/ai/ask-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortController.signal,
        body: JSON.stringify({
          question: textToSend,
          conceptTitle: currentConcept.title,
          currentParams,
          screenImage: activeScreenImage,
          thinkingMode,
          enableWebSearch,
          isVoiceInput: wasVoiceInput,
          userName: userName,
          tutorMode: effectiveTutorMode,
          history: historyPayload,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Streaming response failed');
      }

      const reader = response.body.getReader();
      streamReaderRef.current = reader;
      const decoder = new TextDecoder();
      let accumulatedText = '';
      let webSources: WebSource[] = [];
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || !isMountedRef.current) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const parsed = JSON.parse(trimmed.slice(6));
              if (parsed.chunk) {
                accumulatedText += parsed.chunk;
                if (streamPlayer) {
                  streamPlayer.feed(parsed.chunk);
                }
                setMessages((prev) => {
                  const copy = [...prev];
                  const lastIdx = copy.length - 1;
                  if (copy[lastIdx] && copy[lastIdx].role === 'assistant') {
                    copy[lastIdx] = {
                      ...copy[lastIdx],
                      text: accumulatedText,
                    };
                  }
                  return copy;
                });
              }
              if (parsed.webSources && parsed.webSources.length > 0) {
                webSources = parsed.webSources;
              }
              if (parsed.done) {
                if (parsed.fullText && !accumulatedText) {
                  accumulatedText = parsed.fullText;
                  if (streamPlayer) {
                    streamPlayer.feed(accumulatedText);
                  }
                }
              }
            } catch (e) {
              // Ignore partial chunk JSON errors
            }
          }
        }
      }

      // Clean any navigation/control tags from stream and trigger actions if emitted by LLM
      const cleanStreamText = (raw: string) => {
        const navMatch = raw.match(/\[\[NAVIGATE:\s*([a-zA-Z0-9_\-]+)\]\]/);
        const ctrlMatch = raw.match(/\[\[CONTROL:\s*([a-zA-Z0-9_\-]+)\]\]/);
        if (navMatch && !initialExecutedAction) {
          const target = navMatch[1].toLowerCase();
          if (target === 'derivation' || target === 'derivations') {
            setTutorTab('derivation');
            onNavigateTab?.('equations');
            if (typeof window !== 'undefined' && window.innerWidth >= 640) setIsDocked(true);
          } else if (['controls', 'graphs', 'equations', 'coaching', 'jee', 'questions'].includes(target)) {
            onNavigateTab?.(target as LabTabKey);
            onScrollToSection?.(`section-${target}`);
            if (typeof window !== 'undefined' && window.innerWidth >= 640) setIsDocked(true);
          } else if (target === 'syllabus') {
            onOpenSyllabusDirectory?.();
          } else if (target === 'formula-hub') {
            onOpenFormulaHub?.();
          } else if (target === 'pdf') {
            onOpenPdfModal?.();
          } else if (target === '3d') {
            onScrollToSection?.('section-3d');
            if (typeof window !== 'undefined' && window.innerWidth >= 640) setIsDocked(true);
          }
        }
        if (ctrlMatch && !initialExecutedAction) {
          const act = ctrlMatch[1].toLowerCase();
          if (act === 'play' && !isPlaying) onTogglePlay?.();
          else if (act === 'pause' && isPlaying) onTogglePlay?.();
          else if (act === 'reset') onResetSimulation?.();
          else if (act === 'vectors') onToggleVectors?.();
        }
        return raw.replace(/\[\[(NAVIGATE|CONTROL|CONCEPT):\s*[^\]]+\]\]/g, '').trim();
      };

      if (accumulatedText.trim().length > 0) {
        finalText = cleanStreamText(accumulatedText);
      } else if (cmd.isCommand && cmd.reasoningText) {
        finalText = cmd.reasoningText;
      } else {
        finalText = generateFallbackResponse(textToSend, currentConcept, derivation, currentParams, effectiveTutorMode);
      }

      // Finalize message with complete text and sources
      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (copy[lastIdx] && copy[lastIdx].role === 'assistant') {
          copy[lastIdx] = {
            ...copy[lastIdx],
            text: finalText,
            webSources: webSources.length > 0 ? webSources : copy[lastIdx].webSources,
          };
        }
        return copy;
      });
    } catch (err: any) {
      if (err.name === 'AbortError' || err.message?.includes('aborted')) {
        // User intentionally barged in; do not treat as failure
        return;
      }
      console.error('Error during streaming:', err);
      if (streamPlayer) {
        streamPlayer.stop();
        activeStreamPlayerRef.current = null;
        setPlayingMessageIndex(null);
        setIsGeneratingVoice(false);
      }
      if (cmd.isCommand && cmd.reasoningText) {
        finalText = cmd.reasoningText;
      } else {
        finalText = generateFallbackResponse(textToSend, currentConcept, derivation, currentParams, effectiveTutorMode);
      }
      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (copy[lastIdx] && copy[lastIdx].role === 'assistant') {
          copy[lastIdx] = {
            role: 'assistant',
            text: finalText,
            executedAction: initialExecutedAction,
          };
        } else {
          copy.push({ role: 'assistant', text: finalText, executedAction: initialExecutedAction });
        }
        return copy;
      });
      if (shouldPlayVoice && finalText) {
        playVoiceResponse(finalText, assistantMsgIndex);
      }
    } finally {
      if (streamReaderRef.current) {
        try {
          streamReaderRef.current.releaseLock();
        } catch {}
        streamReaderRef.current = null;
      }
      abortControllerRef.current = null;
      if (isMountedRef.current) {
        setLoading(false);
      }
      if (streamPlayer) {
        streamPlayer.flush();
      }
    }
  };

  const handleCopy = async (text: string, idx: number) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedIndex(idx);
      scheduleTimeout(() => {
        if (isMountedRef.current) setCopiedIndex(null);
      }, 2000);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          className={
            isDocked
              ? 'fixed inset-0 z-[70] flex justify-end p-0 sm:p-3 pointer-events-none'
              : 'fixed inset-0 z-[70] flex items-center justify-center p-0 sm:p-4 bg-black/90 backdrop-blur-md overflow-hidden pointer-events-auto'
          }
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-tutor-title"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`bg-[#0B0D16] border-0 sm:border sm:border-cyan-500/40 rounded-none sm:rounded-2xl flex flex-col min-h-0 shadow-2xl overflow-hidden cursor-default text-zinc-200 select-text touch-auto relative anim-ai-quantum-glow ai-grid-pattern ${
              isDocked
                ? 'w-full sm:w-[500px] lg:w-[540px] h-[100vh] h-[100dvh] sm:h-[96dvh] max-h-[100dvh] pointer-events-auto shadow-[0_0_50px_rgba(0,0,0,0.8)] border-cyan-500/60'
                : 'w-full max-w-4xl h-[100vh] h-[100dvh] sm:h-[92dvh] max-h-[100dvh]'
            }`}
          >
            {/* Holographic Top Laser Accent Line */}
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent anim-ai-shimmer pointer-events-none z-30 opacity-90" />

            {/* Header: Title, Model Badge & Exit */}
            <div className="p-3 sm:p-4 border-b border-white/[0.08] flex items-center justify-between bg-[#121422]/95 backdrop-blur-md gap-2 flex-wrap sm:flex-nowrap relative z-20">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                {/* Alive AI Tutor 3D Floating Avatar Companion */}
                <AliveAiTutorAvatar
                  size="sm"
                  isThinking={loading && !messages[messages.length - 1]?.text}
                  isAnswering={loading && Boolean(messages[messages.length - 1]?.text)}
                  isSpeaking={playingMessageIndex !== null}
                  isListening={isRecording}
                  isSurprised={isBargeInActive}
                  isHappy={!loading && playingMessageIndex === null}
                  interactive={true}
                  onClick={() => {
                    unlockAudio();
                    const greeting = userName
                      ? `Hi ${userName}! I'm Nemo, active and ready to conquer physics doubts with you!`
                      : `Hello! I'm Nemo, active and ready to solve your doubts!`;
                    playTutorVoice(
                      greeting,
                      () => {},
                      () => {},
                      { voice: selectedVoiceName, rate: voiceSpeed, pitch: 1.05 }
                    ).catch(() => {});
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 id="ai-tutor-title" className="text-sm sm:text-base font-bold text-white truncate flex items-center gap-1.5">
                      <span>Nemo</span>
                      <span className="text-xs text-cyan-400 font-semibold">• AI Physics Tutor &amp; Doubt Solver</span>
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1 shadow-[0_0_8px_rgba(6,182,212,0.2)]">
                      <Zap className="w-3 h-3 text-cyan-400 animate-pulse" />
                      Gemini Neural Engine
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                      <Eye className="w-3 h-3 text-emerald-400 animate-pulse" />
                      {tutorMode === 'general' ? 'Universal Physics' : 'Live 3D Vision'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    {tutorMode === 'general' ? (
                      <>
                        <span className="text-[11px] sm:text-xs text-zinc-400">Active Scope:</span>
                        <span className="text-[11px] sm:text-xs font-semibold text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 rounded-lg">
                          All Physics Topics (General Chat)
                        </span>
                        <button
                          type="button"
                          onClick={() => setTutorMode('apparatus')}
                          className="text-[10px] text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 rounded-lg font-semibold transition"
                          title={`Switch to Live 3D Apparatus mode (${currentConcept.title})`}
                        >
                          Switch to Live 3D ({currentConcept.title})
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-[11px] sm:text-xs text-zinc-400">
                          {currentView === 'home' ? 'Selected Apparatus:' : 'Live 3D Apparatus:'}
                        </span>
                        {onSelectConcept && allConcepts.length > 0 ? (
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onClick={() => setIsConceptDropdownOpen(!isConceptDropdownOpen)}
                              className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-cyan-300 hover:text-cyan-200 font-semibold bg-white/[0.05] hover:bg-white/[0.1] px-2 py-0.5 rounded-lg border border-cyan-500/30 transition"
                              title="Click to switch physics apparatus"
                            >
                              <span className="truncate max-w-[180px] sm:max-w-[260px]">{currentConcept.title}</span>
                              <ChevronDown className={`w-3 h-3 transition-transform ${isConceptDropdownOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {isConceptDropdownOpen && (
                              <div className="absolute left-0 top-full mt-1.5 w-64 max-h-60 overflow-y-auto bg-[#0d0f1a] border border-cyan-500/40 rounded-xl shadow-2xl p-1 z-50 divide-y divide-white/[0.06] backdrop-blur-xl">
                                {allConcepts.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => {
                                      onSelectConcept(c);
                                      setIsConceptDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition flex flex-col gap-0.5 ${
                                      c.id === currentConcept.id
                                        ? 'bg-cyan-500/20 text-cyan-200 font-bold border border-cyan-500/30'
                                        : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                                    }`}
                                  >
                                    <span className="font-semibold truncate">{c.title}</span>
                                    <span className="text-[10px] text-zinc-500">{c.topic}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-cyan-300 font-semibold text-[11px] sm:text-xs">
                            {currentConcept.title} ({currentConcept.topic})
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Header Controls: Waveform & Exit Button */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Waveform Visualizer in Header */}
                <AudioWaveformVisualizer
                  isPlaying={playingMessageIndex !== null}
                  isStreaming={loading && autoVoiceResponse}
                  voiceName="Neural"
                  size="sm"
                  showLabel={true}
                  className="hidden md:inline-flex"
                />

                {/* Dock / Full Screen Toggle */}
                <button
                  type="button"
                  onClick={() => setIsDocked(!isDocked)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border min-h-[42px] sm:min-h-[36px] touch-manipulation active:scale-95 ${
                    isDocked
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/25 font-black'
                      : 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 hover:text-white border-white/[0.08]'
                  }`}
                  title={isDocked ? 'Expand Full Screen Modal' : 'Dock Nemo to Side (View & Control 3D Lab Simultaneously)'}
                  aria-label="Toggle Docked Side Mode"
                >
                  {isDocked ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isDocked ? 'Full Screen' : 'Dock to Side'}</span>
                </button>

                <button
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 hover:text-rose-200 border border-rose-500/30 flex items-center gap-1.5 transition shadow-xs active:scale-95 min-h-[42px] sm:min-h-[36px]"
                  title="Close AI Tutor (Esc)"
                  aria-label="Exit AI Tutor"
                >
                  <X className="w-4 h-4 text-rose-400" />
                  <span className="hidden sm:inline font-semibold">Exit Tutor</span>
                  <span className="px-1 py-0.2 rounded bg-rose-500/20 text-[10px] font-mono">Esc</span>
                </button>
              </div>
            </div>

            {/* Smart Feature Control Bar: Thinking Mode, Web Search, Voice Feedback Switches */}
            <div className="px-3.5 sm:px-4 py-2 bg-[#0A0B10] border-b border-white/[0.08] flex items-center justify-between gap-2 flex-wrap text-xs shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                {/* 1. Thinking Mode Toggle */}
                <button
                  onClick={() => setThinkingMode(!thinkingMode)}
                  className={`px-2.5 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 border min-h-[32px] ${
                    thinkingMode
                      ? 'bg-gradient-to-r from-purple-500/20 to-indigo-500/20 text-purple-200 border-purple-500/40 shadow-xs shadow-purple-500/10'
                      : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200'
                  }`}
                  title={thinkingMode ? 'Thinking Mode is ON (Deep Step-by-Step JEE Advanced Reasoning)' : 'Enable Thinking Mode'}
                >
                  <BrainCircuit className={`w-3.5 h-3.5 ${thinkingMode ? 'text-purple-400 animate-pulse' : 'text-zinc-500'}`} />
                  <span>Thinking Mode</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                      thinkingMode ? 'bg-purple-500/30 text-purple-300' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {thinkingMode ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* 2. Web Search Grounding Toggle */}
                <button
                  onClick={() => setEnableWebSearch(!enableWebSearch)}
                  className={`px-2.5 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 border min-h-[32px] ${
                    enableWebSearch
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40 shadow-xs shadow-cyan-500/10'
                      : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200'
                  }`}
                  title={enableWebSearch ? 'Web Search is ON (Fetches live JEE syllabus & physical data)' : 'Enable Web Search Grounding'}
                >
                  <Globe className={`w-3.5 h-3.5 ${enableWebSearch ? 'text-cyan-400' : 'text-zinc-500'}`} />
                  <span>Web Data</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                      enableWebSearch ? 'bg-cyan-500/30 text-cyan-300' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {enableWebSearch ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* 3. Auto Voice Response Toggle */}
                <button
                  onClick={() => setAutoVoiceResponse(!autoVoiceResponse)}
                  className={`px-2.5 py-1.5 rounded-xl font-semibold transition hidden sm:flex items-center gap-1.5 border min-h-[32px] ${
                    autoVoiceResponse
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                      : 'bg-white/[0.03] text-zinc-400 border-white/[0.06]'
                  }`}
                  title="Auto-speak voice answers when doubt is asked via microphone"
                >
                  <Volume2 className={`w-3.5 h-3.5 ${autoVoiceResponse ? 'text-emerald-400' : 'text-zinc-500'}`} />
                  <span>Voice Replies</span>
                </button>

                {/* 4. Voice Speed & Tone Selector */}
                <div className="flex items-center gap-1.5 pl-1 border-l border-white/[0.1] flex-wrap">
                  {/* 4. Voice Selection (Kore / Aoede / Puck) */}
                  <button
                    onClick={() => {
                      const voices = ['Kore', 'Aoede', 'Puck', 'Fenrir', 'Zephyr'];
                      const nextIdx = (voices.indexOf(selectedVoiceName) + 1) % voices.length;
                      setSelectedVoiceName(voices[nextIdx]);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/40 transition flex items-center gap-1 shadow-xs"
                    title="Click to cycle tutor voice"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Voice:</span>
                    <span className="text-cyan-100 font-black bg-cyan-900/60 px-1.5 py-0.2 rounded border border-cyan-400/40">{selectedVoiceName}</span>
                  </button>

                  <button
                    onClick={() => {
                      unlockAudio();
                      const sampleText = `Hey there! I'm speaking with the ${selectedVoiceName} neural voice. Let's conquer JEE physics together with step-by-step clarity!`;
                      playTutorVoice(
                        sampleText,
                        () => setSpeechError(null),
                        () => {},
                        { voice: selectedVoiceName, rate: voiceSpeed, pitch: 1.05 }
                      ).catch(() => {});
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 transition flex items-center gap-1"
                    title="Test Neural Voice for AI Tutor"
                  >
                    <Volume2 className="w-3 h-3 text-emerald-400" />
                    <span>Test Voice</span>
                  </button>

                  <button
                    onClick={() => {
                      const nextSpeed = voiceSpeed === 1.03 ? 1.15 : voiceSpeed === 1.15 ? 0.95 : 1.03;
                      setVoiceSpeed(nextSpeed);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] transition hidden sm:inline-block"
                    title="Toggle speech pace (Normal / Fast / Steady)"
                  >
                    Speed: {voiceSpeed === 1.03 ? '1.0x' : voiceSpeed === 1.15 ? '1.15x' : '0.95x'}
                  </button>

                  {/* 5. Voice Cache Management Button */}
                  <button
                    onClick={() => {
                      refreshCacheStats();
                      setShowVoiceCacheModal(true);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 transition flex items-center gap-1"
                    title="Manage Audio Cache & Voice Performance"
                  >
                    <Database className="w-3 h-3 text-indigo-400" />
                    <span>Cache ({voiceCacheStats.itemCount})</span>
                  </button>
                </div>
              </div>

              {/* Speech Error Banner if any */}
              {speechError && (
                <div className="text-[11px] text-rose-400 font-medium flex items-center gap-1 bg-rose-950/40 px-2 py-0.5 rounded-lg border border-rose-500/30 truncate max-w-[280px]">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span className="truncate">{speechError}</span>
                </div>
              )}
            </div>

            {/* Mode Selector Tabs + General / Live 3D Apparatus Switcher */}
            <div className="px-3.5 sm:px-4 py-2 bg-[#0C0D14] border-b border-white/[0.06] flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setTutorTab('chat')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] touch-manipulation ${
                    tutorTab === 'chat'
                      ? 'bg-cyan-500 text-slate-950 font-bold shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200 bg-white/[0.04]'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>AI Doubt Chat</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTutorTab('derivation')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] touch-manipulation ${
                    tutorTab === 'derivation'
                      ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white font-bold shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200 bg-white/[0.04]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Calculus Derivation</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTutorTab('shortcuts')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 min-h-[34px] touch-manipulation ${
                    tutorTab === 'shortcuts'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200 bg-white/[0.04]'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>JEE Shortcuts &amp; Traps</span>
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Explicit Dual-Mode Switcher: General Physics (Default) vs Live 3D Apparatus */}
                <div
                  className="flex items-center p-0.5 rounded-xl bg-[#070912] border border-cyan-500/30 shadow-inner"
                  role="group"
                  aria-label="Tutor Answering Mode"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTutorMode('general');
                      setTutorTab('chat');
                      setIsConceptDropdownOpen(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 min-h-[28px] ${
                      tutorMode === 'general'
                        ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                    title="Default Mode: Ask any general physics question across all chapters & domains"
                  >
                    <Globe className="w-3 h-3" />
                    <span>General Physics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTutorMode('apparatus');
                      setTutorTab('chat');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 min-h-[28px] ${
                      tutorMode === 'apparatus'
                        ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                    title="Inspect & discuss the active 3D physics apparatus (also supports general physics questions)"
                  >
                    <Compass className="w-3 h-3" />
                    <span>Live 3D Apparatus</span>
                  </button>
                </div>

                {/* New Chat Reset Button */}
                <button
                  type="button"
                  onClick={() => {
                    handleBargeIn('new_chat');
                    setMessages([{ role: 'assistant', text: initialGreeting }]);
                  }}
                  disabled={loading}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 hover:text-white border border-white/[0.08] transition flex items-center gap-1 min-h-[30px]"
                  title="Start a fresh physics conversation"
                >
                  <RotateCcw className="w-3 h-3 text-cyan-400" />
                  <span>New Chat</span>
                </button>
              </div>
            </div>

            {/* Voice Commands & App Navigation Quick Bar */}
            {tutorTab === 'chat' && (
              <div className="px-3.5 sm:px-4 py-1.5 bg-[#070B16] border-b border-cyan-500/20 flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 shrink-0 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-emerald-400" />
                  Voice Commands:
                </span>
                {[
                  { label: '📐 Show Derivations', prompt: 'Navigate to derivations for this chapter' },
                  { label: '🎛️ Controls HUD', prompt: 'Navigate to parameters and controls' },
                  { label: '📈 Real-Time Graphs', prompt: 'Navigate to analytical graphs panel' },
                  { label: '🧮 Equations Explorer', prompt: 'Navigate to equations and formulas' },
                  { label: '🏆 JEE Strategy', prompt: 'Navigate to JEE strategy and exam traps' },
                  { label: '📝 Practice Arena', prompt: 'Navigate to practice questions arena' },
                  { label: '📚 CBSE & JEE Syllabus', prompt: 'Open the complete syllabus directory' },
                  { label: '📖 Formula Hub', prompt: 'Open the global formula directory hub' },
                  { label: '📥 Download PDF', prompt: 'Open downloadable PDF formula sheets' },
                  { label: isPlaying ? '⏸️ Pause Sim' : '▶️ Play Sim', prompt: isPlaying ? 'Pause simulation' : 'Play simulation' },
                  { label: '🔄 Reset Sim', prompt: 'Reset simulation to t=0' },
                  { label: '↗️ Toggle Vectors', prompt: 'Toggle 3D vector fields' },
                  { label: '🔲 Focus Mode', prompt: 'Toggle full-screen focus mode' },
                ].map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      handleBargeIn('cmd_chip_clicked');
                      handleSend(item.prompt, false);
                    }}
                    disabled={loading}
                    className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-emerald-950/40 hover:bg-emerald-500/20 text-emerald-300 hover:text-emerald-100 border border-emerald-500/30 hover:border-emerald-400/60 whitespace-nowrap transition shrink-0 min-h-[26px] touch-manipulation flex items-center gap-1 shadow-xs hover:shadow-[0_0_10px_rgba(16,185,129,0.25)]"
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Quick Suggestion Chips (when in Chat mode) */}
            {tutorTab === 'chat' && (
              <div className="px-3.5 sm:px-4 py-2 bg-[#0E0F17] border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 shrink-0 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  Suggestions:
                </span>
                {quickPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      handleBargeIn('suggestion_clicked');
                      handleSend(prompt);
                    }}
                    disabled={loading}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#161724] hover:bg-cyan-500/15 text-zinc-300 hover:text-cyan-300 border border-white/[0.06] hover:border-cyan-500/30 whitespace-nowrap transition shrink-0 min-h-[28px] touch-manipulation"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Physics Exploration Prompts */}
            {tutorTab === 'chat' && (
              <div className="px-3.5 sm:px-4 py-1.5 bg-[#080910] border-b border-white/[0.04] flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 shrink-0 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-cyan-400 animate-pulse" />
                  {tutorMode === 'general' ? 'Topic Doubts:' : 'Apparatus Doubts:'}
                </span>
                {(tutorMode === 'general'
                  ? [
                      `Explain wave-particle duality & de Broglie wavelength λ = h/p`,
                      `How does Gauss's Law simplify electric fields with spherical symmetry?`,
                      `Explain the Second Law of Thermodynamics & entropy ΔS ≥ 0`,
                      `Derive relativistic Doppler shift & Lorentz factor γ`,
                      `Explain angular momentum conservation in rotating rigid bodies`,
                      `How does diffraction limit optical resolving power (Rayleigh criterion)?`,
                    ]
                  : currentConcept.jeeMain.commonPatterns?.length
                  ? [
                      `Derive core equations for ${currentConcept.title}`,
                      ...currentConcept.jeeMain.commonPatterns.slice(0, 3),
                      `What's the #1 trap in ${currentConcept.title}?`,
                      `Inspect active 3D parameters and verify state`,
                    ]
                  : [
                      `Derive ${currentConcept.formulas[0]?.name || currentConcept.title}`,
                      `Explain physical intuition of ${currentConcept.title}`,
                      `High-yield shortcuts for JEE Advanced`,
                      `Inspect active 3D parameters and verify state`,
                    ]
                ).map((cmd, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      handleBargeIn('cmd_chip_clicked');
                      handleSend(cmd, false);
                    }}
                    disabled={loading}
                    className="px-2.5 py-0.8 rounded-lg text-[10.5px] font-medium bg-cyan-950/40 hover:bg-cyan-500/20 text-cyan-300 hover:text-cyan-100 border border-cyan-500/30 hover:border-cyan-400/60 whitespace-nowrap transition shrink-0 min-h-[26px] touch-manipulation flex items-center gap-1 shadow-xs hover:shadow-[0_0_10px_rgba(6,182,212,0.25)]"
                  >
                    <span>💡 {cmd}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Main Content Area */}
            {tutorTab === 'chat' && (
              <div className="flex-1 min-h-0 p-3.5 sm:p-4 overflow-y-auto space-y-4 bg-[#090A0E] pb-6 sm:pb-8">
                {/* JEE Physics Doubts Quick Guide when starting a session */}
                {messages.length <= 1 && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#0c1228] via-[#090e1f] to-[#060815] border border-cyan-500/30 shadow-xl flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left relative overflow-hidden anim-ai-quantum-glow">
                    <div
                      className="absolute top-0 right-0 w-48 h-48 rounded-full pointer-events-none"
                      style={{ background: 'radial-gradient(circle, rgba(6, 182, 212, 0.14) 0%, transparent 70%)' }}
                    />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                        <span className="text-sm sm:text-base font-black text-white">
                          {userName ? `Welcome ${userName}!` : 'Welcome!'} Ready to solve any physics doubt
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            tutorMode === 'general'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {tutorMode === 'general'
                            ? 'General Physics Chat (Default)'
                            : `Live 3D Apparatus: ${currentConcept.title}`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed max-w-xl">
                        {tutorMode === 'general'
                          ? 'Ask anything across Mechanics, Electromagnetism, Thermodynamics, Optics, Quantum Mechanics, Relativity, or JEE/CBSE problems. Switch to Live 3D Apparatus anytime to analyze the background simulation!'
                          : `Nemo monitors your live 3D setup for ${currentConcept.title} in real time—and you can still ask general physics questions across any topic anytime!`}
                      </p>
                      <div className="flex items-center justify-center sm:justify-start gap-3 pt-1 text-[11px] text-zinc-400 flex-wrap">
                        <span className="flex items-center gap-1 text-cyan-300 font-semibold">
                          <Globe className="w-3.5 h-3.5" /> {tutorMode === 'general' ? 'All Physics Domains' : 'Live 3D Vision + All Topics'}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                          <Volume2 className="w-3.5 h-3.5" /> Neural Spoken Voice
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-purple-300 font-semibold">
                          <BrainCircuit className="w-3.5 h-3.5" /> Thinking Mode
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {messages.map((msg, idx) => {
                  const isPlayingThis = playingMessageIndex === idx;

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[95%] sm:max-w-[88%] rounded-2xl px-3.5 sm:px-4 py-3 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-br-none shadow-md font-medium'
                            : 'bg-[#12131F] text-zinc-200 border border-white/[0.08] rounded-bl-none shadow-lg'
                        }`}
                      >
                        {/* Assistant Header with Voice Playback & Copy Buttons */}
                        {msg.role === 'assistant' && (
                          <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-white/[0.08] text-[10px] text-zinc-400 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-cyan-400 flex items-center gap-1.5">
                                <Bot className="w-3.5 h-3.5 text-cyan-400" />
                                AI Physics Tutor
                              </span>

                              {/* Thinking Mode Tag */}
                              {msg.thinkingModeActive && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-0.5">
                                  <BrainCircuit className="w-2.5 h-2.5" /> Deep Reasoning
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              {/* Animated Waveform when message is actively speaking */}
                              {isPlayingThis && (
                                <AudioWaveformVisualizer
                                  isPlaying={true}
                                  voiceName="Neural"
                                  size="sm"
                                  showLabel={false}
                                  className="py-0.5 px-2 bg-amber-500/10 border-amber-500/30"
                                />
                              )}

                              {/* Voice Listen Button */}
                              <button
                                onClick={() => playVoiceResponse(msg.text, idx)}
                                className={`px-2 py-0.8 rounded-lg text-[10px] font-bold transition flex items-center gap-1 border min-h-[26px] ${
                                  isPlayingThis
                                    ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-xs'
                                    : 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 hover:text-white border-white/[0.08]'
                                }`}
                                title={isPlayingThis ? 'Stop Voice Audio' : 'Play Voice Response (Gemini TTS)'}
                              >
                                {isPlayingThis ? (
                                  <>
                                    <VolumeX className="w-3 h-3" />
                                    <span>Stop Voice</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3 h-3 text-cyan-400" />
                                    <span>{isGeneratingVoice && isPlayingThis ? 'Synthesizing...' : 'Voice Read'}</span>
                                  </>
                                )}
                              </button>

                              {/* Copy Button */}
                              <button
                                onClick={() => handleCopy(msg.text, idx)}
                                title="Copy response"
                                className="hover:text-white transition flex items-center gap-1 p-1 rounded hover:bg-white/[0.08]"
                              >
                                {copiedIndex === idx ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span className="hidden xs:inline">{copiedIndex === idx ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* User Voice Input Badge */}
                        {msg.role === 'user' && msg.isVoiceInput && (
                          <div className="flex items-center gap-1 text-[10px] text-cyan-200 mb-1 opacity-90">
                            <Mic className="w-3 h-3" />
                            <span>Spoken via Microphone</span>
                          </div>
                        )}

                        {/* Executed Action Holographic Badge */}
                        {msg.executedAction && (
                          <div className="mb-2.5 p-2 sm:p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/80 via-indigo-950/70 to-emerald-950/80 border border-cyan-500/40 shadow-md flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center justify-center shrink-0">
                                <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                              </span>
                              <div className="flex flex-col min-w-0">
                                <span className="text-[11px] font-bold text-cyan-200 truncate flex items-center gap-1.5">
                                  <span>{msg.executedAction.title}</span>
                                </span>
                                <span className="text-[10px] text-zinc-300 truncate">
                                  {msg.executedAction.description}
                                </span>
                              </div>
                            </div>
                            {msg.executedAction.target && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shrink-0">
                                {msg.executedAction.badge || 'Executed'}
                              </span>
                            )}
                          </div>
                        )}

                        {/* High-fidelity MathMarkdown rendering */}
                        <MathMarkdown content={msg.text} />

                        {/* Grounded Web Sources Citations if present */}
                        {msg.webSources && msg.webSources.length > 0 && (
                          <div className="mt-3 pt-2 border-t border-white/[0.08]">
                            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                              <Globe className="w-3 h-3 text-cyan-400" />
                              Web References & Verified Data:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.webSources.map((source, sIdx) => (
                                <a
                                  key={sIdx}
                                  href={source.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-0.8 rounded-md bg-[#181928] hover:bg-cyan-500/20 text-[10px] text-cyan-300 hover:text-cyan-200 border border-white/[0.06] hover:border-cyan-500/30 flex items-center gap-1 transition truncate max-w-[240px]"
                                  title={source.uri}
                                >
                                  <span className="truncate">{source.title}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 text-zinc-400" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Loading state with Thinking Mode indicator & Holographic Synchrotron animation */}
                {loading && (
                  <div className="relative overflow-hidden flex items-center gap-3.5 text-xs text-cyan-200 bg-gradient-to-r from-[#0C1022] via-[#0F1530] to-[#0A0E1E] p-3.5 sm:p-4 rounded-2xl w-fit max-w-[95%] border border-cyan-400/40 shadow-[0_0_25px_rgba(6,182,212,0.25)] anim-ai-quantum-glow">
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-400/15 to-transparent anim-ai-shimmer pointer-events-none" />
                    
                    <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center shadow-[0_0_12px_rgba(0,240,255,0.4)] shrink-0">
                      <BrainCircuit className="w-4 h-4 text-cyan-300 animate-pulse" />
                    </div>

                    <div className="flex flex-col gap-0.5 relative z-10">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-white tracking-wide">
                          {thinkingMode ? 'Deep Thinking & Mathematical Derivation' : 'Synthesizing Physics Explanation'}
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping delay-100" />
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping delay-200" />
                        </span>
                      </div>
                      <span className="text-[11px] text-cyan-300/80">
                        {thinkingMode
                          ? 'Formulating multi-step calculus, KaTeX equations, and intuitive breakdown...'
                          : 'Querying Gemini neural physics models with live context...'}
                      </span>
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef} className="h-4 sm:h-6 shrink-0" />
              </div>
            )}

            {/* Tab 2: Full Calculus Derivation View */}
            {tutorTab === 'derivation' && (
              <div className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto space-y-4 bg-[#090A0E]">
                {/* Concept Selector & Quick Actions inside Derivation View */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-[#111220] border border-indigo-500/30 shadow-md">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <BookOpen className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-xs font-bold text-zinc-200 shrink-0">Derivation Topic:</span>
                    <select
                      value={activeDerivationConcept.id}
                      onChange={(e) => {
                        const found = allConcepts.find((c) => c.id === e.target.value);
                        if (found) {
                          setActiveDerivationConcept(found);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0A0B14] border border-cyan-500/40 text-base sm:text-xs text-cyan-200 font-semibold focus:outline-none focus:border-cyan-400 w-full sm:w-auto sm:max-w-[260px] truncate min-h-[44px] sm:min-h-[34px]"
                    >
                      {allConcepts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeDerivationConcept.id !== currentConcept.id && onSelectConcept && (
                      <button
                        onClick={() => {
                          onSelectConcept(activeDerivationConcept);
                          onSetView?.('lab');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-[11px] font-bold transition flex items-center gap-1 min-h-[30px]"
                        title="Load this concept into the 3D physics laboratory"
                      >
                        <Compass className="w-3 h-3" />
                        <span>Load Apparatus</span>
                      </button>
                    )}

                    {onNavigateTab && (
                      <button
                        onClick={() => {
                          onNavigateTab('equations');
                          onScrollToSection?.('section-equations');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 text-[11px] font-bold transition flex items-center gap-1 min-h-[30px]"
                        title="Sync with laboratory Equations & Derivations panel"
                      >
                        <Layers className="w-3 h-3" />
                        <span>Sync with Lab</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        const textToRead = `${derivation.title}. Governing Law: ${derivation.coreLaw}. Key result: ${derivation.jeeInsight}`;
                        unlockAudio();
                        playTutorVoice(textToRead, () => {}, () => {}, { voice: selectedVoiceName, rate: voiceSpeed, pitch: 1.05 }).catch(() => {});
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold transition flex items-center gap-1 min-h-[30px]"
                      title="Read derivation overview aloud using Nemo voice"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Read Aloud</span>
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#131426] border border-indigo-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <span><Latex>{derivation.title}</Latex></span>
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                      Step-by-Step Calculus
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    <span className="font-semibold text-zinc-100">Governing Law:</span> <Latex>{derivation.coreLaw}</Latex>
                  </p>
                </div>

                {/* Steps */}
                <div className="space-y-3">
                  {derivation.steps.map((s) => (
                    <div
                      key={s.stepNumber}
                      className="p-3.5 sm:p-4 rounded-2xl bg-[#11121C] border border-white/[0.08] space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center text-xs font-bold shrink-0">
                          {s.stepNumber}
                        </span>
                        <h5 className="text-xs font-bold text-zinc-200">
                          <Latex>{s.title}</Latex>
                        </h5>
                      </div>
                      <div className="py-2.5 px-3 rounded-xl bg-[#161726] border border-white/[0.06] text-center overflow-x-auto">
                        <Latex math={s.latex} displayMode className="text-cyan-200 font-mono text-xs sm:text-sm" />
                      </div>
                      <p className="text-[12px] text-zinc-400 leading-relaxed">
                        <Latex>{s.explanation}</Latex>
                      </p>
                    </div>
                  ))}
                </div>

                {/* Final Result */}
                <div className="p-4 rounded-2xl bg-[#131422] border border-cyan-500/30 space-y-2">
                  <div className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                    Final Result Formulation:
                  </div>
                  <div className="py-3 px-4 rounded-xl bg-[#0B0C12] border border-cyan-500/20 text-center overflow-x-auto">
                    <Latex math={derivation.finalResultLatex} displayMode className="text-cyan-300 font-mono text-sm" />
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: JEE Shortcuts & Traps */}
            {tutorTab === 'shortcuts' && (
              <div className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto space-y-4 bg-[#090A0E]">
                {/* Shortcuts */}
                <div className="p-4 rounded-2xl bg-[#11121B] border border-emerald-500/25 space-y-3">
                  <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    <span>High-Yield JEE Shortcuts & Ratios</span>
                  </div>
                  <ul className="space-y-2">
                    {currentConcept.jeeMain.keyShortcuts.map((sc, idx) => (
                      <li
                        key={idx}
                        className="p-3 rounded-xl bg-[#151624] border border-emerald-500/20 text-xs text-zinc-300 leading-relaxed flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                        <span><Latex>{sc}</Latex></span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Traps */}
                <div className="p-4 rounded-2xl bg-[#11121B] border border-rose-500/25 space-y-3">
                  <div className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>Negative Marking Exam Traps</span>
                  </div>
                  <ul className="space-y-2">
                    {currentConcept.jeeMain.trapAlerts.map((trap, idx) => (
                      <li
                        key={idx}
                        className="p-3 rounded-xl bg-[#181116] border border-rose-500/20 text-xs text-rose-200/90 leading-relaxed flex items-start gap-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400 mt-1.5 shrink-0" />
                        <span><Latex>{trap}</Latex></span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Speech Permission or Network Error Banner */}
            {speechError && (
              <div className="px-4 py-2 bg-rose-950/90 border-t border-rose-500/50 flex items-center justify-between gap-2 text-xs text-rose-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{speechError}</span>
                </div>
                <button
                  onClick={() => setSpeechError(null)}
                  className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/40 text-rose-200 text-[10px] font-bold"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* AI Transcribing in Progress with Gemini */}
            {isTranscribing && (
              <div className="px-4 py-2 bg-gradient-to-r from-cyan-950/90 via-indigo-950/90 to-purple-950/90 border-t border-cyan-500/50 flex items-center justify-center gap-2 text-xs text-cyan-200 animate-pulse">
                <Zap className="w-4 h-4 text-cyan-400 animate-spin" />
                <span className="font-bold">Transcribing your voice doubt with Gemini Multimodal Model...</span>
              </div>
            )}

            {/* Voice Recording Listening Banner with Realtime Audio Meter */}
            {isRecording && (
              <div className="px-4 py-2 bg-gradient-to-r from-emerald-950/90 via-teal-950/90 to-cyan-950/90 border-t border-emerald-500/50 flex items-center justify-between gap-2 text-xs text-emerald-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AudioWaveformVisualizer
                    isListening={true}
                    audioLevel={audioLevel}
                    size="sm"
                    showLabel={false}
                    className="py-0.5 px-2 bg-emerald-900/40 border-emerald-500/40"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold flex items-center gap-1.5 text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                      Listening to your doubt...
                    </span>
                    <span className="text-[11px] text-zinc-300 truncate">
                      {accumulatedTranscriptRef.current || 'Speak naturally (JEE queries, derivations, doubts)...'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => stopVoiceRecording(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-zinc-300 font-bold text-[11px] transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => stopVoiceRecording(true)}
                    className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-[11px] hover:brightness-110 transition shadow-md shadow-emerald-500/20"
                  >
                    Done & Send
                  </button>
                </div>
              </div>
            )}

            {/* Active Voice Playing & Single Clear Barge-In Banner */}
            {(playingMessageIndex !== null || isGeneratingVoice) && !isRecording && (
              <div className="px-3.5 sm:px-4 py-2 bg-gradient-to-r from-amber-950/80 via-indigo-950/80 to-cyan-950/80 border-t border-amber-500/40 flex items-center justify-between gap-2 text-xs text-amber-200 shadow-md">
                <div className="flex items-center gap-2 min-w-0">
                  <AudioWaveformVisualizer
                    isPlaying={true}
                    voiceName="Neural"
                    size="sm"
                    showLabel={false}
                    className="py-0.5 px-2 bg-amber-900/40 border-amber-500/40 shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-zinc-200 flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                      Tutor speaking • <span className="text-amber-300 font-bold">AI Voice</span>
                    </span>
                    <span className="text-[10px] text-zinc-400 hidden sm:inline">
                      Speak, type, or tap Interrupt at any point
                    </span>
                  </div>
                </div>
                <div className="flex items-center shrink-0">
                  <button
                    onClick={() => handleBargeIn('interrupt_button')}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-rose-500/30 text-amber-300 hover:text-rose-200 border border-amber-500/40 hover:border-rose-500/50 font-bold text-xs transition flex items-center gap-1.5 active:scale-95 shadow-sm min-h-[36px] touch-manipulation"
                    title="Stop tutor speech (Interrupt)"
                    aria-label="Interrupt Tutor Speech"
                  >
                    <VolumeX className="w-4 h-4 text-amber-400" />
                    <span>Interrupt</span>
                  </button>
                </div>
              </div>
            )}

            {/* Barge-In Notification Pill */}
            {isBargeInActive && (
              <div className="px-4 py-1.5 bg-gradient-to-r from-cyan-950/90 to-indigo-950/90 border-t border-cyan-500/40 flex items-center justify-center gap-2 text-xs text-cyan-200 animate-bounce">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span className="font-bold">{bargeInReason}</span>
              </div>
            )}

            {/* Doubts Typing Panel - Bottom Footer for mobile & desktop with high-contrast accessibility */}
            <div className="shrink-0 p-2.5 sm:p-3.5 border-t border-white/[0.08] bg-[#0E1018] shadow-2xl pb-[max(0.75rem,env(safe-area-inset-bottom))] z-30">
              {/* Panel Identifier Pill */}
              <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5">
                <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Doubts Typing Panel</span>
                  <span className="text-zinc-400 font-normal lowercase hidden sm:inline">(type question or speak)</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                  <span className="text-emerald-400 font-medium hidden sm:inline">● Instant Barge-in Active</span>
                  <span>Voice: <span className="text-cyan-300 font-semibold">{selectedVoiceName} (Neural)</span></span>
                </div>
              </div>

              {/* Attached 3D Screen Snapshot Strip — Rendered cleanly ABOVE input row so badge never overlaps placeholder/typed text */}
              {liveCapturedSnapshot && (
                <div className="mb-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-950/90 to-indigo-950/90 border border-cyan-400/50 text-[11px] text-cyan-200 shadow-md">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-5 rounded overflow-hidden border border-cyan-400/50 shrink-0">
                      <img src={liveCapturedSnapshot} alt="3D Screen Snapshot" className="w-full h-full object-cover" />
                    </div>
                    <Eye className="w-3.5 h-3.5 text-cyan-400 animate-pulse shrink-0" />
                    <span className="font-bold text-cyan-100 truncate">
                      3D Screen Attached ({currentConcept.title})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiveCapturedSnapshot(null)}
                    className="p-1 rounded-lg text-cyan-300 hover:text-white hover:bg-cyan-500/20 transition shrink-0"
                    title="Remove attached 3D snapshot"
                    aria-label="Remove attached 3D snapshot"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Exit Button */}
                <button
                  onClick={onClose}
                  type="button"
                  className="px-2.5 sm:px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-200 text-xs font-bold border border-white/[0.08] hover:border-rose-500/30 transition flex items-center gap-1.5 shrink-0 active:scale-95 min-h-[44px] min-w-[44px] justify-center"
                  title="Exit AI Tutor Panel (Esc)"
                  aria-label="Exit AI Tutor"
                >
                  <LogOut className="w-4 h-4 rotate-180 text-rose-400" />
                  <span className="hidden md:inline">Exit</span>
                </button>

                {/* Microphone Voice Doubt Button with Barge-In */}
                <button
                  type="button"
                  onClick={toggleVoiceRecording}
                  disabled={isTranscribing}
                  className={`p-2.5 sm:px-3.5 sm:py-2.5 rounded-xl font-bold transition flex items-center gap-1.5 shrink-0 min-h-[44px] min-w-[44px] justify-center touch-manipulation active:scale-95 border ${
                    isRecording
                      ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/30 animate-pulse'
                      : isTranscribing
                      ? 'bg-cyan-900/50 text-cyan-300 border-cyan-500/30'
                      : 'bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border-emerald-500/40 shadow-xs'
                  }`}
                  title={isRecording ? 'Stop Recording' : 'Ask doubt via Voice (Microphone - Instant Barge-in)'}
                  aria-label="Use Microphone for Voice Doubt"
                >
                  {isRecording ? (
                    <MicOff className="w-4 h-4" />
                  ) : isTranscribing ? (
                    <Zap className="w-4 h-4 animate-spin text-cyan-400" />
                  ) : (
                    <Mic className="w-4 h-4 text-emerald-400" />
                  )}
                  <span className="text-xs hidden sm:inline">
                    {isRecording ? 'Listening...' : isTranscribing ? 'Transcribing...' : 'Voice Doubt'}
                  </span>
                </button>

                {/* Inspect Live 3D Screen Button (Vision) */}
                <button
                  type="button"
                  onClick={() => {
                    const snap = captureLive3dScreen();
                    setLiveCapturedSnapshot(snap);
                    setTutorMode('apparatus');
                    if (!question.trim()) {
                      setQuestion('Please inspect my live 3D screen, apparatus, and parameters, and explain the current physics state.');
                    }
                  }}
                  disabled={loading || isRecording}
                  className={`p-2.5 sm:px-3 sm:py-2.5 rounded-xl font-bold transition flex items-center gap-1.5 shrink-0 min-h-[44px] min-w-[44px] justify-center touch-manipulation active:scale-95 border ${
                    liveCapturedSnapshot
                      ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-md shadow-cyan-500/30 font-black'
                      : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/40'
                  }`}
                  title="Inspect Live 3D Screen & Apparatus"
                  aria-label="Inspect Live 3D Screen"
                >
                  <Camera className={`w-4 h-4 ${liveCapturedSnapshot ? 'text-slate-950' : 'text-cyan-400'}`} />
                  <span className="text-xs hidden md:inline">
                    {liveCapturedSnapshot ? 'Screen Attached' : 'Inspect Screen'}
                  </span>
                </button>

                {/* Text Input with auto-scroll on focus & typing barge-in */}
                <div className="relative flex-1 flex items-center min-w-0">
                  <input
                    ref={inputRef}
                    type="text"
                    placeholder={
                      isRecording
                        ? '🎙️ Listening to your microphone...'
                        : liveCapturedSnapshot
                        ? '💬 Ask anything about this attached 3D screen...'
                        : tutorMode === 'general'
                        ? '💬 Ask any physics question (Mechanics, E&M, Thermo, Optics, Quantum, JEE)...'
                        : `💬 Ask about ${currentConcept.title} or any physics topic...`
                    }
                    value={question}
                    onChange={(e) => {
                      if (playingMessageIndex !== null || loading) {
                        handleBargeIn('typing_input');
                      }
                      setQuestion(e.target.value);
                    }}
                    onFocus={() => {
                      setTimeout(() => {
                        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }, 200);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      } else if (playingMessageIndex !== null || loading) {
                        handleBargeIn('key_down_typing');
                      }
                    }}
                    disabled={loading || isRecording || isTranscribing}
                    className="w-full pl-3.5 pr-9 py-2.5 sm:py-3 bg-[#07080E] border-2 border-cyan-500/40 focus:border-cyan-300 rounded-xl text-base sm:text-sm text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 shadow-inner transition min-h-[46px] font-medium"
                    autoComplete="off"
                  />
                  {question.length > 0 && !loading && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuestion('');
                        inputRef.current?.focus();
                      }}
                      className="absolute right-2.5 p-1.5 rounded-full text-zinc-400 hover:text-white bg-white/[0.1] hover:bg-white/[0.2] transition"
                      title="Clear input"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Send Button with Shimmer Sweep */}
                <button
                  onClick={() => handleSend()}
                  disabled={loading || !question.trim() || isRecording || isTranscribing}
                  className="relative overflow-hidden px-3.5 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 hover:from-cyan-300 hover:to-indigo-400 disabled:opacity-40 text-slate-950 font-black transition shadow-lg shadow-cyan-500/30 flex items-center gap-1.5 shrink-0 min-h-[46px] touch-manipulation active:scale-95 group"
                  title="Send Question to AI Tutor"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent anim-ai-shimmer pointer-events-none" />
                  <Send className="w-4 h-4 fill-current relative z-10" />
                  <span className="text-xs hidden sm:inline font-bold relative z-10">Ask AI</span>
                </button>
              </div>
            </div>
          </motion.div>

          {/* Voice Cache Management Modal */}
          <AnimatePresence>
            {showVoiceCacheModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
                onClick={() => setShowVoiceCacheModal(false)}
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-[#121320] border border-indigo-500/30 rounded-3xl p-5 sm:p-6 w-full max-w-md shadow-2xl space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        <Database className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">Voice Cache & Audio Engine</h4>
                        <p className="text-[11px] text-zinc-400">Zero-Latency Speech Synthesis Management</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowVoiceCacheModal(false)}
                      className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Audio Waveform Live Preview */}
                  <div className="p-3.5 bg-[#0a0b12] rounded-2xl border border-white/[0.06] flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-zinc-200 block">Audio Stream Waveform</span>
                      <span className="text-[10px] text-zinc-400">Real-time dynamic voice synthesis</span>
                    </div>
                    <AudioWaveformVisualizer
                      isPlaying={playingMessageIndex !== null}
                      isStreaming={loading}
                      voiceName="Neural"
                      size="sm"
                    />
                  </div>

                  {/* Cache Statistics Grid */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 bg-[#0e0f18] rounded-xl border border-white/[0.06] space-y-1">
                      <span className="text-[10px] uppercase font-bold text-zinc-400">Cached Audio Clips</span>
                      <p className="text-base font-black text-cyan-300 font-mono">{voiceCacheStats.itemCount} items</p>
                    </div>
                    <div className="p-3 bg-[#0e0f18] rounded-xl border border-white/[0.06] space-y-1">
                      <span className="text-[10px] uppercase font-bold text-zinc-400">Estimated Buffer Size</span>
                      <p className="text-base font-black text-indigo-300 font-mono">{voiceCacheStats.estimatedSizeKb} KB</p>
                    </div>
                  </div>

                  <div className="p-3 bg-[#0e0f18] rounded-xl border border-white/[0.06] text-xs space-y-1.5">
                    <div className="flex justify-between text-zinc-300">
                      <span className="text-zinc-400">Selected Voice:</span>
                      <span className="font-semibold text-cyan-300 truncate max-w-[200px]">{voiceCacheStats.selectedVoiceName}</span>
                    </div>
                    <div className="flex justify-between text-zinc-300">
                      <span className="text-zinc-400">System Voices:</span>
                      <span className="font-semibold text-zinc-200">{voiceCacheStats.availableVoicesCount} available</span>
                    </div>
                    <div className="flex justify-between text-zinc-300">
                      <span className="text-zinc-400">Audio Pipeline:</span>
                      <span className="font-semibold text-emerald-400">Instant Streaming (&lt;10ms)</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      onClick={handleClearCache}
                      className="flex-1 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-4 h-4 text-rose-400" />
                      <span>Clear Voice Cache</span>
                    </button>
                    <button
                      onClick={() => {
                        unlockAudio();
                        const sampleText = "Voice cache operational! All physics equations ready for instant audio narration.";
                        playTutorVoice(
                          sampleText,
                          () => refreshCacheStats(),
                          () => refreshCacheStats(),
                          { voice: 'Aoede', rate: voiceSpeed, pitch: 1.05 }
                        ).catch(() => {});
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20"
                    >
                      <Volume2 className="w-4 h-4 fill-current" />
                      <span>Test Synthesis</span>
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Robust offline formula & derivation fallback generator (Dual-Mode: General Physics + Apparatus)
function generateFallbackResponse(
  query: string,
  concept: PhysicsConcept,
  derivation: any,
  params: Record<string, number>,
  tutorMode: 'general' | 'apparatus' = 'general'
): string {
  const isGeneralInfo = /founder|founded|who made|who built|creator|aim|motto|specification|features|about this app|overview/i.test(query);
  const isDerivation = /derive|derivation|calculus|proof|step/i.test(query);
  const isShortcut = /shortcut|trick|trap|mistake/i.test(query);
  const isScreenQuery = /\b(?:screen|inspect.*3d|what's happening on|attached.*screen|live 3d parameters)\b/i.test(query);

  if (isScreenQuery) {
    const paramEntries = Object.entries(params);
    const paramBullets = paramEntries.length > 0
      ? paramEntries
          .map(([k, v]) => {
            const paramDef = concept.parameters?.find((p) => p.id === k);
            const label = paramDef?.label || k;
            const unit = paramDef?.unit ? `\\text{ ${paramDef.unit}}` : '';
            return `- **${label}**: \`${k} = ${v}\` $${unit}$`;
          })
          .join('\n')
      : `- **State**: Default calibrated simulation parameters loaded.`;

    const primaryFormula = concept.formulas[0]
      ? `$$${concept.formulas[0].latex}$$\n*(${concept.formulas[0].name}: ${concept.formulas[0].explanation})*`
      : '';

    return `### 🔭 Live 3D Screen Inspection:
I'm inspecting your live 3D physics viewport for **${concept.title}** (${concept.topic})!

- **Active Apparatus Setup**:
${paramBullets}

- **Governing Equations in Motion**:
${primaryFormula}

- **Physical Vector Fields & Trajectory**:
${concept.description}

> **Live Inspection Insight:** Every change you make to parameter sliders is continuously re-rendered on the GPU canvas with precise vector forces and kinematics equations!`;
  }

  if (isGeneralInfo) {
    return `### Hey! Here's everything about our Physics Lab:

- **Founder & Master Architect**: Engineered & founded by **Sanjay.J** for students aiming for top ranks in **JEE Main, JEE Advanced & CBSE**.
- **Aim & Mission**: Say goodbye to blind memorization! We bring physics to life through interactive 3D simulations, real-time analytical telemetry graphs, and rigorous calculus proofs.
- **Motto**: *"Visualizing Physics, Mastering JEE"*

---

### ⚙️ What's packed inside:
1. **30 Complete Chapters** (Mechanics, Fluid Dynamics, Thermodynamics, Electromagnetism, Optics, Modern & Quantum Physics).
2. **Interactive 3D Virtual Lab** (Rotate, zoom, tweak parameters, split-screen compare Set A vs Set B, and watch forces update in real time).
3. **Publication-Grade PDF Formula Compendiums** (Downloadable vector cheat sheets with exam traps and shortcuts, plus a 22-page Master Compendium).
4. **Dual-Mode AI Physics Tutor** (Universal General Physics Chat by default + 1-click Live 3D Apparatus inspection & Gemini Neural Voice).`;
  }

  if (tutorMode === 'general') {
    const q = query.toLowerCase();
    if (/quantum|heisenberg|uncertainty|de broglie|schrodinger|photoelectric|bohr|planck/i.test(q)) {
      return `### ⚛️ Quantum & Modern Physics Breakdown

At atomic scales, energy, momentum, and angular momentum are quantized and matter exhibits wave-particle duality.

#### **Core Equations:**
$$\\lambda = \\frac{h}{p}, \\qquad \\Delta x \\cdot \\Delta p \\ge \\frac{\\hbar}{2}, \\qquad E_n = -13.6\\,\\frac{Z^2}{n^2}\\text{ eV}$$

$$K_{\\max} = h\\nu - \\phi_0 = eV_s$$

1. **Wave-Particle Duality:** Shorter wavelength $\\lambda$ means higher momentum $p = h/\\lambda$.
2. **Uncertainty:** Confining a particle to a smaller $\\Delta x$ forces momentum spread $\\Delta p \\ge \\hbar/(2\\Delta x)$ up.`;
    }
    if (/relativ|lorentz|time dilation|length contraction|e=mc|special rel/i.test(q)) {
      return `### 🌌 Special Relativity Breakdown

The speed of light $c$ in vacuum is invariant across all inertial frames, linking space and time via the Lorentz factor $\\gamma$:

$$\\gamma = \\frac{1}{\\sqrt{1 - v^2/c^2}}, \\qquad \\Delta t = \\gamma\\,\\Delta t_0, \\qquad L = \\frac{L_0}{\\gamma}, \\qquad E^2 = (pc)^2 + (m_0 c^2)^2$$`;
    }
    if (/thermo|carnot|entropy|adiabatic|isothermal|otto|heat engine/i.test(q)) {
      return `### 🔥 Thermodynamics & Statistical Physics

Energy conservation and entropy irreversibility govern every thermodynamic cycle:

$$dQ = dU + P\\,dV, \\qquad \\eta_{\\text{Carnot}} = 1 - \\frac{T_C}{T_H}, \\qquad \\Delta S = \\int \\frac{dQ_{\\text{rev}}}{T} \\ge 0$$

> Always convert temperatures into Kelvin ($K$) before computing Carnot efficiency or ideal gas ratios.`;
    }

    return `### ⚛️ General Physics Conceptual Breakdown

Here is the first-principles framework to analyze **"${query}"**:

1. **Identify the Governing Conservation Laws:** Check energy ($\\Delta K + \\Delta U = W_{\\text{nc}}$), linear momentum ($\\vec{P}_{\\text{tot}}$), angular momentum ($\\vec{L}$), or flux/charge conservation ($Q_{\\text{enc}}$).
2. **Write the Differential / Vector Equation:** Express forces, fields, or potentials in an inertial coordinate frame with clear boundary conditions.
3. **Check Limiting Cases & Units:** Verify dimensional consistency and behavior as parameters approach $0$ or $\\infty$.

If you share specific numerical values or ask to derive a particular law, I'll walk through the complete $\\KaTeX$ proof step-by-step!`;
  }

  if (isDerivation) {
    const stepsMarkdown = derivation.steps
      .map(
        (s: any) => `### Step ${s.stepNumber}: ${s.title}
$$${s.latex}$$
${s.explanation}`
      )
      .join('\n\n');

    return `### Alright buddy! Let's derive this step-by-step for ${concept.title}:
**Governing Law:** ${derivation.coreLaw}

${stepsMarkdown}

### 🏁 Final Result:
$$${derivation.finalResultLatex}$$

> **Pro-Tip for JEE:** ${derivation.jeeInsight}`;
  }

  if (isShortcut) {
    const shortcuts = concept.jeeMain.keyShortcuts.map((s) => `- ${s}`).join('\n');
    const traps = concept.jeeMain.trapAlerts.map((t) => `> **Exam Trap:** ${t}`).join('\n\n');

    return `### ⚡ High-Yield JEE Shortcuts & Traps for ${concept.title}:
${shortcuts}

${traps}

### 📐 Master Formula:
$$${concept.formulas[0]?.latex || ''}$$`;
  }

  const paramStrings = Object.entries(params)
    .map(([k, v]) => `\`${k} = ${v}\``)
    .join(', ');

  return `### Conceptual Breakdown — ${concept.title}
Under your current lab settings (${paramStrings}):

### 📐 Governing Formula:
$$${concept.formulas[0]?.latex || ''}$$
${concept.formulas[0]?.explanation || ''}

### 🚀 Physical Intuition:
${concept.description}

> **Pro-Tip:** Always verify unit consistency in SI units before applying formulas in JEE exams!`;
}
