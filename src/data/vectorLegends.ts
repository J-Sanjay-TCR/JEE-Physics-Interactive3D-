import { SimulationType } from '../types';

export interface VectorLegendItem {
  id: string;
  name: string;
  symbol: string;
  color: string; // CSS color or hex
  bgBadge: string;
  description: string;
  formula?: string;
  getLiveValue?: (params: Record<string, number>, simTime: number) => string;
}

export const VECTOR_LEGENDS: Record<SimulationType, VectorLegendItem[]> = {
  'projectile-motion': [
    {
      id: 'vel-arrow',
      name: 'Velocity Vector',
      symbol: 'v',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Instantaneous net velocity vector tangent to projectile trajectory.',
      formula: 'v = √(vx² + vy²)',
      getLiveValue: (p, t = 0) => {
        const rad = (((p.theta ?? 45)) * Math.PI) / 180;
        const ux = (p.u ?? 20) * Math.cos(rad);
        const uy = (p.u ?? 20) * Math.sin(rad);
        const g = Math.max(0.01, p.g ?? 9.8);
        const T = (uy + Math.sqrt(Math.max(0, uy * uy + 2 * g * (p.h0 ?? 0)))) / g;
        const curT = Math.min(t % (T + 1.0), T);
        const vy = uy - g * curT;
        const v = Math.sqrt(ux * ux + vy * vy);
        return `${v.toFixed(2)} m/s`;
      },
    },
    {
      id: 'acc-arrow',
      name: 'Gravitational Accel (g)',
      symbol: 'g',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Constant downward acceleration due to gravity.',
      formula: 'a = -g ĵ',
      getLiveValue: (p) => `${(p.g ?? 9.8).toFixed(1)} m/s²`,
    },
    {
      id: 'vx-arrow',
      name: 'Horizontal Component',
      symbol: 'vx',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Constant horizontal velocity component along X-axis.',
      formula: 'vx = u cos θ',
      getLiveValue: (p) => {
        const rad = ((p.theta ?? 45) * Math.PI) / 180;
        return `${((p.u ?? 20) * Math.cos(rad)).toFixed(2)} m/s`;
      },
    },
    {
      id: 'vy-arrow',
      name: 'Vertical Component',
      symbol: 'vy',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Time-dependent vertical velocity component.',
      formula: 'vy = u sin θ - gt',
      getLiveValue: (p, t = 0) => {
        const rad = ((p.theta ?? 45) * Math.PI) / 180;
        const uy = (p.u ?? 20) * Math.sin(rad);
        const g = Math.max(0.01, p.g ?? 9.8);
        const T = (uy + Math.sqrt(Math.max(0, uy * uy + 2 * g * (p.h0 ?? 0)))) / g;
        const curT = Math.min(t % (T + 1.0), T);
        const vy = uy - g * curT;
        return `${vy.toFixed(2)} m/s`;
      },
    },
  ],

  'inclined-plane-friction': [
    {
      id: 'mg-arrow',
      name: 'Gravitational Force (Weight)',
      symbol: 'mg',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Downward weight acting through center of mass.',
      formula: 'W = m · g',
      getLiveValue: (p) => `${((p.mass || 2) * (p.g || 9.8)).toFixed(1)} N`,
    },
    {
      id: 'normal-arrow',
      name: 'Normal Contact Force',
      symbol: 'N',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Perpendicular contact reaction from the inclined surface.',
      formula: 'N = m · g · cos θ',
      getLiveValue: (p) => {
        const rad = ((p.angle || 30) * Math.PI) / 180;
        return `${((p.mass || 2) * (p.g || 9.8) * Math.cos(rad)).toFixed(1)} N`;
      },
    },
    {
      id: 'friction-arrow',
      name: 'Frictional Force',
      symbol: 'f',
      color: '#f97316',
      bgBadge: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
      description: 'Opposing friction acting parallel to inclined surface.',
      formula: 'f_max = μ · N',
      getLiveValue: (p) => {
        const rad = ((p.angle ?? 30) * Math.PI) / 180;
        const N = (p.mass ?? 2) * (p.g ?? 9.8) * Math.cos(rad);
        return `${((p.mu ?? 0.3) * N).toFixed(1)} N`;
      },
    },
    {
      id: 'applied-arrow',
      name: 'Driving Parallel Force',
      symbol: 'F_∥',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Gravitational component pulling block down the incline.',
      formula: 'F_∥ = m · g · sin θ',
      getLiveValue: (p) => {
        const rad = ((p.angle || 30) * Math.PI) / 180;
        return `${((p.mass || 2) * (p.g || 9.8) * Math.sin(rad)).toFixed(1)} N`;
      },
    },
  ],

  'circular-motion': [
    {
      id: 'circ-v-arrow',
      name: 'Tangential Velocity',
      symbol: 'v',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Instantaneous linear velocity directed tangent to the circular path.',
      formula: 'v = ω · r',
      getLiveValue: (p) => `${((p.radius || 5) * (p.omega || 2)).toFixed(2)} m/s`,
    },
    {
      id: 'circ-fc-arrow',
      name: 'Centripetal Force',
      symbol: 'F_c',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Radially inward net force required to maintain circular trajectory.',
      formula: 'F_c = m · v² / r',
      getLiveValue: (p) => {
        const m = p.mass ?? 1;
        const r = Math.max(0.1, p.radius ?? 5);
        const v = r * (p.omega ?? 2);
        return `${((m * v * v) / r).toFixed(1)} N`;
      },
    },
    {
      id: 'circ-n-arrow',
      name: 'Normal / Tension Force',
      symbol: 'N',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Contact or string tension providing inward radial support.',
      formula: 'N = m(g cos θ + v²/r)',
      getLiveValue: (p) => `${((p.mass || 1) * ((p.radius || 5) * Math.pow(p.omega || 2, 2) + 9.8)).toFixed(1)} N`,
    },
    {
      id: 'circ-mg-arrow',
      name: 'Gravitational Force',
      symbol: 'mg',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Downward gravitational pull on orbiting mass.',
      formula: 'W = m · g',
      getLiveValue: (p) => `${((p.mass || 1) * 9.8).toFixed(1)} N`,
    },
  ],

  'shm-spring-pendulum': [
    {
      id: 'shm-v-arrow',
      name: 'Oscillation Velocity',
      symbol: 'v',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Instantaneous velocity in harmonic motion (maximum at mean position).',
      formula: 'v(t) = ω · A · cos(ωt)',
      getLiveValue: (p, t = 0) => {
        const k = p.k ?? 20;
        const m = Math.max(0.1, p.mass ?? 1);
        const A = p.amplitude ?? 4;
        const omega = Math.sqrt(Math.max(0, k / m));
        const v = -omega * A * Math.sin(omega * t);
        return `${Math.abs(v).toFixed(2)} m/s`;
      },
    },
    {
      id: 'shm-f-arrow',
      name: 'Restoring Force',
      symbol: 'F_s',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Hookes law restoring force directed towards equilibrium.',
      formula: 'F = -k · x',
      getLiveValue: (p, t = 0) => {
        const k = p.k ?? 20;
        const m = Math.max(0.1, p.mass ?? 1);
        const A = p.amplitude ?? 4;
        const omega = Math.sqrt(Math.max(0, k / m));
        const x = A * Math.cos(omega * t);
        return `${Math.abs(k * x).toFixed(1)} N`;
      },
    },
  ],

  'pure-rolling-motion': [
    {
      id: 'roll-v-arrow',
      name: 'Center of Mass Velocity',
      symbol: 'v_{cm}',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Translational velocity of Center of Mass (v = R · ω for pure rolling without slip).',
      formula: 'v_{cm} = R \\cdot \\omega',
      getLiveValue: (p, t = 0) => {
        const rad = ((p.theta ?? 30) * Math.PI) / 180;
        const beta = p.shapeFactor ?? 0.5;
        const a = Math.max(0.01, (9.8 * Math.sin(rad)) / (1 + beta));
        const tRamp = Math.sqrt((2 * 11) / a);
        const curT = t % (tRamp + 3.6);
        const v = curT <= tRamp ? a * curT : a * tRamp;
        return `${v.toFixed(2)} m/s`;
      },
    },
    {
      id: 'roll-fric-arrow',
      name: 'Static Friction (No Slip)',
      symbol: 'f_s',
      color: '#f97316',
      bgBadge: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
      description: 'Static friction at instantaneous contact point enabling pure rolling (IAOR where v_contact = 0).',
      formula: 'f_s = \\frac{\\beta}{1 + \\beta} mg \\sin\\theta',
      getLiveValue: (p) => {
        const rad = ((p.theta || 30) * Math.PI) / 180;
        const beta = p.shapeFactor || 0.5;
        const m = p.mass || 2;
        const fs = (beta / (1 + beta)) * m * 9.8 * Math.sin(rad);
        return `${fs.toFixed(1)} N`;
      },
    },
    {
      id: 'roll-n-arrow',
      name: 'Normal Contact Reaction',
      symbol: 'N',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Perpendicular contact normal force exerted by the inclined plane.',
      formula: 'N = mg \\cos\\theta',
      getLiveValue: (p) => {
        const rad = ((p.theta || 30) * Math.PI) / 180;
        const m = p.mass || 2;
        return `${(m * 9.8 * Math.cos(rad)).toFixed(1)} N`;
      },
    },
    {
      id: 'roll-mg-arrow',
      name: 'Gravitational Force (Weight)',
      symbol: 'mg',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Downward gravitational weight acting through Center of Mass.',
      formula: 'W = m \\cdot g',
      getLiveValue: (p) => `${((p.mass || 2) * 9.8).toFixed(1)} N`,
    },
  ],

  'gravitational-orbit': [
    {
      id: 'orbit-v-arrow',
      name: 'Orbital Velocity',
      symbol: 'v_orb',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Tangential orbital velocity maintaining Keplerian orbit.',
      formula: 'v = √(GM / r)',
      getLiveValue: (p) => `${(p.v0 || 7.8).toFixed(2)} km/s`,
    },
    {
      id: 'orbit-fg-arrow',
      name: 'Gravitational Attraction',
      symbol: 'F_g',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Central gravitational force directed toward parent planet.',
      formula: 'F_g = G·M·m / r²',
      getLiveValue: (p) => {
        const r = (p.altitude || 1000) + 6400;
        return `${((398600 / (r * r)) * (p.mass || 500) * 1e-3).toFixed(2)} kN`;
      },
    },
  ],

  'vector-operations': [
    {
      id: 'vec-A',
      name: 'Vector A',
      symbol: 'A',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'First input vector defined in 3D Cartesian coordinates.',
      formula: 'A = Ax î + Ay ĵ + Az k̂',
      getLiveValue: (p) => `${Math.sqrt((p.ax ?? 4) ** 2 + (p.ay ?? 3) ** 2 + (p.az ?? 0) ** 2).toFixed(2)} units`,
    },
    {
      id: 'vec-B',
      name: 'Vector B',
      symbol: 'B',
      color: '#4ade80',
      bgBadge: 'bg-green-500/15 text-green-400 border-green-500/30',
      description: 'Second input vector defined in 3D Cartesian coordinates.',
      formula: 'B = Bx î + By ĵ + Bz k̂',
      getLiveValue: (p) => `${Math.sqrt((p.bx ?? 3) ** 2 + (p.by ?? 5) ** 2 + (p.bz ?? 0) ** 2).toFixed(2)} units`,
    },
    {
      id: 'vec-R',
      name: 'Resultant Vector (Sum)',
      symbol: 'R',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Vector addition Resultant (Parallelogram / Triangle Law).',
      formula: 'R = A + B',
      getLiveValue: (p) => {
        const rx = (p.ax ?? 4) + (p.bx ?? 3);
        const ry = (p.ay ?? 3) + (p.by ?? 5);
        const rz = (p.az ?? 0) + (p.bz ?? 0);
        return `${Math.sqrt(rx * rx + ry * ry + rz * rz).toFixed(2)} units`;
      },
    },
    {
      id: 'vec-Cross',
      name: 'Cross Product (Vector Product)',
      symbol: 'A × B',
      color: '#f43f5e',
      bgBadge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      description: 'Perpendicular cross product vector following Right-Hand Rule.',
      formula: '|A × B| = |A||B| sin θ',
      getLiveValue: (p) => {
        const ax = p.ax ?? 4, ay = p.ay ?? 3, az = p.az ?? 0;
        const bx = p.bx ?? 3, by = p.by ?? 5, bz = p.bz ?? 0;
        const cx = ay * bz - az * by;
        const cy = az * bx - ax * bz;
        const cz = ax * by - ay * bx;
        return `${Math.sqrt(cx * cx + cy * cy + cz * cz).toFixed(2)} units`;
      },
    },
  ],

  'electric-field-charges': [
    {
      id: 'probe-e-arrow',
      name: 'Electric Field Probe',
      symbol: 'E',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Electric field vector measured at movable probe location.',
      formula: 'E = k Σ (q_i / r_i²) r̂_i',
      getLiveValue: (p) => `${((p.q1 ?? 5) * 1.8).toFixed(1)} N/C`,
    },
    {
      id: 'field-lines',
      name: 'Electric Field Lines',
      symbol: 'E_lines',
      color: '#818cf8',
      bgBadge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
      description: 'Continuous lines of force emerging from +q and terminating on -q.',
      formula: 'dE = (1 / 4πε₀) (dq / r²)',
    },
  ],

  'lcr-circuit': [
    {
      id: 'phasor-i',
      name: 'Current Phasor (Reference)',
      symbol: 'I',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Reference AC current phasor rotating at angular frequency ω.',
      formula: 'I(t) = I₀ sin(ωt)',
      getLiveValue: (p) => `${((p.v0 ?? 220) / Math.max(1, p.r ?? 50)).toFixed(2)} A`,
    },
    {
      id: 'phasor-vr',
      name: 'Resistor Voltage (In-Phase)',
      symbol: 'V_R',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Voltage drop across Resistor (zero phase difference with current).',
      formula: 'V_R = I · R',
    },
    {
      id: 'phasor-vl',
      name: 'Inductor Voltage (+90° Lead)',
      symbol: 'V_L',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Inductive voltage drop leading circuit current by 90 degrees.',
      formula: 'V_L = I · ωL',
    },
    {
      id: 'phasor-vc',
      name: 'Capacitor Voltage (-90° Lag)',
      symbol: 'V_C',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Capacitive voltage drop lagging circuit current by 90 degrees.',
      formula: 'V_C = I / (ωC)',
    },
    {
      id: 'phasor-vnet',
      name: 'Net Applied Voltage Phasor',
      symbol: 'V_net',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Vector sum phasor of all three component voltages.',
      formula: 'V = √(VR² + (VL - VC)²)',
      getLiveValue: (p) => `${(p.v0 || 220).toFixed(0)} V`,
    },
  ],

  'lorentz-force-cyclotron': [
    {
      id: 'cyc-v-arrow',
      name: 'Charged Particle Velocity',
      symbol: 'v',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Instantaneous particle speed tangent to circular/helical orbit.',
      formula: 'v = q · B · r / m',
      getLiveValue: (p) => `${(p.velocity || 5).toFixed(1)} × 10⁶ m/s`,
    },
    {
      id: 'cyc-f-arrow',
      name: 'Magnetic Lorentz Force',
      symbol: 'F_B',
      color: '#f43f5e',
      bgBadge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      description: 'Centripetal magnetic deflection force perpendicular to both v and B.',
      formula: 'F_B = q(v × B)',
      getLiveValue: (p) => `${((p.charge ?? 1) * (p.velocity ?? 5) * (p.bField ?? 2)).toFixed(1)} pN`,
    },
  ],

  'electromagnetic-induction': [
    {
      id: 'emi-b-arrow',
      name: 'Magnetic Field Vector',
      symbol: 'B',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'External uniform magnetic field piercing conducting loop.',
      formula: 'Φ = B · A · cos θ',
      getLiveValue: (p) => `${(p.bMax || 2.0).toFixed(2)} T`,
    },
    {
      id: 'emi-induced-i-arrow',
      name: 'Induced Current (Lenz Law)',
      symbol: 'I_ind',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Induced current circulation opposing rate of flux change.',
      formula: 'ε = -dΦ/dt',
    },
  ],

  'ray-optics-lens-prism': [
    {
      id: 'opt-object-arrow',
      name: 'Object Arrow',
      symbol: 'h_o',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Upright object placed on principal axis at distance u.',
      formula: 'u = object distance',
      getLiveValue: (p) => `${(p.objectHeight || 3).toFixed(1)} cm`,
    },
    {
      id: 'opt-image-arrow',
      name: 'Formed Image Arrow',
      symbol: 'h_i',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Real or virtual image formed at distance v with magnification m.',
      formula: 'm = h_i / h_o = v / u',
      getLiveValue: (p) => {
        const u = -(p.objectDistance ?? 25);
        const f = p.focalLength ?? 15;
        const denom = Math.abs(u + f) < 0.1 ? (u + f >= 0 ? 0.1 : -0.1) : u + f;
        const v = (u * f) / denom;
        const safeU = Math.abs(u) < 0.1 ? -0.1 : u;
        const m = -v / safeU;
        return `${Math.abs(m * (p.objectHeight ?? 3)).toFixed(1)} cm`;
      },
    },
  ],

  'biot-savart-ampere': [
    {
      id: 'bs-current-arrow',
      name: 'Circulating Electric Current',
      symbol: 'I',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Direction of electric current flow through conductor loop/wire.',
      formula: 'I = q / t',
      getLiveValue: (p) => `${(p.current || 10).toFixed(1)} A`,
    },
    {
      id: 'bs-bfield-arrow',
      name: 'Magnetic Field Vector',
      symbol: 'B',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Resultant magnetic field computed via Biot-Savart integration.',
      formula: 'B_axial = (μ₀ N I R²) / 2(R² + x²)^(3/2)',
      getLiveValue: (p) => {
        const i = p.current || 10;
        const R = (p.loopRadius || 8) * 0.01;
        const x = (p.axialDist || 6) * 0.01;
        const N = p.numTurns || 10;
        const mu0 = 4 * Math.PI * 1e-7;
        const B = ((mu0 * N * i * R * R) / (2 * Math.pow(R * R + x * x, 1.5))) * 1e3;
        return `${B.toFixed(2)} mT`;
      },
    },
  ],

  'gauss-law-flux': [
    {
      id: 'gl-efield-arrow',
      name: 'Electric Field Vectors',
      symbol: 'E',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Radial electric field vectors piercing the closed Gaussian surface.',
      formula: 'E = (1 / 4πε₀) (Q_encl / r²)',
      getLiveValue: (p) => {
        const q = p.chargeQ ?? 20;
        const r = Math.max(0.01, (p.gaussianRadius ?? 8) * 0.01);
        const E = (8.99e9 * q * 1e-9) / (r * r);
        return `${E.toFixed(0)} N/C`;
      },
    },
    {
      id: 'gl-area-arrow',
      name: 'Gaussian Surface Normal',
      symbol: 'dA',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Outward pointing unit normal area vectors over surface S.',
      formula: 'Φ = ∮ E · dA = Q_encl / ε₀',
    },
  ],

  'bernoulli-fluid-flow': [
    {
      id: 'bf-velocity-arrow',
      name: 'Efflux Velocity Vector',
      symbol: 'v_eff',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Torricelli drainage jet efflux speed discharging from orifice.',
      formula: 'v = √(2g · [H - h])',
      getLiveValue: (p) => {
        const H = p.tankHeight || 5;
        const h = p.orificeHeight || 2;
        const v = Math.sqrt(2 * 9.8 * Math.max(0, H - h));
        return `${v.toFixed(2)} m/s`;
      },
    },
    {
      id: 'bf-range-target',
      name: 'Maximum Range Target',
      symbol: 'R_max',
      color: '#22c55e',
      bgBadge: 'bg-green-500/15 text-green-400 border-green-500/30',
      description: 'Horizontal landing spot of fluid parabolic jet stream.',
      formula: 'R = 2√(h · [H - h])',
      getLiveValue: (p) => {
        const H = p.tankHeight || 5;
        const h = p.orificeHeight || 2;
        const R = 2 * Math.sqrt(h * Math.max(0, H - h));
        return `${R.toFixed(2)} m`;
      },
    },
  ],

  'wave-optics-polarization': [
    {
      id: 'pol-e-field',
      name: 'E-Field Oscillation Vector',
      symbol: 'E',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Transverse electric field vibration plane of light wave.',
      formula: 'I = I₀ · cos² θ',
      getLiveValue: (p) => {
        const theta = ((p.analyzerAngle || 45) * Math.PI) / 180;
        const transmitted = 0.5 * Math.pow(Math.cos(theta), 2);
        return `${(transmitted * 100).toFixed(1)}% Intensity`;
      },
    },
  ],

  'standing-waves-acoustics': [
    {
      id: 'sw-displacement',
      name: 'Standing Wave Envelope',
      symbol: 'y(x,t)',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Stationary wave pattern showing resonant Nodes (zero amplitude) and Antinodes.',
      formula: 'y = 2A sin(kx) cos(ωt)',
      getLiveValue: (p) => {
        const L = Math.max(0.1, p.tubeLength ?? 1.5);
        const v = p.soundSpeed ?? 340;
        const n = p.harmonicMode ?? 2;
        const f = (n * v) / (2 * L);
        return `${f.toFixed(1)} Hz (Harmonic #${n})`;
      },
    },
  ],

  'radioactivity-nuclear-decay': [
    {
      id: 'rad-parent',
      name: 'Parent Nuclei (Active)',
      symbol: 'N(t)',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Undecayed radioactive parent atoms emitting alpha/beta radiation.',
      formula: 'N(t) = N₀ e^(-λt)',
      getLiveValue: (p, t = 0) => {
        const N0 = p.initialNuclei ?? 1000;
        const tHalf = Math.max(0.1, p.halfLife ?? 5);
        const N = N0 * Math.pow(0.5, t / tHalf);
        return `${Math.round(N)} nuclei`;
      },
    },
    {
      id: 'rad-daughter',
      name: 'Daughter Product (Stable)',
      symbol: "N'(t)",
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Stable daughter nuclei formed following radioactive decay.',
      formula: "N' = N₀(1 - e^(-λt))",
      getLiveValue: (p, t = 0) => {
        const N0 = p.initialNuclei ?? 1000;
        const tHalf = Math.max(0.1, p.halfLife ?? 5);
        const N = N0 * (1 - Math.pow(0.5, t / tHalf));
        return `${Math.round(N)} nuclei`;
      },
    },
  ],

  'heat-transfer-radiation': [
    {
      id: 'ht-radiator',
      name: 'Blackbody Radiator Surface',
      symbol: 'T',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Thermal core emitting full electromagnetic spectrum governed by Stefan-Boltzmann.',
      formula: 'P = e · σ · A · (T⁴ - T₀⁴)',
      getLiveValue: (p) => `${p.bodyTemp || 1500} K`,
    },
    {
      id: 'ht-waves',
      name: 'Emitted Thermal Waves',
      symbol: 'λ_max',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Expanding radiation wavefronts with peak wavelength from Wiens law.',
      formula: 'λ_max · T = 2.898 × 10⁻³ m·K',
      getLiveValue: (p) => {
        const T = p.bodyTemp || 1500;
        const lambda = (2.898e-3 / T) * 1e9;
        return `${lambda.toFixed(0)} nm`;
      },
    },
  ],

  'youngs-double-slit': [
    {
      id: 'ydse-wavefront',
      name: 'Secondary Huygens Wavelets',
      symbol: 'ψ(r,t)',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Synchronously expanding coherent cylindrical wavelets emanating from slits S₁ and S₂.',
      formula: 'ψ(r,t) = (A/√r) cos(kr - ωt)',
      getLiveValue: (p) => `λ = ${p.wavelength || 550} nm`,
    },
    {
      id: 'ydse-antinodal',
      name: 'Constructive Maxima Lines',
      symbol: 'Δx = nλ',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Hyperbolic antinodal loci where wave crests meet crests (in-phase, 4I₀ peak intensity).',
      formula: 'y_n = n(λD/d)',
      getLiveValue: (p) => {
        const lam_m = (p.wavelength ?? 550) * 1e-9;
        const d_m = Math.max(1e-5, (p.d ?? 0.4) * 1e-3);
        const D_m = p.D ?? 1.5;
        const beta = ((lam_m * D_m) / d_m) * 1000;
        return `Fringe Width β = ${beta.toFixed(3)} mm`;
      },
    },
    {
      id: 'ydse-nodal',
      name: 'Destructive Minima Lines',
      symbol: 'Δx = (n-1/2)λ',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Nodal loci where wave crest meets trough in spatial opposition (complete wave cancellation, zero intensity).',
      formula: 'y_n = (n - 1/2)(λD/d)',
    },
    {
      id: 'ydse-rays',
      name: 'Optical Rays to Point P',
      symbol: 'r₁, r₂',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Geometric light ray trajectories from secondary slits S₁ and S₂ to screen test point P.',
      formula: 'r₂ - r₁ = d · sin θ',
      getLiveValue: (p) => `y_P = ${(p.probeY ?? 2.06).toFixed(2)} mm`,
    },
    {
      id: 'ydse-pathdiff',
      name: 'Optical Path Difference',
      symbol: 'Δx',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Extra distance traversed by light from S₂ relative to S₁ before meeting at point P on the screen.',
      formula: 'Δx = (y_P · d) / D',
      getLiveValue: (p) => {
        const lam_nm = Math.max(1, p.wavelength ?? 550);
        const d_m = Math.max(1e-5, (p.d ?? 0.4) * 1e-3);
        const D_m = Math.max(0.1, p.D ?? 1.5);
        const y_m = (p.probeY ?? 2.06) * 1e-3;
        const deltaX_nm = ((y_m * d_m) / D_m) * 1e9;
        const inLambda = deltaX_nm / lam_nm;
        return `Δx = ${deltaX_nm.toFixed(1)} nm (${inLambda.toFixed(2)}λ)`;
      },
    },
  ],

  'photoelectric-effect': [
    {
      id: 'pe-photon',
      name: 'Incident Photon Energy',
      symbol: 'h\\nu',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Monochromatic photon energy quantum striking cathode plate.',
      formula: 'E = h\\nu',
      getLiveValue: (p) => {
        const freq = p.frequency || 8.0;
        const E = 4.1357e-15 * (freq * 1e14);
        return `${E.toFixed(2)} eV`;
      },
    },
    {
      id: 'pe-electron',
      name: 'Max Kinetic Energy (K_max)',
      symbol: 'K_{\\max}',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Maximum kinetic energy of liberated photoelectrons.',
      formula: 'K_{\\max} = h\\nu - \\Phi_0',
      getLiveValue: (p) => {
        const freq = p.frequency || 8.0;
        const E = 4.1357e-15 * (freq * 1e14);
        const phi = p.workFunction || 2.3;
        const Kmax = Math.max(0, E - phi);
        return `${Kmax.toFixed(2)} eV`;
      },
    },
    {
      id: 'pe-stopping',
      name: 'Stopping Potential (V₀)',
      symbol: 'V_0',
      color: '#ef4444',
      bgBadge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      description: 'Minimum reverse retarding potential required to reduce photocurrent to zero.',
      formula: 'V_0 = K_{\\max} / e',
      getLiveValue: (p) => {
        const freq = p.frequency || 8.0;
        const E = 4.1357e-15 * (freq * 1e14);
        const phi = p.workFunction || 2.3;
        const Kmax = Math.max(0, E - phi);
        return `${Kmax.toFixed(2)} V`;
      },
    },
    {
      id: 'pe-current',
      name: 'Active Photocurrent (I)',
      symbol: 'I_{photo}',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Measured circuit current collected at the anode.',
      formula: 'I \\propto \\text{Intensity} \\text{ (for } V > -V_0\\text{)}',
      getLiveValue: (p) => {
        const freq = p.frequency ?? 8.0;
        const E = 4.1357e-15 * (freq * 1e14);
        const phi = p.workFunction ?? 2.3;
        const Kmax = Math.max(0, E - phi);
        const retV = p.retardingV ?? 0;
        const I_sat = (p.intensity ?? 5) * 2.4;
        if (Kmax <= 0) return '0.00 μA (Below ν₀)';
        if (retV <= -Kmax) return '0.00 μA (Cutoff)';
        if (retV >= 0) return `${I_sat.toFixed(1)} μA (Saturation)`;
        const fraction = Math.max(0, (Kmax + retV) / Kmax);
        return `${(I_sat * fraction).toFixed(1)} μA`;
      },
    },
  ],

  'bohr-atom-spectrum': [
    {
      id: 'bohr-orbit',
      name: 'Quantized Electron Orbit',
      symbol: 'r_n',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Stable Bohr circular orbit satisfying angular momentum quantization L = n(h/2π).',
      formula: 'r_n = 0.529 · n² / Z Å',
      getLiveValue: (p) => `${(0.529 * Math.pow(p.nPrincipal || 2, 2)).toFixed(2)} Å`,
    },
    {
      id: 'bohr-photon',
      name: 'Emitted Spectral Line',
      symbol: 'ΔE',
      color: '#ec4899',
      bgBadge: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
      description: 'Photon emitted during transition between quantum energy levels.',
      formula: 'ΔE = 13.6(1/n₁² - 1/n₂²) eV',
    },
  ],

  'vernier-caliper': [
    {
      id: 'vc-msd',
      name: 'Main Scale Division (MSD)',
      symbol: 'MSD',
      color: '#3b82f6',
      bgBadge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      description: 'Fixed linear datum scale mark before vernier zero.',
      formula: 'Total = MSR + (VSR × LC)',
      getLiveValue: (p) => `${(p.objectSize || 18.4).toFixed(1)} mm`,
    },
    {
      id: 'vc-vsd',
      name: 'Vernier Coincidence Line',
      symbol: 'VSR',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Vernier scale division exactly collinear with a main scale mark.',
      formula: 'Least Count = 1 MSD - 1 VSD',
    },
    {
      id: 'vc-error-band',
      name: 'Uncertainty Tolerance Envelope (±ΔD)',
      symbol: '±ΔD',
      color: '#ec4899',
      bgBadge: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
      description: '3D translucent confidence volume & limit brackets [D - ΔD, D + ΔD].',
      formula: 'D = D_{meas} \\pm \\Delta D',
      getLiveValue: (p) => `±${(p.uncertainty || 0.05).toFixed(2)} mm`,
    },
    {
      id: 'vc-samples',
      name: 'Experimental Trial Scatter',
      symbol: 'N_{pts}',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Repeated micro-measurement sample readings scattered within error margin.',
      formula: '\\sigma = \\Delta D / \\sqrt{3}',
    },
  ],

  'screw-gauge': [
    {
      id: 'sg-psr',
      name: 'Pitch Scale Reading (PSR)',
      symbol: 'PSR',
      color: '#3b82f6',
      bgBadge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      description: 'Main linear axis sleeve graduation mark.',
      formula: 'Total = PSR + (CSR × LC)',
      getLiveValue: (p) => `${(p.objectThickness || 2.45).toFixed(2)} mm`,
    },
    {
      id: 'sg-csr',
      name: 'Circular Scale Reading (CSR)',
      symbol: 'CSR',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Thimble circular scale mark aligned with reference datum baseline.',
      formula: 'Least Count = Pitch / Total Divisions',
    },
    {
      id: 'sg-error-band',
      name: 'Uncertainty Tolerance Envelope (±Δd)',
      symbol: '±Δd',
      color: '#ec4899',
      bgBadge: 'bg-pink-500/15 text-pink-400 border-pink-500/30',
      description: '3D translucent tolerance zone & confidence brackets [d - Δd, d + Δd].',
      formula: 'd = d_{meas} \\pm \\Delta d',
      getLiveValue: (p) => `±${(p.uncertainty || 0.010).toFixed(3)} mm`,
    },
    {
      id: 'sg-angular-error',
      name: 'Thimble Angular Uncertainty',
      symbol: 'Δθ',
      color: '#eab308',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Rotational arc uncertainty on circular scale corresponding to linear error.',
      formula: '\\Delta \\theta = (\\Delta d / P) \\times 360^\\circ',
      getLiveValue: (p) => `±${(((p.uncertainty ?? 0.010) / Math.max(0.05, p.pitch ?? 0.5)) * 360).toFixed(1)}°`,
    },
  ],

  'thermo-pv-cycle': [
    {
      id: 'pv-state',
      name: 'State Point Indicator',
      symbol: '(P, V, T)',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Current thermodynamic state on the PV indicator diagram.',
      formula: 'P · V = n · R · T',
      getLiveValue: (p) => `P = ${(p.p1 || 2).toFixed(1)} atm`,
    },
    {
      id: 'pv-work',
      name: 'Cyclic Work Output',
      symbol: 'W_net',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Net mechanical work enclosed by closed PV loop cycle.',
      formula: 'W = ∮ P dV',
    },
  ],

  'doppler-effect': [
    {
      id: 'dop-source',
      name: 'Source Velocity Vector',
      symbol: 'v_s',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Speed of moving sound source along axis of propagation.',
      formula: "f' = f · [v ± v_o] / [v ∓ v_s]",
      getLiveValue: (p) => `${(p.vSource || 30).toFixed(1)} m/s`,
    },
    {
      id: 'dop-observer',
      name: 'Observer Velocity Vector',
      symbol: 'v_o',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Speed of observer moving toward or away from source.',
      getLiveValue: (p) => `${(p.vObserver ?? 0).toFixed(1)} m/s`,
    },
    {
      id: 'dop-waves',
      name: 'Acoustic Wavefronts',
      symbol: 'λ_app',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Compressed (higher frequency) in front, rarefied (lower frequency) behind.',
      formula: 'λ_ahead = (v - v_s) / f',
    },
  ],
  'work-energy-collisions': [
    {
      id: 'v1-arrow',
      name: 'Glider 1 Velocity (v₁)',
      symbol: 'v_1',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Instantaneous velocity of primary impact mass along line of motion.',
      formula: 'v_1 = [(m_1 - e·m_2)u_1 + (1+e)m_2·u_2] / (m_1 + m_2)',
      getLiveValue: (p) => `${(p.u1 ?? 6).toFixed(1)} m/s`,
    },
    {
      id: 'v2-arrow',
      name: 'Glider 2 Velocity (v₂)',
      symbol: 'v_2',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Instantaneous velocity of target impact mass along line of motion.',
      formula: 'v_2 = [(m_2 - e·m_1)u_2 + (1+e)m_1·u_1] / (m_1 + m_2)',
      getLiveValue: (p) => `${(p.u2 ?? -2).toFixed(1)} m/s`,
    },
    {
      id: 'vcm-arrow',
      name: 'Center of Mass Velocity (v_cm)',
      symbol: 'v_{cm}',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Constant center-of-mass velocity of the isolated 2-body system.',
      formula: 'v_{cm} = (m_1·u_1 + m_2·u_2) / (m_1 + m_2)',
      getLiveValue: (p) => {
        const m1 = p.m1 ?? 2;
        const m2 = p.m2 ?? 3;
        const u1 = p.u1 ?? 6;
        const u2 = p.u2 ?? -2;
        return `${((m1 * u1 + m2 * u2) / Math.max(0.1, m1 + m2)).toFixed(2)} m/s`;
      },
    },
    {
      id: 'spring-force-arrow',
      name: 'Buffer Restoring Force',
      symbol: 'F_s',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Elastic restoring contact force generated during maximum compression.',
      formula: 'F_s = -k · Δx',
      getLiveValue: (p) => `${(p.kBuffer ?? 500).toFixed(0)} N/m`,
    },
  ],
  'newton-laws-pulley': [
    {
      id: 'tension-arrow',
      name: 'Cable Tension (T)',
      symbol: 'T',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Tension transmitted along the ideal cord supporting hanging masses.',
      formula: 'T = [2·m_1·m_2 / (m_1 + m_2)] · (g + a_{frame})',
      getLiveValue: (p) => {
        const m1 = p.m1 ?? 3;
        const m2 = p.m2 ?? 5;
        const geff = Math.max(0, 9.8 + (p.aFrame ?? 0));
        const T = (2 * m1 * m2 * geff) / Math.max(0.1, m1 + m2);
        return `${T.toFixed(1)} N`;
      },
    },
    {
      id: 'pseudo-force-arrow',
      name: 'Pseudo Force (-m·a_frame)',
      symbol: 'F_p',
      color: '#f43f5e',
      bgBadge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      description: 'Inertial fictitious force acting in accelerating non-inertial elevator frame.',
      formula: '\\vec{F}_{pseudo} = -m · \\vec{a}_{frame}',
      getLiveValue: (p) => `${Math.abs((p.m2 ?? 5) * (p.aFrame ?? 0)).toFixed(1)} N`,
    },
    {
      id: 'accel-arrow',
      name: 'Relative Acceleration (a_rel)',
      symbol: 'a_{rel}',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Relative acceleration of masses with respect to elevator frame.',
      formula: 'a_{rel} = |m_2 - m_1| / (m_1 + m_2) · g_{eff}',
      getLiveValue: (p) => {
        const m1 = p.m1 ?? 3;
        const m2 = p.m2 ?? 5;
        const geff = Math.max(0, 9.8 + (p.aFrame ?? 0));
        const a = (Math.abs(m2 - m1) * geff) / Math.max(0.1, m1 + m2);
        return `${a.toFixed(2)} m/s²`;
      },
    },
    {
      id: 'weight-arrow',
      name: 'Apparent Weight (W_app)',
      symbol: 'W_{app}',
      color: '#eab308',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Scale reaction force felt inside cabin due to effective gravity.',
      formula: 'W = m · (g + a_{frame})',
      getLiveValue: (p) => `${((p.m2 ?? 5) * Math.max(0, 9.8 + (p.aFrame ?? 0))).toFixed(1)} N`,
    },
  ],
  'relative-motion-kinematics': [
    {
      id: 'v-boat-water',
      name: 'Boat Velocity wrt River',
      symbol: 'v_{b/r}',
      color: '#3b82f6',
      bgBadge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      description: 'Engine velocity vector oriented along steering angle θ.',
      formula: '\\vec{v}_{b/r} = v_b \\cos\\theta\\hat{i} + v_b \\sin\\theta\\hat{j}',
      getLiveValue: (p) => `${(p.vBoat ?? 10).toFixed(1)} m/s`,
    },
    {
      id: 'v-river-flow',
      name: 'River Flow Velocity',
      symbol: 'v_{river}',
      color: '#06b6d4',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Uniform downstream river water velocity along bank.',
      formula: '\\vec{v}_{river} = v_r \\hat{i}',
      getLiveValue: (p) => `${(p.vRiver ?? 4).toFixed(1)} m/s`,
    },
    {
      id: 'v-boat-ground',
      name: 'Resultant Velocity wrt Ground',
      symbol: 'v_{ground}',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Vector sum observed by stationary observer on bank.',
      formula: '\\vec{v}_{ground} = \\vec{v}_{b/r} + \\vec{v}_{river}',
      getLiveValue: (p) => {
        const theta = ((p.theta ?? 90) * Math.PI) / 180;
        const vx = (p.vRiver ?? 4) + (p.vBoat ?? 10) * Math.cos(theta);
        const vy = (p.vBoat ?? 10) * Math.sin(theta);
        return `${Math.sqrt(vx * vx + vy * vy).toFixed(2)} m/s`;
      },
    },
    {
      id: 'v-rain-relative',
      name: 'Relative Rain Velocity (v_{r/m})',
      symbol: 'v_{r/m}',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Velocity of raindrops observed by pedestrian walking at speed v_m.',
      formula: '\\vec{v}_{r/m} = \\vec{v}_{rain} - \\vec{v}_{man}',
      getLiveValue: (p) => {
        const vmx = p.vMan ?? 3;
        const vrx = p.vRainX ?? 2;
        const vry = p.vRainY ?? 8;
        return `${Math.sqrt((vrx - vmx) ** 2 + vry ** 2).toFixed(2)} m/s`;
      },
    },
  ],
  'elasticity-viscosity-stokes': [
    {
      id: 'stokes-drag-arrow',
      name: 'Stokes Viscous Drag',
      symbol: 'F_v',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Opposing laminar hydrodynamic drag force acting on sphere.',
      formula: 'F_v = 6\\pi \\eta r v',
      getLiveValue: (p) => {
        const r = (p.sphereRadius || 2) * 0.01;
        const eta = p.viscosity || 1.2;
        const vt = (2 / 9) * (r * r * ((p.sphereDensity || 7800) - (p.fluidDensity || 1200)) * 9.8) / eta;
        const F = 6 * Math.PI * eta * r * vt;
        return `${F.toFixed(3)} N`;
      },
    },
    {
      id: 'buoyant-arrow',
      name: 'Archimedes Buoyant Force',
      symbol: 'F_b',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Upward hydrostatic buoyant force equal to weight of displaced fluid.',
      formula: 'F_b = \\frac{4}{3}\\pi r^3 \\rho_f g',
      getLiveValue: (p) => {
        const r = (p.sphereRadius || 2) * 0.01;
        const vol = (4 / 3) * Math.PI * r * r * r;
        return `${(vol * (p.fluidDensity || 1200) * 9.8).toFixed(3)} N`;
      },
    },
    {
      id: 'gravity-sphere-arrow',
      name: 'Sphere Weight (W)',
      symbol: 'W',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Downward gravitational attraction on falling metal sphere.',
      formula: 'W = m_s g = \\frac{4}{3}\\pi r^3 \\rho_s g',
      getLiveValue: (p) => {
        const r = (p.sphereRadius || 2) * 0.01;
        const vol = (4 / 3) * Math.PI * r * r * r;
        return `${(vol * (p.sphereDensity || 7800) * 9.8).toFixed(3)} N`;
      },
    },
    {
      id: 'wire-tension-arrow',
      name: 'Searle Wire Tensile Stress',
      symbol: 'σ',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Tensile restoring stress per unit cross-sectional area of wire.',
      formula: '\\sigma = F / A = M g / (\\pi r_w^2)',
      getLiveValue: (p) => {
        const rw = (p.wireRadius || 0.5) * 0.001;
        const A = Math.PI * rw * rw;
        const stress = ((p.hangingMass || 10) * 9.8) / A;
        return `${(stress / 1e6).toFixed(1)} MPa`;
      },
    },
  ],
  'center-of-mass-ragdoll': [
    {
      id: 'ragdoll-vcm-arrow',
      name: 'COM Velocity Vector',
      symbol: 'v_cm',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Instantaneous net linear velocity of the entire multi-body Center of Mass.',
      formula: '\\vec{v}_{cm} = \\frac{\\sum m_i \\vec{v}_i}{M_{total}}',
      getLiveValue: (p, t = 0) => {
        const v0x = p.v0x ?? 10;
        const v0y = p.v0y ?? 8;
        const gPreset = p.gravityPreset ?? 1;
        const g = gPreset === 0 ? 1.62 : gPreset === 1 ? 9.81 : gPreset === 2 ? 24.79 : 0;
        const vy = v0y - g * t;
        const vMag = Math.sqrt(v0x * v0x + vy * vy);
        return `${vMag.toFixed(2)} m/s`;
      },
    },
    {
      id: 'ragdoll-fext-arrow',
      name: 'Net External Force (Gravity)',
      symbol: 'Σ F_ext',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Total downward gravitational force acting on the 70.0 kg system.',
      formula: '\\Sigma \\vec{F}_{ext} = M_{total} \\vec{g}',
      getLiveValue: (p) => {
        const gPreset = p.gravityPreset ?? 1;
        const g = gPreset === 0 ? 1.62 : gPreset === 1 ? 9.81 : gPreset === 2 ? 24.79 : 0;
        return `${(70.0 * g).toFixed(1)} N`;
      },
    },
    {
      id: 'ragdoll-internal-force',
      name: 'Internal Interaction Pairs',
      symbol: 'Σ F_int',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Joint reaction and muscle forces: sum identically to 0 by Newton’s 3rd Law.',
      formula: '\\Sigma \\vec{F}_{int} \\equiv 0',
      getLiveValue: () => '0.000 N',
    },
  ],
  'van-de-graaff-generator': [
    {
      id: 'vdg-field-arrow',
      name: 'Radial Electric Field',
      symbol: 'E',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Outward radial electrostatic field from high-voltage dome surface.',
      formula: 'E = V / R',
      getLiveValue: (p) => `${((p.dielectricStrength || 3.0)).toFixed(2)} MV/m`,
    },
    {
      id: 'vdg-current-arrow',
      name: 'Charge Transport Vector',
      symbol: 'I_{spray}',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Upward convective charge transport carried by dielectric belt.',
      formula: 'I = \\sigma_{belt} w v_{belt}',
      getLiveValue: (p) => `${(p.sprayCurrent || 20).toFixed(0)} µA`,
    },
  ],
  'wheatstone-meter-bridge': [
    {
      id: 'mb-ig-arrow',
      name: 'Galvanometer Deflection',
      symbol: 'I_g',
      color: '#10b981',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Bridge diagonal current through moving coil galvanometer.',
      formula: 'I_g \\propto (R(100 - l_1) - S l_1)',
      getLiveValue: (p) => {
        const R = p.standardR ?? 10;
        const S = p.unknownS ?? 15;
        const l1 = p.jockeyPos ?? 40;
        const l_null = (R / Math.max(0.1, R + S)) * 100;
        const imb = l1 - l_null;
        return Math.abs(imb) < 0.5 ? '0.00 mA (Null)' : `${(imb * 0.05).toFixed(2)} mA`;
      },
    },
  ],
  'ray-optics-mirrors': [
    {
      id: 'mirror-incident-ray',
      name: 'Incident Ray',
      symbol: 'i',
      color: '#facc15',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Incoming light ray striking the reflective mirror surface from the object.',
      formula: '\\angle i = \\angle r',
      getLiveValue: (p) => `u = ${(p.objectDistance ?? -30).toFixed(0)} cm`,
    },
    {
      id: 'mirror-reflected-ray',
      name: 'Reflected Ray & Focus',
      symbol: 'r',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Reflected ray obeying the law of reflection and spherical mirror formula.',
      formula: '\\frac{1}{v} + \\frac{1}{u} = \\frac{1}{f} = \\frac{2}{R}',
      getLiveValue: (p) => {
        const mode = Math.round(p.mirrorMode ?? 1);
        if (mode === 0) return `v = ${Math.abs(p.objectDistance ?? -30).toFixed(0)} cm (Virtual)`;
        if (mode === 3) {
          const ang = Math.max(15, p.inclineAngle ?? 60);
          return `${Math.max(1, Math.floor(360 / ang - 1e-6))} Images`;
        }
        const fAbs = Math.abs(p.focalLength ?? 15);
        const f = mode === 1 ? -fAbs : fAbs;
        const u = p.objectDistance ?? -30;
        const d = u - f;
        return Math.abs(d) < 0.1 ? 'v = ∞' : `v = ${((u * f) / d).toFixed(1)} cm`;
      },
    },
    {
      id: 'mirror-virtual-ext',
      name: 'Virtual Extension / Normal',
      symbol: 'N',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Backward virtual ray extension behind the mirror or radial normal to C.',
      formula: 'm = -\\frac{v}{u}',
      getLiveValue: (p) => `R = ${(2 * Math.abs(p.focalLength ?? 15)).toFixed(0)} cm`,
    },
  ],
  'ray-optics-refraction-tir': [
    {
      id: 'refract-incident',
      name: 'Incident Ray (Medium 1)',
      symbol: 'i',
      color: '#facc15',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Incident monochromatic or white light ray entering the optical boundary.',
      formula: 'n_1 \\sin i = n_2 \\sin r',
      getLiveValue: (p) => `i = ${(p.incidenceAngle ?? 40).toFixed(1)}°`,
    },
    {
      id: 'refract-transmitted',
      name: 'Refracted / Guided Ray',
      symbol: 'r',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Transmitted ray obeying Snell’s Law or guided by TIR inside optical fibre.',
      formula: 'r = \\sin^{-1}\\!\\left(\\frac{n_1}{n_2}\\sin i\\right)',
      getLiveValue: (p) => {
        const n1 = p.n1 ?? 1.0;
        const n2 = p.n2 ?? 1.5;
        const sinR = (n1 / Math.max(0.01, n2)) * Math.sin(((p.incidenceAngle ?? 40) * Math.PI) / 180);
        return Math.abs(sinR) >= 1 ? 'TIR Active' : `r = ${((Math.asin(sinR) * 180) / Math.PI).toFixed(1)}°`;
      },
    },
    {
      id: 'refract-tir',
      name: 'Critical Cone / TIR Beam',
      symbol: 'i_c',
      color: '#f43f5e',
      bgBadge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      description: 'Critical angle boundary beyond which 100% total internal reflection occurs.',
      formula: '\\sin i_c = \\frac{n_{\\text{rarer}}}{n_{\\text{denser}}}',
      getLiveValue: (p) => {
        const nHigh = Math.max(p.n1 ?? 1.0, p.n2 ?? 1.5);
        const nLow = Math.min(p.n1 ?? 1.0, p.n2 ?? 1.5);
        return nHigh > nLow ? `i_c = ${((Math.asin(nLow / nHigh) * 180) / Math.PI).toFixed(1)}°` : 'N/A';
      },
    },
  ],
  'ray-optics-instruments': [
    {
      id: 'inst-obj-rays',
      name: 'Objective Lens Rays',
      symbol: 'f_o',
      color: '#facc15',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Light collected by the objective lens forming the intermediate real image.',
      formula: 'm_o = \\frac{v_o}{u_o}',
      getLiveValue: (p) => `f_o = ${(p.fObjective ?? 2.0).toFixed(1)} cm`,
    },
    {
      id: 'inst-eye-rays',
      name: 'Eyepiece Emergent Rays',
      symbol: 'f_e',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Rays refracted by the eyepiece toward the observer eye.',
      formula: 'M = m_o \\times m_e',
      getLiveValue: (p) => `f_e = ${(p.fEyepiece ?? 5.0).toFixed(1)} cm`,
    },
    {
      id: 'inst-virtual-image',
      name: 'Final Magnified Virtual Image',
      symbol: 'M',
      color: '#a855f7',
      bgBadge: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
      description: 'Backward virtual projection viewed at near point D = 25 cm or infinity.',
      formula: 'M_{\\text{tel}} = -\\frac{f_o}{f_e}',
      getLiveValue: (p) => {
        const mode = Math.round(p.instrumentMode ?? 0);
        const fe = Math.max(0.5, p.fEyepiece ?? 5.0);
        if (mode === 1) {
          const fo = Math.max(10, (p.fObjective ?? 2.0) * 20);
          return `${(-fo / fe).toFixed(1)}×`;
        }
        const L = p.tubeLength ?? 18;
        const fo = Math.max(0.5, p.fObjective ?? 2.0);
        return `${(-(L / fo) * (1 + 25 / fe)).toFixed(1)}×`;
      },
    },
  ],
  'ray-optics-human-eye': [
    {
      id: 'eye-incident-bundle',
      name: 'Incoming Object Rays',
      symbol: 'u',
      color: '#facc15',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Marginal and axial rays arriving from the external object toward the cornea.',
      formula: '\\frac{1}{v} - \\frac{1}{u} = \\frac{1}{f}',
      getLiveValue: (p) => `u = ${((p.objectDistCm ?? 100) / 100).toFixed(2)} m`,
    },
    {
      id: 'eye-retinal-focus',
      name: 'Intraocular Focusing Bundle',
      symbol: 'P_{\\text{eye}}',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Refracted rays converging in front of, onto, or behind the retinal surface.',
      formula: 'P = \\frac{100}{f\\,(\\text{cm})}\\text{ D}',
      getLiveValue: (p) => {
        const cond = Math.round(p.eyeCondition ?? 0);
        const corr = Math.round(p.wearCorrection ?? 1) === 1;
        if (cond === 0) return 'Retinal Focus (Normal)';
        return corr ? 'Corrected onto Retina' : cond === 1 ? 'Focus In Front of Retina' : 'Focus Behind Retina';
      },
    },
    {
      id: 'eye-spectacle-lens',
      name: 'Corrective Spectacle Power',
      symbol: 'P_{\\text{rx}}',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Concave (-D) lens for myopia or convex (+D) lens for hypermetropia/presbyopia.',
      formula: 'P_{\\text{myopia}} = -\\frac{1}{d_{\\text{far}}}',
      getLiveValue: (p) => {
        const cond = Math.round(p.eyeCondition ?? 0);
        const sev = p.defectSeverity ?? 2.0;
        if (cond === 0) return '0.00 D';
        return cond === 1 ? `-${sev.toFixed(2)} D (Concave)` : `+${sev.toFixed(2)} D (Convex)`;
      },
    },
  ],
  'wave-optics-huygens': [
    {
      id: 'huygens-wavefront',
      name: 'Primary Wavefront Surface',
      symbol: 'WF',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Locus of points oscillating in identical phase perpendicular to rays.',
      formula: 'v = \\frac{c}{n}',
      getLiveValue: (p) => `λ = ${(p.wavelength ?? 520).toFixed(0)} nm`,
    },
    {
      id: 'huygens-wavelets',
      name: 'Secondary Huygens Wavelets',
      symbol: 'r = vt',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Spherical secondary wavelets whose forward tangent envelope forms the next wavefront.',
      formula: '\\frac{\\sin i}{\\sin r} = \\frac{v_1}{v_2} = \\frac{n_2}{n_1}',
      getLiveValue: (p) => `n₂/n₁ = ${(p.n2 ?? 1.5).toFixed(2)}`,
    },
    {
      id: 'huygens-ray-normal',
      name: 'Propagation Ray Normal',
      symbol: '\\hat{k}',
      color: '#facc15',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Direction of wave energy flow always orthogonal to the wavefront.',
      formula: '\\vec{k} \\perp \\text{Wavefront}',
      getLiveValue: (p) => `i = ${(p.incidenceAngle ?? 35).toFixed(0)}°`,
    },
  ],
  'wave-optics-diffraction': [
    {
      id: 'diff-central-max',
      name: 'Central Diffraction Maximum',
      symbol: 'W_0',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'Primary bright peak of width 2λD/a (single slit) or Airy disk (circular aperture).',
      formula: 'W_0 = \\frac{2\\lambda D}{a}',
      getLiveValue: (p) => {
        const wl = (p.wavelength ?? 550) * 1e-6; // mm
        const a = Math.max(0.02, p.slitWidth ?? 0.25); // mm
        const D = (p.screenDistance ?? 1.5) * 1000; // mm
        const mode = Math.round(p.diffractionMode ?? 0);
        const factor = mode === 2 ? 2.44 : 2.0;
        return `${((factor * wl * D) / a).toFixed(2)} mm`;
      },
    },
    {
      id: 'diff-minima',
      name: 'First Diffraction Minimum',
      symbol: '\\theta_1',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Angular position where destructive interference across the aperture yields I = 0.',
      formula: 'a\\sin\\theta = n\\lambda',
      getLiveValue: (p) => {
        const wl = (p.wavelength ?? 550) * 1e-6;
        const a = Math.max(0.02, p.slitWidth ?? 0.25);
        const mode = Math.round(p.diffractionMode ?? 0);
        const k = mode === 2 ? 1.22 : 1.0;
        const mrad = (k * wl / a) * 1000;
        return `${mrad.toFixed(2)} mrad`;
      },
    },
  ],
  'wave-optics-interference': [
    {
      id: 'int-wave1',
      name: 'Coherent Wave 1 & Phasor',
      symbol: 'A_1',
      color: '#38bdf8',
      bgBadge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      description: 'First harmonic wave and its rotating reference phasor.',
      formula: 'y_1 = A_1\\sin(kx - \\omega t)',
      getLiveValue: (p) => `A₁ = ${(p.amplitude1 ?? 1.0).toFixed(1)}`,
    },
    {
      id: 'int-wave2',
      name: 'Coherent Wave 2 & Phasor',
      symbol: 'A_2',
      color: '#f59e0b',
      bgBadge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      description: 'Second coherent wave shifted by constant phase difference Δϕ.',
      formula: 'y_2 = A_2\\sin(kx - \\omega t + \\Delta\\phi)',
      getLiveValue: (p) => `Δϕ = ${(p.phaseDiff ?? 0).toFixed(0)}°`,
    },
    {
      id: 'int-resultant',
      name: 'Superposition Resultant',
      symbol: 'A_R',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Vector phasor sum governing constructive and destructive interference intensity.',
      formula: 'I = I_1 + I_2 + 2\\sqrt{I_1 I_2}\\cos\\Delta\\phi',
      getLiveValue: (p) => {
        const a1 = p.amplitude1 ?? 1.0;
        const a2 = p.amplitude2 ?? 1.0;
        const phi = ((p.phaseDiff ?? 0) * Math.PI) / 180;
        const ar = Math.sqrt(Math.max(0, a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(phi)));
        return `A_R = ${ar.toFixed(2)} (I = ${(ar * ar).toFixed(2)})`;
      },
    },
  ],

  'capacitance-dielectric': [
    {
      id: 'cap-efield',
      name: 'Electric Field Vector',
      symbol: 'E',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Uniform electric field directed from positive plate toward negative plate.',
      formula: 'E = V / d',
      getLiveValue: (p) => `${((p.voltage ?? 100) / Math.max(0.5, p.separation ?? 5)).toFixed(1)} kV/m`,
    },
    {
      id: 'cap-bound',
      name: 'Polarized Dielectric Field',
      symbol: 'E_in',
      color: '#a78bfa',
      bgBadge: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
      description: 'Reduced field inside dielectric slab due to opposing bound surface charges.',
      formula: 'E_in = E_0 / κ',
      getLiveValue: (p) => `κ = ${(p.dielectricK ?? 4).toFixed(1)}`,
    },
  ],

  'magnetism-matter-dipole': [
    {
      id: 'magm-moment',
      name: 'Magnetic Dipole Moment',
      symbol: 'M',
      color: '#facc15',
      bgBadge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
      description: 'Vector pointing from South pole to North pole inside the bar magnet.',
      formula: 'M = m · 2l',
      getLiveValue: (p) => `${(p.dipoleMoment ?? 4).toFixed(1)} A·m²`,
    },
    {
      id: 'magm-torque',
      name: 'Restoring Torque',
      symbol: 'τ',
      color: '#f97316',
      bgBadge: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
      description: 'Torque tending to align the dipole moment parallel to external field B.',
      formula: 'τ = M × B',
      getLiveValue: (p) => `${((p.dipoleMoment ?? 4) * (p.magneticField ?? 0.5) * Math.sin(((p.angleDeg ?? 45) * Math.PI) / 180)).toFixed(2)} N·m`,
    },
  ],

  'em-waves-maxwell': [
    {
      id: 'emw-evec',
      name: 'Electric Field Oscillation',
      symbol: 'E',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Transverse electric field oscillating along Y-axis perpendicular to propagation.',
      formula: 'E = E_0 sin(kx − ωt)',
      getLiveValue: (p) => `E₀ = ${(p.amplitudeE ?? 120).toFixed(0)} V/m`,
    },
    {
      id: 'emw-bvec',
      name: 'Magnetic Field Oscillation',
      symbol: 'B',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Transverse magnetic field oscillating in phase along Z-axis.',
      formula: 'B_0 = E_0 / v',
      getLiveValue: (p) => `B₀ = ${(((p.amplitudeE ?? 120) * (p.refractiveIndex ?? 1)) / 3e8 * 1e9).toFixed(0)} nT`,
    },
    {
      id: 'emw-svec',
      name: 'Poynting Energy Flux',
      symbol: 'S',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Instantaneous energy transport direction along E × B (+X propagation axis).',
      formula: 'S = (E × B) / μ_0',
      getLiveValue: () => '+x̂ Direction',
    },
  ],

  'semiconductor-pn-logic': [
    {
      id: 'semi-e',
      name: 'Majority Electrons (n-side)',
      symbol: 'e⁻',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Conduction electrons drifting from n-region to p-region under forward bias.',
      getLiveValue: (p) => `V_bias = ${(p.biasVoltage ?? 0.6).toFixed(1)} V`,
    },
    {
      id: 'semi-h',
      name: 'Majority Holes (p-side)',
      symbol: 'h⁺',
      color: '#fb7185',
      bgBadge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      description: 'Positive charge vacancies crossing the reduced depletion barrier.',
      getLiveValue: (p) => `V_b = ${(p.barrierPotential ?? 0.7).toFixed(2)} V`,
    },
  ],

  'thermal-expansion-calorimetry': [
    {
      id: 'thm-exp',
      name: 'Linear Expansion',
      symbol: 'ΔL',
      color: '#fb923c',
      bgBadge: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
      description: 'Increase in metallic rod length proportional to L₀, α, and ΔT.',
      formula: 'ΔL = α L_0 ΔT',
      getLiveValue: (p) => `${((p.rodLength ?? 2) * (p.alphaExp ?? 19) * 1e-6 * (p.deltaT ?? 180) * 1000).toFixed(2)} mm`,
    },
    {
      id: 'thm-heat',
      name: 'Calorimetry Heat Flow',
      symbol: 'Q',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Thermal energy supplied to solid-liquid-vapor calorimeter chamber.',
      formula: 'Q = mcΔT + mL',
      getLiveValue: (p) => `${(p.heatInput ?? 180).toFixed(0)} kJ`,
    },
  ],

  'ktg-maxwell-chamber': [
    {
      id: 'ktg-fast',
      name: 'High-Speed Molecules',
      symbol: 'v_rms',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Fast thermal tail molecules carrying highest momentum impulse on piston walls.',
      formula: 'v_rms = √(3RT/M)',
      getLiveValue: (p) => `${Math.sqrt((3 * 8.314 * (p.temperature ?? 300)) / (Math.max(2, p.molarMass ?? 28) * 1e-3)).toFixed(0)} m/s`,
    },
    {
      id: 'ktg-slow',
      name: 'Low-Speed Molecules',
      symbol: 'v_mp',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Lower-energy molecules populating the cooler left side of the Maxwell curve.',
      formula: 'v_mp = √(2RT/M)',
      getLiveValue: (p) => `${Math.sqrt((2 * 8.314 * (p.temperature ?? 300)) / (Math.max(2, p.molarMass ?? 28) * 1e-3)).toFixed(0)} m/s`,
    },
  ],

  'rutherford-scattering': [
    {
      id: 'ruth-headon',
      name: 'Head-On Trajectory (b = 0)',
      symbol: 'r₀',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: '180° back-scattered alpha ray turning around at distance of closest approach r₀.',
      formula: 'r_0 = 2Ze²/(4πε_0 K)',
      getLiveValue: (p) => `${((2.88 * (p.atomicZ ?? 79)) / Math.max(0.5, p.kineticEnergy ?? 5.5)).toFixed(1)} fm`,
    },
    {
      id: 'ruth-oblique',
      name: 'Deflected α²⁺ Beam',
      symbol: 'θ',
      color: '#38bdf8',
      bgBadge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      description: 'Hyperbolic Coulomb trajectory controlled by impact parameter b.',
      formula: 'b = (r_0/2) cot(θ/2)',
      getLiveValue: (p) => `b = ${(p.impactParam ?? 18).toFixed(0)} fm`,
    },
  ],

  'resonance-tube-sound': [
    {
      id: 'res-wave',
      name: 'Standing Wave Envelope',
      symbol: 'λ',
      color: '#22c55e',
      bgBadge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      description: 'Acoustic displacement standing wave locking into resonance when L+e = (2n-1)λ/4.',
      formula: 'v = 2f(L_2 − L_1)',
      getLiveValue: (p) => `${(((p.speedSound ?? 340) / Math.max(200, p.frequency ?? 512)) * 100).toFixed(1)} cm`,
    },
    {
      id: 'res-node',
      name: 'Displacement Nodes',
      symbol: 'N',
      color: '#ef4444',
      bgBadge: 'bg-red-500/15 text-red-400 border-red-500/30',
      description: 'Rigid reflection nodes starting at water meniscus surface.',
      getLiveValue: (p) => `L = ${(p.airLength ?? 16).toFixed(1)} cm`,
    },
  ],
};
