import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { ArrowUpRight, Atom, Compass, Magnet, Triangle } from 'lucide-react';
import { PhysicsConcept } from '../../types';
import { ALL_CONCEPTS } from '../../data/allConcepts';

export type HeroApparatusId = 'atom' | 'prism' | 'coil' | 'pendulum';

interface HeroPhysicsStageProps {
  isDark: boolean;
  isCyberpunk: boolean;
  prefersReducedMotion: boolean;
  onSelectConcept: (concept: PhysicsConcept) => void;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  x: number;
  y: number;
  z: number;
  scale: number;
}

interface ApparatusMeta {
  id: HeroApparatusId;
  label: string;
  caption: string;
  equation: string;
  conceptKeywords: string[];
}

const APPARATUS_MODES: ApparatusMeta[] = [
  {
    id: 'atom',
    label: 'Atom',
    caption: 'Bohr Quantized Orbitals',
    equation: 'Eₙ = −13.6 / n² eV',
    conceptKeywords: ['bohr', 'atomic', 'hydrogen', 'photoelectric'],
  },
  {
    id: 'prism',
    label: 'Prism',
    caption: 'Snell Dispersion Optics',
    equation: 'n₁ sin θ₁ = n₂ sin θ₂',
    conceptKeywords: ['ray-optics-lens-prism', 'prism', 'refraction', 'ray-optics'],
  },
  {
    id: 'coil',
    label: 'Field',
    caption: 'Lorentz Helix & Dipole',
    equation: 'F = q(v × B)',
    conceptKeywords: ['lorentz-force-cyclotron', 'lorentz', 'magnetic', 'cyclotron'],
  },
  {
    id: 'pendulum',
    label: 'Harmonic',
    caption: '3D Pendulum Phase Space',
    equation: 'T = 2π√(L / g)',
    conceptKeywords: ['pendulum', 'shm', 'oscillat', 'projectile-motion'],
  },
];

const MODE_ICONS: Record<HeroApparatusId, React.ReactNode> = {
  atom: <Atom className="w-3.5 h-3.5" />,
  prism: <Triangle className="w-3.5 h-3.5" />,
  coil: <Magnet className="w-3.5 h-3.5" />,
  pendulum: <Compass className="w-3.5 h-3.5" />,
};

function rotateVec(p: Vec3, rx: number, ry: number, rz = 0): Vec3 {
  let x = p.x;
  let y = p.y;
  let z = p.z;

  if (rz !== 0) {
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    const nx = x * cz - y * sz;
    const ny = x * sz + y * cz;
    x = nx;
    y = ny;
  }

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;

  return { x: x1, y: y2, z: z2 };
}

function projectPoint(p: Vec3, cx: number, cy: number, fov: number, camDist: number): Projected {
  const denom = Math.max(0.6, camDist + p.z);
  const scale = fov / denom;
  return {
    x: cx + p.x * scale,
    y: cy - p.y * scale,
    z: p.z,
    scale,
  };
}

function findMatchingConcept(keywords: string[]): PhysicsConcept | undefined {
  for (const kw of keywords) {
    const exact = ALL_CONCEPTS.find((c) => c.id === kw);
    if (exact) return exact;
  }
  for (const kw of keywords) {
    const partial = ALL_CONCEPTS.find(
      (c) =>
        c.id.toLowerCase().includes(kw) ||
        c.title.toLowerCase().includes(kw)
    );
    if (partial) return partial;
  }
  return ALL_CONCEPTS[0];
}

export const HeroPhysicsStage: React.FC<HeroPhysicsStageProps> = ({
  isDark,
  isCyberpunk,
  prefersReducedMotion,
  onSelectConcept,
}) => {
  const [mode, setMode] = useState<HeroApparatusId>('atom');
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef<HeroApparatusId>(mode);
  const themeRef = useRef({ isDark, isCyberpunk });
  const visibleRef = useRef(true);
  const staticRedrawRef = useRef<(() => void) | null>(null);

  const rotRef = useRef({
    yaw: 0.42,
    pitch: 0.28,
    targetYaw: 0.42,
    targetPitch: 0.28,
    dragYaw: 0,
    dragPitch: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    dragging: false,
  });

  useEffect(() => {
    modeRef.current = mode;
    if (prefersReducedMotion && staticRedrawRef.current) {
      staticRedrawRef.current();
    }
  }, [mode, prefersReducedMotion]);

  useEffect(() => {
    themeRef.current = { isDark, isCyberpunk };
    if (prefersReducedMotion && staticRedrawRef.current) {
      staticRedrawRef.current();
    }
  }, [isDark, isCyberpunk, prefersReducedMotion]);

  const activeMeta = useMemo(
    () => APPARATUS_MODES.find((m) => m.id === mode) || APPARATUS_MODES[0],
    [mode]
  );

  const handleOpenInLab = useCallback(() => {
    const target = findMatchingConcept(activeMeta.conceptKeywords);
    if (target) onSelectConcept(target);
  }, [activeMeta, onSelectConcept]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = true;
    rotRef.current.lastPointerX = e.clientX;
    rotRef.current.lastPointerY = e.clientY;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (rotRef.current.dragging) {
      const dx = e.clientX - rotRef.current.lastPointerX;
      const dy = e.clientY - rotRef.current.lastPointerY;
      rotRef.current.lastPointerX = e.clientX;
      rotRef.current.lastPointerY = e.clientY;
      rotRef.current.dragYaw += dx * 0.011;
      rotRef.current.dragPitch = Math.max(-1.0, Math.min(1.0, rotRef.current.dragPitch + dy * 0.009));
      return;
    }

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rotRef.current.targetYaw = nx * 0.55;
    rotRef.current.targetPitch = 0.24 + ny * 0.32;
  }, []);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    rotRef.current.dragging = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
  }, []);

  const handlePointerLeave = useCallback(() => {
    rotRef.current.dragging = false;
    rotRef.current.targetYaw = 0.42;
    rotRef.current.targetPitch = 0.28;
    setIsDragging(false);
  }, []);

  useEffect(() => {
    const stageEl = stageRef.current;
    const canvas = canvasRef.current;
    if (!stageEl || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 360;
    let height = 360;
    let dpr = 1;

    const resize = () => {
      const rect = stageEl.getBoundingClientRect();
      width = Math.max(220, Math.floor(rect.width));
      height = Math.max(260, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(stageEl);
    }

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          visibleRef.current = entries.some((entry) => entry.isIntersecting);
        },
        { threshold: 0.05 }
      );
      io.observe(stageEl);
    }

    const drawCalibratedReticle = (cx: number, cy: number, radius: number, t: number, dark: boolean, cyber: boolean) => {
      const tickColor = cyber
        ? 'rgba(34, 211, 238, 0.26)'
        : dark
        ? 'rgba(148, 163, 184, 0.18)'
        : 'rgba(15, 23, 42, 0.14)';
      const ringColor = cyber
        ? 'rgba(34, 211, 238, 0.18)'
        : dark
        ? 'rgba(148, 163, 184, 0.12)'
        : 'rgba(15, 23, 42, 0.09)';

      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Slowly rotating degree ticks on the outer calibration ring
      ctx.strokeStyle = tickColor;
      const tickCount = 36;
      const rot = t * 0.06;
      for (let i = 0; i < tickCount; i++) {
        const ang = (i / tickCount) * Math.PI * 2 + rot;
        const major = i % 9 === 0;
        const inner = radius * (major ? 1.05 : 1.09);
        const outer = radius * 1.15;
        ctx.lineWidth = major ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
        ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
        ctx.stroke();
      }

      // Subtle crosshair axes
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - radius * 1.24, cy);
      ctx.lineTo(cx - radius * 1.02, cy);
      ctx.moveTo(cx + radius * 1.02, cy);
      ctx.lineTo(cx + radius * 1.24, cy);
      ctx.moveTo(cx, cy - radius * 1.24);
      ctx.lineTo(cx, cy - radius * 1.02);
      ctx.moveTo(cx, cy + radius * 1.02);
      ctx.lineTo(cx, cy + radius * 1.24);
      ctx.stroke();
      ctx.restore();
    };

    const drawAtomScene = (cx: number, cy: number, unit: number, fov: number, t: number, rx: number, ry: number, dark: boolean, cyber: boolean) => {
      const camDist = 4.5;
      const primary = cyber ? '#22d3ee' : dark ? '#38bdf8' : '#0284c7';
      const secondary = cyber ? '#34d399' : dark ? '#2dd4bf' : '#0d9488';
      const tertiary = cyber ? '#c084fc' : dark ? '#a78bfa' : '#7c3aed';
      const accentGold = dark ? '#fbbf24' : '#d97706';

      const orbitals = [
        { rx: 1.05, ry: 0.44, tiltX: 0.35, tiltZ: 0.0, speed: 1.35, phase: 0.2, color: primary },
        { rx: 1.05, ry: 0.44, tiltX: 0.42, tiltZ: (Math.PI * 2) / 3, speed: -1.1, phase: 2.1, color: secondary },
        { rx: 1.05, ry: 0.44, tiltX: -0.38, tiltZ: (Math.PI * 4) / 3, speed: 0.92, phase: 4.0, color: tertiary },
      ];

      // Ambient nucleus glow behind
      const nucGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, unit * 0.72);
      nucGlow.addColorStop(0, cyber ? 'rgba(34,211,238,0.34)' : dark ? 'rgba(56,189,248,0.28)' : 'rgba(2,132,199,0.22)');
      nucGlow.addColorStop(0.5, cyber ? 'rgba(52,211,153,0.1)' : dark ? 'rgba(99,102,241,0.08)' : 'rgba(13,148,136,0.07)');
      nucGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = nucGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, unit * 0.72, 0, Math.PI * 2);
      ctx.fill();

      const drawQueue: Array<{ z: number; draw: () => void }> = [];

      // Orbital ring segments + trailing arc + electron
      orbitals.forEach((orb) => {
        const segs = 64;
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = ((i + 1) / segs) * Math.PI * 2;
          const p0Local = rotateVec({ x: Math.cos(a0) * orb.rx * unit, y: Math.sin(a0) * orb.ry * unit, z: 0 }, orb.tiltX, 0, orb.tiltZ);
          const p1Local = rotateVec({ x: Math.cos(a1) * orb.rx * unit, y: Math.sin(a1) * orb.ry * unit, z: 0 }, orb.tiltX, 0, orb.tiltZ);
          const w0 = rotateVec(p0Local, rx, ry);
          const w1 = rotateVec(p1Local, rx, ry);
          const s0 = projectPoint(w0, cx, cy, fov, camDist * unit);
          const s1 = projectPoint(w1, cx, cy, fov, camDist * unit);
          const midZ = (w0.z + w1.z) * 0.5;
          const depthAlpha = Math.max(0.18, Math.min(0.88, 0.52 - midZ / (unit * 2.5)));

          drawQueue.push({
            z: midZ,
            draw: () => {
              ctx.strokeStyle = orb.color;
              ctx.globalAlpha = depthAlpha * (dark ? 0.85 : 0.75);
              ctx.lineWidth = Math.max(1, s0.scale * 1.35);
              ctx.beginPath();
              ctx.moveTo(s0.x, s0.y);
              ctx.lineTo(s1.x, s1.y);
              ctx.stroke();
              ctx.globalAlpha = 1;
            },
          });
        }

        // Electron + tapered glowing trail
        const eAngle = t * orb.speed + orb.phase;
        const trailSteps = 12;
        for (let k = trailSteps; k >= 1; k--) {
          const ta0 = eAngle - Math.sign(orb.speed) * (k * 0.09);
          const ta1 = eAngle - Math.sign(orb.speed) * ((k - 1) * 0.09);
          const l0 = rotateVec({ x: Math.cos(ta0) * orb.rx * unit, y: Math.sin(ta0) * orb.ry * unit, z: 0 }, orb.tiltX, 0, orb.tiltZ);
          const l1 = rotateVec({ x: Math.cos(ta1) * orb.rx * unit, y: Math.sin(ta1) * orb.ry * unit, z: 0 }, orb.tiltX, 0, orb.tiltZ);
          const w0 = rotateVec(l0, rx, ry);
          const w1 = rotateVec(l1, rx, ry);
          const s0 = projectPoint(w0, cx, cy, fov, camDist * unit);
          const s1 = projectPoint(w1, cx, cy, fov, camDist * unit);
          const frac = 1 - k / (trailSteps + 1);

          drawQueue.push({
            z: (w0.z + w1.z) * 0.5,
            draw: () => {
              ctx.strokeStyle = orb.color;
              ctx.globalAlpha = frac * 0.92;
              ctx.lineWidth = Math.max(1.2, frac * 3.4 * s1.scale);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(s0.x, s0.y);
              ctx.lineTo(s1.x, s1.y);
              ctx.stroke();
              ctx.globalAlpha = 1;
            },
          });
        }

        const eLocal = rotateVec({ x: Math.cos(eAngle) * orb.rx * unit, y: Math.sin(eAngle) * orb.ry * unit, z: 0 }, orb.tiltX, 0, orb.tiltZ);
        const eWorld = rotateVec(eLocal, rx, ry);
        const eProj = projectPoint(eWorld, cx, cy, fov, camDist * unit);
        drawQueue.push({
          z: eWorld.z - 2,
          draw: () => {
            const r = Math.max(3.6, 5.4 * eProj.scale);
            const g = ctx.createRadialGradient(eProj.x, eProj.y, 0.5, eProj.x, eProj.y, r * 2.8);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.32, orb.color);
            g.addColorStop(1, 'transparent');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(eProj.x, eProj.y, r * 2.8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(eProj.x, eProj.y, r * 0.55, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      });

      // Clustered 3D Nucleus (protons & neutrons)
      const nucleons: Array<{ pos: Vec3; color: string; highlight: string }> = [
        { pos: { x: 0, y: 0, z: 0 }, color: accentGold, highlight: '#fef3c7' },
        { pos: { x: 0.11, y: 0.06, z: 0.05 }, color: primary, highlight: '#e0f2fe' },
        { pos: { x: -0.1, y: 0.07, z: -0.05 }, color: '#f43f5e', highlight: '#ffe4e6' },
        { pos: { x: 0.06, y: -0.1, z: -0.06 }, color: secondary, highlight: '#d1fae5' },
        { pos: { x: -0.07, y: -0.08, z: 0.08 }, color: accentGold, highlight: '#fef3c7' },
        { pos: { x: 0.02, y: 0.09, z: -0.1 }, color: primary, highlight: '#e0f2fe' },
        { pos: { x: -0.02, y: -0.01, z: 0.12 }, color: '#fb7185', highlight: '#ffe4e6' },
      ];

      nucleons.forEach((n) => {
        const w = rotateVec(
          { x: n.pos.x * unit, y: n.pos.y * unit, z: n.pos.z * unit },
          rx + t * 0.25,
          ry - t * 0.35
        );
        const p = projectPoint(w, cx, cy, fov, camDist * unit);
        drawQueue.push({
          z: w.z,
          draw: () => {
            const rad = Math.max(5.5, 10.2 * p.scale);
            const g = ctx.createRadialGradient(p.x - rad * 0.32, p.y - rad * 0.32, rad * 0.1, p.x, p.y, rad);
            g.addColorStop(0, n.highlight);
            g.addColorStop(0.55, n.color);
            g.addColorStop(1, dark ? 'rgba(2,6,23,0.9)' : 'rgba(15,23,42,0.55)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      });

      // Faint outer quantum probability cloud dots
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2 + t * 0.28;
        const elev = Math.sin(i * 2.1 + t * 0.5) * 0.48;
        const rr = (1.16 + Math.sin(i * 3.7 + t * 0.7) * 0.08) * unit;
        const w = rotateVec(
          { x: Math.cos(ang) * Math.cos(elev) * rr, y: Math.sin(elev) * rr, z: Math.sin(ang) * Math.cos(elev) * rr },
          rx,
          ry
        );
        const p = projectPoint(w, cx, cy, fov, camDist * unit);
        drawQueue.push({
          z: w.z,
          draw: () => {
            ctx.fillStyle = i % 2 === 0 ? primary : secondary;
            ctx.globalAlpha = dark ? 0.35 : 0.28;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1.2, 2.0 * p.scale), 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          },
        });
      }

      drawQueue.sort((a, b) => b.z - a.z);
      drawQueue.forEach((item) => item.draw());
    };

    const drawPrismScene = (cx: number, cy: number, unit: number, fov: number, t: number, rx: number, ry: number, dark: boolean, cyber: boolean) => {
      const camDist = 4.6;
      const h = 0.76 * unit;
      const r = 0.62 * unit;
      const depth = 0.44 * unit;

      const frontTri: Vec3[] = [
        { x: 0, y: h * 0.68, z: depth },
        { x: -r, y: -h * 0.48, z: depth },
        { x: r, y: -h * 0.48, z: depth },
      ];
      const backTri: Vec3[] = frontTri.map((v) => ({ x: v.x, y: v.y, z: -depth }));
      const verts = [...frontTri, ...backTri];

      const worldVerts = verts.map((v) => rotateVec(v, rx * 0.8 + 0.14, ry + Math.sin(t * 0.45) * 0.25));
      const projVerts = worldVerts.map((v) => projectPoint(v, cx, cy, fov, camDist * unit));

      // Incoming white ray
      const rayStart = { x: cx - unit * 1.48, y: cy + unit * 0.28 };
      const entryPt = { x: cx - unit * 0.34, y: cy - unit * 0.04 };
      const exitPt = { x: cx + unit * 0.36, y: cy - unit * 0.02 };

      // Draw back rays & spectrum
      const spectrum = [
        { color: '#ef4444', dy: -0.22 },
        { color: '#f97316', dy: -0.1 },
        { color: '#eab308', dy: 0.02 },
        { color: '#22c55e', dy: 0.15 },
        { color: '#3b82f6', dy: 0.29 },
        { color: '#a855f7', dy: 0.44 },
      ];

      ctx.save();
      // Incoming beam glow
      const beamGrad = ctx.createLinearGradient(rayStart.x, rayStart.y, entryPt.x, entryPt.y);
      beamGrad.addColorStop(0, 'transparent');
      beamGrad.addColorStop(0.35, dark ? 'rgba(248,250,252,0.85)' : 'rgba(15,23,42,0.65)');
      beamGrad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rayStart.x, rayStart.y);
      ctx.lineTo(entryPt.x, entryPt.y);
      ctx.stroke();

      // Animated incoming photon pulse
      const pulse = (t * 0.75) % 1;
      const px = rayStart.x + (entryPt.x - rayStart.x) * pulse;
      const py = rayStart.y + (entryPt.y - rayStart.y) * pulse;
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Dispersed outgoing spectrum fan
      spectrum.forEach((band, idx) => {
        const endX = cx + unit * 1.48;
        const endY = exitPt.y + band.dy * unit;
        const sg = ctx.createLinearGradient(exitPt.x, exitPt.y, endX, endY);
        sg.addColorStop(0, band.color);
        sg.addColorStop(0.75, band.color);
        sg.addColorStop(1, 'transparent');
        ctx.strokeStyle = sg;
        ctx.lineWidth = dark ? 4.2 : 3.6;
        ctx.globalAlpha = dark ? 0.82 : 0.72;
        ctx.beginPath();
        ctx.moveTo(exitPt.x, exitPt.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Subtle traveling wave pulse per spectral band
        const sp = (t * 0.68 + idx * 0.14) % 1;
        ctx.fillStyle = band.color;
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(exitPt.x + (endX - exitPt.x) * sp, exitPt.y + (endY - exitPt.y) * sp, 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Internal refracted white-to-cyan core ray
      const intGrad = ctx.createLinearGradient(entryPt.x, entryPt.y, exitPt.x, exitPt.y);
      intGrad.addColorStop(0, '#ffffff');
      intGrad.addColorStop(1, cyber ? '#22d3ee' : '#38bdf8');
      ctx.strokeStyle = intGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(entryPt.x, entryPt.y);
      ctx.lineTo(exitPt.x, exitPt.y);
      ctx.stroke();

      // Depth-sorted 3D prism faces
      const faces = [
        [0, 1, 2],
        [3, 4, 5],
        [0, 1, 4, 3],
        [1, 2, 5, 4],
        [2, 0, 3, 5],
      ];

      const sortedFaces = faces
        .map((indices) => ({
          indices,
          z: indices.reduce((s, i) => s + worldVerts[i].z, 0) / indices.length,
        }))
        .sort((a, b) => b.z - a.z);

      sortedFaces.forEach((f, idx) => {
        ctx.beginPath();
        f.indices.forEach((vi, j) => {
          const p = projVerts[vi];
          if (j === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();

        const shade = 0.08 + idx * 0.032;
        ctx.fillStyle = cyber
          ? `rgba(34, 211, 238, ${shade})`
          : dark
          ? `rgba(186, 230, 253, ${shade})`
          : `rgba(14, 165, 233, ${shade * 0.9})`;
        ctx.fill();

        ctx.strokeStyle = cyber
          ? 'rgba(103, 232, 249, 0.72)'
          : dark
          ? 'rgba(224, 242, 254, 0.56)'
          : 'rgba(2, 132, 199, 0.58)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      // Caustic flash at exit face
      const exitGlow = ctx.createRadialGradient(exitPt.x, exitPt.y, 1, exitPt.x, exitPt.y, 18);
      exitGlow.addColorStop(0, '#ffffff');
      exitGlow.addColorStop(0.4, 'rgba(56,189,248,0.55)');
      exitGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = exitGlow;
      ctx.beginPath();
      ctx.arc(exitPt.x, exitPt.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawCoilScene = (cx: number, cy: number, unit: number, fov: number, t: number, rx: number, ry: number, dark: boolean, cyber: boolean) => {
      const camDist = 4.5;
      const fieldColor = cyber ? '#22d3ee' : dark ? '#38bdf8' : '#0284c7';
      const wireColor = dark ? '#f59e0b' : '#b45309';
      const particleColor = cyber ? '#34d399' : dark ? '#2dd4bf' : '#0d9488';

      const drawQueue: Array<{ z: number; draw: () => void }> = [];

      // Dipole magnetic field loops
      const loopCount = 6;
      for (let l = 0; l < loopCount; l++) {
        const phi = (l / loopCount) * Math.PI * 2;
        const segs = 40;
        for (let i = 0; i < segs; i++) {
          const a0 = -Math.PI * 0.48 + (i / segs) * Math.PI * 0.96;
          const a1 = -Math.PI * 0.48 + ((i + 1) / segs) * Math.PI * 0.96;
          const r0 = Math.pow(Math.cos(a0), 2) * 1.15 * unit;
          const r1 = Math.pow(Math.cos(a1), 2) * 1.15 * unit;
          const p0 = rotateVec({ x: Math.cos(phi) * r0, y: Math.sin(a0) * Math.cos(a0) * 1.65 * unit, z: Math.sin(phi) * r0 }, rx, ry);
          const p1 = rotateVec({ x: Math.cos(phi) * r1, y: Math.sin(a1) * Math.cos(a1) * 1.65 * unit, z: Math.sin(phi) * r1 }, rx, ry);
          const s0 = projectPoint(p0, cx, cy, fov, camDist * unit);
          const s1 = projectPoint(p1, cx, cy, fov, camDist * unit);

          drawQueue.push({
            z: (p0.z + p1.z) * 0.5,
            draw: () => {
              ctx.strokeStyle = fieldColor;
              ctx.globalAlpha = dark ? 0.34 : 0.28;
              ctx.lineWidth = Math.max(1, s0.scale * 1.25);
              ctx.beginPath();
              ctx.moveTo(s0.x, s0.y);
              ctx.lineTo(s1.x, s1.y);
              ctx.stroke();
              ctx.globalAlpha = 1;
            },
          });
        }
      }

      // Helical copper solenoid coil
      const turns = 7;
      const helixSteps = 120;
      for (let i = 0; i < helixSteps; i++) {
        const u0 = i / helixSteps;
        const u1 = (i + 1) / helixSteps;
        const th0 = u0 * Math.PI * 2 * turns;
        const th1 = u1 * Math.PI * 2 * turns;
        const y0 = (u0 - 0.5) * 1.05 * unit;
        const y1 = (u1 - 0.5) * 1.05 * unit;
        const rad = 0.36 * unit;
        const w0 = rotateVec({ x: Math.cos(th0) * rad, y: y0, z: Math.sin(th0) * rad }, rx, ry);
        const w1 = rotateVec({ x: Math.cos(th1) * rad, y: y1, z: Math.sin(th1) * rad }, rx, ry);
        const s0 = projectPoint(w0, cx, cy, fov, camDist * unit);
        const s1 = projectPoint(w1, cx, cy, fov, camDist * unit);
        const midZ = (w0.z + w1.z) * 0.5;
        const alpha = Math.max(0.35, Math.min(1, 0.72 - midZ / (unit * 1.5)));

        drawQueue.push({
          z: midZ,
          draw: () => {
            ctx.strokeStyle = wireColor;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = Math.max(2, 3.6 * s0.scale);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(s0.x, s0.y);
            ctx.lineTo(s1.x, s1.y);
            ctx.stroke();
            ctx.globalAlpha = 1;
          },
        });
      }

      // Charged particles spiraling upward along B-field
      for (let p = 0; p < 3; p++) {
        const phase = (t * 0.52 + p / 3) % 1;
        const ang = phase * Math.PI * 6 + p * 2.1;
        const y = (phase - 0.5) * 1.65 * unit;
        const rad = 0.62 * unit * Math.sin(phase * Math.PI);
        const w = rotateVec({ x: Math.cos(ang) * rad, y, z: Math.sin(ang) * rad }, rx, ry);
        const s = projectPoint(w, cx, cy, fov, camDist * unit);

        drawQueue.push({
          z: w.z - 2,
          draw: () => {
            const rr = Math.max(3.5, 5.2 * s.scale);
            const g = ctx.createRadialGradient(s.x, s.y, 0.5, s.x, s.y, rr * 2.6);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.35, particleColor);
            g.addColorStop(1, 'transparent');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(s.x, s.y, rr * 2.6, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      }

      drawQueue.sort((a, b) => b.z - a.z);
      drawQueue.forEach((item) => item.draw());
    };

    const drawPendulumScene = (cx: number, cy: number, unit: number, fov: number, t: number, rx: number, ry: number, dark: boolean, cyber: boolean) => {
      const camDist = 4.6;
      const accent = cyber ? '#22d3ee' : dark ? '#38bdf8' : '#0284c7';
      const gold = dark ? '#fbbf24' : '#d97706';
      const secondary = cyber ? '#34d399' : dark ? '#2dd4bf' : '#0d9488';

      // Calibrated floor ring
      const segs = 56;
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const w = rotateVec({ x: Math.cos(a) * 0.92 * unit, y: -0.68 * unit, z: Math.sin(a) * 0.92 * unit }, rx, ry);
        const s = projectPoint(w, cx, cy, fov, camDist * unit);
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      }
      ctx.stroke();

      // Harmonic Lissajous trace projected on the floor plane
      ctx.beginPath();
      const traceLen = 90;
      for (let i = 0; i <= traceLen; i++) {
        const tt = t - (traceLen - i) * 0.04;
        const tx = Math.sin(tt * 1.45) * 0.72 * unit;
        const tz = Math.sin(tt * 1.05 + 0.6) * 0.62 * unit;
        const w = rotateVec({ x: tx, y: -0.68 * unit, z: tz }, rx, ry);
        const s = projectPoint(w, cx, cy, fov, camDist * unit);
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      }
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = dark ? 0.62 : 0.55;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 3D Spherical pendulum pivot & rod
      const pivotW = rotateVec({ x: 0, y: 0.78 * unit, z: 0 }, rx, ry);
      const pivotS = projectPoint(pivotW, cx, cy, fov, camDist * unit);

      const bx = Math.sin(t * 1.45) * 0.72 * unit;
      const bz = Math.sin(t * 1.05 + 0.6) * 0.62 * unit;
      const by = 0.78 * unit - Math.sqrt(Math.max(0.2 * unit * unit, (1.28 * unit) ** 2 - bx * bx - bz * bz));
      const bobW = rotateVec({ x: bx, y: by, z: bz }, rx, ry);
      const bobS = projectPoint(bobW, cx, cy, fov, camDist * unit);

      const floorW = rotateVec({ x: bx, y: -0.68 * unit, z: bz }, rx, ry);
      const floorS = projectPoint(floorW, cx, cy, fov, camDist * unit);

      // Vertical projection plumb line
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = dark ? 'rgba(56,189,248,0.4)' : 'rgba(2,132,199,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bobS.x, bobS.y);
      ctx.lineTo(floorS.x, floorS.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Shadow dot on harmonic plane
      ctx.fillStyle = secondary;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(floorS.x, floorS.y, 7 * floorS.scale, 3.2 * floorS.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Pendulum rod
      ctx.strokeStyle = dark ? 'rgba(226,232,240,0.78)' : 'rgba(15,23,42,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pivotS.x, pivotS.y);
      ctx.lineTo(bobS.x, bobS.y);
      ctx.stroke();

      // Pivot bracket cap
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(pivotS.x, pivotS.y, Math.max(4, 5.5 * pivotS.scale), 0, Math.PI * 2);
      ctx.fill();

      // Luminous brass/cyan bob
      const bobRad = Math.max(10, 16 * bobS.scale);
      const bobHalo = ctx.createRadialGradient(bobS.x, bobS.y, 2, bobS.x, bobS.y, bobRad * 2.2);
      bobHalo.addColorStop(0, dark ? 'rgba(251,191,36,0.38)' : 'rgba(217,119,6,0.28)');
      bobHalo.addColorStop(1, 'transparent');
      ctx.fillStyle = bobHalo;
      ctx.beginPath();
      ctx.arc(bobS.x, bobS.y, bobRad * 2.2, 0, Math.PI * 2);
      ctx.fill();

      const bobGrad = ctx.createRadialGradient(bobS.x - bobRad * 0.32, bobS.y - bobRad * 0.32, 1.5, bobS.x, bobS.y, bobRad);
      bobGrad.addColorStop(0, '#fef3c7');
      bobGrad.addColorStop(0.55, gold);
      bobGrad.addColorStop(1, dark ? '#78350f' : '#92400e');
      ctx.fillStyle = bobGrad;
      ctx.beginPath();
      ctx.arc(bobS.x, bobS.y, bobRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (nowMs: number) => {
      const elapsed = prefersReducedMotion ? 1.85 : (nowMs - startTime) * 0.001;
      const { isDark: dark, isCyberpunk: cyber } = themeRef.current;

      // Smooth damped pointer interpolation
      const rState = rotRef.current;
      rState.yaw += (rState.targetYaw - rState.yaw) * 0.08;
      rState.pitch += (rState.targetPitch - rState.pitch) * 0.08;

      const rx = rState.pitch + rState.dragPitch;
      const ry = rState.yaw + rState.dragYaw + (prefersReducedMotion ? 0 : elapsed * 0.24);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.49;
      const minDim = Math.min(width, height);
      const unit = minDim * 0.36;
      const fov = unit * 4.4;

      drawCalibratedReticle(cx, cy, unit * 1.12, elapsed, dark, cyber);

      const active = modeRef.current;
      if (active === 'atom') {
        drawAtomScene(cx, cy, unit, fov, elapsed, rx, ry, dark, cyber);
      } else if (active === 'prism') {
        drawPrismScene(cx, cy, unit, fov, elapsed, rx, ry, dark, cyber);
      } else if (active === 'coil') {
        drawCoilScene(cx, cy, unit, fov, elapsed, rx, ry, dark, cyber);
      } else {
        drawPendulumScene(cx, cy, unit, fov, elapsed, rx, ry, dark, cyber);
      }
    };

    const renderFrameRef = { current: renderFrame };
    renderFrameRef.current = renderFrame;

    const tick = (nowMs: number) => {
      if (!document.hidden && visibleRef.current) {
        renderFrameRef.current(nowMs);
      }
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    staticRedrawRef.current = () => renderFrame(performance.now());

    renderFrame(performance.now());
    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      staticRedrawRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      if (io) io.disconnect();
    };
  }, [prefersReducedMotion]);

  const panelBg = isCyberpunk
    ? 'bg-[#040B1A]/85 border-cyan-500/30 shadow-[0_20px_60px_-24px_rgba(0,240,255,0.28)]'
    : isDark
    ? 'bg-[#090D16]/80 border-white/[0.08] shadow-[0_20px_60px_-28px_rgba(0,0,0,0.85)]'
    : 'bg-white/90 border-slate-200/90 shadow-[0_18px_48px_-24px_rgba(15,23,42,0.18)]';

  const mutedText = isDark ? 'text-zinc-400' : 'text-slate-500';
  const strongText = isDark ? 'text-zinc-100' : 'text-slate-900';

  return (
    <div
      className={`relative flex flex-col justify-between rounded-2xl border overflow-hidden h-full min-h-[360px] sm:min-h-[410px] transition-colors ${panelBg}`}
    >
      {/* Top quiet scientific header strip */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
        <div className="min-w-0">
          <div className={`text-[11px] font-medium ${mutedText}`}>
            Interactive 3D Preview · Drag to orbit
          </div>
          <div className={`text-sm font-semibold truncate ${strongText}`}>
            {activeMeta.caption}
          </div>
        </div>
        <button
          type="button"
          onClick={handleOpenInLab}
          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors min-h-[36px] ${
            isCyberpunk
              ? 'text-cyan-300 hover:bg-cyan-500/15'
              : isDark
              ? 'text-cyan-300 hover:bg-white/[0.06]'
              : 'text-cyan-700 hover:bg-cyan-50'
          }`}
        >
          <span>Open Lab</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Central Interactive 3D Canvas Stage */}
      <div ref={stageRef} className="relative flex-1 min-h-[250px] w-full flex items-center justify-center">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          aria-label={`${activeMeta.caption} interactive 3D preview`}
          className={`block w-full h-full touch-pan-y select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />

        {/* Quiet corner mathematical readouts (unboxed textbook typography) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none select-none absolute top-2 left-4 font-mono text-[11px] tracking-wide ${
            isCyberpunk ? 'text-cyan-300/75' : isDark ? 'text-cyan-200/65' : 'text-cyan-800/70'
          }`}
        >
          {activeMeta.equation}
        </div>
        <div
          aria-hidden="true"
          className={`pointer-events-none select-none absolute bottom-2 right-4 font-mono text-[11px] tabular-nums ${
            isDark ? 'text-zinc-400/75' : 'text-slate-500/80'
          }`}
        >
          {mode === 'atom' ? 'n = 1, 2, 3' : mode === 'prism' ? 'λ 400–700 nm' : mode === 'coil' ? '∇ · B = 0' : 'ω = √(g/L)'}
        </div>
      </div>

      {/* Bottom segmented apparatus selector */}
      <div
        className={`relative z-10 px-3 py-2.5 border-t ${
          isCyberpunk
            ? 'border-cyan-500/20 bg-[#030816]/80'
            : isDark
            ? 'border-white/[0.06] bg-white/[0.02]'
            : 'border-slate-200/80 bg-slate-50/80'
        }`}
      >
        <div
          role="tablist"
          aria-label="3D physics preview apparatus"
          className="grid grid-cols-4 gap-1.5"
        >
          {APPARATUS_MODES.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(item.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors min-h-[38px] ${
                  active
                    ? isCyberpunk
                      ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40'
                      : isDark
                      ? 'bg-cyan-500/18 text-cyan-200 border border-cyan-400/35'
                      : 'bg-white text-cyan-800 border border-cyan-300 shadow-xs'
                    : isDark
                    ? 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] border border-transparent'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 border border-transparent'
                }`}
              >
                {MODE_ICONS[item.id]}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
