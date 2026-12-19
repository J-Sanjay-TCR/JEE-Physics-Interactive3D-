import { PhysicsConcept } from '../types';

const EPS0 = 8.8541878e-12;
const R_GAS = 8.3144626;
const C_LIGHT = 2.99792458e8;

export const CURRICULUM_CONCEPTS: PhysicsConcept[] = [
  // =========================================================================
  // 1. ELECTROSTATIC POTENTIAL & CAPACITANCE (CBSE Class 12 Ch. 2)
  // =========================================================================
  {
    id: 'capacitance-dielectric',
    chapterId: 'capacitance',
    category: 'electromagnetism',
    topic: 'Electrostatic Potential & Capacitance',
    title: 'Parallel-Plate Capacitor & Dielectric Insertion Lab',
    subtitle: 'Capacitance C = κε₀A/d, partial dielectric slabs, bound dipole charges & battery-connected vs isolated energetics',
    badge: 'CBSE 12 Ch.2 • High-Yield',
    simulationType: 'capacitance-dielectric',
    description:
      'Analyze how plate area A, separation d, dielectric constant κ, and insertion fraction f govern capacitance, electric field, charge redistribution, and stored electrostatic energy. Switch seamlessly between Battery Connected (constant potential V) and Isolated Plates (constant charge Q) to master the #1 JEE conceptual trap.',
    assumptions: [
      'Plate lateral dimensions are large compared to separation d (fringing fields neglected)',
      'Dielectric slab is linear, isotropic, homogeneous, and fills the plate thickness',
      'Battery and connecting leads have zero internal resistance',
    ],
    cameraPreset: { position: [8.5, 5.2, 11.8], target: [0, -0.3, 0] },
    parameters: [
      { id: 'area', label: 'Plate Area (A)', symbol: 'A', unit: 'cm²', min: 20, max: 250, step: 5, defaultVal: 100, description: 'Overlapping area of each parallel conductor plate' },
      { id: 'separation', label: 'Plate Separation (d)', symbol: 'd', unit: 'mm', min: 1, max: 12, step: 0.5, defaultVal: 5, description: 'Air gap distance separating the two plates' },
      { id: 'dielectricK', label: 'Dielectric Constant (κ)', symbol: 'κ', unit: '', min: 1, max: 10, step: 0.5, defaultVal: 4, description: 'Relative permittivity εr of inserted insulating slab' },
      { id: 'insertion', label: 'Slab Insertion Fraction', symbol: 'f', unit: '', min: 0, max: 1, step: 0.05, defaultVal: 0.5, description: 'Fraction of capacitor width occupied by dielectric slab' },
      { id: 'voltage', label: 'Initial Voltage (V₀)', symbol: 'V_0', unit: 'V', min: 10, max: 300, step: 10, defaultVal: 100, description: 'Charging DC source EMF' },
      { id: 'batteryMode', label: 'Mode (0: Connected, 1: Isolated)', symbol: 'M', unit: '', min: 0, max: 1, step: 1, defaultVal: 0, description: '0 = Constant V (battery connected), 1 = Constant Q (battery disconnected)' },
    ],
    formulas: [
      { name: 'Parallel-Plate Capacitance', latex: 'C_0 = \\frac{\\varepsilon_0 A}{d}', explanation: 'Vacuum/air capacitance proportional to overlap area and inversely proportional to separation.' },
      { name: 'Partially Filled Parallel Slab', latex: 'C = \\frac{\\varepsilon_0 A}{d}\\left[1 + f(\\kappa - 1)\\right]', explanation: 'Equivalent to two capacitors in parallel: air section (1-f)A and dielectric section fA.' },
      { name: 'Thickness-Inserted Slab (Series)', latex: 'C = \\frac{\\varepsilon_0 A}{d - t + t/\\kappa}', explanation: 'For a slab of thickness t < d spanning the entire plate area.' },
      { name: 'Stored Energy & Energy Density', latex: 'U = \\frac{1}{2}CV^2 = \\frac{Q^2}{2C}, \\quad u = \\frac{1}{2}\\kappa\\varepsilon_0 E^2', explanation: 'Energy resides in the electric field volume between the plates.' },
      { name: 'Induced Bound Charge', latex: 'Q_{\\text{bound}} = Q_{\\text{free}}\\left(1 - \\frac{1}{\\kappa}\\right)', explanation: 'Surface polarization charge opposing the applied field inside the dielectric.' },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Compare Q, V, E, C, and U before and after inserting a dielectric slab with battery connected vs disconnected.',
        'Equivalent capacitance of multi-slab series/parallel combinations and symmetric Wheatstone bridge capacitor networks.',
        'Heat dissipated when two charged capacitors are connected together: H = ½[C₁C₂/(C₁+C₂)](V₁ - V₂)².',
      ],
      keyShortcuts: [
        'Battery connected (V const): C → κC, Q → κQ, E → E, U → κU.',
        'Battery disconnected (Q const): C → κC, V → V/κ, E → E/κ, U → U/κ.',
        'Inserting a thin metal plate (κ = ∞, thickness t): C = ε₀A/(d - t), independent of position between plates.',
      ],
      trapAlerts: [
        'In an isolated capacitor, force pulling the dielectric in is STILL inward (energy decreases, F = -dU/dx).',
        'When a battery stays connected and a dielectric is inserted, W_battery = ΔU + ΔU = 2ΔU: half goes to stored energy, half is dissipated or does mechanical work.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Critical',
      deepConcepts: [
        'Variational force on a partially inserted dielectric slab: F = (V²/2)(dC/dx) at constant V vs F = -(Q²/2C²)(dC/dx) at constant Q.',
        'Non-uniform dielectric κ(x) solved via infinitesimal series/parallel integration.',
        'Leaky dielectric relaxation time constant τ = κε₀ρ, completely independent of plate geometry!',
      ],
      multiConceptLinks: [
        'Electrostatics + Mechanics: oscillating dielectric slab sliding into a charged capacitor (SHM or periodic motion).',
        'RC Circuits + Charge Conservation: nodal analysis using total charge conservation at isolated plates.',
      ],
      calculusFormulations: [
        'Force on slab (const V): F = \\frac{\\varepsilon_0 b V^2 (\\kappa - 1)}{2d}',
        'Spherical capacitor: C = \\frac{4\\pi\\varepsilon_0 ab}{b - a}',
      ],
      advancedPitfalls: [
        'Do NOT ignore the negative sign when computing mechanical work done by an external agent inserting a slab slowly.',
        'Force between parallel plates of a capacitor is F = Q²/(2ε₀A) = ½QE, NOT QE (factor of 1/2 removes self-field).',
      ],
    },
    questions: [
      {
        id: 'cap-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'A parallel-plate capacitor is charged to potential V₀ and then isolated from the battery. A dielectric slab of constant κ = 4 is fully inserted between the plates. What happens to the stored electrostatic energy?',
        options: ['Increases 4 times', 'Decreases to U₀/4', 'Remains unchanged', 'Decreases to U₀/2'],
        correctAnswer: 1,
        explanation: 'Since the capacitor is isolated, charge Q remains constant. Capacitance rises from C₀ to κC₀ = 4C₀, so U = Q²/(2C) = U₀/4.',
        formulaUsed: 'U = \\frac{Q^2}{2C}',
      },
      {
        id: 'cap-q2',
        type: 'mcq',
        difficulty: 'JEE Advanced',
        question: 'A parallel-plate capacitor with plate width b, separation d, and constant applied voltage V pulls in a dielectric slab of constant κ. The magnitude of the electrostatic pulling force on the slab while partially inserted is:',
        options: [
          'ε₀bV²(κ - 1) / (2d)',
          'ε₀bV²(κ - 1) / d',
          'ε₀bV²κ / (2d)',
          'Zero, since E is uniform',
        ],
        correctAnswer: 0,
        explanation: 'At constant V, C(x) = [ε₀b/d][L + x(κ - 1)]. The magnitude of pulling force from fringing fields is F = (1/2)V²(dC/dx) = ε₀bV²(κ - 1)/(2d).',
        formulaUsed: 'F = \\frac{1}{2}V^2 \\frac{dC}{dx}',
      },
    ],
    graphConfigs: [
      {
        id: 'cap-c-vs-f',
        title: 'Capacitance vs Slab Insertion Fraction (f)',
        xLabel: 'Insertion Fraction (f)',
        yLabel: 'Capacitance',
        xUnit: '',
        yUnit: 'pF',
        color: '#38bdf8',
        type: 'parametric',
        calc: (p) => {
          const A = Math.max(10, p.area ?? 100) * 1e-4;
          const d = Math.max(0.5, p.separation ?? 5) * 1e-3;
          const K = Math.max(1, p.dielectricK ?? 4);
          const C0 = (EPS0 * A) / d;
          return Array.from({ length: 21 }, (_, i) => {
            const f = i / 20;
            return { x: f, y: C0 * (1 + f * (K - 1)) * 1e12 };
          });
        },
      },
      {
        id: 'cap-u-vs-k',
        title: 'Stored Energy vs Dielectric Constant (κ)',
        xLabel: 'Dielectric Constant (κ)',
        yLabel: 'Stored Energy (U)',
        xUnit: '',
        yUnit: 'µJ',
        color: '#a78bfa',
        type: 'parametric',
        calc: (p) => {
          const A = Math.max(10, p.area ?? 100) * 1e-4;
          const d = Math.max(0.5, p.separation ?? 5) * 1e-3;
          const f = p.insertion ?? 0.5;
          const V0 = p.voltage ?? 100;
          const isolated = (p.batteryMode ?? 0) >= 0.5;
          const C0 = (EPS0 * A) / d;
          return Array.from({ length: 20 }, (_, i) => {
            const k = 1 + i * 0.5;
            const C = C0 * (1 + f * (k - 1));
            const U = isolated ? (0.5 * C0 * C0 * V0 * V0) / Math.max(1e-18, C) : 0.5 * C * V0 * V0;
            return { x: k, y: U * 1e6 };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const A = Math.max(10, p.area ?? 100) * 1e-4;
      const d = Math.max(0.5, p.separation ?? 5) * 1e-3;
      const K = Math.max(1, p.dielectricK ?? 4);
      const f = Math.min(1, Math.max(0, p.insertion ?? 0.5));
      const V0 = Math.max(1, p.voltage ?? 100);
      const isolated = (p.batteryMode ?? 0) >= 0.5;
      const C0 = (EPS0 * A) / d;
      const C = C0 * (1 + f * (K - 1));
      const V = isolated ? (C0 * V0) / Math.max(1e-18, C) : V0;
      const Q = C * V;
      const E = V / d;
      const U = 0.5 * Q * V;
      return [
        { label: 'Capacitance', symbol: 'C', unit: 'pF', value: C * 1e12, color: '#38bdf8' },
        { label: 'Plate Voltage', symbol: 'V', unit: 'V', value: V, color: '#22c55e' },
        { label: 'Stored Charge', symbol: 'Q', unit: 'nC', value: Q * 1e9, color: '#facc15' },
        { label: 'Electric Field', symbol: 'E', unit: 'kV/m', value: E / 1000, color: '#fb7185' },
        { label: 'Stored Energy', symbol: 'U', unit: 'µJ', value: U * 1e6, color: '#a78bfa' },
      ];
    },
  },

  // =========================================================================
  // 2. MAGNETISM & MATTER (CBSE Class 12 Ch. 5)
  // =========================================================================
  {
    id: 'magnetism-matter-dipole',
    chapterId: 'magnetism-matter',
    category: 'electromagnetism',
    topic: 'Magnetism & Matter',
    title: 'Bar Magnet Dipole Torque & Magnetic Materials Lab',
    subtitle: 'Magnetic dipole oscillation τ = M×B, potential energy U = −M·B & Dia/Para/Ferromagnetic domain alignment',
    badge: 'CBSE 12 Ch.5 • Rationalized',
    simulationType: 'magnetism-matter-dipole',
    description:
      'Examine a bar magnet dipole oscillating in a uniform external magnetic field, displaying live field loops, torque vector τ = M×B, and potential energy U = −M·B. Toggle between Diamagnetic (χ < 0), Paramagnetic (χ > 0 small), and Ferromagnetic (χ ≫ 1) samples to visualize atomic dipole alignment and Curie law response.',
    assumptions: [
      'External field B between Helmholtz poles is spatially uniform',
      'Bar magnet behaves as an ideal magnetic dipole of moment M = m·2l',
      'Air damping on the torsion pivot is neglected',
    ],
    cameraPreset: { position: [0, 5.2, 12.2], target: [0, -0.3, 0] },
    parameters: [
      { id: 'dipoleMoment', label: 'Magnetic Moment (M)', symbol: 'M', unit: 'A·m²', min: 0.5, max: 10, step: 0.5, defaultVal: 4.0, description: 'Dipole moment strength M = m · 2l' },
      { id: 'magneticField', label: 'External Field (B)', symbol: 'B', unit: 'T', min: 0.1, max: 2.0, step: 0.05, defaultVal: 0.5, description: 'Uniform magnetic flux density' },
      { id: 'angleDeg', label: 'Release Angle (θ₀)', symbol: 'θ_0', unit: '°', min: 5, max: 170, step: 5, defaultVal: 45, description: 'Initial deflection angle from B direction' },
      { id: 'materialType', label: 'Material (0:Dia, 1:Para, 2:Ferro)', symbol: 'χ', unit: '', min: 0, max: 2, step: 1, defaultVal: 2, description: '0 = Diamagnetic, 1 = Paramagnetic, 2 = Ferromagnetic' },
      { id: 'temperatureK', label: 'Sample Temp (T)', symbol: 'T', unit: 'K', min: 100, max: 900, step: 25, defaultVal: 300, description: 'Controls paramagnetic susceptibility via Curie law χ = C/T' },
    ],
    formulas: [
      { name: 'Torque on Magnetic Dipole', latex: '\\vec{\\tau} = \\vec{M} \\times \\vec{B}, \\quad \\tau = MB\\sin\\theta', explanation: 'Restoring torque trying to align magnetic moment along external field.' },
      { name: 'Magnetic Potential Energy', latex: 'U = -\\vec{M}\\cdot\\vec{B} = -MB\\cos\\theta', explanation: 'Stable equilibrium at θ = 0° (U_min = -MB); unstable at θ = 180°.' },
      { name: 'Dipole Oscillation Period', latex: 'T = 2\\pi\\sqrt{\\frac{I}{MB}}', explanation: 'Exact small-angle period of a suspended bar magnet (vibration magnetometer).' },
      { name: 'Gauss Law for Magnetism', latex: '\\oint \\vec{B}\\cdot d\\vec{A} = 0', explanation: 'Magnetic monopoles do not exist; field lines always form closed loops.' },
      { name: 'Susceptibility & Permeability', latex: '\\mu_r = 1 + \\chi_m, \\quad \\chi_{\\text{para}} = \\frac{C}{T}', explanation: 'Relates magnetization intensity M to magnetizing field H (Curie law).' },
    ],
    jeeMain: {
      weightage: 'Medium',
      commonPatterns: [
        'Comparison of Dia, Para, and Ferromagnetic properties (χ, μr, temperature dependence, behavior in non-uniform B).',
        'Work done rotating a bar magnet from θ₁ to θ₂: W = MB(cos θ₁ − cos θ₂).',
        'Axial vs equatorial magnetic field ratio B_axial / B_eq = 2 at identical distance r ≫ l.',
      ],
      keyShortcuts: [
        'Rationalized JEE Main 2026 note: Earth’s magnetic elements (dip, declination), hysteresis loops, and electromagnets are REMOVED from JEE Main theory — focus on dipoles, solenoid equivalence, and Dia/Para/Ferro.',
        'Cutting a bar magnet longitudinally halves M; cutting transversely halves M and l.',
      ],
      trapAlerts: [
        'Diamagnetic susceptibility χ is independent of temperature T (unlike paramagnetic χ ∝ 1/T).',
        'Potential energy at θ = 90° is zero, NOT at θ = 0°.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Bar magnet as an equivalent current-carrying solenoid: B_axial = (μ₀/4π)(2M/r³).',
        'Torque and translational force on a magnetic dipole in a non-uniform magnetic field: F = ∇(M·B).',
      ],
      multiConceptLinks: [
        'Rotational SHM + Magnetism: cutting a vibrating bar magnet changes I and M together (T ∝ √(I/M)).',
      ],
      calculusFormulations: [
        'Work rotating dipole: W = \\int_{\\theta_1}^{\\theta_2} MB\\sin\\theta\\,d\\theta = MB(\\cos\\theta_1 - \\cos\\theta_2)',
      ],
      advancedPitfalls: [
        'Remember inside a bar magnet, magnetic field B points South → North while magnetizing intensity H points North → South.',
      ],
    },
    questions: [
      {
        id: 'magm-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'A bar magnet of magnetic moment M = 4 A·m² is rotated slowly from stable equilibrium (θ = 0°) to unstable equilibrium (θ = 180°) in a uniform field B = 0.5 T. The work done by the external agent is:',
        options: ['1 J', '2 J', '4 J', '0 J'],
        correctAnswer: 2,
        explanation: 'W = MB(cos 0° − cos 180°) = 4 × 0.5 × (1 − (−1)) = 4 J.',
        formulaUsed: 'W = MB(\\cos\\theta_1 - \\cos\\theta_2)',
      },
      {
        id: 'magm-q2',
        type: 'mcq',
        difficulty: 'Easy',
        question: 'Which class of magnetic materials has a small, negative, temperature-independent magnetic susceptibility χ?',
        options: ['Paramagnetic', 'Ferromagnetic', 'Diamagnetic', 'Superparamagnetic'],
        correctAnswer: 2,
        explanation: 'Diamagnetic materials (like bismuth, copper, water) are weakly repelled by magnetic fields and have small negative χ independent of temperature.',
      },
    ],
    graphConfigs: [
      {
        id: 'mag-u-theta',
        title: 'Potential Energy U(θ) = −MB cos θ',
        xLabel: 'Angle (θ)',
        yLabel: 'Energy (U)',
        xUnit: '°',
        yUnit: 'J',
        color: '#facc15',
        type: 'parametric',
        calc: (p) => {
          const MB = (p.dipoleMoment ?? 4) * (p.magneticField ?? 0.5);
          return Array.from({ length: 37 }, (_, i) => {
            const deg = i * 5;
            return { x: deg, y: -MB * Math.cos((deg * Math.PI) / 180) };
          });
        },
      },
      {
        id: 'mag-tau-theta',
        title: 'Restoring Torque τ(θ) = MB sin θ',
        xLabel: 'Angle (θ)',
        yLabel: 'Torque (τ)',
        xUnit: '°',
        yUnit: 'N·m',
        color: '#f97316',
        type: 'parametric',
        calc: (p) => {
          const MB = (p.dipoleMoment ?? 4) * (p.magneticField ?? 0.5);
          return Array.from({ length: 37 }, (_, i) => {
            const deg = i * 5;
            return { x: deg, y: MB * Math.sin((deg * Math.PI) / 180) };
          });
        },
      },
    ],
    computeLiveQuantities: (p, t) => {
      const M = Math.max(0.1, p.dipoleMoment ?? 4.0);
      const B = Math.max(0.05, p.magneticField ?? 0.5);
      const th0 = ((p.angleDeg ?? 45) * Math.PI) / 180;
      const I = 0.25;
      const omega = Math.sqrt((M * B) / I);
      const th = th0 * Math.cos(omega * t * 0.6);
      const tau = M * B * Math.sin(th);
      const U = -M * B * Math.cos(th);
      const T_osc = (2 * Math.PI) / Math.max(0.05, omega);
      const T_k = Math.max(50, p.temperatureK ?? 300);
      const chiPara = 0.3 / T_k;
      return [
        { label: 'Torque', symbol: 'τ', unit: 'N·m', value: tau, color: '#f97316' },
        { label: 'Potential Energy', symbol: 'U', unit: 'J', value: U, color: '#facc15' },
        { label: 'Oscillation Period', symbol: 'T', unit: 's', value: T_osc, color: '#38bdf8' },
        { label: 'Angle', symbol: 'θ', unit: '°', value: (th * 180) / Math.PI, color: '#4ade80' },
        { label: 'Curie χ (Para)', symbol: 'χ', unit: '×10⁻³', value: chiPara * 1000, color: '#a78bfa' },
      ];
    },
  },

  // =========================================================================
  // 3. ELECTROMAGNETIC WAVES (CBSE Class 12 Ch. 8 — In JEE Main & Advanced!)
  // =========================================================================
  {
    id: 'em-waves-maxwell',
    chapterId: 'em-waves',
    category: 'electromagnetism',
    topic: 'Electromagnetic Waves',
    title: 'Maxwell EM Wave Propagation & Poynting Vector Lab',
    subtitle: 'Transverse orthogonal E⃗ ⊥ B⃗ ⊥ k⃗ waves, displacement current, EM spectrum & radiation pressure',
    badge: 'CBSE 12 Ch.8 • Main + Adv',
    simulationType: 'em-waves-maxwell',
    description:
      'Visualize mutually perpendicular oscillating electric (E⃗) and magnetic (B⃗) fields propagating at speed v = c/n = 1/√(με), alongside Poynting energy flux S⃗ = (E⃗ × B⃗)/μ₀ and the displacement-current emitter plates that sustain the wave in free space and dielectric media.',
    assumptions: [
      'Monochromatic linearly polarized plane wave propagating along +x axis',
      'Non-conducting homogeneous isotropic medium with relative permittivity εr and permeability μr ≈ 1',
      'Fields E⃗ and B⃗ oscillate identically in phase at every spacetime point',
    ],
    cameraPreset: { position: [2.5, 4.8, 12.6], target: [0, 0, 0] },
    parameters: [
      { id: 'amplitudeE', label: 'Electric Amplitude (E₀)', symbol: 'E_0', unit: 'V/m', min: 20, max: 300, step: 10, defaultVal: 120, description: 'Peak electric field strength' },
      { id: 'frequency', label: 'Wave Frequency Scale', symbol: 'f', unit: '×10¹⁴ Hz', min: 0.5, max: 3.5, step: 0.1, defaultVal: 1.5, description: 'Relative oscillation frequency of the wave' },
      { id: 'refractiveIndex', label: 'Medium Index (n)', symbol: 'n', unit: '', min: 1.0, max: 2.5, step: 0.1, defaultVal: 1.0, description: 'Refractive index n = √(εr μr)' },
      { id: 'spectrumBand', label: 'EM Band (0:Radio → 6:Gamma)', symbol: 'λ', unit: '', min: 0, max: 6, step: 1, defaultVal: 3, description: '0:Radio, 1:Microwave, 2:IR, 3:Visible, 4:UV, 5:X-ray, 6:Gamma' },
    ],
    formulas: [
      { name: 'Maxwell Displacement Current', latex: 'I_d = \\varepsilon_0 \\frac{d\\Phi_E}{dt}', explanation: 'Time-varying electric flux produces a magnetic field inside a charging capacitor.' },
      { name: 'Wave Speed & Field Ratio', latex: 'c = \\frac{1}{\\sqrt{\\mu_0\\varepsilon_0}} = \\frac{E_0}{B_0}, \\quad v = \\frac{c}{\\sqrt{\\mu_r\\varepsilon_r}}', explanation: 'Electric and magnetic amplitudes stay strictly locked via wave velocity.' },
      { name: 'Poynting Vector & Intensity', latex: '\\vec{S} = \\frac{1}{\\mu_0}(\\vec{E}\\times\\vec{B}), \\quad I = \\frac{1}{2}\\varepsilon_0 c E_0^2', explanation: 'Direction of energy transport is along E⃗ × B⃗ (right-hand rule).' },
      { name: 'Equal Energy Partition', latex: '\\langle u_E \\rangle = \\langle u_B \\rangle = \\frac{1}{4}\\varepsilon_0 E_0^2', explanation: 'Electric and magnetic fields carry exactly equal average energy densities.' },
      { name: 'Radiation Pressure', latex: 'P_{\\text{abs}} = \\frac{I}{c}, \\quad P_{\\text{ref}} = \\frac{2I}{c}', explanation: 'Total absorption transfers momentum I/c; perfect reflection doubles impulse.' },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Finding B⃗(x,t) or propagation direction from a given E⃗(x,t) equation using Ê × B̂ = k̂.',
        'Frequency ordering of the electromagnetic spectrum (Radio < Micro < IR < Visible < UV < X-ray < Gamma).',
        'Computing displacement current I_d = C dV/dt between charging capacitor plates.',
      ],
      keyShortcuts: [
        'Instantaneous direction of propagation: sign between ωt and kx gives −x for (+), +x for (−).',
        'Unit check: [1/√(μ₀ε₀)] = [LT⁻¹] and [E/B] = [LT⁻¹].',
      ],
      trapAlerts: [
        'E⃗ and B⃗ are in the SAME phase (both peak together), NOT 90° out of phase!',
        'Note: Electromagnetic Waves IS included in BOTH JEE Main 2026 AND JEE Advanced 2026.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Ampere-Maxwell circular symmetry inside a charging circular capacitor: B(r) ∝ r for r < R and 1/r for r > R.',
        'Radiation force and momentum impulse on curved/angled absorbing and reflecting surfaces.',
      ],
      multiConceptLinks: [
        'EM Waves + Optics: Fresnel normal incidence reflection and energy conservation via Poynting flux.',
      ],
      calculusFormulations: [
        'Wave equation: \\frac{\\partial^2 E}{\\partial x^2} = \\mu_0\\varepsilon_0 \\frac{\\partial^2 E}{\\partial t^2}',
      ],
      advancedPitfalls: [
        'When an EM wave enters a medium of index n, frequency ν stays invariant while λ and v drop by factor n and B₀/E₀ grows by n.',
      ],
    },
    questions: [
      {
        id: 'emw-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'In a plane electromagnetic wave travelling in vacuum along +x, the peak electric field is E₀ = 120 V/m along +y. What is the peak magnetic field B₀ and its direction?',
        options: ['400 nT along +z', '400 nT along −z', '40 nT along +z', '120 nT along +y'],
        correctAnswer: 0,
        explanation: 'B₀ = E₀/c = 120 / (3×10⁸) = 4×10⁻⁷ T = 400 nT. Since Ê × B̂ = k̂ (+x) and Ê = ĵ, B̂ must be +k̂ (+z).',
        formulaUsed: 'B_0 = E_0/c, \\quad \\hat{E}\\times\\hat{B} = \\hat{k}',
      },
      {
        id: 'emw-q2',
        type: 'mcq',
        difficulty: 'JEE Advanced',
        question: 'For a perfectly reflecting mirror struck normally by a light beam of intensity I, the radiation pressure exerted on the mirror is:',
        options: ['I / (2c)', 'I / c', '2I / c', 'I · c'],
        correctAnswer: 2,
        explanation: 'Momentum reverses sign upon perfect reflection (Δp = 2p), giving pressure P = 2I/c.',
        formulaUsed: 'P_{\\text{ref}} = \\frac{2I}{c}',
      },
    ],
    graphConfigs: [
      {
        id: 'emw-eb-profile',
        title: 'Spatial Wave Profile E(x) & B(x) Snapshot',
        xLabel: 'Position (x)',
        yLabel: 'Normalized Field',
        xUnit: 'µm',
        yUnit: 'a.u.',
        color: '#ef4444',
        type: 'time-series',
        calc: (p, t) => {
          const n = Math.max(1, p.refractiveIndex ?? 1);
          const f = Math.max(0.4, p.frequency ?? 1.5);
          return Array.from({ length: 45 }, (_, i) => {
            const x = i * 0.1;
            return { x, y: Math.sin(2 * Math.PI * f * n * x * 0.5 - t * 2) };
          });
        },
      },
      {
        id: 'emw-i-vs-e',
        title: 'Intensity I vs Peak Electric Field E₀',
        xLabel: 'Peak E₀',
        yLabel: 'Intensity (I)',
        xUnit: 'V/m',
        yUnit: 'W/m²',
        color: '#22c55e',
        type: 'parametric',
        calc: (p) => {
          const n = Math.max(1, p.refractiveIndex ?? 1);
          const v = C_LIGHT / n;
          return Array.from({ length: 21 }, (_, i) => {
            const E = 20 + i * 14;
            return { x: E, y: 0.5 * EPS0 * v * E * E };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const E0 = Math.max(10, p.amplitudeE ?? 120);
      const n = Math.max(1, p.refractiveIndex ?? 1);
      const v = C_LIGHT / n;
      const B0_nT = (E0 / v) * 1e9;
      const I_avg = 0.5 * EPS0 * v * E0 * E0;
      const P_rad_nPa = (I_avg / v) * 1e9;
      const u_avg = 0.5 * EPS0 * n * n * E0 * E0 * 1e9;
      return [
        { label: 'Magnetic Amplitude', symbol: 'B₀', unit: 'nT', value: B0_nT, color: '#38bdf8' },
        { label: 'Wave Speed', symbol: 'v', unit: '×10⁸ m/s', value: v / 1e8, color: '#facc15' },
        { label: 'Average Intensity', symbol: 'I', unit: 'W/m²', value: I_avg, color: '#4ade80' },
        { label: 'Radiation Pressure', symbol: 'P_abs', unit: 'nPa', value: P_rad_nPa, color: '#fb7185' },
        { label: 'Energy Density', symbol: 'u_avg', unit: 'nJ/m³', value: u_avg, color: '#a78bfa' },
      ];
    },
  },

  // =========================================================================
  // 4. SEMICONDUCTORS & LOGIC GATES (CBSE 12 Ch. 14 & JEE Main ONLY)
  // =========================================================================
  {
    id: 'semiconductor-pn-logic',
    chapterId: 'semiconductors',
    category: 'modern',
    topic: 'Semiconductor Electronics',
    title: 'p-n Junction Diode, Zener & Logic Gates Lab',
    subtitle: 'Depletion barrier dynamics under forward/reverse bias, Shockley I-V curve & interactive Boolean logic gate bench',
    badge: 'CBSE 12 & JEE Main Only',
    simulationType: 'semiconductor-pn-logic',
    description:
      'Explore minority/majority carrier drift across a silicon p-n junction, watch the depletion width shrink in forward bias and widen in reverse bias, and test all 6 Boolean logic gates (AND, OR, NOT, NAND, NOR, XOR) live on the 3D truth-table bench. Note: Semiconductors & Logic Gates are core CBSE 12 and JEE Main topics (excluded from JEE Advanced).',
    assumptions: [
      'Silicon junction at room temperature T ≈ 300 K (thermal voltage V_T ≈ 26 mV)',
      'Abrupt step junction with ideal ohmic metallic end contacts',
      'Logic gates follow positive-logic TTL convention (0 = Low, 1 = High)',
    ],
    cameraPreset: { position: [0, 3.8, 12.2], target: [0, -0.3, 0] },
    parameters: [
      { id: 'biasVoltage', label: 'Applied Bias (V)', symbol: 'V', unit: 'V', min: -3.0, max: 1.5, step: 0.1, defaultVal: 0.6, description: 'Positive = Forward bias, Negative = Reverse bias' },
      { id: 'barrierPotential', label: 'Barrier Potential (V_b)', symbol: 'V_b', unit: 'V', min: 0.3, max: 1.1, step: 0.05, defaultVal: 0.7, description: '0.3 V for Germanium, 0.7 V for Silicon' },
      { id: 'gateType', label: 'Gate (0:AND 1:OR 2:NOT 3:NAND 4:NOR 5:XOR)', symbol: 'G', unit: '', min: 0, max: 5, step: 1, defaultVal: 0, description: 'Select Boolean logic gate IC on front bench' },
      { id: 'inputA', label: 'Logic Input A', symbol: 'A', unit: '', min: 0, max: 1, step: 1, defaultVal: 1, description: 'Digital input bit A (0 or 1)' },
      { id: 'inputB', label: 'Logic Input B', symbol: 'B', unit: '', min: 0, max: 1, step: 1, defaultVal: 1, description: 'Digital input bit B (0 or 1)' },
    ],
    formulas: [
      { name: 'Mass-Action Law', latex: 'n_e n_h = n_i^2', explanation: 'Product of free electron and hole concentrations remains constant at fixed temperature.' },
      { name: 'Shockley Diode Equation', latex: 'I = I_0\\left(e^{V / (\\eta V_T)} - 1\\right)', explanation: 'Exponential turn-on above knee voltage (0.3 V Ge, 0.7 V Si).' },
      { name: 'Rectifier Efficiency', latex: '\\eta_{\\text{HW}} = 40.6\\%, \\quad \\eta_{\\text{FW}} = 81.2\\%', explanation: 'Full-wave bridge rectifier doubles ripple frequency to 2f.' },
      { name: 'De Morgan’s Theorems', latex: '\\overline{A + B} = \\bar{A}\\cdot\\bar{B}, \\quad \\overline{A\\cdot B} = \\bar{A} + \\bar{B}', explanation: 'Essential Boolean simplification identities for NAND/NOR universal gate conversions.' },
      { name: 'Zener Voltage Regulator', latex: 'I_S = I_Z + I_L, \\quad V_{\\text{out}} = V_Z', explanation: 'Reverse-biased Zener diode clamps load voltage constant during line/load variations.' },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Identifying Boolean expressions and truth tables from cascaded NAND/NOR gate diagrams.',
        'Zener diode series resistor current calculation (I_Z = I_total − I_load).',
        'Distinguishing conducting (forward-biased) vs open-circuit (reverse-biased) diodes in DC networks.',
      ],
      keyShortcuts: [
        'Universal gates: NAND and NOR can synthesize every Boolean function.',
        'In JEE Main 2026: Junction Transistors (CE amplifier, switch, oscillator) are DELETED — focus on p-n diode, rectifiers, Zener, LED/photodiode/solar cell, and logic gates!',
      ],
      trapAlerts: [
        'NOT in JEE Advanced 2026 syllabus! Allocate study time strictly to CBSE Class 12 & JEE Main.',
        'At forward bias below knee voltage V_b, current is negligible; in reverse bias before breakdown, only tiny µA minority saturation current flows.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Excluded from JEE Advanced 2026 official syllabus — included here for complete CBSE 12 Boards & JEE Main mastery.',
      ],
      multiConceptLinks: [
        'Semiconductors + KCL/KVL: piecewise-linear diode circuit analysis with ideal vs 0.7 V drop models.',
      ],
      calculusFormulations: [
        'Dynamic resistance: r_d = \\frac{dV}{dI} = \\frac{\\eta V_T}{I}',
      ],
      advancedPitfalls: [
        'Never treat a Zener diode as regulating when the open-circuit voltage across the load falls below V_Z.',
      ],
    },
    questions: [
      {
        id: 'semi-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'When a silicon p-n junction diode is reverse biased, the width of its depletion region and the barrier potential respectively:',
        options: ['Decrease, decrease', 'Increase, increase', 'Increase, decrease', 'Remain unchanged'],
        correctAnswer: 1,
        explanation: 'Reverse bias pulls majority carriers away from the junction, widening the depletion layer and increasing the effective barrier from V_b to V_b + |V_R|.',
      },
      {
        id: 'semi-q2',
        type: 'mcq',
        difficulty: 'Easy',
        question: 'By De Morgan’s theorem, a NOR gate followed immediately by a NOT gate at both inputs (bubbled-OR) behaves identically to which gate?',
        options: ['AND gate', 'NAND gate', 'XOR gate', 'OR gate'],
        correctAnswer: 1,
        explanation: 'NOT(A) + NOT(B) = NOT(A · B), which is a NAND gate.',
        formulaUsed: '\\bar{A} + \\bar{B} = \\overline{A\\cdot B}',
      },
    ],
    graphConfigs: [
      {
        id: 'semi-iv-curve',
        title: 'p-n Junction Diode I–V Characteristic Curve',
        xLabel: 'Bias Voltage (V)',
        yLabel: 'Current (I)',
        xUnit: 'V',
        yUnit: 'mA',
        color: '#22c55e',
        type: 'parametric',
        calc: (p) => {
          const Vb = p.barrierPotential ?? 0.7;
          return Array.from({ length: 36 }, (_, i) => {
            const v = -2.0 + i * 0.1;
            const i_mA = v < 0 ? -0.02 : v < Vb * 0.65 ? 0.05 * v : Math.min(45, 0.2 * Math.exp((v - Vb * 0.65) * 8));
            return { x: v, y: i_mA };
          });
        },
      },
      {
        id: 'semi-depletion-v',
        title: 'Relative Depletion Width vs Bias Voltage',
        xLabel: 'Bias Voltage (V)',
        yLabel: 'Width Factor (W/W₀)',
        xUnit: 'V',
        yUnit: '',
        color: '#facc15',
        type: 'parametric',
        calc: (p) => {
          const Vb = Math.max(0.25, p.barrierPotential ?? 0.7);
          return Array.from({ length: 26 }, (_, i) => {
            const v = -3.0 + i * 0.18;
            return { x: v, y: Math.sqrt(Math.max(0.05, (Vb - v) / Vb)) };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const V = p.biasVoltage ?? 0.6;
      const Vb = Math.max(0.25, p.barrierPotential ?? 0.7);
      const gateType = Math.round(p.gateType ?? 0);
      const A = (p.inputA ?? 1) >= 0.5 ? 1 : 0;
      const B = (p.inputB ?? 1) >= 0.5 ? 1 : 0;
      const W_ratio = Math.sqrt(Math.max(0.04, (Vb - V) / Vb));
      const I_mA = V < 0 ? -0.01 : V < Vb * 0.65 ? 0.02 * V : Math.min(80, 0.2 * Math.exp((V - Vb * 0.65) * 8));
      let Y = 0;
      if (gateType === 0) Y = A & B;
      else if (gateType === 1) Y = A | B;
      else if (gateType === 2) Y = A ? 0 : 1;
      else if (gateType === 3) Y = (A & B) ? 0 : 1;
      else if (gateType === 4) Y = (A | B) ? 0 : 1;
      else Y = A ^ B;
      return [
        { label: 'Effective Barrier', symbol: 'V_eff', unit: 'V', value: Math.max(0, Vb - V), color: '#facc15' },
        { label: 'Depletion Width', symbol: 'W/W₀', unit: '', value: W_ratio, color: '#fb923c' },
        { label: 'Diode Current', symbol: 'I', unit: 'mA', value: I_mA, color: '#38bdf8' },
        { label: 'Gate Output', symbol: 'Y', unit: '', value: Y, color: Y ? '#4ade80' : '#f87171' },
      ];
    },
  },

  // =========================================================================
  // 5. THERMAL PROPERTIES OF MATTER & CALORIMETRY (CBSE Class 11 Ch. 10)
  // =========================================================================
  {
    id: 'thermal-expansion-calorimetry',
    chapterId: 'thermal-properties',
    category: 'thermal',
    topic: 'Thermal Properties & Calorimetry',
    title: 'Thermal Expansion & Phase-Change Calorimetry Lab',
    subtitle: 'Linear/volume thermal expansion ΔL = αL₀ΔT, bimetallic stress & ice-water-steam latent heat plateaus',
    badge: 'CBSE 11 Ch.10 • Missing Fixed',
    simulationType: 'thermal-expansion-calorimetry',
    description:
      'Heat a clamped metallic rod and observe micrometer expansion ΔL = αL₀ΔT with exact volumetric relation γ = 3α and β = 2α. Simultaneously pump heat energy Q into a 0.5 kg ice calorimeter to traverse all four regimes: ice warming, melting latent-heat plateau (L_f = 334 kJ/kg), water heating, and boiling plateau (L_v = 2260 kJ/kg).',
    assumptions: [
      'Coefficient of linear expansion α is constant over the temperature range ΔT',
      'Calorimeter is perfectly insulated (no heat loss to environment)',
      'Heating occurs at constant 1 atm pressure (0°C melting, 100°C boiling)',
    ],
    cameraPreset: { position: [0.5, 4.2, 12.2], target: [0, -0.2, 0] },
    parameters: [
      { id: 'rodLength', label: 'Initial Length (L₀)', symbol: 'L_0', unit: 'm', min: 0.5, max: 5.0, step: 0.25, defaultVal: 2.0, description: 'Initial length of metallic rod at reference temperature' },
      { id: 'alphaExp', label: 'Linear Coeff (α)', symbol: 'α', unit: '×10⁻⁶/°C', min: 5, max: 35, step: 1, defaultVal: 19, description: '11: Steel, 17: Copper, 19: Brass, 23: Aluminium' },
      { id: 'deltaT', label: 'Temperature Rise (ΔT)', symbol: 'ΔT', unit: '°C', min: 0, max: 400, step: 10, defaultVal: 180, description: 'Temperature elevation applied to the metal rod' },
      { id: 'heatInput', label: 'Calorimeter Heat (Q)', symbol: 'Q', unit: 'kJ', min: 0, max: 600, step: 10, defaultVal: 180, description: 'Total heat supplied to 0.5 kg ice starting at −20°C' },
    ],
    formulas: [
      { name: 'Linear, Area & Volume Expansion', latex: '\\Delta L = \\alpha L_0 \\Delta T, \\quad \\beta = 2\\alpha, \\quad \\gamma = 3\\alpha', explanation: 'Isotropic solids expand uniformly along all three Cartesian dimensions.' },
      { name: 'Thermal Stress (Clamped Rod)', latex: '\\sigma = Y\\alpha\\Delta T', explanation: 'Compressive stress generated when expansion is completely prevented.' },
      { name: 'Sensible & Latent Heat', latex: 'Q = mc\\Delta T, \\quad Q = mL', explanation: 'Sensible heat changes temperature; latent heat breaks intermolecular bonds at constant T.' },
      { name: 'Principle of Calorimetry', latex: 'Q_{\\text{lost}} = Q_{\\text{gained}}', explanation: 'Total enthalpy is conserved inside an isolated mixing vessel.' },
    ],
    jeeMain: {
      weightage: 'Medium',
      commonPatterns: [
        'Temperature rise / fractional error in pendulum clock time period: ΔT/T = (1/2)αΔθ.',
        'Final equilibrium temperature when ice mixes with hot water or steam (check latent heat budgets first!).',
        'Apparent expansion of liquid in a glass vessel: γ_apparent = γ_liquid − γ_vessel.',
      ],
      keyShortcuts: [
        'Mixing 1 g ice at 0°C with m g water at T°C: ice melts completely only if mT ≥ 80.',
        'Note: Newton’s Law of Cooling is removed from JEE Main 2026 theory, though cooling curve remains in Experimental Skills.',
      ],
      trapAlerts: [
        'During phase transition (melting/boiling), temperature remains strictly constant even though Q > 0!',
        'Hole diameter inside a heated metal sheet EXPANDS just like the solid metal — it never shrinks.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Composite rods welded in series with unequal α₁, α₂ and Young’s moduli Y₁, Y₂ under thermal load.',
        'Temperature-dependent specific heat capacity c(T) integrated via Q = ∫ m c(T) dT.',
      ],
      multiConceptLinks: [
        'Thermal Expansion + Buoyancy: submerged fraction changes as liquid density ρ(T) = ρ₀/(1 + γΔT) drops.',
      ],
      calculusFormulations: [
        'Variable α(T): L = L_0 \\exp\\!\\left(\\int \\alpha(T)\\,dT\\right)',
      ],
      advancedPitfalls: [
        'Always verify whether a rod’s final state stays completely ice, water-ice mixture at 0°C, liquid, or steam-water mixture at 100°C.',
      ],
    },
    questions: [
      {
        id: 'thmp-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'A brass rod of length L₀ = 2.0 m and α = 19 × 10⁻⁶ /°C is heated by ΔT = 100°C. What is its increase in length ΔL?',
        options: ['1.9 mm', '3.8 mm', '0.38 mm', '7.6 mm'],
        correctAnswer: 1,
        explanation: 'ΔL = αL₀ΔT = 19 × 10⁻⁶ × 2.0 × 100 = 3.8 × 10⁻³ m = 3.8 mm.',
        formulaUsed: '\\Delta L = \\alpha L_0 \\Delta T',
      },
      {
        id: 'thmp-q2',
        type: 'mcq',
        difficulty: 'Easy',
        question: 'When a thin copper ring is heated uniformly from 20°C to 220°C, the radius of its central circular hole:',
        options: ['Decreases', 'Remains unchanged', 'Increases at the same fractional rate αΔT', 'Expands only radially outward'],
        correctAnswer: 2,
        explanation: 'Thermal expansion acts like a photographic enlargement: every linear dimension including hole radius expands by fraction αΔT.',
      },
    ],
    graphConfigs: [
      {
        id: 'thm-heating-curve',
        title: 'Heating Curve: Temperature vs Heat Q (0.5 kg Ice)',
        xLabel: 'Heat Supplied (Q)',
        yLabel: 'Temperature (T)',
        xUnit: 'kJ',
        yUnit: '°C',
        color: '#38bdf8',
        type: 'parametric',
        calc: () => {
          const m = 0.5;
          const q1 = m * 2.1 * 20;
          const q2 = q1 + m * 334;
          const q3 = q2 + m * 4.186 * 100;
          return Array.from({ length: 41 }, (_, i) => {
            const q = i * 15;
            let T = 100;
            if (q <= q1) T = -20 + q / (m * 2.1);
            else if (q <= q2) T = 0;
            else if (q <= q3) T = (q - q2) / (m * 4.186);
            return { x: q, y: T };
          });
        },
      },
      {
        id: 'thm-dl-dt',
        title: 'Rod Expansion ΔL vs Temperature Rise ΔT',
        xLabel: 'ΔT',
        yLabel: 'ΔL',
        xUnit: '°C',
        yUnit: 'mm',
        color: '#fb923c',
        type: 'parametric',
        calc: (p) => {
          const L0 = p.rodLength ?? 2;
          const alpha = (p.alphaExp ?? 19) * 1e-6;
          return Array.from({ length: 21 }, (_, i) => {
            const dT = i * 20;
            return { x: dT, y: L0 * alpha * dT * 1000 };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const L0 = Math.max(0.1, p.rodLength ?? 2.0);
      const alpha = (p.alphaExp ?? 19) * 1e-6;
      const dT = p.deltaT ?? 180;
      const Q = Math.max(0, p.heatInput ?? 180);
      const dL_mm = L0 * alpha * dT * 1000;
      const m = 0.5;
      const q1 = m * 2.1 * 20;
      const q2 = q1 + m * 334;
      const q3 = q2 + m * 4.186 * 100;
      const T_cal = Q <= q1 ? -20 + Q / (m * 2.1) : Q <= q2 ? 0 : Q <= q3 ? (Q - q2) / (m * 4.186) : 100;
      return [
        { label: 'Linear Expansion', symbol: 'ΔL', unit: 'mm', value: dL_mm, color: '#fb923c' },
        { label: 'Vol. Coeff (γ=3α)', symbol: 'γ', unit: '×10⁻⁶/°C', value: alpha * 3e6, color: '#facc15' },
        { label: 'Calorimeter Temp', symbol: 'T', unit: '°C', value: T_cal, color: '#38bdf8' },
        { label: 'Steel Thermal Stress', symbol: 'σ', unit: 'MPa', value: 2e5 * alpha * dT, color: '#f87171' },
      ];
    },
  },

  // =========================================================================
  // 6. KINETIC THEORY OF GASES (CBSE Class 11 Ch. 12)
  // =========================================================================
  {
    id: 'ktg-maxwell-chamber',
    chapterId: 'kinetic-theory-gases',
    category: 'thermal',
    topic: 'Kinetic Theory of Gases',
    title: 'Maxwell-Boltzmann Speed Distribution & Piston Gas Lab',
    subtitle: '3D molecular collisions, v_mp : v_avg : v_rms, ideal gas law PV = nRT & equipartition of energy U = (f/2)nRT',
    badge: 'CBSE 11 Ch.12 • High-Yield',
    simulationType: 'ktg-maxwell-chamber',
    description:
      'Observe 96 speed-colored gas molecules bouncing inside a glass cylinder beneath a movable piston. Adjust temperature T, volume V, molar mass M, and degrees of freedom f (3: Monatomic, 5: Diatomic, 6: Polyatomic) to inspect live gas pressure, RMS velocity, adiabatic index γ, and the Maxwell-Boltzmann distribution curve.',
    assumptions: [
      'Gas consists of a large number of identical, negligibly small hard spheres',
      'Collisions with container walls and other molecules are perfectly elastic',
      'Intermolecular potential forces are zero except during instantaneous impacts',
    ],
    cameraPreset: { position: [7.8, 4.4, 11.2], target: [0, -0.2, 0] },
    parameters: [
      { id: 'temperature', label: 'Absolute Temp (T)', symbol: 'T', unit: 'K', min: 100, max: 1000, step: 20, defaultVal: 300, description: 'Absolute Kelvin temperature of the ideal gas' },
      { id: 'volume', label: 'Cylinder Volume (V)', symbol: 'V', unit: 'L', min: 4, max: 20, step: 0.5, defaultVal: 10, description: 'Gas volume controlled by movable piston height' },
      { id: 'molarMass', label: 'Molar Mass (M)', symbol: 'M', unit: 'g/mol', min: 2, max: 44, step: 2, defaultVal: 28, description: '2: H₂, 4: He, 28: N₂, 32: O₂, 44: CO₂' },
      { id: 'dof', label: 'Degrees of Freedom (f)', symbol: 'f', unit: '', min: 3, max: 6, step: 1, defaultVal: 5, description: '3: Monatomic (He/Ar), 5: Diatomic (N₂/O₂), 6: Polyatomic' },
    ],
    formulas: [
      { name: 'KTG Pressure Equation', latex: 'P = \\frac{1}{3}\\rho v_{\\text{rms}}^2 = \\frac{2}{3}\\frac{U_{\\text{trans}}}{V}', explanation: 'Macroscopic pressure arises directly from molecular momentum transfer at walls.' },
      { name: 'Characteristic Speeds', latex: 'v_{\\text{mp}} = \\sqrt{\\frac{2RT}{M}}, \\; v_{\\text{avg}} = \\sqrt{\\frac{8RT}{\\pi M}}, \\; v_{\\text{rms}} = \\sqrt{\\frac{3RT}{M}}', explanation: 'Ratio stays locked at 1 : 1.128 : 1.225 (√2 : √(8/π) : √3).' },
      { name: 'Equipartition of Energy', latex: 'U = \\frac{f}{2}nRT, \\quad C_V = \\frac{f}{2}R, \\quad \\gamma = 1 + \\frac{2}{f}', explanation: 'Each quadratic degree of freedom carries average energy ½k_B T per molecule.' },
      { name: 'Mean Free Path', latex: '\\lambda = \\frac{1}{\\sqrt{2}\\pi n d^2}', explanation: 'Average distance travelled between successive binary collisions.' },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Finding effective C_V and γ of a mixture of monatomic and diatomic ideal gases.',
        'Ratio of v_rms of two different gases at different temperatures: v₁/v₂ = √(T₁M₂ / T₂M₁).',
        'Internal energy change ΔU = nC_VΔT in ANY process (isobaric, isochoric, adiabatic, cyclic).',
      ],
      keyShortcuts: [
        'He/Ar (f=3): γ = 5/3 ≈ 1.67; N₂/O₂ (f=5): γ = 7/5 = 1.40; CO₂/non-linear (f=6): γ = 4/3 ≈ 1.33.',
        'Average translational kinetic energy per mole is ALWAYS (3/2)RT regardless of atomicity!',
      ],
      trapAlerts: [
        'ALWAYS convert temperature T to Kelvin and molar mass M to kg/mol before plugging into √(3RT/M)!',
        'v_rms = v_avg is FALSE: v_mp < v_avg < v_rms strictly.',
      ],
    },
    jeeAdvanced: {
      weightage: 'High',
      deepConcepts: [
        'Maxwell-Boltzmann distribution shifts right and flattens (area stays 1) as T rises or M falls.',
        'Effusion rate through a pinhole is proportional to n·v_avg ∝ P/√(MT) (Graham’s law).',
      ],
      multiConceptLinks: [
        'KTG + Sound Waves: speed of sound v = √(γRT/M) = √(γ/3) · v_rms.',
      ],
      calculusFormulations: [
        'f(v) = 4\\pi\\left(\\frac{M}{2\\pi RT}\\right)^{3/2} v^2 e^{-Mv^2/(2RT)}',
      ],
      advancedPitfalls: [
        'For gas mixtures, γ_mix ≠ (n₁γ₁ + n₂γ₂)/(n₁ + n₂) — always combine C_V and C_P via molar weighted average first!',
      ],
    },
    questions: [
      {
        id: 'ktg-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'At what temperature will the RMS speed of oxygen molecules (M = 32 g/mol) equal the RMS speed of hydrogen molecules (M = 2 g/mol) at 300 K?',
        options: ['1200 K', '2400 K', '4800 K', '600 K'],
        correctAnswer: 2,
        explanation: 'v_rms ∝ √(T/M). Thus T_O2 / 32 = 300 / 2 ⇒ T_O2 = 16 × 300 = 4800 K.',
        formulaUsed: 'v_{\\text{rms}} = \\sqrt{\\frac{3RT}{M}}',
      },
      {
        id: 'ktg-q2',
        type: 'mcq',
        difficulty: 'Easy',
        question: 'For a rigid diatomic gas (f = 5), the ratio of molar heat capacities γ = C_P / C_V is:',
        options: ['1.67', '1.40', '1.33', '1.25'],
        correctAnswer: 1,
        explanation: 'γ = 1 + 2/f = 1 + 2/5 = 7/5 = 1.40.',
        formulaUsed: '\\gamma = 1 + \\frac{2}{f}',
      },
    ],
    graphConfigs: [
      {
        id: 'ktg-maxwell-curve',
        title: 'Maxwell-Boltzmann Speed Distribution f(v)',
        xLabel: 'Speed (v)',
        yLabel: 'Probability Density',
        xUnit: 'm/s',
        yUnit: '×10⁻³ s/m',
        color: '#38bdf8',
        type: 'distribution',
        calc: (p) => {
          const T = Math.max(80, p.temperature ?? 300);
          const M = Math.max(2, p.molarMass ?? 28) * 1e-3;
          const a = M / (2 * R_GAS * T);
          const pref = 4 * Math.PI * Math.pow(a / Math.PI, 1.5);
          const vMax = Math.sqrt(3 / (2 * a)) * 2.5;
          return Array.from({ length: 40 }, (_, i) => {
            const v = (i / 39) * vMax;
            return { x: v, y: pref * v * v * Math.exp(-a * v * v) * 1000 };
          });
        },
      },
      {
        id: 'ktg-pv-isotherm',
        title: 'Boyle’s Isotherm: P vs V at Current T',
        xLabel: 'Volume (V)',
        yLabel: 'Pressure (P)',
        xUnit: 'L',
        yUnit: 'kPa',
        color: '#22c55e',
        type: 'parametric',
        calc: (p) => {
          const T = Math.max(80, p.temperature ?? 300);
          return Array.from({ length: 25 }, (_, i) => {
            const V = 4 + i * 0.7;
            return { x: V, y: (R_GAS * T) / (V * 1e-3) / 1000 };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const T = Math.max(80, p.temperature ?? 300);
      const V = Math.max(1, p.volume ?? 10) * 1e-3;
      const M = Math.max(2, p.molarMass ?? 28) * 1e-3;
      const f = Math.max(3, Math.round(p.dof ?? 5));
      const v_mp = Math.sqrt((2 * R_GAS * T) / M);
      const v_avg = Math.sqrt((8 * R_GAS * T) / (Math.PI * M));
      const v_rms = Math.sqrt((3 * R_GAS * T) / M);
      const P_kPa = (R_GAS * T) / V / 1000;
      const gamma = 1 + 2 / f;
      return [
        { label: 'RMS Speed', symbol: 'v_rms', unit: 'm/s', value: v_rms, color: '#fb7185' },
        { label: 'Most Probable', symbol: 'v_mp', unit: 'm/s', value: v_mp, color: '#38bdf8' },
        { label: 'Average Speed', symbol: 'v_avg', unit: 'm/s', value: v_avg, color: '#facc15' },
        { label: 'Gas Pressure (1 mol)', symbol: 'P', unit: 'kPa', value: P_kPa, color: '#4ade80' },
        { label: 'Adiabatic Index', symbol: 'γ', unit: '', value: gamma, color: '#a78bfa' },
      ];
    },
  },

  // =========================================================================
  // 7. RUTHERFORD ALPHA SCATTERING (CBSE Class 12 Ch. 12: Atoms)
  // =========================================================================
  {
    id: 'rutherford-scattering',
    chapterId: 'atomic-physics',
    category: 'modern',
    topic: 'Atoms & Nuclear Size',
    title: 'Geiger-Marsden Rutherford Alpha Scattering Lab',
    subtitle: 'Coulomb hyperbolic deflections, distance of closest approach r₀ & impact parameter b',
    badge: 'CBSE 12 Ch.12 • Atoms',
    simulationType: 'rutherford-scattering',
    description:
      'Fire high-energy α²⁺ particles from a lead collimator toward a target nucleus of atomic number Z. Adjust kinetic energy K_α and impact parameter b to observe exact deflection angles θ, head-on 180° back-scattering, and the distance of closest approach r₀ that sets the upper bound on nuclear radius.',
    assumptions: [
      'Target nucleus (Au, Z = 79) is stationary during collision (M_nucleus ≫ m_α)',
      'Purely repulsive electrostatic Coulomb interaction (no strong nuclear overlap)',
      'Single-scattering event through ultra-thin foil',
    ],
    cameraPreset: { position: [0, 4.6, 12.6], target: [0, -0.2, 0] },
    parameters: [
      { id: 'atomicZ', label: 'Target Atomic No. (Z)', symbol: 'Z', unit: '', min: 29, max: 92, step: 1, defaultVal: 79, description: '29: Cu, 47: Ag, 79: Au, 82: Pb, 92: U' },
      { id: 'kineticEnergy', label: 'Alpha Kinetic Energy (K)', symbol: 'K', unit: 'MeV', min: 1.5, max: 12, step: 0.5, defaultVal: 5.5, description: 'Typical natural α source: 5.5 MeV' },
      { id: 'impactParam', label: 'Impact Parameter (b)', symbol: 'b', unit: 'fm', min: 2, max: 60, step: 2, defaultVal: 18, description: 'Perpendicular offset between initial path and nucleus' },
    ],
    formulas: [
      { name: 'Distance of Closest Approach', latex: 'r_0 = \\frac{1}{4\\pi\\varepsilon_0}\\frac{2Ze^2}{K}', explanation: 'At head-on turning point (b = 0), entire kinetic energy converts to electrostatic potential energy.' },
      { name: 'Scattering Angle & Impact Param', latex: 'b = \\frac{Ze^2\\cot(\\theta/2)}{4\\pi\\varepsilon_0 K}', explanation: 'Smaller impact parameter yields larger deflection angle θ.' },
      { name: 'Rutherford Differential Count', latex: 'N(\\theta) \\propto \\frac{1}{\\sin^4(\\theta/2)}', explanation: 'Explains why >99% of α particles pass almost undeflected while ~1 in 8000 deflect > 90°.' },
    ],
    jeeMain: {
      weightage: 'Medium',
      commonPatterns: [
        'Calculating distance of closest approach r₀ given K in MeV (shortcut: ke² = 1.44 MeV·fm!).',
        'Ratio of scattered counts N(θ₁)/N(θ₂) = [sin(θ₂/2) / sin(θ₁/2)]⁴.',
      ],
      keyShortcuts: [
        'ke² = e²/(4πε₀) ≈ 1.44 MeV·fm gives instant r₀ = 2.88·Z / K(MeV) in femtometres!',
        'When b = r₀/2, cot(θ/2) = 1 ⇒ θ = 90°.',
      ],
      trapAlerts: [
        'If the target nucleus is LIGHT (cannot be treated stationary), apply center-of-mass reduced mass μ = mM/(m+M) when finding r₀!',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Angular momentum conservation L = b√(2mK) and energy conservation at closest distance r_min for oblique scattering (b > 0).',
      ],
      multiConceptLinks: [
        'Atoms + Nuclear Physics: departure from Rutherford formula occurs when r₀ ≤ R_nuc = R₀A^(1/3).',
      ],
      calculusFormulations: [
        'r_{\\min} = \\frac{r_0}{2} + \\sqrt{\\left(\\frac{r_0}{2}\\right)^2 + b^2}',
      ],
      advancedPitfalls: [
        'Do not confuse r₀ (head-on turning distance) with nuclear radius R_nuc; r₀ only gives an upper bound on R_nuc.',
      ],
    },
    questions: [
      {
        id: 'ruth-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'A 5.5 MeV α-particle heads directly toward a stationary gold nucleus (Z = 79). Using ke² = 1.44 MeV·fm, the distance of closest approach r₀ is approximately:',
        options: ['12.4 fm', '20.7 fm', '41.4 fm', '82.8 fm'],
        correctAnswer: 2,
        explanation: 'r₀ = 2.88 × Z / K = 2.88 × 79 / 5.5 ≈ 41.37 fm.',
        formulaUsed: 'r_0 = \\frac{2Ze^2}{4\\pi\\varepsilon_0 K}',
      },
      {
        id: 'ruth-q2',
        type: 'mcq',
        difficulty: 'Easy',
        question: 'In Rutherford scattering, the fraction of α-particles scattered at angle θ is proportional to:',
        options: ['1 / sin²(θ/2)', '1 / sin⁴(θ/2)', 'sin²(θ/2)', 'cos⁴(θ/2)'],
        correctAnswer: 1,
        explanation: 'Rutherford scattering law gives N(θ) ∝ cosec⁴(θ/2) = 1 / sin⁴(θ/2).',
      },
    ],
    graphConfigs: [
      {
        id: 'ruth-theta-vs-b',
        title: 'Scattering Angle θ vs Impact Parameter (b)',
        xLabel: 'Impact Parameter (b)',
        yLabel: 'Deflection Angle (θ)',
        xUnit: 'fm',
        yUnit: '°',
        color: '#facc15',
        type: 'parametric',
        calc: (p) => {
          const Z = p.atomicZ ?? 79;
          const K = Math.max(0.5, p.kineticEnergy ?? 5.5);
          const r0 = (2.88 * Z) / K;
          return Array.from({ length: 30 }, (_, i) => {
            const b = 2 + i * 2.5;
            return { x: b, y: (2 * Math.atan(r0 / (2 * b)) * 180) / Math.PI };
          });
        },
      },
      {
        id: 'ruth-r0-vs-k',
        title: 'Closest Approach r₀ vs Alpha Energy K',
        xLabel: 'Energy (K)',
        yLabel: 'r₀',
        xUnit: 'MeV',
        yUnit: 'fm',
        color: '#f87171',
        type: 'parametric',
        calc: (p) => {
          const Z = p.atomicZ ?? 79;
          return Array.from({ length: 24 }, (_, i) => {
            const K = 1.5 + i * 0.5;
            return { x: K, y: (2.88 * Z) / K };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const Z = Math.max(1, p.atomicZ ?? 79);
      const K = Math.max(0.5, p.kineticEnergy ?? 5.5);
      const b = Math.max(0.5, p.impactParam ?? 18);
      const r0 = (2.88 * Z) / K;
      const thetaDeg = (2 * Math.atan(r0 / (2 * b)) * 180) / Math.PI;
      const rMinOblique = 0.5 * r0 + Math.sqrt(0.25 * r0 * r0 + b * b);
      return [
        { label: 'Closest Approach (b=0)', symbol: 'r₀', unit: 'fm', value: r0, color: '#f87171' },
        { label: 'Scattering Angle', symbol: 'θ', unit: '°', value: thetaDeg, color: '#facc15' },
        { label: 'Min Distance (Oblique)', symbol: 'r_min', unit: 'fm', value: rMinOblique, color: '#38bdf8' },
        { label: 'Rutherford Weight', symbol: 'sin⁻⁴', unit: '', value: 1 / Math.pow(Math.max(0.05, Math.sin((thetaDeg * Math.PI) / 360)), 4), color: '#4ade80' },
      ];
    },
  },

  // =========================================================================
  // 8. RESONANCE COLUMN TUBE (Unit 20 Practical — JEE Main & Advanced!)
  // =========================================================================
  {
    id: 'resonance-tube-sound',
    chapterId: 'experimental-physics',
    category: 'experimental',
    topic: 'Experimental Physics & Acoustics',
    title: 'Resonance Column Tube & Speed of Sound Lab',
    subtitle: 'End-correction elimination v = 2f(L₂ − L₁), tuning fork standing waves & closed organ pipe harmonics',
    badge: 'Unit 20 • Main + Adv Practical',
    simulationType: 'resonance-tube-sound',
    description:
      'Lower the water reservoir inside a graduated glass resonance column beneath a vibrating brass tuning fork to locate the 1st (L₁ + e = λ/4) and 2nd (L₂ + e = 3λ/4) loud acoustic resonances. Eliminate unknown end correction e = (L₂ − 3L₁)/2 directly to determine the speed of sound v = 2f(L₂ − L₁).',
    assumptions: [
      'Water surface forms a rigid displacement node inside the closed pipe',
      'End correction e ≈ 0.6r accounts for antinode forming slightly above the rim',
      'Dry air behaves as an ideal diatomic gas at constant lab temperature',
    ],
    cameraPreset: { position: [0, 2.2, 12.6], target: [-0.4, 0.4, 0] },
    parameters: [
      { id: 'frequency', label: 'Tuning Fork Freq (f)', symbol: 'f', unit: 'Hz', min: 256, max: 640, step: 8, defaultVal: 512, description: 'Standard lab tuning fork frequency' },
      { id: 'speedSound', label: 'Speed of Sound (v)', symbol: 'v', unit: 'm/s', min: 320, max: 360, step: 1, defaultVal: 340, description: 'Depends on ambient air temperature v ≈ 331 + 0.61T(°C)' },
      { id: 'airLength', label: 'Air Column Length (L)', symbol: 'L', unit: 'cm', min: 5, max: 85, step: 0.5, defaultVal: 16.0, description: 'Distance from open tube rim to water meniscus' },
    ],
    formulas: [
      { name: '1st & 2nd Resonance Conditions', latex: 'L_1 + e = \\frac{\\lambda}{4}, \\quad L_2 + e = \\frac{3\\lambda}{4}', explanation: 'Antinode sits distance e above the open end of the column.' },
      { name: 'Speed of Sound (No End Error)', latex: 'v = 2f(L_2 - L_1)', explanation: 'Subtracting removes the unknown end correction e completely.' },
      { name: 'End Correction Formula', latex: 'e = \\frac{L_2 - 3L_1}{2} \\approx 0.6r', explanation: 'Measures how far the pressure node lies above the physical rim.' },
      { name: 'Percentage Error in Speed', latex: '\\frac{\\Delta v}{v} = \\frac{\\Delta L_1 + \\Delta L_2}{L_2 - L_1}', explanation: 'Worst-case error propagation from least count of metre scale.' },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Finding end correction e and tube diameter d ≈ e / 0.3 from measured L₁ and L₂.',
        'Predicting the next resonance position L₃ = 2L₂ − L₁.',
        'Error propagation in v when metre scale least count is 1 mm.',
      ],
      keyShortcuts: [
        'Quick check: L₂ is slightly GREATER than 3L₁ whenever end correction e > 0.',
        'Note: Resonance tube appears in BOTH JEE Main Section B (Unit 20) AND JEE Advanced Experimental Skills!',
      ],
      trapAlerts: [
        'Do NOT compute v = 4fL₁ directly — that neglects end correction e and introduces systematic error!',
      ],
    },
    jeeAdvanced: {
      weightage: 'High',
      deepConcepts: [
        'Combined error analysis with tuning fork frequency uncertainty and thermal drift of v(T).',
      ],
      multiConceptLinks: [
        'Waves + Experimental Skills: comparing closed-end resonance column with open organ pipe end correction (2e ≈ 1.2r).',
      ],
      calculusFormulations: [
        'e = \\frac{L_2 - 3L_1}{2} \\implies \\Delta e = \\frac{\\Delta L_2 + 3\\Delta L_1}{2}',
      ],
      advancedPitfalls: [
        'Always read the upper meniscus on a water column or note the parallax correction consistently for both L₁ and L₂.',
      ],
    },
    questions: [
      {
        id: 'res-q1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'In a resonance column experiment using a 512 Hz tuning fork, the 1st and 2nd resonances occur at L₁ = 16.0 cm and L₂ = 50.0 cm. Find the speed of sound and end correction e.',
        options: ['348.2 m/s, 1.0 cm', '327.7 m/s, 1.0 cm', '348.2 m/s, 2.0 cm', '340.0 m/s, 0.5 cm'],
        correctAnswer: 0,
        explanation: 'v = 2f(L₂ − L₁) = 2 × 512 × 0.34 = 348.16 m/s. End correction e = (L₂ − 3L₁)/2 = (50 − 48)/2 = 1.0 cm.',
        formulaUsed: 'v = 2f(L_2 - L_1), \\quad e = \\frac{L_2 - 3L_1}{2}',
      },
      {
        id: 'res-q2',
        type: 'mcq',
        difficulty: 'JEE Advanced',
        question: 'If L₁ = 16.0 cm and L₂ = 50.0 cm are the first two resonance lengths, at what air length L₃ will the third resonance occur?',
        options: ['82.0 cm', '84.0 cm', '86.0 cm', '90.0 cm'],
        correctAnswer: 1,
        explanation: 'Consecutive resonances are separated by λ/2 = L₂ − L₁ = 34.0 cm. Hence L₃ = L₂ + 34.0 = 84.0 cm.',
      },
    ],
    graphConfigs: [
      {
        id: 'res-amp-vs-l',
        title: 'Sound Loudness vs Air Column Length (L)',
        xLabel: 'Air Length (L)',
        yLabel: 'Relative Loudness',
        xUnit: 'cm',
        yUnit: 'a.u.',
        color: '#22c55e',
        type: 'parametric',
        calc: (p) => {
          const f = Math.max(200, p.frequency ?? 512);
          const v = Math.max(300, p.speedSound ?? 340);
          const lam = (v / f) * 100;
          const e = 1.5;
          const L1 = lam / 4 - e;
          const L2 = (3 * lam) / 4 - e;
          return Array.from({ length: 41 }, (_, i) => {
            const L = 5 + i * 2;
            const d = Math.min(Math.abs(L - L1), Math.abs(L - L2));
            return { x: L, y: Math.exp(-(d * d) / 6) };
          });
        },
      },
      {
        id: 'res-l-vs-f',
        title: '1st Resonance Length L₁ vs Fork Frequency',
        xLabel: 'Frequency (f)',
        yLabel: 'L₁',
        xUnit: 'Hz',
        yUnit: 'cm',
        color: '#38bdf8',
        type: 'parametric',
        calc: (p) => {
          const v = Math.max(300, p.speedSound ?? 340);
          return Array.from({ length: 20 }, (_, i) => {
            const f = 256 + i * 20;
            return { x: f, y: Math.max(0.5, (v / (4 * f)) * 100 - 1.5) };
          });
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const f = Math.max(200, p.frequency ?? 512);
      const v = Math.max(300, p.speedSound ?? 340);
      const L = Math.max(5, p.airLength ?? 16.0);
      const e = 1.5;
      const lam = (v / f) * 100;
      const L1 = Math.max(1, lam / 4 - e);
      const L2 = Math.max(1, (3 * lam) / 4 - e);
      const L3 = Math.max(1, (5 * lam) / 4 - e);
      const diff = Math.min(Math.abs(L - L1), Math.abs(L - L2), Math.abs(L - L3));
      const amp = Math.exp(-(diff * diff) / 5) * 100;
      return [
        { label: 'Wavelength', symbol: 'λ', unit: 'cm', value: lam, color: '#38bdf8' },
        { label: '1st Resonance', symbol: 'L₁', unit: 'cm', value: L1, color: '#4ade80' },
        { label: '2nd Resonance', symbol: 'L₂', unit: 'cm', value: L2, color: '#facc15' },
        { label: 'End Correction', symbol: 'e', unit: 'cm', value: e, color: '#fb923c' },
        { label: 'Loudness Lock', symbol: 'A', unit: '%', value: amp, color: amp > 75 ? '#4ade80' : '#94a3b8' },
      ];
    },
  },
];
