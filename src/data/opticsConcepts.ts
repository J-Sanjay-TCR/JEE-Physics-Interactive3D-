import { PhysicsConcept } from '../types';
import {
  solveApparentDepth,
  solveAstronomicalTelescope,
  solveCircularApertureDiffraction,
  solveCompoundMicroscope,
  solveGlassSlab,
  solveHumanEye,
  solveHuygensRefraction,
  solveInclinedMirrors,
  solveMultiMedium,
  solveOpticalFibre,
  solvePrism,
  solveSingleSlitDiffraction,
  solveSphericalMirror,
  solveSphericalRefraction,
  solveWaveSuperposition,
} from '../physics/opticsMath';

export const OPTICS_CONCEPTS: PhysicsConcept[] = [
  // ==========================================================================
  // 1. RAY OPTICS: REFLECTION & SPHERICAL MIRRORS LAB
  // ==========================================================================
  {
    id: 'ray-optics-mirrors',
    chapterId: 'ray-optics',
    category: 'optics',
    topic: 'Reflection & Spherical Mirrors',
    title: 'Reflection, Spherical Mirrors & Inclined Mirrors Lab',
    subtitle: 'Plane, Concave & Convex mirrors, Pole/Focus/Centre of Curvature, mirror formula 1/v + 1/u = 1/f & multiple reflections',
    badge: 'CBSE & JEE Ray Optics',
    simulationType: 'ray-optics-mirrors',
    description:
      'Explore geometric reflection across Plane, Concave, Convex, and Inclined Dual Mirrors using true vector reflection and the Cartesian sign convention. Observe how moving an object relative to Focus (F) and Centre of Curvature (C) transitions images between real inverted and virtual erect states, and verify multiple image formation n = 360°/θ − 1.',
    assumptions: [
      'Paraxial ray approximation (aperture small compared to radius of curvature R = 2f)',
      'New Cartesian sign convention: Pole P at origin, incident light travels left to right (+x)',
      'Front-surface silvered specular mirrors obeying ∠i = ∠r identically',
    ],
    cameraPreset: { position: [0, 3.6, 13.8], target: [0, 0, 0] },
    parameters: [
      {
        id: 'mirrorMode',
        label: 'Mirror Lab Mode (0:Plane, 1:Concave, 2:Convex, 3:Inclined)',
        symbol: 'M',
        unit: '',
        min: 0,
        max: 3,
        step: 1,
        defaultVal: 1,
        description: '0 = Plane Mirror, 1 = Concave Mirror, 2 = Convex Mirror, 3 = Inclined Dual Mirrors',
      },
      {
        id: 'objectDistance',
        label: 'Object Distance (u)',
        symbol: 'u',
        unit: 'cm',
        min: -55,
        max: -6,
        step: 1,
        defaultVal: -30,
        description: 'Distance of object from Pole P along principal axis (negative for real object)',
      },
      {
        id: 'focalLength',
        label: 'Focal Length Magnitude (|f|)',
        symbol: 'f',
        unit: 'cm',
        min: 6,
        max: 30,
        step: 1,
        defaultVal: 15,
        description: 'Focal length magnitude (negative for concave, positive for convex, R = 2f)',
      },
      {
        id: 'objectHeight',
        label: 'Object Height (h₀)',
        symbol: 'h_0',
        unit: 'cm',
        min: 1,
        max: 8,
        step: 0.5,
        defaultVal: 4,
        description: 'Height of luminous object arrow perpendicular to principal axis',
      },
      {
        id: 'incidentAngle',
        label: 'Plane Mirror Incidence (i)',
        symbol: 'i',
        unit: '°',
        min: 5,
        max: 75,
        step: 1,
        defaultVal: 35,
        description: 'Angle of incidence relative to normal in Plane Mirror mode',
      },
      {
        id: 'mirrorInclination',
        label: 'Inclined Mirrors Angle (θ)',
        symbol: '\\theta',
        unit: '°',
        min: 30,
        max: 150,
        step: 5,
        defaultVal: 60,
        description: 'Angle between two plane mirrors in Inclined Dual Mirrors mode',
      },
    ],
    formulas: [
      {
        name: 'Spherical Mirror Formula',
        latex: '\\frac{1}{v} + \\frac{1}{u} = \\frac{1}{f} = \\frac{2}{R}',
        explanation: 'Relates object distance u, image distance v, focal length f, and radius of curvature R.',
      },
      {
        name: 'Transverse Magnification',
        latex: 'm = \\frac{h_i}{h_0} = -\\frac{v}{u} = \\frac{f}{f - u}',
        explanation: 'Negative m indicates an inverted real image; positive m indicates an erect virtual image.',
      },
      {
        name: 'Multiple Reflections in Inclined Plane Mirrors',
        latex: 'n = \\frac{360^\\circ}{\\theta} - 1 \\quad \\left(\\text{when } \\frac{360^\\circ}{\\theta} \\text{ is even or symmetric}\\right)',
        explanation: 'All virtual images formed by two inclined plane mirrors lie on a circle centered at their hinge.',
      },
      {
        name: 'Law of Reflection (Vector Form)',
        latex: '\\hat{r} = \\hat{d} - 2(\\hat{d} \\cdot \\hat{n})\\hat{n}, \\quad \\angle i = \\angle r',
        explanation: 'Incident ray, reflected ray, and normal lie in the same plane with equal angles.',
      },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Concave mirror forms a virtual, erect, magnified image ONLY when the object lies between Pole P and Focus F (|u| < |f|).',
        'Convex mirror ALWAYS forms a virtual, erect, diminished image between P and F for any real object.',
        'At u = -2f (Center of Curvature C), concave mirror forms a real, inverted, same-size image at v = -2f (m = -1).',
      ],
      keyShortcuts: [
        'Newton Mirror Formula: x₁ x₂ = f² where x₁, x₂ are object and image distances measured from Focus F.',
        'Image velocity along principal axis: v_image = -(v²/u²) v_object.',
      ],
      trapAlerts: [
        'Never forget the minus sign in mirror magnification m = -v/u (unlike thin lenses where m = +v/u).',
        'Concave mirror has NEGATIVE focal length (f < 0); Convex mirror has POSITIVE focal length (f > 0).',
      ],
    },
    jeeAdvanced: {
      weightage: 'High',
      deepConcepts: [
        'Longitudinal magnification for a small axial rod: m_L = dv/du = -(v/u)² = -m² (always inverted along axis).',
        'Spherical aberration for marginal rays: f_marginal = R(1 - 1/(2 cos θ)) approaches R/2 only in the paraxial limit θ → 0.',
      ],
      multiConceptLinks: [
        'Moving mirror + moving object kinematics: (v_I - v_M)_∥ = -m² (v_O - v_M)_∥.',
      ],
      calculusFormulations: [
        '\\frac{dv}{dt} = -\\left(\\frac{v}{u}\\right)^2 \\frac{du}{dt}',
      ],
      advancedPitfalls: [
        'When 360°/θ is an odd integer and the object is NOT on the angle bisector, n = 360°/θ (not 360°/θ - 1).',
      ],
    },
    questions: [
      {
        id: 'q-mir-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'An object is placed 10 cm in front of a concave mirror of radius of curvature 30 cm. The position and nature of the image are:',
        options: [
          'v = +30 cm, Virtual, Erect & Magnified (m = +3)',
          'v = -30 cm, Real, Inverted & Magnified (m = -3)',
          'v = +6 cm, Virtual, Erect & Diminished (m = +0.6)',
          'v = -15 cm, Real, Inverted & Same Size (m = -1)',
        ],
        correctAnswer: 0,
        explanation: 'R = -30 cm ⇒ f = -15 cm, u = -10 cm. 1/v = 1/(-15) - 1/(-10) = (-2 + 3)/30 = +1/30 ⇒ v = +30 cm. m = -v/u = -30/(-10) = +3 (Virtual, erect, 3× magnified).',
        formulaUsed: '\\frac{1}{v} + \\frac{1}{u} = \\frac{1}{f},\\; m = -\\frac{v}{u}',
      },
      {
        id: 'q-mir-2',
        type: 'integer',
        difficulty: 'JEE Main',
        question: 'Two plane mirrors are inclined at an angle of 60° to each other. How many images are formed of an object placed symmetrically between them?',
        numericalAnswer: 5,
        tolerance: 0,
        explanation: '360° / 60° = 6 (even integer). Therefore, number of images n = 6 - 1 = 5.',
        formulaUsed: 'n = \\frac{360^\\circ}{\\theta} - 1',
      },
    ],
    graphConfigs: [
      {
        id: 'mirror-v-vs-u',
        title: 'Spherical Mirror Conjugate Curve: v vs |u|',
        xLabel: 'Object Distance |u|',
        yLabel: 'Image Distance v',
        xUnit: 'cm',
        yUnit: 'cm',
        color: '#22c55e',
        type: 'distribution',
        calc: (p) => {
          const isConvex = Math.round(p.mirrorMode ?? 1) === 2;
          const fSigned = isConvex ? Math.abs(p.focalLength ?? 15) : -Math.abs(p.focalLength ?? 15);
          const pts: { x: number; y: number }[] = [];
          for (let uAbs = 5; uAbs <= 55; uAbs += 1) {
            const u = -uAbs;
            const sol = solveSphericalMirror(u, fSigned, 4);
            if (!sol.atInfinity && Math.abs(sol.v) <= 120) {
              pts.push({ x: uAbs, y: Number(sol.v.toFixed(2)) });
            }
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const mode = Math.round(p.mirrorMode ?? 1);
      const u = p.objectDistance ?? -30;
      const fMag = Math.abs(p.focalLength ?? 15);
      const h0 = p.objectHeight ?? 4;
      if (mode === 0) {
        return [
          { label: 'Image Distance v', symbol: 'v', unit: 'cm', value: Math.abs(u), formatted: `+${Math.abs(u).toFixed(1)} cm`, color: 'text-emerald-400' },
          { label: 'Magnification m', symbol: 'm', unit: '', value: 1, formatted: '+1.00 (Virtual & Erect)', color: 'text-cyan-400' },
          { label: 'Reflected Angle r', symbol: 'r', unit: '°', value: p.incidentAngle ?? 35, formatted: `${(p.incidentAngle ?? 35).toFixed(1)}°`, color: 'text-amber-400' },
          { label: 'Focal Length f', symbol: 'f', unit: 'cm', value: 9999, formatted: '∞ (Zero Power)', color: 'text-purple-400' },
        ];
      }
      if (mode === 3) {
        const inc = solveInclinedMirrors(p.mirrorInclination ?? 60, 3.0, true);
        return [
          { label: 'Total Images Formed', symbol: 'n', unit: '', value: inc.imageCount, formatted: `${inc.imageCount} Virtual Images`, color: 'text-emerald-400' },
          { label: 'Ratio 360°/θ', symbol: '360/θ', unit: '', value: inc.ratio360OverTheta, formatted: inc.ratio360OverTheta.toFixed(2), color: 'text-cyan-400' },
          { label: 'Mirror Angle θ', symbol: 'θ', unit: '°', value: inc.thetaDeg, formatted: `${inc.thetaDeg.toFixed(0)}°`, color: 'text-amber-400' },
          { label: 'Deviation (2 Reflections)', symbol: 'δ', unit: '°', value: 360 - 2 * inc.thetaDeg, formatted: `${(360 - 2 * inc.thetaDeg).toFixed(0)}°`, color: 'text-purple-400' },
        ];
      }
      const fSigned = mode === 1 ? -fMag : +fMag;
      const sol = solveSphericalMirror(u, fSigned, h0);
      return [
        {
          label: 'Image Distance v',
          symbol: 'v',
          unit: 'cm',
          value: sol.atInfinity ? 9999 : sol.v,
          formatted: sol.atInfinity ? '∞ (Parallel)' : `${sol.v > 0 ? '+' : ''}${sol.v.toFixed(2)} cm`,
          color: sol.isReal ? 'text-emerald-400' : 'text-purple-400',
        },
        {
          label: 'Magnification m',
          symbol: 'm',
          unit: '',
          value: sol.atInfinity ? 9999 : sol.magnification,
          formatted: sol.atInfinity ? '∞' : `${sol.magnification > 0 ? '+' : ''}${sol.magnification.toFixed(2)}×`,
          color: 'text-cyan-400',
        },
        {
          label: 'Radius of Curvature R',
          symbol: 'R',
          unit: 'cm',
          value: sol.R,
          formatted: `${sol.R > 0 ? '+' : ''}${sol.R.toFixed(1)} cm`,
          color: 'text-amber-400',
        },
        {
          label: 'Image Height hᵢ',
          symbol: 'h_i',
          unit: 'cm',
          value: sol.atInfinity ? 9999 : sol.imageHeight,
          formatted: sol.atInfinity ? '∞' : `${sol.imageHeight.toFixed(2)} cm`,
          color: 'text-pink-400',
        },
      ];
    },
  },

  // ==========================================================================
  // 2. RAY OPTICS: REFRACTION, GLASS SLAB, PRISM, TIR, OPTICAL FIBRE & MEDIA
  // ==========================================================================
  {
    id: 'ray-optics-refraction-tir',
    chapterId: 'ray-optics',
    category: 'optics',
    topic: 'Refraction, Prism, TIR & Optical Media',
    title: 'Snell Law, Glass Slab, Prism, TIR & Optical Fibre Lab',
    subtitle: 'Lateral shift, Cauchy dispersion, Critical angle, Core-Cladding TIR fibre, Apparent depth & Spherical refraction',
    badge: 'Snell & TIR Master',
    simulationType: 'ray-optics-refraction-tir',
    description:
      'Interactive optical media workbench powered by exact vector Snell law n₁ sin i = n₂ sin r. Switch seamlessly across 7 physical setups: Rectangular Glass Slab lateral displacement, Triangular Prism chromatic dispersion, Total Internal Reflection & Critical Angle, Step-Index Optical Fibre multi-bounce waveguiding, Apparent vs Real Depth, Single Spherical Refracting Surface, and Multi-Medium Stacked Layers.',
    assumptions: [
      'Exact vector Snell law n₁ sin(i) = n₂ sin(r) evaluated at every optical boundary',
      'Homogeneous, isotropic dielectric media (air, water, crown glass, flint glass, diamond)',
      'Cauchy normal dispersion model n(λ) = n_D + B(1/λ² − 1/589²) in Prism mode',
    ],
    cameraPreset: { position: [0, 2.2, 13.5], target: [0, 0, 0] },
    parameters: [
      {
        id: 'refractionMode',
        label: 'Media Mode (0:Slab 1:Prism 2:TIR 3:Fibre 4:Depth 5:Sphere 6:Multi)',
        symbol: 'M',
        unit: '',
        min: 0,
        max: 6,
        step: 1,
        defaultVal: 0,
        description: '0:Glass Slab, 1:Triangular Prism, 2:TIR & Critical Angle, 3:Optical Fibre, 4:Apparent Depth, 5:Spherical Surface, 6:Multi-Medium',
      },
      {
        id: 'incidentAngle',
        label: 'Angle of Incidence / Launch (i)',
        symbol: 'i',
        unit: '°',
        min: 5,
        max: 80,
        step: 1,
        defaultVal: 42,
        description: 'Angle of incidence with respect to interface normal (or fibre launch angle)',
      },
      {
        id: 'n1',
        label: 'Outer / Cladding Refractive Index (n₁)',
        symbol: 'n_1',
        unit: '',
        min: 1.0,
        max: 1.6,
        step: 0.02,
        defaultVal: 1.0,
        description: 'Refractive index of incident medium (or cladding in Optical Fibre mode)',
      },
      {
        id: 'n2',
        label: 'Glass / Core Refractive Index (n₂)',
        symbol: 'n_2',
        unit: '',
        min: 1.2,
        max: 2.42,
        step: 0.02,
        defaultVal: 1.52,
        description: 'Refractive index of slab, prism, denser block, water, or fibre core (2.42 = diamond)',
      },
      {
        id: 'slabThickness',
        label: 'Slab Thickness / Depth / Scale (t)',
        symbol: 't',
        unit: 'cm',
        min: 1.5,
        max: 5.5,
        step: 0.25,
        defaultVal: 3.6,
        description: 'Thickness of glass slab, real water depth, or spherical surface curvature scale',
      },
      {
        id: 'prismAngle',
        label: 'Prism Apex Angle (A)',
        symbol: 'A',
        unit: '°',
        min: 30,
        max: 75,
        step: 5,
        defaultVal: 60,
        description: 'Refracting apex angle A of the triangular optical prism',
      },
    ],
    formulas: [
      {
        name: "Snell's Law of Refraction",
        latex: 'n_1 \\sin i = n_2 \\sin r \\implies \\frac{\\sin i}{\\sin r} = \\frac{n_2}{n_1} = \\frac{v_1}{v_2} = \\frac{\\lambda_1}{\\lambda_2}',
        explanation: 'Invariant across any stack of parallel optical media: n sin θ = constant.',
      },
      {
        name: 'Lateral Displacement Through Glass Slab',
        latex: 'd = \\frac{t \\sin(i - r)}{\\cos r}',
        explanation: 'Perpendicular shift between the emergent ray and the original undeflected ray path.',
      },
      {
        name: 'Critical Angle & Optical Fibre Numerical Aperture',
        latex: '\\sin i_c = \\frac{n_2}{n_1}, \\qquad \\text{NA} = \\sin \\theta_a = \\sqrt{n_{\\text{core}}^2 - n_{\\text{clad}}^2}',
        explanation: 'Total internal reflection occurs strictly when light travels denser → rarer with i > i_c.',
      },
      {
        name: 'Prism Deviation, Apparent Depth & Spherical Interface',
        latex: '\\delta = i + e - A, \\quad d_{\\text{app}} = \\frac{d_{\\text{real}}}{n}, \\quad \\frac{n_2}{v} - \\frac{n_1}{u} = \\frac{n_2 - n_1}{R}',
        explanation: 'Governs prism refraction, normal viewing depth shift, and refraction at curved boundaries.',
      },
    ],
    jeeMain: {
      weightage: 'Essential',
      commonPatterns: [
        'TIR requires BOTH: (1) light traveling from optically denser to rarer medium (n₁ > n₂), AND (2) incidence angle i > i_c = sin⁻¹(n₂/n₁).',
        'In a glass slab surrounded by identical medium on both sides, emergent ray is ALWAYS parallel to incident ray (e = i).',
        'Condition for NO emergence from a prism regardless of incidence angle: A > 2 i_c.',
      ],
      keyShortcuts: [
        'For air-crown glass (n = 1.5), critical angle i_c ≈ 41.8°. For diamond (n = 2.42), i_c ≈ 24.4°.',
        'Normal shift through stacked parallel slabs: Δx = Σ t_k (1 − 1/n_k).',
      ],
      trapAlerts: [
        'Frequency ν NEVER changes during refraction across media; only speed v = c/n and wavelength λ = λ₀/n change.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Critical',
      deepConcepts: [
        'Fermat Principle of Least Time: δ ∫ n(r) ds = 0 yields Snell law and continuous mirage bending in graded-index media.',
        'Grazing emergence condition in prism: minimum incidence angle for emergence i_min = sin⁻¹[n sin(A − i_c)].',
      ],
      multiConceptLinks: [
        'Brewster polarizing angle θ_B = tan⁻¹(n₂/n₁) is always strictly smaller than the critical angle i_c = sin⁻¹(n₂/n₁).',
      ],
      calculusFormulations: [
        'n(y)\\sin\\theta(y) = \\text{const} \\implies \\frac{dy}{dx} = \\cot\\theta(y)',
      ],
      advancedPitfalls: [
        'Apparent depth d_app = d/n holds strictly for paraxial (near-normal) viewing; at oblique angles apparent depth decreases further.',
      ],
    },
    questions: [
      {
        id: 'q-tir-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'An optical fibre has core refractive index n₁ = 1.50 and cladding refractive index n₂ = 1.40. What is its Numerical Aperture (NA)?',
        options: ['0.54', '0.10', '0.93', '0.72'],
        correctAnswer: 0,
        explanation: 'NA = √(n₁² − n₂²) = √(1.50² − 1.40²) = √(2.25 − 1.96) = √0.29 ≈ 0.5385 ≈ 0.54.',
        formulaUsed: '\\text{NA} = \\sqrt{n_1^2 - n_2^2}',
      },
      {
        id: 'q-tir-2',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'A ray of light passes through an equilateral glass prism (A = 60°, n = √2) at minimum deviation. What is the angle of minimum deviation δ_m?',
        options: ['30°', '45°', '60°', '15°'],
        correctAnswer: 0,
        explanation: 'n = sin((A + δ_m)/2) / sin(A/2) ⇒ √2 = sin((60° + δ_m)/2) / sin(30°) ⇒ sin((60° + δ_m)/2) = √2 / 2 = sin(45°) ⇒ 60° + δ_m = 90° ⇒ δ_m = 30°.',
        formulaUsed: 'n = \\frac{\\sin\\left(\\frac{A + \\delta_m}{2}\\right)}{\\sin(A/2)}',
      },
    ],
    graphConfigs: [
      {
        id: 'snell-curve',
        title: 'Snell Law Refraction Curve: r vs i (and TIR Cutoff)',
        xLabel: 'Incidence Angle i',
        yLabel: 'Refraction Angle r',
        xUnit: '°',
        yUnit: '°',
        color: '#38bdf8',
        type: 'distribution',
        calc: (p) => {
          const mode = Math.round(p.refractionMode ?? 0);
          const n1 = p.n1 ?? 1.0;
          const n2 = p.n2 ?? 1.52;
          const pts: { x: number; y: number }[] = [];
          for (let i = 0; i <= 85; i += 2) {
            if (mode === 1) {
              const pr = solvePrism(i, p.prismAngle ?? 60, n2, n1);
              if (!pr.isTIRAtSecondFace) pts.push({ x: i, y: Number(pr.deviationDeg.toFixed(2)) });
            } else {
              const na = mode === 2 ? Math.max(n2, 1.2) : n1;
              const nb = mode === 2 ? Math.min(n1, na - 0.05) : n2;
              const s = (na / nb) * Math.sin((i * Math.PI) / 180);
              if (s <= 1) pts.push({ x: i, y: Number(((Math.asin(s) * 180) / Math.PI).toFixed(2)) });
            }
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const mode = Math.round(p.refractionMode ?? 0);
      const i = p.incidentAngle ?? 42;
      const n1 = p.n1 ?? 1.0;
      const n2 = p.n2 ?? 1.52;
      const t = p.slabThickness ?? 3.6;
      const A = p.prismAngle ?? 60;

      if (mode === 0) {
        const s = solveGlassSlab(i, n1, n2, t);
        return [
          { label: 'Refraction Angle r', symbol: 'r', unit: '°', value: s.angleRDeg, formatted: `${s.angleRDeg.toFixed(2)}°`, color: 'text-cyan-400' },
          { label: 'Lateral Shift d', symbol: 'd', unit: 'cm', value: s.lateralShift, formatted: `${s.lateralShift.toFixed(2)} cm`, color: 'text-rose-400' },
          { label: 'Emergent Angle e', symbol: 'e', unit: '°', value: s.emergentAngleDeg, formatted: `${s.emergentAngleDeg.toFixed(1)}° (= i)`, color: 'text-emerald-400' },
          { label: 'Optical Path n₂L', symbol: 'OPL', unit: 'cm', value: s.opticalPathLength, formatted: `${s.opticalPathLength.toFixed(2)} cm`, color: 'text-amber-400' },
        ];
      }
      if (mode === 1) {
        const pr = solvePrism(i, A, n2, n1);
        return [
          { label: 'Total Deviation δ', symbol: 'δ', unit: '°', value: pr.deviationDeg, formatted: `${pr.deviationDeg.toFixed(2)}°`, color: 'text-emerald-400' },
          { label: 'Min Deviation δ_min', symbol: 'δ_m', unit: '°', value: pr.minDeviationDeg, formatted: `${pr.minDeviationDeg.toFixed(2)}°`, color: 'text-cyan-400' },
          { label: 'Emergent Angle e', symbol: 'e', unit: '°', value: pr.emergentDeg, formatted: pr.isTIRAtSecondFace ? 'TIR!' : `${pr.emergentDeg.toFixed(2)}°`, color: pr.isTIRAtSecondFace ? 'text-rose-400' : 'text-amber-400' },
          { label: 'Internal r₁ / r₂', symbol: 'r₁,r₂', unit: '°', value: pr.r1Deg, formatted: `${pr.r1Deg.toFixed(1)}° / ${pr.r2Deg.toFixed(1)}°`, color: 'text-purple-400' },
        ];
      }
      if (mode === 2) {
        const nD = Math.max(n2, 1.2);
        const nR = Math.min(n1, nD - 0.05);
        const ic = (Math.asin(nR / nD) * 180) / Math.PI;
        const isTir = i > ic;
        const sinR = (nD / nR) * Math.sin((i * Math.PI) / 180);
        const rDeg = isTir ? i : (Math.asin(Math.min(1, sinR)) * 180) / Math.PI;
        return [
          { label: 'Critical Angle i_c', symbol: 'i_c', unit: '°', value: ic, formatted: `${ic.toFixed(2)}°`, color: 'text-amber-400' },
          { label: 'Regime', symbol: 'TIR', unit: '', value: isTir ? 1 : 0, formatted: isTir ? 'TOTAL INTERNAL REFLECTION' : 'Refracting to Rarer Medium', color: isTir ? 'text-rose-400' : 'text-emerald-400' },
          { label: isTir ? 'Reflected Angle' : 'Refracted Angle r', symbol: 'r', unit: '°', value: rDeg, formatted: `${rDeg.toFixed(2)}°`, color: 'text-cyan-400' },
          { label: 'Index Ratio n₁/n₂', symbol: 'n₁/n₂', unit: '', value: nD / nR, formatted: (nD / nR).toFixed(2), color: 'text-purple-400' },
        ];
      }
      if (mode === 3) {
        const nCore = Math.max(1.38, n2);
        const nClad = Math.max(1.05, Math.min(nCore - 0.06, n1 > 1.05 ? n1 : nCore - 0.14));
        const fib = solveOpticalFibre(i, nCore, nClad);
        return [
          { label: 'Numerical Aperture', symbol: 'NA', unit: '', value: fib.numericalAperture, formatted: fib.numericalAperture.toFixed(3), color: 'text-cyan-400' },
          { label: 'Acceptance Angle θ_a', symbol: 'θ_a', unit: '°', value: fib.acceptanceAngleDeg, formatted: `${fib.acceptanceAngleDeg.toFixed(2)}°`, color: 'text-emerald-400' },
          { label: 'Core-Clad Critical i_c', symbol: 'i_c', unit: '°', value: fib.criticalAngleDeg, formatted: `${fib.criticalAngleDeg.toFixed(2)}°`, color: 'text-amber-400' },
          { label: 'Guided TIR Bounces', symbol: 'N', unit: '', value: fib.bounceCount, formatted: fib.isGuidedByTIR ? `${fib.bounceCount} bounces (Guided)` : 'Cladding Loss!', color: fib.isGuidedByTIR ? 'text-emerald-400' : 'text-rose-400' },
        ];
      }
      if (mode === 4) {
        const dep = solveApparentDepth(t, n2, n1);
        return [
          { label: 'Real Depth d', symbol: 'd', unit: 'm', value: dep.realDepth, formatted: `${dep.realDepth.toFixed(2)} m`, color: 'text-amber-400' },
          { label: 'Apparent Depth d′', symbol: "d'", unit: 'm', value: dep.apparentDepth, formatted: `${dep.apparentDepth.toFixed(2)} m`, color: 'text-purple-400' },
          { label: 'Normal Shift Δd', symbol: 'Δd', unit: 'm', value: dep.normalShift, formatted: `${dep.normalShift.toFixed(2)} m`, color: 'text-emerald-400' },
          { label: 'Refractive Index n', symbol: 'n', unit: '', value: n2, formatted: n2.toFixed(2), color: 'text-cyan-400' },
        ];
      }
      if (mode === 5) {
        const Rcm = Math.max(8, Math.min(35, t * 5));
        const uCm = -Math.max(10, Math.min(60, i * 0.75 + 8));
        const sph = solveSphericalRefraction(uCm, n1, n2, Rcm);
        return [
          { label: 'Image Distance v', symbol: 'v', unit: 'cm', value: sph.v, formatted: sph.atInfinity ? '∞' : `${sph.v.toFixed(2)} cm`, color: 'text-emerald-400' },
          { label: 'Magnification m', symbol: 'm', unit: '', value: sph.magnification, formatted: sph.atInfinity ? '∞' : `${sph.magnification.toFixed(2)}×`, color: 'text-cyan-400' },
          { label: 'Surface Power P', symbol: 'P', unit: 'D', value: sph.powerDiopters, formatted: `${sph.powerDiopters.toFixed(2)} D`, color: 'text-amber-400' },
          { label: 'Curvature Radius R', symbol: 'R', unit: 'cm', value: Rcm, formatted: `+${Rcm.toFixed(0)} cm`, color: 'text-pink-400' },
        ];
      }
      const n3 = Math.max(1.15, Math.min(2.2, n2 + 0.25));
      const mm = solveMultiMedium(i, n1, n2, n3);
      return [
        { label: 'Snell Invariant n·sinθ', symbol: 'n sinθ', unit: '', value: mm.snellInvariant, formatted: mm.snellInvariant.toFixed(4), color: 'text-amber-400' },
        { label: 'Layer 2 Angle θ₂', symbol: 'θ₂', unit: '°', value: mm.theta2Deg, formatted: `${mm.theta2Deg.toFixed(2)}°`, color: 'text-cyan-400' },
        { label: 'Layer 3 Angle θ₃', symbol: 'θ₃', unit: '°', value: mm.theta3Deg, formatted: `${mm.theta3Deg.toFixed(2)}°`, color: 'text-purple-400' },
        { label: 'Emergent Angle θ_out', symbol: 'θ_out', unit: '°', value: mm.theta1Deg, formatted: `${mm.theta1Deg.toFixed(2)}° (= θ₁)`, color: 'text-emerald-400' },
      ];
    },
  },

  // ==========================================================================
  // 3. RAY OPTICS: OPTICAL INSTRUMENTS (COMPOUND MICROSCOPE & TELESCOPE)
  // ==========================================================================
  {
    id: 'ray-optics-instruments',
    chapterId: 'ray-optics',
    category: 'optics',
    topic: 'Optical Instruments',
    title: 'Compound Microscope & Astronomical Telescope Lab',
    subtitle: 'Cutaway 3D objective-eyepiece ray bundles, intermediate real image, angular magnification M & tube length L',
    badge: 'Optical Instruments',
    simulationType: 'ray-optics-instruments',
    description:
      'Inspect the internal cutaway optics of a Compound Microscope and a Refracting Astronomical Telescope. Trace rays through the objective lens to the inverted real intermediate image and then through the eyepiece lens to form the highly magnified virtual final image at either the Near Point (D = 25 cm) or Infinity (Normal Adjustment).',
    assumptions: [
      'Coaxial thin convex objective and eyepiece lenses with distinct vision D = 25 cm',
      'Compound Microscope: short focal length objective (f_o < f_e), object placed just beyond F_o',
      'Astronomical Telescope: large aperture & long focal length objective (f_o >> f_e) for bright light-gathering and high angular magnification',
    ],
    cameraPreset: { position: [0, 3.2, 13.8], target: [0, 0, 0] },
    parameters: [
      {
        id: 'instrumentMode',
        label: 'Instrument (0: Compound Microscope, 1: Astronomical Telescope)',
        symbol: 'I',
        unit: '',
        min: 0,
        max: 1,
        step: 1,
        defaultVal: 0,
        description: 'Switch between Compound Microscope (0) and Refracting Astronomical Telescope (1)',
      },
      {
        id: 'fo',
        label: 'Objective Focal Length Scale (f_o)',
        symbol: 'f_o',
        unit: 'cm',
        min: 1.0,
        max: 5.0,
        step: 0.2,
        defaultVal: 2.0,
        description: 'Objective focal length (1–5 cm for microscope; scaled ×18 to 18–90 cm for telescope)',
      },
      {
        id: 'fe',
        label: 'Eyepiece Focal Length (f_e)',
        symbol: 'f_e',
        unit: 'cm',
        min: 2.0,
        max: 10.0,
        step: 0.5,
        defaultVal: 5.0,
        description: 'Focal length of eyepiece lens (shorter f_e increases angular magnification)',
      },
      {
        id: 'uo',
        label: 'Specimen Distance (|u_o|)',
        symbol: 'u_o',
        unit: 'cm',
        min: 1.4,
        max: 7.0,
        step: 0.1,
        defaultVal: 2.5,
        description: 'Distance of microscopic specimen outside objective focus (Microscope mode)',
      },
      {
        id: 'nearPointMode',
        label: 'Adjustment (0: Normal / ∞, 1: Near Point D = 25 cm)',
        symbol: 'Adj',
        unit: '',
        min: 0,
        max: 1,
        step: 1,
        defaultVal: 0,
        description: '0 = Relaxed eye normal adjustment (final image at ∞), 1 = Maximum magnification at D = 25 cm',
      },
    ],
    formulas: [
      {
        name: 'Compound Microscope Magnifying Power',
        latex: 'M_D = \\frac{v_o}{u_o}\\left(1 + \\frac{D}{f_e}\\right), \\qquad M_\\infty = \\frac{v_o}{u_o}\\frac{D}{f_e} \\approx -\\frac{L}{f_o}\\frac{D}{f_e}',
        explanation: 'Product of linear magnification of objective and angular magnification of eyepiece.',
      },
      {
        name: 'Astronomical Telescope Magnifying Power',
        latex: 'M_\\infty = -\\frac{f_o}{f_e} \\;(L = f_o + f_e), \\qquad M_D = -\\frac{f_o}{f_e}\\left(1 + \\frac{f_e}{D}\\right)',
        explanation: 'Ratio of angle subtended by final image at eye to angle subtended by distant object.',
      },
      {
        name: 'Microscope Tube Length',
        latex: 'L = v_o + u_e = v_o + \\frac{f_e D}{f_e + D} \\;(\\text{at } D)',
        explanation: 'Physical optical separation between objective lens and eyepiece lens.',
      },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'For high magnification in a compound microscope, BOTH f_o and f_e should be small (with f_o < f_e).',
        'For high magnification in an astronomical telescope, f_o should be LARGE and f_e should be SMALL.',
        'In normal adjustment of a telescope, tube length is strictly L = f_o + f_e and magnification is |M| = f_o / f_e.',
      ],
      keyShortcuts: [
        'Given L and |M| for a telescope in normal adjustment: f_o = L·M/(M+1) and f_e = L/(M+1).',
      ],
      trapAlerts: [
        'Do not confuse tube length L (distance between lenses v_o + u_e) with optical tube length (distance between F_o and F_e).',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Resolving Power of Microscope: RP = 2 n sin θ / (1.22 λ); oil immersion increases n and numerical aperture.',
        'Resolving Power of Telescope: RP = D_aperture / (1.22 λ) — why astronomical telescopes need large objective diameters.',
      ],
      multiConceptLinks: [
        'Rayleigh diffraction limit connects objective aperture diameter directly to angular resolution.',
      ],
      calculusFormulations: [
        '\\theta_{\\min} = \\frac{1.22\\,\\lambda}{D_{\\text{obj}}}',
      ],
      advancedPitfalls: [
        'Final image in both standard compound microscope and astronomical refracting telescope is INVERTED relative to the original object.',
      ],
    },
    questions: [
      {
        id: 'q-inst-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'An astronomical refracting telescope in normal adjustment has a tube length of 105 cm and angular magnification of 20. The focal lengths of objective and eyepiece are:',
        options: ['f_o = 100 cm, f_e = 5 cm', 'f_o = 80 cm, f_e = 25 cm', 'f_o = 95 cm, f_e = 10 cm', 'f_o = 105 cm, f_e = 5.25 cm'],
        correctAnswer: 0,
        explanation: 'f_o + f_e = 105 and f_o / f_e = 20 ⇒ 21 f_e = 105 ⇒ f_e = 5 cm and f_o = 100 cm.',
        formulaUsed: 'L = f_o + f_e,\\; |M| = \\frac{f_o}{f_e}',
      },
    ],
    graphConfigs: [
      {
        id: 'inst-mag-vs-fe',
        title: 'Angular Magnification |M| vs Eyepiece Focal Length f_e',
        xLabel: 'Eyepiece f_e',
        yLabel: 'Magnification |M|',
        xUnit: 'cm',
        yUnit: '×',
        color: '#a855f7',
        type: 'distribution',
        calc: (p) => {
          const mode = Math.round(p.instrumentMode ?? 0);
          const fo = p.fo ?? 2.0;
          const uo = p.uo ?? 2.5;
          const np = Math.round(p.nearPointMode ?? 0) === 1;
          const pts: { x: number; y: number }[] = [];
          for (let fe = 2; fe <= 10; fe += 0.4) {
            const val =
              mode === 0
                ? Math.abs(np ? solveCompoundMicroscope(fo, fe, uo).totalMagNear : solveCompoundMicroscope(fo, fe, uo).totalMagNormal)
                : Math.abs(solveAstronomicalTelescope(fo * 18, fe, np).activeMag);
            pts.push({ x: Number(fe.toFixed(1)), y: Number(val.toFixed(2)) });
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const mode = Math.round(p.instrumentMode ?? 0);
      const fo = p.fo ?? 2.0;
      const fe = p.fe ?? 5.0;
      const uo = p.uo ?? 2.5;
      const np = Math.round(p.nearPointMode ?? 0) === 1;
      if (mode === 0) {
        const mic = solveCompoundMicroscope(fo, fe, uo, 25);
        return [
          { label: 'Total Magnification M_D', symbol: 'M_D', unit: '×', value: mic.totalMagNear, formatted: `${mic.totalMagNear.toFixed(1)}×`, color: 'text-purple-400' },
          { label: 'Normal Mag M_∞', symbol: 'M_∞', unit: '×', value: mic.totalMagNormal, formatted: `${mic.totalMagNormal.toFixed(1)}×`, color: 'text-cyan-400' },
          { label: 'Objective Image v_o', symbol: 'v_o', unit: 'cm', value: mic.voCm, formatted: `+${mic.voCm.toFixed(2)} cm`, color: 'text-amber-400' },
          { label: 'Tube Length L', symbol: 'L', unit: 'cm', value: mic.tubeLengthCm, formatted: `${mic.tubeLengthCm.toFixed(2)} cm`, color: 'text-emerald-400' },
        ];
      }
      const foTele = Math.max(20, fo * 18);
      const tele = solveAstronomicalTelescope(foTele, fe, np, 25);
      return [
        { label: 'Active Magnification M', symbol: 'M', unit: '×', value: tele.activeMag, formatted: `${tele.activeMag.toFixed(1)}×`, color: 'text-emerald-400' },
        { label: 'Tube Length L', symbol: 'L', unit: 'cm', value: tele.activeTubeLengthCm, formatted: `${tele.activeTubeLengthCm.toFixed(1)} cm`, color: 'text-cyan-400' },
        { label: 'Objective f_o', symbol: 'f_o', unit: 'cm', value: foTele, formatted: `${foTele.toFixed(0)} cm`, color: 'text-amber-400' },
        { label: 'Eyepiece f_e', symbol: 'f_e', unit: 'cm', value: fe, formatted: `${fe.toFixed(1)} cm`, color: 'text-purple-400' },
      ];
    },
  },

  // ==========================================================================
  // 4. RAY OPTICS: HUMAN EYE OPTICS & VISION DEFECT CORRECTION LAB
  // ==========================================================================
  {
    id: 'ray-optics-human-eye',
    chapterId: 'ray-optics',
    category: 'optics',
    topic: 'Human Eye & Vision Correction',
    title: 'Human Eye Model: Myopia, Hypermetropia & Presbyopia',
    subtitle: 'Cutaway 3D eyeball, crystalline lens accommodation, retina focus shift & corrective concave/convex/bifocal power',
    badge: 'Human Eye Optics',
    simulationType: 'ray-optics-human-eye',
    description:
      'Examine a 3D anatomical cutaway of the Human Eye showing the cornea, iris, dynamically accommodating crystalline lens, vitreous chamber, retina, and optic nerve. Compare Normal Vision against Myopia (focus in front of retina, corrected by a negative-power concave lens), Hypermetropia (focus behind retina, corrected by a positive-power convex lens), and Presbyopia (loss of ciliary accommodation, corrected by a bifocal lens).',
    assumptions: [
      'Schematic adult human eye axial optical distance ≈ 2.5 cm (base relaxed power ≈ 40 D)',
      'Standard near point of distinct vision D = 25 cm; normal far point at infinity (∞)',
      'Corrective spectacle lens power P = 100 / f(cm) in Dioptres (D)',
    ],
    cameraPreset: { position: [0.5, 2.0, 12.2], target: [0.6, 0, 0] },
    parameters: [
      {
        id: 'eyeMode',
        label: 'Eye Condition (0:Normal, 1:Myopia, 2:Hypermetropia, 3:Presbyopia)',
        symbol: 'Mode',
        unit: '',
        min: 0,
        max: 3,
        step: 1,
        defaultVal: 1,
        description: '0 = Normal Eye, 1 = Myopia (Nearsighted), 2 = Hypermetropia (Farsighted), 3 = Presbyopia',
      },
      {
        id: 'objectDistance',
        label: 'Object Viewing Distance (u)',
        symbol: 'u',
        unit: 'cm',
        min: 20,
        max: 400,
        step: 5,
        defaultVal: 150,
        description: 'Distance of observed object from eye (25 cm reading vs distant viewing)',
      },
      {
        id: 'defectSeverity',
        label: 'Refractive Error Magnitude (|ΔP|)',
        symbol: 'ΔP',
        unit: 'D',
        min: 0.5,
        max: 4.0,
        step: 0.25,
        defaultVal: 2.0,
        description: 'Severity of optical defect in Dioptres (determines required prescription strength)',
      },
      {
        id: 'correctionEnabled',
        label: 'Corrective Spectacle Lens (0: Off, 1: On)',
        symbol: 'Rx',
        unit: '',
        min: 0,
        max: 1,
        step: 1,
        defaultVal: 1,
        description: 'Toggle corrective spectacle lens in front of cornea to see focus shift onto the retina',
      },
    ],
    formulas: [
      {
        name: 'Myopia Correction (Concave Lens)',
        latex: 'f = -d_{\\text{far}}, \\qquad P = -\\frac{1}{d_{\\text{far}}(\\text{m})} \\;(\\text{negative D})',
        explanation: 'Diverging concave lens creates a virtual image of distant objects at the myopic eye far point.',
      },
      {
        name: 'Hypermetropia Correction (Convex Lens)',
        latex: '\\frac{1}{f} = \\frac{1}{D} - \\frac{1}{d_{\\text{near}}}, \\qquad P = \\frac{100}{f(\\text{cm})} > 0',
        explanation: 'Converging convex lens forms a virtual image of an object at 25 cm out at the receded near point.',
      },
      {
        name: 'Power of Accommodation',
        latex: 'P_{\\text{accomm}} = P_{\\max} - P_{\\min} \\approx 4\\text{ D} \\;(\\text{young normal eye})',
        explanation: 'Ciliary muscles adjust crystalline lens curvature; loss of elasticity with age causes Presbyopia.',
      },
    ],
    jeeMain: {
      weightage: 'Medium',
      commonPatterns: [
        'Myopia: distant image forms BEFORE retina → corrected by Concave lens (P < 0).',
        'Hypermetropia: near image forms BEHIND retina → corrected by Convex lens (P > 0).',
        'Presbyopia: reduced accommodation power → corrected by Bifocal / Progressive lenses (upper concave, lower convex).',
      ],
      keyShortcuts: [
        'If a myopic person cannot see clearly beyond x meters, required spectacle power is simply P = -1/x Dioptres.',
      ],
      trapAlerts: [
        'Always convert focal length to METERS before computing lens power P = 1/f (Dioptres).',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Vertex distance effect: shifting a high-power spectacle lens by Δd from the cornea alters its effective power at the corneal plane.',
      ],
      multiConceptLinks: [
        'Equivalent power of two lenses in contact/near-contact: P_total = P_eye + P_lens.',
      ],
      calculusFormulations: [
        'P_{\\text{eff}} = \\frac{P}{1 - d_{\\text{vertex}} P}',
      ],
      advancedPitfalls: [
        'Do not confuse Astigmatism (cylindrical lens for unequal corneal curvature) with Presbyopia (loss of ciliary accommodation).',
      ],
    },
    questions: [
      {
        id: 'q-eye-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'The far point of a myopic person is 80 cm in front of the eye. What is the nature and power of the lens required to correct the defect?',
        options: ['Concave lens, P = -1.25 D', 'Convex lens, P = +1.25 D', 'Concave lens, P = -0.80 D', 'Convex lens, P = +0.80 D'],
        correctAnswer: 0,
        explanation: 'To see objects at u = -∞ clearly, image must form at v = -80 cm = -0.8 m. 1/f = 1/(-0.8) - 0 = -1.25 D (Concave lens).',
        formulaUsed: 'P = \\frac{1}{f} = -\\frac{1}{d_{\\text{far}}}',
      },
    ],
    graphConfigs: [
      {
        id: 'eye-focus-curve',
        title: 'Prescription Lens Focal Length |f| vs Refractive Error |ΔP|',
        xLabel: 'Defect Power |ΔP|',
        yLabel: 'Focal Length |f|',
        xUnit: 'D',
        yUnit: 'cm',
        color: '#22c55e',
        type: 'distribution',
        calc: () => {
          const pts: { x: number; y: number }[] = [];
          for (let d = 0.5; d <= 4.0; d += 0.25) {
            pts.push({ x: d, y: Number((100 / d).toFixed(1)) });
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const mode = Math.round(p.eyeMode ?? 1);
      const u = p.objectDistance ?? 150;
      const sev = p.defectSeverity ?? 2.0;
      const on = Math.round(p.correctionEnabled ?? 1) === 1;
      const eye = solveHumanEye(mode, u, sev, on);
      return [
        { label: 'Corrective Power P', symbol: 'P', unit: 'D', value: eye.correctivePowerDiopters, formatted: `${eye.correctivePowerDiopters > 0 ? '+' : ''}${eye.correctivePowerDiopters.toFixed(2)} D`, color: 'text-purple-400' },
        { label: 'Retina Focus Error', symbol: 'Δx', unit: 'mm', value: eye.focusErrorMm, formatted: Math.abs(eye.focusErrorMm) < 0.35 ? '0.0 mm (Sharp!)' : `${eye.focusErrorMm > 0 ? '+' : ''}${eye.focusErrorMm.toFixed(2)} mm`, color: Math.abs(eye.focusErrorMm) < 0.35 ? 'text-emerald-400' : 'text-rose-400' },
        { label: 'Corrective Lens', symbol: 'Rx', unit: '', value: mode, formatted: eye.lensKind, color: 'text-cyan-400' },
        { label: 'Accommodation Effort', symbol: 'Acc', unit: '%', value: eye.crystallineCurvature * 100, formatted: `${(eye.crystallineCurvature * 100).toFixed(0)} %`, color: 'text-amber-400' },
      ];
    },
  },

  // ==========================================================================
  // 5. WAVE OPTICS: HUYGENS' PRINCIPLE & WAVEFRONT CONSTRUCTION LAB
  // ==========================================================================
  {
    id: 'wave-optics-huygens',
    chapterId: 'wave-optics',
    category: 'optics',
    topic: "Huygens' Principle & Wavefronts",
    title: "Huygens' Principle: Wavefronts, Reflection & Refraction",
    subtitle: '3D Plane & Spherical wavefronts, expanding secondary wavelets, tangent envelopes & wave derivation of Snell law',
    badge: 'Wavefront Optics',
    simulationType: 'wave-optics-huygens',
    description:
      "Visualize Huygens' Principle in 3D: every point on a primary wavefront acts as a source of secondary spherical wavelets spreading forward at the wave speed v = c/n, and their common forward tangent envelope forms the new wavefront. Switch between Plane Wavefront, Spherical Wavefront, Reflection (∠i = ∠r), and Refraction (sin i / sin r = v₁ / v₂ = n₂ / n₁).",
    assumptions: [
      'Wavefront is a locus of all points vibrating in the exact same phase',
      'Rays are always locally perpendicular (normal) to wavefronts in isotropic media',
      'Wave frequency ν stays invariant across a refracting boundary while v and λ scale by 1/n',
    ],
    cameraPreset: { position: [0, 3.2, 13.5], target: [0, 0, 0] },
    parameters: [
      {
        id: 'huygensMode',
        label: 'Huygens Mode (0:Plane, 1:Spherical, 2:Reflection, 3:Refraction)',
        symbol: 'M',
        unit: '',
        min: 0,
        max: 3,
        step: 1,
        defaultVal: 0,
        description: '0: Plane Wavefront & Wavelets, 1: Spherical Wavefront, 2: Reflection, 3: Refraction via Huygens',
      },
      {
        id: 'incidentAngle',
        label: 'Wavefront Incidence Angle (i)',
        symbol: 'i',
        unit: '°',
        min: 10,
        max: 70,
        step: 2,
        defaultVal: 36,
        description: 'Angle between incident wavefront and boundary (equals angle between ray and normal)',
      },
      {
        id: 'n1',
        label: 'Medium 1 Refractive Index (n₁)',
        symbol: 'n_1',
        unit: '',
        min: 1.0,
        max: 1.5,
        step: 0.05,
        defaultVal: 1.0,
        description: 'Refractive index of incident medium (wave speed v₁ = c / n₁)',
      },
      {
        id: 'n2',
        label: 'Medium 2 Refractive Index (n₂)',
        symbol: 'n_2',
        unit: '',
        min: 1.1,
        max: 2.2,
        step: 0.05,
        defaultVal: 1.5,
        description: 'Refractive index of refracting medium (wave speed v₂ = c / n₂)',
      },
      {
        id: 'wavelength',
        label: 'Monochromatic Wavelength (λ)',
        symbol: '\\lambda',
        unit: 'nm',
        min: 400,
        max: 700,
        step: 10,
        defaultVal: 520,
        description: 'Wavelength of light wave (determines physical spectral color)',
      },
    ],
    formulas: [
      {
        name: "Huygens' Derivation of Snell's Law",
        latex: '\\frac{\\sin i}{\\sin r} = \\frac{BC / AC}{AE / AC} = \\frac{v_1 \\Delta t}{v_2 \\Delta t} = \\frac{v_1}{v_2} = \\frac{n_2}{n_1}',
        explanation: 'Wavefront bends toward the normal when slowing down in a denser medium (v₂ < v₁).',
      },
      {
        name: 'Wavelength Contraction in Optical Medium',
        latex: '\\frac{\\lambda_2}{\\lambda_1} = \\frac{v_2}{v_1} = \\frac{n_1}{n_2}, \\qquad \\nu_2 = \\nu_1',
        explanation: 'Adjacent wavefronts compress closer together inside a denser medium while frequency remains constant.',
      },
      {
        name: 'Spherical vs Cylindrical vs Plane Wavefront Intensity',
        latex: 'I_{\\text{spherical}} \\propto \\frac{1}{r^2}, \\quad I_{\\text{cylindrical}} \\propto \\frac{1}{r}, \\quad I_{\\text{plane}} = \\text{const}',
        explanation: 'Energy conservation across expanding wavefront surface area.',
      },
    ],
    jeeMain: {
      weightage: 'High',
      commonPatterns: [
        'Huygens wave theory correctly predicted light travels SLOWER in optically denser media (v = c/n), disproving Newton corpuscular prediction.',
        'Point source → Spherical wavefront; Linear slit source → Cylindrical wavefront; Distant source → Plane wavefront.',
      ],
      keyShortcuts: [
        'When a plane wavefront passes through a thin convex lens, it converts into a converging spherical wavefront centered at Focus F.',
      ],
      trapAlerts: [
        'The backward secondary wavelet has zero amplitude due to Fresnel-Kirchhoff obliquity factor (1 + cos θ)/2 = 0 at θ = 180°.',
      ],
    },
    jeeAdvanced: {
      weightage: 'Medium',
      deepConcepts: [
        'Kirchhoff obliquity factor K(θ) = (1 + cos θ)/2 rigorously explains why secondary wavelets propagate only forward.',
      ],
      multiConceptLinks: [
        'Optical path length equivalence: every ray connecting two consecutive wavefronts takes identical travel time Δt = ∫ (n/c) ds.',
      ],
      calculusFormulations: [
        '\\nabla S = n\\,\\hat{k}, \\quad |\\nabla S|^2 = n^2 \\;(\\text{Eikonal Equation})',
      ],
      advancedPitfalls: [
        'In anisotropic birefringent crystals (e.g. calcite), extraordinary rays are NOT perpendicular to their wavefronts.',
      ],
    },
    questions: [
      {
        id: 'q-huy-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'Monochromatic light of wavelength 600 nm in air enters glass of refractive index 1.5. What are its wavelength and speed inside the glass?',
        options: ['λ = 400 nm, v = 2.0 × 10⁸ m/s', 'λ = 900 nm, v = 2.0 × 10⁸ m/s', 'λ = 400 nm, v = 3.0 × 10⁸ m/s', 'λ = 600 nm, v = 2.0 × 10⁸ m/s'],
        correctAnswer: 0,
        explanation: 'v = c / n = 3×10⁸ / 1.5 = 2.0×10⁸ m/s; λ₂ = λ₁ / n = 600 / 1.5 = 400 nm.',
        formulaUsed: '\\lambda_2 = \\frac{\\lambda_1}{n},\\; v = \\frac{c}{n}',
      },
    ],
    graphConfigs: [
      {
        id: 'huygens-snell',
        title: 'Huygens Refraction Angle r vs Wavefront Incidence i',
        xLabel: 'Incidence Angle i',
        yLabel: 'Refraction Angle r',
        xUnit: '°',
        yUnit: '°',
        color: '#22c55e',
        type: 'distribution',
        calc: (p) => {
          const n1 = p.n1 ?? 1.0;
          const n2 = p.n2 ?? 1.5;
          const pts: { x: number; y: number }[] = [];
          for (let i = 0; i <= 75; i += 3) {
            const h = solveHuygensRefraction(i, n1, n2);
            if (!h.isTIR) pts.push({ x: i, y: Number(h.angleRDeg.toFixed(2)) });
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const h = solveHuygensRefraction(p.incidentAngle ?? 36, p.n1 ?? 1.0, p.n2 ?? 1.5);
      const wl = p.wavelength ?? 520;
      return [
        { label: 'Refracted Angle r', symbol: 'r', unit: '°', value: h.angleRDeg, formatted: `${h.angleRDeg.toFixed(2)}°`, color: 'text-emerald-400' },
        { label: 'Speed Ratio v₂/v₁', symbol: 'v₂/v₁', unit: '', value: h.velocityRatio, formatted: h.velocityRatio.toFixed(3), color: 'text-cyan-400' },
        { label: 'Wavelength in Med 2', symbol: 'λ₂', unit: 'nm', value: wl * h.wavelengthRatio, formatted: `${(wl * h.wavelengthRatio).toFixed(1)} nm`, color: 'text-amber-400' },
        { label: 'Wave Speed v₂', symbol: 'v₂', unit: '×10⁸ m/s', value: 3 * h.v2OverC, formatted: `${(3 * h.v2OverC).toFixed(2)} × 10⁸ m/s`, color: 'text-purple-400' },
      ];
    },
  },

  // ==========================================================================
  // 6. WAVE OPTICS: SINGLE-SLIT FRAUNHOFER & CIRCULAR APERTURE DIFFRACTION
  // ==========================================================================
  {
    id: 'wave-optics-diffraction',
    chapterId: 'wave-optics',
    category: 'optics',
    topic: 'Fraunhofer Diffraction & Airy Disk',
    title: 'Single-Slit & Circular Aperture Diffraction Lab',
    subtitle: 'Exact GLSL Fraunhofer screen I(θ) = I₀(sin α / α)², minima a sin θ = nλ, narrow vs wide slit & Airy disk 1.22 λ/D',
    badge: 'GLSL Wave Diffraction',
    simulationType: 'wave-optics-diffraction',
    description:
      'Observe real-time GPU-evaluated Fraunhofer diffraction on an optical bench. Adjust slit width a, monochromatic wavelength λ, and screen distance D to see the central maximum widen inversely with slit width (W₀ = 2λD/a). Toggle split Narrow-vs-Wide Slit Comparison mode or Circular Aperture mode to inspect the Airy Disk and Rayleigh Resolution Criterion (sin θ₁ = 1.22 λ/D).',
    assumptions: [
      'Fraunhofer (far-field) diffraction condition: Fresnel number a² / (λD) << 1',
      'Coherent monochromatic plane wavefront illuminating the slit or circular aperture',
      'Exact irradiance evaluated per pixel via custom GLSL shader: sinc²(α) and [2 J₁(x)/x]²',
    ],
    cameraPreset: { position: [-1.5, 4.2, 13.8], target: [0.5, 0.2, 0] },
    parameters: [
      {
        id: 'diffractionMode',
        label: 'Mode (0:Single Slit, 1:Narrow vs Wide Split, 2:Circular Airy Disk)',
        symbol: 'M',
        unit: '',
        min: 0,
        max: 2,
        step: 1,
        defaultVal: 0,
        description: '0 = Single-Slit Fraunhofer, 1 = Top (a) vs Bottom (2.5a) Split Comparison, 2 = Circular Aperture Airy Disk',
      },
      {
        id: 'slitWidth',
        label: 'Slit Width / Aperture Diameter (a)',
        symbol: 'a',
        unit: 'mm',
        min: 0.08,
        max: 0.80,
        step: 0.02,
        defaultVal: 0.25,
        description: 'Narrower slits produce wider central diffraction maxima (inverse proportionality)',
      },
      {
        id: 'wavelength',
        label: 'Laser Wavelength (λ)',
        symbol: '\\lambda',
        unit: 'nm',
        min: 400,
        max: 700,
        step: 10,
        defaultVal: 550,
        description: 'Wavelength of monochromatic laser (Violet 400 nm to Red 700 nm)',
      },
      {
        id: 'screenDistance',
        label: 'Screen Distance (D)',
        symbol: 'D',
        unit: 'm',
        min: 0.5,
        max: 2.5,
        step: 0.1,
        defaultVal: 1.5,
        description: 'Distance from diffraction aperture plate to observation screen',
      },
    ],
    formulas: [
      {
        name: 'Single-Slit Diffraction Minima Condition',
        latex: 'a \\sin \\theta = n \\lambda \\quad (n = \\pm 1, \\pm 2, \\pm 3, \\dots)',
        explanation: 'Destructive diffraction minima occur when slit halves cancel pairwise in phase.',
      },
      {
        name: 'Fraunhofer Diffraction Intensity Distribution',
        latex: 'I(\\theta) = I_0 \\left(\\frac{\\sin \\alpha}{\\alpha}\\right)^2, \\qquad \\alpha = \\frac{\\pi a \\sin \\theta}{\\lambda}',
        explanation: 'Central maximum contains ~85% of total intensity; 1st secondary max is only ~4.7% of I₀.',
      },
      {
        name: 'Linear & Angular Width of Central Maximum',
        latex: 'W_0 = \\frac{2 \\lambda D}{a}, \\qquad 2\\theta_1 = \\frac{2\\lambda}{a}',
        explanation: 'Central bright maximum is TWICE as wide as every secondary maximum.',
      },
      {
        name: 'Circular Aperture Airy Disk & Rayleigh Criterion',
        latex: 'I(\\theta) = I_0 \\left[\\frac{2 J_1(x)}{x}\\right]^2, \\qquad \\theta_R = \\frac{1.22\\,\\lambda}{D_{\\text{ap}}}',
        explanation: 'First dark ring occurs at x = 3.8317 (3.8317/π ≈ 1.22), defining telescope & microscope resolution.',
      },
    ],
    jeeMain: {
      weightage: 'Essential',
      commonPatterns: [
        'In single-slit diffraction, a sin θ = nλ gives MINIMA (opposite of YDSE where d sin θ = nλ gives MAXIMA!).',
        'Central maximum width W₀ = 2λD/a is strictly DOUBLE the width of secondary maxima (λD/a).',
        'Decreasing slit width a INCREASES the diffraction spread (central max gets wider and dimmer).',
      ],
      keyShortcuts: [
        'Secondary maxima intensity ratios: I₀ : I₁ : I₂ ≈ 1 : 1/22 : 1/61 (≈ 100% : 4.7% : 1.6%).',
        'Fresnel distance Z_F = a² / λ marks transition from ray optics to wave diffraction spreading.',
      ],
      trapAlerts: [
        'Do NOT confuse YDSE equal-width, equal-intensity fringes with single-slit diffraction where central max is twice as wide and intensities decay rapidly.',
      ],
    },
    jeeAdvanced: {
      weightage: 'High',
      deepConcepts: [
        'Exact secondary maxima occur at roots of tan α = α (α ≈ 1.4303π, 2.4590π, ...), slightly closer to center than (n + 1/2)π.',
        'Missing orders in finite-width YDSE occur whenever d / a = m / n is an integer ratio.',
      ],
      multiConceptLinks: [
        'Fourier Optics: Fraunhofer far-field amplitude is the exact 2D spatial Fourier transform of the aperture transmission function.',
      ],
      calculusFormulations: [
        '\\frac{d}{d\\alpha}\\left(\\frac{\\sin\\alpha}{\\alpha}\\right) = 0 \\implies \\tan\\alpha = \\alpha',
      ],
      advancedPitfalls: [
        'Rayleigh criterion applies specifically to circular apertures (factor 1.22); for rectangular slits the factor is 1.00.',
      ],
    },
    questions: [
      {
        id: 'q-diff-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'Light of wavelength 600 nm falls normally on a single slit of width 0.3 mm. What is the linear width of the central maximum on a screen placed 1.5 m away?',
        options: ['6.0 mm', '3.0 mm', '1.5 mm', '9.0 mm'],
        correctAnswer: 0,
        explanation: 'W₀ = 2λD / a = (2 × 600×10⁻⁹ × 1.5) / (0.3×10⁻³) = 1.8×10⁻⁶ / 3×10⁻⁴ = 6.0 × 10⁻³ m = 6.0 mm.',
        formulaUsed: 'W_0 = \\frac{2\\lambda D}{a}',
      },
    ],
    graphConfigs: [
      {
        id: 'diffraction-intensity-curve',
        title: 'Fraunhofer Irradiance Profile I(y) / I₀',
        xLabel: 'Screen Position y',
        yLabel: 'Normalized Intensity I/I₀',
        xUnit: 'mm',
        yUnit: '',
        color: '#22c55e',
        type: 'distribution',
        calc: (p) => {
          const mode = Math.round(p.diffractionMode ?? 0);
          const a = p.slitWidth ?? 0.25;
          const wl = p.wavelength ?? 550;
          const D = p.screenDistance ?? 1.5;
          const pts: { x: number; y: number }[] = [];
          for (let y = -16; y <= 16; y += 0.35) {
            const val =
              mode === 2
                ? solveCircularApertureDiffraction(y, a, wl, D).normalizedIntensity
                : solveSingleSlitDiffraction(y, a, wl, D).normalizedIntensity;
            pts.push({ x: Number(y.toFixed(2)), y: Number(val.toFixed(4)) });
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const mode = Math.round(p.diffractionMode ?? 0);
      const a = p.slitWidth ?? 0.25;
      const wl = p.wavelength ?? 550;
      const D = p.screenDistance ?? 1.5;
      const s = solveSingleSlitDiffraction(0, a, wl, D);
      const c = solveCircularApertureDiffraction(0, a, wl, D);
      return [
        {
          label: mode === 2 ? 'Airy Disk Radius r₁' : 'Central Max Width W₀',
          symbol: mode === 2 ? 'r₁' : 'W₀',
          unit: 'mm',
          value: mode === 2 ? c.airyRadiusMm : s.centralMaxWidthMm,
          formatted: `${(mode === 2 ? c.airyRadiusMm : s.centralMaxWidthMm).toFixed(2)} mm`,
          color: 'text-emerald-400',
        },
        {
          label: '1st Minimum Position y₁',
          symbol: 'y₁',
          unit: 'mm',
          value: s.firstMinPosMm,
          formatted: `±${s.firstMinPosMm.toFixed(2)} mm`,
          color: 'text-cyan-400',
        },
        {
          label: mode === 2 ? 'Rayleigh Limit θ_R' : 'Half Angular Width θ₁',
          symbol: mode === 2 ? 'θ_R' : 'θ₁',
          unit: mode === 2 ? 'mrad' : '°',
          value: mode === 2 ? c.rayleighAngleMrad : s.angularHalfWidthDeg,
          formatted: mode === 2 ? `${c.rayleighAngleMrad.toFixed(2)} mrad` : `${s.angularHalfWidthDeg.toFixed(3)}°`,
          color: 'text-amber-400',
        },
        {
          label: 'Fresnel Distance Z_F',
          symbol: 'Z_F',
          unit: 'cm',
          value: ((a * 1e-3) ** 2 / (wl * 1e-9)) * 100,
          formatted: `${(((a * 1e-3) ** 2 / (wl * 1e-9)) * 100).toFixed(1)} cm`,
          color: 'text-purple-400',
        },
      ];
    },
  },

  // ==========================================================================
  // 7. WAVE OPTICS: COHERENT SUPERPOSITION, PHASE & PATH DIFFERENCE LAB
  // ==========================================================================
  {
    id: 'wave-optics-interference',
    chapterId: 'wave-optics',
    category: 'optics',
    topic: 'Interference & Wave Superposition',
    title: 'Coherent Wave Superposition, Phase & Path Difference',
    subtitle: 'Constructive & destructive interference, rotating 3D phasor vector sum & dual-source 3D interference tank',
    badge: 'Coherent Superposition',
    simulationType: 'wave-optics-interference',
    description:
      'Explore the principle of linear wave superposition y = y₁ + y₂ for two coherent harmonic waves. Adjust amplitudes A₁, A₂ and phase difference Δϕ (linked directly to path difference Δx = (λ/2π)Δϕ) while watching the live 3D rotating phasor sum and resultant intensity I = I₁ + I₂ + 2√(I₁I₂) cos Δϕ. Switch to Mode 1 for a live GPU-animated 3D dual-source coherent ripple tank showing constructive antinodal crests and destructive nodal lines.',
    assumptions: [
      'Coherent monochromatic sources with identical frequency ω and constant phase offset Δϕ',
      'Linear optical medium satisfying the Principle of Superposition E_net = E₁ + E₂',
      'Optical intensity proportional to square of electric field amplitude (I ∝ A²)',
    ],
    cameraPreset: { position: [0.5, 2.2, 13.8], target: [0.4, 0, 0] },
    parameters: [
      {
        id: 'interferenceMode',
        label: 'View Mode (0: Harmonic Waves + Phasor, 1: 3D Dual-Source Tank)',
        symbol: 'M',
        unit: '',
        min: 0,
        max: 1,
        step: 1,
        defaultVal: 0,
        description: '0 = Stacked Wave 1, Wave 2, Resultant + 3D Rotating Phasor; 1 = Dual-Source 3D Wave Interference Tank',
      },
      {
        id: 'amplitude1',
        label: 'Wave 1 Amplitude (A₁)',
        symbol: 'A_1',
        unit: 'a.u.',
        min: 0.2,
        max: 2.0,
        step: 0.1,
        defaultVal: 1.0,
        description: 'Amplitude of first coherent wave (I₁ ∝ A₁²)',
      },
      {
        id: 'amplitude2',
        label: 'Wave 2 Amplitude (A₂)',
        symbol: 'A_2',
        unit: 'a.u.',
        min: 0.2,
        max: 2.0,
        step: 0.1,
        defaultVal: 1.0,
        description: 'Amplitude of second coherent wave (I₂ ∝ A₂²)',
      },
      {
        id: 'phaseDiff',
        label: 'Phase Difference (Δϕ)',
        symbol: '\\Delta\\phi',
        unit: '°',
        min: 0,
        max: 360,
        step: 5,
        defaultVal: 0,
        description: '0° / 360° = Constructive Max; 180° = Destructive Min',
      },
      {
        id: 'wavelength',
        label: 'Wavelength (λ)',
        symbol: '\\lambda',
        unit: 'nm',
        min: 400,
        max: 700,
        step: 10,
        defaultVal: 550,
        description: 'Wavelength linking phase difference Δϕ to optical path difference Δx',
      },
    ],
    formulas: [
      {
        name: 'Resultant Amplitude (Phasor Addition)',
        latex: 'A_R = \\sqrt{A_1^2 + A_2^2 + 2 A_1 A_2 \\cos \\Delta\\phi}',
        explanation: 'Vector addition of two harmonic wave phasors separated by phase angle Δϕ.',
      },
      {
        name: 'Resultant Interference Intensity',
        latex: 'I = I_1 + I_2 + 2\\sqrt{I_1 I_2}\\cos\\Delta\\phi, \\qquad \\frac{I_{\\max}}{I_{\\min}} = \\left(\\frac{\\sqrt{I_1} + \\sqrt{I_2}}{\\sqrt{I_1} - \\sqrt{I_2}}\\right)^2',
        explanation: 'For equal sources (I₁ = I₂ = I₀): I = 4 I₀ cos²(Δϕ/2).',
      },
      {
        name: 'Phase Difference vs Optical Path Difference',
        latex: '\\Delta\\phi = \\frac{2\\pi}{\\lambda}\\Delta x, \\quad \\Delta x = n\\lambda \\;(\\text{Max}), \\quad \\Delta x = \\left(n + \\frac{1}{2}\\right)\\lambda \\;(\\text{Min})',
        explanation: 'A full 360° (2π rad) phase shift corresponds to exactly one wavelength λ of optical path difference.',
      },
    ],
    jeeMain: {
      weightage: 'Essential',
      commonPatterns: [
        'For incoherent sources, the interference cross-term averages to zero so I_avg = I₁ + I₂ uniformly everywhere.',
        'Fringe Visibility V = (I_max − I_min) / (I_max + I_min) = 2√(I₁I₂)/(I₁ + I₂) reaches 100% (1.0) only when A₁ = A₂.',
      ],
      keyShortcuts: [
        'When I₁ = I₂ = I₀: at Δϕ = 60°, I = 3I₀; at Δϕ = 90°, I = 2I₀; at Δϕ = 120°, I = I₀; at Δϕ = 180°, I = 0.',
      ],
      trapAlerts: [
        'Interference does NOT destroy energy—it redistributes energy from destructive minima (0) to constructive maxima (4I₀), conserving average intensity 2I₀.',
      ],
    },
    jeeAdvanced: {
      weightage: 'High',
      deepConcepts: [
        'Coherence length L_c ≈ λ² / Δλ determines the maximum path difference Δx for which observable interference fringes persist.',
      ],
      multiConceptLinks: [
        'Identical phasor algebra applies to AC LCR voltages, SHM superposition, and quantum probability amplitudes |ψ₁ + ψ₂|².',
      ],
      calculusFormulations: [
        '\\langle I \\rangle = \\frac{1}{2\\pi}\\int_0^{2\\pi} \\left(I_1 + I_2 + 2\\sqrt{I_1 I_2}\\cos\\phi\\right) d\\phi = I_1 + I_2',
      ],
      advancedPitfalls: [
        'Two orthogonally polarized coherent waves NEVER produce intensity interference fringes (E₁ · E₂ = 0); instead polarization state varies spatially.',
      ],
    },
    questions: [
      {
        id: 'q-sup-1',
        type: 'mcq',
        difficulty: 'JEE Main',
        question: 'Two coherent waves of intensities I and 4I interfere at a point where their phase difference is 60°. What is the resultant intensity?',
        options: ['7I', '5I', '9I', '3I'],
        correctAnswer: 0,
        explanation: 'I_R = I₁ + I₂ + 2√(I₁I₂) cos(60°) = I + 4I + 2√(4I²)(1/2) = 5I + 2I = 7I.',
        formulaUsed: 'I_R = I_1 + I_2 + 2\\sqrt{I_1 I_2}\\cos\\Delta\\phi',
      },
    ],
    graphConfigs: [
      {
        id: 'superposition-intensity-vs-phase',
        title: 'Resultant Intensity I_R vs Phase Difference Δϕ',
        xLabel: 'Phase Difference Δϕ',
        yLabel: 'Resultant Intensity I_R',
        xUnit: '°',
        yUnit: 'a.u.',
        color: '#22c55e',
        type: 'distribution',
        calc: (p) => {
          const a1 = p.amplitude1 ?? 1.0;
          const a2 = p.amplitude2 ?? 1.0;
          const pts: { x: number; y: number }[] = [];
          for (let deg = 0; deg <= 360; deg += 10) {
            const s = solveWaveSuperposition(a1, a2, deg, p.wavelength ?? 550);
            pts.push({ x: deg, y: Number(s.resultantIntensity.toFixed(3)) });
          }
          return pts;
        },
      },
    ],
    computeLiveQuantities: (p) => {
      const s = solveWaveSuperposition(p.amplitude1 ?? 1.0, p.amplitude2 ?? 1.0, p.phaseDiff ?? 0, p.wavelength ?? 550);
      return [
        { label: 'Resultant Amplitude A_R', symbol: 'A_R', unit: 'a.u.', value: s.resultantAmplitude, formatted: s.resultantAmplitude.toFixed(3), color: 'text-emerald-400' },
        { label: 'Resultant Intensity I_R', symbol: 'I_R', unit: 'a.u.', value: s.resultantIntensity, formatted: s.resultantIntensity.toFixed(3), color: 'text-cyan-400' },
        { label: 'Optical Path Diff Δx', symbol: 'Δx', unit: 'nm', value: s.pathDiffNm, formatted: `${s.pathDiffNm.toFixed(1)} nm (${s.pathDiffWavelengths.toFixed(2)}λ)`, color: 'text-amber-400' },
        { label: 'Fringe Visibility V', symbol: 'V', unit: '', value: s.visibility, formatted: `${(s.visibility * 100).toFixed(1)} %`, color: 'text-purple-400' },
      ];
    },
  },
];
