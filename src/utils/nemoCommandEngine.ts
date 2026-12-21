import { PhysicsConcept } from '../types';
import { getConceptDerivation, ConceptDerivationData } from '../data/conceptDerivations';

export type NemoActionType =
  | 'navigate_tab'
  | 'navigate_derivation'
  | 'navigate_section'
  | 'navigate_view'
  | 'open_modal'
  | 'switch_concept'
  | 'control_simulation'
  | 'set_parameter'
  | 'reason_app_feature';

export type LabTabKey = 'controls' | 'coaching' | 'graphs' | 'equations' | 'jee' | 'questions';

export type ModalType =
  | 'formula_hub'
  | 'pdf_modal'
  | 'syllabus_directory'
  | 'analytics'
  | 'shortcuts'
  | 'tutorial';

export type SimControlAction =
  | 'play'
  | 'pause'
  | 'toggle_play'
  | 'reset'
  | 'speed_up'
  | 'slow_down'
  | 'toggle_vectors'
  | 'toggle_grid'
  | 'toggle_trajectory'
  | 'toggle_focus';

export interface ExecutedNemoAction {
  id: string;
  type: NemoActionType;
  title: string;
  description: string;
  target?: string;
  badge?: string;
  timestamp: number;
}

export interface NemoCommandResult {
  isCommand: boolean;
  actionType?: NemoActionType;
  targetTab?: LabTabKey;
  targetSectionId?: string;
  targetModal?: ModalType;
  targetView?: 'home' | 'lab' | 'arena';
  targetConcept?: PhysicsConcept;
  controlAction?: SimControlAction;
  paramChange?: { key: string; value: number };
  actionLabel: string;
  spokenConfirmation: string;
  reasoningText: string;
  confidence: number;
  derivationData?: ConceptDerivationData;
}

export interface NemoCommandContext {
  currentConcept: PhysicsConcept;
  currentParams: Record<string, number>;
  allConcepts: PhysicsConcept[];
  currentView: 'home' | 'lab' | 'arena';
  tutorMode?: 'general' | 'apparatus';
  activeTab?: string;
  isPlaying?: boolean;
  showVectors?: boolean;
  showGrid?: boolean;
  showTrajectory?: boolean;
  isFocusMode?: boolean;
  speed?: number;
  userName?: string;
}

/**
 * Normalizes input speech or text for resilient intent matching.
 */
function cleanQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips polite conversational prefixes so "can you pause the simulation?" or "please open graphs"
 * routes cleanly to instant commands instead of hitting the LLM.
 */
function stripPolitePrefix(text: string): string {
  return text
    .trim()
    .replace(/^(?:hey\s+nemo|nemo)[,:\s]+/i, '')
    .replace(/^(?:can\s+you\s+|could\s+you\s+|would\s+you\s+|will\s+you\s+)?(?:please\s+|kindly\s+|just\s+)/i, '')
    .replace(/^(?:can\s+you\s+|could\s+you\s+|would\s+you\s+)/i, '')
    .trim();
}

/**
 * Checks whether a phrase occurs on clean word boundaries inside normalized text.
 */
function includesPhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Searches all concepts for the best scored match against a user's query.
 */
export function findMatchingConcept(query: string, allConcepts: PhysicsConcept[]): PhysicsConcept | null {
  const cleaned = cleanQuery(stripPolitePrefix(query));
  if (!cleaned || cleaned.length < 3 || allConcepts.length === 0) return null;

  let bestConcept: PhysicsConcept | null = null;
  let bestScore = 0;

  // 1. Score direct concept title / id / topic matches with word boundaries
  for (const concept of allConcepts) {
    const titleClean = cleanQuery(concept.title);
    const idClean = cleanQuery(concept.id.replace(/-/g, ' '));
    const topicClean = concept.topic ? cleanQuery(concept.topic) : '';
    let score = 0;

    if (cleaned === titleClean || cleaned === idClean) {
      score = 100;
    } else if (titleClean.length >= 5 && includesPhrase(cleaned, titleClean)) {
      score = 80 + Math.min(15, titleClean.length / 4);
    } else if (idClean.length >= 5 && includesPhrase(cleaned, idClean)) {
      score = 70;
    } else if (topicClean.length >= 6 && includesPhrase(cleaned, topicClean)) {
      score = 50;
    } else {
      // Significant multi-word prefix match (never single stopword slices)
      const titleWords = titleClean.split(' ').filter((w) => w.length >= 4);
      const matchedWords = titleWords.filter((w) => includesPhrase(cleaned, w));
      if (matchedWords.length >= 2) {
        score = 30 + matchedWords.length * 10;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestConcept = concept;
    }
  }

  if (bestConcept && bestScore >= 40) return bestConcept;

  // 2. Curated phrase mappings (longest phrase first so "wave optics" beats "optics")
  const phraseMap: Record<string, string> = {
    'wave optics': 'wave-optics-polarization',
    'ray optics': 'ray-optics-lens-prism',
    'optics': 'ray-optics-lens-prism',
    'projectile': 'projectile-motion',
    'trajectory': 'projectile-motion',
    'cannon': 'projectile-motion',
    'inclined': 'inclined-plane-friction',
    'friction': 'inclined-plane-friction',
    'ramp': 'inclined-plane-friction',
    'shm': 'shm-spring-pendulum',
    'harmonic': 'shm-spring-pendulum',
    'spring': 'shm-spring-pendulum',
    'pendulum': 'shm-spring-pendulum',
    'electric field': 'electric-field-charges',
    'dipole': 'electric-field-charges',
    'charges': 'electric-field-charges',
    'electrostatic': 'electric-field-charges',
    'lcr': 'lcr-circuit',
    'ac circuit': 'lcr-circuit',
    'resonance': 'lcr-circuit',
    'phasor': 'lcr-circuit',
    'ydse': 'youngs-double-slit',
    'double slit': 'youngs-double-slit',
    'interference': 'youngs-double-slit',
    'fringe': 'youngs-double-slit',
    'vernier': 'vernier-caliper',
    'caliper': 'vernier-caliper',
    'screw gauge': 'screw-gauge',
    'micrometer': 'screw-gauge',
    'bohr': 'bohr-atom-spectrum',
    'hydrogen atom': 'bohr-atom-spectrum',
    'spectral': 'bohr-atom-spectrum',
    'vector': 'vector-operations',
    'cross product': 'vector-operations',
    'dot product': 'vector-operations',
    'kepler': 'gravitational-orbit',
    'orbit': 'gravitational-orbit',
    'gravity': 'gravitational-orbit',
    'lorentz': 'lorentz-force-cyclotron',
    'cyclotron': 'lorentz-force-cyclotron',
    'helical': 'lorentz-force-cyclotron',
    'concave mirror': 'ray-optics-mirrors',
    'convex mirror': 'ray-optics-mirrors',
    'plane mirror': 'ray-optics-mirrors',
    'inclined mirror': 'ray-optics-mirrors',
    'mirror': 'ray-optics-mirrors',
    'total internal reflection': 'ray-optics-refraction-tir',
    'tir': 'ray-optics-refraction-tir',
    'critical angle': 'ray-optics-refraction-tir',
    'optical fibre': 'ray-optics-refraction-tir',
    'optical fiber': 'ray-optics-refraction-tir',
    'glass slab': 'ray-optics-refraction-tir',
    'lateral displacement': 'ray-optics-refraction-tir',
    'apparent depth': 'ray-optics-refraction-tir',
    'snell': 'ray-optics-refraction-tir',
    'prism': 'ray-optics-refraction-tir',
    'refraction': 'ray-optics-refraction-tir',
    'lens maker': 'ray-optics-lens-prism',
    'lens combination': 'ray-optics-lens-prism',
    'power of lens': 'ray-optics-lens-prism',
    'lens': 'ray-optics-lens-prism',
    'microscope': 'ray-optics-instruments',
    'telescope': 'ray-optics-instruments',
    'optical instruments': 'ray-optics-instruments',
    'human eye': 'ray-optics-human-eye',
    'myopia': 'ray-optics-human-eye',
    'hypermetropia': 'ray-optics-human-eye',
    'presbyopia': 'ray-optics-human-eye',
    'huygens': 'wave-optics-huygens',
    'wavefront': 'wave-optics-huygens',
    'wavelet': 'wave-optics-huygens',
    'diffraction': 'wave-optics-diffraction',
    'single slit': 'wave-optics-diffraction',
    'airy disk': 'wave-optics-diffraction',
    'circular aperture': 'wave-optics-diffraction',
    'superposition': 'wave-optics-interference',
    'constructive interference': 'wave-optics-interference',
    'destructive interference': 'wave-optics-interference',
    'malus': 'wave-optics-polarization',
    'circular motion': 'circular-motion',
    'banking': 'circular-motion',
    'centripetal': 'circular-motion',
    'rolling': 'pure-rolling-motion',
    'moment of inertia': 'pure-rolling-motion',
    'faraday': 'electromagnetic-induction',
    'induction': 'electromagnetic-induction',
    'lenz': 'electromagnetic-induction',
    'photoelectric': 'photoelectric-effect',
    'stopping potential': 'photoelectric-effect',
    'work function': 'photoelectric-effect',
    'carnot': 'thermo-pv-cycle',
    'thermo': 'thermo-pv-cycle',
    'heat engine': 'thermo-pv-cycle',
    'doppler': 'doppler-effect',
    'biot savart': 'biot-savart-ampere',
    'ampere': 'biot-savart-ampere',
    'gauss': 'gauss-law-flux',
    'flux': 'gauss-law-flux',
    'bernoulli': 'bernoulli-fluid-flow',
    'torricelli': 'bernoulli-fluid-flow',
    'polarization': 'wave-optics-polarization',
    'polarisation': 'wave-optics-polarization',
    'brewster': 'wave-optics-polarization',
    'standing wave': 'standing-waves-acoustics',
    'organ pipe': 'standing-waves-acoustics',
    'radioactivity': 'radioactivity-nuclear-decay',
    'nuclear': 'radioactivity-nuclear-decay',
    'stefan': 'heat-transfer-radiation',
    'blackbody': 'heat-transfer-radiation',
    'collision': 'work-energy-collisions',
    'atwood': 'newton-laws-pulley',
    'pulley': 'newton-laws-pulley',
    'river boat': 'relative-motion-kinematics',
    'rain man': 'relative-motion-kinematics',
    'stokes': 'elasticity-viscosity-stokes',
    'viscosity': 'elasticity-viscosity-stokes',
    'center of mass': 'center-of-mass-ragdoll',
  };

  const entries = Object.entries(phraseMap).sort((a, b) => b[0].length - a[0].length);
  for (const [key, conceptId] of entries) {
    if (includesPhrase(cleaned, key)) {
      const found = allConcepts.find((c) => c.id === conceptId);
      if (found) return found;
    }
  }

  return bestConcept && bestScore >= 30 ? bestConcept : null;
}

/**
 * Matches natural-language parameter edits like "set angle to 60", "make velocity 30",
 * "increase gravity by 2", or "decrease mass by 1" safely within concept bounds.
 */
function parseParameterCommand(
  rawText: string,
  context: NemoCommandContext
): NemoCommandResult | null {
  const params = context.currentConcept.parameters || [];
  if (params.length === 0) return null;

  const normalized = stripPolitePrefix(rawText);

  // Pattern A: "set/change/make <param> (to|=) <number>"
  const setMatch = normalized.match(
    /^(?:set|change|update|make|put|adjust)\s+(?:the\s+)?([a-z][a-z\s_\-]{1,28}?)\s*(?:to|as|=)\s*(-?\d+(?:\.\d+)?)\s*(?:[a-z°/%²^0-9\s]*)?$/i
  );
  // Pattern B: "make <param> <number>"
  const makeMatch =
    !setMatch &&
    normalized.match(/^(?:make|set)\s+(?:the\s+)?([a-z][a-z\s_\-]{1,24}?)\s+(-?\d+(?:\.\d+)?)$/i);
  // Pattern C: "increase/decrease/raise/lower <param> by <number>"
  const deltaMatch = normalized.match(
    /^(increase|raise|bump|decrease|lower|reduce)\s+(?:the\s+)?([a-z][a-z\s_\-]{1,28}?)\s+by\s+(\d+(?:\.\d+)?)(?:\s*[a-z°/%²^0-9]*)?$/i
  );

  let targetName = '';
  let requestedValue: number | null = null;
  let deltaValue: number | null = null;

  if (setMatch) {
    targetName = cleanQuery(setMatch[1]);
    requestedValue = Number(setMatch[2]);
  } else if (makeMatch) {
    targetName = cleanQuery(makeMatch[1]);
    requestedValue = Number(makeMatch[2]);
  } else if (deltaMatch) {
    const verb = deltaMatch[1].toLowerCase();
    targetName = cleanQuery(deltaMatch[2]);
    const mag = Number(deltaMatch[3]);
    deltaValue = /^(?:decrease|lower|reduce)$/.test(verb) ? -mag : mag;
  } else {
    return null;
  }

  if (!targetName) return null;

  const matchedParam = params.find((p) => {
    const idClean = cleanQuery(p.id.replace(/[_-]/g, ' '));
    const labelClean = cleanQuery(p.label);
    const symClean = cleanQuery(p.symbol.replace(/\\/g, ''));
    return (
      idClean === targetName ||
      labelClean === targetName ||
      symClean === targetName ||
      includesPhrase(labelClean, targetName) ||
      includesPhrase(targetName, idClean)
    );
  });

  if (!matchedParam) return null;

  const currentVal = Number.isFinite(context.currentParams[matchedParam.id])
    ? context.currentParams[matchedParam.id]
    : matchedParam.defaultVal;
  const rawNext = requestedValue !== null ? requestedValue : currentVal + (deltaValue ?? 0);
  if (!Number.isFinite(rawNext)) return null;

  const clamped = Math.min(matchedParam.max, Math.max(matchedParam.min, rawNext));
  const step = matchedParam.step > 0 ? matchedParam.step : 0.1;
  const decimals = step < 1 ? Math.min(3, (step.toString().split('.')[1] || '').length) : 0;
  const rounded = Number(clamped.toFixed(decimals));
  const wasClamped = Math.abs(rawNext - rounded) > step * 0.5 && (rawNext < matchedParam.min || rawNext > matchedParam.max);
  const unitText = matchedParam.unit ? ` ${matchedParam.unit}` : '';

  return {
    isCommand: true,
    actionType: 'set_parameter',
    paramChange: { key: matchedParam.id, value: rounded },
    actionLabel: `${matchedParam.label}: ${rounded}${unitText}`,
    spokenConfirmation: wasClamped
      ? `Set **${matchedParam.label}** to **${rounded}${unitText}** (the allowed lab limit is ${matchedParam.min}–${matchedParam.max}${unitText}).`
      : `Updated **${matchedParam.label}** to **${rounded}${unitText}**. Watch how the 3D simulation responds!`,
    reasoningText: `Updated **${matchedParam.label}** to **${rounded}${unitText}**.`,
    confidence: 0.96,
  };
}

/**
 * Intelligent Nemo Text Command Detector & Reasoner.
 * Resolves natural language user queries to app navigation, live parameter control, or reasoning actions.
 */
export function detectNemoCommand(
  rawQuery: string,
  context: NemoCommandContext
): NemoCommandResult {
  const politeStripped = stripPolitePrefix(rawQuery);
  const query = cleanQuery(politeStripped);
  const trimmed = politeStripped.trim();
  const tutorMode = context.tutorMode ?? 'general';

  const hasExplicitActionVerb =
    /\b(?:navigate to|go to|take me to|open|switch to|scroll to|launch|show me the|open up|play|pause|stop|freeze|reset|restart|toggle|turn on|turn off|enable|disable|hide|show|set|change|increase|decrease|speed up|slow down)\b/i.test(
      trimmed
    );

  // Detect true physics questions vs polite imperative commands ("can you pause the sim?")
  const isPoliteCommand =
    /^(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:open|switch|go|navigate|play|pause|stop|reset|toggle|hide|show|set|change|increase|decrease|speed up|slow down|load|launch|turn)\b/i.test(
      rawQuery.trim()
    );

  const isQuestionForm =
    !isPoliteCommand &&
    (/^(?:what|why|how|when|where|which|who|explain|define|describe|compare|state|calculate|find|solve|evaluate|distinguish|tell me about|is |are |does |do |if )\b/i.test(
      trimmed
    ) ||
      (/\?\s*$/.test(rawQuery.trim()) && !hasExplicitActionVerb));

  const hasExplicitUiNavVerb =
    /\b(?:navigate to|go to|take me to|open|switch to|scroll to|launch|show me the|open up)\b/i.test(
      trimmed
    );

  const hasSimTargetNoun = /\b(?:simulation|sim|apparatus|3d|viewport|animation|lab)\b/i.test(rawQuery);
  const hasUiPanelNoun = /\b(?:panel|tab|hud|module|page|window|modal|view|drawer|menu|viewer)\b/i.test(
    rawQuery
  );

  // ==========================================
  // 1. DERIVATIONS NAVIGATION (Explicit UI command or apparatus-scoped derivation)
  // ==========================================
  const matchedConceptForDerivation = findMatchingConcept(rawQuery, context.allConcepts);
  const isExplicitDerivationNav =
    (hasExplicitUiNavVerb &&
      /\b(?:derive|derivation|derivations|equations tab|proof panel|calculus view)\b/i.test(rawQuery)) ||
    /\b(?:equations tab|derivations tab|derivations panel)\b/i.test(rawQuery);

  if (isExplicitDerivationNav) {
    const targetConcept = matchedConceptForDerivation || context.currentConcept;
    const derivationData = getConceptDerivation(targetConcept.id);

    return {
      isCommand: true,
      actionType: 'navigate_derivation',
      targetTab: 'equations',
      targetSectionId: 'section-equations',
      targetConcept: matchedConceptForDerivation || undefined,
      derivationData,
      actionLabel: `Calculus Derivation: ${targetConcept.title}`,
      spokenConfirmation: `Navigating to derivations for ${targetConcept.title}! Here is the complete step-by-step calculus proof starting from ${derivationData.coreLaw}.`,
      reasoningText: `### 📐 Navigated to Calculus Derivations: ${targetConcept.title}\n\nI have activated the step-by-step derivation for **${targetConcept.title}**! You can view each integration step below, and I have synchronized the laboratory's Equations & Derivations panel.\n\n**Governing Law:** ${derivationData.coreLaw}\n\n${derivationData.steps.map((s) => `**Step ${s.stepNumber} (${s.title}):**\n$$${s.latex}$$\n*${s.explanation}*`).join('\n\n')}\n\n**Final Result Formulation:**\n$$${derivationData.finalResultLatex}$$\n\n> **Pro-Tip for JEE:** ${derivationData.jeeInsight}`,
      confidence: 0.98,
    };
  }

  // ==========================================
  // 2. SIMULATION CONTROLS (Strictly gated against physics question words like "trajectory", "path", "slow down")
  // ==========================================
  const isStandaloneSimCmd = query.split(' ').length <= 4 && !isQuestionForm;

  if (
    (isStandaloneSimCmd && /^(?:please\s+)?(?:play|start|resume|unpause)(?:\s+(?:the\s+)?(?:simulation|sim|animation|lab))?$/i.test(query)) ||
    /\b(?:play|start|resume|run|unpause)\s+(?:the\s+)?(?:simulation|sim|animation|3d)\b/i.test(rawQuery)
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'play',
      actionLabel: 'Simulation: Started Playback',
      spokenConfirmation: `Starting the 3D physics simulation run for ${context.currentConcept.title}! Watching physical state update in real-time.`,
      reasoningText: `### ▶️ Simulation Playback Started\n\nI've initiated the live physics simulation for **${context.currentConcept.title}**. The apparatus is computing trajectories, dynamic force vectors, and Cartesian states at 60 FPS.`,
      confidence: 0.95,
    };
  }

  if (
    (isStandaloneSimCmd && /^(?:please\s+)?(?:pause|stop|freeze|halt)(?:\s+(?:the\s+)?(?:simulation|sim|animation))?$/i.test(query)) ||
    /\b(?:pause|stop|freeze|halt)\s+(?:the\s+)?(?:simulation|sim|animation|3d)\b/i.test(rawQuery)
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'pause',
      actionLabel: 'Simulation: Paused',
      spokenConfirmation: `Simulation paused! You can inspect instantaneous vectors and coordinates right now.`,
      reasoningText: `### ⏸️ Simulation Paused\n\nI've frozen the 3D simulation at its current instantaneous state. You can orbit around the 3D canvas, observe vector orientations, and examine parameter values.`,
      confidence: 0.95,
    };
  }

  if (
    (isStandaloneSimCmd && /^(?:please\s+)?(?:reset|restart|start over)(?:\s+(?:the\s+)?(?:simulation|sim|apparatus))?$/i.test(query)) ||
    /\b(?:reset simulation|restart simulation|clear trajectory|reset to t\s*=?\s*0)\b/i.test(rawQuery)
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'reset',
      actionLabel: 'Simulation: Reset to t = 0',
      spokenConfirmation: `Resetting simulation to initial state at time t = 0.`,
      reasoningText: `### 🔄 Simulation Reset\n\nApparatus parameters and trajectory paths have been reset to time $t = 0$. Ready for your next experimental test run!`,
      confidence: 0.95,
    };
  }

  if (
    /\b(?:vector|vectors|vector fields)\b/i.test(rawQuery) &&
    /\b(?:toggle|show|hide|turn on|turn off|enable|disable)\b/i.test(rawQuery) &&
    !isQuestionForm
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'toggle_vectors',
      actionLabel: '3D Vector Field Visualization Toggled',
      spokenConfirmation: `Toggled 3D force and velocity vectors in the viewport.`,
      reasoningText: `### ↗️ Vector Visualization Toggled\n\nDynamic force, velocity, and field vectors have been toggled on the 3D canvas so you can visualize instantaneous directions.`,
      confidence: 0.95,
    };
  }

  if (
    /\b(?:grid|spatial grid)\b/i.test(rawQuery) &&
    /\b(?:toggle|show|hide|turn on|turn off|enable|disable)\b/i.test(rawQuery) &&
    !isQuestionForm
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'toggle_grid',
      actionLabel: '3D Spatial Grid Toggled',
      spokenConfirmation: `Toggled the 3D spatial coordinate grid.`,
      reasoningText: `### 🔲 Spatial Grid Toggled\n\nThe 3D spatial coordinate grid has been toggled in the viewport to aid dimensional estimation.`,
      confidence: 0.92,
    };
  }

  if (
    /\b(?:trajectory|path|trail)\b/i.test(rawQuery) &&
    /\b(?:toggle|show|hide|turn on|turn off|enable|disable|clear)\b/i.test(rawQuery) &&
    !isQuestionForm
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'toggle_trajectory',
      actionLabel: 'Kinematic Trajectory Path Toggled',
      spokenConfirmation: `Toggled kinematic trajectory tracing.`,
      reasoningText: `### ➰ Trajectory Tracing Toggled\n\nThe kinematic trajectory path ribbon has been toggled to trace particle history across space.`,
      confidence: 0.92,
    };
  }

  if (
    /\b(?:focus mode|full screen|fullscreen|immersive mode)\b/i.test(rawQuery) &&
    (/\b(?:toggle|enter|exit|open|close|enable|disable|switch to)\b/i.test(rawQuery) || isStandaloneSimCmd)
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'toggle_focus',
      actionLabel: 'Full-Screen 3D Focus Mode Toggled',
      spokenConfirmation: `Toggling full-screen 3D focus mode for maximum apparatus presence.`,
      reasoningText: `### 🔲 Focus Mode Toggled\n\nSwitched the 3D canvas into dedicated high-presence Focus Mode with floating HUD controls!`,
      confidence: 0.94,
    };
  }

  if (
    ((hasSimTargetNoun && /\b(?:faster|speed up|increase speed|double speed)\b/i.test(rawQuery)) ||
      /^(?:faster|speed up|increase speed|double speed)$/i.test(query)) &&
    !isQuestionForm
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'speed_up',
      actionLabel: 'Simulation Speed Increased',
      spokenConfirmation: `Increasing simulation playback speed.`,
      reasoningText: `### ⚡ Simulation Speed Increased\n\nPlayback time step scaled up for faster visual observation of cycles and orbits.`,
      confidence: 0.9,
    };
  }

  if (
    ((hasSimTargetNoun && /\b(?:slower|slow down|decrease speed|half speed)\b/i.test(rawQuery)) ||
      /^(?:slower|slow down|decrease speed|half speed)$/i.test(query)) &&
    !isQuestionForm
  ) {
    return {
      isCommand: true,
      actionType: 'control_simulation',
      controlAction: 'slow_down',
      actionLabel: 'Simulation Speed Decreased',
      spokenConfirmation: `Slowing down simulation playback for precise micro-inspection.`,
      reasoningText: `### ⏳ Simulation Speed Decreased\n\nPlayback slowed down into smooth slow-motion mode to observe boundary collisions and subtle phase transitions.`,
      confidence: 0.9,
    };
  }

  // ==========================================
  // 2b. LIVE PARAMETER ADJUSTMENT ("set angle to 60", "increase gravity by 2")
  // ==========================================
  if (!isQuestionForm) {
    const paramCmd = parseParameterCommand(rawQuery, context);
    if (paramCmd) return paramCmd;
  }

  // ==========================================
  // 3. LAB FUNCTIONAL PANELS & TABS NAVIGATION (Explicit UI commands only)
  // ==========================================
  const canNavigateUi =
    !isQuestionForm &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || query.split(' ').length <= 3);

  if (
    canNavigateUi &&
    /\b(?:controls|parameters and controls|hud controls|sliders|tweak parameters)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || /^(?:controls|parameters|sliders|hud controls)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_tab',
      targetTab: 'controls',
      targetSectionId: 'section-controls',
      actionLabel: 'Navigated to Parameters & HUD Controls',
      spokenConfirmation: `Navigating to Parameters & Controls HUD! You can adjust mass, velocities, angles, and physical presets.`,
      reasoningText: `### 🎛️ Parameters & Controls HUD Active\n\nI have switched your active view to the **Parameters & Controls** panel (and scrolled to the section).\n\n- You can tweak live physical constants using the high-precision sliders.\n- Rapidly test institute special cases using the one-click presets.\n- Watch values update the 3D simulation canvas instantaneously.`,
      confidence: 0.94,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:coaching module|coaching notes|pedagogy|revision notes)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || /^(?:coaching|coaching module|coaching notes)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_tab',
      targetTab: 'coaching',
      targetSectionId: 'section-coaching',
      actionLabel: 'Navigated to Coaching Module Notes',
      spokenConfirmation: `Opening the Coaching Module! Showing conceptual memory maps, derivations, and JEE shortcuts.`,
      reasoningText: `### 🎓 Coaching Module Panel Active\n\nI have navigated to the **Coaching Module** for **${context.currentConcept.title}**.\n\n- In-depth classroom pedagogy curated from premier JEE preparation material.\n- Core conceptual breakdown with common misconceptions addressed.\n- Direct connection to active 3D parameter configurations.`,
      confidence: 0.95,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:analytical graphs|real time graphs|live graphs|graphs panel|graphs tab)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || /^(?:graphs|analytical graphs)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_tab',
      targetTab: 'graphs',
      targetSectionId: 'section-graphs',
      actionLabel: 'Navigated to Analytical Graphs Panel',
      spokenConfirmation: `Navigating to Analytical Graphs! Watching parameter curves, trajectories, and phase relationships plot in real time.`,
      reasoningText: `### 📈 Analytical Graphs Panel Active\n\nI have navigated to the **Real-Time Graphs** panel.\n\n- Live plotting of dynamic quantities (Position $x(t)$, Velocity $v(t)$, Potential & Kinetic Energy $E(t)$).\n- Interactive crosshair inspectors and high-resolution Cartesian grids.`,
      confidence: 0.94,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:equations explorer|formula explorer|equations panel|equations tab|equations and formulas)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || /^(?:equations|equations explorer)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_tab',
      targetTab: 'equations',
      targetSectionId: 'section-equations',
      actionLabel: 'Navigated to Equation & Formula Explorer',
      spokenConfirmation: `Opening Equations & Formula Explorer! Interactive mathematical formulations and real-time numerical calculators are loaded.`,
      reasoningText: `### 🧮 Equations & Formula Explorer Active\n\nI have navigated to the **Equations** panel for **${context.currentConcept.title}**.\n\n- Full symbolic KaTeX mathematical models.\n- Live dynamic calculators showing numerical values computed from current apparatus parameters.`,
      confidence: 0.94,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:jee strategy|jee insights|jee strategy and exam traps|exam traps panel)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || /^(?:jee strategy|jee insights)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_tab',
      targetTab: 'jee',
      targetSectionId: 'section-jee',
      actionLabel: 'Navigated to JEE Main & Advanced Strategy',
      spokenConfirmation: `Opening JEE Strategy & Traps! Reviewing negative marking pitfalls and 30-second shortcut tricks.`,
      reasoningText: `### 🏆 JEE Strategy & Exam Traps Panel Active\n\nI have navigated to the **JEE Main & Advanced Strategy** panel for **${context.currentConcept.title}**.\n\n- **High-Yield Shortcuts:** 30-second tricks to bypass lengthy algebraic integration.\n- **Common Exam Traps:** Subtle framing errors that trip up aspirants.\n- **Weightage Frequency:** Historic presence in JEE Main and JEE Advanced shifts.`,
      confidence: 0.95,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:practice arena|practice questions|exam practice|practice tab|question bank)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || hasUiPanelNoun || /^(?:practice arena|practice questions|practice tab)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_tab',
      targetTab: 'questions',
      targetSectionId: 'section-questions',
      actionLabel: 'Navigated to Practice Questions Arena',
      spokenConfirmation: `Taking you to the Exam Practice Arena! Test your understanding against authentic JEE questions with instant feedback.`,
      reasoningText: `### 📝 Exam Practice Arena Active\n\nI have navigated to the **Practice Questions Arena**.\n\n- Master authentic JEE past year problems and conceptual challenges.\n- Access step-by-step calculus derivations, hints, and exam trap alerts for every question.`,
      confidence: 0.95,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:3d canvas|3d apparatus|3d viewport|simulation stage)\b/i.test(rawQuery) &&
    hasExplicitUiNavVerb
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_section',
      targetSectionId: 'section-3d',
      actionLabel: 'Scrolled to 3D Simulation Viewport',
      spokenConfirmation: `Scrolling up to the 3D Simulation Viewport! Feel free to click and drag to orbit 360 degrees.`,
      reasoningText: `### 🔭 3D Simulation Viewport Centered\n\nI have focused your viewport on the primary **3D Physics Canvas**.\n\n- Left-click & drag: Orbit around apparatus.\n- Right-click & drag: Pan camera.\n- Scroll wheel: Zoom in/out.\n- Tap **Inspect Screen** anytime to have me examine the visual scene!`,
      confidence: 0.94,
    };
  }

  if (
    canNavigateUi &&
    /\b(?:chapter roadmap|sibling labs|other labs in this chapter|chapter labs)\b/i.test(rawQuery) &&
    hasExplicitUiNavVerb
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_section',
      targetSectionId: 'section-chapter-roadmap',
      actionLabel: 'Scrolled to Chapter Roadmap & Sibling Labs',
      spokenConfirmation: `Scrolling down to the Chapter Roadmap to explore sibling 3D physics labs!`,
      reasoningText: `### 🗺️ Chapter Roadmap Focused\n\nI have navigated to the **Chapter Roadmap & Sibling Labs** section at the bottom of the lab studio. You can seamlessly switch between all 3D simulations in this unit.`,
      confidence: 0.93,
    };
  }

  // ==========================================
  // 4. GLOBAL MODALS & DIRECTORIES (Explicit open/navigate commands only)
  // ==========================================
  if (
    !isQuestionForm &&
    (/\b(?:formula hub|formula directory|law directory|global formula directory)\b/i.test(rawQuery) &&
      (hasExplicitUiNavVerb || /^(?:formula hub|formula directory)$/i.test(query)))
  ) {
    return {
      isCommand: true,
      actionType: 'open_modal',
      targetModal: 'formula_hub',
      actionLabel: 'Opened Global Formula & Law Hub Directory',
      spokenConfirmation: `Opening the Global Formula and Law Hub Directory! Browsing complete physics laws and definitions.`,
      reasoningText: `### 📖 Global Formula & Law Hub Directory Opened\n\nI have opened the **Formula & Law Hub** modal.\n\n- Comprehensive directory covering Mechanics, Electromagnetism, Optics, Thermodynamics, and Modern Physics.\n- Filterable by JEE & CBSE relevance with instant KaTeX math equations.`,
      confidence: 0.96,
    };
  }

  if (
    !isQuestionForm &&
    /\b(?:pdf|formula sheet|formula sheets|download formula|download pdf|cheat sheet|revision sheet|export pdf)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || /\b(?:download|export)\b/i.test(rawQuery))
  ) {
    return {
      isCommand: true,
      actionType: 'open_modal',
      targetModal: 'pdf_modal',
      actionLabel: 'Opened Downloadable PDF Formula Sheets Modal',
      spokenConfirmation: `Opening the Downloadable PDF Formula Sheets modal! You can export publication-grade chapter revision sheets.`,
      reasoningText: `### 📥 PDF Formula Sheets Modal Opened\n\nI have opened the **Downloadable Chapter Formula PDFs** modal.\n\n- High-resolution, vector-crisp cheat sheets for all 30 chapters.\n- Includes derivations, boundary conditions, and exam trap alerts ready for offline study!`,
      confidence: 0.96,
    };
  }

  if (
    !isQuestionForm &&
    /\b(?:syllabus directory|complete syllabus|cbse syllabus|jee syllabus|228 subtopics|subtopics directory)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || /^(?:syllabus directory|complete syllabus)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'open_modal',
      targetModal: 'syllabus_directory',
      actionLabel: 'Opened Complete JEE & CBSE Syllabus Directory',
      spokenConfirmation: `Opening the Complete JEE and CBSE Syllabus Directory! Exploring all 30 chapters and 228 subtopics with board derivations.`,
      reasoningText: `### 📚 Complete JEE & CBSE Syllabus Directory Opened\n\nI have opened the **Syllabus Directory** modal.\n\n- All **30 chapters** and **228 official subtopics**.\n- Dedicated tabs for **CBSE Class 12 Boards** and **JEE Main & Advanced**.\n- Direct links to launch the corresponding 3D interactive laboratories for any subtopic!`,
      confidence: 0.97,
    };
  }

  if (
    !isQuestionForm &&
    /\b(?:weightage analytics|jee weightage|chapter weightage|analytics modal)\b/i.test(rawQuery) &&
    hasExplicitUiNavVerb
  ) {
    return {
      isCommand: true,
      actionType: 'open_modal',
      targetModal: 'analytics',
      actionLabel: 'Opened JEE Weightage & Analytics Modal',
      spokenConfirmation: `Opening JEE Weightage Analytics! Analyzing historic chapter frequencies and scoring trends.`,
      reasoningText: `### 📊 JEE Weightage & Analytics Modal Opened\n\nI have opened the **JEE Weightage Analytics** modal.\n\n- Interactive charts showing question counts across recent JEE Main and Advanced exam shifts.\n- High-yield chapters identified to maximize your percentile efficiency.`,
      confidence: 0.95,
    };
  }

  if (
    !isQuestionForm &&
    /\b(?:keyboard shortcuts|hotkeys|keys cheat sheet)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || /^(?:keyboard shortcuts|hotkeys)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'open_modal',
      targetModal: 'shortcuts',
      actionLabel: 'Opened Keyboard Shortcuts Cheat Sheet',
      spokenConfirmation: `Opening Keyboard Shortcuts cheat sheet! Quick keys to navigate the lab effortlessly.`,
      reasoningText: `### ⌨️ Keyboard Shortcuts Opened\n\nUse hotkeys like \`Space\` (play/pause), \`R\` (reset), \`V\` (toggle vectors), \`F\` (focus mode), and \`/\` (open search) for instant control.`,
      confidence: 0.94,
    };
  }

  if (
    !isQuestionForm &&
    /\b(?:lab tutorial|walkthrough|interactive tour|how to use this app)\b/i.test(rawQuery) &&
    (hasExplicitUiNavVerb || /\b(?:launch|start)\b/i.test(rawQuery))
  ) {
    return {
      isCommand: true,
      actionType: 'open_modal',
      targetModal: 'tutorial',
      actionLabel: 'Launched Interactive Lab Tutorial',
      spokenConfirmation: `Launching the Interactive 3D Lab Walkthrough & Tutorial!`,
      reasoningText: `### 🌟 Interactive Tutorial Launched\n\nEnjoy the interactive walkthrough! It demonstrates how to orbit in 3D, customize simulation parameters, use derivations, and ask me voice doubts anytime.`,
      confidence: 0.94,
    };
  }

  // ==========================================
  // 5. VIEW SWITCHING (Home, Lab, Quiz Arena)
  // ==========================================
  if (!isQuestionForm && /\b(?:go home|back to home|open home|home page|open dashboard|main menu)\b/i.test(trimmed)) {
    return {
      isCommand: true,
      actionType: 'navigate_view',
      targetView: 'home',
      actionLabel: 'Navigated to Home Dashboard',
      spokenConfirmation: `Navigating back to the Home Dashboard! Browse all chapters, 3D simulations, and syllabus views.`,
      reasoningText: `### Home Dashboard Active\n\nI have navigated to the **Home Page**.\n\n- Filter chapters by **All**, **CBSE Class 12**, **JEE Main**, or **JEE Advanced**.\n- Access flagship simulations, downloadable PDF sheets, and curriculum overviews.`,
      confidence: 0.96,
    };
  }

  if (
    !isQuestionForm &&
    (/\b(?:quiz arena|take a quiz|start quiz|open quiz|go to quiz|open arena|enter arena|pyq arena)\b/i.test(trimmed) ||
      /^(?:quiz|arena|quiz arena)$/i.test(query))
  ) {
    return {
      isCommand: true,
      actionType: 'navigate_view',
      targetView: 'arena',
      actionLabel: 'Opened Quiz Arena',
      spokenConfirmation: `Opening the **Quiz Arena**! Practice JEE & CBSE questions at your own pace and ask me anytime if a step feels tricky.`,
      reasoningText: `### Quiz Arena Active\n\nI have opened the **Quiz Arena** where you can practice chapter-wise JEE Main, JEE Advanced, and CBSE questions.`,
      confidence: 0.96,
    };
  }

  if (!isQuestionForm && /\b(?:go to lab|back to lab|open simulation|enter studio|open 3d studio)\b/i.test(trimmed) && context.currentView !== 'lab') {
    return {
      isCommand: true,
      actionType: 'navigate_view',
      targetView: 'lab',
      actionLabel: 'Navigated to 3D Physics Lab Studio',
      spokenConfirmation: `Taking you into the 3D Physics Lab Studio for ${context.currentConcept.title}!`,
      reasoningText: `### 3D Physics Lab Studio Active\n\nSwitched into the interactive studio for **${context.currentConcept.title}** with full 3D simulation and analytical controls.`,
      confidence: 0.95,
    };
  }

  // ==========================================
  // 6. TOPIC / CONCEPT SWITCHING (Only on explicit lab-switch commands, NEVER on physics questions)
  // ==========================================
  const matchedConcept = findMatchingConcept(rawQuery, context.allConcepts);
  if (matchedConcept && matchedConcept.id !== context.currentConcept.id && !isQuestionForm) {
    const isExplicitLabSwitch =
      /\b(?:switch to|switch lab to|navigate to|go to|load|launch|open)\b/i.test(trimmed) &&
      (hasSimTargetNoun || tutorMode === 'apparatus' || query.split(' ').length <= 5);

    if (isExplicitLabSwitch) {
      return {
        isCommand: true,
        actionType: 'switch_concept',
        targetConcept: matchedConcept,
        targetView: 'lab',
        actionLabel: `Switched Lab to: ${matchedConcept.title}`,
        spokenConfirmation: `Switching the 3D Lab to **${matchedConcept.title}**! Ask me anytime to explain the concept, walk through formulas, or tweak sliders.`,
        reasoningText: `### Switched to ${matchedConcept.title}\n\nI have loaded **${matchedConcept.title}** (${matchedConcept.topic || 'Physics'}) into the 3D laboratory!\n\n- **Category:** ${matchedConcept.category.toUpperCase()}\n- **Key Formula:** $${matchedConcept.formulas[0]?.latex || ''}$\n- **3D Apparatus:** ${matchedConcept.simulationType} loaded.`,
        confidence: 0.93,
      };
    }
  }

  // ==========================================
  // 7. APP ARCHITECTURE & GENERAL REASONING
  // ==========================================
  if (/\b(?:who made|who built|creator|founder|founded this app|sanjay|about this app|app specifications|app features)\b/i.test(rawQuery)) {
    return {
      isCommand: true,
      actionType: 'reason_app_feature',
      actionLabel: 'App Architecture & Mission Overview',
      spokenConfirmation: `The JEE 3D Physics Lab was conceived and engineered by Sanjay.J to help aspirants visualize complex physics and conquer JEE Advanced!`,
      reasoningText: `### 🏛️ About the JEE 3D Physics Lab\n\n- **Founder & Master Architect**: Engineered from first principles by **Sanjay.J** specifically for students targeting top percentile ranks in **JEE Main & Advanced**.\n- **Core Motto**: *"Visualizing Physics, Mastering JEE"*\n- **Scope**: Covers the complete **JEE Main, JEE Advanced, and CBSE Class 11 & Class 12** physics syllabus across 30 chapters and 228 subtopics with real-time 3D WebGL apparatus, KaTeX math, step-by-step calculus derivations, and live neural voice AI mentoring!`,
      confidence: 0.95,
    };
  }

  // Not a discrete UI command — route straight to conversational AI Physics Tutor
  return {
    isCommand: false,
    actionLabel: 'Physics Doubt / Query',
    spokenConfirmation: '',
    reasoningText: '',
    confidence: 0,
  };
}
