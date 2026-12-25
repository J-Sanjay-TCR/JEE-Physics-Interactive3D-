import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, Modality, ThinkingLevel, Type } from '@google/genai';
import { generateServerChapterPdf, generateServerMasterPdf } from './latexPdfService';
import { preprocessAndWrapFormula, unwrapFormula } from '../src/utils/latexPreprocessor';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Lazy-initialized Gemini API client (standard generation) & v1beta client (TTS)
let aiClient: GoogleGenAI | null = null;
let ttsAiClient: GoogleGenAI | null = null;

function sanitizeUserName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t`\[\]{}<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
}

function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    aiClient = new GoogleGenAI({
      apiKey: apiKey || '',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

function getTtsGenAI(): GoogleGenAI {
  if (!ttsAiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    ttsAiClient = new GoogleGenAI({
      apiKey: apiKey || '',
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return ttsAiClient;
}

// Gemini Models (strictly following official @google/genai guidelines)
const PRIMARY_FLASH_MODEL = 'gemini-4-hydrogen';
const SECONDARY_FLASH_MODEL = 'gemini-helium';
const TERTIARY_FLASH_MODEL = 'gemini-3.5-flash-lite';
const ALL_FLASH_MODELS = [PRIMARY_FLASH_MODEL, SECONDARY_FLASH_MODEL, TERTIARY_FLASH_MODEL];
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
// Fastest, lowest latency TTS models first: gemini-3.8-flash-lite-tts followed by gemini-3.8-flash-tts
const TTS_CANDIDATE_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
const TRANSCRIBE_MODELS = ['gemini-3.5-transcribe', PRIMARY_FLASH_MODEL, SECONDARY_FLASH_MODEL];

/**
 * Helper to construct compliant model configurations per model specification
 */
function buildModelConfig(
  model: string,
  options: {
    systemInstruction?: string;
    temperature?: number;
    thinkingMode?: boolean;
    enableWebSearch?: boolean;
    responseMimeType?: string;
    responseSchema?: any;
  }
) {
  const config: any = {};
  if (options.systemInstruction) {
    config.systemInstruction = options.systemInstruction;
  }
  // Gemini 4 series rejects sampling params (temperature, topP, topK, candidateCount)
  if (!model.startsWith('gemini-4')) {
    config.temperature = options.temperature ?? (options.thinkingMode ? 0.4 : 0.3);
  }

  // ThinkingLevel is supported for Gemini 4 and Gemini 3 text/multimodal models (not transcribe/TTS)
  if (
    (model.startsWith('gemini-4') || model.startsWith('gemini-3')) &&
    !model.includes('transcribe') &&
    !model.includes('tts')
  ) {
    config.thinkingConfig = {
      thinkingLevel: options.thinkingMode ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
    };
  }

  if (options.responseMimeType) {
    config.responseMimeType = options.responseMimeType;
  }
  if (options.responseSchema) {
    config.responseSchema = options.responseSchema;
  }

  // Never mix responseMimeType JSON output with built-in googleSearch tool
  if (options.enableWebSearch && !options.responseMimeType) {
    config.tools = [{ googleSearch: {} }];
  }

  return config;
}

/**
 * Extract the last user query text from either a string, parts array, or multi-turn Content[] array
 */
function extractQueryTextFromContents(contents: string | any[]): string {
  if (typeof contents === 'string') return contents;
  if (!Array.isArray(contents) || contents.length === 0) return '';
  const last = contents[contents.length - 1];
  if (last && Array.isArray(last.parts)) {
    const textPart = [...last.parts].reverse().find((p: any) => typeof p?.text === 'string');
    return textPart?.text || '';
  }
  const directTextPart = [...contents].reverse().find((c: any) => typeof c?.text === 'string');
  return directTextPart?.text || '';
}

/**
 * Normalize multi-turn history + current user turn into valid alternating @google/genai Content[]
 */
function buildGeminiContentsWithHistory(
  history: unknown,
  currentPayload: string | any[]
): string | any[] {
  if (!Array.isArray(history) || history.length === 0) {
    return currentPayload;
  }

  const sanitizedTurns: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of history.slice(-10)) {
    if (!item || typeof item !== 'object') continue;
    const rawRole = (item as any).role;
    const rawText = (item as any).text;
    if (typeof rawText !== 'string') continue;
    const cleanedText = rawText
      .replace(/\[\[(NAVIGATE|CONTROL|CONCEPT):\s*[^\]]+\]\]/g, '')
      .trim()
      .slice(0, 3500);
    if (!cleanedText) continue;

    const mappedRole: 'user' | 'model' =
      rawRole === 'assistant' || rawRole === 'model' ? 'model' : 'user';

    // Guarantee Gemini starts history on a 'user' turn (skip initial welcome greeting)
    if (sanitizedTurns.length === 0 && mappedRole === 'model') continue;

    const prev = sanitizedTurns[sanitizedTurns.length - 1];
    if (prev && prev.role === mappedRole) {
      prev.parts[0].text += `\n${cleanedText}`;
    } else {
      sanitizedTurns.push({ role: mappedRole, parts: [{ text: cleanedText }] });
    }
  }

  // Ensure the prior history ends on a 'model' turn before appending current user turn
  while (sanitizedTurns.length > 0 && sanitizedTurns[sanitizedTurns.length - 1].role === 'user') {
    sanitizedTurns.pop();
  }

  if (sanitizedTurns.length === 0) {
    return currentPayload;
  }

  const trimmedHistory = sanitizedTurns.slice(-8);
  const currentParts =
    typeof currentPayload === 'string'
      ? [{ text: currentPayload }]
      : Array.isArray(currentPayload)
        ? currentPayload
        : [{ text: String(currentPayload || '') }];

  return [
    ...trimmedHistory,
    {
      role: 'user',
      parts: currentParts,
    },
  ];
}

/**
 * Construct mode-aware system instructions for Nemo AI Physics Tutor
 */
function buildTutorSystemInstruction(opts: {
  tutorMode: 'general' | 'apparatus';
  conceptTitle?: string;
  currentParams?: any;
  safeUserName: string;
  thinkingMode: boolean;
  isVoiceInput: boolean;
  hasScreenImage: boolean;
  includeVoiceNavigator: boolean;
}): string {
  const {
    conceptTitle,
    currentParams,
    safeUserName,
    thinkingMode,
    hasScreenImage,
    includeVoiceNavigator,
  } = opts;

  const studentGreeting = safeUserName
    ? `The student's name is ${safeUserName}. Address them warmly by name when natural.`
    : '';

  const activeSimNote = conceptTitle
    ? `The student currently has the "${conceptTitle}" 3D lab open${currentParams && Object.keys(currentParams).length ? ` (current values: ${JSON.stringify(currentParams)})` : ''}. Reference these live values if they ask about the simulation, and freely answer doubts from ANY other physics chapter as well.`
    : 'You can answer doubts from ANY physics chapter across CBSE Class 11/12, JEE Main, JEE Advanced, and everyday physics.';

  let instruction = `You are Nemo, a calm, friendly, master physics teacher inside the Physics Lab app. ${studentGreeting}

HOW TO TEACH THEORY & FORMAT ANSWERS (VERY IMPORTANT):
1. FIVE-LAYER TEXTBOOK THEORY FLOW (FOR CONCEPT & THEORY QUESTIONS):
   - **Core Intuition**: Open with 1–2 crystal-clear plain sentences + a relatable real-world analogy so the idea clicks instantly.
   - **Physical Mechanism & Validity Limits**: Explain *why* the phenomenon happens microscopically/mechanically AND explicitly state the exact assumptions where the law holds (e.g., inertial frame, small angle $\\theta \\ll 1$, ideal gas, non-relativistic $v \\ll c$, negligible air drag).
   - **Mathematical Formulation & Derivation**: Present laws with clean display math \`$$...$$\`. For multi-step derivations, align equals signs using \`\\begin{aligned} ... \\end{aligned}\`, wrap master results in \`\\boxed{...}\`, and define every symbol + SI unit via \`\\text{...}\` in a compact Markdown table when there are 3+ symbols.
   - **Special / Limiting Cases Table**: Include a crisp Markdown table showing boundary behavior or comparing related laws/processes (using \`:---\`, \`:---:\`, \`---:\`). Keep math inside \`$...$\` and avoid raw unescaped \`|\` inside math cells (use \`\\lvert x \\rvert\` or \`\\| \\vec{v} \\|\`).
   - **Exam Misconceptions & Check-in**: End with concise callouts (\`> **Key Concept:**\`, \`> **Exam Trap:**\`, \`> **Shortcut:**\`, \`> **Summary:**\`) and 1 sharp conceptual check question to test understanding.

2. ADVANCED LATEX PRECISION:
   - Use inline \`$...$\` for symbols/quantities and \`$$...$$\` for display equations.
   - Use \`\\begin{cases} ... \\end{cases}\` for piecewise regimes and \`\\begin{pmatrix} ... \\end{pmatrix}\` for vectors/matrices.
   - Keep prose warm, calm, concise, and scannable — deep physics substance without walls of text.

3. FOR NUMERICALS & DOUBTS:
   - Use clean numbered steps (\`1.\`, \`2.\`, \`3.\`): **Given (with SI units) → Formula → Substitution → Algebra → Boxed Final Answer**.
   - Briefly sanity-check the magnitude/units/limiting case of the final answer.

4. AWARENESS OF THE APP:
   - ${activeSimNote}
   - ${hasScreenImage ? 'A screenshot of the student’s current 3D lab is attached. Look directly at the visual setup, values, vectors, and graphs shown and explain what is happening.' : 'If the student shares a screenshot, examine it carefully and explain what they see.'}
   - You can also control the app and navigate smoothly when asked!

APP FACTS (only mention if asked):
- Founded & engineered by **Sanjay.J** to help students visualize physics and master CBSE & JEE.`;

  if (thinkingMode) {
    instruction += `

EXTRA DEPTH:
- Show the clean step-by-step derivation and one common exam trap to avoid.`;
  }

  if (includeVoiceNavigator) {
    instruction += `

APP CONTROLS & NAVIGATION TAGS (ONLY WHEN THE STUDENT EXPLICITLY ASKS):
- Never emit tags for ordinary physics questions.
- Only include a tag if the student clearly asks to open a page/panel or control the simulation:
  * Pages/Modals: \`[[NAVIGATE: home]]\`, \`[[NAVIGATE: arena]]\`, \`[[NAVIGATE: syllabus]]\`, \`[[NAVIGATE: formula-hub]]\`, \`[[NAVIGATE: pdf]]\`, \`[[NAVIGATE: analytics]]\`
  * Lab Panels: \`[[NAVIGATE: controls]]\`, \`[[NAVIGATE: graphs]]\`, \`[[NAVIGATE: equations]]\`, \`[[NAVIGATE: coaching]]\`, \`[[NAVIGATE: jee]]\`, \`[[NAVIGATE: questions]]\`, \`[[NAVIGATE: 3d]]\`
  * Simulation Controls: \`[[CONTROL: play]]\`, \`[[CONTROL: pause]]\`, \`[[CONTROL: reset]]\`, \`[[CONTROL: vectors]]\`, \`[[CONTROL: grid]]\`, \`[[CONTROL: trajectory]]\`, \`[[CONTROL: focus]]\``;
  }

  return instruction;
}

/**
 * Robust helper to call Gemini API with automatic model cascade, quota-spill handling, and local fallback
 */
async function generateContentWithResilience(
  contents: string | any[],
  options: {
    systemInstruction?: string;
    temperature?: number;
    thinkingMode?: boolean;
    enableWebSearch?: boolean;
  },
  contextInfo: { conceptTitle?: string; currentParams?: any; tutorMode?: 'general' | 'apparatus' }
): Promise<{ text: string; modelUsed: string; isFallback: boolean; webSources?: any[]; searchQueries?: any[] }> {
  const queryText = extractQueryTextFromContents(contents);
  const resolvedMode = contextInfo.tutorMode || 'general';

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      text: buildLocalPhysicsKnowledge(queryText, contextInfo.conceptTitle, contextInfo.currentParams, resolvedMode),
      modelUsed: 'local-physics-engine',
      isFallback: true,
    };
  }

  const ai = getGenAI();
  const modelsToTry = ALL_FLASH_MODELS;

  for (let i = 0; i < modelsToTry.length; i++) {
    const currentModel = modelsToTry[i];
    try {
      const config = buildModelConfig(currentModel, options);

      const response = await ai.models.generateContent({
        model: currentModel,
        contents,
        config,
      });

      const text = response.text || '';
      if (text.trim().length > 0) {
        const groundingChunks = (response.candidates?.[0] as any)?.groundingMetadata?.groundingChunks || [];
        const webSources: Array<{ title: string; uri: string }> = [];
        if (Array.isArray(groundingChunks)) {
          for (const chunk of groundingChunks) {
            if (chunk?.web?.uri) {
              webSources.push({
                title: chunk.web.title || chunk.web.uri,
                uri: chunk.web.uri,
              });
            }
          }
        }
        const searchQueries = (response.candidates?.[0] as any)?.groundingMetadata?.webSearchQueries || [];

        return {
          text,
          modelUsed: currentModel,
          isFallback: false,
          webSources,
          searchQueries,
        };
      }
    } catch (err: any) {
      const isQuota = err?.status === 429 || err?.code === 429 || err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED');
      console.log(`[AI Tutor] Model ${currentModel} ${isQuota ? 'rate-limited (429)' : 'unavailable'}, evaluating next model in cascade...`);
      if (i === 0 && !isQuota) {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
  }

  // Graceful Local Domain Knowledge Engine Fallback (Guarantees zero-failure user experience with full KaTeX math)
  return {
    text: buildLocalPhysicsKnowledge(queryText, contextInfo.conceptTitle, contextInfo.currentParams, resolvedMode),
    modelUsed: 'local-physics-engine',
    isFallback: true,
  };
}

/**
 * Built-in High-Yield Multi-Domain Physics Knowledge Engine (Fallback when API unavailable)
 */
function buildLocalPhysicsKnowledge(
  query: string,
  conceptTitle?: string,
  currentParams?: any,
  tutorMode: 'general' | 'apparatus' = 'general'
): string {
  const q = query.trim();
  const isQuestion = /^(?:what|why|how|when|where|which|who|explain|define|compare|state|calculate|find|solve|is |are |does |do )\b/i.test(q) || /\?\s*$/.test(q);
  const hasExplicitNav = /\b(?:navigate to|go to|take me to|open|switch to|scroll to|launch)\b/i.test(q);

  const isGeneralInfo = /founder|founded|who made|who built|creator|sanjay|aim|motto|specification|about this app/i.test(q);
  const isScreenQuery = /\b(?:inspect|look at|see on|attached)\b.*\b(?:screen|3d|viewport|apparatus)\b/i.test(q);

  // Strict UI navigation & simulation controls (never hijack physics questions!)
  const isNavControls = !isQuestion && hasExplicitNav && /\b(?:controls|parameters|sliders)\b/i.test(q);
  const isNavGraphs = !isQuestion && hasExplicitNav && /\b(?:graphs|analytical graphs|graphs panel)\b/i.test(q);
  const isNavEquations = !isQuestion && hasExplicitNav && /\b(?:equations explorer|equations panel|equations tab)\b/i.test(q);
  const isNavCoaching = !isQuestion && hasExplicitNav && /\b(?:coaching module|coaching notes)\b/i.test(q);
  const isNavQuestions = !isQuestion && hasExplicitNav && /\b(?:practice arena|practice questions)\b/i.test(q);
  const isNavSyllabus = !isQuestion && hasExplicitNav && /\b(?:syllabus directory|cbse syllabus|jee syllabus)\b/i.test(q);
  const isNavFormulaHub = !isQuestion && hasExplicitNav && /\b(?:formula hub|formula directory)\b/i.test(q);
  const isNavPdf = !isQuestion && (hasExplicitNav || /\bdownload\b/i.test(q)) && /\b(?:pdf|formula sheet|cheat sheet)\b/i.test(q);
  const isPlayCmd = !isQuestion && /\b(?:play|start|resume)\s+(?:the\s+)?(?:simulation|sim|animation)\b/i.test(q);
  const isPauseCmd = !isQuestion && /\b(?:pause|stop|freeze)\s+(?:the\s+)?(?:simulation|sim|animation)\b/i.test(q);
  const isResetCmd = !isQuestion && /\b(?:reset|restart)\s+(?:the\s+)?(?:simulation|sim|to t=0)\b/i.test(q);

  const title = conceptTitle || 'JEE Physics Concept';
  const paramInfo = currentParams && Object.keys(currentParams).length > 0
    ? Object.entries(currentParams).map(([k, v]) => `\`${k} = ${v}\``).join(', ')
    : 'standard lab setup';

  if (isGeneralInfo) {
    return `### Hey there! Here's everything about the **JEE 3D Physics Lab**:

- **Founder & Master Architect**: Conceived & engineered by **Sanjay.J** for JEE Main, JEE Advanced, and CBSE students.
- **Aim & Motto**: *"Visualizing Physics, Mastering JEE"* — connecting 3D spatial intuition with rigorous calculus and exam problem solving.
- **Tutor Capabilities**: Switch anytime between **General Physics Chat** (for any physics topic across the entire discipline) and **Live 3D Apparatus Mode** (for real-time simulation inspection).`;
  }

  if (isPlayCmd) {
    return `[[CONTROL: play]]
### ▶️ Simulation Playback Started!
I've started the 3D physics simulation run for **${title}**!`;
  }
  if (isPauseCmd) {
    return `[[CONTROL: pause]]
### ⏸️ Simulation Paused!
I've frozen the 3D simulation for **${title}** so you can inspect the instantaneous state.`;
  }
  if (isResetCmd) {
    return `[[CONTROL: reset]]
### 🔄 Simulation Reset!
Simulation time has been reset back to $t = 0$.`;
  }
  if (isNavControls) {
    return `[[NAVIGATE: controls]]
### 🎛️ Navigated to Parameters & HUD Controls!
Switched to the Controls & HUD panel for **${title}**.`;
  }
  if (isNavGraphs) {
    return `[[NAVIGATE: graphs]]
### 📈 Navigated to Analytical Graphs!
Opening the Real-Time Graphs panel for **${title}**.`;
  }
  if (isNavEquations) {
    return `[[NAVIGATE: equations]]
### 🧮 Navigated to Equations & Formula Explorer!
Opening symbolic KaTeX formulations and interactive calculators for **${title}**.`;
  }
  if (isNavCoaching) {
    return `[[NAVIGATE: coaching]]
### 🎓 Navigated to Coaching Module Notes!
Opening conceptual breakdowns and memory anchors for **${title}**.`;
  }
  if (isNavQuestions) {
    return `[[NAVIGATE: questions]]
### 📝 Navigated to Practice Questions Arena!
Taking you to authentic JEE problems with hints and step-by-step solutions.`;
  }
  if (isNavSyllabus) {
    return `[[NAVIGATE: syllabus]]
### 📚 Navigated to JEE & CBSE Syllabus Directory!
Opening the complete 30-chapter syllabus directory.`;
  }
  if (isNavFormulaHub) {
    return `[[NAVIGATE: formula-hub]]
### 📖 Navigated to Formula & Law Hub!
Opening the global physics laws and formulas directory.`;
  }
  if (isNavPdf) {
    return `[[NAVIGATE: pdf]]
### 📥 Navigated to Downloadable PDF Formula Sheets!
Opening the PDF revision sheet exporter.`;
  }

  // General domain-specific physics responses (covers General Chat & cross-topic questions in Apparatus Mode)
  if (/quantum|heisenberg|uncertainty|schr[oö]dinger|de\s*broglie|wave\s*function|photoelectric|bohr/i.test(q)) {
    return `### Quantum Physics: Core Theory

At atomic scales, energy and momentum are quantized and every particle carries an associated matter wave governed by a complex wavefunction $\\Psi(\\vec{r}, t)$.

$$\\begin{aligned} \\lambda &= \\frac{h}{p} = \\frac{h}{mv}, \\qquad \\Delta x \\cdot \\Delta p \\ge \\frac{\\hbar}{2} = \\frac{h}{4\\pi} \\\\ i\\hbar\\frac{\\partial \\Psi}{\\partial t} &= \\left(-\\frac{\\hbar^2}{2m}\\nabla^2 + V(\\vec{r})\\right)\\Psi \\end{aligned}$$

| Phenomenon | Governing Formula | Key Condition |
| :--- | :---: | :--- |
| **de Broglie Wave** | $\\lambda = \\frac{h}{mv}$ | Measurable when $\\lambda \\sim d$ |
| **Photoelectric Effect** | $K_{\\max} = h\\nu - \\phi_0$ | $\\nu > \\nu_0 = \\phi_0 / h$ |
| **Bohr Orbit Energy** | $E_n = -13.6\\,\\frac{Z^2}{n^2}\\,\\text{eV}$ | Single-electron ions only |
| **Uncertainty Principle** | $\\Delta x\\,\\Delta p \\ge \\frac{\\hbar}{2}$ | Fundamental wave property |

> **Exam Trap:** Increasing light **intensity** raises the number of emitted photoelectrons per second (current), *not* the maximum kinetic energy $K_{\\max}$ — only higher **frequency** $\\nu$ raises $K_{\\max}$.`;
  }

  if (/relativit|lorentz|time dilation|length contraction|einstein|spacetime|mass energy/i.test(q)) {
    return `### Special Relativity: Core Theory

Because the vacuum speed of light $c$ is identical for every inertial observer, space and time intervals mix via the Lorentz factor $\\gamma$.

$$\\begin{aligned} \\gamma &= \\frac{1}{\\sqrt{1 - v^2/c^2}} \\\\ E &= \\gamma m c^2 = \\sqrt{(pc)^2 + (mc^2)^2} \\end{aligned}$$

| Effect | Formula | Classical Limit ($v \\ll c$) |
| :--- | :---: | :--- |
| **Time Dilation** | $\\Delta t = \\gamma\\,\\Delta t_0$ | $\\Delta t \\to \\Delta t_0$ |
| **Length Contraction** | $L = \\frac{L_0}{\\gamma}$ | $L \\to L_0$ |
| **Kinetic Energy** | $K = (\\gamma - 1)mc^2$ | $K \\approx \\frac{1}{2}mv^2$ |

> **Key Concept:** Special relativity holds strictly in **inertial** (non-accelerating) reference frames; proper time $\\Delta t_0$ is always measured in the clock's own rest frame.`;
  }

  if (/thermo|entropy|carnot|adiabatic|isothermal|first law|second law|heat engine|ideal gas/i.test(q)) {
    return `### Thermodynamics & Statistical Physics

Thermodynamics tracks how heat transfer $Q$, mechanical work $W$, and internal energy $U$ govern macroscopic equilibrium and engine efficiency.

$$\\begin{aligned} dQ &= dU + dW = n C_V\\,dT + P\\,dV \\\\ \\eta_{\\text{Carnot}} &= 1 - \\frac{T_{\\text{cold}}}{T_{\\text{hot}}}, \\qquad \\Delta S = \\int \\frac{dQ_{\\text{rev}}}{T} \\ge 0 \\end{aligned}$$

### Process Comparison Table

| Process | Constant | Relation | Work Done ($W$) | First Law |
| :--- | :---: | :---: | :---: | :--- |
| **Isothermal** | $T$ | $PV = \\text{const}$ | $nRT \\ln\\!\\left(\\frac{V_2}{V_1}\\right)$ | $Q = W$ |
| **Adiabatic** | $Q = 0$ | $PV^\\gamma = \\text{const}$ | $\\frac{P_1 V_1 - P_2 V_2}{\\gamma - 1}$ | $\\Delta U = -W$ |
| **Isobaric** | $P$ | $\\frac{V}{T} = \\text{const}$ | $P(V_2 - V_1)$ | $Q = n C_P \\Delta T$ |
| **Isochoric** | $V$ | $\\frac{P}{T} = \\text{const}$ | $0$ | $Q = n C_V \\Delta T$ |

> **Exam Trap:** Always convert temperatures to **Kelvin** ($T(\\text{K}) = t(^\\circ\\text{C}) + 273.15$) before substituting into Carnot efficiency or the ideal gas law $PV = nRT$.

> **Shortcut:** On a $P\\text{-}V$ graph, the adiabatic curve is always **$\\gamma$ times steeper** than the isothermal curve at the same point.`;
  }

  if (/maxwell|gauss|faraday|lenz|ampere|biot|magnetic|electrostatic|electric field|flux|capacitor|induct/i.test(q)) {
    return `### Electromagnetism: Maxwell & Lorentz Theory

Maxwell's equations link electric and magnetic fields directly to charges, currents, and changing flux; the Lorentz force tells charges how to move inside those fields.

$$\\begin{aligned} \\oint \\vec{E}\\cdot d\\vec{A} &= \\frac{Q_{\\text{enc}}}{\\varepsilon_0}, \\qquad &\\oint \\vec{B}\\cdot d\\vec{A} &= 0 \\\\ \\oint \\vec{E}\\cdot d\\vec{\\ell} &= -\\frac{d\\Phi_B}{dt}, \\qquad &\\oint \\vec{B}\\cdot d\\vec{\\ell} &= \\mu_0 I_{\\text{enc}} + \\mu_0\\varepsilon_0\\frac{d\\Phi_E}{dt} \\end{aligned}$$

| Law | Physical Meaning | Primary Use |
| :--- | :--- | :--- |
| **Gauss (E)** | Charges act as electric field sources | Symmetric $\\vec{E}$ (sphere, cylinder, sheet) |
| **Faraday + Lenz** | Changing $\\Phi_B$ induces opposing EMF | Loops, generators, eddy currents |
| **Ampère–Maxwell** | Currents & changing $\\Phi_E$ curl $\\vec{B}$ | Solenoids, toroids, EM waves |
| **Lorentz Force** | $\\vec{F} = q(\\vec{E} + \\vec{v}\\times\\vec{B})$ | Charge trajectories in fields |

> **Exam Trap:** A static magnetic field $\\vec{B}$ does **zero mechanical work** on a free charge because $q(\\vec{v}\\times\\vec{B}) \\perp \\vec{v}$ — it changes direction, never speed.`;
  }

  if (/optic|snell|refract|diffract|interfer|polariz|brewster|ydse|prism|lens|mirror/i.test(q)) {
    return `### Optics & Wave Phenomena: Core Theory

Light follows ray geometry when apertures are much larger than wavelength ($d \\gg \\lambda$), and exhibits interference and diffraction when $d \\sim \\lambda$.

$$\\begin{aligned} n_1\\sin\\theta_1 &= n_2\\sin\\theta_2, \\qquad \\frac{1}{f} = (n - 1)\\!\\left(\\frac{1}{R_1} - \\frac{1}{R_2}\\right) \\\\ \\Delta\\phi &= \\frac{2\\pi}{\\lambda}\\Delta x, \\qquad \\beta = \\frac{\\lambda D}{d} \\end{aligned}$$

| Regime | Constructive Condition | Destructive Condition | Key Note |
| :--- | :---: | :---: | :--- |
| **YDSE Interference** | $\\Delta x = m\\lambda$ | $\\Delta x = (m + \\frac{1}{2})\\lambda$ | Equal fringe width $\\beta$ |
| **Single-Slit Diffraction** | Secondary maxima | $a\\sin\\theta = m\\lambda$ | Central max is $2\\times$ wider |
| **Medium Change ($n>1$)** | $\\lambda' = \\lambda/n$ | $v = c/n$ | Frequency $\\nu$ never changes |

> **Key Concept:** Always verify the Cartesian sign convention along the direction of incident light before substituting $u$, $v$, and $f$ into mirror or lens equations.`;
  }

  if (/gravitation|kepler|orbital|escape velocity|planet|satellite|black hole/i.test(q)) {
    return `### Gravitation & Orbital Mechanics

An inverse-square central force produces zero torque about the focus, so angular momentum $\\vec{L}$ is strictly conserved and orbits stay planar.

$$\\begin{aligned} F &= \\frac{GMm}{r^2}, \\qquad &v_{\\text{orb}} &= \\sqrt{\\frac{GM}{r}}, \\qquad &v_{\\text{esc}} &= \\sqrt{\\frac{2GM}{R}} = \\sqrt{2}\\,v_{\\text{orb}} \\\\ T^2 &= \\frac{4\\pi^2}{GM}a^3, \\qquad &E_{\\text{orbit}} &= K + U = -\\frac{GMm}{2a} \\end{aligned}$$

| Quantity | Circular Orbit ($r$) | Bound Condition |
| :--- | :---: | :--- |
| **Kinetic Energy ($K$)** | $+\\frac{GMm}{2r}$ | Always positive |
| **Potential Energy ($U$)** | $-\\frac{GMm}{r}$ | Reference $U(\\infty) = 0$ |
| **Total Energy ($E$)** | $-\\frac{GMm}{2r}$ | $E < 0$ for bound orbits |

> **Shortcut:** Escape velocity equals $\\sqrt{2}$ times low-orbit velocity, and $K = -E = -U/2$ is a 1-line check for every circular orbit problem.`;
  }

  // Apparatus-specific or derivation/shortcut local fallback
  const isDerivation = /\b(?:derive|derivation|calculus|proof|step)\b/i.test(q);
  const isShortcut = /\b(?:shortcut|trick|trap|mistake|exam tip)\b/i.test(q);

  if (tutorMode === 'apparatus' || isScreenQuery) {
    if (isDerivation) {
      return `### 📐 Calculus Derivation Framework: ${title}

With current parameters (${paramInfo}):
$$\\sum F_x = m\\frac{d^2 x}{dt^2} = mv\\frac{dv}{dx} \\implies \\frac{1}{2}mv^2 - \\frac{1}{2}mv_0^2 = \\int_{x_0}^{x} F\\,dx$$

> **JEE Tip:** Always verify extreme limiting cases ($t \\to 0$, friction $\\to 0$, or angle $\\to 90^\\circ$) to confirm algebraic symmetry.`;
    }
    if (isShortcut) {
      return `### ⚡ High-Yield Strategy & Traps for ${title}

- **Dimensionless Ratios**: Express quantities as dimensionless ratios whenever comparing two setups so common constants cancel immediately.
- **Reference Frame Check**: In non-inertial accelerating frames, always include the pseudo-force $-m\\vec{a}_0$ in your Free Body Diagram.
$$E_{\\text{total}} = \\frac{1}{2}mv^2 + U(r) = \\text{constant}$$`;
    }
    return `### 🔬 Live Apparatus Physics Breakdown: ${title}

Active setup (${paramInfo}):
$$\\vec{F}_{\\text{net}} = \\frac{d\\vec{p}}{dt}, \\qquad W_{\\text{net}} = \\Delta K, \\qquad \\vec{\\tau} = \\frac{d\\vec{L}}{dt}$$

1. **Resolve Axes Smartly**: Pick coordinate axes along and perpendicular to acceleration so components decouple cleanly.
2. **Conservation Check**: Identify conserved scalars (energy) and vectors (momentum/angular momentum) along zero-force directions.
3. Ask me about **any other physics topic** too — I'm ready across Mechanics, E&M, Optics, Thermo, and Modern Physics!`;
  }

  return `### First-Principles Physics Framework

Let's break your question down from fundamental conservation laws and symmetry so it clicks intuitively!

| Pillar | Master Equation | When to Use |
| :--- | :---: | :--- |
| **Dynamics** | $\\vec{F}_{\\text{net}} = \\frac{d\\vec{p}}{dt}$ | Forces, acceleration, constraints |
| **Energy** | $W_{\\text{nc}} = \\Delta K + \\Delta U$ | Speed from position without time |
| **Rotation** | $\\vec{\\tau}_{\\text{net}} = \\frac{d\\vec{L}}{dt}$ | Torque, rolling, orbital motion |
| **Fields & Quanta** | $E = h\\nu,\\; \\lambda = \\frac{h}{p}$ | Waves, photons, atomic scales |

$$\\boxed{E_{\\text{total}} = K + U = \\text{constant} \\quad (\\text{when } W_{\\text{nc}} = 0)}$$

> **Key Concept:** Ask me any numerical, derivation, comparison table, or CBSE/JEE doubt from **any chapter in physics**, and I'll walk through it step by step.`;
}

// 1. Health check & Cloud Run readiness probes
app.get(['/healthz', '/ping', '/api/health', '/_ah/health', '/ready', '/health'], (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'jee-3d-physics-lab',
    primaryModel: PRIMARY_FLASH_MODEL,
    secondaryModel: SECONDARY_FLASH_MODEL,
    tertiaryModel: TERTIARY_FLASH_MODEL,
    ttsModel: TTS_MODEL,
    timestamp: new Date().toISOString(),
  });
});

app.head(['/healthz', '/ping', '/api/health', '/_ah/health', '/ready', '/health', '/'], (_req, res) => {
  res.status(200).end();
});

// 2. Advanced Nemo AI Physics Tutor & Hands-Free Vision Copilot
app.post('/api/ai/ask-doubt', async (req, res) => {
  try {
    const {
      question,
      conceptTitle,
      currentParams,
      tutorMode = 'general',
      history = [],
      thinkingMode = false,
      enableWebSearch = false,
      isVoiceInput = false,
      userName = '',
      screenImage,
    } = req.body;

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question or prompt is required' });
    }

    const safeUserName = sanitizeUserName(userName);
    const resolvedTutorMode: 'general' | 'apparatus' = tutorMode === 'apparatus' ? 'apparatus' : 'general';
    const hasScreenImage = Boolean(screenImage && typeof screenImage === 'string' && screenImage.includes('base64,'));

    const systemInstruction = buildTutorSystemInstruction({
      tutorMode: resolvedTutorMode,
      conceptTitle,
      currentParams,
      safeUserName,
      thinkingMode: !!thinkingMode,
      isVoiceInput: !!isVoiceInput,
      hasScreenImage,
      includeVoiceNavigator: false,
    });

    // Build multimodal contents payload if screen snapshot is attached
    let currentPayload: any = question;
    if (hasScreenImage) {
      const mimeType = screenImage.substring(screenImage.indexOf(':') + 1, screenImage.indexOf(';')) || 'image/jpeg';
      const base64Data = screenImage.split('base64,')[1];
      currentPayload = [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `[LIVE SCREEN SNAPSHOT ATTACHED: Inspect what is visually rendered on the student's 3D physics lab screen right now, including apparatus, trajectory, vectors, angles, graphs, and HUD metrics, and answer with direct visual reference to what you see]\n\nStudent Doubt/Command: ${question}`,
        },
      ];
    }

    const contentsPayload = buildGeminiContentsWithHistory(history, currentPayload);

    const result = await generateContentWithResilience(
      contentsPayload,
      {
        systemInstruction,
        thinkingMode,
        enableWebSearch,
        temperature: thinkingMode ? 0.4 : 0.3,
      },
      { conceptTitle, currentParams, tutorMode: resolvedTutorMode }
    );

    res.json({
      text: result.text,
      tutorModeUsed: resolvedTutorMode,
      thinkingModeActive: !!thinkingMode,
      webSearchActive: !!enableWebSearch && !result.isFallback,
      webSources: result.webSources || [],
      searchQueries: result.searchQueries || [],
      modelUsed: result.modelUsed,
      isFallback: result.isFallback,
    });
  } catch (error: any) {
    console.error('Error generating AI response:', error);
    const resolvedTutorMode: 'general' | 'apparatus' = req.body?.tutorMode === 'apparatus' ? 'apparatus' : 'general';
    const fallbackText = buildLocalPhysicsKnowledge(
      req.body?.question || '',
      req.body?.conceptTitle,
      req.body?.currentParams,
      resolvedTutorMode
    );
    res.json({
      text: fallbackText,
      tutorModeUsed: resolvedTutorMode,
      thinkingModeActive: false,
      webSearchActive: false,
      webSources: [],
      searchQueries: [],
      modelUsed: 'local-physics-engine',
      isFallback: true,
    });
  }
});

// 2b. High-performance Stream-based Nemo AI Tutor & Voice Copilot (SSE)
app.post('/api/ai/ask-stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let isClientConnected = true;
  res.on('close', () => {
    if (!res.writableEnded) {
      isClientConnected = false;
    }
  });

  const safeWrite = (data: string): boolean => {
    if (!isClientConnected || res.writableEnded) return false;
    try {
      res.write(data);
      return true;
    } catch {
      isClientConnected = false;
      return false;
    }
  };

  const safeEnd = () => {
    if (!res.writableEnded) {
      try {
        res.end();
      } catch {}
    }
  };

  const {
    question,
    conceptTitle,
    currentParams,
    tutorMode = 'general',
    history = [],
    thinkingMode = false,
    enableWebSearch = false,
    isVoiceInput = false,
    userName,
    screenImage,
  } = req.body || {};

  if (!question || typeof question !== 'string' || !question.trim()) {
    safeWrite(`data: ${JSON.stringify({ error: 'Question is required', done: true })}\n\n`);
    return safeEnd();
  }

  const safeUserName = sanitizeUserName(userName);
  const resolvedTutorMode: 'general' | 'apparatus' = tutorMode === 'apparatus' ? 'apparatus' : 'general';
  const hasScreenImage = Boolean(screenImage && typeof screenImage === 'string' && screenImage.includes('base64,'));

  const systemInstruction = buildTutorSystemInstruction({
    tutorMode: resolvedTutorMode,
    conceptTitle,
    currentParams,
    safeUserName,
    thinkingMode: !!thinkingMode,
    isVoiceInput: !!isVoiceInput,
    hasScreenImage,
    includeVoiceNavigator: true,
  });

  // Build multimodal contents payload if screen snapshot is attached
  let currentPayload: any = question;
  if (hasScreenImage) {
    const mimeType = screenImage.substring(screenImage.indexOf(':') + 1, screenImage.indexOf(';')) || 'image/jpeg';
    const base64Data = screenImage.split('base64,')[1];
    currentPayload = [
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
      {
        text: `[LIVE SCREEN SNAPSHOT ATTACHED: Inspect what is visually rendered on the student's 3D physics lab screen right now, including apparatus, trajectory, vectors, angles, graphs, and HUD metrics, and answer with direct visual reference to what you see]\n\nStudent Doubt/Command: ${question}`,
      },
    ];
  }

  const contentsPayload = buildGeminiContentsWithHistory(history, currentPayload);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const fallbackText = buildLocalPhysicsKnowledge(question, conceptTitle, currentParams, resolvedTutorMode);
    const words = fallbackText.split(' ');
    for (let i = 0; i < words.length; i += 4) {
      if (!isClientConnected) break;
      const chunk = words.slice(i, i + 4).join(' ') + ' ';
      safeWrite(`data: ${JSON.stringify({ chunk })}\n\n`);
      await new Promise((r) => setTimeout(r, 20));
    }
    safeWrite(`data: ${JSON.stringify({ done: true, isFallback: true, tutorModeUsed: resolvedTutorMode, modelUsed: 'local-physics-engine' })}\n\n`);
    return safeEnd();
  }

  try {
    const ai = getGenAI();
    const modelsToTry = ALL_FLASH_MODELS;
    let streamOpened = false;
    let streamEmittedChunks = 0;

    for (let i = 0; i < modelsToTry.length; i++) {
      if (!isClientConnected) break;
      const currentModel = modelsToTry[i];
      try {
        const config = buildModelConfig(currentModel, {
          systemInstruction,
          thinkingMode,
          enableWebSearch,
          temperature: thinkingMode ? 0.4 : 0.3,
        });

        const responseStream = await ai.models.generateContentStream({
          model: currentModel,
          contents: contentsPayload,
          config,
        });

        let fullText = '';
        const webSources: Array<{ title: string; uri: string }> = [];

        for await (const chunk of responseStream) {
          if (!isClientConnected) break;
          streamOpened = true;
          streamEmittedChunks++;
          const chunkText = chunk.text;
          if (chunkText) {
            fullText += chunkText;
            safeWrite(`data: ${JSON.stringify({ chunk: chunkText })}\n\n`);
          }
          const groundingChunks = (chunk.candidates?.[0] as any)?.groundingMetadata?.groundingChunks;
          if (Array.isArray(groundingChunks)) {
            for (const gc of groundingChunks) {
              if (gc?.web?.uri) {
                webSources.push({ title: gc.web.title || gc.web.uri, uri: gc.web.uri });
              }
            }
          }
        }

        if (fullText.trim().length > 0) {
          safeWrite(
            `data: ${JSON.stringify({
              done: true,
              fullText,
              webSources,
              tutorModeUsed: resolvedTutorMode,
              modelUsed: currentModel,
              isFallback: false,
            })}\n\n`
          );
          return safeEnd();
        }
      } catch (err: any) {
        const isQuota = err?.status === 429 || err?.code === 429 || err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED');
        console.log(`[AI Tutor Stream] Model ${currentModel} ${isQuota ? 'rate-limited (429)' : 'unavailable'}, evaluating next model in cascade...`);

        // If chunks were already written to the SSE response before failure, terminate stream cleanly
        if (streamOpened && streamEmittedChunks > 3) {
          safeWrite(`data: ${JSON.stringify({ done: true, isFallback: true, tutorModeUsed: resolvedTutorMode })}\n\n`);
          return safeEnd();
        }
      }
    }

    // Gracefully stream local domain knowledge base if all remote models encountered quota limits
    if (isClientConnected) {
      const fallbackText = buildLocalPhysicsKnowledge(question, conceptTitle, currentParams, resolvedTutorMode);
      const words = fallbackText.split(' ');
      for (let i = 0; i < words.length; i += 4) {
        if (!isClientConnected) break;
        const chunk = words.slice(i, i + 4).join(' ') + ' ';
        safeWrite(`data: ${JSON.stringify({ chunk })}\n\n`);
        await new Promise((r) => setTimeout(r, 20));
      }
      safeWrite(`data: ${JSON.stringify({ done: true, isFallback: true, tutorModeUsed: resolvedTutorMode, modelUsed: 'local-physics-engine' })}\n\n`);
    }
    safeEnd();
  } catch (err: any) {
    if (isClientConnected) {
      const fallbackText = buildLocalPhysicsKnowledge(question, conceptTitle, currentParams, resolvedTutorMode);
      safeWrite(`data: ${JSON.stringify({ chunk: fallbackText, done: true, isFallback: true, tutorModeUsed: resolvedTutorMode })}\n\n`);
    }
    safeEnd();
  }
});

// 3. Low-latency Step-by-Step Question Hint & Breakdown
app.post('/api/ai/hint', async (req, res) => {
  try {
    const { questionText, options, conceptTitle, thinkingMode = false } = req.body;

    const prompt = `Give a concise, high-yield 2-step intuitive hint for this JEE Physics problem without directly revealing the final option letter, so the student learns the conceptual path:
Question: ${questionText}
Options: ${JSON.stringify(options || [])}
Concept: ${conceptTitle || ''}`;

    const result = await generateContentWithResilience(
      prompt,
      {
        systemInstruction: 'You are an encouraging JEE Physics mentor providing crisp, high-yield conceptual hints with KaTeX equations.',
        temperature: 0.2,
        thinkingMode,
      },
      { conceptTitle, currentParams: {} }
    );

    const hint = result.text || 'Focus on balancing the normal, gravitational, and frictional force components.';
    res.json({ hint, isFallback: result.isFallback });
  } catch (error: any) {
    console.error('Error generating hint:', error);
    res.json({
      hint: 'Apply conservation of mechanical energy and analyze instantaneous equilibrium conditions.',
      isFallback: true,
    });
  }
});

// 3b. Real-Time JEE 2015-2026 Question Generator & Real Exam Discovery
app.post('/api/jee/generate-questions', async (req, res) => {
  try {
    const {
      chapterTitle = 'Mechanics',
      chapterId = 'rotational-motion',
      topic = '',
      exam = 'All',
      year = '2024',
      era = 'recent',
      count = 3,
    } = req.body || {};

    const systemInstruction = `You are the master JEE Physics question setter and curator for JEE Main & Advanced.
Your mission is to provide authentic, mathematically precise physics problems from the specified year range (2015 to 2026) for ${chapterTitle} (Topic: ${topic || 'Comprehensive'}).
If the requested year is 2025 or 2026, include authentic recent shifts or high-yield NTA predicted problems following the latest paper patterns.

FORMAT REQUIREMENTS:
Return valid JSON matching this schema:
{
  "questions": [
    {
      "id": "gen-${Date.now()}-1",
      "chapterId": "${chapterId}",
      "chapterTitle": "${chapterTitle}",
      "topic": "Topic Name",
      "exam": "JEE Main" or "JEE Advanced",
      "year": 2024,
      "sessionOrPaper": "Jan 31 Shift 2" or "Paper 1",
      "isPredicted2026": false,
      "difficulty": "Medium" | "Hard" | "Advanced",
      "questionType": "single_correct",
      "statement": "Question statement in clear English with KaTeX math enclosed in $...$ for inline or $$...$$ for block",
      "options": [
        { "id": "A", "text": "$option A$" },
        { "id": "B", "text": "$option B$" },
        { "id": "C", "text": "$option C$" },
        { "id": "D", "text": "$option D$" }
      ],
      "correctAnswer": "A",
      "hint": "High-yield clue without spoiling",
      "stepByStepSolution": [
        "1. First principles equation...",
        "2. Calculus integration step...",
        "3. Final answer calculation..."
      ],
      "keyConcept": "Core physical theorem name",
      "examTrap": "Common student pitfall",
      "shortcutTrick": "30-second trick if applicable"
    }
  ]
}`;

    const safeCount = Math.min(10, Math.max(1, Number(count) || 3));
    const prompt = `Generate ${safeCount} authentic, challenging JEE Physics questions for chapter: "${chapterTitle}", topic: "${topic || 'All Topics'}", target year: ${year || '2024'} (Era: ${era}), exam level: ${exam}. Ensure step-by-step calculus derivations and publication-grade KaTeX formulas.`;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json({ questions: [], isFallback: true });
    }

    const ai = getGenAI();
    let text = '';
    for (const model of ALL_FLASH_MODELS) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Timeout on ${model}`)), 12000)
        );
        const config = buildModelConfig(model, {
          systemInstruction,
          temperature: 0.3,
          responseMimeType: 'application/json',
        });
        const response = await Promise.race([
          ai.models.generateContent({
            model,
            contents: prompt,
            config,
          }),
          timeoutPromise,
        ]);
        if (response.text && response.text.trim()) {
          text = response.text;
          break;
        }
      } catch (err: any) {
        console.warn(`[JEE Question Gen] Model ${model} failed, trying fallback:`, err?.status || err?.message || 'error');
      }
    }
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
        } catch {}
      }
    }

    if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
      return res.json({ questions: parsed.questions, isFallback: false });
    }

    res.json({ questions: [], isFallback: true });
  } catch (error) {
    console.error('Error generating JEE questions:', error);
    res.json({ questions: [], isFallback: true });
  }
});

/**
 * Procedural Physics Problem Generator
 * Generates mathematically rigorous JEE practice questions from real simulation parameters
 * Used when offline, during network latency, or if API quotas are saturated.
 */
function generateProceduralQuestion(
  conceptTitle: string = 'JEE Physics',
  currentParams: Record<string, number> = {},
  difficulty: 'Easy' | 'JEE Main' | 'JEE Advanced' = 'JEE Main'
): any {
  const titleLower = (conceptTitle || '').toLowerCase();
  const id = `ai-gen-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  // 1. Projectile Motion
  if (titleLower.includes('projectile') || (currentParams.velocity !== undefined && currentParams.angle !== undefined)) {
    const v0 = Number(currentParams.velocity ?? currentParams.v ?? 20);
    const theta = Number(currentParams.angle ?? currentParams.theta ?? 45);
    const g = Number(currentParams.gravity ?? 9.8);
    const rad = (theta * Math.PI) / 180;
    const sinT = Math.sin(rad);
    const sin2T = Math.sin(2 * rad);

    const isRange = Math.random() > 0.5;
    if (isRange) {
      const R = (v0 * v0 * sin2T) / g;
      const R_val = parseFloat(R.toFixed(1));
      const trap1 = parseFloat(((v0 * v0 * sinT * sinT) / (2 * g)).toFixed(1));
      const trap2 = parseFloat((R * 0.5).toFixed(1));
      const trap3 = parseFloat((R * 1.5).toFixed(1));
      const options = [
        `$${R_val}\\,\\text{m}$`,
        `$${trap1}\\,\\text{m}$`,
        `$${trap2}\\,\\text{m}$`,
        `$${trap3}\\,\\text{m}$`,
      ];
      return {
        id,
        type: 'mcq',
        difficulty,
        question: `A particle is projected from horizontal ground with the active simulation launch speed $v_0 = ${v0}\\,\\text{m/s}$ at an elevation angle of $\\theta = ${theta}^\\circ$ under gravity $g = ${g}\\,\\text{m/s}^2$. What is the total horizontal range $R$ of the trajectory?`,
        options,
        correctAnswer: 0,
        numericalAnswer: R_val,
        tolerance: 0.2,
        explanation: `The horizontal range is determined by combining the horizontal velocity component $v_{0x} = v_0\\cos\\theta$ with the total time of flight $T = \\frac{2v_0\\sin\\theta}{g}$:\n\n$$R = v_{0x} \\cdot T = (v_0\\cos\\theta)\\left(\\frac{2v_0\\sin\\theta}{g}\\right) = \\frac{v_0^2\\sin(2\\theta)}{g}$$\n\nSubstituting our active parameter values ($v_0 = ${v0}\\,\\text{m/s}$, $\\theta = ${theta}^\\circ$, $g = ${g}\\,\\text{m/s}^2$):\n\n$$R = \\frac{(${v0})^2 \\cdot \\sin(${2 * theta}^\\circ)}{${g}} = ${R_val}\\,\\text{m}$$`,
        formulaUsed: 'R = \\frac{v_0^2 \\sin(2\\theta)}{g}',
        isDynamic: true,
        source: 'AI Physics Tutor (Procedural Engine)',
        paramSnapshot: currentParams,
      };
    } else {
      const H = (v0 * v0 * sinT * sinT) / (2 * g);
      const H_val = parseFloat(H.toFixed(1));
      const trap1 = parseFloat(((v0 * v0 * sin2T) / g).toFixed(1));
      const trap2 = parseFloat((H * 2).toFixed(1));
      const trap3 = parseFloat((H * 0.5).toFixed(1));
      const options = [
        `$${trap1}\\,\\text{m}$`,
        `$${H_val}\\,\\text{m}$`,
        `$${trap2}\\,\\text{m}$`,
        `$${trap3}\\,\\text{m}$`,
      ];
      return {
        id,
        type: 'mcq',
        difficulty,
        question: `For the current apparatus parameters ($v_0 = ${v0}\\,\\text{m/s}$, $\\theta = ${theta}^\\circ$, $g = ${g}\\,\\text{m/s}^2$), what is the maximum vertical apex height $H_{\\max}$ attained above the launch plane?`,
        options,
        correctAnswer: 1,
        numericalAnswer: H_val,
        tolerance: 0.2,
        explanation: `At the highest apex point of the projectile trajectory, the vertical velocity component vanishes ($v_y = 0$).\n\nUsing the kinematic relation $v_y^2 = (v_0\\sin\\theta)^2 - 2gH_{\\max}$:\n\n$$H_{\\max} = \\frac{v_0^2 \\sin^2\\theta}{2g}$$\n\nSubstituting values: $H_{\\max} = \\frac{(${v0})^2 \\cdot \\sin^2(${theta}^\\circ)}{2 \\times ${g}} = ${H_val}\\,\\text{m}$.`,
        formulaUsed: 'H_{\\max} = \\frac{v_0^2 \\sin^2\\theta}{2g}',
        isDynamic: true,
        source: 'AI Physics Tutor (Procedural Engine)',
        paramSnapshot: currentParams,
      };
    }
  }

  // 2. Inclined Plane & Friction
  if (titleLower.includes('incline') || titleLower.includes('friction') || currentParams.friction !== undefined || currentParams.angle !== undefined) {
    const theta = Number(currentParams.angle ?? 30);
    const mu = Number(currentParams.friction ?? currentParams.mu ?? 0.25);
    const m = Number(currentParams.mass ?? currentParams.m ?? 2);
    const g = 9.8;
    const rad = (theta * Math.PI) / 180;
    const sinT = Math.sin(rad);
    const cosT = Math.cos(rad);

    const aRaw = g * (sinT - mu * cosT);
    const a = aRaw > 0 ? parseFloat(aRaw.toFixed(2)) : 0;
    const trap1 = parseFloat((g * sinT).toFixed(2));
    const trap2 = parseFloat((g * (sinT + mu * cosT)).toFixed(2));
    const trap3 = parseFloat((mu * g * cosT).toFixed(2));

    const options = [
      `$${a}\\,\\text{m/s}^2$`,
      `$${trap1}\\,\\text{m/s}^2$`,
      `$${trap2}\\,\\text{m/s}^2$`,
      `$${trap3}\\,\\text{m/s}^2$`,
    ];

    return {
      id,
      type: 'mcq',
      difficulty,
      question: `A block of mass $m = ${m}\\,\\text{kg}$ is released on an incline of angle $\\theta = ${theta}^\\circ$ with kinetic friction coefficient $\\mu_k = ${mu}$. With $g = 9.8\\,\\text{m/s}^2$, find the net downward acceleration $a$ along the incline.`,
      options,
      correctAnswer: 0,
      numericalAnswer: a,
      tolerance: 0.1,
      explanation: `Resolving forces parallel and perpendicular to the inclined surface:\n\n1. Normal reaction: $N = mg\\cos\\theta$\n2. Kinetic friction opposing motion: $f_k = \\mu_k N = \\mu_k mg\\cos\\theta$\n3. Downward driving component: $F_g = mg\\sin\\theta$\n\nApplying Newton's Second Law:\n\n$$m \\cdot a = mg\\sin\\theta - \\mu_k mg\\cos\\theta \\implies a = g(\\sin\\theta - \\mu_k\\cos\\theta)$$\n\nSubstituting: $a = 9.8 \\cdot (\\sin(${theta}^\\circ) - ${mu}\\cos(${theta}^\\circ)) = ${a}\\,\\text{m/s}^2$.`,
      formulaUsed: 'a = g(\\sin\\theta - \\mu_k\\cos\\theta)',
      isDynamic: true,
      source: 'AI Physics Tutor (Procedural Engine)',
      paramSnapshot: currentParams,
    };
  }

  // 3. Simple Harmonic Motion / Pendulum / Spring
  if (titleLower.includes('shm') || titleLower.includes('pendulum') || titleLower.includes('spring') || titleLower.includes('oscillation')) {
    const L = Number(currentParams.length ?? currentParams.L ?? 1.0);
    const m = Number(currentParams.mass ?? currentParams.m ?? 1.0);
    const k = Number(currentParams.springConstant ?? currentParams.k ?? 40);
    const g = 9.8;

    if (titleLower.includes('spring')) {
      const omega = Math.sqrt(k / m);
      const T = (2 * Math.PI) / omega;
      const T_val = parseFloat(T.toFixed(2));
      const trap1 = parseFloat(((2 * Math.PI) * Math.sqrt(m / (2 * k))).toFixed(2));
      const trap2 = parseFloat((1 / T_val).toFixed(2));
      const trap3 = parseFloat((2 * Math.PI * Math.sqrt(k / m)).toFixed(2));

      return {
        id,
        type: 'mcq',
        difficulty,
        question: `A block of mass $m = ${m}\\,\\text{kg}$ is attached to a spring of force constant $k = ${k}\\,\\text{N/m}$ performing horizontal SHM. What is the time period $T$ of oscillation?`,
        options: [
          `$${trap2}\\,\\text{s}$`,
          `$${T_val}\\,\\text{s}$`,
          `$${trap1}\\,\\text{s}$`,
          `$${trap3}\\,\\text{s}$`,
        ],
        correctAnswer: 1,
        numericalAnswer: T_val,
        tolerance: 0.05,
        explanation: `The equation of motion for a mass-spring system is $m\\frac{d^2x}{dt^2} + kx = 0$, giving angular frequency $\\omega = \\sqrt{\\frac{k}{m}}$.\n\nThe fundamental time period of oscillation is:\n\n$$T = \\frac{2\\pi}{\\omega} = 2\\pi \\sqrt{\\frac{m}{k}}$$\n\nSubstituting active values ($m = ${m}\\,\\text{kg}, k = ${k}\\,\\text{N/m}$):\n\n$$T = 2\\pi \\sqrt{\\frac{${m}}{${k}}} = ${T_val}\\,\\text{s}$$`,
        formulaUsed: 'T = 2\\pi \\sqrt{\\frac{m}{k}}',
        isDynamic: true,
        source: 'AI Physics Tutor (Procedural Engine)',
        paramSnapshot: currentParams,
      };
    } else {
      const T = 2 * Math.PI * Math.sqrt(L / g);
      const T_val = parseFloat(T.toFixed(2));
      const trap1 = parseFloat((2 * Math.PI * Math.sqrt(g / L)).toFixed(2));
      const trap2 = parseFloat((Math.PI * Math.sqrt(L / g)).toFixed(2));
      const trap3 = parseFloat((2 * Math.PI * Math.sqrt((2 * L) / g)).toFixed(2));

      return {
        id,
        type: 'mcq',
        difficulty,
        question: `A simple pendulum of effective length $L = ${L}\\,\\text{m}$ undergoes small-amplitude oscillations under local gravity $g = ${g}\\,\\text{m/s}^2$. Calculate its periodic time $T$.`,
        options: [
          `$${T_val}\\,\\text{s}$`,
          `$${trap1}\\,\\text{s}$`,
          `$${trap2}\\,\\text{s}$`,
          `$${trap3}\\,\\text{s}$`,
        ],
        correctAnswer: 0,
        numericalAnswer: T_val,
        tolerance: 0.05,
        explanation: `For small angular displacements $\\sin\\theta \\approx \\theta$, restoring torque is $\\tau = -mgL\\theta = I\\alpha = mL^2\\frac{d^2\\theta}{dt^2}$.\n\nThus $\\frac{d^2\\theta}{dt^2} + \\frac{g}{L}\\theta = 0$, yielding:\n\n$$T = 2\\pi \\sqrt{\\frac{L}{g}} = 2\\pi \\sqrt{\\frac{${L}}{${g}}} = ${T_val}\\,\\text{s}$$`,
        formulaUsed: 'T = 2\\pi \\sqrt{\\frac{L}{g}}',
        isDynamic: true,
        source: 'AI Physics Tutor (Procedural Engine)',
        paramSnapshot: currentParams,
      };
    }
  }

  // 4. Universal Fallback
  const paramEntries = Object.entries(currentParams);
  const paramDesc = paramEntries.length > 0
    ? paramEntries.map(([k, v]) => `$${k} = ${v}$`).join(', ')
    : 'calibrated laboratory settings';

  const firstParam = paramEntries[0] || ['magnitude', 10];

  return {
    id,
    type: 'mcq',
    difficulty,
    question: `In the active apparatus for **${conceptTitle}**, active operational parameters are configured as ${paramDesc}. Assuming ideal conservative boundary conditions, if parameter $${firstParam[0]}$ is doubled while keeping other independent variables locked, by what factor does the associated quadratic stored energy or work scale?`,
    options: [
      `Quadruples (factor of $4$)`,
      `Doubles (factor of $2$)`,
      `Increases by $\\sqrt{2}$`,
      `Remains invariant ($1$)`,
    ],
    correctAnswer: 0,
    numericalAnswer: 4,
    tolerance: 0,
    explanation: `In standard quadratic mechanical and field potentials ($E \\propto x^2$, $K = \\frac{1}{2}mv^2$, or $U = \\frac{1}{2}kx^2 = \\frac{1}{2}CV^2$):\n\n$$E_2 = k(2x)^2 = 4 \\cdot \\left(\\frac{1}{2}kx^2\\right) = 4E_1$$\n\nHence doubling the active characteristic variable scales the total quadratic quantity by a factor of $2^2 = 4$.`,
    formulaUsed: 'E \\propto (\\text{parameter})^2',
    isDynamic: true,
    source: 'AI Physics Tutor (Procedural Engine)',
    paramSnapshot: currentParams,
  };
}

// 4. AI Custom Question Generator based on Active Concept Physical Parameters
app.post('/api/ai/generate-question', async (req, res) => {
  try {
    const {
      conceptTitle = 'JEE Physics',
      currentParams = {},
      difficulty = 'JEE Main',
      userName = '',
    } = req.body;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const proceduralQ = generateProceduralQuestion(conceptTitle, currentParams, difficulty);
      return res.json({ question: proceduralQ, isFallback: true, modelUsed: 'procedural-physics-engine' });
    }

    const ai = getGenAI();
    const modelsToTry = ALL_FLASH_MODELS;

    const safeUserName = sanitizeUserName(userName);
    const prompt = `You are Nemo, the brilliant AI Physics Tutor from 'JEE 3D Physics Lab'. ${safeUserName ? `The student is ${safeUserName}.` : ''}
Generate ONE authentic, mathematically rigorous ${difficulty} level physics practice problem based DIRECTLY on the currently active concept and active simulation parameters.

CONCEPT: "${conceptTitle}"
ACTIVE PHYSICAL PARAMETERS: ${JSON.stringify(currentParams)}

STRICT REQUIREMENTS:
1. PROBLEM STATEMENT:
   - Must explicitly use and reference the active simulation parameter values (${JSON.stringify(currentParams)}).
   - Use crisp LaTeX notation: inline formulas with $...$ and key equations with $$...$$.
   - Must be mathematically sound, solvable in 2-3 minutes, and physically realistic.
2. OPTIONS:
   - Provide exactly 4 distinct multiple-choice options (A, B, C, D) in the 'options' array.
   - Format each option with LaTeX math (e.g. "$25\\,\\text{m/s}$").
   - Exactly one option must be mathematically correct.
   - Include realistic distractors (common student calculation/algebraic mistakes).
3. CORRECT ANSWER:
   - 'correctAnswer' must be the 0-based integer index of the correct option (0 for A, 1 for B, 2 for C, 3 for D).
4. STEP-BY-STEP EXPLANATION:
   - Provide a clear, publication-grade derivation showing how to solve the problem from fundamental physics principles.
5. GOVERNING FORMULA:
   - Provide the key formula in 'formulaUsed' (in LaTeX without wrapping $$).`;

    for (const model of modelsToTry) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Timeout on model ${model}`)), 9500)
        );

        const config = buildModelConfig(model, {
          systemInstruction: 'You are an expert AI physics tutor generating mathematically rigorous JEE Main and Advanced practice questions in structured JSON format.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              type: { type: Type.STRING },
              difficulty: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctAnswer: { type: Type.INTEGER },
              numericalAnswer: { type: Type.NUMBER },
              tolerance: { type: Type.NUMBER },
              explanation: { type: Type.STRING },
              formulaUsed: { type: Type.STRING },
            },
            required: ['question', 'options', 'correctAnswer', 'explanation', 'formulaUsed'],
          },
          temperature: 0.35,
        });

        const responsePromise = ai.models.generateContent({
          model,
          contents: prompt,
          config,
        });

        const response = await Promise.race([responsePromise, timeoutPromise]);

        const text = response.text?.trim() || '';
        if (text) {
          const parsed = JSON.parse(text);
          if (parsed.question && Array.isArray(parsed.options) && parsed.options.length === 4 && typeof parsed.correctAnswer === 'number') {
            const finalQ = {
              id: `ai-custom-${Date.now()}`,
              type: parsed.type || 'mcq',
              difficulty: parsed.difficulty || difficulty,
              question: parsed.question,
              options: parsed.options,
              correctAnswer: parsed.correctAnswer,
              numericalAnswer: parsed.numericalAnswer ?? undefined,
              tolerance: parsed.tolerance ?? 0.1,
              explanation: parsed.explanation,
              formulaUsed: parsed.formulaUsed,
              isDynamic: true,
              source: `AI Tutor (${model})`,
              paramSnapshot: currentParams,
            };
            return res.json({ question: finalQ, isFallback: false, modelUsed: model });
          }
        }
      } catch (err: any) {
        console.warn(`[AI Question Generator] Model ${model} generation failed or quota reached, trying next...`);
      }
    }

    // Fallback to procedural generator if all models failed or quota exceeded
    const fallbackQ = generateProceduralQuestion(conceptTitle, currentParams, difficulty);
    res.json({ question: fallbackQ, isFallback: true, modelUsed: 'procedural-physics-engine' });
  } catch (err: any) {
    console.error('Error in /api/ai/generate-question:', err);
    const fallbackQ = generateProceduralQuestion(req.body?.conceptTitle, req.body?.currentParams, req.body?.difficulty);
    res.json({ question: fallbackQ, isFallback: true, modelUsed: 'procedural-physics-engine' });
  }
});

// 4. Voice Response Generator (Gemini Neural TTS API with native Ursa Voice)
const serverTtsCache = new Map<string, { audioBase64: string; mimeType: string; sampleRate: number; voiceUsed: string }>();

app.post('/api/ai/tts', async (req, res) => {
  try {
    const { text, voice = 'Aoede' } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text to speak is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: 'no_api_key', message: 'Gemini API key not configured' });
    }

    // Clean markdown and LaTeX to make natural-sounding spoken audio
    const spokenText = cleanTextForSpeech(text);
    if (!spokenText) {
      return res.status(400).json({ error: 'empty_text' });
    }

    // Direct Gemini prebuilt voices: 'Aoede', 'Kore', 'Puck', 'Fenrir', 'Zephyr', 'Charon'
    const VALID_VOICES = ['Aoede', 'Kore', 'Puck', 'Fenrir', 'Zephyr', 'Charon'];
    const matchedVoice = VALID_VOICES.find((v) => v.toLowerCase() === (voice || '').toLowerCase());
    const selectedVoice = matchedVoice || 'Kore';

    const serverCacheKey = `${selectedVoice}:${spokenText.slice(0, 300)}`;
    if (serverTtsCache.has(serverCacheKey)) {
      const cached = serverTtsCache.get(serverCacheKey)!;
      return res.json(cached);
    }

    const ttsAi = getTtsGenAI();

    // Cap spoken slice to avoid ultra-long generation delays while preserving full sentence clarity
    const promptText = spokenText.slice(0, 750);

    let lastError: any = null;
    for (const modelToTry of TTS_CANDIDATE_MODELS) {
      try {
        const response = await ttsAi.models.generateContent({
          model: modelToTry,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: promptText,
                },
              ],
            },
          ],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: selectedVoice,
                },
              },
            },
          },
        });

        const parts = response.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p: any) => p?.inlineData?.data);
        const base64Audio = audioPart?.inlineData?.data;
        const mimeType = audioPart?.inlineData?.mimeType || 'audio/pcm;rate=24000';

        if (base64Audio) {
          const result = {
            audioBase64: base64Audio,
            mimeType: mimeType,
            sampleRate: 24000,
            voiceUsed: selectedVoice,
          };

          if (serverTtsCache.size >= 250) {
            const firstKey = serverTtsCache.keys().next().value;
            if (firstKey) serverTtsCache.delete(firstKey);
          }
          serverTtsCache.set(serverCacheKey, result);

          return res.json(result);
        }
      } catch (err: any) {
        lastError = err;
        console.warn(`[AI Tutor TTS] Attempt with model '${modelToTry}' failed (${err?.status || err?.message || 'unknown error'}). Trying next candidate...`);
      }
    }

    console.error('[AI Tutor TTS] Error generating voice:', lastError?.status || lastError?.message || lastError);
    res.status(503).json({ error: 'quota_or_busy', message: 'Voice engine busy, please retry in a moment.' });
  } catch (error: any) {
    console.error('[AI Tutor TTS] Error generating voice:', error?.status || error?.message || error);
    res.status(503).json({ error: 'quota_or_busy', message: 'Voice engine busy, please retry in a moment.' });
  }
});

// 4b. Voice Input Transcriber (Gemini Multimodal Audio to Text)
app.post('/api/ai/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body;
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'Audio data is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured' });
    }

    // Strip data URI prefix if present
    const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
    const cleanMime = (mimeType.split(';')[0] || 'audio/webm').trim();

    const ai = getGenAI();
    const modelsToTry = TRANSCRIBE_MODELS;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    data: cleanBase64,
                    mimeType: cleanMime,
                  },
                },
                {
                  text: 'Transcribe this user speech accurately for a JEE Physics AI doubt tutor. Return ONLY the plain transcribed question or sentence without introductory phrases, timestamps, quotation marks, or formatting.',
                },
              ],
            },
          ],
          config: model.startsWith('gemini-4') ? undefined : { temperature: 0.1 },
        });

        const transcript = response.text?.trim() || '';
        if (transcript) {
          return res.json({ transcript, modelUsed: model });
        }
      } catch (err: any) {
        console.warn(`[AI Transcribe] Model ${model} transcription attempt notice:`, err?.status || err?.message || 'fallback');
      }
    }

    res.status(422).json({ error: 'Could not transcribe speech. Please try speaking again or type your doubt.' });
  } catch (error: any) {
    console.error('Error in /api/ai/transcribe:', error);
    res.status(500).json({ error: error?.message || 'Internal transcription error' });
  }
});

/**
 * Utility to convert raw markdown / LaTeX formulas into natural English phrasing for speech synthesis
 */
function cleanTextForSpeech(input: string): string {
  let cleaned = input;
  // Remove markdown headers
  cleaned = cleaned.replace(/^#+\s+/gm, '');
  // Remove bold / italic markers
  cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, '$1');
  cleaned = cleaned.replace(/\*([^*]+)\*/g, '$1');
  cleaned = cleaned.replace(/`([^`]+)`/g, '$1');
  // Remove blockquotes & trap alerts
  cleaned = cleaned.replace(/>\s*\*\*Trap Alert:\*\*/gi, 'Warning for JEE students:');
  cleaned = cleaned.replace(/>\s*\*\*JEE Shortcut:\*\*/gi, 'JEE shortcut trick:');
  cleaned = cleaned.replace(/>\s*/g, '');
  // Strip internal control/navigation directives
  cleaned = cleaned.replace(/\[\[(NAVIGATE|CONTROL|CONCEPT):\s*[^\]]+\]\]/gi, '');
  // Degrees and angles
  cleaned = cleaned.replace(/\^\\circ\b|\^\\circ/g, ' degrees ');
  cleaned = cleaned.replace(/\\degree\b/g, ' degrees ');
  // Powers (positive and negative)
  cleaned = cleaned.replace(/([a-zA-Z0-9]+)\^2\b/g, '$1 squared');
  cleaned = cleaned.replace(/([a-zA-Z0-9]+)\^3\b/g, '$1 cubed');
  cleaned = cleaned.replace(/([a-zA-Z0-9]+)\^\{-([0-9]+)\}/g, '$1 to the power of minus $2');
  cleaned = cleaned.replace(/([a-zA-Z0-9]+)\^\{([^{}]+)\}/g, '$1 to the power of $2');
  // Trig
  cleaned = cleaned.replace(/\\sin\b/g, ' sine ');
  cleaned = cleaned.replace(/\\cos\b/g, ' cosine ');
  cleaned = cleaned.replace(/\\tan\b/g, ' tangent ');
  // Convert standard physics LaTeX symbols to spoken words
  cleaned = cleaned.replace(/\\theta/g, ' theta ');
  cleaned = cleaned.replace(/\\phi|\\Phi/g, ' phi ');
  cleaned = cleaned.replace(/\\psi|\\Psi/g, ' psi ');
  cleaned = cleaned.replace(/\\omega|\\Omega/g, ' omega ');
  cleaned = cleaned.replace(/\\lambda/g, ' lambda ');
  cleaned = cleaned.replace(/\\mu/g, ' mu ');
  cleaned = cleaned.replace(/\\alpha/g, ' alpha ');
  cleaned = cleaned.replace(/\\beta/g, ' beta ');
  cleaned = cleaned.replace(/\\gamma/g, ' gamma ');
  cleaned = cleaned.replace(/\\sigma/g, ' sigma ');
  cleaned = cleaned.replace(/\\varepsilon|\\epsilon/g, ' epsilon ');
  cleaned = cleaned.replace(/\\Delta/g, ' delta ');
  cleaned = cleaned.replace(/\\propto/g, ' is proportional to ');
  cleaned = cleaned.replace(/\\implies|\\to/g, ' gives ');
  cleaned = cleaned.replace(/\\approx/g, ' approximately equals ');
  cleaned = cleaned.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 over $2');
  cleaned = cleaned.replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1');
  cleaned = cleaned.replace(/\\boxed\{([^}]+)\}/g, '$1');
  cleaned = cleaned.replace(/\$\$([\s\S]*?)\$\$/g, ' equation: $1 ');
  cleaned = cleaned.replace(/\$([^$]+)\$/g, '$1');
  cleaned = cleaned.replace(/[{}\\]/g, ' ');
  // Remove multiple empty lines and collapse spaces
  cleaned = cleaned.replace(/\n\s*\n/g, '. ').replace(/\n/g, ' ').replace(/\s+/g, ' ');
  return cleaned.trim();
}

// 4.5. Server-Side LaTeX-to-PDF Formula Rendering API (with bounded in-memory LRU cache)
type CachedPdfResult = ReturnType<typeof generateServerChapterPdf>;
const MAX_SERVER_PDF_CACHE = 24;
const serverChapterPdfCache = new Map<string, CachedPdfResult>();
let cachedMasterPdf: CachedPdfResult | null = null;

function getCachedChapterPdf(chapterId: string): CachedPdfResult {
  const existing = serverChapterPdfCache.get(chapterId);
  if (existing) {
    // Refresh LRU position
    serverChapterPdfCache.delete(chapterId);
    serverChapterPdfCache.set(chapterId, existing);
    return existing;
  }
  const built = generateServerChapterPdf(chapterId);
  if (serverChapterPdfCache.size >= MAX_SERVER_PDF_CACHE) {
    const oldestKey = serverChapterPdfCache.keys().next().value;
    if (oldestKey !== undefined) serverChapterPdfCache.delete(oldestKey);
  }
  serverChapterPdfCache.set(chapterId, built);
  return built;
}

function getCachedMasterPdf(): CachedPdfResult {
  if (!cachedMasterPdf) {
    cachedMasterPdf = generateServerMasterPdf();
  }
  return cachedMasterPdf;
}

function sendPdfResponse(res: any, pdfResult: CachedPdfResult, disposition: 'inline' | 'attachment') {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${pdfResult.fileName}"`);
  res.setHeader('Content-Length', pdfResult.buffer.length);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('X-Chapter-Name', encodeURIComponent(pdfResult.chapterName));
  res.setHeader('X-Page-Count', pdfResult.pageCount.toString());
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Chapter-Name, X-Page-Count');
  res.send(pdfResult.buffer);
}

app.post('/api/pdf/chapter-formula', (req, res) => {
  try {
    const chapterId = String(req.body?.chapterId || req.query?.chapterId || 'units-dimensions');
    sendPdfResponse(res, getCachedChapterPdf(chapterId), 'attachment');
  } catch (error: any) {
    console.error('Error generating chapter PDF on server:', error);
    res.status(500).json({ error: error?.message || 'Failed to render chapter PDF on server' });
  }
});

app.get('/api/pdf/chapter-formula', (req, res) => {
  try {
    const chapterId = String(req.query?.chapterId || 'units-dimensions');
    sendPdfResponse(res, getCachedChapterPdf(chapterId), 'inline');
  } catch (error: any) {
    console.error('Error serving chapter PDF preview on server:', error);
    res.status(500).json({ error: error?.message || 'Failed to preview chapter PDF on server' });
  }
});

app.post('/api/pdf/master-compendium', (_req, res) => {
  try {
    sendPdfResponse(res, getCachedMasterPdf(), 'attachment');
  } catch (error: any) {
    console.error('Error generating master compendium PDF on server:', error);
    res.status(500).json({ error: error?.message || 'Failed to render master compendium on server' });
  }
});

app.get('/api/pdf/master-compendium', (_req, res) => {
  try {
    sendPdfResponse(res, getCachedMasterPdf(), 'inline');
  } catch (error: any) {
    console.error('Error previewing master compendium PDF on server:', error);
    res.status(500).json({ error: error?.message || 'Failed to preview master compendium on server' });
  }
});

app.post('/api/pdf/preprocess-formula', (req, res) => {
  try {
    const formula = req.body?.formula || '';
    const mode = req.body?.mode || 'equation';
    const wrapped = preprocessAndWrapFormula(formula, mode);
    const unwrapped = unwrapFormula(wrapped);

    res.json({
      original: formula,
      mode,
      wrapped,
      unwrapped,
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'Error pre-processing formula' });
  }
});

// 5. Vite middleware (development) or Static serving (production)
async function startServer() {
  const fallbackDir = typeof __dirname !== 'undefined' && fs.existsSync(path.join(__dirname, 'index.html'))
    ? __dirname
    : path.resolve(process.cwd(), 'dist');
  const distPath = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'))
    ? path.resolve(process.cwd(), 'dist')
    : fallbackDir;
  const indexPath = path.join(distPath, 'index.html');
  const hasDist = fs.existsSync(indexPath);

  const isTsx = process.execArgv.some((a) => a.includes('tsx')) || Boolean(process.env.TSX);
  const isCompiledBundle = typeof __filename !== 'undefined' && (__filename.endsWith('.cjs') || __filename.includes('dist'));
  const isProduction = !isTsx || process.env.NODE_ENV === 'production' || isCompiledBundle;

  // Serve pre-built dist bundle in production; mount live Vite middlewares when running in tsx dev mode
  if (isProduction && hasDist) {
    app.use('/server.cjs', (_req, res) => {
      res.status(404).end();
    });
    app.use(
      express.static(distPath, {
        maxAge: '1y',
        immutable: true,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.json')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/assets/') ||
        /\.(js|mjs|css|map|png|jpg|jpeg|svg|ico|webp|woff|woff2|ttf|json)$/i.test(req.path)
      ) {
        res.status(404).end();
        return;
      }
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Application bundle not found. Please ensure npm run build has completed.');
      }
    });
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          host: '0.0.0.0',
          port: PORT,
          hmr: false,
        },
        appType: 'spa',
      });

      // In cloud preview environments where WebSockets are not proxied (HMR disabled),
      // Vite 6's /@vite/client still unconditionally calls transport.connect(...), causing
      // "Error: WebSocket closed without opened." in the browser console.
      // Serve Vite's genuine client module (preserving updateStyle, injectQuery, etc.)
      // with only the HMR socket connect call disabled.
      let cachedNoWsClient: string | null = null;
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          if (!cachedNoWsClient) {
            const transformed = await vite.transformRequest('/@vite/client');
            if (transformed?.code) {
              cachedNoWsClient = transformed.code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* WebSocket HMR disabled in proxied dev environment */'
                )
                .replace(
                  'throw new Error("send was called before connect");',
                  'return;'
                )
                .replace(
                  'throw new Error("invoke was called before connect");',
                  'return undefined;'
                )
                .replace(
                  /console\.debug\("\[vite\] connecting\.\.\."\);/,
                  ''
                );
            }
          }
          if (cachedNoWsClient) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.send(cachedNoWsClient);
            return;
          }
        } catch {
          // Fall through to default Vite middleware if transformation ever fails
        }
        next();
      });

      app.use(vite.middlewares);
    } catch (viteErr) {
      console.warn('Vite dev middleware could not be loaded, checking dist fallback:', viteErr);
      if (hasDist) {
        app.use(express.static(distPath));
        app.get('*', (_req, res) => {
          res.sendFile(indexPath);
        });
      }
    }
  }

  // Port resolution:
  // In the Cloud Run deployment container, Nginx listens on NGINX_PORT (8080) and proxies
  // all traffic to http://localhost:3000 (DEFAULT_APP_PORT).
  // The Node application server MUST listen on port 3000 to receive proxied traffic.
  // If neither NGINX_PORT nor DEFAULT_APP_PORT is present, fall back to process.env.PORT or 3000.
  const targetPort = process.env.NGINX_PORT
    ? (process.env.DEFAULT_APP_PORT ? parseInt(process.env.DEFAULT_APP_PORT, 10) : 3000)
    : (process.env.DEFAULT_APP_PORT
        ? parseInt(process.env.DEFAULT_APP_PORT, 10)
        : (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000));

  const server = app.listen(targetPort, '0.0.0.0', () => {
    console.log(`JEE 3D Physics Lab Server running on port ${targetPort} (mode: ${isProduction ? 'production' : 'development'})`);
  });
  server.on('error', (err: any) => {
    console.error(`Server error on port ${targetPort}:`, err);
  });

  const closeServer = (signal: string) => {
    console.log(`${signal} received: closing HTTP server gracefully`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => closeServer('SIGTERM'));
  process.on('SIGINT', () => closeServer('SIGINT'));
  process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
  });
}

startServer();
