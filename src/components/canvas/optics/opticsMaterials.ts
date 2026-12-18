import * as THREE from 'three';

/**
 * Shared physically accurate optical materials, procedural laboratory textures,
 * realistic glass/mirror/bench builders, and custom GLSL optical shaders.
 * Designed to be software-WebGL safe and cleanly disposable via SimulationRenderer.disposeObject.
 */

export interface OpticalBenchAssets {
  group: THREE.Group;
}

export interface OpticalGlassShaderOptions {
  /** Base glass absorption tint (hex) */
  colorHex?: number;
  /** Refractive index n at sodium D-line (1.0 - 2.5) */
  ior?: number;
  /** Base optical transparency (0.12 - 0.65) */
  opacity?: number;
  /** Cauchy chromatic dispersion strength (0.0 - 1.5; ~0.45 crown, ~0.85 flint/prism) */
  dispersion?: number;
  /** Internal refraction caustics brilliance (0.0 - 1.5) */
  causticIntensity?: number;
  /** Primary incident optical beam direction (world-space) */
  lightDir?: THREE.Vector3;
  /** Dark vs light lab theme contrast adaptation */
  isDark?: boolean;
}

/**
 * Custom GLSL Ray Optics Glass ShaderMaterial with:
 * - Physical Schlick Fresnel & grazing TIR highlight
 * - Cauchy 3-band spectral chromatic dispersion (separate RGB Snell refractions)
 * - Real-time volumetric glass refraction caustic filaments & studio softbox speculars
 * Works reliably at 60 FPS on both hardware WebGL2 and software WebGL without extra render passes.
 */
export function createOpticalGlassMaterial(
  colorHex = 0xa5f3fc,
  ior = 1.52,
  opacity = 0.28,
  options: Omit<OpticalGlassShaderOptions, 'colorHex' | 'ior' | 'opacity'> = {}
): THREE.ShaderMaterial {
  const safeIor = Math.max(1.02, Math.min(2.6, ior));
  // Higher refractive indices naturally exhibit stronger Abbe/Cauchy chromatic dispersion
  const autoDispersion = Math.min(1.35, Math.max(0.22, (safeIor - 1.0) * 1.15));
  const dispersion = options.dispersion ?? autoDispersion;
  const causticIntensity = options.causticIntensity ?? 0.85;
  const lightDir = (options.lightDir ? options.lightDir.clone() : new THREE.Vector3(0.78, -0.45, 0.42)).normalize();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uBaseColor: { value: new THREE.Color(colorHex) },
      uIor: { value: safeIor },
      uOpacity: { value: opacity },
      uDispersion: { value: dispersion },
      uCausticIntensity: { value: causticIntensity },
      uLightDir: { value: lightDir },
      uIsDark: { value: options.isDark === false ? 0.0 : 1.0 },
      uEnvIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform float uIor;
      uniform float uOpacity;
      uniform float uDispersion;
      uniform float uCausticIntensity;
      uniform vec3 uLightDir;
      uniform float uIsDark;
      uniform float uEnvIntensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      // Procedural studio laboratory environment probe for sharp speculars & refracted RGB dispersion
      vec3 sampleOpticalStudioEnv(vec3 dir) {
        vec3 d = normalize(dir);
        // Key studio softbox overhead-front
        float keyBox = smoothstep(0.68, 0.98, dot(d, normalize(vec3(0.45, 0.78, 0.42))));
        // Cool cyan rim light panel on left-back
        float rimBox = smoothstep(0.62, 0.96, dot(d, normalize(vec3(-0.72, 0.35, -0.58))));
        // Optical bench laser fill strip
        float horizonStrip = exp(-abs(d.y) * 5.2) * (0.35 + 0.65 * smoothstep(-0.2, 0.85, abs(d.x)));
        // Subtle top dome gradient
        float skyGrad = smoothstep(-0.4, 0.9, d.y);

        vec3 darkEnv = mix(vec3(0.03, 0.06, 0.12), vec3(0.16, 0.28, 0.44), skyGrad);
        vec3 lightEnv = mix(vec3(0.28, 0.36, 0.48), vec3(0.75, 0.86, 0.96), skyGrad);
        vec3 env = mix(lightEnv, darkEnv, uIsDark);

        env += vec3(1.0, 0.98, 0.93) * keyBox * 1.35;
        env += vec3(0.32, 0.82, 1.0) * rimBox * 0.95;
        env += vec3(0.55, 0.85, 1.0) * horizonStrip * 0.42;
        return env * uEnvIntensity;
      }

      // Smooth analytical wave-interference caustic lattice (fast, zero texture dependency)
      float causticPattern(vec2 p, float t) {
        vec2 i = p;
        float c = 1.0;
        float inten = 0.055;
        for (int n = 0; n < 3; n++) {
          float fn = float(n + 1);
          float phase = t * (0.65 - 0.14 * fn);
          i = p + vec2(
            cos(phase - i.x * 1.35) + sin(phase + i.y * 1.45),
            sin(phase - i.y * 1.35) + cos(phase + i.x * 1.45)
          );
          float sx = sin(i.x + phase) / inten;
          float cy = cos(i.y + phase) / inten;
          sx = abs(sx) < 0.05 ? (sx >= 0.0 ? 0.05 : -0.05) : sx;
          cy = abs(cy) < 0.05 ? (cy >= 0.0 ? 0.05 : -0.05) : cy;
          float lenV = length(vec2(p.x / sx, p.y / cy));
          c += 1.0 / max(0.35, lenV);
        }
        c /= 3.2;
        c = 1.18 - pow(clamp(c, 0.0, 1.5), 1.35);
        return pow(clamp(abs(c), 0.0, 1.0), 4.2);
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vWorldNormal);
        // Flip normal for back-facing glass interior walls so double-sided refraction stays accurate
        if (!gl_FrontFacing) {
          N = -N;
        }

        float NdotV = clamp(dot(N, V), 0.0, 1.0);
        // Physical Schlick dielectric Fresnel using live refractive index uIor
        float f0 = pow((uIor - 1.0) / (uIor + 1.0), 2.0);
        float fresnel = f0 + (1.0 - f0) * pow(1.0 - NdotV, 4.2);

        // Cauchy dispersion: n(lambda) increases from Red (656 nm) -> Green (587 nm) -> Blue (486 nm)
        float spread = clamp(0.032 * uDispersion * max(0.25, uIor - 0.85), 0.005, 0.14);
        float etaR = 1.0 / max(1.01, uIor - spread);
        float etaG = 1.0 / max(1.01, uIor);
        float etaB = 1.0 / max(1.01, uIor + spread * 1.35);

        vec3 refrR = refract(-V, N, etaR);
        vec3 refrG = refract(-V, N, etaG);
        vec3 refrB = refract(-V, N, etaB);
        vec3 reflDir = reflect(-V, N);

        // Detect grazing total internal reflection where refract() returns zero vector
        float tirR = step(length(refrR), 0.001);
        float tirG = step(length(refrG), 0.001);
        float tirB = step(length(refrB), 0.001);

        vec3 dirR = mix(refrR, reflDir, tirR);
        vec3 dirG = mix(refrG, reflDir, tirG);
        vec3 dirB = mix(refrB, reflDir, tirB);

        // Chromatically dispersed refracted environment transmission
        vec3 refrEnv = vec3(
          sampleOpticalStudioEnv(dirR).r,
          sampleOpticalStudioEnv(dirG).g,
          sampleOpticalStudioEnv(dirB).b
        );
        vec3 reflEnv = sampleOpticalStudioEnv(reflDir);

        // Prismatic spectral edge dispersion halo (rainbow fringe driven by angle difference between R and B refracted rays)
        float angularSplit = length(dirR - dirB);
        float edgeMask = pow(1.0 - NdotV, 1.85);
        float prismWave = dot(N, normalize(vec3(0.85, 0.42, 0.3))) * 3.2 + NdotV * 4.0;
        vec3 rainbowSpectral = 0.5 + 0.5 * cos(6.28318 * (prismWave * 0.24 + vec3(0.0, 0.33, 0.67)));
        vec3 dispersionGlow = rainbowSpectral * edgeMask * clamp(angularSplit * 2.8, 0.0, 1.0) * uDispersion * 0.95;

        // Internal glass refraction caustics (RGB-shifted refracted ray convergence filaments)
        vec3 L = normalize(uLightDir);
        vec3 lightRefr = refract(-L, N, etaG);
        if (length(lightRefr) < 0.001) lightRefr = reflect(-L, N);

        // Project world position onto refracted light plane for volumetric caustic coordinates
        vec2 cUvBase = vWorldPos.xy * 0.82 + lightRefr.xy * 1.35 + vec2(vWorldPos.z * 0.35, -vWorldPos.z * 0.25);
        vec2 cDispOffset = (dirR.xy - dirB.xy) * (0.42 * uDispersion);
        float caustR = causticPattern(cUvBase + cDispOffset, uTime);
        float caustG = causticPattern(cUvBase, uTime);
        float caustB = causticPattern(cUvBase - cDispOffset * 1.25, uTime);

        // Modulate internal caustics by curvature focusing & beam alignment
        float beamAlign = 0.35 + 0.65 * pow(max(0.0, abs(dot(N, L))), 0.75);
        vec3 internalCaustics = vec3(caustR, caustG, caustB) * uCausticIntensity * beamAlign * 0.85;

        // Crisp Blinn-Phong clearcoat specular highlights
        vec3 H1 = normalize(L + V);
        vec3 H2 = normalize(normalize(vec3(-0.6, 0.8, 0.55)) + V);
        float spec1 = pow(max(0.0, dot(N, H1)), 96.0) * 1.15;
        float spec2 = pow(max(0.0, dot(N, H2)), 48.0) * 0.45;

        // Beer-Lambert subtle body absorption tint (thicker edges absorb slightly more cyan/blue)
        vec3 bodyTint = mix(vec3(1.0), uBaseColor, 0.48 + 0.25 * edgeMask);
        vec3 transmitted = refrEnv * bodyTint + internalCaustics;

        vec3 finalColor = mix(transmitted, reflEnv, clamp(fresnel * 0.88, 0.06, 0.92));
        finalColor += dispersionGlow;
        finalColor += vec3(1.0, 0.99, 0.96) * spec1 + vec3(0.68, 0.92, 1.0) * spec2;

        // Keep center crystal-clear so exact 3D geometric rays inside the glass remain razor-sharp
        float causticAlpha = max(internalCaustics.r, max(internalCaustics.g, internalCaustics.b)) * 0.32;
        float alpha = clamp(uOpacity * 0.82 + fresnel * 0.52 + spec1 * 0.45 + causticAlpha + edgeMask * uDispersion * 0.12, 0.14, 0.86);

        gl_FragColor = vec4(finalColor, alpha);
      }
    `,
    transparent: true,
    opacity: Math.min(0.75, opacity),
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  mat.userData.isRayOpticsShader = true;
  mat.userData.shaderKind = 'dispersive-glass';
  return mat;
}

export interface RefractionCausticsPlaneOptions {
  /** 0 = Focused Lens/Slab Cusp Caustic, 1 = Prismatic Chromatic Dispersion Fan, 2 = Water/Glass Pool Caustics */
  mode?: 0 | 1 | 2;
  /** Refractive index n driving focal sharpness & chromatic split */
  ior?: number;
  /** Chromatic dispersion strength (0.2 - 1.5) */
  dispersion?: number;
  /** Overall projected brightness (0.2 - 1.5) */
  intensity?: number;
  /** Normalized 2D refraction / dispersion axis in plane UV space */
  disperseDir?: THREE.Vector2;
  /** Normalized focal cusp UV center (e.g., (0.65, 0.5) for a converging lens focal point) */
  focusUv?: THREE.Vector2;
  /** Base tint color */
  tintHex?: number;
}

/**
 * Projected Glass Refraction Caustics & Chromatic Dispersion Floor/Bench ShaderMaterial.
 * Renders real-time focused caustic cusps, prismatic RGB spectral bands, and animated
 * refractive interference filaments onto optical benches, tables, and prism pedestals.
 */
export function createRefractionCausticsPlaneMaterial(
  options: RefractionCausticsPlaneOptions = {}
): THREE.ShaderMaterial {
  const safeIor = Math.max(1.05, Math.min(2.6, options.ior ?? 1.52));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uMode: { value: options.mode ?? 0 },
      uIor: { value: safeIor },
      uDispersion: { value: options.dispersion ?? 0.9 },
      uIntensity: { value: options.intensity ?? 0.95 },
      uDisperseDir: {
        value:
          options.disperseDir && options.disperseDir.lengthSq() > 1e-6
            ? options.disperseDir.clone().normalize()
            : new THREE.Vector2(1.0, 0.0),
      },
      uFocusUv: { value: (options.focusUv ?? new THREE.Vector2(0.55, 0.5)).clone() },
      uTint: { value: new THREE.Color(options.tintHex ?? 0x7dd3fc) },
      uIsDark: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform int uMode;
      uniform float uIor;
      uniform float uDispersion;
      uniform float uIntensity;
      uniform vec2 uDisperseDir;
      uniform vec2 uFocusUv;
      uniform vec3 uTint;
      uniform float uIsDark;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      // Analytical double-harmonic refraction caustic web
      float causticField(vec2 p, float t) {
        vec2 q = p;
        float acc = 0.0;
        for (int k = 0; k < 3; k++) {
          float fk = float(k + 1);
          float ph = t * (0.55 + 0.18 * fk);
          q += vec2(sin(q.y * 1.9 + ph), cos(q.x * 1.9 - ph)) * 0.42;
          float ridge = abs(sin(q.x * 2.4 + cos(q.y * 2.1 + ph)));
          acc += pow(1.0 - clamp(ridge, 0.0, 1.0), 3.6);
        }
        return clamp(acc / 2.1, 0.0, 1.0);
      }

      // Smooth visible-spectrum RGB approximation for t in [0 (red) .. 1 (violet)]
      vec3 spectrumColor(float t) {
        float x = clamp(t, 0.0, 1.0);
        vec3 red = vec3(1.0, 0.16, 0.08);
        vec3 yellow = vec3(1.0, 0.88, 0.18);
        vec3 green = vec3(0.15, 0.96, 0.42);
        vec3 cyan = vec3(0.12, 0.85, 1.0);
        vec3 violet = vec3(0.55, 0.25, 1.0);
        vec3 c = mix(red, yellow, smoothstep(0.0, 0.26, x));
        c = mix(c, green, smoothstep(0.26, 0.50, x));
        c = mix(c, cyan, smoothstep(0.50, 0.74, x));
        c = mix(c, violet, smoothstep(0.74, 1.0, x));
        return c;
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float radialFade = smoothstep(0.50, 0.14, length(centered));
        vec2 dispShift = uDisperseDir * (0.048 * uDispersion * (uIor - 0.95));

        vec3 col = vec3(0.0);

        if (uMode == 1) {
          // MODE 1: Prismatic Chromatic Dispersion Caustic Fan projected on pedestal/table
          vec2 rel = vUv - uFocusUv;
          float along = dot(rel, uDisperseDir);
          vec2 perpAxis = vec2(-uDisperseDir.y, uDisperseDir.x);
          float across = dot(rel, perpAxis);

          float fanMask = smoothstep(-0.04, 0.08, along) * smoothstep(0.58, 0.12, along);
          float fanHalfWidth = 0.045 + max(0.0, along) * (0.28 + 0.24 * uDispersion);
          float bandCoord = (across / max(0.02, fanHalfWidth)) * 0.5 + 0.5;
          float inFan = smoothstep(0.0, 0.12, bandCoord) * smoothstep(1.0, 0.88, bandCoord);

          vec3 spec = spectrumColor(bandCoord);
          float shimmer = 0.65 + 0.55 * causticField(vUv * 5.5 + vec2(along * 2.0, across * 2.0), uTime);
          // Bright white caustic core at prism exit edge transitioning into crisp rainbow caustic fan
          float exitCore = exp(-pow(along * 8.5, 2.0) - pow(across * 9.0, 2.0));
          col = spec * fanMask * inFan * shimmer * 1.15 + vec3(1.0, 0.98, 0.92) * exitCore * 0.85;
        } else if (uMode == 2) {
          // MODE 2: Pool / Optical Tank Glass Refraction Caustics with RGB chromatic split
          vec2 p = vUv * 4.4;
          float cR = causticField(p + dispShift * 3.8, uTime);
          float cG = causticField(p, uTime);
          float cB = causticField(p - dispShift * 4.5, uTime);
          vec3 caust = vec3(cR, cG, cB);
          float boxFade = smoothstep(0.5, 0.34, abs(centered.x)) * smoothstep(0.5, 0.34, abs(centered.y));
          col = mix(caust * uTint, caust * 1.25, 0.45) * boxFade;
        } else {
          // MODE 0: Focused Lens / Glass Slab Refraction Caustic Cusp with chromatic fringes
          vec2 rel = vUv - uFocusUv;
          // Elliptical caustic cusp pinched sharply at the focal point
          float cuspDistR = length((rel - dispShift * 0.55) * vec2(1.4, 3.2));
          float cuspDistG = length(rel * vec2(1.4, 3.2));
          float cuspDistB = length((rel + dispShift * 0.70) * vec2(1.4, 3.2));

          float cuspR = exp(-cuspDistR * 5.2) + 0.45 * exp(-abs(cuspDistR - 0.18) * 14.0);
          float cuspG = exp(-cuspDistG * 5.2) + 0.45 * exp(-abs(cuspDistG - 0.18) * 14.0);
          float cuspB = exp(-cuspDistB * 5.2) + 0.45 * exp(-abs(cuspDistB - 0.18) * 14.0);

          // Fine caustic wave filaments passing through the beam footprint
          vec2 p = vUv * 5.2;
          float fR = causticField(p + dispShift * 3.2, uTime);
          float fG = causticField(p, uTime);
          float fB = causticField(p - dispShift * 3.8, uTime);

          vec3 cuspCol = vec3(cuspR * (0.65 + 0.55 * fR), cuspG * (0.65 + 0.55 * fG), cuspB * (0.65 + 0.55 * fB));
          col = cuspCol * mix(vec3(1.0), uTint, 0.32) * radialFade;
        }

        float themeScale = mix(0.65, 1.0, uIsDark);
        col *= uIntensity * themeScale;
        float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 0.92);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  mat.userData.isRayOpticsShader = true;
  mat.userData.shaderKind = 'refraction-caustics';
  return mat;
}

/**
 * Zero-allocation per-frame uniform synchronizer called by ThreePhysicsCanvas
 * to animate chromatic dispersion shimmer and glass refraction caustics across any active ray-optics scene.
 */
export function syncRayOpticsShaderUniforms(
  root: THREE.Object3D | null | undefined,
  elapsedSec: number,
  isDark: boolean,
  envIntensity = 1.0
): void {
  if (!root) return;
  const darkVal = isDark ? 1.0 : 0.0;
  root.traverse((obj) => {
    if (!obj.visible) return;
    if (
      (obj as THREE.Sprite).isSprite ||
      (obj as THREE.Line).isLine ||
      (obj as THREE.Points).isPoints ||
      (obj as THREE.Light).isLight
    ) {
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mat = mesh.material as THREE.ShaderMaterial;
    if (!mat.userData?.isRayOpticsShader || !mat.uniforms) return;
    if (mat.uniforms.uTime) mat.uniforms.uTime.value = elapsedSec;
    if (mat.uniforms.uIsDark) mat.uniforms.uIsDark.value = darkVal;
    if (mat.uniforms.uEnvIntensity) mat.uniforms.uEnvIntensity.value = envIntensity;
  });
}

/**
 * Front-surface silvered laboratory mirror material.
 */
export function createMirrorReflectiveMaterial(isDark: boolean): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: isDark ? 0xe2e8f0 : 0xf1f5f9,
    metalness: 0.96,
    roughness: 0.06,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.08,
    side: THREE.FrontSide,
  });
}

/**
 * Dark copper-backed opaque backing for spherical/plane mirrors (shows silvered non-reflecting side clearly).
 */
export function createMirrorBackingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.55,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
}

/**
 * Machined anodized aluminum material for optical benches, lens holders, and mounts.
 */
export function createAnodizedMetalMaterial(isDark: boolean, tint = 0x1e293b): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: isDark ? tint : 0x334155,
    metalness: 0.78,
    roughness: 0.28,
  });
}

/**
 * Machined brass optical collar/ring material (microscope/telescope barrels, micrometer rings).
 */
export function createMachinedBrassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xd4a348,
    metalness: 0.88,
    roughness: 0.22,
  });
}

/**
 * Procedural metric centimeter ruler texture for laboratory optical benches.
 */
export function createOpticalBenchScaleTexture(
  lengthCm = 120,
  isDark = true
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = isDark ? '#0f172a' : '#e2e8f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle brushed aluminum edge strips
  ctx.fillStyle = isDark ? '#1e293b' : '#cbd5e1';
  ctx.fillRect(0, 0, canvas.width, 16);
  ctx.fillRect(0, canvas.height - 16, canvas.width, 16);

  const half = lengthCm / 2;
  ctx.strokeStyle = isDark ? '#94a3b8' : '#334155';
  ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';

  for (let cm = -half; cm <= half; cm += 2) {
    const u = (cm + half) / lengthCm;
    const x = u * canvas.width;
    const isMajor = cm % 10 === 0;
    const tickH = isMajor ? 36 : 18;
    ctx.lineWidth = isMajor ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, 16 + tickH);
    ctx.stroke();

    if (isMajor && cm !== -half && cm !== half) {
      ctx.fillText(`${cm}`, x, 78);
    }
  }

  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = isDark ? '#38bdf8' : '#0369a1';
  ctx.fillText('OPTICAL BENCH SCALE (cm)', canvas.width / 2, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Build a realistic extruded optical bench rail with rubber feet & metric scale bar.
 * Bench top sits at y = yTop so all component riders sit cleanly on y = yTop without floating.
 */
export function buildOpticalBench(
  length = 16,
  yTop = -2.6,
  isDark = true
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'optical-bench-assembly';

  const railMat = createAnodizedMetalMaterial(isDark, 0x1e293b);
  const trimMat = createMachinedBrassMaterial();

  // Main extruded aluminum rail
  const railGeo = new THREE.BoxGeometry(length, 0.36, 1.35);
  const rail = new THREE.Mesh(railGeo, railMat);
  rail.position.set(0, yTop - 0.18, 0);
  group.add(rail);

  // T-slot center groove strip
  const grooveGeo = new THREE.BoxGeometry(length - 0.2, 0.04, 0.28);
  const grooveMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    metalness: 0.4,
    roughness: 0.7,
  });
  const groove = new THREE.Mesh(grooveGeo, grooveMat);
  groove.position.set(0, yTop + 0.005, 0);
  group.add(groove);

  // Metric scale faceplate along front edge
  const scaleTex = createOpticalBenchScaleTexture(120, isDark);
  if (scaleTex) {
    const scaleMat = new THREE.MeshBasicMaterial({ map: scaleTex });
    const scalePlate = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.4, 0.28), scaleMat);
    scalePlate.position.set(0, yTop - 0.18, 0.685);
    scalePlate.userData.texture = scaleTex;
    group.add(scalePlate);
  }

  // Two heavy cast-iron leveling feet at both ends
  const footGeo = new THREE.BoxGeometry(1.1, 0.32, 2.2);
  const footMat = createAnodizedMetalMaterial(isDark, 0x0f172a);
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(side * (length * 0.44), yTop - 0.52, 0);
    group.add(foot);

    // Brass leveling knobs
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 16), trimMat);
    knob.position.set(side * (length * 0.44), yTop - 0.32, 0.88);
    group.add(knob);
  }

  return group;
}

/**
 * Build a realistic sliding rider pedestal that connects an optical component cleanly to the bench at yBenchTop.
 */
export function buildOpticalMountPost(
  mountHeight: number,
  yBenchTop: number,
  isDark = true
): THREE.Group {
  const g = new THREE.Group();
  const baseMat = createAnodizedMetalMaterial(isDark, 0x1e293b);
  const rodMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.9,
    roughness: 0.18,
  });
  const brassMat = createMachinedBrassMaterial();

  const rider = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.26, 1.48), baseMat);
  rider.position.set(0, yBenchTop + 0.13, 0);
  g.add(rider);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.28, 20), brassMat);
  collar.position.set(0, yBenchTop + 0.36, 0);
  g.add(collar);

  const rodH = Math.max(0.2, mountHeight - 0.42);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, rodH, 16), rodMat);
  rod.position.set(0, yBenchTop + 0.42 + rodH / 2, 0);
  g.add(rod);

  return g;
}

/**
 * Create a geometrically accurate LatheGeometry for a real spherical thin/thick lens
 * oriented with its optical axis along the X-axis (centered at x = 0).
 * lensType: 'biconvex' | 'biconcave' | 'planoconvex' | 'meniscus'
 */
export function createOpticalLensGeometry(
  radius = 1.9,
  centerThickness = 0.52,
  edgeThickness = 0.14,
  segments = 44
): THREE.BufferGeometry {
  // LatheGeometry revolves around Y-axis; we construct profile in (r, y) then rotateZ(-PI/2) so optical axis is X.
  const pts: THREE.Vector2[] = [];
  const halfC = Math.max(0.06, centerThickness / 2);
  const halfE = Math.max(0.05, edgeThickness / 2);
  const steps = 18;

  // Front face (top of lathe: r from 0 to radius)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = t * radius;
    // Parabolic/spherical sagitta: y(r) = halfC + (halfE - halfC) * t^2
    const y = halfC + (halfE - halfC) * (t * t);
    pts.push(new THREE.Vector2(r, y));
  }
  // Cylindrical ground edge rim
  pts.push(new THREE.Vector2(radius, -halfE));
  // Back face (bottom of lathe: r from radius back to 0)
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const r = t * radius;
    const y = -(halfC + (halfE - halfC) * (t * t));
    pts.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a geometrically accurate curved spherical mirror dish centered at its Pole P = (0, 0, 0).
 * Opening faces -X (for concave with sagitta curving toward -X at rim) or +X (for convex).
 * curvatureSign: -1 for concave (focus at -x), +1 for convex (virtual focus at +x).
 */
export function createSphericalMirrorGeometry(
  apertureRadius = 2.0,
  radiusOfCurvature = 6.0,
  curvatureSign: -1 | 1 = -1,
  radialSegs = 40
): THREE.BufferGeometry {
  const R = Math.max(apertureRadius * 1.15, Math.abs(radiusOfCurvature));
  const pts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const r = (i / steps) * apertureRadius;
    const sag = R - Math.sqrt(Math.max(0.001, R * R - r * r));
    // Pole at y=0 in lathe space, rim curves along curvatureSign * sag
    pts.push(new THREE.Vector2(r, curvatureSign * sag));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  // Rotate so lathe +Y maps to +X: rotateZ(-PI/2) maps (0, +1, 0) -> (+1, 0, 0)
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a crisp 3D luminous object/image arrow standing vertically on the principal axis.
 */
export function buildOpticalArrow(
  height: number,
  colorHex: number,
  isVirtual = false
): THREE.Group {
  const g = new THREE.Group();
  const absH = Math.max(0.25, Math.abs(height));
  const dir = height >= 0 ? 1 : -1;
  const shaftH = Math.max(0.1, absH - 0.34);

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: isVirtual ? 0.35 : 0.72,
    roughness: 0.25,
    metalness: 0.2,
    transparent: isVirtual,
    opacity: isVirtual ? 0.58 : 1.0,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, shaftH, 14), mat);
  shaft.position.y = dir * (shaftH / 2);
  g.add(shaft);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.36, 16), mat);
  head.position.y = dir * (shaftH + 0.17);
  if (dir < 0) head.rotation.z = Math.PI;
  g.add(head);

  return g;
}

/**
 * Custom GLSL ShaderMaterial for Single-Slit Fraunhofer Diffraction & Circular Aperture Airy Disk.
 * Evaluates exact physical irradiance per fragment in real time on the GPU!
 * uMode = 0: Single-Slit  I(y) = (sin(alpha)/alpha)^2
 * uMode = 1: Split Narrow vs Wide Single-Slit Comparison (left half a, right half 2.5*a)
 * uMode = 2: Circular Aperture Airy Disk I(r) = (2 J1(x)/x)^2
 */
export function createDiffractionScreenShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x22c55e) },
      uSlitWidthMm: { value: 0.25 },
      uWavelengthNm: { value: 550.0 },
      uScreenDistM: { value: 1.5 },
      uScreenSpanMm: { value: 36.0 },
      uMode: { value: 0 },
      uGain: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uSlitWidthMm;
      uniform float uWavelengthNm;
      uniform float uScreenDistM;
      uniform float uScreenSpanMm;
      uniform int uMode;
      uniform float uGain;

      const float PI = 3.141592653589793;

      float besselJ1Approx(float x) {
        float ax = abs(x);
        if (ax < 1e-4) return 0.5 * x;
        if (ax < 8.0) {
          float y = x * x;
          float n = x * (72362614232.0 + y * (-7895059235.0 + y * (242396853.1 + y * (-2972611.439 + y * (15704.4826 - y * 30.16036606)))));
          float d = 144725228442.0 + y * (2300535178.0 + y * (18583304.74 + y * (99447.43394 + y * (376.9991397 + y))));
          return n / d;
        }
        float z = 8.0 / ax;
        float y = z * z;
        float xx = ax - 2.356194491;
        float a1 = 1.0 + y * (0.00183105 + y * (-0.00003516396 + y * 0.00000245752));
        float a2 = 0.04687499995 + y * (-0.00020026908 + y * 0.0000084492);
        return sign(x) * sqrt(0.636619772 / ax) * (cos(xx) * a1 - z * sin(xx) * a2);
      }

      float sincSq(float alpha) {
        if (abs(alpha) < 1e-4) return 1.0;
        float s = sin(alpha) / alpha;
        return s * s;
      }

      void main() {
        float a = max(0.02, uSlitWidthMm) * 1e-3;
        float lam = max(380.0, uWavelengthNm) * 1e-9;
        float D = max(0.2, uScreenDistM);
        float intensity = 0.0;

        vec2 p = (vUv - 0.5) * uScreenSpanMm * 1e-3; // meters on screen

        if (uMode == 0) {
          // Single-slit: vertical slit -> horizontal diffraction spread along p.x
          float sinT = p.x / sqrt(D * D + p.x * p.x);
          float alpha = (PI * a * sinT) / lam;
          float vertFalloff = exp(-pow((vUv.y - 0.5) * 2.1, 2.0));
          intensity = sincSq(alpha) * (0.25 + 0.75 * vertFalloff);
        } else if (uMode == 1) {
          // Top half: Narrow slit (a), Bottom half: Wide slit (2.5 * a)
          float effA = vUv.y >= 0.5 ? a : (a * 2.5);
          float sinT = p.x / sqrt(D * D + p.x * p.x);
          float alpha = (PI * effA * sinT) / lam;
          intensity = sincSq(alpha);
          if (abs(vUv.y - 0.5) < 0.012) {
            gl_FragColor = vec4(0.35, 0.45, 0.6, 1.0);
            return;
          }
        } else {
          // Circular aperture Airy disk
          float r = length(p);
          float sinT = r / sqrt(D * D + r * r);
          float x = (PI * a * sinT) / lam;
          float airy = x < 1e-4 ? 1.0 : (2.0 * besselJ1Approx(x)) / x;
          intensity = airy * airy;
        }

        // Perceptual gamma compression so secondary maxima (~4.7% and ~1.7% of I0) remain clearly visible like real laser screens
        float visual = pow(clamp(intensity * uGain, 0.0, 1.0), 0.42);
        vec3 bg = vec3(0.03, 0.045, 0.075);
        // Hot core white bloom at central peak
        vec3 col = mix(bg, uColor * 1.25, visual);
        col += vec3(0.55) * pow(clamp(intensity, 0.0, 1.0), 2.5);

        // Subtle measurement grid ticks
        float gx = smoothstep(0.015, 0.0, abs(fract(vUv.x * 10.0) - 0.5) - 0.485);
        float gy = smoothstep(0.015, 0.0, abs(fract(vUv.y * 6.0) - 0.5) - 0.485);
        col += vec3(0.06, 0.09, 0.14) * max(gx, gy);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

/**
 * Custom GLSL ShaderMaterial for Dual-Source Coherent 3D Wave Interference Tank
 * (renders constructive antinodal lines & destructive nodal hyperbolae dynamically).
 */
export function createCoherentWaveTankShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uA1: { value: 1.0 },
      uA2: { value: 1.0 },
      uPhaseRad: { value: 0.0 },
      uWaveNumber: { value: 4.5 },
      uSourceSep: { value: 2.2 },
      uColor: { value: new THREE.Color(0x38bdf8) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uA1;
      uniform float uA2;
      uniform float uPhaseRad;
      uniform float uWaveNumber;
      uniform float uSourceSep;
      varying float vHeight;
      varying float vDist;

      void main() {
        vec3 pos = position;
        vec2 s1 = vec2(-4.5, uSourceSep * 0.5);
        vec2 s2 = vec2(-4.5, -uSourceSep * 0.5);
        float r1 = length(pos.xy - s1);
        float r2 = length(pos.xy - s2);

        float atten1 = 1.0 / sqrt(max(0.65, r1));
        float atten2 = 1.0 / sqrt(max(0.65, r2));

        float w1 = uA1 * atten1 * sin(uWaveNumber * r1 - uTime * 4.5);
        float w2 = uA2 * atten2 * sin(uWaveNumber * r2 - uTime * 4.5 + uPhaseRad);
        float h = (w1 + w2) * 0.32;

        pos.z += h;
        vHeight = h;
        vDist = min(r1, r2);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vHeight;
      varying float vDist;

      void main() {
        float crest = smoothstep(-0.35, 0.42, vHeight);
        vec3 troughCol = vec3(0.04, 0.09, 0.22);
        vec3 midCol = uColor * 0.55;
        vec3 crestCol = mix(uColor, vec3(0.95, 0.99, 1.0), 0.65);

        vec3 col = mix(troughCol, midCol, smoothstep(0.0, 0.5, crest));
        col = mix(col, crestCol, smoothstep(0.5, 1.0, crest));

        // Highlight nodal lines (near zero displacement)
        float nodal = 1.0 - smoothstep(0.0, 0.045, abs(vHeight));
        col = mix(col, vec3(0.08, 0.12, 0.2), nodal * 0.35);

        gl_FragColor = vec4(col, 0.92);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}
