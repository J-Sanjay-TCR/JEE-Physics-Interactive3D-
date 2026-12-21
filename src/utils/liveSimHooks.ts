import { useEffect, useState } from 'react';
import { PhysicsConcept, RealtimeQuantity } from '../types';
import { useDevicePerformance } from './devicePerformance';

export function computeSafeLiveQuantities(
  concept: PhysicsConcept | undefined,
  params: Record<string, number>,
  t: number
): RealtimeQuantity[] {
  if (!concept || typeof concept.computeLiveQuantities !== 'function') return [];
  try {
    const raw = concept.computeLiveQuantities(params, Number.isFinite(t) ? t : 0);
    if (!Array.isArray(raw)) return [];
    return raw.map((q) => {
      if (typeof q.value === 'number' && !Number.isFinite(q.value)) {
        return { ...q, value: 0, formatted: '—' };
      }
      return q;
    });
  } catch (err) {
    console.warn('[Physics] computeLiveQuantities fallback:', err);
    return [];
  }
}

/**
 * Local simulation clock hook for HUD leaf components.
 * Isolates live telemetry ticks from root App.tsx so playing simulations
 * never trigger full-tree React reconciliation.
 */
export function useLiveSimClock(
  simTimeRef: React.MutableRefObject<number> | undefined,
  staticSimTime: number,
  active: boolean,
  customIntervalMs?: number
): number {
  const { liveHudIntervalMs } = useDevicePerformance();
  const intervalMs = customIntervalMs ?? liveHudIntervalMs;

  const [tickTime, setTickTime] = useState<number>(() =>
    simTimeRef && Number.isFinite(simTimeRef.current) ? simTimeRef.current : staticSimTime
  );

  // Sync immediately whenever paused, reset, or discrete staticSimTime updates
  useEffect(() => {
    const target = simTimeRef && Number.isFinite(simTimeRef.current) ? simTimeRef.current : staticSimTime;
    setTickTime((prev) => (Math.abs(prev - target) < 1e-4 ? prev : target));
  }, [simTimeRef, staticSimTime, active]);

  useEffect(() => {
    const handleResetEvent = () => {
      setTickTime(0);
    };
    window.addEventListener('physics-canvas-reset-simulation', handleResetEvent);
    return () => window.removeEventListener('physics-canvas-reset-simulation', handleResetEvent);
  }, []);

  useEffect(() => {
    if (!active || !simTimeRef) return;

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const next = Number.isFinite(simTimeRef.current) ? simTimeRef.current : 0;
      setTickTime((prev) => (Math.abs(prev - next) < 0.005 ? prev : next));
    }, intervalMs);

    return () => clearInterval(timer);
  }, [active, simTimeRef, intervalMs]);

  return active && simTimeRef ? tickTime : staticSimTime;
}
