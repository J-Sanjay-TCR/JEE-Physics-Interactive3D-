import { useEffect, useState } from 'react';

export type PerformanceTier = 'low' | 'balanced' | 'high';
export type PerformanceOverride = 'auto' | PerformanceTier;

export interface DevicePerformanceProfile {
  tier: PerformanceTier;
  override: PerformanceOverride;
  isLowEnd: boolean;
  isBalanced: boolean;
  isHighEnd: boolean;
  isSoftwareWebGL: boolean;
  prefersReducedMotion: boolean;
  isSaveData: boolean;
  isCoarsePointer: boolean;
  cores: number;
  memoryGb: number | null;
  maxDpr: number;
  graphDprCap: number;
  enableShadows: boolean;
  defaultBloom: 'vibrant' | 'subtle' | 'off';
  starCount: number;
  composerSamples: number;
  liveHudIntervalMs: number;
  reasons: string[];
}

const STORAGE_KEY = 'jee_perf_mode';
const SOFTWARE_WEBGL_REGEX = /SwiftShader|llvmpipe|Software Rasterizer|WARP|Microsoft Basic Render/i;

let cachedWebGLRenderer = '';
let detectedSoftwareWebGL = false;
let sustainedLowFpsDetected = false;
const listeners = new Set<() => void>();

export function getUserPerformanceOverride(): PerformanceOverride {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'auto' || saved === 'low' || saved === 'balanced' || saved === 'high') {
        return saved;
      }
    }
  } catch {}
  return 'auto';
}

export function setUserPerformanceOverride(mode: PerformanceOverride): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY, mode);
    }
  } catch {}
  applyPerformanceClassesToDocument();
  notifyListeners();
}

export function reportWebGLRendererInfo(rendererString: string): boolean {
  if (!rendererString || rendererString === cachedWebGLRenderer) {
    return detectedSoftwareWebGL;
  }
  cachedWebGLRenderer = rendererString;
  const nextSoftware = SOFTWARE_WEBGL_REGEX.test(rendererString);
  if (nextSoftware !== detectedSoftwareWebGL) {
    detectedSoftwareWebGL = nextSoftware;
    applyPerformanceClassesToDocument();
    notifyListeners();
  }
  return detectedSoftwareWebGL;
}

export function reportSustainedLowFps(active: boolean): void {
  if (sustainedLowFpsDetected === active) return;
  sustainedLowFpsDetected = active;
  applyPerformanceClassesToDocument();
  notifyListeners();
}

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

export function subscribePerformanceProfile(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDevicePerformanceProfile(): DevicePerformanceProfile {
  const override = getUserPerformanceOverride();
  const reasons: string[] = [];

  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';

  const cores =
    hasNavigator && typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
      ? navigator.hardwareConcurrency
      : 8;

  const rawMem = hasNavigator ? (navigator as unknown as { deviceMemory?: number }).deviceMemory : undefined;
  const memoryGb = typeof rawMem === 'number' && Number.isFinite(rawMem) ? rawMem : null;

  const conn = hasNavigator
    ? (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    : undefined;
  const isSaveData = Boolean(conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g');

  let prefersReducedMotion = false;
  let isCoarsePointer = false;
  let isNarrowViewport = false;
  if (hasWindow) {
    try {
      prefersReducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      isCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
      isNarrowViewport = window.innerWidth > 0 && window.innerWidth < 768;
    } catch {}
  }

  let autoTier: PerformanceTier = 'high';

  if (detectedSoftwareWebGL) {
    reasons.push('software-webgl');
    autoTier = 'low';
  }
  if (prefersReducedMotion) {
    reasons.push('reduced-motion');
    autoTier = 'low';
  }
  if (isSaveData) {
    reasons.push('save-data');
    autoTier = 'low';
  }
  if (memoryGb !== null && memoryGb <= 2) {
    reasons.push('ram<=2gb');
    autoTier = 'low';
  } else if (memoryGb !== null && memoryGb <= 4) {
    reasons.push('ram<=4gb');
    if (autoTier === 'high') autoTier = isNarrowViewport || cores <= 4 ? 'low' : 'balanced';
  }

  if (cores <= 2) {
    reasons.push('cores<=2');
    autoTier = 'low';
  } else if (cores <= 4) {
    reasons.push('cores<=4');
    if (autoTier === 'high') autoTier = isNarrowViewport || isCoarsePointer ? 'low' : 'balanced';
  }

  if (sustainedLowFpsDetected) {
    reasons.push('low-fps-runtime');
    if (autoTier === 'high') autoTier = 'balanced';
    else if (autoTier === 'balanced') autoTier = 'low';
  }

  if ((isNarrowViewport || isCoarsePointer) && autoTier === 'high') {
    reasons.push('mobile-viewport');
    autoTier = 'balanced';
  }

  const tier: PerformanceTier = override === 'auto' ? autoTier : override;
  const isLowEnd = tier === 'low';
  const isBalanced = tier === 'balanced';
  const isHighEnd = tier === 'high';

  const deviceDpr = hasWindow ? window.devicePixelRatio || 1 : 1;

  return {
    tier,
    override,
    isLowEnd,
    isBalanced,
    isHighEnd,
    isSoftwareWebGL: detectedSoftwareWebGL,
    prefersReducedMotion,
    isSaveData,
    isCoarsePointer,
    cores,
    memoryGb,
    maxDpr: isLowEnd
      ? Math.min(deviceDpr, detectedSoftwareWebGL ? 0.9 : 1.0)
      : isBalanced
      ? Math.min(deviceDpr, 1.35)
      : Math.min(deviceDpr, 2.0),
    graphDprCap: isLowEnd ? 1.2 : isBalanced ? 1.6 : 2.0,
    enableShadows: !isLowEnd && !isNarrowViewport && !detectedSoftwareWebGL,
    defaultBloom: isLowEnd ? 'off' : isBalanced ? 'subtle' : 'vibrant',
    starCount: isLowEnd ? 320 : isBalanced ? 800 : 1500,
    composerSamples: isLowEnd ? 0 : isBalanced ? 2 : deviceDpr >= 1.75 ? 2 : 4,
    liveHudIntervalMs: isLowEnd ? 220 : isBalanced ? 125 : 100,
    reasons,
  };
}

export function applyPerformanceClassesToDocument(): DevicePerformanceProfile {
  const profile = getDevicePerformanceProfile();
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    root.classList.toggle('low-end-device', profile.isLowEnd);
    root.classList.toggle('balanced-device', profile.isBalanced);
    root.setAttribute('data-perf-tier', profile.tier);
  }
  return profile;
}

export function useDevicePerformance(): DevicePerformanceProfile {
  const [profile, setProfile] = useState<DevicePerformanceProfile>(() => getDevicePerformanceProfile());

  useEffect(() => {
    const sync = () => {
      setProfile(applyPerformanceClassesToDocument());
    };
    sync();

    const unsub = subscribePerformanceProfile(sync);

    let mqlMotion: MediaQueryList | null = null;
    try {
      mqlMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
      mqlMotion?.addEventListener?.('change', sync);
    } catch {}

    return () => {
      unsub();
      try {
        mqlMotion?.removeEventListener?.('change', sync);
      } catch {}
    };
  }, []);

  return profile;
}
