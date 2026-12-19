import * as THREE from 'three';
import { SimulationType } from '../../types';
import {
  PhysicsEngineMiddleware,
  defaultPhysicsMiddleware,
  PhysicsBodyTransform,
} from './physicsEngineMiddleware';
import { RagdollPhysicsSimulator, RAGDOLL_BONES, RagdollSimParams } from '../../physics/RagdollRig';
import { RayOpticsLabRenderer, OpticsHostBridge } from './optics/RayOpticsLabRenderer';
import { WaveOpticsLabRenderer } from './optics/WaveOpticsLabRenderer';
import { CurriculumLabsRenderer } from './curriculum/CurriculumLabsRenderer';

export interface SimRenderContext {
  scene: THREE.Scene;
  params: Record<string, number>;
  simTime: number;
  showVectors: boolean;
  showLabels: boolean;
  showTrajectory: boolean;
  showGrid: boolean;
  showAxes: boolean;
  isDark: boolean;
  bloomIntensity?: 'vibrant' | 'subtle' | 'off';
}

export class SimulationRenderer {
  private currentType: SimulationType | null = null;
  private objectsGroup: THREE.Group = new THREE.Group();
  private vectorGroup: THREE.Group = new THREE.Group();
  private labelsGroup: THREE.Group = new THREE.Group();
  private trajectoryLine: THREE.Line | null = null;
  private trajectoryGlowLine: THREE.Line | null = null;
  private bounceTrajLine: THREE.Line | null = null;
  private activeTrailLine: THREE.Line | null = null;
  private trajectoryPoints: THREE.Vector3[] = [];
  private particleSystem: THREE.Points | null = null;
  private physicsMiddleware: PhysicsEngineMiddleware = defaultPhysicsMiddleware;
  private currentBloomIntensity: 'vibrant' | 'subtle' | 'off' = 'vibrant';

  // Ragdoll Center of Mass Simulation state
  private ragdollSimulator: RagdollPhysicsSimulator | null = null;
  private ragdollMeshes: Map<string, THREE.Group | THREE.Mesh> = new Map();
  private ragdollComBeacon: THREE.Group | null = null;
  private ragdollAnalyticLine: THREE.Line | null = null;
  private ragdollSimTrailLine: THREE.Line | null = null;
  private ragdollTrailDotsGroup: THREE.Group | null = null;
  private ragdollLimbConnectingLines: THREE.LineSegments | null = null;

  // Dedicated Projectile Motion WASM Ragdoll Simulator & Dynamic Dotted Systems
  private projectileRagdollSimulator: RagdollPhysicsSimulator | null = null;
  private projectileRagdollMeshes: Map<string, THREE.Group | THREE.Mesh> = new Map();
  private projectilePrimaryInstancedDots: THREE.InstancedMesh | null = null;
  private projectileActiveInstancedDots: THREE.InstancedMesh | null = null;
  private projectileBounceInstancedDots: THREE.InstancedMesh | null = null;
  private idealVacuumTrajectoryLine: THREE.Line | null = null;
  private projectileSpatialGuidesGroup: THREE.Group | null = null;
  private projectileBeaconGroup: THREE.Group | null = null;
  private projectileImpactReticle: THREE.Group | null = null;
  private projectileLiveAltitudeLine: THREE.Line | null = null;
  private projectileGroundTrackLine: THREE.Line | null = null;

  private ydseScreenCacheKey: string = '';
  private tempDirVec = new THREE.Vector3();
  private activeHiddenVectorIds: Set<string> = new Set();

  // Projectile caching
  private lastProjectileParamsStr: string = '';
  private projectilePath: {
    t: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    bounce: boolean;
    forceDragX?: number;
    forceDragY?: number;
    impulse?: number;
  }[] = [];
  private projectileTotalTime: number = 0;

  // Modular Ray Optics, Wave Optics & Curriculum 3D Simulation Laboratories
  private rayOpticsLab: RayOpticsLabRenderer;
  private waveOpticsLab: WaveOpticsLabRenderer;
  private curriculumLab: CurriculumLabsRenderer;

  constructor(private scene: THREE.Scene) {
    this.scene.add(this.objectsGroup);
    this.scene.add(this.vectorGroup);
    this.scene.add(this.labelsGroup);

    const opticsBridge: OpticsHostBridge = {
      objectsGroup: this.objectsGroup,
      vectorGroup: this.vectorGroup,
      labelsGroup: this.labelsGroup,
      setLinePoints: (line, points) => this.setLinePoints(line, points),
      updateArrowLabel: (name, text, colorHex, position, visible = true) =>
        this.updateArrowLabel(name, text, colorHex, position, visible),
      disposeObject: (obj) => this.disposeObject(obj),
    };
    this.rayOpticsLab = new RayOpticsLabRenderer(opticsBridge);
    this.waveOpticsLab = new WaveOpticsLabRenderer(opticsBridge);
    this.curriculumLab = new CurriculumLabsRenderer(opticsBridge);
  }

  public initSimulation(type: SimulationType, context: SimRenderContext) {
    this.cleanup();
    this.currentType = type;
    this.trajectoryPoints = [];

    switch (type) {
      case 'projectile-motion':
        this.setupProjectile(context);
        break;
      case 'inclined-plane-friction':
        this.setupInclinedPlane(context);
        break;
      case 'shm-spring-pendulum':
        this.setupSHM(context);
        break;
      case 'electric-field-charges':
        this.setupElectricField(context);
        break;
      case 'lcr-circuit':
        this.setupLCR(context);
        break;
      case 'youngs-double-slit':
        this.setupYDSE(context);
        break;
      case 'vernier-caliper':
        this.setupVernier(context);
        break;
      case 'bohr-atom-spectrum':
        this.setupBohrAtom(context);
        break;
      case 'vector-operations':
        this.setupVectorOps(context);
        break;
      case 'gravitational-orbit':
        this.setupOrbit(context);
        break;
      case 'lorentz-force-cyclotron':
        this.setupCyclotron(context);
        break;
      case 'ray-optics-mirrors':
        this.rayOpticsLab.setupMirrors(context);
        break;
      case 'ray-optics-refraction-tir':
        this.rayOpticsLab.setupRefractionLab(context);
        break;
      case 'ray-optics-lens-prism':
        this.rayOpticsLab.setupThinLensLab(context);
        break;
      case 'ray-optics-instruments':
        this.rayOpticsLab.setupInstruments(context);
        break;
      case 'ray-optics-human-eye':
        this.rayOpticsLab.setupHumanEye(context);
        break;
      case 'screw-gauge':
        this.setupScrewGauge(context);
        break;
      case 'circular-motion':
        this.setupCircularMotion(context);
        break;
      case 'pure-rolling-motion':
        this.setupPureRolling(context);
        break;
      case 'electromagnetic-induction':
        this.setupEMI(context);
        break;
      case 'photoelectric-effect':
        this.setupPhotoelectric(context);
        break;
      case 'thermo-pv-cycle':
        this.setupThermoPVCycle(context);
        break;
      case 'doppler-effect':
        this.setupDopplerEffect(context);
        break;
      case 'biot-savart-ampere':
        this.setupBiotSavart(context);
        break;
      case 'gauss-law-flux':
        this.setupGaussLaw(context);
        break;
      case 'bernoulli-fluid-flow':
        this.setupBernoulliFlow(context);
        break;
      case 'wave-optics-huygens':
        this.waveOpticsLab.setupHuygens(context);
        break;
      case 'wave-optics-diffraction':
        this.waveOpticsLab.setupDiffraction(context);
        break;
      case 'wave-optics-interference':
        this.waveOpticsLab.setupInterference(context);
        break;
      case 'wave-optics-polarization':
        this.waveOpticsLab.setupPolarizationLab(context);
        break;
      case 'standing-waves-acoustics':
        this.setupStandingWaves(context);
        break;
      case 'radioactivity-nuclear-decay':
        this.setupRadioactivity(context);
        break;
      case 'heat-transfer-radiation':
        this.setupHeatRadiation(context);
        break;
      case 'work-energy-collisions':
        this.setupCollisions(context);
        break;
      case 'newton-laws-pulley':
        this.setupPulley(context);
        break;
      case 'relative-motion-kinematics':
        this.setupRelativeMotion(context);
        break;
      case 'elasticity-viscosity-stokes':
        this.setupElasticityStokes(context);
        break;
      case 'center-of-mass-ragdoll':
        this.setupRagdollCOM(context);
        break;
      case 'van-de-graaff-generator':
        this.setupVanDeGraaff(context);
        break;
      case 'wheatstone-meter-bridge':
        this.setupMeterBridge(context);
        break;
      case 'capacitance-dielectric':
        this.curriculumLab.setupCapacitance(context);
        break;
      case 'magnetism-matter-dipole':
        this.curriculumLab.setupMagnetismMatter(context);
        break;
      case 'em-waves-maxwell':
        this.curriculumLab.setupEMWaves(context);
        break;
      case 'semiconductor-pn-logic':
        this.curriculumLab.setupSemiconductor(context);
        break;
      case 'thermal-expansion-calorimetry':
        this.curriculumLab.setupThermalExpansion(context);
        break;
      case 'ktg-maxwell-chamber':
        this.curriculumLab.setupKTGChamber(context);
        break;
      case 'rutherford-scattering':
        this.curriculumLab.setupRutherford(context);
        break;
      case 'resonance-tube-sound':
        this.curriculumLab.setupResonanceTube(context);
        break;
      default:
        this.setupDefault();
        break;
    }

    if (context.bloomIntensity) {
      this.setBloomIntensity(context.bloomIntensity);
    } else {
      this.setBloomIntensity(this.currentBloomIntensity);
    }

    // Enable coherent real-time shadow casting & receiving across primary opaque apparatus meshes
    this.objectsGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material as THREE.Material | undefined;
        const isTransparent = Array.isArray(mat)
          ? mat.some((m) => m.transparent && m.opacity < 0.85)
          : !!(mat && mat.transparent && mat.opacity < 0.85);
        mesh.castShadow = !isTransparent;
        mesh.receiveShadow = true;
      }
    });
  }

  public setBloomIntensity(intensity: 'vibrant' | 'subtle' | 'off') {
    this.currentBloomIntensity = intensity;
    this.applyBloomToGroup(this.objectsGroup, intensity);
    this.applyBloomToGroup(this.vectorGroup, intensity);
  }

  private applyBloomToGroup(group: THREE.Group, intensity: 'vibrant' | 'subtle' | 'off') {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => this.applyBloomToMaterial(m, intensity));
        } else if (mat) {
          this.applyBloomToMaterial(mat, intensity);
        }
      }
    });
  }

  private applyBloomToMaterial(mat: THREE.Material, intensity: 'vibrant' | 'subtle' | 'off') {
    const stdMat = mat as THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
    if (stdMat.emissive) {
      if (mat.userData.origEmissiveHex === undefined) {
        mat.userData.origEmissiveHex = stdMat.emissive.getHex();
        mat.userData.origEmissiveIntensity = stdMat.emissiveIntensity ?? 0;
      }
      const origHex = mat.userData.origEmissiveHex as number;
      const origInt = (mat.userData.origEmissiveIntensity as number) || 0;

      // Never inject fake emissive glow onto solid diffuse/metallic geometry
      if (origHex === 0 || origInt <= 0) {
        stdMat.emissive.setHex(0x000000);
        stdMat.emissiveIntensity = 0;
        return;
      }

      stdMat.emissive.setHex(origHex);
      if (intensity === 'vibrant') {
        // Selective HDR peak (> 0.68 luminance threshold) on true light-emitting elements only
        stdMat.emissiveIntensity = Math.min(2.05, Math.max(1.22, origInt * 1.15));
      } else if (intensity === 'subtle') {
        stdMat.emissiveIntensity = Math.min(0.85, Math.max(0.24, origInt * 0.62));
      } else {
        // 'off': Preserve readable self-colored indicators without HDR bloom glare
        stdMat.emissiveIntensity = Math.min(0.45, Math.max(0.12, origInt * 0.35));
      }
    }
  }

  public update(context: SimRenderContext) {
    if (!this.currentType) return;
    this.vectorGroup.visible = context.showVectors;
    this.labelsGroup.visible = context.showLabels;
    if (context.bloomIntensity && context.bloomIntensity !== this.currentBloomIntensity) {
      this.setBloomIntensity(context.bloomIntensity);
    }

    switch (this.currentType) {
      case 'projectile-motion':
        this.updateProjectile(context);
        break;
      case 'inclined-plane-friction':
        this.updateInclinedPlane(context);
        break;
      case 'shm-spring-pendulum':
        this.updateSHM(context);
        break;
      case 'electric-field-charges':
        this.updateElectricField(context);
        break;
      case 'lcr-circuit':
        this.updateLCR(context);
        break;
      case 'youngs-double-slit':
        this.updateYDSE(context);
        break;
      case 'vernier-caliper':
        this.updateVernier(context);
        break;
      case 'bohr-atom-spectrum':
        this.updateBohrAtom(context);
        break;
      case 'vector-operations':
        this.updateVectorOps(context);
        break;
      case 'gravitational-orbit':
        this.updateOrbit(context);
        break;
      case 'lorentz-force-cyclotron':
        this.updateCyclotron(context);
        break;
      case 'ray-optics-mirrors':
        this.rayOpticsLab.updateMirrors(context);
        break;
      case 'ray-optics-refraction-tir':
        this.rayOpticsLab.updateRefractionLab(context);
        break;
      case 'ray-optics-lens-prism':
        this.rayOpticsLab.updateThinLensLab(context);
        break;
      case 'ray-optics-instruments':
        this.rayOpticsLab.updateInstruments(context);
        break;
      case 'ray-optics-human-eye':
        this.rayOpticsLab.updateHumanEye(context);
        break;
      case 'screw-gauge':
        this.updateScrewGauge(context);
        break;
      case 'circular-motion':
        this.updateCircularMotion(context);
        break;
      case 'pure-rolling-motion':
        this.updatePureRolling(context);
        break;
      case 'electromagnetic-induction':
        this.updateEMI(context);
        break;
      case 'photoelectric-effect':
        this.updatePhotoelectric(context);
        break;
      case 'thermo-pv-cycle':
        this.updateThermoPVCycle(context);
        break;
      case 'doppler-effect':
        this.updateDopplerEffect(context);
        break;
      case 'biot-savart-ampere':
        this.updateBiotSavart(context);
        break;
      case 'gauss-law-flux':
        this.updateGaussLaw(context);
        break;
      case 'bernoulli-fluid-flow':
        this.updateBernoulliFlow(context);
        break;
      case 'wave-optics-huygens':
        this.waveOpticsLab.updateHuygens(context);
        break;
      case 'wave-optics-diffraction':
        this.waveOpticsLab.updateDiffraction(context);
        break;
      case 'wave-optics-interference':
        this.waveOpticsLab.updateInterference(context);
        break;
      case 'wave-optics-polarization':
        this.waveOpticsLab.updatePolarizationLab(context);
        break;
      case 'standing-waves-acoustics':
        this.updateStandingWaves(context);
        break;
      case 'radioactivity-nuclear-decay':
        this.updateRadioactivity(context);
        break;
      case 'heat-transfer-radiation':
        this.updateHeatRadiation(context);
        break;
      case 'work-energy-collisions':
        this.updateCollisions(context);
        break;
      case 'newton-laws-pulley':
        this.updatePulley(context);
        break;
      case 'relative-motion-kinematics':
        this.updateRelativeMotion(context);
        break;
      case 'elasticity-viscosity-stokes':
        this.updateElasticityStokes(context);
        break;
      case 'center-of-mass-ragdoll':
        this.updateRagdollCOM(context);
        break;
      case 'van-de-graaff-generator':
        this.updateVanDeGraaff(context);
        break;
      case 'wheatstone-meter-bridge':
        this.updateMeterBridge(context);
        break;
      case 'capacitance-dielectric':
        this.curriculumLab.updateCapacitance(context);
        break;
      case 'magnetism-matter-dipole':
        this.curriculumLab.updateMagnetismMatter(context);
        break;
      case 'em-waves-maxwell':
        this.curriculumLab.updateEMWaves(context);
        break;
      case 'semiconductor-pn-logic':
        this.curriculumLab.updateSemiconductor(context);
        break;
      case 'thermal-expansion-calorimetry':
        this.curriculumLab.updateThermalExpansion(context);
        break;
      case 'ktg-maxwell-chamber':
        this.curriculumLab.updateKTGChamber(context);
        break;
      case 'rutherford-scattering':
        this.curriculumLab.updateRutherford(context);
        break;
      case 'resonance-tube-sound':
        this.curriculumLab.updateResonanceTube(context);
        break;
    }
  }

  public cleanup() {
    while (this.objectsGroup.children.length > 0) {
      const obj = this.objectsGroup.children[0];
      this.disposeObject(obj);
      this.objectsGroup.remove(obj);
    }
    while (this.vectorGroup.children.length > 0) {
      const obj = this.vectorGroup.children[0];
      this.disposeObject(obj);
      this.vectorGroup.remove(obj);
    }
    while (this.labelsGroup.children.length > 0) {
      const obj = this.labelsGroup.children[0];
      this.disposeObject(obj);
      this.labelsGroup.remove(obj);
    }
    this.trajectoryLine = null;
    this.trajectoryGlowLine = null;
    this.bounceTrajLine = null;
    this.activeTrailLine = null;
    this.trajectoryPoints = [];
    this.particleSystem = null;

    if (this.ragdollSimulator) {
      this.ragdollSimulator.dispose();
      this.ragdollSimulator = null;
    }
    this.ragdollMeshes.clear();
    this.ragdollComBeacon = null;
    this.ragdollAnalyticLine = null;
    this.ragdollSimTrailLine = null;
    this.ragdollTrailDotsGroup = null;
    this.ragdollLimbConnectingLines = null;

    if (this.projectileRagdollSimulator) {
      this.projectileRagdollSimulator.dispose();
      this.projectileRagdollSimulator = null;
    }
    this.projectileRagdollMeshes.clear();
    this.projectilePrimaryInstancedDots = null;
    this.projectileActiveInstancedDots = null;
    this.projectileBounceInstancedDots = null;
    this.idealVacuumTrajectoryLine = null;
    this.projectileSpatialGuidesGroup = null;
    this.projectileBeaconGroup = null;
    this.projectileImpactReticle = null;
    this.projectileLiveAltitudeLine = null;
    this.projectileGroundTrackLine = null;

    if (this.ydseScreenTexture) {
      this.ydseScreenTexture.dispose();
      this.ydseScreenTexture = null;
    }
    if (this.ydseScreenCanvas) {
      this.ydseScreenCanvas.width = 0;
      this.ydseScreenCanvas.height = 0;
      this.ydseScreenCanvas = null;
    }
    this.rayOpticsLab.cleanup();
    this.waveOpticsLab.cleanup();
    this.curriculumLab.cleanup();
    this.ydseScreenCacheKey = '';
    this.lastProjectileParamsStr = '';
    this.projectilePath = [];
    this.projectileTotalTime = 0;
    this.activeHiddenVectorIds = new Set();
    this.currentType = null;
  }

  private disposeObject(obj: THREE.Object3D) {
    if (!obj) return;
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTexs = new Set<THREE.Texture>();

    const disposeTexture = (tex: unknown) => {
      if (
        tex &&
        typeof tex === 'object' &&
        (tex as THREE.Texture).isTexture &&
        typeof (tex as THREE.Texture).dispose === 'function' &&
        !disposedTexs.has(tex as THREE.Texture)
      ) {
        disposedTexs.add(tex as THREE.Texture);
        (tex as THREE.Texture).dispose();
      }
    };

    const disposeMaterial = (mat: THREE.Material | undefined | null) => {
      if (!mat || disposedMats.has(mat)) return;
      disposedMats.add(mat);
      const anyMat = mat as unknown as Record<string, unknown>;
      for (const key of Object.keys(anyMat)) {
        disposeTexture(anyMat[key]);
      }
      const uniforms = anyMat.uniforms as Record<string, { value?: unknown }> | undefined;
      if (uniforms && typeof uniforms === 'object') {
        for (const uKey of Object.keys(uniforms)) {
          const val = uniforms[uKey]?.value;
          if (Array.isArray(val)) {
            val.forEach(disposeTexture);
          } else {
            disposeTexture(val);
          }
        }
      }
      if (typeof mat.dispose === 'function') {
        mat.dispose();
      }
    };

    obj.traverse((child) => {
      const ud = child.userData;
      if (ud) {
        if (ud.sharedGeo && typeof ud.sharedGeo.dispose === 'function' && !disposedGeos.has(ud.sharedGeo)) {
          disposedGeos.add(ud.sharedGeo);
          ud.sharedGeo.dispose();
        }
        if (ud.sharedMat) disposeMaterial(ud.sharedMat);
        if (ud.sharedMatCyan) disposeMaterial(ud.sharedMatCyan);
        if (ud.sharedMatReturn) disposeMaterial(ud.sharedMatReturn);
        if (ud.tubeMat) disposeMaterial(ud.tubeMat);
        if (ud.sharedLineMat) disposeMaterial(ud.sharedLineMat);
        if (ud.sharedArrowMat) disposeMaterial(ud.sharedArrowMat);
        if (ud.texture) disposeTexture(ud.texture);
        if (ud.canvas && typeof HTMLCanvasElement !== 'undefined' && ud.canvas instanceof HTMLCanvasElement) {
          ud.canvas.width = 0;
          ud.canvas.height = 0;
        }
        ud.canvas = null;
        ud.ctx = null;
        ud.texture = null;
      }
      const light = child as THREE.Light & { shadow?: THREE.LightShadow | null };
      if ((light as unknown as { isLight?: boolean }).isLight && light.shadow) {
        light.shadow.dispose();
      }
      const mesh = child as THREE.Mesh;
      if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) {
        (mesh as unknown as THREE.InstancedMesh).dispose();
      }
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          disposeMaterial(mat);
        }
      }
    });
  }

  // --- Safe BufferGeometry Line Updater (prevents Three.js setFromPoints buffer overflow warnings) ---
  public setLinePoints(target: { geometry: THREE.BufferGeometry }, points: THREE.Vector3[]) {
    const oldGeo = target.geometry;
    const posAttr = oldGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (posAttr && posAttr.count === points.length && posAttr.itemSize === 3) {
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < points.length; i++) {
        arr[i * 3] = points[i].x;
        arr[i * 3 + 1] = points[i].y;
        arr[i * 3 + 2] = points[i].z;
      }
      posAttr.needsUpdate = true;
      oldGeo.computeBoundingSphere();
      return;
    }
    const nextGeo = new THREE.BufferGeometry().setFromPoints(points);
    target.geometry = nextGeo;
    oldGeo.dispose();
  }

  // --- Helper: Parse inline math tokens (subscripts _{...}/_x and superscripts ^{...}/^x) for crisp 3D labels ---
  private parseMathLabelRuns(raw: string): { text: string; script: 'normal' | 'sub' | 'sup' }[] {
    const runs: { text: string; script: 'normal' | 'sub' | 'sup' }[] = [];
    let i = 0;
    let buf = '';
    const flush = () => {
      if (buf.length > 0) {
        runs.push({ text: buf, script: 'normal' });
        buf = '';
      }
    };
    while (i < raw.length) {
      const ch = raw[i];
      if ((ch === '_' || ch === '^') && i + 1 < raw.length) {
        const script = ch === '_' ? 'sub' : 'sup';
        if (raw[i + 1] === '{') {
          const closeIdx = raw.indexOf('}', i + 2);
          if (closeIdx !== -1) {
            flush();
            runs.push({ text: raw.slice(i + 2, closeIdx), script });
            i = closeIdx + 1;
            continue;
          }
        } else {
          // Single-token subscript/superscript like f_o, i_c, δ_m, A_R, x^2, F_ext
          const match = raw.slice(i + 1).match(/^([A-Za-z0-9+\-°∞λθϕ]+)/);
          if (match && match[1].length <= 4) {
            flush();
            runs.push({ text: match[1], script });
            i += 1 + match[1].length;
            continue;
          }
        }
      }
      buf += ch;
      i++;
    }
    flush();
    return runs;
  }

  // --- Helper: Crisp HiDPI Text Billboard Sprite with Cached Canvas Reuse & Math Typography ---
  private drawLabelCanvas(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    text: string,
    colorHex: string
  ): number {
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const baseFont = '700 26px "Plus Jakarta Sans", "KaTeX_Main", system-ui, -apple-system, sans-serif';
    const scriptFont = '700 18px "Plus Jakarta Sans", "KaTeX_Main", system-ui, -apple-system, sans-serif';
    const runs = this.parseMathLabelRuns(text);

    // Measure total rendered width across normal + sub/superscript runs
    let totalWidth = 0;
    const measuredRuns = runs.map((run) => {
      ctx.font = run.script === 'normal' ? baseFont : scriptFont;
      const w = ctx.measureText(run.text).width;
      totalWidth += w;
      return { ...run, width: w };
    });

    const maxInnerWidth = cw - 42;
    const scaleX = totalWidth > maxInnerWidth && totalWidth > 0 ? maxInnerWidth / totalWidth : 1;
    const renderedWidth = totalWidth * scaleX;
    const pillWidth = Math.max(120, Math.min(cw - 14, Math.ceil(renderedWidth) + 46));
    const pillHeight = ch - 14;
    const pillX = (cw - pillWidth) * 0.5;
    const pillY = 7;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 24, 0.90)';
    ctx.beginPath();
    if (typeof (ctx as any).roundRect === 'function') {
      (ctx as any).roundRect(pillX, pillY, pillWidth, pillHeight, 16);
    } else {
      ctx.rect(pillX, pillY, pillWidth, pillHeight);
    }
    ctx.fill();

    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3.0;
    ctx.stroke();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#edf2f7';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // Paint centered math-formatted text with horizontal fit scaling only if needed
    ctx.translate(cw * 0.5, ch * 0.5 + 1);
    if (scaleX < 1) {
      ctx.scale(scaleX, 1);
    }
    let cursorX = -totalWidth * 0.5;
    for (const run of measuredRuns) {
      ctx.font = run.script === 'normal' ? baseFont : scriptFont;
      const yOffset = run.script === 'sub' ? 9 : run.script === 'sup' ? -10 : 0;
      ctx.fillText(run.text, cursorX, yOffset);
      cursorX += run.width;
    }
    ctx.restore();

    return pillWidth / cw;
  }

  private getRequiredLabelCanvasWidth(text: string): number {
    if (text.length > 46) return 1024;
    if (text.length > 28) return 768;
    return 512;
  }

  private createTextSprite(text: string, colorHex = '#22c55e'): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = this.getRequiredLabelCanvasWidth(text);
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    let pillFraction = 0.65;
    if (ctx) {
      pillFraction = this.drawLabelCanvas(canvas, ctx, text, colorHex);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    const material = new THREE.SpriteMaterial({
      map: texture,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });

    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 1050;
    const baseScaleY = 0.62;
    const baseScaleX = (canvas.width / canvas.height) * baseScaleY;
    sprite.scale.set(baseScaleX, baseScaleY, 1);
    sprite.userData = {
      text,
      colorHex,
      canvas,
      ctx,
      texture,
      baseScaleX,
      baseScaleY,
      pillFraction,
      anchorPos: new THREE.Vector3(),
      desiredVisible: true,
      hiddenByFilter: false,
    };
    return sprite;
  }

  private updateArrowLabel(name: string, text: string, colorHex: string, position: THREE.Vector3, visible = true) {
    const trimmed = text ? text.trim() : '';
    let sprite = this.labelsGroup.getObjectByName(`label-${name}`) as THREE.Sprite | undefined;

    // Never allocate or redraw canvases for hidden or empty labels
    if (!visible || !trimmed) {
      if (sprite) {
        sprite.userData.desiredVisible = false;
        sprite.visible = false;
      }
      return;
    }

    if (!sprite) {
      sprite = this.createTextSprite(trimmed, colorHex);
      sprite.name = `label-${name}`;
      this.labelsGroup.add(sprite);
    } else if (sprite.userData.text !== trimmed || sprite.userData.colorHex !== colorHex) {
      const neededWidth = this.getRequiredLabelCanvasWidth(trimmed);
      const canvas = sprite.userData.canvas as HTMLCanvasElement | undefined;
      const ctx = sprite.userData.ctx as CanvasRenderingContext2D | undefined;
      const tex = sprite.userData.texture as THREE.CanvasTexture | undefined;

      // In-place canvas redraw when texture tier matches (zero GPU reallocation)
      if (canvas && ctx && tex && canvas.width === neededWidth) {
        sprite.userData.pillFraction = this.drawLabelCanvas(canvas, ctx, trimmed, colorHex);
        sprite.userData.text = trimmed;
        sprite.userData.colorHex = colorHex;
        tex.needsUpdate = true;
      } else {
        this.labelsGroup.remove(sprite);
        this.disposeObject(sprite);
        sprite = this.createTextSprite(trimmed, colorHex);
        sprite.name = `label-${name}`;
        this.labelsGroup.add(sprite);
      }
    }

    const ud = sprite.userData;
    if (ud.anchorPos instanceof THREE.Vector3) {
      ud.anchorPos.copy(position);
    } else {
      ud.anchorPos = position.clone();
    }
    ud.desiredVisible = true;
    ud.hiddenByFilter = this.activeHiddenVectorIds.has(name);

    sprite.position.copy(position);
    sprite.visible = !ud.hiddenByFilter;
  }

  // --- Helper: Apply Hidden Vectors Filter ---
  public setHiddenVectors(hiddenIds: Set<string>) {
    this.activeHiddenVectorIds = hiddenIds;
    this.vectorGroup.children.forEach((child) => {
      if (child.name && hiddenIds.has(child.name)) {
        child.visible = false;
      }
    });
    this.labelsGroup.children.forEach((child) => {
      const arrowName = child.name.replace('label-', '');
      const isHidden = hiddenIds.has(arrowName);
      child.userData.hiddenByFilter = isHidden;
      if (isHidden) {
        child.visible = false;
      }
    });
  }

  // --- Accessor for camera-relative label LOD & overlap controller in ThreePhysicsCanvas ---
  public getLabelsGroup(): THREE.Group {
    return this.labelsGroup;
  }

  // --- Helper: Safe Vector Direction Guard (prevents NaN quaternions on zero-length vectors) ---
  private setSafeArrowDirection(
    arrow: THREE.ArrowHelper | null | undefined,
    x: number,
    y: number,
    z: number,
    fallbackX = 1,
    fallbackY = 0,
    fallbackZ = 0
  ) {
    if (!arrow) return;
    const lenSq = x * x + y * y + z * z;
    if (Number.isFinite(lenSq) && lenSq > 1e-8) {
      this.tempDirVec.set(x, y, z).normalize();
    } else {
      this.tempDirVec.set(fallbackX, fallbackY, fallbackZ).normalize();
    }
    arrow.setDirection(this.tempDirVec);
  }

  // --- Helper: Create Arrow Vector ---
  private createArrow(name: string, color: number, origin = new THREE.Vector3(), dir = new THREE.Vector3(1, 0, 0), length = 1): THREE.ArrowHelper {
    const safeDir = dir.lengthSq() > 1e-8 ? dir.clone().normalize() : new THREE.Vector3(1, 0, 0);
    const safeLen = Number.isFinite(length) ? Math.max(0.1, length) : 1;
    const arrow = new THREE.ArrowHelper(safeDir, origin, safeLen, color, 0.45, 0.22);
    arrow.name = name;
    arrow.renderOrder = 999;
    this.vectorGroup.add(arrow);
    return arrow;
  }

  // ==========================================
  // 1. PROJECTILE MOTION & REALISTIC RAGDOLL PHYSICS
  // ==========================================
  private setupProjectile(ctx: SimRenderContext) {
    const isDark = ctx.isDark;

    // 1. Launch Platform / Ground Terrain Runway
    const terrainGroup = new THREE.Group();
    terrainGroup.name = 'projectile-terrain-group';

    const groundGeo = new THREE.PlaneGeometry(80, 24);
    const groundMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0xe2e8f0,
      roughness: 0.85,
      metalness: 0.15,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(25, 0, 0);
    terrainGroup.add(ground);

    // Distance Metric Marker Posts & Grid Stripes (every 5m up to 60m)
    for (let i = 0; i <= 12; i++) {
      const dist = i * 5;
      const stripeGeo = new THREE.BoxGeometry(0.12, 0.02, 18);
      const stripeMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? (isDark ? 0x38bdf8 : 0x0284c7) : (isDark ? 0x475569 : 0x94a3b8),
      });
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(dist, 0.01, 0);
      terrainGroup.add(stripe);

      // Distance post marker on side of runway
      const postGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.8, 16);
      const postMat = new THREE.MeshStandardMaterial({
        color: dist % 10 === 0 ? 0xf59e0b : (isDark ? 0x64748b : 0x94a3b8),
        metalness: 0.7,
      });
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(dist, 0.4, -9.5);
      terrainGroup.add(post);
    }
    
    this.objectsGroup.add(terrainGroup);

    // 2. Launch Fortress Tower (Scales with initial height h0)
    const towerGroup = new THREE.Group();
    towerGroup.name = 'projectile-tower-base';

    const towerGeo = new THREE.BoxGeometry(4.0, 1.0, 4.0);
    const towerMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x64748b,
      roughness: 0.7,
      metalness: 0.3,
    });
    const towerMesh = new THREE.Mesh(towerGeo, towerMat);
    towerMesh.name = 'tower-mesh';
    towerMesh.position.y = 0.5;
    towerGroup.add(towerMesh);

    // Safety yellow hazard stripes around tower top
    const hazardGeo = new THREE.BoxGeometry(4.1, 0.15, 4.1);
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.4,
      metalness: 0.5,
    });
    const hazardMesh = new THREE.Mesh(hazardGeo, hazardMat);
    hazardMesh.name = 'tower-hazard';
    hazardMesh.position.y = 1.0;
    towerGroup.add(hazardMesh);

    this.objectsGroup.add(towerGroup);

    // 3. Heavy 155mm Artillery Cannon & Mount
    const launcherGroup = new THREE.Group();
    launcherGroup.name = 'cannon-launcher-group';

    // Turret Base Plate
    const basePlateGeo = new THREE.CylinderGeometry(1.6, 1.8, 0.4, 32);
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x334155,
      metalness: 0.85,
      roughness: 0.3,
    });
    const basePlate = new THREE.Mesh(basePlateGeo, darkMetalMat);
    basePlate.position.y = -0.2;
    launcherGroup.add(basePlate);

    // Carriage side cheeks
    const cheekGeo = new THREE.BoxGeometry(0.4, 0.8, 1.4);
    const carriageMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x475569 : 0x64748b,
      metalness: 0.8,
      roughness: 0.3,
    });
    const cheekL = new THREE.Mesh(cheekGeo, carriageMat);
    cheekL.position.set(0, -0.15, 0.75);
    launcherGroup.add(cheekL);

    const cheekR = new THREE.Mesh(cheekGeo, carriageMat);
    cheekR.position.set(0, -0.15, -0.75);
    launcherGroup.add(cheekR);

    // Elevation Trunnion Pivot - perfectly centered at launch origin y=0
    const trunnionGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.8, 24);
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.2 });
    const trunnion = new THREE.Mesh(trunnionGeo, brassMat);
    trunnion.rotation.x = Math.PI / 2;
    trunnion.position.y = 0;
    launcherGroup.add(trunnion);

    // Elevation Protractor Angle Dial
    const dialGeo = new THREE.RingGeometry(0.5, 0.75, 32, 1, 0, Math.PI / 2);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
    const dial = new THREE.Mesh(dialGeo, dialMat);
    dial.position.set(0, 0, 0.95);
    launcherGroup.add(dial);

    // Cannon Barrel with Recoil Jacket & Muzzle Brake
    const cannon = new THREE.Group();
    cannon.name = 'cannon-barrel';
    cannon.position.y = 0;

    // Main rifled tube - hollow open-ended cylinder with double-sided steel
    const barrelGeo = new THREE.CylinderGeometry(0.32, 0.46, 2.8, 32, 1, true);
    const steelMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x64748b : 0x475569,
      metalness: 0.9,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });
    const barrelMesh = new THREE.Mesh(barrelGeo, steelMat);
    barrelMesh.position.y = 1.4;
    cannon.add(barrelMesh);

    // Recoil hydraulic buffer sleeve
    const recoilSleeveGeo = new THREE.CylinderGeometry(0.48, 0.50, 1.2, 28);
    const recoilSleeve = new THREE.Mesh(recoilSleeveGeo, darkMetalMat);
    recoilSleeve.position.y = 0.7;
    cannon.add(recoilSleeve);

    // Muzzle Brake with gas expansion ports
    const muzzleBrakeGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.45, 24, 1, true);
    const muzzleBrake = new THREE.Mesh(muzzleBrakeGeo, brassMat);
    muzzleBrake.position.y = 2.8;
    cannon.add(muzzleBrake);

    // Muzzle Flash Shockwave Burst Mesh
    const flashGeo = new THREE.SphereGeometry(0.7, 16, 16);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
    });
    const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.name = 'cannon-muzzle-flash';
    muzzleFlash.position.y = 3.1;
    cannon.add(muzzleFlash);

    launcherGroup.add(cannon);
    this.objectsGroup.add(launcherGroup);

    // 4. Aerodynamic Artillery Shell Ammunition (Projectile)
    const shellGroup = new THREE.Group();
    shellGroup.name = 'projectile-ball';

    // A. Main cylindrical shell casing (Gunmetal blackened steel)
    const shellSteelMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x1e293b,
      metalness: 0.85,
      roughness: 0.25,
    });
    const shellBodyGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.65, 32);
    const shellBody = new THREE.Mesh(shellBodyGeo, shellSteelMat);
    shellBody.position.y = 0;
    shellGroup.add(shellBody);

    // B. Aerodynamic Ballistic Ogive Nose Cone (Brass/steel cap)
    const ogiveMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.9,
      roughness: 0.2,
    });
    const ogiveGeo = new THREE.ConeGeometry(0.2, 0.45, 32);
    const ogiveMesh = new THREE.Mesh(ogiveGeo, ogiveMat);
    ogiveMesh.position.y = 0.55;
    shellGroup.add(ogiveMesh);

    // C. Copper Rifling Rotating Driving Band (Obturation band)
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      metalness: 0.95,
      roughness: 0.25,
    });
    const bandGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.12, 32);
    const drivingBand = new THREE.Mesh(bandGeo, copperMat);
    drivingBand.position.y = -0.18;
    shellGroup.add(drivingBand);

    // D. Boat-Tail Base & Pyrotechnic Tracer Flare
    const boatTailGeo = new THREE.CylinderGeometry(0.2, 0.16, 0.14, 32);
    const boatTail = new THREE.Mesh(boatTailGeo, shellSteelMat);
    boatTail.position.y = -0.395;
    shellGroup.add(boatTail);

    // Pyrotechnic Tracer Flare Glow at rear of ammunition
    const tracerGeo = new THREE.SphereGeometry(0.12, 16, 16);
    const tracerMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf97316,
      emissiveIntensity: 2.8,
      roughness: 0.1,
    });
    const tracerMesh = new THREE.Mesh(tracerGeo, tracerMat);
    tracerMesh.position.y = -0.47;
    shellGroup.add(tracerMesh);

    this.objectsGroup.add(shellGroup);

    // 5. Smart Science Lab Trajectory Systems:
    // A. Dynamic Primary Instanced Dotted Flight Path (Smart Science Lab Theme)
    const primaryDotGeo = new THREE.SphereGeometry(0.105, 14, 14);
    const primaryDotMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x38bdf8 : 0x0284c7,
      emissive: isDark ? 0x0284c7 : 0x0369a1,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.8,
    });
    this.projectilePrimaryInstancedDots = new THREE.InstancedMesh(primaryDotGeo, primaryDotMat, 200);
    this.projectilePrimaryInstancedDots.name = 'projectile-primary-instanced-dots';
    this.projectilePrimaryInstancedDots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.objectsGroup.add(this.projectilePrimaryInstancedDots);

    // Dynamic Active Flight Path Instanced Glowing Breadcrumbs in Air (80 instances)
    const activeDotGeo = new THREE.SphereGeometry(0.12, 14, 14);
    const activeDotMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 2.5,
      roughness: 0.15,
      metalness: 0.8,
    });
    this.projectileActiveInstancedDots = new THREE.InstancedMesh(activeDotGeo, activeDotMat, 80);
    this.projectileActiveInstancedDots.name = 'projectile-active-instanced-dots';
    this.projectileActiveInstancedDots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.objectsGroup.add(this.projectileActiveInstancedDots);

    // B. Dynamic Secondary Bounce Instanced Dotted Path (Warning Amber/Orange)
    const bounceDotGeo = new THREE.SphereGeometry(0.095, 12, 12);
    const bounceDotMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.7,
    });
    this.projectileBounceInstancedDots = new THREE.InstancedMesh(bounceDotGeo, bounceDotMat, 120);
    this.projectileBounceInstancedDots.name = 'projectile-bounce-instanced-dots';
    this.projectileBounceInstancedDots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.objectsGroup.add(this.projectileBounceInstancedDots);

    // C. Dotted Lines Tracing Trajectory in Air
    // Full theoretical parabolic trajectory dotted line in air
    const trajGeo = new THREE.BufferGeometry();
    const trajMat = new THREE.LineDashedMaterial({
      color: isDark ? 0x00f0ff : 0x0284c7,
      dashSize: 0.38,
      gapSize: 0.26,
      transparent: true,
      opacity: 0.9,
    });
    this.trajectoryLine = new THREE.Line(trajGeo, trajMat);
    this.trajectoryLine.name = 'trajectory';
    this.objectsGroup.add(this.trajectoryLine);

    // Outer luminous halo dotted line
    const trajGlowMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.38,
      gapSize: 0.26,
      transparent: true,
      opacity: 0.45,
    });
    this.trajectoryGlowLine = new THREE.Line(new THREE.BufferGeometry(), trajGlowMat);
    this.trajectoryGlowLine.name = 'trajectory-glow';
    this.objectsGroup.add(this.trajectoryGlowLine);

    // Ideal Theoretical Vacuum Parabola Reference Line in Air (Amber Dotted Line)
    const idealTrajGeo = new THREE.BufferGeometry();
    const idealTrajMat = new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 0.45,
      gapSize: 0.28,
      transparent: true,
      opacity: 0.8,
    });
    this.idealVacuumTrajectoryLine = new THREE.Line(idealTrajGeo, idealTrajMat);
    this.idealVacuumTrajectoryLine.name = 'projectile-ideal-vacuum-line';
    this.objectsGroup.add(this.idealVacuumTrajectoryLine);

    // Bounce trajectory dotted line in air
    const bounceGeo = new THREE.BufferGeometry();
    const bounceMat = new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 0.35,
      gapSize: 0.25,
      transparent: true,
      opacity: 0.85,
    });
    this.bounceTrajLine = new THREE.Line(bounceGeo, bounceMat);
    this.bounceTrajLine.name = 'projectile-bounce-path';
    this.objectsGroup.add(this.bounceTrajLine);

    // Active flight dotted tracer (illuminated breadcrumb trail behind projectile in air)
    const activeTrailGeo = new THREE.BufferGeometry();
    const activeTrailMat = new THREE.LineDashedMaterial({
      color: isDark ? 0x10b981 : 0x059669,
      dashSize: 0.32,
      gapSize: 0.2,
      transparent: true,
      opacity: 1.0,
    });
    this.activeTrailLine = new THREE.Line(activeTrailGeo, activeTrailMat);
    this.activeTrailLine.name = 'projectile-active-trail';
    this.objectsGroup.add(this.activeTrailLine);

    // Live vertical altitude drop dotted line from projectile in air to ground
    const liveAltGeo = new THREE.BufferGeometry();
    const liveAltMat = new THREE.LineDashedMaterial({
      color: isDark ? 0x00f0ff : 0x0284c7,
      dashSize: 0.25,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.85,
    });
    this.projectileLiveAltitudeLine = new THREE.Line(liveAltGeo, liveAltMat);
    this.projectileLiveAltitudeLine.name = 'projectile-live-altitude-line';
    this.objectsGroup.add(this.projectileLiveAltitudeLine);

    // Ground projection horizontal range guideline
    const groundTrackGeo = new THREE.BufferGeometry();
    const groundTrackMat = new THREE.LineDashedMaterial({
      color: isDark ? 0x64748b : 0x94a3b8,
      dashSize: 0.35,
      gapSize: 0.25,
      transparent: true,
      opacity: 0.45,
    });
    this.projectileGroundTrackLine = new THREE.Line(groundTrackGeo, groundTrackMat);
    this.projectileGroundTrackLine.name = 'projectile-ground-track-line';
    this.objectsGroup.add(this.projectileGroundTrackLine);

    // Spatial Altitude Guide Lines (Dotted Vertical Drops anchoring trajectory in 3D air)
    this.projectileSpatialGuidesGroup = new THREE.Group();
    this.projectileSpatialGuidesGroup.name = 'projectile-spatial-guides-group';
    for (let k = 0; k < 6; k++) {
      const guideLine = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineDashedMaterial({
          color: isDark ? 0x0284c7 : 0x0369a1,
          dashSize: 0.25,
          gapSize: 0.2,
          transparent: true,
          opacity: 0.55,
        })
      );
      guideLine.name = `spatial-guide-${k}`;
      this.projectileSpatialGuidesGroup.add(guideLine);
    }
    this.objectsGroup.add(this.projectileSpatialGuidesGroup);

    // D. Active Projectile Radar Beacon Group (Smart Science Lab Reticle)
    this.projectileBeaconGroup = new THREE.Group();
    this.projectileBeaconGroup.name = 'projectile-beacon-group';
    const beaconRing1 = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.38, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.projectileBeaconGroup.add(beaconRing1);
    const beaconRing2 = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.52, 32),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    this.projectileBeaconGroup.add(beaconRing2);
    const beaconCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 2.2 })
    );
    this.projectileBeaconGroup.add(beaconCore);
    this.objectsGroup.add(this.projectileBeaconGroup);

    // E. Collision Impact Ground Reticle & Dynamic Shockwave
    this.projectileImpactReticle = new THREE.Group();
    this.projectileImpactReticle.name = 'projectile-impact-reticle';
    const impactRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(1.2, 1.35, 32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    impactRingOuter.rotation.x = -Math.PI / 2;
    this.projectileImpactReticle.add(impactRingOuter);
    const impactRingInner = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.65, 32),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    impactRingInner.rotation.x = -Math.PI / 2;
    this.projectileImpactReticle.add(impactRingInner);
    const shockwaveMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.25, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    shockwaveMesh.name = 'impact-shockwave-ring';
    shockwaveMesh.rotation.x = -Math.PI / 2;
    this.projectileImpactReticle.add(shockwaveMesh);
    this.objectsGroup.add(this.projectileImpactReticle);

    // D. Trajectory Strobe / Time Waypoint Markers Group
    const waypointsGroup = new THREE.Group();
    waypointsGroup.name = 'projectile-waypoints-group';
    for (let i = 0; i < 6; i++) {
      const wpMarker = new THREE.Group();
      wpMarker.name = `waypoint-marker-${i}`;

      const dotGeo = new THREE.SphereGeometry(0.14, 12, 12);
      const dotMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
      });
      const dot = new THREE.Mesh(dotGeo, dotMat);
      wpMarker.add(dot);

      // Vertical guide drop line down to plane
      const dropLineGeo = new THREE.BufferGeometry();
      const dropLineMat = new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.3,
        gapSize: 0.2,
        transparent: true,
        opacity: 0.7,
      });
      const dropLine = new THREE.Line(dropLineGeo, dropLineMat);
      dropLine.name = 'drop-line';
      wpMarker.add(dropLine);

      waypointsGroup.add(wpMarker);
    }
    this.objectsGroup.add(waypointsGroup);

    // 6. Apex Peak Indicator Beacon & Geometry
    const apexGroup = new THREE.Group();
    apexGroup.name = 'projectile-apex-group';

    const apexSphereGeo = new THREE.SphereGeometry(0.28, 16, 16);
    const apexSphereMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xdb2777,
      emissiveIntensity: 0.9,
    });
    const apexSphere = new THREE.Mesh(apexSphereGeo, apexSphereMat);
    apexGroup.add(apexSphere);

    // Apex Pulsing Halo Ring
    const apexRingGeo = new THREE.RingGeometry(0.35, 0.45, 24);
    const apexRingMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide });
    const apexRing = new THREE.Mesh(apexRingGeo, apexRingMat);
    apexRing.name = 'apex-ring';
    apexGroup.add(apexRing);

    // Vertical Dotted Height Line down to ground/incline
    const apexLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -10, 0),
    ]);
    const apexLineMat = new THREE.LineDashedMaterial({
      color: 0xec4899,
      dashSize: 0.4,
      gapSize: 0.2,
    });
    const apexLine = new THREE.Line(apexLineGeo, apexLineMat);
    apexLine.name = 'apex-line';
    apexGroup.add(apexLine);

    // Horizontal Guideline to y-axis (shows H_max elevation level)
    const apexHLineGeo = new THREE.BufferGeometry();
    const apexHLineMat = new THREE.LineDashedMaterial({
      color: 0xf472b6,
      dashSize: 0.4,
      gapSize: 0.2,
      transparent: true,
      opacity: 0.75,
    });
    const apexHLine = new THREE.Line(apexHLineGeo, apexHLineMat);
    apexHLine.name = 'apex-h-line';
    apexGroup.add(apexHLine);

    // Osculating Curvature Circle Arc at Apex (JEE Advanced: ρ = u² cos²θ / g)
    const curvatureGeo = new THREE.BufferGeometry();
    const curvatureMat = new THREE.LineBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.85,
    });
    const curvatureLine = new THREE.Line(curvatureGeo, curvatureMat);
    curvatureLine.name = 'apex-curvature-arc';
    apexGroup.add(curvatureLine);

    this.objectsGroup.add(apexGroup);

    // 7. Landing Target Bullseye & Impact Crater
    const targetRingGroup = new THREE.Group();
    targetRingGroup.name = 'projectile-target-group';

    const outerRingGeo = new THREE.RingGeometry(1.2, 1.4, 32);
    const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.02;
    targetRingGroup.add(outerRing);

    const innerRingGeo = new THREE.RingGeometry(0.4, 0.6, 32);
    const innerRing = new THREE.Mesh(innerRingGeo, outerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.02;
    targetRingGroup.add(innerRing);

    // Impact Scorch Crater (grows and fades upon landing)
    const craterGeo = new THREE.CircleGeometry(1.8, 32);
    const craterMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.95,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const crater = new THREE.Mesh(craterGeo, craterMat);
    crater.name = 'impact-crater';
    crater.rotation.x = -Math.PI / 2;
    crater.position.y = 0.025;
    targetRingGroup.add(crater);

    // Blast dust ring
    const dustGeo = new THREE.RingGeometry(0.1, 0.8, 24);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const dust = new THREE.Mesh(dustGeo, dustMat);
    dust.name = 'impact-dust';
    dust.rotation.x = -Math.PI / 2;
    dust.position.y = 0.03;
    targetRingGroup.add(dust);

    this.objectsGroup.add(targetRingGroup);

    // Ground baseline range dimension line
    const rangeDimGeo = new THREE.BufferGeometry();
    const rangeDimMat = new THREE.LineDashedMaterial({
      color: 0xef4444,
      dashSize: 0.5,
      gapSize: 0.25,
    });
    const rangeDimLine = new THREE.Line(rangeDimGeo, rangeDimMat);
    rangeDimLine.name = 'range-dimension-line';
    this.objectsGroup.add(rangeDimLine);

    // 7B. Launch Platform & Angle Indicator Group
    const launchGroup = new THREE.Group();
    launchGroup.name = 'projectile-launch-group';
    const angleArcGeo = new THREE.BufferGeometry();
    const angleArcMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const angleArc = new THREE.Line(angleArcGeo, angleArcMat);
    angleArc.name = 'launch-angle-arc';
    launchGroup.add(angleArc);
    this.objectsGroup.add(launchGroup);

    // 8. Anatomically Articulated Crash-Test Dummy Ragdoll (Rapier 3D Physics Engine)
    this.projectileRagdollSimulator = new RagdollPhysicsSimulator();
    this.projectileRagdollSimulator.initialize().catch((err) => {
      console.warn('Projectile Rapier simulator init warning:', err);
    });
    this.projectileRagdollMeshes.clear();

    const ragdoll = new THREE.Group();
    ragdoll.name = 'target-ragdoll';

    // Target Stand Platform beneath dummy
    const targetStandGroup = new THREE.Group();
    targetStandGroup.name = 'target-stand-group';
    const targetPlateGeo = new THREE.CylinderGeometry(1.5, 1.7, 0.2, 32);
    const targetPlateMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0f172a : 0x475569,
      roughness: 0.6,
      metalness: 0.4,
    });
    const targetPlate = new THREE.Mesh(targetPlateGeo, targetPlateMat);
    targetPlate.position.y = 0.1;
    targetStandGroup.add(targetPlate);

    // Bullseye Rings decal on platform
    const bullseyeRing1 = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 1.3, 32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    bullseyeRing1.rotation.x = -Math.PI / 2;
    bullseyeRing1.position.y = 0.205;
    targetStandGroup.add(bullseyeRing1);

    const bullseyeRing2 = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    bullseyeRing2.rotation.x = -Math.PI / 2;
    bullseyeRing2.position.y = 0.21;
    targetStandGroup.add(bullseyeRing2);
    ragdoll.add(targetStandGroup);

    // Build the 10 Anatomically Articulated Bones driven directly by Rapier WASM
    RAGDOLL_BONES.forEach((bone) => {
      const boneGroup = new THREE.Group();
      boneGroup.name = `proj-bone-${bone.id}`;

      if (bone.id === 'torso') {
        // Torso & Pelvis block with crash test badge
        const torsoMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 0.85, 0.45),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.4 })
        );
        boneGroup.add(torsoMesh);
        // Crash Test quadrant decal
        const decal = new THREE.Mesh(
          new THREE.CircleGeometry(0.18, 32),
          new THREE.MeshBasicMaterial({ color: 0x09090b })
        );
        decal.position.set(0, 0.08, 0.23);
        boneGroup.add(decal);
        const decalYellow = new THREE.Mesh(
          new THREE.RingGeometry(0.08, 0.15, 32, 1, 0, Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
        );
        decalYellow.position.set(0, 0.08, 0.235);
        boneGroup.add(decalYellow);
      } else if (bone.id === 'head') {
        // Helmet head with dark visor
        const headMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.25, 24, 24),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.5 })
        );
        boneGroup.add(headMesh);
        const visorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.14, 0.18),
          new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.1, metalness: 0.9 })
        );
        visorMesh.position.set(0, 0.02, 0.18);
        boneGroup.add(visorMesh);
      } else if (bone.id.includes('Arm')) {
        const armMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.09, 0.35, 8, 16),
          new THREE.MeshStandardMaterial({
            color: bone.id.includes('upper') ? 0xfacc15 : 0x1e293b,
            roughness: 0.4,
            metalness: 0.4,
          })
        );
        boneGroup.add(armMesh);
        const jointMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.1, 16, 16),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.2 })
        );
        jointMesh.position.y = 0.2;
        boneGroup.add(jointMesh);
      } else {
        // Legs & Shins
        const legMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.11, 0.42, 8, 16),
          new THREE.MeshStandardMaterial({
            color: bone.id.includes('upper') ? 0x1e293b : 0xfacc15,
            roughness: 0.4,
            metalness: 0.4,
          })
        );
        boneGroup.add(legMesh);
        const kneeMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 16, 16),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.2 })
        );
        kneeMesh.position.y = 0.24;
        boneGroup.add(kneeMesh);
      }

      this.projectileRagdollMeshes.set(bone.id, boneGroup);
      ragdoll.add(boneGroup);
    });

    this.objectsGroup.add(ragdoll);

    // 9. Velocity Arrow, Acceleration, Drag & Normal Reaction Arrows
    this.createArrow('vel-arrow', 0x22c55e);
    this.createArrow('acc-arrow', 0xef4444);
    this.createArrow('vx-arrow', 0x06b6d4);
    this.createArrow('vy-arrow', 0xf59e0b);
    this.createArrow('drag-arrow', 0xd946ef);
    this.createArrow('normal-impact-arrow', 0xeab308);
  }

  private updateProjectile(ctx: SimRenderContext) {
    const {
      u = 20,
      theta = 45,
      g = 9.8,
      h0 = 0,
      planeAngle = 0,
      dragCoeff = 0,
      restitution = 0.55,
      launchMode = 0,
      freezeJoints = 0,
    } = ctx.params;
    const rad = (theta * Math.PI) / 180;
    const alpha = (planeAngle * Math.PI) / 180;

    // 1. Rotate terrain runway to match planeAngle
    const terrainGroup = this.objectsGroup.getObjectByName('projectile-terrain-group');
    if (terrainGroup) {
      terrainGroup.position.set(0, 0, 0);
      terrainGroup.rotation.z = alpha;
      const ground = terrainGroup.children[0];
      if (ground) {
        ground.position.set(25, 0, 0);
      }
    }

    // 2. Real-Time Dynamic Physics Trajectory Calculation
    const currentParamsStr = JSON.stringify({ u, theta, g, h0, planeAngle, dragCoeff, restitution });
    if (this.lastProjectileParamsStr !== currentParamsStr) {
      this.lastProjectileParamsStr = currentParamsStr;
      this.projectilePath = [];

      let t = 0;
      let x = 0;
      let y = h0;
      let vx = u * Math.cos(rad);
      let vy = u * Math.sin(rad);
      const mass = 4.0; // 4.0 kg projectile shell
      const dt = 0.005; // 200 Hz numerical physics substepping
      let bounces = 0;
      let isBouncing = false;

      const v0 = Math.hypot(vx, vy);
      const fDrag0X = -dragCoeff * v0 * vx;
      const fDrag0Y = -dragCoeff * v0 * vy;

      this.projectilePath.push({
        t,
        x,
        y,
        vx,
        vy,
        bounce: false,
        forceDragX: fDrag0X,
        forceDragY: fDrag0Y,
        impulse: 0,
      });

      while (t < 25 && x < 95 && bounces < 4 && x > -15) {
        const v = Math.hypot(vx, vy);
        const fDx = -dragCoeff * v * vx;
        const fDy = -dragCoeff * v * vy;

        const safeMass = Math.max(0.01, mass || 1);
        const ax = fDx / safeMass;
        const ay = -g + fDy / safeMass;

        x += vx * dt + 0.5 * ax * dt * dt;
        y += vy * dt + 0.5 * ay * dt * dt;
        vx += ax * dt;
        vy += ay * dt;
        t += dt;

        // Incline terrain surface elevation
        const planeY = x * Math.tan(alpha);
        let bounce = false;
        let impulseMag = 0;

        if (y <= planeY && !isBouncing) {
          y = planeY;
          // Normal & Tangential velocities relative to plane
          const v_n = -vx * Math.sin(alpha) + vy * Math.cos(alpha);
          const v_p = vx * Math.cos(alpha) + vy * Math.sin(alpha);

          if (v_n < 0 && Math.abs(v_n) < 0.35) {
            isBouncing = true;
          } else if (v_n < 0) {
            const e = Math.min(0.95, Math.max(0.1, restitution));
            const v_n_new = -v_n * e;
            const v_p_new = v_p * 0.82; // kinetic friction
            vx = v_p_new * Math.cos(alpha) - v_n_new * Math.sin(alpha);
            vy = v_p_new * Math.sin(alpha) + v_n_new * Math.cos(alpha);
            bounce = true;
            bounces++;
            impulseMag = mass * (1 + e) * Math.abs(v_n);
          }
        }
        if (y > planeY + 0.08) isBouncing = false;

        this.projectilePath.push({
          t,
          x,
          y,
          vx,
          vy,
          bounce,
          forceDragX: fDx,
          forceDragY: fDy,
          impulse: impulseMag,
        });
        if (bounces >= 3) break;
      }
      this.projectileTotalTime = t;
    }

    if (this.projectilePath.length === 0) return;

    // First impact analytics
    let firstImpactIdx = this.projectilePath.findIndex((p) => p.bounce);
    if (firstImpactIdx === -1) firstImpactIdx = this.projectilePath.length - 1;
    const impactPoint = this.projectilePath[firstImpactIdx];
    const T = impactPoint.t;
    const range = Math.hypot(impactPoint.x, impactPoint.y);
    const v_impact = Math.hypot(impactPoint.vx, impactPoint.vy);
    const impactImpulse = impactPoint.impulse || 4.0 * (1 + restitution) * v_impact;

    // Primary theoretical flight points & bounce points
    const primaryFlightPoints = this.projectilePath.slice(0, firstImpactIdx + 1);
    const bouncePoints = this.projectilePath.slice(firstImpactIdx);

    // Apex search before first impact
    let max_y = -Infinity;
    let apex_x = 0;
    let t_apex = 0;
    for (let i = 0; i <= firstImpactIdx; i++) {
      if (this.projectilePath[i].y > max_y) {
        max_y = this.projectilePath[i].y;
        apex_x = this.projectilePath[i].x;
        t_apex = this.projectilePath[i].t;
      }
    }
    const vx_apex = u * Math.cos(rad);
    const rho_apex = Math.max(0.1, (vx_apex * vx_apex) / Math.max(0.1, g));

    // Cycle timing
    const cycleDuration = this.projectileTotalTime + 1.8;
    const tInCycle = ctx.simTime % cycleDuration;

    // Interpolate current state
    let currentState = this.projectilePath[this.projectilePath.length - 1];
    let isLanded = true;
    for (let i = 0; i < this.projectilePath.length - 1; i++) {
      if (tInCycle >= this.projectilePath[i].t && tInCycle <= this.projectilePath[i + 1].t) {
        const p1 = this.projectilePath[i];
        const p2 = this.projectilePath[i + 1];
        const f = (tInCycle - p1.t) / (p2.t - p1.t);
        currentState = {
          t: tInCycle,
          x: p1.x + (p2.x - p1.x) * f,
          y: p1.y + (p2.y - p1.y) * f,
          vx: p1.vx + (p2.vx - p1.vx) * f,
          vy: p1.vy + (p2.vy - p1.vy) * f,
          bounce: p1.bounce || p2.bounce,
          forceDragX: (p1.forceDragX ?? 0) + ((p2.forceDragX ?? 0) - (p1.forceDragX ?? 0)) * f,
          forceDragY: (p1.forceDragY ?? 0) + ((p2.forceDragY ?? 0) - (p1.forceDragY ?? 0)) * f,
          impulse: p1.impulse,
        };
        isLanded = false;
        break;
      }
    }

    // 3. Dynamic Physics-Calculated Dotted Lines (Smart Science Lab Theme)
    const dummyObj = new THREE.Object3D();
    const colorCyan = new THREE.Color(0x38bdf8);
    const colorBrightTraversed = new THREE.Color(0xf0f9ff);
    const colorApex = new THREE.Color(0x2dd4bf);
    const colorAmber = new THREE.Color(0xf59e0b);

    // A. Dynamic Physics-Calculated Dotted Trajectory (240 instances)
    // Completely replaces static trajectory lines with real-time force-vector-modulated glowing dots
    if (this.projectilePrimaryInstancedDots) {
      this.projectilePrimaryInstancedDots.visible = ctx.showTrajectory;
      const count = 200;
      const mass = 4.0;

      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1);
        const idx = Math.min(primaryFlightPoints.length - 1, Math.floor(frac * (primaryFlightPoints.length - 1)));
        const pt = primaryFlightPoints[idx];

        if (pt) {
          dummyObj.position.set(pt.x, pt.y, 0);

          // Real-time force vector calculations at this exact trajectory point
          const ptV = Math.hypot(pt.vx, pt.vy);
          const fDx = pt.forceDragX ?? (-dragCoeff * ptV * pt.vx);
          const fDy = pt.forceDragY ?? (-dragCoeff * ptV * pt.vy);
          const fGx = 0;
          const fGy = -mass * g;
          const fNetX = fGx + fDx;
          const fNetY = fGy + fDy;
          const fNetMag = Math.hypot(fNetX, fNetY);

          // Distance from current projectile position
          const distToCur = Math.hypot(pt.x - currentState.x, pt.y - currentState.y);
          const isNearCur = distToCur < 2.0;

          // Scale dots dynamically based on local net force and proximity to projectile
          const forceScaleBonus = Math.min(0.5, (fNetMag / (mass * 9.8)) * 0.25);
          const proximityBonus = isNearCur ? (1.0 - distToCur / 2.0) * 0.8 : 0;
          const wavePhase = (ctx.simTime * 8.0 - frac * 12.0) % (2 * Math.PI);
          const travelingWave = Math.sin(wavePhase) * 0.15;
          const baseScale = 0.95 + forceScaleBonus + proximityBonus + travelingWave;

          dummyObj.scale.set(baseScale, baseScale, baseScale);
          dummyObj.updateMatrix();
          this.projectilePrimaryInstancedDots.setMatrixAt(i, dummyObj.matrix);

          if (pt.t <= tInCycle) {
            // Traversed active path: ionized plasma trail matching current projectile flight state
            const activePulse = 0.85 + 0.35 * Math.sin(ctx.simTime * 10 - i * 0.15);
            const dotCol = colorBrightTraversed.clone().multiplyScalar(activePulse);
            this.projectilePrimaryInstancedDots.setColorAt(i, dotCol);
          } else {
            // Ahead predictive physics path: updates based on current force field
            const isApexZone = Math.abs(pt.t - t_apex) < 0.3;
            // Drag-heavy regions glow with cyan-violet shift; gravity-dominant apex shifts to aquamarine
            let dotCol: THREE.Color;
            if (isApexZone) {
              dotCol = colorApex;
            } else if (dragCoeff > 0.05 && fNetMag > mass * g * 1.2) {
              dotCol = new THREE.Color(0x38bdf8).lerp(new THREE.Color(0xc084fc), Math.min(0.6, (fNetMag - mass * g) / 30));
            } else {
              dotCol = colorCyan;
            }
            this.projectilePrimaryInstancedDots.setColorAt(i, dotCol);
          }
        }
      }
      this.projectilePrimaryInstancedDots.instanceMatrix.needsUpdate = true;
      if (this.projectilePrimaryInstancedDots.instanceColor) {
        this.projectilePrimaryInstancedDots.instanceColor.needsUpdate = true;
      }
    }

    // B. Secondary Dynamic Physics Bounce Instanced Dotted Trajectory (120 instances)
    if (this.projectileBounceInstancedDots) {
      this.projectileBounceInstancedDots.visible = ctx.showTrajectory && bouncePoints.length > 1;
      const countB = 120;
      for (let j = 0; j < countB; j++) {
        if (bouncePoints.length > 1) {
          const frac = j / (countB - 1);
          const bIdx = Math.min(bouncePoints.length - 1, Math.floor(frac * (bouncePoints.length - 1)));
          const bPt = bouncePoints[bIdx];
          if (bPt) {
            dummyObj.position.set(bPt.x, bPt.y, 0);
            const bDist = Math.hypot(bPt.x - currentState.x, bPt.y - currentState.y);
            const bProximity = bDist < 2.0 ? 0.35 : 0;
            const bScale = 0.85 + bProximity;
            dummyObj.scale.set(bScale, bScale, bScale);
            dummyObj.updateMatrix();
            this.projectileBounceInstancedDots.setMatrixAt(j, dummyObj.matrix);
            this.projectileBounceInstancedDots.setColorAt(j, colorAmber);
          }
        } else {
          dummyObj.position.set(0, -999, 0);
          dummyObj.scale.set(0.001, 0.001, 0.001);
          dummyObj.updateMatrix();
          this.projectileBounceInstancedDots.setMatrixAt(j, dummyObj.matrix);
        }
      }
      this.projectileBounceInstancedDots.instanceMatrix.needsUpdate = true;
      if (this.projectileBounceInstancedDots.instanceColor) {
        this.projectileBounceInstancedDots.instanceColor.needsUpdate = true;
      }
    }

    // C. Dotted Lines Tracing Trajectory in Air
    if (this.trajectoryLine) {
      if (ctx.showTrajectory && primaryFlightPoints.length > 1) {
        const fullPts = primaryFlightPoints.map((p) => new THREE.Vector3(p.x, p.y, 0));
        this.setLinePoints(this.trajectoryLine, fullPts);
        this.trajectoryLine.computeLineDistances();
        this.trajectoryLine.visible = true;
      } else {
        this.trajectoryLine.visible = false;
      }
    }
    if (this.trajectoryGlowLine) {
      if (ctx.showTrajectory && primaryFlightPoints.length > 1) {
        const fullPts = primaryFlightPoints.map((p) => new THREE.Vector3(p.x, p.y, 0.01));
        this.setLinePoints(this.trajectoryGlowLine, fullPts);
        this.trajectoryGlowLine.computeLineDistances();
        this.trajectoryGlowLine.visible = true;
      } else {
        this.trajectoryGlowLine.visible = false;
      }
    }
    if (this.bounceTrajLine) {
      if (ctx.showTrajectory && bouncePoints.length > 1) {
        const bPts = bouncePoints.map((p) => new THREE.Vector3(p.x, p.y, 0));
        this.setLinePoints(this.bounceTrajLine, bPts);
        this.bounceTrajLine.computeLineDistances();
        this.bounceTrajLine.visible = true;
      } else {
        this.bounceTrajLine.visible = false;
      }
    }
    if (this.projectileGroundTrackLine) {
      if (ctx.showTrajectory && impactPoint) {
        this.projectileGroundTrackLine.geometry.setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(impactPoint.x, impactPoint.y, 0),
        ]);
        this.projectileGroundTrackLine.computeLineDistances();
        this.projectileGroundTrackLine.visible = true;
      } else {
        this.projectileGroundTrackLine.visible = false;
      }
    }

    // Ideal Theoretical Vacuum Parabola (Amber Reference Arc)
    if (this.idealVacuumTrajectoryLine) {
      if (ctx.showTrajectory && dragCoeff > 0.001) {
        const v0x = u * Math.cos(rad);
        const v0y = u * Math.sin(rad);
        const y0 = h0;
        const safeG = Math.max(0.01, g || 9.8);
        const A_quad = 0.5 * safeG;
        const B_quad = -(v0y - v0x * Math.tan(alpha));
        const C_quad = -y0;
        const disc = B_quad * B_quad - 4 * A_quad * C_quad;
        const tVac = disc >= 0 ? (-B_quad + Math.sqrt(Math.max(0, disc))) / Math.max(1e-4, 2 * A_quad) : 2 * (v0y / safeG);
        const vacPts: THREE.Vector3[] = [];
        const stepsVac = 60;
        for (let s = 0; s <= stepsVac; s++) {
          const tv = (s / stepsVac) * tVac;
          const xv = v0x * tv;
          const yv = y0 + v0y * tv - 0.5 * g * tv * tv;
          vacPts.push(new THREE.Vector3(xv, yv, -0.05));
        }
        this.setLinePoints(this.idealVacuumTrajectoryLine, vacPts);
        this.idealVacuumTrajectoryLine.computeLineDistances();
        this.idealVacuumTrajectoryLine.visible = true;
      } else {
        this.idealVacuumTrajectoryLine.visible = false;
      }
    }

    // Spatial Altitude Guide Lines (Technical Dotted Vertical Drops anchoring path in 3D air)
    if (this.projectileSpatialGuidesGroup) {
      if (ctx.showTrajectory && primaryFlightPoints.length > 2) {
        this.projectileSpatialGuidesGroup.visible = true;
        const guideFracs = [0.15, 0.35, 0.55, 0.72, 0.88, 1.0];
        guideFracs.forEach((frac, idx) => {
          const line = this.projectileSpatialGuidesGroup!.getObjectByName(`spatial-guide-${idx}`) as THREE.Line;
          if (line) {
            const ptIdx = Math.min(primaryFlightPoints.length - 1, Math.floor(frac * (primaryFlightPoints.length - 1)));
            const pt = primaryFlightPoints[ptIdx];
            if (pt) {
              const planeYAtPt = pt.x * Math.tan(alpha);
              if (pt.y > planeYAtPt + 0.15) {
                line.geometry.setFromPoints([
                  new THREE.Vector3(pt.x, pt.y, 0),
                  new THREE.Vector3(pt.x, planeYAtPt, 0),
                ]);
                line.computeLineDistances();
                line.visible = true;
              } else {
                line.visible = false;
              }
            }
          }
        });
      } else {
        this.projectileSpatialGuidesGroup.visible = false;
      }
    }

    if (this.projectileLiveAltitudeLine) {
      const planeYAtCur = currentState.x * Math.tan(alpha);
      const heightInAir = currentState.y - planeYAtCur;
      if (ctx.showTrajectory && tInCycle < this.projectileTotalTime + 0.1 && heightInAir > 0.05) {
        this.projectileLiveAltitudeLine.geometry.setFromPoints([
          new THREE.Vector3(currentState.x, currentState.y, 0.02),
          new THREE.Vector3(currentState.x, planeYAtCur, 0.02),
        ]);
        this.projectileLiveAltitudeLine.computeLineDistances();
        this.projectileLiveAltitudeLine.visible = true;
      } else {
        this.projectileLiveAltitudeLine.visible = false;
      }
    }

    // D. Active Projectile Radar Beacon Group
    if (this.projectileBeaconGroup) {
      this.projectileBeaconGroup.position.set(currentState.x, currentState.y, 0);
      this.projectileBeaconGroup.visible = ctx.showTrajectory && tInCycle < this.projectileTotalTime + 0.1;
      const ring1 = this.projectileBeaconGroup.children[0];
      const ring2 = this.projectileBeaconGroup.children[1];
      if (ring1) ring1.rotation.z += 0.04;
      if (ring2) {
        ring2.rotation.z -= 0.03;
        ring2.scale.setScalar(1.0 + Math.sin(ctx.simTime * 8) * 0.12);
      }
    }

    // E. Collision Impact Reticle & Shockwave
    if (this.projectileImpactReticle) {
      this.projectileImpactReticle.position.set(impactPoint.x, impactPoint.y, 0);
      this.projectileImpactReticle.rotation.z = alpha;
      this.projectileImpactReticle.visible = ctx.showTrajectory;

      const shockwave = this.projectileImpactReticle.getObjectByName('impact-shockwave-ring') as THREE.Mesh;
      if (shockwave) {
        if (tInCycle >= T) {
          const dtImp = tInCycle - T;
          shockwave.scale.setScalar(1.0 + dtImp * 5.0);
          (shockwave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1.0 - dtImp * 2.0);
        } else {
          (shockwave.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }
    }

    // 4. Tower Elevation Base Update
    const tower = this.objectsGroup.getObjectByName('projectile-tower-base');
    if (tower) {
      tower.visible = h0 > 0.1;
      const mesh = tower.getObjectByName('tower-mesh');
      const hazard = tower.getObjectByName('tower-hazard');
      if (mesh && hazard) {
        mesh.scale.set(1, Math.max(0.1, h0), 1);
        mesh.position.y = h0 / 2;
        hazard.position.y = h0;
      }
    }

    // 5. Cannon Elevation & Recoil Animation
    const launcher = this.objectsGroup.getObjectByName('cannon-launcher-group');
    const barrel = this.objectsGroup.getObjectByName('cannon-barrel');
    const muzzleFlash = this.objectsGroup.getObjectByName('cannon-muzzle-flash') as THREE.Mesh;

    if (launcher && barrel) {
      launcher.position.set(0, h0, 0);
      barrel.rotation.z = rad - Math.PI / 2;

      const recoilDuration = 0.25;
      let recoil = 0;
      if (tInCycle < recoilDuration) {
        const p = tInCycle / recoilDuration;
        recoil = Math.sin(p * Math.PI) * 0.45;
      }
      barrel.position.set(-Math.cos(rad) * recoil, -Math.sin(rad) * recoil, 0);

      if (muzzleFlash) {
        if (tInCycle < 0.12) {
          const flashOpacity = Math.max(0, 1 - tInCycle / 0.12);
          (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = flashOpacity;
          muzzleFlash.scale.setScalar(1.0 + (1 - flashOpacity) * 1.5);
        } else {
          (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }
    }

    // 6. Realistic Multi-Body Ragdoll Physics Simulation (Rapier 3D Engine)
    const ragdoll = this.objectsGroup.getObjectByName('target-ragdoll');
    const targetStand = ragdoll?.getObjectByName('target-stand-group');

    let activePts: THREE.Vector3[] = [];

    if (this.projectileRagdollSimulator && this.projectileRagdollSimulator.isReady()) {
      if (launchMode === 0) {
        // Mode 0: Artillery Shell on Crash-Test Dummy downrange
        if (targetStand) {
          targetStand.position.set(impactPoint.x, impactPoint.y, 0);
          targetStand.rotation.z = alpha;
          targetStand.visible = true;
        }

        const mShell = 4.0;
        const eCoeff = Math.min(0.95, Math.max(0.1, restitution));
        const impulseX = mShell * (1 + eCoeff) * impactPoint.vx * 0.75;
        const impulseY = mShell * (1 + eCoeff) * impactPoint.vy * 0.75;

        if (tInCycle < T) {
          // Standing upright on pedestal awaiting incoming projectile
          this.projectileRagdollSimulator.stepTo(0, {
            startX: impactPoint.x,
            startY: impactPoint.y + 1.85,
            inclineAngleDeg: planeAngle,
            customGravity: g,
            dragCoeff,
            restitution,
            freezeJoints,
            isStandingStance: true,
          });
        } else {
          // Projectile impact delivered! Multi-body physics impulse flails dummy
          const dtPostImpact = tInCycle - T;
          this.projectileRagdollSimulator.stepTo(dtPostImpact, {
            startX: impactPoint.x,
            startY: impactPoint.y + 1.85,
            inclineAngleDeg: planeAngle,
            customGravity: g,
            dragCoeff,
            restitution,
            freezeJoints,
            isStandingStance: false,
            flailTorque: 25,
            impactImpulse: {
              time: 0,
              force: [impulseX, impulseY, 0],
              boneId: 'torso',
            },
          });
        }

        // Synchronize all 10 visual bone meshes with Rapier WASM rigid body transforms
        this.projectileRagdollMeshes.forEach((mesh, boneId) => {
          const xform = this.projectileRagdollSimulator!.getBodyTransform(boneId);
          if (xform) {
            mesh.position.copy(xform.position);
            mesh.quaternion.copy(xform.rotation);
            mesh.visible = true;
          }
        });

        this.updateArrowLabel(
          'target-dummy-label',
          tInCycle < T
            ? `Target Dummy [Standing at R = ${range.toFixed(1)}m]`
            : `Dummy Impact Reaction [J = ${impactImpulse.toFixed(0)} N·s]`,
          '#f59e0b',
          new THREE.Vector3(impactPoint.x, impactPoint.y + 2.6, 0),
          ctx.showTrajectory && ctx.showLabels
        );

        // Compute traversed path points for artillery shell
        if (tInCycle <= T) {
          for (const p of primaryFlightPoints) {
            if (p.t <= tInCycle) {
              activePts.push(new THREE.Vector3(p.x, p.y, 0.02));
            } else {
              break;
            }
          }
          activePts.push(new THREE.Vector3(currentState.x, currentState.y, 0.02));
        } else {
          activePts = primaryFlightPoints.map((p) => new THREE.Vector3(p.x, p.y, 0.02));
        }
      } else {
        // Mode 1: "Human Cannonball" - Articulated Ragdoll in flight from launch cannon
        if (targetStand) {
          targetStand.visible = false;
        }

        const v0x = u * Math.cos(rad);
        const v0y = u * Math.sin(rad);

        this.projectileRagdollSimulator.stepTo(tInCycle, {
          startX: 0,
          startY: h0,
          v0x,
          v0y,
          inclineAngleDeg: planeAngle,
          customGravity: g,
          dragCoeff,
          restitution,
          freezeJoints,
          isStandingStance: false,
          initialSpin: 2.0,
          flailTorque: 35,
        });

        // Derive multi-body Center of Mass & Velocity directly from Rapier physics world
        const curCOM = this.projectileRagdollSimulator.calculateSimCOM();
        const curVel = this.projectileRagdollSimulator.calculateSimVelocity();
        currentState.x = curCOM.x;
        currentState.y = curCOM.y;
        currentState.vx = curVel.x;
        currentState.vy = curVel.y;
        currentState.forceDragX = -dragCoeff * curVel.length() * curVel.x;
        currentState.forceDragY = -dragCoeff * curVel.length() * curVel.y;

        // Synchronize all 10 visual bone meshes with Rapier WASM transforms
        this.projectileRagdollMeshes.forEach((mesh, boneId) => {
          const xform = this.projectileRagdollSimulator!.getBodyTransform(boneId);
          if (xform) {
            mesh.position.copy(xform.position);
            mesh.quaternion.copy(xform.rotation);
            mesh.visible = true;
          }
        });

        this.updateArrowLabel(
          'target-dummy-label',
          tInCycle < T
            ? `Ragdoll in Air [v = ${Math.hypot(currentState.vx, currentState.vy).toFixed(1)} m/s]`
            : `Ragdoll Ground Collision [T = ${T.toFixed(2)}s]`,
          '#f59e0b',
          new THREE.Vector3(currentState.x, currentState.y + 1.8, 0),
          ctx.showTrajectory && ctx.showLabels
        );

        // Center of Mass live trajectory generated by Rapier physics solver
        activePts = this.projectileRagdollSimulator.getCOMTrajectory();
      }
    } else {
      if (tInCycle <= T) {
        for (const p of primaryFlightPoints) {
          if (p.t <= tInCycle) {
            activePts.push(new THREE.Vector3(p.x, p.y, 0.02));
          } else {
            break;
          }
        }
        activePts.push(new THREE.Vector3(currentState.x, currentState.y, 0.02));
      } else {
        activePts = primaryFlightPoints.map((p) => new THREE.Vector3(p.x, p.y, 0.02));
      }
    }

    // 7. Projectile Shell Ballistics & Orientation
    const shellGroup = this.objectsGroup.getObjectByName('projectile-ball');
    if (shellGroup) {
      if (launchMode === 1) {
        shellGroup.visible = false;
      } else {
        shellGroup.position.set(currentState.x, currentState.y, 0);
        const pitchAngle = Math.atan2(currentState.vy, currentState.vx);
        if (tInCycle > T) {
          shellGroup.rotation.z += Math.hypot(currentState.vx, currentState.vy) * 0.1;
        } else {
          shellGroup.rotation.z = pitchAngle - Math.PI / 2;
        }
        shellGroup.visible = tInCycle < this.projectileTotalTime + 0.1;
      }
    }

    // Active Dynamic Flight Trail (Continuous dotted tracer line following projectile in air)
    if (this.activeTrailLine) {
      if (ctx.showTrajectory && activePts.length >= 2) {
        this.setLinePoints(this.activeTrailLine, activePts);
        this.activeTrailLine.computeLineDistances();
        this.activeTrailLine.visible = true;
      } else {
        this.activeTrailLine.visible = false;
      }
    }

    // Active Trajectory Instanced Glowing Dots in Air (80 instances tracing path)
    if (this.projectileActiveInstancedDots) {
      this.projectileActiveInstancedDots.visible = ctx.showTrajectory && activePts.length > 1;
      const countA = 80;
      for (let a = 0; a < countA; a++) {
        if (activePts.length > 1) {
          const frac = a / (countA - 1);
          const idx = Math.min(activePts.length - 1, Math.floor(frac * (activePts.length - 1)));
          const apt = activePts[idx];
          dummyObj.position.copy(apt);
          const pulse = 0.9 + 0.25 * Math.sin(a * 0.45 + ctx.simTime * 6);
          dummyObj.scale.set(pulse, pulse, pulse);
          dummyObj.updateMatrix();
          this.projectileActiveInstancedDots.setMatrixAt(a, dummyObj.matrix);
        } else {
          dummyObj.position.set(0, -999, 0);
          dummyObj.scale.set(0.001, 0.001, 0.001);
          dummyObj.updateMatrix();
          this.projectileActiveInstancedDots.setMatrixAt(a, dummyObj.matrix);
        }
      }
      this.projectileActiveInstancedDots.instanceMatrix.needsUpdate = true;
    }

    if (tInCycle <= T + 0.05) {
      const liveAlt = currentState.y - currentState.x * Math.tan(alpha);
      this.updateArrowLabel(
        'projectile-live-tracker',
        `h=${liveAlt.toFixed(1)}m | x=${currentState.x.toFixed(1)}m`,
        '#10b981',
        new THREE.Vector3(currentState.x, currentState.y + 0.85, 0),
        ctx.showTrajectory && ctx.showLabels
      );
    } else {
      this.updateArrowLabel('projectile-live-tracker', '', '#10b981', new THREE.Vector3(0, -999, 0), false);
    }

    // 7. Apex Peak Beacon & Curvature Geometry
    const apexGroup = this.objectsGroup.getObjectByName('projectile-apex-group');
    if (apexGroup) {
      apexGroup.position.set(apex_x, max_y, 0);
      apexGroup.visible = ctx.showTrajectory;

      const apexRing = apexGroup.getObjectByName('apex-ring') as THREE.Mesh;
      if (apexRing) {
        const pulse = 1.0 + Math.sin(ctx.simTime * 4) * 0.18;
        apexRing.scale.setScalar(pulse);
      }

      const apexLine = apexGroup.getObjectByName('apex-line') as THREE.Line;
      if (apexLine) {
        const planeYAtApex = apex_x * Math.tan(alpha);
        const linePts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -(max_y - Math.max(0, planeYAtApex)), 0)];
        apexLine.geometry.setFromPoints(linePts);
        apexLine.computeLineDistances();
      }

      const apexHLine = apexGroup.getObjectByName('apex-h-line') as THREE.Line;
      if (apexHLine) {
        apexHLine.geometry.setFromPoints([
          new THREE.Vector3(-apex_x, 0, 0),
          new THREE.Vector3(0, 0, 0),
        ]);
        apexHLine.computeLineDistances();
      }

      const curvatureArc = apexGroup.getObjectByName('apex-curvature-arc') as THREE.Line;
      if (curvatureArc) {
        const arcPts: THREE.Vector3[] = [];
        const segs = 32;
        const maxAngle = Math.PI / 7;
        for (let j = -segs; j <= segs; j++) {
          const a = (j / segs) * maxAngle;
          const ax = rho_apex * Math.sin(a);
          const ay = -rho_apex + rho_apex * Math.cos(a);
          arcPts.push(new THREE.Vector3(ax, ay, 0));
        }
        this.setLinePoints(curvatureArc, arcPts);
      }

      this.updateArrowLabel(
        'apex-label',
        `Apex: H_max = ${max_y.toFixed(2)} m (t = ${t_apex.toFixed(2)}s, ρ = ${rho_apex.toFixed(1)}m)`,
        '#ec4899',
        new THREE.Vector3(apex_x, max_y + 1.2, 0),
        ctx.showTrajectory && ctx.showLabels
      );
    }

    // 8. Landing Target & Crater Shockwave
    const targetGroup = this.objectsGroup.getObjectByName('projectile-target-group');
    if (targetGroup) {
      targetGroup.position.set(impactPoint.x, impactPoint.y, 0);
      targetGroup.rotation.z = alpha;

      const crater = targetGroup.getObjectByName('impact-crater') as THREE.Mesh;
      const dust = targetGroup.getObjectByName('impact-dust') as THREE.Mesh;

      if (tInCycle >= T) {
        const dtImpact = tInCycle - T;
        if (crater) {
          (crater.material as THREE.MeshStandardMaterial).opacity = Math.min(0.85, dtImpact * 4);
        }
        if (dust) {
          const maxDust = Math.min(1.0, dtImpact * 8);
          dust.scale.setScalar(1 + dtImpact * 6);
          (dust.material as THREE.MeshStandardMaterial).opacity = Math.max(0, maxDust - dtImpact * 2);
        }
      } else {
        if (crater) (crater.material as THREE.MeshStandardMaterial).opacity = 0;
        if (dust) (dust.material as THREE.MeshStandardMaterial).opacity = 0;
      }

      this.updateArrowLabel(
        'landing-label',
        `Impact Crater [T = ${T.toFixed(2)}s, v = ${v_impact.toFixed(1)} m/s, J = ${impactImpulse.toFixed(0)} N·s]`,
        '#ef4444',
        new THREE.Vector3(impactPoint.x + 0.6, impactPoint.y - 0.7, 0),
        ctx.showTrajectory && ctx.showLabels
      );
    }

    // Ground baseline range dimension line
    const rangeDimLine = this.objectsGroup.getObjectByName('range-dimension-line') as THREE.Line;
    if (rangeDimLine) {
      rangeDimLine.visible = ctx.showTrajectory;
      rangeDimLine.geometry.setFromPoints([
        new THREE.Vector3(0, 0.04, 0.04),
        new THREE.Vector3(impactPoint.x, impactPoint.y + 0.04, 0.04),
      ]);
      rangeDimLine.computeLineDistances();
    }

    // Launch Platform Angle Arc & Label
    const launchGroup = this.objectsGroup.getObjectByName('projectile-launch-group');
    if (launchGroup) {
      launchGroup.position.set(0, h0, 0);
      launchGroup.visible = ctx.showTrajectory;
      const angleArc = launchGroup.getObjectByName('launch-angle-arc') as THREE.Line;
      if (angleArc) {
        const arcPts: THREE.Vector3[] = [];
        const arcR = 1.8;
        const segs = 20;
        for (let j = 0; j <= segs; j++) {
          const a = (j / segs) * rad;
          arcPts.push(new THREE.Vector3(arcR * Math.cos(a), arcR * Math.sin(a), 0));
        }
        this.setLinePoints(angleArc, arcPts);
      }

      this.updateArrowLabel(
        'launch-label',
        `Cannon Launch: u = ${u} m/s @ ${theta}° (h₀ = ${h0.toFixed(1)}m)`,
        '#38bdf8',
        new THREE.Vector3(-Math.cos(rad) * 1.5, h0 + 1.8, 0),
        ctx.showTrajectory && ctx.showLabels
      );
    }

    // Trajectory Strobe / Time Waypoint Markers
    const waypointsGroup = this.objectsGroup.getObjectByName('projectile-waypoints-group') as THREE.Group;
    if (waypointsGroup) {
      waypointsGroup.visible = ctx.showTrajectory;
      const wpCount = 5;
      for (let k = 1; k <= wpCount; k++) {
        const targetT = (k / (wpCount + 1)) * T;
        let closest = primaryFlightPoints[0];
        let minDiff = Infinity;
        for (const p of primaryFlightPoints) {
          const diff = Math.abs(p.t - targetT);
          if (diff < minDiff) {
            minDiff = diff;
            closest = p;
          }
        }
        const wpMarker = waypointsGroup.getObjectByName(`waypoint-marker-${k - 1}`) as THREE.Group;
        if (wpMarker && closest) {
          wpMarker.position.set(closest.x, closest.y, 0);
          wpMarker.visible = ctx.showTrajectory;
          const dropLine = wpMarker.getObjectByName('drop-line') as THREE.Line;
          if (dropLine) {
            const planeYAtWp = closest.x * Math.tan(alpha);
            dropLine.geometry.setFromPoints([
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(0, -(closest.y - planeYAtWp), 0),
            ]);
            dropLine.computeLineDistances();
          }
          this.updateArrowLabel(
            `wp-${k}`,
            `t=${closest.t.toFixed(1)}s (${closest.x.toFixed(1)}, ${closest.y.toFixed(1)})`,
            '#38bdf8',
            new THREE.Vector3(closest.x, closest.y + 0.6, 0),
            ctx.showTrajectory && ctx.showLabels
          );
        }
      }
    }

    // 10. Vector Arrows & Force Visualizers
    const velArrow = this.vectorGroup.getObjectByName('vel-arrow') as THREE.ArrowHelper;
    if (velArrow) {
      const vVec = new THREE.Vector3(currentState.vx, currentState.vy, 0);
      const vMag = vVec.length();
      const vLen = Math.min(6, vMag * 0.14);
      velArrow.position.set(currentState.x, currentState.y, 0);
      this.setSafeArrowDirection(velArrow, vVec.x, vVec.y, vVec.z, 1, 0, 0);
      velArrow.setLength(Math.max(0.1, vLen), 0.4, 0.2);

      const velAngleDeg = (Math.atan2(currentState.vy, currentState.vx) * 180) / Math.PI;
      this.updateArrowLabel(
        'vel-arrow',
        `v = ${vMag.toFixed(1)} m/s (${velAngleDeg.toFixed(0)}°)`,
        '#22c55e',
        new THREE.Vector3(
          currentState.x + (currentState.vx / (vMag || 1)) * (vLen + 0.8),
          currentState.y + (currentState.vy / (vMag || 1)) * (vLen + 0.8),
          0
        ),
        ctx.showLabels && ctx.showVectors
      );
    }

    const vxArrow = this.vectorGroup.getObjectByName('vx-arrow') as THREE.ArrowHelper;
    if (vxArrow) {
      const vxLen = Math.max(0.1, Math.abs(currentState.vx) * 0.14);
      vxArrow.position.set(currentState.x, currentState.y, 0);
      vxArrow.setDirection(new THREE.Vector3(Math.sign(currentState.vx) || 1, 0, 0));
      vxArrow.setLength(vxLen, 0.3, 0.15);
      this.updateArrowLabel(
        'vx-arrow',
        `v_x = ${currentState.vx.toFixed(1)} m/s`,
        '#06b6d4',
        new THREE.Vector3(currentState.x + vxLen + 0.8, currentState.y + 0.35, 0),
        ctx.showLabels && ctx.showVectors
      );
    }

    const vyArrow = this.vectorGroup.getObjectByName('vy-arrow') as THREE.ArrowHelper;
    if (vyArrow) {
      const vyLen = Math.max(0.1, Math.abs(currentState.vy) * 0.14);
      const vySign = Math.sign(currentState.vy) || 1;
      vyArrow.position.set(currentState.x, currentState.y, 0);
      vyArrow.setDirection(new THREE.Vector3(0, vySign, 0));
      vyArrow.setLength(vyLen, 0.3, 0.15);
      this.updateArrowLabel(
        'vy-arrow',
        `v_y = ${currentState.vy.toFixed(1)} m/s`,
        '#f59e0b',
        new THREE.Vector3(currentState.x + 0.5, currentState.y + vySign * (vyLen + 0.8), 0),
        ctx.showLabels && ctx.showVectors
      );
    }

    const accArrow = (this.vectorGroup.getObjectByName('acc-arrow') || this.vectorGroup.getObjectByName('g-arrow')) as THREE.ArrowHelper;
    if (accArrow) {
      const gLen = Math.min(4, g * 0.18);
      accArrow.position.set(currentState.x, currentState.y, 0);
      accArrow.setDirection(new THREE.Vector3(0, -1, 0));
      accArrow.setLength(Math.max(0.1, gLen), 0.4, 0.2);
      this.updateArrowLabel(
        'acc-arrow',
        `g = ${g.toFixed(1)} m/s²`,
        '#ef4444',
        new THREE.Vector3(currentState.x - 0.5, currentState.y - gLen - 0.8, 0),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Aerodynamic Drag Force Vector
    const dragArrow = this.vectorGroup.getObjectByName('drag-arrow') as THREE.ArrowHelper;
    if (dragArrow) {
      const fDx = currentState.forceDragX ?? 0;
      const fDy = currentState.forceDragY ?? 0;
      const fDMag = Math.hypot(fDx, fDy);

      if (dragCoeff > 0 && fDMag > 0.05) {
        dragArrow.visible = ctx.showVectors;
        const dragLen = Math.min(4.5, fDMag * 0.25);
        dragArrow.position.set(currentState.x, currentState.y, 0);
        dragArrow.setDirection(new THREE.Vector3(fDx / fDMag, fDy / fDMag, 0));
        dragArrow.setLength(Math.max(0.1, dragLen), 0.35, 0.18);
        this.updateArrowLabel(
          'drag-arrow',
          `F_drag = ${fDMag.toFixed(1)} N`,
          '#d946ef',
          new THREE.Vector3(
            currentState.x + (fDx / fDMag) * (dragLen + 0.7),
            currentState.y + (fDy / fDMag) * (dragLen + 0.7),
            0
          ),
          ctx.showLabels && ctx.showVectors
        );
      } else {
        dragArrow.visible = false;
        this.updateArrowLabel('drag-arrow', '', '#d946ef', new THREE.Vector3(), false);
      }
    }

    // Impact Normal Reaction Force Vector
    const normalArrow = this.vectorGroup.getObjectByName('normal-impact-arrow') as THREE.ArrowHelper;
    if (normalArrow) {
      if (tInCycle >= T && tInCycle <= T + 1.2) {
        normalArrow.visible = ctx.showVectors;
        const nVec = new THREE.Vector3(-Math.sin(alpha), Math.cos(alpha), 0);
        const nLen = 2.5;
        normalArrow.position.set(impactPoint.x, impactPoint.y, 0);
        normalArrow.setDirection(nVec);
        normalArrow.setLength(nLen, 0.4, 0.2);
        this.updateArrowLabel(
          'normal-impact-arrow',
          `Reaction N (J = ${impactImpulse.toFixed(0)} N·s)`,
          '#eab308',
          new THREE.Vector3(impactPoint.x + nVec.x * (nLen + 0.8), impactPoint.y + nVec.y * (nLen + 0.8), 0),
          ctx.showLabels && ctx.showVectors
        );
      } else {
        normalArrow.visible = false;
        this.updateArrowLabel('normal-impact-arrow', '', '#eab308', new THREE.Vector3(), false);
      }
    }

    // 11. Hide trajectory visualizers when showTrajectory is disabled
    if (!ctx.showTrajectory) {
      if (this.projectilePrimaryInstancedDots) this.projectilePrimaryInstancedDots.visible = false;
      if (this.projectileBounceInstancedDots) this.projectileBounceInstancedDots.visible = false;
      if (this.trajectoryLine) this.trajectoryLine.visible = false;
      if (this.trajectoryGlowLine) this.trajectoryGlowLine.visible = false;
      if (this.bounceTrajLine) this.bounceTrajLine.visible = false;
      if (this.activeTrailLine) this.activeTrailLine.visible = false;
      if (this.projectileBeaconGroup) this.projectileBeaconGroup.visible = false;
      if (this.projectileImpactReticle) this.projectileImpactReticle.visible = false;
      if (apexGroup) apexGroup.visible = false;
      if (targetGroup) targetGroup.visible = false;
      if (launchGroup) launchGroup.visible = false;
      if (rangeDimLine) rangeDimLine.visible = false;
      if (waypointsGroup) waypointsGroup.visible = false;
      this.updateArrowLabel('apex-label', '', '#ec4899', new THREE.Vector3(), false);
      this.updateArrowLabel('landing-label', '', '#ef4444', new THREE.Vector3(), false);
      this.updateArrowLabel('launch-label', '', '#38bdf8', new THREE.Vector3(), false);
      this.updateArrowLabel('target-dummy-label', '', '#f59e0b', new THREE.Vector3(), false);
      for (let k = 1; k <= 5; k++) {
        this.updateArrowLabel(`wp-${k}`, '', '#38bdf8', new THREE.Vector3(), false);
      }
    }
  }

  // ==========================================
  // 2. INCLINED PLANE WITH FRICTION
  // ==========================================
  private setupInclinedPlane(ctx: SimRenderContext) {
    const L = 12.0;

    // Wedge Support Structure (pre-allocated vertex buffer)
    const wedgeGeo = new THREE.BufferGeometry();
    wedgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(54), 3));
    const wedgeMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.7,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const wedgeMesh = new THREE.Mesh(wedgeGeo, wedgeMat);
    wedgeMesh.name = 'wedge-support-mesh';
    this.objectsGroup.add(wedgeMesh);

    // Telescoping Screw Jack Support Stand + Pivot Clevis beneath Top Hinge
    const jackStandGroup = new THREE.Group();
    jackStandGroup.name = 'incline-jack-stand';
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 4.4), steelMat);
    basePlate.position.set(0, 0.08, 0);
    jackStandGroup.add(basePlate);
    const jackColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.0, 16), steelMat);
    jackColumn.name = 'incline-jack-column';
    jackStandGroup.add(jackColumn);
    [-1.9, 1.9].forEach((zp) => {
      const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 16), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 }));
      pivotCap.rotation.x = Math.PI / 2;
      pivotCap.name = `pivot-cap-${zp > 0 ? 'f' : 'b'}`;
      jackStandGroup.add(pivotCap);
    });
    this.objectsGroup.add(jackStandGroup);

    // Incline Board Group
    const boardGroup = new THREE.Group();
    boardGroup.name = 'incline-board-group';

    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.6,
      metalness: 0.4,
    });
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(L, 0.2, 4.4), boardMat);
    boardMesh.position.set(L / 2, -0.1, 0);
    boardGroup.add(boardMesh);

    // Side Guide Rails & Mounting Bolts
    const sideRailGeo = new THREE.BoxGeometry(L, 0.24, 0.14);
    const boltGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10);
    const boltMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 });
    [-2.14, 2.14].forEach((zr) => {
      const rail = new THREE.Mesh(sideRailGeo, steelMat);
      rail.position.set(L / 2, 0.02, zr);
      boardGroup.add(rail);
      for (let bx = 1.5; bx < L; bx += 3.0) {
        const bolt = new THREE.Mesh(boltGeo, boltMat);
        bolt.position.set(bx, 0.15, zr);
        boardGroup.add(bolt);
      }
    });

    // Board Surface Track Grid Lines
    const lineMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.6 });
    for (let d = 1; d < L; d += 1) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(d, 0.01, -2.05),
        new THREE.Vector3(d, 0.01, 2.05),
      ]);
      boardGroup.add(new THREE.Line(lineGeo, lineMat));
    }
    this.objectsGroup.add(boardGroup);

    // Flat Ground Runway Track
    const groundTrackMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.1,
    });
    const groundTrack = new THREE.Mesh(new THREE.BoxGeometry(14, 0.15, 4.4), groundTrackMat);
    groundTrack.name = 'ground-track';
    this.objectsGroup.add(groundTrack);

    // End Stopper with Rubber Impact Cushion Pad
    const stopperGroup = new THREE.Group();
    stopperGroup.name = 'end-stopper';
    const stopperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.4 });
    const stopperBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.0, 4.2), stopperMat);
    stopperGroup.add(stopperBody);
    const bumperPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.85, 4.0),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
    );
    bumperPad.position.set(-0.16, 0, 0);
    stopperGroup.add(bumperPad);
    this.objectsGroup.add(stopperGroup);

    // Sliding Block with Chamfered Corner Braces
    const blockGroup = new THREE.Group();
    blockGroup.name = 'sliding-block';

    const blockMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.3,
      metalness: 0.7,
    });
    const blockMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), blockMat);
    blockGroup.add(blockMesh);

    // Top Lifting Eye-Bolt Detail on Block
    const eyeBolt = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 10, 20), steelMat);
    eyeBolt.position.set(0, 0.72, 0);
    blockGroup.add(eyeBolt);

    // Inner grip & border on block
    const blockEdgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.6, 1.2, 1.6));
    const blockEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 2 });
    blockGroup.add(new THREE.LineSegments(blockEdgeGeo, blockEdgeMat));
    this.objectsGroup.add(blockGroup);

    // Vectors
    const mgArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 0), 2.4, 0xef4444, 0.35, 0.18);
    mgArrow.name = 'mg-arrow';
    this.vectorGroup.add(mgArrow);

    const normArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 2.2, 0x38bdf8, 0.35, 0.18);
    normArrow.name = 'normal-arrow';
    this.vectorGroup.add(normArrow);

    const fricArrow = new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 0), 1.8, 0xf97316, 0.35, 0.18);
    fricArrow.name = 'friction-arrow';
    this.vectorGroup.add(fricArrow);

    const appliedArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), 1.8, 0x10b981, 0.35, 0.18);
    appliedArrow.name = 'applied-arrow';
    this.vectorGroup.add(appliedArrow);

    this.updateInclinedPlane(ctx);
  }

  private updateInclinedPlane(ctx: SimRenderContext) {
    const { theta = 30, mu_s = 0.5, mu_k = 0.3, m = 2, F_ext = 0 } = ctx.params;
    const rad = (Math.max(0.1, Math.min(85, theta)) * Math.PI) / 180;
    const L = 12.0;
    const g = 9.81;

    const block = this.objectsGroup.getObjectByName('sliding-block');
    const boardGroup = this.objectsGroup.getObjectByName('incline-board-group');
    const wedge = this.objectsGroup.getObjectByName('wedge-support-mesh') as THREE.Mesh;
    const jackStand = this.objectsGroup.getObjectByName('incline-jack-stand');
    const stopper = this.objectsGroup.getObjectByName('end-stopper');
    const groundTrack = this.objectsGroup.getObjectByName('ground-track');

    const topX = -6.5;
    const topY = L * Math.sin(rad);
    const botX = topX + L * Math.cos(rad);

    // Update Incline Board Position & Rotation
    if (boardGroup) {
      boardGroup.position.set(topX, topY, 0);
      boardGroup.rotation.z = -rad;
    }

    // Update Jack Stand & Pivot Hinge Caps
    if (jackStand) {
      jackStand.position.set(topX, 0, 0);
      const col = jackStand.getObjectByName('incline-jack-column');
      if (col) {
        const colH = Math.max(0.1, topY);
        col.scale.set(1, colH, 1);
        col.position.set(0, colH / 2, 0);
      }
      const capF = jackStand.getObjectByName('pivot-cap-f');
      const capB = jackStand.getObjectByName('pivot-cap-b');
      if (capF) capF.position.set(0, topY, 2.25);
      if (capB) capB.position.set(0, topY, -2.25);
    }

    // Update Ground Track Position
    if (groundTrack && stopper) {
      const trackLen = Math.max(8, 18 - botX);
      groundTrack.position.set(botX + trackLen / 2, -0.075, 0);
      groundTrack.scale.set(trackLen / 14, 1, 1);
      stopper.position.set(botX + trackLen - 0.15, 0.5, 0);
    }

    // Update Pre-allocated Wedge Support Buffer ONLY when theta changes
    if (wedge && wedge.userData.lastTheta !== theta) {
      wedge.userData.lastTheta = theta;
      const posAttr = wedge.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (posAttr && posAttr.array) {
        const arr = posAttr.array as Float32Array;
        const hDepth = 2.4;
        const vals = [
          topX, topY, hDepth,  topX, 0, hDepth,   botX, 0, hDepth,
          topX, topY, -hDepth, botX, 0, -hDepth,  topX, 0, -hDepth,
          topX, topY, hDepth,  topX, topY, -hDepth, topX, 0, -hDepth,
          topX, topY, hDepth,  topX, 0, -hDepth,  topX, 0, hDepth,
          topX, 0, hDepth,     topX, 0, -hDepth,  botX, 0, -hDepth,
          topX, 0, hDepth,     botX, 0, -hDepth,  botX, 0, hDepth,
        ];
        arr.set(vals);
        posAttr.needsUpdate = true;
        wedge.geometry.computeVertexNormals();
        wedge.geometry.computeBoundingSphere();
      }
    }

    // Compute non-penetrating sliding block transform via PhysicsEngineMiddleware
    const blockHalfH = 0.6;
    const transform = this.physicsMiddleware.computeInclinedPlaneTransform(ctx.params, ctx.simTime, blockHalfH);
    const N = m * g * Math.cos(rad);
    const mg_down = m * g * Math.sin(rad);
    const netDriving = mg_down - F_ext;
    const f_max = mu_s * N;
    const isSliding = Math.abs(netDriving) > f_max;
    const f_actual = isSliding ? mu_k * N : Math.abs(netDriving);

    if (block) {
      this.physicsMiddleware.applyTransformToObject(block, transform);
    }

    // Force Vectors & High-Contrast 3D Floating Labels
    const center = transform.position;
    const currentAngle = -transform.rotation.z;

    const mgArrow = this.vectorGroup.getObjectByName('mg-arrow') as THREE.ArrowHelper;
    if (mgArrow) {
      mgArrow.position.copy(center);
      mgArrow.setDirection(new THREE.Vector3(0, -1, 0));
      mgArrow.setLength(2.4, 0.35, 0.18);
      this.updateArrowLabel(
        'mg-arrow',
        `mg = ${(m * g).toFixed(1)} N`,
        '#ef4444',
        new THREE.Vector3(center.x, center.y - 2.8, center.z),
        ctx.showLabels && ctx.showVectors
      );
    }

    const normArrow = this.vectorGroup.getObjectByName('normal-arrow') as THREE.ArrowHelper;
    if (normArrow) {
      const contactPos = transform.contactPoint;
      normArrow.position.copy(contactPos);
      const nDir = transform.surfaceNormal.clone();
      normArrow.setDirection(nDir);
      normArrow.setLength(2.2, 0.35, 0.18);
      this.updateArrowLabel(
        'normal-arrow',
        `N = ${N.toFixed(1)} N`,
        '#38bdf8',
        contactPos.clone().add(nDir.clone().multiplyScalar(2.6)),
        ctx.showLabels && ctx.showVectors
      );
    }

    const fricArrow = this.vectorGroup.getObjectByName('friction-arrow') as THREE.ArrowHelper;
    if (fricArrow) {
      const contactPos = transform.contactPoint;
      fricArrow.position.copy(contactPos);
      const fricDir = new THREE.Vector3(-Math.cos(currentAngle), Math.sin(currentAngle), 0);
      fricArrow.setDirection(fricDir);
      fricArrow.setLength(Math.max(0.4, (f_actual / (m * g)) * 2.2), 0.35, 0.18);
      this.updateArrowLabel(
        'friction-arrow',
        `f = ${f_actual.toFixed(1)} N (${isSliding ? 'Kinetic' : 'Static'})`,
        '#f97316',
        contactPos.clone().add(fricDir.clone().multiplyScalar(2.4)),
        ctx.showLabels && ctx.showVectors
      );
    }

    const appliedArrow = this.vectorGroup.getObjectByName('applied-arrow') as THREE.ArrowHelper;
    if (appliedArrow) {
      if (Math.abs(F_ext) > 0.01) {
        appliedArrow.visible = ctx.showVectors;
        appliedArrow.position.copy(center);
        const appDir = F_ext >= 0 ? new THREE.Vector3(-Math.cos(currentAngle), Math.sin(currentAngle), 0) : new THREE.Vector3(Math.cos(currentAngle), -Math.sin(currentAngle), 0);
        appliedArrow.setDirection(appDir);
        appliedArrow.setLength(Math.min(4, Math.abs(F_ext) * 0.2 + 0.5), 0.35, 0.18);
        this.updateArrowLabel(
          'applied-arrow',
          `F_{ext} = ${Math.abs(F_ext).toFixed(1)} N`,
          '#10b981',
          center.clone().add(appDir.clone().multiplyScalar(2.2)),
          ctx.showLabels && ctx.showVectors
        );
      } else {
        appliedArrow.visible = false;
        this.updateArrowLabel('applied-arrow', '', '#10b981', center, false);
      }
    }
  }

  // ==========================================
  // 3. SHM (SPRING & OSCILLATOR)
  // ==========================================
  private setupSHM(ctx: SimRenderContext) {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.15 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });

    // Rigid Support Wall & Anchor Flange
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4, 3), wallMat);
    wall.position.set(-8, 2, 0);
    this.objectsGroup.add(wall);

    const wallAnchor = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 10, 20), brassMat);
    wallAnchor.position.set(-7.56, 1.0, 0);
    this.objectsGroup.add(wallAnchor);

    // Track Bed & Twin Linear Chrome Guide Rails
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.4, 3),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 })
    );
    track.position.set(0, 0, 0);
    this.objectsGroup.add(track);

    [-0.9, 0.9].forEach((zr) => {
      const guideRod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 15.2, 16), steelMat);
      guideRod.rotation.z = Math.PI / 2;
      guideRod.position.set(0.2, 0.28, zr);
      this.objectsGroup.add(guideRod);
    });

    // Equilibrium Reference x = 0 Index Plate
    const eqLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.03, 2.8),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    eqLine.position.set(0, 0.22, 0);
    this.objectsGroup.add(eqLine);

    // Mass Block + Linear Carriage Shoes & Spring Hook
    const blockGroup = new THREE.Group();
    blockGroup.name = 'shm-block';
    blockGroup.position.set(0, 1.0, 0);

    const blockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.4, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.65, roughness: 0.22 })
    );
    blockMesh.position.y = 0.06;
    blockGroup.add(blockMesh);

    const carriageBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.26, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
    );
    carriageBase.position.y = -0.68;
    blockGroup.add(carriageBase);

    const blockHook = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 10, 20), brassMat);
    blockHook.position.set(-0.82, 0, 0);
    blockGroup.add(blockHook);

    this.objectsGroup.add(blockGroup);

    // Pre-allocated Helical Steel Spring Tube Mesh (mutated in-place at 60 FPS with 0 allocations)
    const springGroup = new THREE.Group();
    springGroup.name = 'spring-mesh-group';
    const axialSegs = 120;
    const radialSegs = 6;
    const vertCount = (axialSegs + 1) * radialSegs;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < axialSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const jNext = (j + 1) % radialSegs;
        const a = i * radialSegs + j;
        const b = (i + 1) * radialSegs + j;
        const c = (i + 1) * radialSegs + jNext;
        const d = i * radialSegs + jNext;
        indices.push(a, b, d, b, c, d);
      }
    }
    const springGeo = new THREE.BufferGeometry();
    springGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    springGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    springGeo.setIndex(indices);
    const springMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });
    const springMesh = new THREE.Mesh(springGeo, springMat);
    springMesh.name = 'shm-helix-mesh';
    springMesh.userData = { axialSegs, radialSegs };
    springGroup.add(springMesh);
    this.objectsGroup.add(springGroup);

    // Velocity and Restoring Force Vectors
    this.createArrow('shm-v-arrow', 0x22c55e);
    this.createArrow('shm-f-arrow', 0xef4444);
  }

  private updateSHM(ctx: SimRenderContext) {
    const { k = 20, m = 1, A = 2, phi = 0 } = ctx.params;
    const safeK = Math.max(0.001, Number.isFinite(k) ? k : 20);
    const safeM = Math.max(0.001, Number.isFinite(m) ? m : 1);
    const safeA = Number.isFinite(A) ? A : 2;
    const safePhi = Number.isFinite(phi) ? phi : 0;
    const omega = Math.sqrt(safeK / safeM);
    const phiRad = (safePhi * Math.PI) / 180;
    const phase = omega * ctx.simTime + phiRad;
    const x = safeA * Math.cos(phase);
    const v = -safeA * omega * Math.sin(phase);

    const block = this.objectsGroup.getObjectByName('shm-block');
    if (block) {
      block.position.set(x, 1.0, 0);
    }

    // Mutate pre-allocated helix vertex buffer in-place (zero GC pressure & uniform wire gauge)
    const springGroup = this.objectsGroup.getObjectByName('spring-mesh-group');
    const springMesh = springGroup?.getObjectByName('shm-helix-mesh') as THREE.Mesh | undefined;
    if (springMesh && springMesh.geometry) {
      const posAttr = springMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const normAttr = springMesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const { axialSegs, radialSegs } = springMesh.userData as { axialSegs: number; radialSegs: number };
      if (posAttr && normAttr && axialSegs && radialSegs) {
        const posArr = posAttr.array as Float32Array;
        const normArr = normAttr.array as Float32Array;
        const startX = -7.56;
        const endX = x - 0.82;
        const length = Math.max(0.35, endX - startX);
        const coils = 16;
        const helixRadius = 0.44;
        const wireRadius = 0.065;

        let idx = 0;
        for (let i = 0; i <= axialSegs; i++) {
          const t = i / axialSegs;
          const theta = t * coils * Math.PI * 2;
          const sinT = Math.sin(theta);
          const cosT = Math.cos(theta);
          // Smoothly taper first/last half-turn toward centerline hooks
          const endTaper = Math.min(1, Math.min(t * 14, (1 - t) * 14));
          const rCur = helixRadius * endTaper;
          const cx = startX + t * length;
          const cy = 1.0 + sinT * rCur;
          const cz = cosT * rCur;

          // Tangent & normal frame for uniform wire cross-section
          const tx = length;
          const ty = coils * Math.PI * 2 * rCur * cosT;
          const tz = -coils * Math.PI * 2 * rCur * sinT;
          const tLen = Math.hypot(tx, ty, tz) || 1;
          const utx = tx / tLen;
          const uty = ty / tLen;
          const utz = tz / tLen;

          // Radial outward vector (in YZ plane, orthogonalized)
          let n1x = 0;
          let n1y = sinT;
          let n1z = cosT;
          const dot = uty * n1y + utz * n1z;
          n1x -= dot * utx;
          n1y -= dot * uty;
          n1z -= dot * utz;
          const n1Len = Math.hypot(n1x, n1y, n1z) || 1;
          n1x /= n1Len;
          n1y /= n1Len;
          n1z /= n1Len;

          // Binormal = T x N1
          const n2x = uty * n1z - utz * n1y;
          const n2y = utz * n1x - utx * n1z;
          const n2z = utx * n1y - uty * n1x;

          for (let j = 0; j < radialSegs; j++) {
            const a = (j / radialSegs) * Math.PI * 2;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const nx = n1x * ca + n2x * sa;
            const ny = n1y * ca + n2y * sa;
            const nz = n1z * ca + n2z * sa;

            normArr[idx] = nx;
            normArr[idx + 1] = ny;
            normArr[idx + 2] = nz;
            posArr[idx] = cx + nx * wireRadius;
            posArr[idx + 1] = cy + ny * wireRadius;
            posArr[idx + 2] = cz + nz * wireRadius;
            idx += 3;
          }
        }
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        springMesh.geometry.computeBoundingSphere();
      }
    }

    // Update vectors
    const vArrow = this.vectorGroup.getObjectByName('shm-v-arrow') as THREE.ArrowHelper;
    if (vArrow) {
      vArrow.position.set(x, 2.2, 0);
      const vDir = v >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      vArrow.setDirection(vDir);
      vArrow.setLength(Math.max(0.1, Math.min(3, Math.abs(v) * 0.4)), 0.3, 0.15);
    }

    const fArrow = this.vectorGroup.getObjectByName('shm-f-arrow') as THREE.ArrowHelper;
    if (fArrow) {
      fArrow.position.set(x, 2.8, 0);
      const fDir = -x >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      fArrow.setDirection(fDir);
      fArrow.setLength(Math.max(0.1, Math.min(3, Math.abs(x) * 0.8)), 0.3, 0.15);
    }
  }

  // ==========================================
  // 4. ELECTRIC FIELD & POINT CHARGES (REAL-LIFE HIGH VOLTAGE LAB APPARATUS)
  // ==========================================
  private setupElectricField(ctx: SimRenderContext) {
    // 1. Heavy Insulated Laboratory Test Bench
    const benchGroup = new THREE.Group();
    benchGroup.name = 'ef-bench-group';

    const benchGeo = new THREE.BoxGeometry(18, 0.4, 12);
    const benchMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.2,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, -4.2, 0);
    benchGroup.add(bench);

    // Grid markings on bench surface
    const gridPlane = new THREE.GridHelper(16, 16, 0x38bdf8, 0x1e293b);
    gridPlane.position.set(0, -3.99, 0);
    benchGroup.add(gridPlane);

    // Aluminum Guide Rail along X-axis
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 15, 16), railMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, -3.85, 0);
    benchGroup.add(rail);

    this.objectsGroup.add(benchGroup);

    // 2. High-Voltage Electrode Stanchions (Acrylic Insulators & Polished Spheres)
    const createElectrodeAssembly = (name: string, isPos: boolean) => {
      const group = new THREE.Group();
      group.name = name;

      // Heavy weighted base stand
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
      const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.3, 24), baseMat);
      baseMesh.position.y = -3.85;
      group.add(baseMesh);

      // Knurled leveling screws
      for (let i = 0; i < 3; i++) {
        const ang = (i * 2 * Math.PI) / 3;
        const screw = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.12, 0.15, 12),
          new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 })
        );
        screw.position.set(1.1 * Math.cos(ang), -3.95, 1.1 * Math.sin(ang));
        group.add(screw);
      }

      // Transparent Acrylic Insulating Support Pillar
      const acrylicMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        transmission: 0.9,
        opacity: 0.25,
        transparent: true,
        roughness: 0.1,
        ior: 1.49,
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.8, 20), acrylicMat);
      pillar.position.y = -1.9;
      group.add(pillar);

      // Chrome mounting collars
      const collarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.1 });
      const collarB = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 20), collarMat);
      collarB.position.y = -3.7;
      group.add(collarB);

      const collarT = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2, 20), collarMat);
      collarT.position.y = -0.1;
      group.add(collarT);

      // Polished Brass / Metallic High-Voltage Sphere
      const sphereGeo = new THREE.SphereGeometry(1.0, 36, 36);
      const sphereMat = new THREE.MeshStandardMaterial({
        color: isPos ? 0xef4444 : 0x3b82f6,
        emissive: isPos ? 0xdc2626 : 0x2563eb,
        emissiveIntensity: 0.6,
        metalness: 0.8,
        roughness: 0.15,
      });
      const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
      sphereMesh.name = `${name}-sphere`;
      group.add(sphereMesh);

      // Glowing Polarity Ring Indicator
      const ringGeo = new THREE.TorusGeometry(1.08, 0.05, 16, 36);
      const ringMat = new THREE.MeshBasicMaterial({ color: isPos ? 0xff6b6b : 0x60a5fa });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.name = `${name}-ring`;
      group.add(ring);

      return group;
    };

    const q1Group = createElectrodeAssembly('charge-1-group', true);
    this.objectsGroup.add(q1Group);

    const q2Group = createElectrodeAssembly('charge-2-group', false);
    this.objectsGroup.add(q2Group);

    // 3. Precision 3D Test Probe & Sensor Wand
    const probeGroup = new THREE.Group();
    probeGroup.name = 'probe-charge-group';

    // Insulated handle & brass shaft
    const wandMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.3 });
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 16), wandMat);
    wand.position.y = 1.1;
    probeGroup.add(wand);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 1.0, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    handle.position.y = 2.1;
    probeGroup.add(handle);

    // Gold-plated sensor tip
    const tipGeo = new THREE.SphereGeometry(0.22, 20, 20);
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.9,
      metalness: 0.95,
      roughness: 0.1,
    });
    const tipMesh = new THREE.Mesh(tipGeo, tipMat);
    tipMesh.name = 'probe-tip';
    probeGroup.add(tipMesh);

    // Target reticle rings around probe tip
    const reticleMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
    const reticle = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.42, 24), reticleMat);
    reticle.name = 'probe-reticle';
    probeGroup.add(reticle);

    this.objectsGroup.add(probeGroup);

    // 4. Dynamic 3D Electric Streamlines Group
    const streamlinesGroup = new THREE.Group();
    streamlinesGroup.name = 'electric-streamlines';
    this.objectsGroup.add(streamlinesGroup);

    // 5. Dynamic 3D Field Vectors Grid
    const fieldGridGroup = new THREE.Group();
    fieldGridGroup.name = 'field-grid';
    this.objectsGroup.add(fieldGridGroup);

    // 6. Equipotential Contours Group
    const equipotentialGroup = new THREE.Group();
    equipotentialGroup.name = 'equipotential-contours';
    this.objectsGroup.add(equipotentialGroup);

    // Vector Helper for Probe E-Field
    this.createArrow('probe-e-arrow', 0xa855f7);
  }

  private updateElectricField(ctx: SimRenderContext) {
    const { q1 = 4, q2 = -4, sep = 4, probeX = 0, probeY = 3 } = ctx.params;
    const d = sep / 2;
    const isQ1Pos = q1 >= 0;
    const isQ2Pos = q2 >= 0;

    // 1. Position Electrode Assemblies
    const q1Group = this.objectsGroup.getObjectByName('charge-1-group');
    if (q1Group) {
      q1Group.position.set(-d, 0, 0);
      const sphere = q1Group.getObjectByName('charge-1-group-sphere') as THREE.Mesh;
      if (sphere) {
        const mat = sphere.material as THREE.MeshStandardMaterial;
        mat.color.setHex(isQ1Pos ? 0xef4444 : 0x3b82f6);
        mat.emissive.setHex(isQ1Pos ? 0xdc2626 : 0x2563eb);
        const radiusScale = 0.7 + Math.min(0.6, (Math.abs(q1) / 10) * 0.5);
        sphere.scale.setScalar(radiusScale);
      }
      const ring = q1Group.getObjectByName('charge-1-group-ring') as THREE.Mesh;
      if (ring) {
        (ring.material as THREE.MeshBasicMaterial).color.setHex(isQ1Pos ? 0xff6b6b : 0x60a5fa);
        ring.rotation.y = ctx.simTime * 0.8;
      }
    }

    const q2Group = this.objectsGroup.getObjectByName('charge-2-group');
    if (q2Group) {
      q2Group.position.set(d, 0, 0);
      const sphere = q2Group.getObjectByName('charge-2-group-sphere') as THREE.Mesh;
      if (sphere) {
        const mat = sphere.material as THREE.MeshStandardMaterial;
        mat.color.setHex(isQ2Pos ? 0xef4444 : 0x3b82f6);
        mat.emissive.setHex(isQ2Pos ? 0xdc2626 : 0x2563eb);
        const radiusScale = 0.7 + Math.min(0.6, (Math.abs(q2) / 10) * 0.5);
        sphere.scale.setScalar(radiusScale);
      }
      const ring = q2Group.getObjectByName('charge-2-group-ring') as THREE.Mesh;
      if (ring) {
        (ring.material as THREE.MeshBasicMaterial).color.setHex(isQ2Pos ? 0xff6b6b : 0x60a5fa);
        ring.rotation.y = -ctx.simTime * 0.8;
      }
    }

    // 2. Position Probe Assembly
    const probeGroup = this.objectsGroup.getObjectByName('probe-charge-group');
    if (probeGroup) {
      probeGroup.position.set(probeX, probeY, 0);
      const reticle = probeGroup.getObjectByName('probe-reticle');
      if (reticle) {
        reticle.rotation.z = ctx.simTime * 1.5;
      }
    }

    // 3. Compute Real-Time 3D Streamlines
    const streamlines = this.objectsGroup.getObjectByName('electric-streamlines') as THREE.Group;
    if (streamlines) {
      while (streamlines.children.length > 0) {
        this.disposeObject(streamlines.children[0]);
        streamlines.remove(streamlines.children[0]);
      }

      if (ctx.showVectors) {
        const numSeeds = 16;
        const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });

        for (let i = 0; i < numSeeds; i++) {
          const theta = (i * 2 * Math.PI) / numSeeds;
          let curPos = new THREE.Vector3(-d + 0.9 * Math.cos(theta), 0.9 * Math.sin(theta), 0);
          const pts: THREE.Vector3[] = [curPos.clone()];
          const maxSteps = 45;
          const stepSize = 0.35;

          for (let step = 0; step < maxSteps; step++) {
            const r1 = new THREE.Vector3().subVectors(curPos, new THREE.Vector3(-d, 0, 0));
            const r2 = new THREE.Vector3().subVectors(curPos, new THREE.Vector3(d, 0, 0));
            const d1 = r1.length();
            const d2 = r2.length();

            if (d1 < 0.8 || d2 < 0.8 || curPos.length() > 14) break;

            const e1 = r1.normalize().multiplyScalar(q1 / Math.max(0.2, d1 * d1));
            const e2 = r2.normalize().multiplyScalar(q2 / Math.max(0.2, d2 * d2));
            const eNet = new THREE.Vector3().addVectors(e1, e2);
            if (eNet.lengthSq() < 0.0001) break;

            const dir = eNet.normalize();
            if (q1 < 0) dir.negate();
            curPos.addScaledVector(dir, stepSize);
            pts.push(curPos.clone());
          }

          if (pts.length > 2) {
            const geom = new THREE.BufferGeometry().setFromPoints(pts);
            streamlines.add(new THREE.Line(geom, lineMat));
          }
        }
      }
    }

    // 4. Update Field Vector Grid
    const fieldGrid = this.objectsGroup.getObjectByName('field-grid') as THREE.Group;
    if (fieldGrid) {
      while (fieldGrid.children.length > 0) {
        this.disposeObject(fieldGrid.children[0]);
        fieldGrid.remove(fieldGrid.children[0]);
      }

      if (ctx.showVectors) {
        for (let gx = -7; gx <= 7; gx += 1.75) {
          for (let gy = -5; gy <= 5; gy += 1.75) {
            const r1x = gx - (-d);
            const r1y = gy;
            const r1 = Math.sqrt(r1x * r1x + r1y * r1y);
            const r2x = gx - d;
            const r2y = gy;
            const r2 = Math.sqrt(r2x * r2x + r2y * r2y);

            if (r1 > 1.1 && r2 > 1.1) {
              const e1x = (q1 * r1x) / Math.pow(r1, 3);
              const e1y = (q1 * r1y) / Math.pow(r1, 3);
              const e2x = (q2 * r2x) / Math.pow(r2, 3);
              const e2y = (q2 * r2y) / Math.pow(r2, 3);

              const ex = e1x + e2x;
              const ey = e1y + e2y;
              const eMag = Math.sqrt(ex * ex + ey * ey);

              if (eMag > 0.001) {
                const dir = new THREE.Vector3(ex, ey, 0).normalize();
                const arrowLen = Math.min(1.3, Math.max(0.35, Math.log10(eMag * 12 + 1) * 0.75));
                const colorHex = eMag > 1.2 ? 0xf43f5e : eMag > 0.5 ? 0xa855f7 : 0x38bdf8;
                const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(gx, gy, 0), arrowLen, colorHex, 0.25, 0.15);
                fieldGrid.add(arrow);
              }
            }
          }
        }
      }
    }

    // 5. Equipotential Contour Lines
    const equipotential = this.objectsGroup.getObjectByName('equipotential-contours') as THREE.Group;
    if (equipotential) {
      while (equipotential.children.length > 0) {
        this.disposeObject(equipotential.children[0]);
        equipotential.remove(equipotential.children[0]);
      }

      if (ctx.showVectors) {
        [1.8, 2.8, 4.0].forEach((rRad) => {
          const ring1 = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(
              Array.from({ length: 48 }, (_, i) => {
                const a = (i * 2 * Math.PI) / 48;
                return new THREE.Vector3(-d + rRad * Math.cos(a), rRad * Math.sin(a), -0.01);
              })
            ),
            new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.35 })
          );
          equipotential.add(ring1);

          const ring2 = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(
              Array.from({ length: 48 }, (_, i) => {
                const a = (i * 2 * Math.PI) / 48;
                return new THREE.Vector3(d + rRad * Math.cos(a), rRad * Math.sin(a), -0.01);
              })
            ),
            new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.35 })
          );
          equipotential.add(ring2);
        });
      }
    }

    // 6. Live Probe Vector & High-Precision Label
    const probeArrow = this.vectorGroup.getObjectByName('probe-e-arrow') as THREE.ArrowHelper;
    const r1x = probeX - (-d);
    const r1y = probeY;
    const r1 = Math.sqrt(r1x * r1x + r1y * r1y);
    const r2x = probeX - d;
    const r2y = probeY;
    const r2 = Math.sqrt(r2x * r2x + r2y * r2y);

    const e1x = (q1 * r1x) / Math.pow(r1, 3);
    const e1y = (q1 * r1y) / Math.pow(r1, 3);
    const e2x = (q2 * r2x) / Math.pow(r2, 3);
    const e2y = (q2 * r2y) / Math.pow(r2, 3);
    const ex = e1x + e2x;
    const ey = e1y + e2y;
    const eMag = Math.sqrt(ex * ex + ey * ey);
    const k_const = 8.99e9;
    const vNet = (k_const * q1 * 1e-6) / Math.max(0.1, r1) + (k_const * q2 * 1e-6) / Math.max(0.1, r2);

    if (probeArrow && probeGroup) {
      probeArrow.position.set(probeX, probeY, 0);
      if (eMag > 0.0001) {
        probeArrow.visible = ctx.showVectors;
        this.setSafeArrowDirection(probeArrow, ex, ey, 0, 1, 0, 0);
        const arrowLen = Math.min(4.2, Math.max(0.8, eMag * 1.6));
        probeArrow.setLength(arrowLen, 0.45, 0.22);
      } else {
        probeArrow.visible = false;
      }
    }

    // 7. Dynamic 3D Labels
    this.updateArrowLabel(
      'ef-q1-label',
      `q₁ = ${q1 >= 0 ? '+' : ''}${q1} μC`,
      isQ1Pos ? '#ef4444' : '#38bdf8',
      new THREE.Vector3(-d, 1.8, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'ef-q2-label',
      `q₂ = ${q2 >= 0 ? '+' : ''}${q2} μC`,
      isQ2Pos ? '#ef4444' : '#38bdf8',
      new THREE.Vector3(d, 1.8, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'ef-probe-hud',
      `|E| = ${(eMag * 1e4).toFixed(1)} N/C | V = ${(vNet * 1e-3).toFixed(1)} kV`,
      '#facc15',
      new THREE.Vector3(probeX, probeY + 1.2, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 5. SERIES LCR RESONANCE & AC PHASOR APPARATUS
  // ==========================================
  private setupLCR(ctx: SimRenderContext) {
    // 1. Electronics Experiment Chassis / Breadboard Platform
    const chassisGroup = new THREE.Group();
    chassisGroup.name = 'lcr-chassis-group';

    const chassisGeo = new THREE.BoxGeometry(16, 0.5, 10);
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3 });
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.set(0, -3.8, 0);
    chassisGroup.add(chassis);

    // Anti-slip rubber feet
    const footMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 });
    [[-7.5, -4.5], [7.5, -4.5], [-7.5, 4.5], [7.5, 4.5]].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16), footMat);
      foot.position.set(fx, -4.1, fz);
      chassisGroup.add(foot);
    });

    // 2. AC Function Generator Unit (Left Module)
    const genGroup = new THREE.Group();
    genGroup.name = 'lcr-generator-module';
    const genBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 2.2, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 })
    );
    genBody.position.set(-5.5, -2.45, -2.5);
    genGroup.add(genBody);

    // Front Panel LCD Display
    const lcdMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.9),
      new THREE.MeshBasicMaterial({ color: 0x064e3b })
    );
    lcdMesh.position.set(-5.5, -2.1, -0.88);
    genGroup.add(lcdMesh);

    // Control Dials (Fine / Coarse frequency)
    const dialMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.2 });
    [-6.2, -4.8].forEach((dx) => {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.3, 16), dialMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(dx, -3.0, -0.88);
      genGroup.add(knob);
    });

    // BNC Output Terminals
    const bncMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.1 });
    const bncOut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 16), bncMat);
    bncOut.rotation.x = Math.PI / 2;
    bncOut.position.set(-5.5, -3.0, -0.88);
    genGroup.add(bncOut);

    chassisGroup.add(genGroup);

    // 3. Physical Circuit Components on Circuit Board
    // (a) Precision Inductor (Ferrite core with wound copper wire)
    const indGroup = new THREE.Group();
    indGroup.name = 'lcr-inductor-component';
    const coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.8, 1.8, 24),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8, metalness: 0.2 })
    );
    coreMesh.rotation.z = Math.PI / 2;
    coreMesh.position.set(-1.5, -3.2, -2.5);
    indGroup.add(coreMesh);

    // Copper Wire Turns
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.15 });
    for (let i = 0; i < 14; i++) {
      const turn = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 12, 24), copperMat);
      turn.rotation.y = Math.PI / 2;
      turn.position.set(-2.2 + i * 0.11, -3.2, -2.5);
      indGroup.add(turn);
    }
    chassisGroup.add(indGroup);

    // (b) Film Capacitor (Polypropylene Canister)
    const capGroup = new THREE.Group();
    capGroup.name = 'lcr-capacitor-component';
    const capBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 1.6, 24),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.5, roughness: 0.3 })
    );
    capBody.position.set(1.8, -2.75, -2.5);
    capGroup.add(capBody);

    const capTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.66, 0.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 })
    );
    capTop.position.set(1.8, -1.9, -2.5);
    capGroup.add(capTop);
    chassisGroup.add(capGroup);

    // (c) Ceramic Power Resistor (with color stripes)
    const resGroup = new THREE.Group();
    resGroup.name = 'lcr-resistor-component';
    const resBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 2.0, 20),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 })
    );
    resBody.rotation.z = Math.PI / 2;
    resBody.position.set(5.2, -3.2, -2.5);
    resGroup.add(resBody);

    // Color bands (representing resistance R)
    const bandMat1 = new THREE.MeshBasicMaterial({ color: 0x1e3a8a }); // Blue
    const bandMat2 = new THREE.MeshBasicMaterial({ color: 0x991b1b }); // Red
    const bandMat3 = new THREE.MeshBasicMaterial({ color: 0x000000 }); // Black
    const bandMat4 = new THREE.MeshBasicMaterial({ color: 0xd97706 }); // Gold
    [-0.6, -0.2, 0.2, 0.6].forEach((bx, idx) => {
      const mat = idx === 0 ? bandMat1 : idx === 1 ? bandMat2 : idx === 2 ? bandMat3 : bandMat4;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 20), mat);
      band.rotation.z = Math.PI / 2;
      band.position.set(5.2 + bx, -3.2, -2.5);
      resGroup.add(band);
    });
    chassisGroup.add(resGroup);

    // 4. Connecting Jumper Wires (Series Circuit Loop)
    const wireMatRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const wireMatBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });

    const c1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.0, -3.2, -2.5),
      new THREE.Vector3(-3.2, -3.0, -2.5),
      new THREE.Vector3(-2.4, -3.2, -2.5),
    ]);
    chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c1, 16, 0.06, 8, false), wireMatRed));

    const c2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.6, -3.2, -2.5),
      new THREE.Vector3(0.6, -3.0, -2.5),
      new THREE.Vector3(1.4, -3.2, -2.5),
    ]);
    chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c2, 16, 0.06, 8, false), wireMatRed));

    const c3 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.3, -3.2, -2.5),
      new THREE.Vector3(3.2, -3.0, -2.5),
      new THREE.Vector3(4.1, -3.2, -2.5),
    ]);
    chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c3, 16, 0.06, 8, false), wireMatRed));

    const cReturn = new THREE.CatmullRomCurve3([
      new THREE.Vector3(6.3, -3.2, -2.5),
      new THREE.Vector3(6.5, -3.4, -0.5),
      new THREE.Vector3(0, -3.5, 0),
      new THREE.Vector3(-5.5, -3.4, -0.5),
      new THREE.Vector3(-5.5, -3.2, -2.2),
    ]);
    chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cReturn, 32, 0.06, 8, false), wireMatBlack));

    this.objectsGroup.add(chassisGroup);

    // 5. Dual-Trace Digital Storage Oscilloscope (DSO Display Screen)
    const oscGroup = new THREE.Group();
    oscGroup.name = 'lcr-oscilloscope-screen';
    const oscBezel = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.4, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    oscBezel.position.set(-4.0, 1.2, 1.0);
    oscGroup.add(oscBezel);

    const oscScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(6.6, 3.8),
      new THREE.MeshBasicMaterial({ color: 0x022c22 })
    );
    oscScreen.position.set(-4.0, 1.2, 1.16);
    oscGroup.add(oscScreen);

    // Oscilloscope Live Waveforms (Line objects)
    const vWaveGeo = new THREE.BufferGeometry();
    const vWaveLine = new THREE.Line(vWaveGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 }));
    vWaveLine.name = 'osc-v-wave';
    oscGroup.add(vWaveLine);

    const iWaveGeo = new THREE.BufferGeometry();
    const iWaveLine = new THREE.Line(iWaveGeo, new THREE.LineBasicMaterial({ color: 0x22c55e, linewidth: 2 }));
    iWaveLine.name = 'osc-i-wave';
    oscGroup.add(iWaveLine);

    this.objectsGroup.add(oscGroup);

    // 6. Precision 3D Rotating Phasor Wheel (Right Station)
    const phasorStation = new THREE.Group();
    phasorStation.name = 'phasor-wheel-station';
    phasorStation.position.set(4.2, 1.2, 1.0);

    // Precision Circular Protractor Ring Dial
    const ringGeo = new THREE.RingGeometry(3.6, 3.75, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x64748b, side: THREE.DoubleSide });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    phasorStation.add(ringMesh);

    // Inner Graticule Ring & Crosshairs
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 1.85, 48),
      new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide })
    );
    phasorStation.add(innerRing);

    const axisX = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.8, 0, 0), new THREE.Vector3(3.8, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0x475569 })
    );
    phasorStation.add(axisX);

    const axisY = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -3.8, 0), new THREE.Vector3(0, 3.8, 0)]),
      new THREE.LineBasicMaterial({ color: 0x475569 })
    );
    phasorStation.add(axisY);

    // Resonance Flash Glow Ring (Lights up at resonance XL ≈ XC)
    const resGlow = new THREE.Mesh(
      new THREE.RingGeometry(3.76, 4.0, 48),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
    );
    resGlow.name = 'lcr-resonance-glow';
    phasorStation.add(resGlow);

    this.objectsGroup.add(phasorStation);

    // Phasors Vector Helpers
    this.createArrow('phasor-i', 0x22c55e);    // Current I (Green)
    this.createArrow('phasor-vr', 0x38bdf8);   // Resistor V_R (Cyan)
    this.createArrow('phasor-vl', 0xef4444);   // Inductor V_L (Red, +90°)
    this.createArrow('phasor-vc', 0xf59e0b);   // Capacitor V_C (Orange, -90°)
    this.createArrow('phasor-vnet', 0xa855f7); // Net EMF V_0 (Purple)
  }

  private updateLCR(ctx: SimRenderContext) {
    const { R = 50, L = 100, C = 20, f = 112, V0 = 220 } = ctx.params;
    const omega = 2 * Math.PI * f;
    const L_H = L * 1e-3;
    const C_F = C * 1e-6;
    const XL = omega * L_H;
    const XC = 1 / Math.max(1e-6, omega * C_F);
    const Z = Math.sqrt(R * R + (XL - XC) * (XL - XC));
    const I0 = V0 / Math.max(0.1, Z);
    const phi = Math.atan2(XL - XC, R);
    const f0 = 1 / (2 * Math.PI * Math.sqrt(Math.max(1e-9, L_H * C_F)));
    const isResonant = Math.abs(f - f0) < 5;

    // Dynamic rotation angle ωt
    const wt = omega * 0.04 * ctx.simTime;
    const phasorCenter = new THREE.Vector3(4.2, 1.2, 1.0);

    // 1. Current Phasor I (Green: reference at wt)
    const iAngle = wt;
    const iDir = new THREE.Vector3(Math.cos(iAngle), Math.sin(iAngle), 0);
    const iArrow = this.vectorGroup.getObjectByName('phasor-i') as THREE.ArrowHelper;
    if (iArrow) {
      iArrow.position.copy(phasorCenter);
      iArrow.setDirection(iDir);
      iArrow.setLength(2.2, 0.35, 0.18);
    }

    // 2. V_R (in phase with I)
    const vrArrow = this.vectorGroup.getObjectByName('phasor-vr') as THREE.ArrowHelper;
    if (vrArrow) {
      vrArrow.position.copy(phasorCenter);
      vrArrow.setDirection(iDir);
      const vrLen = Math.min(3.5, (I0 * R * 3.0) / V0);
      vrArrow.setLength(Math.max(0.3, vrLen), 0.35, 0.18);
    }

    // 3. V_L (leads I by +90°)
    const vlAngle = iAngle + Math.PI / 2;
    const vlDir = new THREE.Vector3(Math.cos(vlAngle), Math.sin(vlAngle), 0);
    const vlArrow = this.vectorGroup.getObjectByName('phasor-vl') as THREE.ArrowHelper;
    if (vlArrow) {
      vlArrow.position.copy(phasorCenter);
      vlArrow.setDirection(vlDir);
      const vlLen = Math.min(3.5, (I0 * XL * 3.0) / V0);
      vlArrow.setLength(Math.max(0.3, vlLen), 0.35, 0.18);
    }

    // 4. V_C (lags I by -90°)
    const vcAngle = iAngle - Math.PI / 2;
    const vcDir = new THREE.Vector3(Math.cos(vcAngle), Math.sin(vcAngle), 0);
    const vcArrow = this.vectorGroup.getObjectByName('phasor-vc') as THREE.ArrowHelper;
    if (vcArrow) {
      vcArrow.position.copy(phasorCenter);
      vcArrow.setDirection(vcDir);
      const vcLen = Math.min(3.5, (I0 * XC * 3.0) / V0);
      vcArrow.setLength(Math.max(0.3, vcLen), 0.35, 0.18);
    }

    // 5. Net Source Voltage V_0 (at angle wt + phi)
    const vNetAngle = iAngle + phi;
    const vNetDir = new THREE.Vector3(Math.cos(vNetAngle), Math.sin(vNetAngle), 0);
    const vNetArrow = this.vectorGroup.getObjectByName('phasor-vnet') as THREE.ArrowHelper;
    if (vNetArrow) {
      vNetArrow.position.copy(phasorCenter);
      vNetArrow.setDirection(vNetDir);
      vNetArrow.setLength(3.2, 0.45, 0.22);
    }

    // 6. Resonance Ring Pulse
    const resGlow = this.objectsGroup.getObjectByName('lcr-resonance-glow') as THREE.Mesh;
    if (resGlow) {
      const gMat = resGlow.material as THREE.MeshBasicMaterial;
      if (isResonant) {
        gMat.opacity = 0.5 + 0.5 * Math.sin(ctx.simTime * 8);
      } else {
        gMat.opacity = 0.0;
      }
    }

    // 7. Update Oscilloscope Screen Waveforms
    const oscGroup = this.objectsGroup.getObjectByName('lcr-oscilloscope-screen');
    if (oscGroup) {
      const vLine = oscGroup.getObjectByName('osc-v-wave') as THREE.Line;
      const iLine = oscGroup.getObjectByName('osc-i-wave') as THREE.Line;

      if (vLine && iLine) {
        const vPts: THREE.Vector3[] = [];
        const iPts: THREE.Vector3[] = [];
        const numSamples = 60;
        const screenW = 6.2;
        const screenH = 1.4;

        for (let j = 0; j <= numSamples; j++) {
          const sx = -4.0 - screenW / 2 + (j / numSamples) * screenW;
          const tSample = (j / numSamples) * 4 * Math.PI;
          const vy = 1.2 + Math.sin(tSample + wt) * screenH;
          const iy = 1.2 + Math.sin(tSample + wt - phi) * (screenH * Math.min(1.0, I0 / 2.0));
          vPts.push(new THREE.Vector3(sx, vy, 1.18));
          iPts.push(new THREE.Vector3(sx, iy, 1.18));
        }

        this.setLinePoints(vLine, vPts);
        this.setLinePoints(iLine, iPts);
      }
    }

    // 8. Dynamic 3D Labels
    const phiDeg = (phi * 180) / Math.PI;
    const resonanceStatus = isResonant
      ? `[⚡ RESONANCE] f = f₀ = ${f0.toFixed(1)} Hz | Z = R = ${R} Ω | I_max = ${I0.toFixed(2)} A`
      : `Z = ${Z.toFixed(1)} Ω | φ = ${phiDeg.toFixed(1)}° (${phiDeg >= 0 ? 'Inductive Lag' : 'Capacitive Lead'}) | f₀ = ${f0.toFixed(1)} Hz`;

    this.updateArrowLabel(
      'lcr-status-label',
      resonanceStatus,
      isResonant ? '#facc15' : '#38bdf8',
      new THREE.Vector3(0, 3.4, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'lcr-osc-label',
      `CH1: V(t) [Cyan] | CH2: I(t) [Green]`,
      '#4ade80',
      new THREE.Vector3(-4.0, 3.4, 1.0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'lcr-phasor-label',
      `3D Phasor Wheel: V_net [Purple]`,
      '#c084fc',
      new THREE.Vector3(4.2, 3.4, 1.0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 6. YOUNG'S DOUBLE SLIT EXPERIMENT (YDSE)
  // ==========================================
  private getWavelengthColor(wavelength: number): { r: number; g: number; b: number; hex: string; hexNum: number; threeColor: THREE.Color } {
    let r = 0, g = 0, b = 0;
    if (wavelength >= 380 && wavelength < 440) {
      r = -(wavelength - 440) / (440 - 380);
      g = 0.0;
      b = 1.0;
    } else if (wavelength >= 440 && wavelength < 490) {
      r = 0.0;
      g = (wavelength - 440) / (490 - 440);
      b = 1.0;
    } else if (wavelength >= 490 && wavelength < 510) {
      r = 0.0;
      g = 1.0;
      b = -(wavelength - 510) / (510 - 490);
    } else if (wavelength >= 510 && wavelength < 580) {
      r = (wavelength - 510) / (580 - 510);
      g = 1.0;
      b = 0.0;
    } else if (wavelength >= 580 && wavelength < 645) {
      r = 1.0;
      g = -(wavelength - 645) / (645 - 580);
      b = 0.0;
    } else if (wavelength >= 645 && wavelength <= 780) {
      r = 1.0;
      g = 0.0;
      b = 0.0;
    }

    let factor = 1.0;
    if (wavelength >= 380 && wavelength < 420) {
      factor = 0.3 + (0.7 * (wavelength - 380)) / (420 - 380);
    } else if (wavelength >= 700 && wavelength <= 780) {
      factor = 0.3 + (0.7 * (780 - wavelength)) / (780 - 700);
    }

    const R = Math.min(255, Math.max(0, Math.round(r * factor * 255)));
    const G = Math.min(255, Math.max(0, Math.round(g * factor * 255)));
    const B = Math.min(255, Math.max(0, Math.round(b * factor * 255)));
    const hex = `#${((1 << 24) + (R << 16) + (G << 8) + B).toString(16).slice(1)}`;
    const hexNum = (R << 16) | (G << 8) | B;
    return { r: R, g: G, b: B, hex, hexNum, threeColor: new THREE.Color(R / 255, G / 255, B / 255) };
  }

  private ydseScreenCanvas: HTMLCanvasElement | null = null;
  private ydseScreenTexture: THREE.CanvasTexture | null = null;

  private setupYDSE(ctx: SimRenderContext) {
    const root = this.objectsGroup;

    // 1. Heavy Precision Optical Bench Rail (X axis)
    const railLength = 26;
    const railGeo = new THREE.BoxGeometry(railLength, 0.45, 1.8);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.25,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(-1.0, -3.2, 0);
    root.add(rail);

    // Rail Guide Channel
    const grooveGeo = new THREE.BoxGeometry(railLength - 0.2, 0.1, 0.4);
    const grooveMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 });
    const groove = new THREE.Mesh(grooveGeo, grooveMat);
    groove.position.set(-1.0, -2.95, 0);
    root.add(groove);

    // 4 Leveling Feet
    const footPositions = [
      [-13, -3.55, 0.7],
      [-13, -3.55, -0.7],
      [11, -3.55, 0.7],
      [11, -3.55, -0.7],
    ];
    footPositions.forEach(([fx, fy, fz]) => {
      const footGeo = new THREE.CylinderGeometry(0.35, 0.45, 0.35, 16);
      const footMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.3 });
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, fy, fz);
      root.add(foot);
    });

    // Optical Bench Measurement Ruler Scale
    const rulerGeo = new THREE.BoxGeometry(railLength - 1, 0.08, 0.12);
    const rulerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.4 });
    const ruler = new THREE.Mesh(rulerGeo, rulerMat);
    ruler.position.set(-1.0, -2.95, 0.82);
    root.add(ruler);

    // 2. Sliding Carriages / Optical Mount Saddles
    const mountPositions = [
      { name: 'saddle-laser', x: -12.5, w: 2.2 },
      { name: 'saddle-s0', x: -8.5, w: 1.8 },
      { name: 'saddle-s12', x: -3.5, w: 1.8 },
      { name: 'saddle-screen', x: 8.0, w: 2.4 },
    ];
    mountPositions.forEach((m) => {
      const saddleGeo = new THREE.BoxGeometry(m.w, 0.5, 2.2);
      const saddleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
      const saddle = new THREE.Mesh(saddleGeo, saddleMat);
      saddle.position.set(m.x, -2.7, 0);
      saddle.name = m.name;
      root.add(saddle);

      // Clamping Thumbscrew on saddle
      const screwGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.4, 16);
      const screwMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.2 });
      const screw = new THREE.Mesh(screwGeo, screwMat);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(m.x, -2.7, 1.2);
      root.add(screw);

      // Vertical Upright Post
      const postGeo = new THREE.CylinderGeometry(0.2, 0.2, 3.2, 24);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 });
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(m.x, -1.1, 0);
      root.add(post);
    });

    // 3. Monochromatic Laser Light Source Head ($S_0$ System)
    const laserGroup = new THREE.Group();
    laserGroup.name = 'ydse-laser-head';
    laserGroup.position.set(-12.5, 0.5, 0);

    const laserHousingGeo = new THREE.CylinderGeometry(0.65, 0.65, 3.2, 32);
    const laserHousingMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.85,
      roughness: 0.25,
    });
    const laserHousing = new THREE.Mesh(laserHousingGeo, laserHousingMat);
    laserHousing.rotation.z = Math.PI / 2;
    laserGroup.add(laserHousing);

    // Laser Front Collimator Bezel
    const bezelGeo = new THREE.CylinderGeometry(0.55, 0.65, 0.4, 32);
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.2 });
    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.rotation.z = Math.PI / 2;
    bezel.position.set(1.8, 0, 0);
    laserGroup.add(bezel);

    // Laser Emission Aperture Glowing Lens
    const lensGeo = new THREE.CircleGeometry(0.42, 32);
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.rotation.y = Math.PI / 2;
    lens.position.set(2.01, 0, 0);
    lens.name = 'laser-lens-glow';
    laserGroup.add(lens);
    root.add(laserGroup);

    // Collimated Primary Laser Beam from Laser to S0
    const beamGeo = new THREE.CylinderGeometry(0.12, 0.12, 4.0, 16);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(-10.5, 0.5, 0);
    beam.name = 'laser-collimated-beam';
    root.add(beam);

    // 4. Primary Single Slit Diaphragm ($S_0$) at x = -8.5
    const s0Group = new THREE.Group();
    s0Group.name = 'ydse-s0-holder';
    s0Group.position.set(-8.5, 0.5, 0);

    const s0FrameGeo = new THREE.BoxGeometry(0.18, 4.8, 3.6);
    const s0FrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const s0Frame = new THREE.Mesh(s0FrameGeo, s0FrameMat);
    s0Group.add(s0Frame);

    const s0PlateGeo = new THREE.BoxGeometry(0.12, 3.4, 2.4);
    const s0PlateMat = new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.4, roughness: 0.6 });
    const s0Plate = new THREE.Mesh(s0PlateGeo, s0PlateMat);
    s0Plate.position.set(0.06, 0, 0);
    s0Group.add(s0Plate);

    // Slit S0 glowing aperture line
    const s0ApertureGeo = new THREE.BoxGeometry(0.14, 0.16, 1.2);
    const s0ApertureMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const s0Aperture = new THREE.Mesh(s0ApertureGeo, s0ApertureMat);
    s0Aperture.position.set(0.08, 0, 0);
    s0Aperture.name = 's0-aperture-glow';
    s0Group.add(s0Aperture);
    root.add(s0Group);

    // 5. Secondary Double Slit Assembly ($S_1, S_2$) at x = -3.5
    const s12Group = new THREE.Group();
    s12Group.name = 'ydse-s12-holder';
    s12Group.position.set(-3.5, 0.5, 0);

    const s12FrameGeo = new THREE.BoxGeometry(0.2, 5.4, 4.2);
    const s12FrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.25 });
    const s12Frame = new THREE.Mesh(s12FrameGeo, s12FrameMat);
    s12Group.add(s12Frame);

    const s12PlateGeo = new THREE.BoxGeometry(0.14, 4.0, 3.0);
    const s12PlateMat = new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.4, roughness: 0.7 });
    const s12Plate = new THREE.Mesh(s12PlateGeo, s12PlateMat);
    s12Plate.position.set(0.06, 0, 0);
    s12Group.add(s12Plate);

    // Top Vernier Micrometer Knob for Slit Separation
    const knobGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.9, 24);
    const knobMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.2 });
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.set(0, 3.15, 0);
    s12Group.add(knob);

    // Glowing Secondary Slit Apertures (S1 at +y, S2 at -y)
    const s1MeshGeo = new THREE.BoxGeometry(0.16, 0.12, 1.4);
    const s1MeshMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const s1Mesh = new THREE.Mesh(s1MeshGeo, s1MeshMat);
    s1Mesh.name = 's1-slit-mesh';
    s12Group.add(s1Mesh);

    const s2MeshGeo = new THREE.BoxGeometry(0.16, 0.12, 1.4);
    const s2MeshMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const s2Mesh = new THREE.Mesh(s2MeshGeo, s2MeshMat);
    s2Mesh.name = 's2-slit-mesh';
    s12Group.add(s2Mesh);
    root.add(s12Group);

    // 6. Dynamic Huygens Wavelets & Interfering Wavefronts Group
    const primaryWaveGroup = new THREE.Group();
    primaryWaveGroup.name = 'ydse-primary-waves';
    root.add(primaryWaveGroup);

    const secondaryWaveGroup = new THREE.Group();
    secondaryWaveGroup.name = 'ydse-secondary-waves';
    root.add(secondaryWaveGroup);

    const antinodalLinesGroup = new THREE.Group();
    antinodalLinesGroup.name = 'ydse-antinodal-lines';
    root.add(antinodalLinesGroup);

    const rayOpticsGroup = new THREE.Group();
    rayOpticsGroup.name = 'ydse-ray-optics';
    root.add(rayOpticsGroup);

    // 7. Observation Screen with Dynamic Interference Texture
    const screenGroup = new THREE.Group();
    screenGroup.name = 'ydse-screen-group';
    screenGroup.position.set(8.0, 0.5, 0);

    // Screen Housing Frame
    const screenBezelGeo = new THREE.BoxGeometry(0.3, 8.4, 7.2);
    const screenBezelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 });
    const screenBezel = new THREE.Mesh(screenBezelGeo, screenBezelMat);
    screenGroup.add(screenBezel);

    // Dynamic Canvas Texture for Physical Irradiance Pattern I(y)
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    this.ydseScreenCanvas = canvas;
    this.ydseScreenTexture = new THREE.CanvasTexture(canvas);
    this.ydseScreenTexture.minFilter = THREE.LinearFilter;
    this.ydseScreenTexture.magFilter = THREE.LinearFilter;

    const screenSurfaceGeo = new THREE.PlaneGeometry(6.6, 7.8);
    const screenSurfaceMat = new THREE.MeshBasicMaterial({
      map: this.ydseScreenTexture,
      side: THREE.DoubleSide,
    });
    const screenSurface = new THREE.Mesh(screenSurfaceGeo, screenSurfaceMat);
    screenSurface.rotation.y = -Math.PI / 2;
    screenSurface.position.set(-0.16, 0, 0);
    screenSurface.name = 'ydse-screen-surface';
    screenGroup.add(screenSurface);
    root.add(screenGroup);

    // 8. Probe Point P 3D Bead Cursor on the Screen
    const probeBeadGeo = new THREE.SphereGeometry(0.2, 16, 16);
    const probeBeadMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const probeBead = new THREE.Mesh(probeBeadGeo, probeBeadMat);
    probeBead.name = 'ydse-probe-bead';
    root.add(probeBead);

    // 9. Floating 3D Irradiance Curve Graph along the Screen
    const intensityCurveGroup = new THREE.Group();
    intensityCurveGroup.name = 'ydse-intensity-curve';
    root.add(intensityCurveGroup);
  }

  private updateYDSE(ctx: SimRenderContext) {
    const { wavelength = 550, d = 0.4, D = 1.5, probeY = 2.06, I0 = 50 } = ctx.params;
    const spectral = this.getWavelengthColor(wavelength);

    // Physical variables in SI units
    const lam_m = (wavelength || 550) * 1e-9;
    const d_m = Math.max(1e-6, (d || 0.4) * 1e-3);
    const D_m = Math.max(0.1, D || 1.5);
    const beta_m = (lam_m * D_m) / d_m;
    const beta_mm = Math.max(1e-4, beta_m * 1000);
    const probeY_mm = probeY ?? 2.06;
    const probeY_m = probeY_mm * 1e-3;

    // 3D Geometric Scale Factors (mapped so visual layout is balanced and clear)
    const x_s0 = -8.5;
    const x_s12 = -3.5;
    // Map D (0.5 to 2.5 m) to 3D X distance (4.0 to 11.5)
    const screenX = x_s12 + Math.min(12, Math.max(4.0, D_m * 4.5 + 1.0));
    // Map d (0.1 to 1.5 mm) to 3D slit separation (0.4 to 2.8 units)
    const d_3D = Math.min(2.8, Math.max(0.4, (d || 0.4) * 2.2));
    const s1_pos = new THREE.Vector3(x_s12, 0.5 + d_3D / 2, 0);
    const s2_pos = new THREE.Vector3(x_s12, 0.5 - d_3D / 2, 0);
    const s0_pos = new THREE.Vector3(x_s0, 0.5, 0);

    // Map screen Y coordinate (beta scale in 3D: 1 beta_mm corresponds to visual units)
    const beta_3D = Math.min(1.8, Math.max(0.35, (beta_mm / 2.0) * 0.9));
    const y_3D_probe = 0.5 + (probeY_mm / beta_mm) * beta_3D;
    const pointP_pos = new THREE.Vector3(screenX - 0.16, y_3D_probe, 0);

    // 1. Update Laser Light Color & Collimated Beam
    const lens = this.objectsGroup.getObjectByName('laser-lens-glow') as THREE.Mesh;
    if (lens) {
      (lens.material as THREE.MeshBasicMaterial).color.copy(spectral.threeColor);
    }
    const laserBeam = this.objectsGroup.getObjectByName('laser-collimated-beam') as THREE.Mesh;
    if (laserBeam) {
      (laserBeam.material as THREE.MeshBasicMaterial).color.copy(spectral.threeColor);
    }

    // 2. Update Primary Slit Aperture Glow
    const s0Glow = this.objectsGroup.getObjectByName('s0-aperture-glow') as THREE.Mesh;
    if (s0Glow) {
      (s0Glow.material as THREE.MeshBasicMaterial).color.copy(spectral.threeColor);
    }

    // 3. Update Slit S1 & S2 positions according to d parameter
    const s1Mesh = this.objectsGroup.getObjectByName('s1-slit-mesh') as THREE.Mesh;
    if (s1Mesh) {
      s1Mesh.position.set(0.08, d_3D / 2, 0);
      (s1Mesh.material as THREE.MeshBasicMaterial).color.copy(spectral.threeColor);
    }
    const s2Mesh = this.objectsGroup.getObjectByName('s2-slit-mesh') as THREE.Mesh;
    if (s2Mesh) {
      s2Mesh.position.set(0.08, -d_3D / 2, 0);
      (s2Mesh.material as THREE.MeshBasicMaterial).color.copy(spectral.threeColor);
    }

    // 4. Update Screen Position according to D parameter
    const screenGroup = this.objectsGroup.getObjectByName('ydse-screen-group') as THREE.Group;
    if (screenGroup) {
      screenGroup.position.x = screenX;
    }
    const saddleScreen = this.objectsGroup.getObjectByName('saddle-screen');
    if (saddleScreen) {
      saddleScreen.position.x = screenX;
    }

    // 5. Render Expanding Primary Wavefronts via Reusable Pooled Unit Ring Arcs (Zero GC churn)
    const primaryWaveGroup = this.objectsGroup.getObjectByName('ydse-primary-waves') as THREE.Group;
    if (primaryWaveGroup) {
      const primaryDist = x_s12 - x_s0; // = 5.0
      const waveSpeed = 2.4;
      const waveSpacing = 0.75;
      const numPrimaryArcs = 7;
      const animOffsetPrimary = (ctx.simTime * waveSpeed) % waveSpacing;

      if (!primaryWaveGroup.userData.initialized) {
        const arcAngle = Math.PI * 0.42;
        const unitArcGeo = new THREE.RingGeometry(0.975, 1.025, 32, 1, -arcAngle / 2, arcAngle);
        primaryWaveGroup.userData.sharedGeo = unitArcGeo;
        for (let i = 0; i < numPrimaryArcs; i++) {
          const arcMat = new THREE.MeshBasicMaterial({
            color: spectral.threeColor,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide,
          });
          const arcMesh = new THREE.Mesh(unitArcGeo, arcMat);
          arcMesh.position.set(s0_pos.x, s0_pos.y, 0);
          primaryWaveGroup.add(arcMesh);
        }
        primaryWaveGroup.userData.initialized = true;
      }

      for (let i = 0; i < numPrimaryArcs; i++) {
        const arcMesh = primaryWaveGroup.children[i] as THREE.Mesh;
        if (!arcMesh) continue;
        const radius = i * waveSpacing + animOffsetPrimary;
        if (radius > 0.2 && radius < primaryDist + 0.4) {
          arcMesh.visible = true;
          arcMesh.scale.set(radius, radius, 1);
          const mat = arcMesh.material as THREE.MeshBasicMaterial;
          mat.color.copy(spectral.threeColor);
          mat.opacity = Math.max(0.12, 0.75 * (1 - radius / (primaryDist + 0.8)));
        } else {
          arcMesh.visible = false;
        }
      }
    }

    // 6. Render Realistic Interference Pattern Shader
    const secondaryWaveGroup = this.objectsGroup.getObjectByName('ydse-secondary-waves') as THREE.Group;
    if (secondaryWaveGroup) {
      const propagationDistance = screenX - x_s12;
      let plane = secondaryWaveGroup.getObjectByName('ydse-interference-plane') as THREE.Mesh;
      
      if (!plane) {
        // Initialize once
        const planeGeo = new THREE.PlaneGeometry(1, 8.0);
        const shaderMat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(spectral.threeColor) },
            uS1: { value: new THREE.Vector2(0.0, s1_pos.y) },
            uS2: { value: new THREE.Vector2(0.0, s2_pos.y) },
            uK: { value: 20.0 },
            uWaveSpeed: { value: 15.0 },
            uPropDist: { value: propagationDistance }
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec2 vWorldPos;
            uniform float uPropDist;
            void main() {
              vUv = uv;
              vWorldPos = vec2(uv.x * uPropDist, uv.y * 8.0 - 4.0 + 0.5);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            uniform vec2 uS1;
            uniform vec2 uS2;
            uniform float uK;
            uniform float uWaveSpeed;
            uniform float uPropDist;
            varying vec2 vUv;
            varying vec2 vWorldPos;

            void main() {
              float d1 = distance(vWorldPos, uS1);
              float d2 = distance(vWorldPos, uS2);
              
              float phase1 = uK * d1 - uWaveSpeed * uTime;
              float phase2 = uK * d2 - uWaveSpeed * uTime;
              
              float amp1 = cos(phase1) / (sqrt(d1) + 0.1);
              float amp2 = cos(phase2) / (sqrt(d2) + 0.1);
              
              float A = amp1 + amp2;
              float I = A * A * 0.25;
              
              float fadeX = smoothstep(0.0, 0.5, vWorldPos.x) * smoothstep(uPropDist, uPropDist - 0.5, vWorldPos.x);
              float cone = smoothstep(3.5, 0.0, abs(vWorldPos.y - 0.5) - vWorldPos.x * 0.2);

              gl_FragColor = vec4(uColor, I * fadeX * cone * 0.8);
            }
          `,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        plane = new THREE.Mesh(planeGeo, shaderMat);
        plane.name = 'ydse-interference-plane';
        secondaryWaveGroup.add(plane);
      }

      // Update uniforms and scale every frame instead of recompiling
      plane.scale.set(propagationDistance, 1, 1);
      plane.position.set(x_s12 + propagationDistance / 2, 0.5, 0);
      
      const mat = plane.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = ctx.simTime * 2.0;
      mat.uniforms.uColor.value.copy(spectral.threeColor);
      mat.uniforms.uS1.value.set(0.0, s1_pos.y);
      mat.uniforms.uS2.value.set(0.0, s2_pos.y);
      mat.uniforms.uPropDist.value = propagationDistance;
      // Adjust K based on wavelength to show correct interference spacing visually!
      // beta = lambda * D / d. Visual spacing is determined by uK. 
      // Higher uK = more fringes.
      mat.uniforms.uK.value = Math.max(10.0, Math.min(60.0, (d_3D / 1.0) * 20.0));
    }

    // 7. Render Constructive Interference Antinodes (Maxima) & Destructive Nodes (Minima) Loci (Pooled Buffers)
    const antinodalGroup = this.objectsGroup.getObjectByName('ydse-antinodal-lines') as THREE.Group;
    if (antinodalGroup) {
      const maximaOrders = [-3, -2, -1, 1, 2, 3];
      const minimaOrders = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
      if (!antinodalGroup.userData.initialized) {
        const centralGeo = new THREE.BufferGeometry();
        centralGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
        const centralMat = new THREE.LineBasicMaterial({ color: spectral.threeColor, transparent: true, opacity: 0.4 });
        const centralLine = new THREE.Line(centralGeo, centralMat);
        centralLine.name = 'ydse-central-maxima-line';
        antinodalGroup.add(centralLine);

        const maxMat = new THREE.LineDashedMaterial({ color: spectral.threeColor, dashSize: 0.35, gapSize: 0.2, transparent: true, opacity: 0.25 });
        maximaOrders.forEach((n) => {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
          const l = new THREE.Line(geo, maxMat);
          l.name = `ydse-max-${n}`;
          antinodalGroup.add(l);
        });

        const minMat = new THREE.LineDashedMaterial({ color: 0xef4444, dashSize: 0.2, gapSize: 0.3, transparent: true, opacity: 0.15 });
        minimaOrders.forEach((m) => {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
          const l = new THREE.Line(geo, minMat);
          l.name = `ydse-min-${m}`;
          antinodalGroup.add(l);
        });
        antinodalGroup.userData.sharedLineMat = maxMat;
        antinodalGroup.userData.sharedMat = minMat;
        antinodalGroup.userData.initialized = true;
      }

      const updateSeg = (line: THREE.Line | undefined, yEnd: number, recomputeDash: boolean) => {
        if (!line) return;
        const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        arr[0] = x_s12; arr[1] = 0.5; arr[2] = 0;
        arr[3] = screenX - 0.16; arr[4] = yEnd; arr[5] = 0;
        attr.needsUpdate = true;
        if (recomputeDash) line.computeLineDistances();
        line.geometry.computeBoundingSphere();
      };

      const centralLine = antinodalGroup.getObjectByName('ydse-central-maxima-line') as THREE.Line;
      if (centralLine) {
        (centralLine.material as THREE.LineBasicMaterial).color.copy(spectral.threeColor);
        updateSeg(centralLine, 0.5, false);
      }
      if (antinodalGroup.userData.sharedLineMat) {
        (antinodalGroup.userData.sharedLineMat as THREE.LineDashedMaterial).color.copy(spectral.threeColor);
      }
      maximaOrders.forEach((n) => {
        updateSeg(antinodalGroup.getObjectByName(`ydse-max-${n}`) as THREE.Line, 0.5 + n * beta_3D, true);
      });
      minimaOrders.forEach((m) => {
        updateSeg(antinodalGroup.getObjectByName(`ydse-min-${m}`) as THREE.Line, 0.5 + m * beta_3D, true);
      });
    }

    // 8. Optical Ray Tracing from S1 and S2 to Point P & Perpendicular Path Difference Segment S1-N (Pooled)
    const rayGroup = this.objectsGroup.getObjectByName('ydse-ray-optics') as THREE.Group;
    if (rayGroup) {
      if (!rayGroup.userData.initialized) {
        const makeSeg = (name: string, mat: THREE.Material) => {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
          const line = new THREE.Line(geo, mat);
          line.name = name;
          rayGroup.add(line);
          return line;
        };
        const rayMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2.5 });
        makeSeg('ydse-ray-1', rayMat);
        makeSeg('ydse-ray-2', rayMat);
        makeSeg('ydse-perp-line', new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.15, gapSize: 0.1, linewidth: 2 }));
        makeSeg('ydse-diff-line', new THREE.LineBasicMaterial({ color: 0xa855f7, linewidth: 4 }));
        const nBead = new THREE.Mesh(
          new THREE.SphereGeometry(0.1, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xa855f7 })
        );
        nBead.name = 'ydse-n-bead';
        rayGroup.add(nBead);
        rayGroup.userData.initialized = true;
      }

      const vRay2 = new THREE.Vector3().subVectors(pointP_pos, s2_pos);
      const unitRay2 = vRay2.lengthSq() > 1e-8 ? vRay2.clone().normalize() : new THREE.Vector3(1, 0, 0);
      const vS1S2 = new THREE.Vector3().subVectors(s1_pos, s2_pos);
      const proj = vS1S2.dot(unitRay2);
      const ptN = s2_pos.clone().add(unitRay2.clone().multiplyScalar(proj));

      const setRaySeg = (name: string, a: THREE.Vector3, b: THREE.Vector3, dashed = false) => {
        const l = rayGroup.getObjectByName(name) as THREE.Line;
        if (!l) return;
        const attr = l.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        arr[0] = a.x; arr[1] = a.y; arr[2] = a.z;
        arr[3] = b.x; arr[4] = b.y; arr[5] = b.z;
        attr.needsUpdate = true;
        if (dashed) l.computeLineDistances();
        l.geometry.computeBoundingSphere();
      };

      setRaySeg('ydse-ray-1', s1_pos, pointP_pos);
      setRaySeg('ydse-ray-2', s2_pos, pointP_pos);
      setRaySeg('ydse-perp-line', s1_pos, ptN, true);
      setRaySeg('ydse-diff-line', s2_pos, ptN);

      const nBead = rayGroup.getObjectByName('ydse-n-bead');
      if (nBead) nBead.position.copy(ptN);
    }

    // 9. Update Point P Probe Cursor Bead
    const probeBead = this.objectsGroup.getObjectByName('ydse-probe-bead') as THREE.Mesh;
    if (probeBead) {
      probeBead.position.copy(pointP_pos);
      (probeBead.material as THREE.MeshBasicMaterial).color.copy(spectral.threeColor);
    }

    // 10. Procedural High-Fidelity Canvas Texture for Screen Interference Pattern I(y) (Cached when params unchanged!)
    const screenCacheKey = `${wavelength}_${d}_${D}_${probeY_mm.toFixed(2)}`;
    if (this.ydseScreenCanvas && this.ydseScreenTexture && this.ydseScreenCacheKey !== screenCacheKey) {
      this.ydseScreenCacheKey = screenCacheKey;
      const cv = this.ydseScreenCanvas;
      const ctx2d = cv.getContext('2d');
      if (ctx2d) {
        ctx2d.fillStyle = '#060810';
        ctx2d.fillRect(0, 0, cv.width, cv.height);

        const centerY = cv.height / 2;
        const pixelsPerBeta = (beta_3D / 7.8) * cv.height;

        try {
          if (typeof ctx2d.createImageData === 'function') {
            const imgData = ctx2d.createImageData(cv.width, cv.height);
            const data = imgData.data;

            for (let py = 0; py < cv.height; py++) {
              const dy = py - centerY;
              const phase = (Math.PI * dy) / Math.max(1, pixelsPerBeta);
              const intensity = Math.pow(Math.cos(phase), 2);

              for (let px = 0; px < cv.width; px++) {
                const dx = px - cv.width / 2;
                const hFactor = Math.exp(-(dx * dx) / (2 * 110 * 110));
                const netVal = intensity * hFactor;

                const idx = (py * cv.width + px) * 4;
                data[idx] = Math.round(spectral.r * netVal);
                data[idx + 1] = Math.round(spectral.g * netVal);
                data[idx + 2] = Math.round(spectral.b * netVal);
                data[idx + 3] = 255;
              }
            }
            ctx2d.putImageData(imgData, 0, 0);
          }
        } catch {
          // Gracefully continue if offscreen pixel arrays restricted
        }

        ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx2d.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx2d.font = 'bold 16px system-ui, -apple-system, sans-serif';
        ctx2d.lineWidth = 2;

        ctx2d.strokeStyle = 'rgba(6, 182, 212, 0.8)';
        ctx2d.beginPath();
        ctx2d.moveTo(cv.width - 70, centerY);
        ctx2d.lineTo(cv.width - 10, centerY);
        ctx2d.stroke();
        ctx2d.fillText('y=0 (O)', cv.width - 120, centerY + 5);

        [-3, -2, -1, 1, 2, 3].forEach((n) => {
          const tickY = centerY + n * pixelsPerBeta;
          if (tickY >= 15 && tickY <= cv.height - 15) {
            ctx2d.beginPath();
            ctx2d.moveTo(cv.width - 50, tickY);
            ctx2d.lineTo(cv.width - 10, tickY);
            ctx2d.stroke();
            ctx2d.fillText(`${n > 0 ? '+' : ''}${n}β`, cv.width - 95, tickY + 5);
          }
        });

        [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].forEach((m) => {
          const tickY = centerY + m * pixelsPerBeta;
          if (tickY >= 15 && tickY <= cv.height - 15) {
            ctx2d.strokeStyle = 'rgba(239, 68, 68, 0.6)';
            ctx2d.beginPath();
            ctx2d.moveTo(cv.width - 35, tickY);
            ctx2d.lineTo(cv.width - 10, tickY);
            ctx2d.stroke();
          }
        });

        const pPixelY = centerY - (probeY_mm / beta_mm) * pixelsPerBeta;
        if (pPixelY >= 0 && pPixelY <= cv.height) {
          ctx2d.strokeStyle = '#f59e0b';
          ctx2d.lineWidth = 3;
          ctx2d.beginPath();
          ctx2d.moveTo(20, pPixelY);
          ctx2d.lineTo(cv.width - 140, pPixelY);
          ctx2d.stroke();

          ctx2d.fillStyle = '#f59e0b';
          ctx2d.beginPath();
          ctx2d.arc(cv.width / 2, pPixelY, 6, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.fillText(`P (y=${probeY_mm.toFixed(2)}mm)`, 25, pPixelY - 8);
        }

        this.ydseScreenTexture.needsUpdate = true;
      }
    }

    // 11. Render 3D Floating Intensity Profile Curve I(y) (Pooled Buffers)
    const curveGroup = this.objectsGroup.getObjectByName('ydse-intensity-curve') as THREE.Group;
    if (curveGroup) {
      const zBase = -3.8;
      const numPts = 120;
      const yRange = 3.6;

      if (!curveGroup.userData.initialized) {
        const cGeo = new THREE.BufferGeometry();
        cGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((numPts + 1) * 3), 3));
        const cLine = new THREE.Line(cGeo, new THREE.LineBasicMaterial({ color: spectral.threeColor, linewidth: 3 }));
        cLine.name = 'ydse-intensity-line';
        curveGroup.add(cLine);

        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
        const bLine = new THREE.Line(bGeo, new THREE.LineBasicMaterial({ color: 0x475569 }));
        bLine.name = 'ydse-intensity-base';
        curveGroup.add(bLine);
        curveGroup.userData.initialized = true;
      }

      const cLine = curveGroup.getObjectByName('ydse-intensity-line') as THREE.Line;
      if (cLine) {
        (cLine.material as THREE.LineBasicMaterial).color.copy(spectral.threeColor);
        const attr = cLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i <= numPts; i++) {
          const yVal = -yRange + (i / numPts) * (2 * yRange);
          const phase = (Math.PI * yVal) / beta_3D;
          const I_norm = Math.pow(Math.cos(phase), 2);
          const zOffset = zBase - I_norm * 2.2;
          arr[i * 3] = screenX - 0.16;
          arr[i * 3 + 1] = 0.5 + yVal;
          arr[i * 3 + 2] = zOffset;
        }
        attr.needsUpdate = true;
        cLine.geometry.computeBoundingSphere();
      }

      const bLine = curveGroup.getObjectByName('ydse-intensity-base') as THREE.Line;
      if (bLine) {
        const attr = bLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        arr[0] = screenX - 0.16; arr[1] = 0.5 - yRange; arr[2] = zBase;
        arr[3] = screenX - 0.16; arr[4] = 0.5 + yRange; arr[5] = zBase;
        attr.needsUpdate = true;
        bLine.geometry.computeBoundingSphere();
      }
    }

    // 12. Update High-Contrast 3D Floating Billboards & Labels
    const pathDiff_m = (probeY_m * d_m) / D_m;
    const pathDiff_nm = pathDiff_m * 1e9;
    const inLambda = pathDiff_nm / wavelength;
    const roundedN = Math.round(inLambda);
    const isBright = Math.abs(inLambda - roundedN) < 0.08;
    const isDark = Math.abs(Math.abs(inLambda) - (Math.floor(Math.abs(inLambda)) + 0.5)) < 0.08;
    let pStatus = 'Intermediate';
    if (isBright) pStatus = `Bright Maxima (n=${roundedN})`;
    else if (isDark) pStatus = `Dark Minima`;

    this.updateArrowLabel(
      'ydse-s0',
      'Primary Source S₀',
      spectral.hex,
      new THREE.Vector3(x_s0, 3.2, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'ydse-s12',
      `Slits S₁, S₂ (d = ${d.toFixed(2)} mm)`,
      '#38bdf8',
      new THREE.Vector3(x_s12, 3.6, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'ydse-fringe',
      `Fringe Width β = ${beta_mm.toFixed(2)} mm`,
      '#4ade80',
      new THREE.Vector3(screenX, 4.8, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'ydse-central',
      'Central Maxima (0th Order, Δx = 0)',
      spectral.hex,
      new THREE.Vector3(screenX, 0.5, 3.8),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'ydse-probe',
      `P(y=${probeY_mm.toFixed(2)}mm): Δx=${pathDiff_nm.toFixed(0)}nm (${inLambda.toFixed(2)}λ) • ${pStatus}`,
      '#f59e0b',
      new THREE.Vector3(pointP_pos.x, pointP_pos.y + 0.6, pointP_pos.z),
      ctx.showLabels
    );
  }

  // ==========================================
  // 7. VERNIER CALIPER (ACCURATE 3D MODEL)
  // ==========================================
  private setupVernier(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const vsdCount = ctx.params.vsdCount || 10;
    const scaleFactor = 0.25;

    // Materials
    const beamMetalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x94a3b8 : 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.25,
    });
    const jawMetalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x64748b : 0x94a3b8,
      metalness: 0.9,
      roughness: 0.2,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.1,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.8,
      roughness: 0.25,
    });

    // 1. Main Beam Scale Texture
    const mainCanvas = document.createElement('canvas');
    mainCanvas.width = 2048;
    mainCanvas.height = 256;
    const mctx = mainCanvas.getContext('2d');
    if (mctx) {
      mctx.fillStyle = isDark ? '#1e293b' : '#f1f5f9';
      mctx.fillRect(0, 0, 2048, 256);
      
      // Top satin border
      mctx.fillStyle = isDark ? '#334155' : '#e2e8f0';
      mctx.fillRect(0, 0, 2048, 20);

      // Engraved Metric Graduations (0 to 80 mm)
      mctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      mctx.strokeStyle = isDark ? '#f8fafc' : '#0f172a';
      mctx.lineWidth = 3;
      mctx.font = 'bold 36px monospace';
      mctx.textAlign = 'center';

      const pxPerMm = 2048 / 80;
      for (let mm = 0; mm <= 75; mm++) {
        const x = mm * pxPerMm;
        let tickHeight = 40;
        if (mm % 10 === 0) {
          tickHeight = 90;
          mctx.fillText(`${mm / 10}`, x, 256 - tickHeight - 20);
        } else if (mm % 5 === 0) {
          tickHeight = 65;
        }

        mctx.beginPath();
        mctx.moveTo(x, 256);
        mctx.lineTo(x, 256 - tickHeight);
        mctx.stroke();
      }

      // Title branding
      mctx.font = 'bold 24px sans-serif';
      mctx.textAlign = 'left';
      mctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
      mctx.fillText('STAINLESS HARDENED • 0.1mm / 0.05mm', 400, 50);
    }
    const mainScaleTex = new THREE.CanvasTexture(mainCanvas);

    // 1. Main Beam Mesh
    const beamGeo = new THREE.BoxGeometry(22, 2.2, 0.35);
    const beamMat = new THREE.MeshStandardMaterial({
      map: mainScaleTex,
      metalness: 0.75,
      roughness: 0.3,
    });
    const mainBeam = new THREE.Mesh(beamGeo, beamMat);
    mainBeam.position.set(5.0, 0.5, 0);
    this.objectsGroup.add(mainBeam);

    // Rear Depth Guide Rail Slot
    const slotGeo = new THREE.BoxGeometry(21.5, 0.3, 0.1);
    const slotMesh = new THREE.Mesh(slotGeo, new THREE.MeshBasicMaterial({ color: isDark ? 0x0f172a : 0x64748b }));
    slotMesh.position.set(5.0, 0.5, -0.16);
    this.objectsGroup.add(slotMesh);

    // 2. Fixed Lower External Jaw (Anvil at X = -6.0)
    const fixedLowerShape = new THREE.Shape();
    fixedLowerShape.moveTo(-6.0, 1.6);
    fixedLowerShape.lineTo(-6.0, -4.5); // flat anvil measuring face
    fixedLowerShape.lineTo(-6.8, -4.5); // tip
    fixedLowerShape.lineTo(-7.8, -1.0); // curved ergonomic outer profile
    fixedLowerShape.lineTo(-7.8, 1.6);
    fixedLowerShape.closePath();

    const fixedLowerGeo = new THREE.ExtrudeGeometry(fixedLowerShape, {
      depth: 0.38,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    const fixedLowerJaw = new THREE.Mesh(fixedLowerGeo, jawMetalMat);
    fixedLowerJaw.position.set(0, 0, -0.19);
    this.objectsGroup.add(fixedLowerJaw);

    // 3. Fixed Upper Internal Horn (Nib at X = -6.0)
    const fixedUpperShape = new THREE.Shape();
    fixedUpperShape.moveTo(-6.0, 1.6);
    fixedUpperShape.lineTo(-6.0, 3.8); // measuring face
    fixedUpperShape.lineTo(-6.6, 3.8);
    fixedUpperShape.lineTo(-7.6, 1.6);
    fixedUpperShape.closePath();

    const fixedUpperGeo = new THREE.ExtrudeGeometry(fixedUpperShape, {
      depth: 0.38,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    const fixedUpperJaw = new THREE.Mesh(fixedUpperGeo, jawMetalMat);
    fixedUpperJaw.position.set(0, 0, -0.19);
    this.objectsGroup.add(fixedUpperJaw);

    // 4. Sliding Vernier Assembly
    const slidingGroup = new THREE.Group();
    slidingGroup.name = 'vernier-slider';

    // Vernier Scale Texture
    const vernierCanvas = document.createElement('canvas');
    vernierCanvas.width = 512;
    vernierCanvas.height = 128;
    const vctx = vernierCanvas.getContext('2d');
    if (vctx) {
      vctx.fillStyle = isDark ? '#0f172a' : '#e2e8f0';
      vctx.fillRect(0, 0, 512, 128);

      vctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
      vctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
      vctx.lineWidth = 3;
      vctx.font = 'bold 22px monospace';
      vctx.textAlign = 'center';

      const n = vsdCount;
      const totalWidthPx = 450; // maps to (n - 1) mm
      const stepPx = totalWidthPx / n;

      for (let i = 0; i <= n; i++) {
        const x = 30 + i * stepPx;
        const tickH = i === 0 || i === n || i === n / 2 ? 45 : 30;
        vctx.beginPath();
        vctx.moveTo(x, 0);
        vctx.lineTo(x, tickH);
        vctx.stroke();

        if (i === 0) vctx.fillText('0', x, tickH + 25);
        else if (i === n) vctx.fillText(`${n}`, x, tickH + 25);
        else if (i === n / 2) vctx.fillText(`${n / 2}`, x, tickH + 25);
      }
    }
    const vernierTex = new THREE.CanvasTexture(vernierCanvas);

    // Movable slider body with window cutout
    const sliderBodyGeo = new THREE.BoxGeometry(5.2, 2.5, 0.55);
    const sliderBodyMat = new THREE.MeshStandardMaterial({
      map: vernierTex,
      metalness: 0.8,
      roughness: 0.25,
    });
    const sliderBody = new THREE.Mesh(sliderBodyGeo, sliderBodyMat);
    sliderBody.position.set(2.5, 0.5, 0);
    slidingGroup.add(sliderBody);

    // Movable Lower External Jaw (Left face touches object at relative X = 0)
    const movLowerShape = new THREE.Shape();
    movLowerShape.moveTo(0, 1.6);
    movLowerShape.lineTo(0, -4.5); // flat measuring face
    movLowerShape.lineTo(0.8, -4.5);
    movLowerShape.lineTo(1.8, -1.0);
    movLowerShape.lineTo(1.8, 1.6);
    movLowerShape.closePath();

    const movLowerGeo = new THREE.ExtrudeGeometry(movLowerShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    const movLowerJaw = new THREE.Mesh(movLowerGeo, jawMetalMat);
    movLowerJaw.position.set(0, 0, -0.21);
    slidingGroup.add(movLowerJaw);

    // Movable Upper Internal Horn (Measuring face at relative X = 0)
    const movUpperShape = new THREE.Shape();
    movUpperShape.moveTo(0, 1.6);
    movUpperShape.lineTo(0, 3.8);
    movUpperShape.lineTo(0.6, 3.8);
    movUpperShape.lineTo(1.6, 1.6);
    movUpperShape.closePath();

    const movUpperGeo = new THREE.ExtrudeGeometry(movUpperShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    const movUpperJaw = new THREE.Mesh(movUpperGeo, jawMetalMat);
    movUpperJaw.position.set(0, 0, -0.21);
    slidingGroup.add(movUpperJaw);

    // Top Locking Thumbscrew + Brass Threaded Collar
    const screwCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 24), jawMetalMat);
    screwCollar.position.set(3.2, 1.72, 0);
    slidingGroup.add(screwCollar);

    const screwKnobGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.55, 24);
    const screwKnob = new THREE.Mesh(screwKnobGeo, brassMat);
    screwKnob.position.set(3.2, 2.02, 0);
    slidingGroup.add(screwKnob);

    // Bottom Ergonomic Thumb Rest with grooved ridges
    const thumbRestGeo = new THREE.BoxGeometry(1.4, 0.5, 0.58);
    const thumbRest = new THREE.Mesh(thumbRestGeo, jawMetalMat);
    thumbRest.position.set(3.6, -0.9, 0);
    slidingGroup.add(thumbRest);

    // Brass Gib Strip along top beam guide edge
    const gibStrip = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.12, 0.58), brassMat);
    gibStrip.position.set(2.5, 1.62, 0);
    slidingGroup.add(gibStrip);

    // Live Coincidence Highlight Indicator Line
    const coincLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -0.6, 0.3),
      new THREE.Vector3(0, 1.6, 0.3),
    ]);
    const coincLineMat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      linewidth: 3,
    });
    const coincLine = new THREE.Line(coincLineGeo, coincLineMat);
    coincLine.name = 'vernier-coinc-line';
    slidingGroup.add(coincLine);

    this.objectsGroup.add(slidingGroup);

    // 5. Depth Gauge Blade extending rigidly from Slider through Tail Slot (center-anchored so left end never escapes slider)
    const depthRodGeo = new THREE.BoxGeometry(22.0, 0.2, 0.08);
    const depthRod = new THREE.Mesh(depthRodGeo, chromeMat);
    depthRod.name = 'vernier-depth-rod';
    depthRod.position.set(16.0 - 11.0, 0.5, -0.16);
    this.objectsGroup.add(depthRod);

    // 6. Measured Object (Unit-length Cylinder scaled to exact jaw gap width so ends sit flush!)
    const objGeo = new THREE.CylinderGeometry(1, 1, 1.0, 36);
    const objMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.75,
      roughness: 0.2,
    });
    const cylinder = new THREE.Mesh(objGeo, objMat);
    cylinder.name = 'measured-object';
    cylinder.rotation.z = Math.PI / 2;
    cylinder.position.set(-6.0, -2.5, 0);
    this.objectsGroup.add(cylinder);

    // 7. Visual Error Margin & Tolerance Band 3D Representation
    const errorGroup = new THREE.Group();
    errorGroup.name = 'vernier-error-margin-group';

    // (a) Translucent Holographic Error Volume Envelope (unit-length cylinder)
    const envelopeGeo = new THREE.CylinderGeometry(1.15, 1.15, 1.0, 36);
    const envelopeMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xdb2777,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.2,
      depthWrite: false,
    });
    this.physicsMiddleware.applyDepthBias(envelopeMat, -2.0, -4.0);
    const errorEnvelope = new THREE.Mesh(envelopeGeo, envelopeMat);
    errorEnvelope.name = 'vernier-error-envelope';
    errorEnvelope.rotation.z = Math.PI / 2;
    errorGroup.add(errorEnvelope);

    // (b) 3D Tolerance Bracket & Limits
    const bracketMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, linewidth: 2 });
    const bracketGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -4.2, 0.4),
      new THREE.Vector3(1, -4.2, 0.4),
    ]);
    const bracketLine = new THREE.Line(bracketGeo, bracketMat);
    bracketLine.name = 'vernier-bracket-axis';
    errorGroup.add(bracketLine);

    const minTickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -4.45, 0.4),
      new THREE.Vector3(0, -3.95, 0.4),
    ]);
    const minTick = new THREE.Line(minTickGeo, new THREE.LineBasicMaterial({ color: 0x06b6d4, linewidth: 3 }));
    minTick.name = 'vernier-bracket-min';
    errorGroup.add(minTick);

    const maxTickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -4.45, 0.4),
      new THREE.Vector3(0, -3.95, 0.4),
    ]);
    const maxTick = new THREE.Line(maxTickGeo, new THREE.LineBasicMaterial({ color: 0x06b6d4, linewidth: 3 }));
    maxTick.name = 'vernier-bracket-max';
    errorGroup.add(maxTick);

    const nomTickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -4.35, 0.4),
      new THREE.Vector3(0, -4.05, 0.4),
    ]);
    const nomTick = new THREE.Line(nomTickGeo, new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 }));
    nomTick.name = 'vernier-bracket-nom';
    errorGroup.add(nomTick);

    // (c) Repeated Measurement Sample Trial Points in 3D
    const sampleDotsGroup = new THREE.Group();
    sampleDotsGroup.name = 'vernier-sample-dots';
    const dotGeo = new THREE.SphereGeometry(0.07, 16, 16);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    for (let i = 0; i < 10; i++) {
      const dotMesh = new THREE.Mesh(dotGeo, dotMat);
      dotMesh.name = `vernier-sample-dot-${i}`;
      sampleDotsGroup.add(dotMesh);
    }
    errorGroup.add(sampleDotsGroup);

    this.objectsGroup.add(errorGroup);
  }

  private updateVernier(ctx: SimRenderContext) {
    const {
      objectSize = 18.4,
      zeroError = 0,
      vsdCount = 10,
      uncertainty = 0.05,
      sampleTrials = 6,
    } = ctx.params;
    const scaleFactor = 0.25; // 1 mm = 0.25 3D world units
    const apparentLength = Math.max(0, objectSize + zeroError);
    const apparentDisp = apparentLength * scaleFactor;

    // 1. Move Sliding Vernier Assembly
    const slider = this.objectsGroup.getObjectByName('vernier-slider');
    if (slider) {
      slider.position.set(-6.0 + apparentDisp, 0, 0);

      // Calculate Vernier Coincidence
      const msr = Math.floor(apparentLength);
      const remainder = apparentLength - msr;
      const lc = 1.0 / vsdCount;
      const vsr = Math.min(vsdCount, Math.max(0, Math.round(remainder / lc)));

      // Position Coincidence indicator line relative to slider
      const coincLine = slider.getObjectByName('vernier-coinc-line');
      if (coincLine) {
        const vsdSpacing3D = (scaleFactor * (vsdCount - 1)) / vsdCount;
        coincLine.position.set(vsr * vsdSpacing3D, 0, 0);
        coincLine.visible = ctx.showVectors || ctx.showLabels;
      }
    }

    // 2. Adjust Specimen (Unit-length cylinder scaled by exact realWidth so ends flush with jaws at x = -6.0 and -6.0 + realWidth)
    const realWidth = Math.max(0.1, objectSize) * scaleFactor;
    const radius = Math.min(1.6, Math.max(0.55, realWidth * 0.45));
    const obj = this.objectsGroup.getObjectByName('measured-object');
    if (obj) {
      obj.scale.set(radius, realWidth, radius);
      obj.position.set(-6.0 + realWidth / 2, -2.5, 0);
      obj.visible = objectSize > 0.05;
    }

    // 3. Extend Depth Gauge Rod rigidly with Sliding Assembly
    const depthRod = this.objectsGroup.getObjectByName('vernier-depth-rod');
    if (depthRod) {
      // Blade attaches inside slider at X = (-6.0 + apparentDisp + 4.5), spans 22 units rightward so tip protrudes proportionally from tail X = 16.0
      depthRod.position.set(-6.0 + apparentDisp + 4.5 + 11.0, 0.5, -0.16);
    }

    // 4. Update 3D Visual Error Margin & Tolerance Band Representation
    const errorGroup = this.objectsGroup.getObjectByName('vernier-error-margin-group');
    if (errorGroup) {
      const deltaX = Math.max(0.005, uncertainty);
      const deltaXScaled = deltaX * scaleFactor;
      const minX = -6.0 + Math.max(0, objectSize - deltaX) * scaleFactor;
      const maxX = -6.0 + (objectSize + deltaX) * scaleFactor;
      const nomX = -6.0 + realWidth;
      const errorSpan = Math.max(0.02, maxX - minX);

      // (a) Holographic Error Volume Envelope
      const envelope = errorGroup.getObjectByName('vernier-error-envelope') as THREE.Mesh;
      if (envelope) {
        envelope.position.set((minX + maxX) / 2, -2.5, 0);
        envelope.scale.set(radius * 1.12, errorSpan, radius * 1.12);
        envelope.visible = true;
      }

      // (b) 3D Tolerance Bracket & Limits (In-place BufferAttribute mutation)
      const setLineX = (lineName: string, x1: number, x2: number) => {
        const l = errorGroup.getObjectByName(lineName) as THREE.Line;
        if (!l) return;
        const attr = l.geometry.getAttribute('position') as THREE.BufferAttribute;
        if (!attr) return;
        const arr = attr.array as Float32Array;
        arr[0] = x1;
        arr[3] = x2;
        attr.needsUpdate = true;
        l.geometry.computeBoundingSphere();
      };
      setLineX('vernier-bracket-axis', minX, maxX);
      setLineX('vernier-bracket-min', minX, minX);
      setLineX('vernier-bracket-max', maxX, maxX);
      setLineX('vernier-bracket-nom', nomX, nomX);

      // (c) Repeated Measurement Sample Scatter in 3D
      const sampleGroup = errorGroup.getObjectByName('vernier-sample-dots');
      if (sampleGroup) {
        const nTrials = Math.min(10, Math.max(1, Math.round(sampleTrials)));
        for (let i = 0; i < 10; i++) {
          const dot = sampleGroup.getObjectByName(`vernier-sample-dot-${i}`);
          if (dot) {
            if (i < nTrials) {
              // Deterministic quasi-Gaussian distribution around nominal
              const u1 = ((i * 37 + 17) % 100) / 100;
              const u2 = ((i * 59 + 29) % 100) / 100;
              const normalZ = Math.cos(2 * Math.PI * u1) * Math.sqrt(-2 * Math.log(Math.max(0.05, u2))) * 0.42;
              const clampedZ = Math.max(-1, Math.min(1, normalZ));
              const dotX = nomX + clampedZ * deltaXScaled;
              const dotAngle = (i * 2.399);
              const dotRad = (radius * 0.75) * (0.4 + 0.6 * ((i * 23) % 10) / 10);
              const dotY = -2.5 + Math.sin(dotAngle) * dotRad;
              const dotZ = Math.cos(dotAngle) * dotRad;

              dot.position.set(dotX, dotY, dotZ);
              dot.visible = true;
            } else {
              dot.visible = false;
            }
          }
        }
      }

      // (d) Dynamic 3D Floating Precision & Tolerance Label
      const relErrorPct = ((deltaX / Math.max(0.1, objectSize)) * 100);
      const labelText = `D = (${objectSize.toFixed(2)} ± ${deltaX.toFixed(2)}) mm  [${(objectSize - deltaX).toFixed(2)} ↔ ${(objectSize + deltaX).toFixed(2)} mm] • ±${relErrorPct.toFixed(2)}%`;
      const labelColor = relErrorPct < 0.3 ? '#10b981' : relErrorPct < 1.0 ? '#38bdf8' : '#ec4899';
      this.updateArrowLabel(
        'vernier-error-label',
        labelText,
        labelColor,
        new THREE.Vector3(-6.0 + realWidth / 2, -0.9, 0.4),
        ctx.showLabels
      );
    }
  }

  // ==========================================
  // 8. BOHR ATOM
  // ==========================================
  // ==========================================
  // 8. BOHR ATOM & QUANTUM SPECTRAL TRANSITIONS
  // ==========================================
  private setupBohrAtom(ctx: SimRenderContext) {
    const atomGroup = new THREE.Group();
    atomGroup.name = 'bohr-atom-group';

    // 1. Multi-Nucleon Cluster (Protons & Neutrons with Quantum Oscillation)
    const nucleusCluster = new THREE.Group();
    nucleusCluster.name = 'bohr-nucleus-cluster';

    const protonMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const neutronMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.5,
      roughness: 0.4,
    });

    // 7-nucleon compact cluster
    const clusterCoords = [
      [0, 0, 0],
      [0.45, 0.4, 0.2],
      [-0.45, -0.3, 0.35],
      [0.35, -0.4, -0.3],
      [-0.35, 0.4, -0.35],
      [0.1, -0.5, 0.4],
      [-0.2, 0.45, 0.3],
    ];
    clusterCoords.forEach(([cx, cy, cz], idx) => {
      const isProton = idx % 2 === 0;
      const nucleon = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 16, 16),
        isProton ? protonMat : neutronMat
      );
      nucleon.position.set(cx, cy, cz);
      nucleon.userData = { basePos: new THREE.Vector3(cx, cy, cz), phase: idx * 0.9 };
      nucleusCluster.add(nucleon);
    });

    // Nuclear Field Halo
    const haloGeo = new THREE.SphereGeometry(1.25, 24, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.15,
      wireframe: true,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    nucleusCluster.add(halo);
    atomGroup.add(nucleusCluster);

    // 2. Quantum De Broglie Matter Wave Orbitals (n = 1 to 5)
    const orbitGroup = new THREE.Group();
    orbitGroup.name = 'bohr-orbits';
    for (let n = 1; n <= 5; n++) {
      const r = (n * n * 1.6);
      const ptsCount = 128;
      const pts: THREE.Vector3[] = [];
      const waveAmp = 0.12 * Math.sqrt(n);
      for (let i = 0; i <= ptsCount; i++) {
        const phi = (i / ptsCount) * Math.PI * 2;
        // Standing wave modulation with n sinusoidal nodes
        const waveR = r + waveAmp * Math.sin(n * phi);
        pts.push(new THREE.Vector3(waveR * Math.cos(phi), 0, waveR * Math.sin(phi)));
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: n === 2 ? 0x38bdf8 : n === 3 ? 0x4ade80 : 0x64748b,
        transparent: true,
        opacity: n === 2 ? 0.75 : 0.45,
      });
      const orbitLine = new THREE.Line(orbitGeo, orbitMat);
      orbitLine.name = `bohr-shell-${n}`;
      orbitGroup.add(orbitLine);
    }
    atomGroup.add(orbitGroup);

    // 3. Orbiting Electron Wavepacket
    const electronGroup = new THREE.Group();
    electronGroup.name = 'orbiting-electron';

    const electronCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.2,
      })
    );
    electronGroup.add(electronCore);

    const electronHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 16),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        wireframe: true,
      })
    );
    electronGroup.add(electronHalo);
    atomGroup.add(electronGroup);

    // 4. Emitted Photon Wavepacket (Helical Electromagnetic Pulse)
    const photonGroup = new THREE.Group();
    photonGroup.name = 'photon-group';

    const photonCurvePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const u = (i / 40) * 3.0;
      photonCurvePts.push(new THREE.Vector3(u, Math.sin(u * 8) * 0.35, Math.cos(u * 8) * 0.35));
    }
    const photonGeo = new THREE.BufferGeometry().setFromPoints(photonCurvePts);
    const photonMat = new THREE.LineBasicMaterial({ color: 0xef4444, linewidth: 2 });
    const photonMesh = new THREE.Line(photonGeo, photonMat);
    photonMesh.name = 'photon-wavepacket';
    photonGroup.add(photonMesh);
    atomGroup.add(photonGroup);

    this.objectsGroup.add(atomGroup);
  }

  private updateBohrAtom(ctx: SimRenderContext) {
    const { n_initial = 3, n_final = 2, Z = 1 } = ctx.params;
    const safeZ = Math.max(1, Z || 1);
    const ni = Math.max(2, Math.min(5, Math.round(n_initial || 3)));
    const nf = Math.max(1, Math.min(ni - 1, Math.round(n_final || 2)));

    // Quantum Nucleus subtle oscillation
    const nucleus = this.objectsGroup.getObjectByName('bohr-nucleus-cluster') as THREE.Group;
    if (nucleus) {
      nucleus.children.forEach((nuc) => {
        if (nuc.userData?.basePos) {
          const bp = nuc.userData.basePos as THREE.Vector3;
          const ph = nuc.userData.phase as number;
          nuc.position.set(
            bp.x + Math.sin(ctx.simTime * 12 + ph) * 0.03,
            bp.y + Math.cos(ctx.simTime * 14 + ph) * 0.03,
            bp.z + Math.sin(ctx.simTime * 10 + ph * 2) * 0.03
          );
        }
      });
    }

    // Determine photon wavelength and spectral color
    // 1 / lambda = R_H * Z^2 * (1 / nf^2 - 1 / ni^2)
    const invLambdaFactor = (1 / (nf * nf) - 1 / (ni * ni));
    const lambdaNm = (91.176 / (safeZ * safeZ * invLambdaFactor)); // in nanometers
    let spectralColorHex = 0xef4444;
    let seriesName = 'Balmer (Visible)';

    if (nf === 1) {
      seriesName = 'Lyman Series (Ultraviolet)';
      spectralColorHex = 0xa855f7; // UV Violet
    } else if (nf === 2) {
      if (ni === 3) {
        seriesName = 'Balmer H_alpha (656.3 nm Red)';
        spectralColorHex = 0xef4444;
      } else if (ni === 4) {
        seriesName = 'Balmer H_beta (486.1 nm Aqua)';
        spectralColorHex = 0x06b6d4;
      } else {
        seriesName = 'Balmer H_gamma (434.0 nm Violet)';
        spectralColorHex = 0x8b5cf6;
      }
    } else {
      seriesName = 'Paschen Series (Infrared)';
      spectralColorHex = 0xb91c1c;
    }

    // Dynamic Orbital Radii according to Bohr condition: r_n = n^2 * a_0 / Z
    const r_i = (ni * ni * 1.6) / safeZ;
    const r_f = (nf * nf * 1.6) / safeZ;

    // Electron orbital motion with periodic quantum jump
    const cycle = ctx.simTime % 4.0;
    let curR = r_i;
    let isTransitioning = false;

    if (cycle > 2.0 && cycle < 2.5) {
      // Quantum jump transition phase
      const tNorm = (cycle - 2.0) / 0.5;
      curR = r_i + (r_f - r_i) * (3 * tNorm * tNorm - 2 * tNorm * tNorm * tNorm);
      isTransitioning = true;
    } else if (cycle >= 2.5) {
      curR = r_f;
    }

    const omega = 3.5 / Math.pow(Math.max(1, curR / 1.6), 1.5);
    const angle = ctx.simTime * omega;

    const electron = this.objectsGroup.getObjectByName('orbiting-electron');
    if (electron) {
      electron.position.set(curR * Math.cos(angle), 0, curR * Math.sin(angle));
    }

    // Radiated Photon Packet Emission Animation
    const photonGroup = this.objectsGroup.getObjectByName('photon-group') as THREE.Group;
    if (photonGroup) {
      if (cycle >= 2.3) {
        photonGroup.visible = true;
        const photonT = cycle - 2.3;
        const photonDist = photonT * 12.0;
        const photonAngle = angle;
        photonGroup.position.set(
          Math.cos(photonAngle) * (r_f + photonDist),
          Math.sin(photonT * 8) * 0.4,
          Math.sin(photonAngle) * (r_f + photonDist)
        );
        photonGroup.rotation.y = -photonAngle;

        const photonMesh = photonGroup.getObjectByName('photon-wavepacket') as THREE.Line;
        if (photonMesh) {
          (photonMesh.material as THREE.LineBasicMaterial).color.setHex(spectralColorHex);
        }
      } else {
        photonGroup.visible = false;
      }
    }

    const deltaE_eV = (13.6 * safeZ * safeZ * (1 / (nf * nf) - 1 / (ni * ni))).toFixed(2);
    this.updateArrowLabel(
      'bohr-transition-label',
      `Transition: n = ${ni} → ${nf} (${seriesName}) | ΔE = ${deltaE_eV} eV | λ = ${lambdaNm.toFixed(1)} nm`,
      '#38bdf8',
      new THREE.Vector3(0, 4.5, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 9. VECTOR OPERATIONS (3D)
  // ==========================================
  private setupVectorOps(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const vecGroup = new THREE.Group();
    vecGroup.name = 'vector-ops-apparatus';

    // 1. 3D Coordinate Gimbal System (XY, XZ, YZ semi-transparent planes)
    const planeMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x334155 : 0x94a3b8,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
    });

    const xzFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), planeMat);
    xzFloor.rotation.x = -Math.PI / 2;
    vecGroup.add(xzFloor);

    // Origin Pivot Sphere
    const originSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.9, roughness: 0.1 })
    );
    vecGroup.add(originSphere);

    // 2. Persistent Parallelogram Mesh with Pre-Allocated Position Buffer
    const planeGeo = new THREE.BufferGeometry();
    const vertices = new Float32Array(18); // 2 triangles * 3 vertices * 3 coords
    planeGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    const polyMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      metalness: 0.2,
      roughness: 0.3,
    });
    const planeMesh = new THREE.Mesh(planeGeo, polyMat);
    planeMesh.name = 'vector-parallelogram';
    vecGroup.add(planeMesh);

    this.objectsGroup.add(vecGroup);

    // 3. Arrow Helpers
    this.createArrow('vec-A', 0x38bdf8); // Cyan Vector A
    this.createArrow('vec-B', 0x4ade80); // Green Vector B
    this.createArrow('vec-R', 0xa855f7); // Purple Resultant (A + B)
    this.createArrow('vec-Cross', 0xf43f5e); // Red Cross Product (A × B)
  }

  private updateVectorOps(ctx: SimRenderContext) {
    const { Ax = 5, Ay = 3, Az = 2, Bx = 2, By = 6, Bz = -1 } = ctx.params;

    const vecA = new THREE.Vector3(Ax, Ay, Az);
    const vecB = new THREE.Vector3(Bx, By, Bz);
    const vecR = new THREE.Vector3().addVectors(vecA, vecB);
    const vecCross = new THREE.Vector3().crossVectors(vecA, vecB);

    const lenA = Math.max(0.1, vecA.length());
    const lenB = Math.max(0.1, vecB.length());
    const dotAB = vecA.dot(vecB);
    const cosTheta = Math.max(-1, Math.min(1, dotAB / (lenA * lenB)));
    const thetaDeg = (Math.acos(cosTheta) * 180) / Math.PI;

    const arrowA = this.vectorGroup.getObjectByName('vec-A') as THREE.ArrowHelper;
    if (arrowA) {
      arrowA.visible = ctx.showVectors && vecA.lengthSq() > 1e-6;
      this.setSafeArrowDirection(arrowA, vecA.x, vecA.y, vecA.z, 1, 0, 0);
      arrowA.setLength(lenA, 0.5, 0.25);
    }

    const arrowB = this.vectorGroup.getObjectByName('vec-B') as THREE.ArrowHelper;
    if (arrowB) {
      arrowB.visible = ctx.showVectors && vecB.lengthSq() > 1e-6;
      this.setSafeArrowDirection(arrowB, vecB.x, vecB.y, vecB.z, 0, 1, 0);
      arrowB.setLength(lenB, 0.5, 0.25);
    }

    const arrowR = this.vectorGroup.getObjectByName('vec-R') as THREE.ArrowHelper;
    if (arrowR) {
      arrowR.visible = ctx.showVectors && vecR.lengthSq() > 1e-6;
      this.setSafeArrowDirection(arrowR, vecR.x, vecR.y, vecR.z, 1, 0, 0);
      arrowR.setLength(Math.max(0.1, vecR.length()), 0.6, 0.3);
    }

    const arrowCross = this.vectorGroup.getObjectByName('vec-Cross') as THREE.ArrowHelper;
    if (arrowCross) {
      const hasCross = vecCross.lengthSq() > 1e-6;
      arrowCross.visible = ctx.showVectors && hasCross;
      this.setSafeArrowDirection(arrowCross, vecCross.x, vecCross.y, vecCross.z, 0, 0, 1);
      arrowCross.setLength(Math.min(9, Math.max(0.1, vecCross.length() * 0.22)), 0.6, 0.3);
    }

    // Zero-GC Parallelogram geometry position update
    const polyMesh = this.objectsGroup.getObjectByName('vector-parallelogram') as THREE.Mesh;
    if (polyMesh && polyMesh.geometry) {
      const posAttr = polyMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (posAttr && posAttr.array) {
        const arr = posAttr.array as Float32Array;
        // Tri 1: 0, A, R
        arr[0] = 0; arr[1] = 0; arr[2] = 0;
        arr[3] = vecA.x; arr[4] = vecA.y; arr[5] = vecA.z;
        arr[6] = vecR.x; arr[7] = vecR.y; arr[8] = vecR.z;
        // Tri 2: 0, R, B
        arr[9] = 0; arr[10] = 0; arr[11] = 0;
        arr[12] = vecR.x; arr[13] = vecR.y; arr[14] = vecR.z;
        arr[15] = vecB.x; arr[16] = vecB.y; arr[17] = vecB.z;
        posAttr.needsUpdate = true;
        polyMesh.geometry.computeVertexNormals();
      }
    }

    this.updateArrowLabel(
      'vec-ops-status',
      `θ = ${thetaDeg.toFixed(1)}° | A·B = ${dotAB.toFixed(1)} | |A × B| = ${vecCross.length().toFixed(1)} (Area) | |R| = ${vecR.length().toFixed(2)}`,
      '#a855f7',
      new THREE.Vector3(vecR.x / 2, Math.max(vecA.y, vecB.y) + 1.2, vecR.z / 2),
      ctx.showLabels
    );
  }

  // ==========================================
  // 10. KEPLER GRAVITATIONAL ORBIT & SPACE EXPLORER SATELLITE
  // ==========================================
  private setupOrbit(ctx: SimRenderContext) {
    const orbitSysGroup = new THREE.Group();
    orbitSysGroup.name = 'kepler-system-group';

    // 1. Central Star (Sun) with Convection Granulation & Coronal Loops
    const starGroup = new THREE.Group();
    starGroup.name = 'central-star-group';

    const starGeo = new THREE.SphereGeometry(1.65, 36, 36);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });
    const star = new THREE.Mesh(starGeo, starMat);
    starGroup.add(star);

    // Glowing Coronal Flare Halo
    const coronaGeo = new THREE.SphereGeometry(2.1, 24, 24);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.22,
      wireframe: true,
    });
    const corona = new THREE.Mesh(coronaGeo, coronaMat);
    corona.name = 'star-corona';
    starGroup.add(corona);

    // Magnetic Coronal Prominence Loops (Equatorial & Mid-Latitude Arches)
    const loopMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (4 * Math.PI) / 3, (5 * Math.PI) / 3].forEach((ang, idx) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.55 + (idx % 2) * 0.2, 0.06, 12, 24, Math.PI), loopMat);
      arch.rotation.y = ang;
      arch.rotation.x = Math.PI / 2 + 0.3 * (idx % 2 === 0 ? 1 : -1);
      arch.position.set(1.5 * Math.cos(ang), 0.2 * (idx % 2 === 0 ? 1 : -1), 1.5 * Math.sin(ang));
      starGroup.add(arch);
    });

    orbitSysGroup.add(starGroup);

    // 2. High-Fidelity Planetary System (Earth/Saturn Analogue)
    const planetGroup = new THREE.Group();
    planetGroup.name = 'orbiting-planet-group';

    // Planet Sphere (Oceanic blue with atmospheric limb)
    const planetGeo = new THREE.SphereGeometry(0.75, 32, 32);
    const planetMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.3,
      metalness: 0.2,
      roughness: 0.4,
    });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetGroup.add(planetMesh);

    // Atmosphere Glow Shell
    const atmoGeo = new THREE.SphereGeometry(0.85, 24, 24);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      side: THREE.BackSide,
    });
    const atmo = new THREE.Mesh(atmoGeo, atmoMat);
    planetGroup.add(atmo);

    // Planetary Rings (Concentric dual-band rings with Cassini division gap)
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      roughness: 0.5,
    });
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.5, 48), ringMat);
    innerRing.rotation.x = Math.PI / 2.3;
    planetGroup.add(innerRing);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 48), ringMat);
    outerRing.rotation.x = Math.PI / 2.3;
    planetGroup.add(outerRing);

    // 3. Deep Space Explorer Satellite (Orbiting the Planet)
    const probeGroup = new THREE.Group();
    probeGroup.name = 'planet-satellite-probe';

    // Satellite Main Bus (Gold Multi-Layer Insulation Foil)
    const busMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 });
    const probeBus = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.25), busMat);
    probeGroup.add(probeBus);

    // Dual Deployable Blue Photovoltaic Solar Panels
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.8, roughness: 0.2 });
    [-0.32, 0.32].forEach((px) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.03), solarMat);
      wing.position.set(px, 0, 0);
      probeGroup.add(wing);
    });

    // High-Gain Parabolic Telemetry Dish
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.85, roughness: 0.15 });
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.08, 16, 1, true), dishMat);
    dish.rotation.x = Math.PI;
    dish.position.set(0, 0.2, 0);
    probeGroup.add(dish);

    planetGroup.add(probeGroup);
    orbitSysGroup.add(planetGroup);

    // 4. Ellipse Orbit Path
    const orbitLineGeo = new THREE.BufferGeometry();
    const orbitLineMat = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.6 });
    const orbitLine = new THREE.Line(orbitLineGeo, orbitLineMat);
    orbitLine.name = 'ellipse-path';
    orbitSysGroup.add(orbitLine);

    // 5. Kepler's Second Law Dynamic Constant-Areal-Velocity Sector Fan
    const sweepGeo = new THREE.BufferGeometry();
    const sweepMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const sweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
    sweepMesh.name = 'kepler-sweep-sector';
    orbitSysGroup.add(sweepMesh);

    this.objectsGroup.add(orbitSysGroup);

    // 6. Velocity and Gravitational Force Vectors
    this.createArrow('orbit-v-arrow', 0x22c55e);
    this.createArrow('orbit-fg-arrow', 0xef4444);
  }

  private updateOrbit(ctx: SimRenderContext) {
    const { semiMajor = 6, eccentricity = 0.4, centralMass = 1.0 } = ctx.params;
    const a = Math.max(1.0, semiMajor || 6);
    const e = Math.min(0.96, Math.max(0, eccentricity ?? 0.4));
    const b = a * Math.sqrt(Math.max(0.001, 1 - e * e));
    const c = a * e; // Focus offset
    const safeMass = Math.max(0.01, centralMass || 1.0);

    // Central star sits at focus (-c, 0, 0)
    const star = this.objectsGroup.getObjectByName('central-star-group');
    if (star) {
      star.position.set(-c, 0, 0);
      const corona = star.getObjectByName('star-corona');
      if (corona) {
        corona.rotation.y = ctx.simTime * 0.4;
      }
    }

    // Elliptical path
    const orbitLine = this.objectsGroup.getObjectByName('ellipse-path') as THREE.Line;
    if (orbitLine) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const theta = (i / 64) * Math.PI * 2;
        pts.push(new THREE.Vector3(a * Math.cos(theta), 0, b * Math.sin(theta)));
      }
      this.setLinePoints(orbitLine, pts);
    }

    // Planet position via Mean Anomaly & Kepler Equation
    const T = Math.sqrt(Math.max(0.01, Math.pow(a, 3) / safeMass));
    const M = (2 * Math.PI * (ctx.simTime % T)) / T;
    let E = M;
    for (let i = 0; i < 4; i++) {
      const denom = Math.max(0.05, Math.abs(1 - e * Math.cos(E))) * Math.sign(1 - e * Math.cos(E) || 1);
      E = E - (E - e * Math.sin(E) - M) / denom;
    }

    const px = a * Math.cos(E);
    const pz = b * Math.sin(E);

    // Position planet
    const planetGroup = this.objectsGroup.getObjectByName('orbiting-planet-group');
    if (planetGroup) {
      planetGroup.position.set(px, 0, pz);
      planetGroup.rotation.y = ctx.simTime * 1.5;

      // Animate sub-orbital satellite around the planet
      const probe = planetGroup.getObjectByName('planet-satellite-probe');
      if (probe) {
        const satAngle = ctx.simTime * 4.0;
        const satR = 1.35;
        probe.position.set(satR * Math.cos(satAngle), 0.3 * Math.sin(satAngle * 2), satR * Math.sin(satAngle));
        probe.rotation.y = -satAngle;
      }
    }

    // Kepler's Second Law Dynamic Sector Fan (equal areas in equal time)
    const sweepMesh = this.objectsGroup.getObjectByName('kepler-sweep-sector') as THREE.Mesh;
    if (sweepMesh) {
      // Previous position at (t - deltaT)
      const deltaT = T * 0.08;
      const prevM = (2 * Math.PI * (((ctx.simTime - deltaT) % T + T) % T)) / T;
      let prevE = prevM;
      for (let i = 0; i < 4; i++) {
        const denom = Math.max(0.05, Math.abs(1 - e * Math.cos(prevE))) * Math.sign(1 - e * Math.cos(prevE) || 1);
        prevE = prevE - (prevE - e * Math.sin(prevE) - prevM) / denom;
      }
      const ppx = a * Math.cos(prevE);
      const ppz = b * Math.sin(prevE);

      // Fan triangle from star focus (-c, 0, 0) to previous and current positions
      const fanPts = [
        new THREE.Vector3(-c, 0, 0),
        new THREE.Vector3(ppx, 0, ppz),
        new THREE.Vector3(px, 0, pz),
      ];
      this.setLinePoints(sweepMesh, fanPts);
    }

    // Velocity vector & Gravitational force vector
    const rToStar = new THREE.Vector3(px - (-c), 0, pz);
    const rLen = Math.max(0.2, rToStar.length());
    const vMag = Math.sqrt(Math.max(0, safeMass * (2 / rLen - 1 / a)));
    const rawVDir = new THREE.Vector3(-a * Math.sin(E), 0, b * Math.cos(E));
    const vDir = rawVDir.lengthSq() > 1e-6 ? rawVDir.normalize() : new THREE.Vector3(0, 0, 1);

    const vArrow = this.vectorGroup.getObjectByName('orbit-v-arrow') as THREE.ArrowHelper;
    if (vArrow && planetGroup) {
      vArrow.position.copy(planetGroup.position);
      vArrow.setDirection(vDir);
      vArrow.setLength(Math.max(0.1, vMag * 1.5), 0.4, 0.2);
    }

    const fgArrow = this.vectorGroup.getObjectByName('orbit-fg-arrow') as THREE.ArrowHelper;
    if (fgArrow && planetGroup) {
      fgArrow.position.copy(planetGroup.position);
      this.setSafeArrowDirection(fgArrow, -rToStar.x, -rToStar.y, -rToStar.z, -1, 0, 0);
      fgArrow.setLength(Math.min(3.5, 2.5 / (rLen * 0.4)), 0.4, 0.2);
    }

    const arealRate = (0.5 * Math.sqrt(safeMass * a * (1 - e * e))).toFixed(2);
    this.updateArrowLabel(
      'kepler-orbit-status',
      `dA/dt = ${arealRate} m²/s (Const) | r = ${rLen.toFixed(2)} AU | v = ${vMag.toFixed(2)} AU/yr | T = ${T.toFixed(2)} yr`,
      '#38bdf8',
      new THREE.Vector3(0, 4.2, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 11. CYCLOTRON ACCELERATOR & LORENTZ FORCE (LAWRENCE APPARATUS)
  // ==========================================
  private setupCyclotron(ctx: SimRenderContext) {
    const cycGroup = new THREE.Group();
    cycGroup.name = 'cyclotron-chamber-group';

    // 1. Massive Dual Electromagnet Pole Pieces (Upper North Pole, Lower South Pole)
    const magnetMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
    const poleCopperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8, roughness: 0.3 });

    // Upper Pole (North)
    const upperPole = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 1.4, 48), magnetMat);
    upperPole.position.y = 2.4;
    cycGroup.add(upperPole);

    const upperCoil = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.4, 16, 48), poleCopperMat);
    upperCoil.rotation.x = Math.PI / 2;
    upperCoil.position.y = 2.4;
    cycGroup.add(upperCoil);

    // Lower Pole (South)
    const lowerPole = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 1.4, 48), magnetMat);
    lowerPole.position.y = -2.4;
    cycGroup.add(lowerPole);

    const lowerCoil = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.4, 16, 48), poleCopperMat);
    lowerCoil.rotation.x = Math.PI / 2;
    lowerCoil.position.y = -2.4;
    cycGroup.add(lowerCoil);

    // Magnetic Yoke Side Pillars (Structural C-Frame support)
    [-7.2, 7.2].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 3.2), magnetMat);
      pillar.position.set(px, 0, 0);
      cycGroup.add(pillar);
    });

    // 2. Transparent Evacuated Chamber Ring (Borosilicate Glass Window)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.92,
      opacity: 0.15,
      transparent: true,
      roughness: 0.1,
      side: THREE.DoubleSide,
    });
    const chamberRing = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 1.6, 48, 1, true), glassMat);
    cycGroup.add(chamberRing);

    // 3. Hollow Copper D-Shaped Electrodes ("Dees" D1 and D2)
    const deeMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.85,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });

    // Left Dee (D1: x < -0.3)
    const createDeeMesh = (isLeft: boolean) => {
      const shape = new THREE.Shape();
      const R = 5.2;
      const gapHalf = 0.35;
      const sign = isLeft ? -1 : 1;

      // Semicircular profile
      shape.moveTo(sign * gapHalf, -R);
      shape.absarc(0, 0, R, isLeft ? Math.PI / 2 : -Math.PI / 2, isLeft ? (3 * Math.PI) / 2 : Math.PI / 2, false);
      shape.lineTo(sign * gapHalf, R);
      shape.lineTo(sign * gapHalf, -R);

      const deeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.8,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.04,
        bevelThickness: 0.04,
      });
      const mesh = new THREE.Mesh(deeGeo, deeMat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = 0.4;
      return mesh;
    };

    const dee1 = createDeeMesh(true);
    dee1.name = 'dee-left';
    cycGroup.add(dee1);

    const dee2 = createDeeMesh(false);
    dee2.name = 'dee-right';
    cycGroup.add(dee2);

    // RF High-Voltage Feeder Rods
    const rfMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.1 });
    const rfLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 16), rfMat);
    rfLeft.rotation.z = Math.PI / 2;
    rfLeft.position.set(-6.2, 0, 0);
    cycGroup.add(rfLeft);

    const rfRight = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 16), rfMat);
    rfRight.rotation.z = Math.PI / 2;
    rfRight.position.set(6.2, 0, 0);
    cycGroup.add(rfRight);

    // 4. Central Ion Source Assembly (Plasma Arc Chamber)
    const sourceMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.8 });
    const ionSource = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.2, 16), sourceMat);
    ionSource.name = 'cyc-ion-source';
    cycGroup.add(ionSource);

    // 5. Target Deflector & Extraction Port (at outer perimeter)
    const deflector = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.8, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.8 })
    );
    deflector.position.set(5.1, 0, -2.2);
    deflector.rotation.y = 0.4;
    cycGroup.add(deflector);

    this.objectsGroup.add(cycGroup);

    // 6. Accelerating RF Electric Field in the Gap (Animated Arrow Helpers Group)
    const gapEFieldGroup = new THREE.Group();
    gapEFieldGroup.name = 'cyc-gap-efield';
    this.objectsGroup.add(gapEFieldGroup);

    // 7. Accelerated Charged Particle & 3D Spiraling Trajectory
    const particleGeo = new THREE.SphereGeometry(0.32, 24, 24);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.9,
      metalness: 0.4,
      roughness: 0.2,
    });
    const particle = new THREE.Mesh(particleGeo, particleMat);
    particle.name = 'cyclotron-particle';
    this.objectsGroup.add(particle);

    // Spiraling Trajectory Line
    const trailGeo = new THREE.BufferGeometry();
    const trailMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 });
    const trail = new THREE.Line(trailGeo, trailMat);
    trail.name = 'cyclotron-trail';
    this.objectsGroup.add(trail);

    // Vectors: Velocity v (Green), Lorentz Force F_B (Rose Red), Magnetic Field B (Cyan)
    this.createArrow('cyc-v-arrow', 0x22c55e);
    this.createArrow('cyc-f-arrow', 0xf43f5e);
    this.createArrow('cyc-b-arrow', 0x38bdf8);
  }

  private updateCyclotron(ctx: SimRenderContext) {
    const { v_perp = 8, v_para = 0, B = 1.5, q = 2, m = 2, V_rf = 100 } = ctx.params;
    const qAbs = Math.abs(q) || 1;
    const omega_c = (qAbs * B) / Math.max(0.1, m); // Cyclotron resonance frequency ω = qB/m
    const f_c = omega_c / (2 * Math.PI);
    const T_c = 1 / Math.max(0.01, f_c);

    // Cyclotron multi-turn acceleration spiral simulation
    // Each half-cycle crossing the gap x=0 gains energy ΔK = q*V_rf
    const simT = (ctx.simTime * 1.5) % 6.0;
    const maxRadius = 4.9;
    const numTurns = 5;
    const spiralGrowth = Math.min(1.0, simT / 5.5);

    // Instantaneous trajectory computation
    const totalAngle = simT * omega_c * 2.5;
    const currentTurn = totalAngle / (2 * Math.PI);
    const currentRadius = Math.min(maxRadius, 0.35 + Math.sqrt(Math.max(0, currentTurn)) * 1.95);
    const safeCycloM = Math.max(0.01, m || 1);
    const currentSpeed = (qAbs * B * currentRadius) / safeCycloM;
    const kineticEnergy = 0.5 * safeCycloM * currentSpeed * currentSpeed;

    const px = currentRadius * Math.cos(totalAngle);
    const pz = currentRadius * Math.sin(totalAngle);
    const py = 0;

    // 1. Update Accelerated Particle
    const particle = this.objectsGroup.getObjectByName('cyclotron-particle');
    if (particle) {
      particle.position.set(px, py, pz);
    }

    // 2. Continuous 3D Spiraling Path Ribbon
    const trail = this.objectsGroup.getObjectByName('cyclotron-trail') as THREE.Line;
    if (trail) {
      const pts: THREE.Vector3[] = [];
      const steps = 180;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const ti = frac * simT;
        const ang_i = ti * omega_c * 2.5;
        const turn_i = ang_i / (2 * Math.PI);
        const rad_i = Math.min(maxRadius, 0.35 + Math.sqrt(Math.max(0, turn_i)) * 1.95);
        pts.push(new THREE.Vector3(rad_i * Math.cos(ang_i), 0, rad_i * Math.sin(ang_i)));
      }
      this.setLinePoints(trail, pts);
    }

    // 3. Dynamic Oscillating RF Electric Field in the Gap (x = 0)
    const gapEField = this.objectsGroup.getObjectByName('cyc-gap-efield') as THREE.Group;
    if (gapEField) {
      while (gapEField.children.length > 0) {
        this.disposeObject(gapEField.children[0]);
        gapEField.remove(gapEField.children[0]);
      }

      if (ctx.showVectors) {
        const rfPhase = Math.sin(simT * omega_c * 2.5);
        const rfDir = rfPhase >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
        const arrowColor = rfPhase >= 0 ? 0x22c55e : 0xf43f5e;

        [-3.0, -1.5, 0, 1.5, 3.0].forEach((zOff) => {
          const origin = rfPhase >= 0 ? new THREE.Vector3(-0.35, 0, zOff) : new THREE.Vector3(0.35, 0, zOff);
          const arrow = new THREE.ArrowHelper(rfDir, origin, 0.7, arrowColor, 0.25, 0.12);
          gapEField.add(arrow);
        });
      }
    }

    // 4. Force & Velocity Vectors
    const vDir = new THREE.Vector3(-Math.sin(totalAngle), 0, Math.cos(totalAngle)).normalize();
    const fDir = new THREE.Vector3(-Math.cos(totalAngle), 0, -Math.sin(totalAngle)).normalize(); // Centripetal toward center

    const vArrow = this.vectorGroup.getObjectByName('cyc-v-arrow') as THREE.ArrowHelper;
    if (vArrow && particle) {
      vArrow.position.copy(particle.position);
      vArrow.setDirection(vDir);
      vArrow.setLength(1.8, 0.35, 0.18);
    }

    const fArrow = this.vectorGroup.getObjectByName('cyc-f-arrow') as THREE.ArrowHelper;
    if (fArrow && particle) {
      fArrow.position.copy(particle.position);
      fArrow.setDirection(fDir);
      fArrow.setLength(1.8, 0.35, 0.18);
    }

    const bArrow = this.vectorGroup.getObjectByName('cyc-b-arrow') as THREE.ArrowHelper;
    if (bArrow && particle) {
      bArrow.position.set(px, 1.2, pz);
      bArrow.setDirection(new THREE.Vector3(0, -1, 0));
      bArrow.setLength(1.4, 0.35, 0.18);
    }

    // 5. 3D Floating Labels
    this.updateArrowLabel(
      'cyc-status-label',
      `f_c = (qB)/(2πm) = ${f_c.toFixed(2)} MHz | r = ${currentRadius.toFixed(2)} m | K_E = ${kineticEnergy.toFixed(1)} MeV`,
      '#38bdf8',
      new THREE.Vector3(0, 3.8, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'cyc-force-label',
      `F_B = q(v × B) [Centripetal]`,
      '#f43f5e',
      new THREE.Vector3(px - fDir.x * 0.8, 0.6, pz - fDir.z * 0.8),
      ctx.showLabels && ctx.showVectors
    );
  }

  // ==========================================
  // 12. RAY OPTICS: LENS & PRISM
  // ==========================================
  // ==========================================
  // 12. RAY OPTICS: RESEARCH-GRADE OPTICAL BENCH & LENS
  // ==========================================
  private setupRayOptics(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const benchGroup = new THREE.Group();
    benchGroup.name = 'optical-bench-group';

    // 1. Heavy Twin-Rail Optical Bench (Matte Black Anodized Aluminum with Cast Legs)
    const railMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x475569,
      metalness: 0.85,
      roughness: 0.25,
    });
    const benchLength = 32.0;

    // Dual Triangular Dovetail Rails
    [-0.55, 0.55].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(benchLength, 0.5, 0.45), railMat);
      rail.position.set(0, -2.6, rz);
      benchGroup.add(rail);
    });

    // Millimeter Metric Graduation Scale Strip on Front Rail
    const scaleMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let x = -14; x <= 14; x += 1.0) {
      const isMajor = x % 5 === 0;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, isMajor ? 0.22 : 0.12, 0.02),
        scaleMat
      );
      tick.position.set(x, -2.35, 0.8);
      benchGroup.add(tick);
    }

    // Heavy Cast Bench Support Feet (Left and Right Ends)
    const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    [-15.2, 15.2].forEach((fx) => {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 3.2), footMat);
      foot.position.set(fx, -3.2, 0);
      benchGroup.add(foot);
    });

    // 2. Optical Center / Principal Axis Line
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-benchLength / 2, 0, 0),
      new THREE.Vector3(benchLength / 2, 0, 0),
    ]);
    const axisMat = new THREE.LineDashedMaterial({
      color: 0x94a3b8,
      dashSize: 0.4,
      gapSize: 0.2,
      transparent: true,
      opacity: 0.5,
    });
    const axis = new THREE.Line(axisGeo, axisMat);
    axis.computeLineDistances();
    benchGroup.add(axis);

    // 3. Central Lens Upright Rider & Bi-Convex Crown Glass Lens Mount (x = 0)
    const lensRiderGroup = new THREE.Group();
    lensRiderGroup.name = 'lens-rider-assembly';

    // Sliding Saddle Rider Block
    const saddleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 2.2), saddleMat);
    saddle.position.set(0, -2.25, 0);
    lensRiderGroup.add(saddle);

    // Knurled Brass Saddle Locking Thumbscrew
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 });
    const thumbscrew = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.6, 20), brassMat);
    thumbscrew.rotation.x = Math.PI / 2;
    thumbscrew.position.set(0, -2.25, 1.25);
    lensRiderGroup.add(thumbscrew);

    // Precision Vertical Column Post
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.15 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.6, 20), postMat);
    post.position.set(0, -1.0, 0);
    lensRiderGroup.add(post);

    // Knurled Lens Retaining Ring Cell
    const cellRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.65, 0.25, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.2 })
    );
    cellRing.rotation.y = Math.PI / 2;
    lensRiderGroup.add(cellRing);

    // True Bi-Convex Crown Glass Lens
    const lensGeo = new THREE.CylinderGeometry(2.6, 2.6, 0.45, 48);
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.94,
      opacity: 0.35,
      transparent: true,
      roughness: 0.05,
      ior: 1.52,
      thickness: 1.2,
      reflectivity: 0.9,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.name = 'optical-lens';
    lens.rotation.z = Math.PI / 2;
    lensRiderGroup.add(lens);
    benchGroup.add(lensRiderGroup);

    // 4. Sliding Object Carriage Upright (at x = u)
    const objRider = new THREE.Group();
    objRider.name = 'obj-rider-assembly';

    const objSaddle = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 2.0), saddleMat);
    objSaddle.position.set(0, -2.3, 0);
    objRider.add(objSaddle);

    const objPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.5, 16), postMat);
    objPost.position.set(0, -1.0, 0);
    objRider.add(objPost);

    // Illuminated Crosshair Target Disc / Pin Head
    const pinHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.15, 20),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.8 })
    );
    pinHead.rotation.x = Math.PI / 2;
    pinHead.name = 'obj-pin-head';
    objRider.add(pinHead);
    benchGroup.add(objRider);

    // 5. Sliding Image Screen Carriage Upright (at x = v)
    const imgRider = new THREE.Group();
    imgRider.name = 'img-rider-assembly';

    const imgSaddle = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 2.0), saddleMat);
    imgSaddle.position.set(0, -2.3, 0);
    imgRider.add(imgSaddle);

    const imgPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.5, 16), postMat);
    imgPost.position.set(0, -1.0, 0);
    imgRider.add(imgPost);

    // Frosted Ground-Glass Projection Screen Plate
    const screenGeo = new THREE.PlaneGeometry(3.6, 4.2);
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.75,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.rotation.y = Math.PI / 2;
    screen.name = 'img-screen-plate';
    imgRider.add(screen);

    // Target Crosshairs on Screen
    const reticleMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.5 });
    const reticleGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -2.0, 0),
      new THREE.Vector3(0, 2.0, 0),
      new THREE.Vector3(0, 0, -1.8),
      new THREE.Vector3(0, 0, 1.8),
    ]);
    const reticle = new THREE.LineSegments(reticleGeo, reticleMat);
    imgRider.add(reticle);
    benchGroup.add(imgRider);

    // 6. Pre-Allocated Persistent Principal Rays (Zero-GC Raytracing)
    const raysGroup = new THREE.Group();
    raysGroup.name = 'optical-rays';

    // Ray 1: Parallel to axis -> Passes through Focus F2
    const r1Geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const r1Line = new THREE.Line(r1Geo, new THREE.LineBasicMaterial({ color: 0xef4444, linewidth: 2 }));
    r1Line.name = 'opt-ray-1';
    raysGroup.add(r1Line);

    // Ray 2: Passes straight through Optical Center (0, 0, 0)
    const r2Geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const r2Line = new THREE.Line(r2Geo, new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 }));
    r2Line.name = 'opt-ray-2';
    raysGroup.add(r2Line);

    // Ray 3: Through Front Focus F1 -> Emerges Parallel to Principal Axis
    const r3Geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const r3Line = new THREE.Line(r3Geo, new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 }));
    r3Line.name = 'opt-ray-3';
    raysGroup.add(r3Line);

    benchGroup.add(raysGroup);
    this.objectsGroup.add(benchGroup);

    // 7. Vector Arrows for Object and Image Heights
    this.createArrow('opt-object-arrow', 0x22c55e);
    this.createArrow('opt-image-arrow', 0xf59e0b);
  }

  private updateRayOptics(ctx: SimRenderContext) {
    const { focalLength = 15, objectDistance = -25, objectHeight = 4 } = ctx.params;
    const scale = 0.25;
    const u = objectDistance * scale;
    const f = focalLength * scale;
    const denom = Math.abs(u + f) < 0.05 ? (u + f >= 0 ? 0.05 : -0.05) : (u + f);
    const v = Math.min(25, Math.max(-25, (u * f) / denom));
    const h0 = Math.max(0.1, objectHeight * scale);
    const safeU = Math.abs(u) < 0.05 ? (u >= 0 ? 0.05 : -0.05) : u;
    const hi = Math.min(20, Math.max(-20, (v / safeU) * h0));

    // Update Object Rider Position
    const objRider = this.objectsGroup.getObjectByName('obj-rider-assembly');
    if (objRider) {
      objRider.position.set(u, 0, 0);
      const pin = objRider.getObjectByName('obj-pin-head');
      if (pin) {
        pin.position.set(0, h0, 0);
      }
    }

    // Update Image Screen Rider Position
    const imgRider = this.objectsGroup.getObjectByName('img-rider-assembly');
    if (imgRider) {
      imgRider.position.set(v, 0, 0);
      imgRider.visible = v > 0; // Screen only valid for real inverted images formed to the right
    }

    // Object Arrow
    const objArrow = this.vectorGroup.getObjectByName('opt-object-arrow') as THREE.ArrowHelper;
    if (objArrow) {
      objArrow.position.set(u, 0, 0);
      objArrow.setDirection(new THREE.Vector3(0, 1, 0));
      objArrow.setLength(Math.max(0.1, h0), 0.3, 0.15);
    }

    // Image Arrow
    const imgArrow = this.vectorGroup.getObjectByName('opt-image-arrow') as THREE.ArrowHelper;
    if (imgArrow) {
      imgArrow.position.set(v, 0, 0);
      imgArrow.setDirection(hi >= 0 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, -1, 0));
      imgArrow.setLength(Math.max(0.1, Math.abs(hi)), 0.3, 0.15);
    }

    // Zero-GC Principal Rays Update via setFromPoints
    const r1Line = this.objectsGroup.getObjectByName('opt-ray-1') as THREE.Line;
    if (r1Line) {
      // Ray 1: (u, h0) -> (0, h0) at lens -> through Focus (+f, 0) -> (v, hi)
      r1Line.geometry.setFromPoints([
        new THREE.Vector3(u, h0, 0),
        new THREE.Vector3(0, h0, 0),
        new THREE.Vector3(v, hi, 0),
      ]);
    }

    const r2Line = this.objectsGroup.getObjectByName('opt-ray-2') as THREE.Line;
    if (r2Line) {
      // Ray 2: Chief ray through Optical Center (0, 0, 0) straight to (v, hi)
      r2Line.geometry.setFromPoints([
        new THREE.Vector3(u, h0, 0),
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(v, hi, 0),
      ]);
    }

    const r3Line = this.objectsGroup.getObjectByName('opt-ray-3') as THREE.Line;
    if (r3Line) {
      // Ray 3: Through front focus (-f, 0) -> hits lens at (0, hi) -> emerges parallel
      r3Line.geometry.setFromPoints([
        new THREE.Vector3(u, h0, 0),
        new THREE.Vector3(0, hi, 0),
        new THREE.Vector3(v, hi, 0),
      ]);
    }

    const m = (v / safeU).toFixed(2);
    const nature = v > 0 ? 'Real & Inverted' : 'Virtual & Erect';
    this.updateArrowLabel(
      'ray-optics-status',
      `u = ${objectDistance} cm | v = ${(v / scale).toFixed(1)} cm | f = +${focalLength} cm | m = ${m} (${nature})`,
      '#38bdf8',
      new THREE.Vector3(0, 4.2, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 13. SCREW GAUGE (ACCURATE 3D MODEL)
  // ==========================================
  private setupScrewGauge(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const totalDivisions = ctx.params.totalDivisions || 50;

    // High quality materials
    const frameMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x334155,
      metalness: 0.7,
      roughness: 0.4,
    });
    const satinMetalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x94a3b8 : 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.25,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.1,
    });
    const knurledMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x475569 : 0x94a3b8,
      metalness: 0.85,
      roughness: 0.5,
    });
    const carbideMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.9,
      roughness: 0.15,
    });

    // 1. Drop-Forged Cast Steel C-Frame (U-Frame)
    const frameShape = new THREE.Shape();
    frameShape.moveTo(-5.5, 0.8);
    frameShape.lineTo(-5.5, -3.8);
    frameShape.bezierCurveTo(-5.5, -5.5, 1.5, -5.5, 1.5, -3.8);
    frameShape.lineTo(1.5, 0.8);
    frameShape.lineTo(0.0, 0.8);
    frameShape.lineTo(0.0, -3.2);
    frameShape.bezierCurveTo(0.0, -4.2, -4.0, -4.2, -4.0, -3.2);
    frameShape.lineTo(-4.0, 0.8);
    frameShape.closePath();

    const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.9,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.08,
      bevelThickness: 0.08,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, 0, -0.45);
    this.objectsGroup.add(frame);

    // Frame Specification Inscription Badge
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 512;
    badgeCanvas.height = 128;
    const bctx = badgeCanvas.getContext('2d');
    if (bctx) {
      bctx.fillStyle = isDark ? '#1e293b' : '#334155';
      bctx.fillRect(0, 0, 512, 128);
      bctx.fillStyle = isDark ? '#38bdf8' : '#67e8f9';
      bctx.font = 'bold 30px monospace';
      bctx.textAlign = 'center';
      bctx.fillText('0 - 25 mm   0.01 mm', 256, 50);
      bctx.font = 'bold 22px sans-serif';
      bctx.fillStyle = '#94a3b8';
      bctx.fillText('STAINLESS FORGED STEEL', 256, 95);
    }
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    const badgeGeo = new THREE.PlaneGeometry(3.2, 0.9);
    const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTex });
    const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
    badgeMesh.position.set(-2.0, -4.2, 0.46);
    this.objectsGroup.add(badgeMesh);

    // 2. Fixed Anvil on Left Arm
    const anvilCollarGeo = new THREE.CylinderGeometry(0.65, 0.65, 1.2, 32);
    const anvilCollar = new THREE.Mesh(anvilCollarGeo, satinMetalMat);
    anvilCollar.rotation.z = Math.PI / 2;
    anvilCollar.position.set(-4.5, 0.8, 0);
    this.objectsGroup.add(anvilCollar);

    const anvilTipGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.8, 32);
    const anvilTip = new THREE.Mesh(anvilTipGeo, carbideMat);
    anvilTip.rotation.z = Math.PI / 2;
    anvilTip.position.set(-3.7, 0.8, 0); // flat measuring face at X = -3.3
    this.objectsGroup.add(anvilTip);

    // 3. Stationary Hub / Sleeve / Barrel (Rigidly fixed to right collar)
    const barrelCanvas = document.createElement('canvas');
    barrelCanvas.width = 1024;
    barrelCanvas.height = 256;
    const bbctx = barrelCanvas.getContext('2d');
    if (bbctx) {
      bbctx.fillStyle = isDark ? '#1e293b' : '#f1f5f9';
      bbctx.fillRect(0, 0, 1024, 256);

      // Central Datum Reference Line
      bbctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
      bbctx.lineWidth = 4;
      bbctx.beginPath();
      bbctx.moveTo(0, 128);
      bbctx.lineTo(1024, 128);
      bbctx.stroke();

      // Main mm graduations (Upper row) & Half-mm (Lower row)
      bbctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      bbctx.strokeStyle = isDark ? '#f8fafc' : '#0f172a';
      bbctx.lineWidth = 3;
      bbctx.font = 'bold 30px monospace';
      bbctx.textAlign = 'center';

      const pxPerMm = 1024 / 25;
      for (let mm = 0; mm <= 20; mm++) {
        const x = 40 + mm * pxPerMm;
        
        // Upper 1.0 mm marks
        bbctx.beginPath();
        bbctx.moveTo(x, 128);
        const tickH = mm % 5 === 0 ? 60 : 40;
        bbctx.lineTo(x, 128 - tickH);
        bbctx.stroke();

        if (mm % 5 === 0) {
          bbctx.fillText(`${mm}`, x, 128 - tickH - 12);
        }

        // Lower 0.5 mm sub-marks
        if (mm < 20) {
          const halfX = x + pxPerMm / 2;
          bbctx.beginPath();
          bbctx.moveTo(halfX, 128);
          bbctx.lineTo(halfX, 128 + 35);
          bbctx.stroke();
        }
      }
    }
    const barrelTex = new THREE.CanvasTexture(barrelCanvas);

    const barrelGeo = new THREE.CylinderGeometry(0.95, 0.95, 6.0, 36);
    const barrelMat = new THREE.MeshStandardMaterial({
      map: barrelTex,
      metalness: 0.8,
      roughness: 0.25,
    });
    const barrelMesh = new THREE.Mesh(barrelGeo, barrelMat);
    barrelMesh.rotation.z = Math.PI / 2;
    barrelMesh.position.set(3.0, 0.8, 0);
    this.objectsGroup.add(barrelMesh);

    // Spindle Guide Collar & Locking Lever on frame
    const lockCollarGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.8, 32);
    const lockCollar = new THREE.Mesh(lockCollarGeo, satinMetalMat);
    lockCollar.rotation.z = Math.PI / 2;
    lockCollar.position.set(0.4, 0.8, 0);
    this.objectsGroup.add(lockCollar);

    const lockLeverGeo = new THREE.BoxGeometry(0.18, 0.9, 0.3);
    const lockLever = new THREE.Mesh(lockLeverGeo, chromeMat);
    lockLever.position.set(0.4, 1.8, 0);
    this.objectsGroup.add(lockLever);

    // 4. Movable Spindle Group (Length 8.0 centered at X = +0.7 so left carbide tip rests exactly at X = -3.3 at zero gap!)
    const spindleGroup = new THREE.Group();
    spindleGroup.name = 'screw-spindle';
    spindleGroup.position.set(0.7, 0.8, 0);

    const spindleGeo = new THREE.CylinderGeometry(0.45, 0.45, 7.6, 32);
    spindleGeo.rotateZ(Math.PI / 2);
    const spindleRod = new THREE.Mesh(spindleGeo, chromeMat);
    spindleRod.position.set(0.2, 0, 0); // left face at -3.6 local (X = -2.9 world)
    spindleGroup.add(spindleRod);

    const spindleCarbideTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.45, 0.4, 32),
      carbideMat
    );
    spindleCarbideTip.rotation.z = Math.PI / 2;
    spindleCarbideTip.position.set(-3.8, 0, 0); // left tip at -4.0 local (exactly X = -3.3 world at disp=0!)
    spindleGroup.add(spindleCarbideTip);
    this.objectsGroup.add(spindleGroup);

    // 5. Rotating & Translating Thimble Assembly
    const thimbleGroup = new THREE.Group();
    thimbleGroup.name = 'screw-thimble-group';

    // Circular Scale Canvas Texture (wrapped around beveled head)
    const thimbleCanvas = document.createElement('canvas');
    thimbleCanvas.width = 1024;
    thimbleCanvas.height = 128;
    const tctx = thimbleCanvas.getContext('2d');
    if (tctx) {
      tctx.fillStyle = isDark ? '#0f172a' : '#e2e8f0';
      tctx.fillRect(0, 0, 1024, 128);

      tctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
      tctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
      tctx.lineWidth = 2.5;
      tctx.font = 'bold 22px monospace';
      tctx.textAlign = 'center';

      const N = totalDivisions;
      const pxPerDiv = 1024 / N;

      for (let d = 0; d < N; d++) {
        const x = d * pxPerDiv;
        const isMajor = d % 5 === 0;
        const tickH = isMajor ? 50 : 30;

        tctx.beginPath();
        tctx.moveTo(x, 0);
        tctx.lineTo(x, tickH);
        tctx.stroke();

        if (isMajor) {
          tctx.fillText(`${d}`, x, tickH + 25);
        }
      }
    }
    const thimbleTex = new THREE.CanvasTexture(thimbleCanvas);
    thimbleTex.wrapS = THREE.RepeatWrapping;

    // Beveled Conical Collar
    const bevelConeGeo = new THREE.CylinderGeometry(1.22, 1.05, 0.8, 48);
    const bevelConeMat = new THREE.MeshStandardMaterial({
      map: thimbleTex,
      metalness: 0.85,
      roughness: 0.2,
    });
    const bevelCone = new THREE.Mesh(bevelConeGeo, bevelConeMat);
    bevelCone.rotation.z = Math.PI / 2;
    bevelCone.position.set(-1.8, 0, 0);
    thimbleGroup.add(bevelCone);

    // Knurled Thimble Body + Grip Ring Grooves
    const thimbleBodyGeo = new THREE.CylinderGeometry(1.22, 1.22, 3.4, 36);
    const thimbleBody = new THREE.Mesh(thimbleBodyGeo, knurledMat);
    thimbleBody.rotation.z = Math.PI / 2;
    thimbleBody.position.set(0.3, 0, 0);
    thimbleGroup.add(thimbleBody);

    [-0.9, -0.3, 0.3, 0.9, 1.5].forEach((gx) => {
      const gripRing = new THREE.Mesh(new THREE.TorusGeometry(1.23, 0.03, 8, 36), satinMetalMat);
      gripRing.rotation.y = Math.PI / 2;
      gripRing.position.set(gx, 0, 0);
      thimbleGroup.add(gripRing);
    });

    // Ratchet Stop Assembly
    const ratchetNeckGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.4, 32);
    const ratchetNeck = new THREE.Mesh(ratchetNeckGeo, chromeMat);
    ratchetNeck.rotation.z = Math.PI / 2;
    ratchetNeck.position.set(2.2, 0, 0);
    thimbleGroup.add(ratchetNeck);

    const ratchetKnobGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.4, 32);
    const ratchetKnob = new THREE.Mesh(ratchetKnobGeo, knurledMat);
    ratchetKnob.rotation.z = Math.PI / 2;
    ratchetKnob.position.set(3.1, 0, 0);
    thimbleGroup.add(ratchetKnob);

    // Initial position on sleeve
    thimbleGroup.position.set(2.8, 0.8, 0);
    this.objectsGroup.add(thimbleGroup);

    // 6. Measured Specimen (Unit-length cylinder centered horizontally along X? Keep vertical wire axis & exact diameter = 2*radius = realWidth!)
    const wireGeo = new THREE.CylinderGeometry(1.0, 1.0, 2.6, 36);
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.8,
      roughness: 0.25,
    });
    const wire = new THREE.Mesh(wireGeo, wireMat);
    wire.name = 'screw-measured-wire';
    wire.position.set(-2.5, 0.8, 0);
    this.objectsGroup.add(wire);

    // 7. Visual Error Margin & Tolerance Band 3D Representation
    const errorGroup = new THREE.Group();
    errorGroup.name = 'screw-error-margin-group';

    // (a) Translucent Holographic Error Volume Envelope
    const envelopeGeo = new THREE.CylinderGeometry(1.0, 1.0, 2.75, 36);
    const envelopeMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xdb2777,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.2,
      depthWrite: false,
    });
    this.physicsMiddleware.applyDepthBias(envelopeMat, -2.0, -4.0);
    const errorEnvelope = new THREE.Mesh(envelopeGeo, envelopeMat);
    errorEnvelope.name = 'screw-error-envelope';
    errorEnvelope.position.set(-2.5, 0.8, 0);
    errorGroup.add(errorEnvelope);

    // (b) 3D Tolerance Bracket & Limits
    const bracketMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, linewidth: 2 });
    const bracketGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.2, 0.4),
      new THREE.Vector3(1, -1.2, 0.4),
    ]);
    const bracketLine = new THREE.Line(bracketGeo, bracketMat);
    bracketLine.name = 'screw-bracket-axis';
    errorGroup.add(bracketLine);

    const minTickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.45, 0.4),
      new THREE.Vector3(0, -0.95, 0.4),
    ]);
    const minTick = new THREE.Line(minTickGeo, new THREE.LineBasicMaterial({ color: 0x06b6d4, linewidth: 3 }));
    minTick.name = 'screw-bracket-min';
    errorGroup.add(minTick);

    const maxTickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.45, 0.4),
      new THREE.Vector3(0, -0.95, 0.4),
    ]);
    const maxTick = new THREE.Line(maxTickGeo, new THREE.LineBasicMaterial({ color: 0x06b6d4, linewidth: 3 }));
    maxTick.name = 'screw-bracket-max';
    errorGroup.add(maxTick);

    const nomTickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.35, 0.4),
      new THREE.Vector3(0, -1.05, 0.4),
    ]);
    const nomTick = new THREE.Line(nomTickGeo, new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 }));
    nomTick.name = 'screw-bracket-nom';
    errorGroup.add(nomTick);

    // (c) 3D Angular Uncertainty Wedge / Arc on Thimble Bevel
    const arcGeo = new THREE.RingGeometry(1.08, 1.25, 32, 1, -Math.PI / 8, Math.PI / 4);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    arcMesh.name = 'screw-angular-arc';
    arcMesh.rotation.y = Math.PI / 2;
    arcMesh.position.set(0.98, 0.8, 0);
    errorGroup.add(arcMesh);

    // (d) Repeated Measurement Sample Scatter Dots
    const sampleDotsGroup = new THREE.Group();
    sampleDotsGroup.name = 'screw-sample-dots';
    const dotGeo = new THREE.SphereGeometry(0.06, 16, 16);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    for (let i = 0; i < 10; i++) {
      const dotMesh = new THREE.Mesh(dotGeo, dotMat);
      dotMesh.name = `screw-sample-dot-${i}`;
      sampleDotsGroup.add(dotMesh);
    }
    errorGroup.add(sampleDotsGroup);

    this.objectsGroup.add(errorGroup);
  }

  private updateScrewGauge(ctx: SimRenderContext) {
    const {
      objectThickness = 2.45,
      pitch = 0.5,
      totalDivisions = 50,
      zeroError = 2,
      uncertainty = 0.010,
      sampleTrials = 6,
    } = ctx.params;

    const lc = pitch / totalDivisions;
    const apparentThickness = Math.max(0, objectThickness + zeroError * lc);
    const scaleFactor = 0.4; // 1 mm = 0.4 3D world units
    const apparentDisp = apparentThickness * scaleFactor;

    // 1. Move & Rotate Thimble
    const thimble = this.objectsGroup.getObjectByName('screw-thimble-group');
    if (thimble) {
      // Linear translation along X-axis
      thimble.position.set(2.8 + apparentDisp, 0.8, 0);

      // Physical rotational angle based on pitch: 1 pitch = 2*PI radians
      const totalRotations = apparentThickness / pitch;
      thimble.rotation.x = -(totalRotations * 2 * Math.PI);
    }

    // 2. Advance Spindle rigidly with Thimble so tip stays flush at X = -3.3 + apparentDisp
    const spindle = this.objectsGroup.getObjectByName('screw-spindle');
    if (spindle) {
      spindle.position.set(0.7 + apparentDisp, 0.8, 0);
    }

    // 3. Adjust Clamped Wire / Specimen (Exact diameter = realWidth seated between -3.3 and -3.3 + realWidth)
    const realWidth = Math.max(0.05, objectThickness) * scaleFactor;
    const rad = Math.max(0.02, realWidth / 2);
    const wire = this.objectsGroup.getObjectByName('screw-measured-wire');
    if (wire) {
      wire.scale.set(rad, 1, rad);
      wire.position.set(-3.3 + realWidth / 2, 0.8, 0);
      wire.visible = objectThickness > 0.02;
    }

    // 4. Update 3D Visual Error Margin & Tolerance Band Representation
    const errorGroup = this.objectsGroup.getObjectByName('screw-error-margin-group');
    if (errorGroup) {
      const deltaD = Math.max(0.001, uncertainty);
      const deltaDScaled = deltaD * scaleFactor;
      const minX = -3.3 + Math.max(0, objectThickness - deltaD) * scaleFactor;
      const maxX = -3.3 + (objectThickness + deltaD) * scaleFactor;
      const nomX = -3.3 + realWidth;
      const errorRad = Math.max(0.03, (maxX - minX) / 2);

      // (a) Holographic Error Volume Envelope
      const envelope = errorGroup.getObjectByName('screw-error-envelope') as THREE.Mesh;
      if (envelope) {
        envelope.position.set((minX + maxX) / 2, 0.8, 0);
        envelope.scale.set(Math.max(rad * 1.12, errorRad), 1.0, Math.max(rad * 1.12, errorRad));
        envelope.visible = true;
      }

      // (b) 3D Tolerance Bracket & Limits (In-place BufferAttribute mutation)
      const setLineX = (lineName: string, x1: number, x2: number) => {
        const l = errorGroup.getObjectByName(lineName) as THREE.Line;
        if (!l) return;
        const attr = l.geometry.getAttribute('position') as THREE.BufferAttribute;
        if (!attr) return;
        const arr = attr.array as Float32Array;
        arr[0] = x1;
        arr[3] = x2;
        attr.needsUpdate = true;
        l.geometry.computeBoundingSphere();
      };
      setLineX('screw-bracket-axis', minX, maxX);
      setLineX('screw-bracket-min', minX, minX);
      setLineX('screw-bracket-max', maxX, maxX);
      setLineX('screw-bracket-nom', nomX, nomX);

      // (c) 3D Angular Uncertainty Wedge / Arc aligned with thimble bevel edge (X = 0.6 + apparentDisp)
      const arcMesh = errorGroup.getObjectByName('screw-angular-arc') as THREE.Mesh;
      if (arcMesh) {
        const angularDeltaRad = Math.min(Math.PI, (deltaD / Math.max(0.01, pitch)) * 2 * Math.PI);
        arcMesh.position.set(0.6 + apparentDisp, 0.8, 0);
        arcMesh.rotation.x = 0;
        arcMesh.rotation.y = Math.PI / 2;
        arcMesh.rotation.z = -angularDeltaRad;
        arcMesh.scale.set(1, 1, Math.max(0.1, (angularDeltaRad * 2) / (Math.PI / 4)));
        arcMesh.visible = true;
      }

      // (d) Repeated Measurement Sample Scatter Dots
      const sampleGroup = errorGroup.getObjectByName('screw-sample-dots');
      if (sampleGroup) {
        const nTrials = Math.min(10, Math.max(1, Math.round(sampleTrials)));
        for (let i = 0; i < 10; i++) {
          const dot = sampleGroup.getObjectByName(`screw-sample-dot-${i}`);
          if (dot) {
            if (i < nTrials) {
              const u1 = ((i * 37 + 17) % 100) / 100;
              const u2 = ((i * 59 + 29) % 100) / 100;
              const normalZ = Math.cos(2 * Math.PI * u1) * Math.sqrt(-2 * Math.log(Math.max(0.05, u2))) * 0.42;
              const clampedZ = Math.max(-1, Math.min(1, normalZ));
              const dotX = nomX + clampedZ * deltaDScaled;
              const dotY = 0.8 + ((i % 5) - 2) * 0.35;
              const dotZ = ((Math.floor(i / 5) % 2 === 0 ? 1 : -1) * (rad * 0.5));

              dot.position.set(dotX, dotY, dotZ);
              dot.visible = true;
            } else {
              dot.visible = false;
            }
          }
        }
      }

      // (e) Dynamic 3D Floating Precision & Tolerance Label
      const relErrorPct = ((deltaD / Math.max(0.01, objectThickness)) * 100);
      const labelText = `d = (${objectThickness.toFixed(3)} ± ${deltaD.toFixed(3)}) mm  [${(objectThickness - deltaD).toFixed(3)} ↔ ${(objectThickness + deltaD).toFixed(3)} mm] • ±${relErrorPct.toFixed(2)}%`;
      const labelColor = relErrorPct < 0.5 ? '#10b981' : relErrorPct < 2.0 ? '#38bdf8' : '#ec4899';
      this.updateArrowLabel(
        'screw-error-label',
        labelText,
        labelColor,
        new THREE.Vector3(-3.3 + realWidth / 2, 2.3, 0.4),
        ctx.showLabels
      );
    }
  }

  // ==========================================
  // 14. CIRCULAR MOTION & BANKING OF ROADS
  // ==========================================
  private setupCircularMotion(ctx: SimRenderContext) {
    const { theta = 20, radius = 35 } = ctx.params;
    const radBank = (theta * Math.PI) / 180;

    // 1. Banked Track Group
    const roadGroup = new THREE.Group();
    roadGroup.name = 'banked-road-group';
    (roadGroup as any).userData = { lastTheta: theta, lastRadius: radius };

    // Build initial conical banked track meshes
    this.buildBankedTrack(roadGroup, radius, radBank);
    this.objectsGroup.add(roadGroup);

    // 2. Surrounding Ground & Stadium Floor
    const groundGeo = new THREE.PlaneGeometry(60, 60);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x09090b,
      roughness: 0.9,
      metalness: 0.1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -3.0;
    ground.name = 'banked-ground';
    this.objectsGroup.add(ground);

    // Center Radius Origin Pillar
    const pillarGeo = new THREE.CylinderGeometry(0.3, 0.4, 3.5, 16);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(0, -1.25, 0);
    pillar.name = 'center-pillar';
    this.objectsGroup.add(pillar);

    // 3. High-Precision Articulated 3D Sports Vehicle & Ragdoll Driver
    const carGroup = new THREE.Group();
    carGroup.name = 'circular-car-group';

    // Aerodynamic Chassis (Electric Blue Metallic)
    const chassisGeo = new THREE.BoxGeometry(2.4, 0.55, 1.3);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      metalness: 0.85,
      roughness: 0.2,
    });
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.name = 'car-chassis';
    chassis.position.y = 0.35;
    carGroup.add(chassis);

    // Hood scoop & aerodynamic front nose
    const noseGeo = new THREE.ConeGeometry(0.65, 0.8, 4);
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, metalness: 0.9, roughness: 0.15 });
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.rotation.z = -Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.position.set(1.45, 0.28, 0);
    carGroup.add(nose);

    // Headlights (Dual LED glow)
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.8,
    });
    const hlGeo = new THREE.BoxGeometry(0.12, 0.14, 0.25);
    const hlL = new THREE.Mesh(hlGeo, headlightMat);
    hlL.position.set(1.22, 0.38, 0.45);
    carGroup.add(hlL);
    const hlR = new THREE.Mesh(hlGeo, headlightMat);
    hlR.position.set(1.22, 0.38, -0.45);
    carGroup.add(hlR);

    // Racing Stripes along hood
    const stripeGeo = new THREE.BoxGeometry(2.45, 0.56, 0.22);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 0.36, 0);
    carGroup.add(stripe);

    // Windshield & Cockpit
    const glassGeo = new THREE.BoxGeometry(0.95, 0.45, 1.1);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.1,
      metalness: 0.9,
      transparent: true,
      opacity: 0.82,
    });
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(-0.2, 0.75, 0);
    carGroup.add(glass);

    // Rear Downforce Spoiler
    const spoilerGeo = new THREE.BoxGeometry(0.35, 0.08, 1.45);
    const spoilerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 });
    const spoiler = new THREE.Mesh(spoilerGeo, spoilerMat);
    spoiler.position.set(-1.1, 0.92, 0);
    carGroup.add(spoiler);

    // Spoiler Struts
    const strutGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8);
    const strutL = new THREE.Mesh(strutGeo, spoilerMat);
    strutL.position.set(-1.1, 0.72, 0.45);
    carGroup.add(strutL);
    const strutR = new THREE.Mesh(strutGeo, spoilerMat);
    strutR.position.set(-1.1, 0.72, -0.45);
    carGroup.add(strutR);

    // 4 Articulated Rotating Wheels with Treads & Chrome Hubs
    // Note: wheel radius = 0.32, centered at y = 0.32, so tire bottom rests exactly at local y = 0
    const wheelPositions = [
      { name: 'wheel-fl', x: 0.75, z: 0.72, isFront: true },
      { name: 'wheel-fr', x: 0.75, z: -0.72, isFront: true },
      { name: 'wheel-rl', x: -0.75, z: 0.72, isFront: false },
      { name: 'wheel-rr', x: -0.75, z: -0.72, isFront: false },
    ];

    const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 24);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95, metalness: 0.1 });
    const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.25, 16);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1 });

    wheelPositions.forEach((wp) => {
      const wheelAssembly = new THREE.Group();
      wheelAssembly.name = wp.name;
      wheelAssembly.position.set(wp.x, 0.32, wp.z);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.rotation.x = Math.PI / 2;
      wheelAssembly.add(tire);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.rotation.x = Math.PI / 2;
      wheelAssembly.add(rim);

      // Wheel spoke cross
      const spokeGeo = new THREE.BoxGeometry(0.38, 0.05, 0.26);
      const spokeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const spoke1 = new THREE.Mesh(spokeGeo, spokeMat);
      wheelAssembly.add(spoke1);

      carGroup.add(wheelAssembly);
    });

    // Articulated Ragdoll Driver Mannequin (Sitting inside cockpit)
    const ragdollDriver = new THREE.Group();
    ragdollDriver.name = 'driver-ragdoll';
    ragdollDriver.position.set(-0.15, 0.55, 0);

    // Torso / Suit (Orange Racing Suit)
    const torsoGeo = new THREE.BoxGeometry(0.38, 0.48, 0.34);
    const suitMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.2 });
    const torso = new THREE.Mesh(torsoGeo, suitMat);
    torso.name = 'driver-torso';
    torso.position.y = 0.24;
    ragdollDriver.add(torso);

    // Harness Straps
    const harnessGeo = new THREE.BoxGeometry(0.4, 0.49, 0.06);
    const harnessMat = new THREE.MeshBasicMaterial({ color: 0x18181b });
    const harness = new THREE.Mesh(harnessGeo, harnessMat);
    harness.position.set(0, 0.24, 0.16);
    ragdollDriver.add(harness);

    // Articulated Helmet / Head with Visor
    const headGroup = new THREE.Group();
    headGroup.name = 'driver-head-group';
    headGroup.position.set(0, 0.54, 0);

    const helmetGeo = new THREE.SphereGeometry(0.2, 20, 20);
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 });
    const helmet = new THREE.Mesh(helmetGeo, helmetMat);
    headGroup.add(helmet);

    // Glossy Visor
    const visorGeo = new THREE.BoxGeometry(0.18, 0.08, 0.22);
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.05, metalness: 0.98 });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0.12, 0.02, 0);
    headGroup.add(visor);

    ragdollDriver.add(headGroup);

    // Articulated Arms holding steering wheel
    const armGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.32, 12);
    const armMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 });

    const armL = new THREE.Mesh(armGeo, armMat);
    armL.position.set(0.16, 0.26, 0.2);
    armL.rotation.z = -Math.PI / 3;
    armL.rotation.x = Math.PI / 6;
    ragdollDriver.add(armL);

    const armR = new THREE.Mesh(armGeo, armMat);
    armR.position.set(0.16, 0.26, -0.2);
    armR.rotation.z = -Math.PI / 3;
    armR.rotation.x = -Math.PI / 6;
    ragdollDriver.add(armR);

    carGroup.add(ragdollDriver);
    this.objectsGroup.add(carGroup);

    // 4. Dynamic Tire Smoke Particles for Drift / Skid
    const smokeGroup = new THREE.Group();
    smokeGroup.name = 'skid-smoke-group';
    for (let i = 0; i < 16; i++) {
      const pGeo = new THREE.SphereGeometry(0.15, 8, 8);
      const pMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
      });
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.name = `smoke-p-${i}`;
      smokeGroup.add(pMesh);
    }
    this.objectsGroup.add(smokeGroup);

    // 5. High-Contrast Physical Force & Velocity Vectors
    this.createArrow('circ-v-arrow', 0x22c55e);
    this.createArrow('circ-fc-arrow', 0xef4444);
    this.createArrow('circ-n-arrow', 0x38bdf8);
    this.createArrow('circ-mg-arrow', 0xf59e0b);
    this.createArrow('circ-fric-arrow', 0xf43f5e);
  }

  // Helper to build 3D conical banked track with curbs, dashed center line, barrier & foundation
  private buildBankedTrack(group: THREE.Group, radiusVal: number, radBank: number) {
    // Clear old children if any
    while (group.children.length > 0) {
      this.disposeObject(group.children[0]);
      group.remove(group.children[0]);
    }

    const R_vis = Math.max(5.5, Math.min(10.0, radiusVal * 0.22));
    const trackWidth = 4.2;
    const R_in = R_vis - trackWidth / 2;
    const R_out = R_vis + trackWidth / 2;
    const segments = 96;

    // 1. Banked Asphalt Track Geometry
    // Surface elevation: y(r) = (r - R_vis) * sin(radBank)
    const posList: number[] = [];
    const normList: number[] = [];
    const uvList: number[] = [];
    const indexList: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const alpha = (i / segments) * Math.PI * 2;
      const cosA = Math.cos(alpha);
      const sinA = Math.sin(alpha);

      // Inner vertex
      const yIn = - (trackWidth / 2) * Math.sin(radBank);
      const xIn = R_in * cosA;
      const zIn = R_in * sinA;

      // Outer vertex
      const yOut = (trackWidth / 2) * Math.sin(radBank);
      const xOut = R_out * cosA;
      const zOut = R_out * sinA;

      // Surface normal: tilted inwards toward center by radBank
      // Up vector: (-cosA * sin(radBank), cos(radBank), -sinA * sin(radBank))
      const nx = -cosA * Math.sin(radBank);
      const ny = Math.cos(radBank);
      const nz = -sinA * Math.sin(radBank);
      const normLen = Math.hypot(nx, ny, nz) || 1;

      posList.push(xIn, yIn, zIn);
      normList.push(nx / normLen, ny / normLen, nz / normLen);
      uvList.push(0, i / segments * 12);

      posList.push(xOut, yOut, zOut);
      normList.push(nx / normLen, ny / normLen, nz / normLen);
      uvList.push(1, i / segments * 12);

      if (i < segments) {
        const v0 = i * 2;
        const v1 = i * 2 + 1;
        const v2 = (i + 1) * 2;
        const v3 = (i + 1) * 2 + 1;
        indexList.push(v0, v2, v1);
        indexList.push(v1, v2, v3);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(posList, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normList, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvList, 2));
    roadGeo.setIndex(indexList);

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.75,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.name = 'banked-road-asphalt';
    group.add(roadMesh);

    // 2. Apex Racing Kerbs (Alternating Red and White Kerb Tiles)
    const innerKerbMatRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const innerKerbMatWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const numKerbs = 48;

    for (let k = 0; k < numKerbs; k++) {
      const a0 = (k / numKerbs) * Math.PI * 2;
      const a1 = ((k + 1) / numKerbs) * Math.PI * 2;
      const kMat = k % 2 === 0 ? innerKerbMatRed : innerKerbMatWhite;

      // Inner Kerb (Width = 0.35)
      const kInGeo = new THREE.BufferGeometry();
      const kInPos = [
        (R_in - 0.35) * Math.cos(a0), - (trackWidth / 2 + 0.35) * Math.sin(radBank) + 0.02, (R_in - 0.35) * Math.sin(a0),
        R_in * Math.cos(a0), - (trackWidth / 2) * Math.sin(radBank) + 0.02, R_in * Math.sin(a0),
        (R_in - 0.35) * Math.cos(a1), - (trackWidth / 2 + 0.35) * Math.sin(radBank) + 0.02, (R_in - 0.35) * Math.sin(a1),

        (R_in - 0.35) * Math.cos(a1), - (trackWidth / 2 + 0.35) * Math.sin(radBank) + 0.02, (R_in - 0.35) * Math.sin(a1),
        R_in * Math.cos(a0), - (trackWidth / 2) * Math.sin(radBank) + 0.02, R_in * Math.sin(a0),
        R_in * Math.cos(a1), - (trackWidth / 2) * Math.sin(radBank) + 0.02, R_in * Math.sin(a1),
      ];
      kInGeo.setAttribute('position', new THREE.Float32BufferAttribute(kInPos, 3));
      kInGeo.computeVertexNormals();
      group.add(new THREE.Mesh(kInGeo, kMat));

      // Outer Kerb (Width = 0.35)
      const kOutGeo = new THREE.BufferGeometry();
      const kOutPos = [
        R_out * Math.cos(a0), (trackWidth / 2) * Math.sin(radBank) + 0.02, R_out * Math.sin(a0),
        (R_out + 0.35) * Math.cos(a0), (trackWidth / 2 + 0.35) * Math.sin(radBank) + 0.02, (R_out + 0.35) * Math.sin(a0),
        R_out * Math.cos(a1), (trackWidth / 2) * Math.sin(radBank) + 0.02, R_out * Math.sin(a1),

        R_out * Math.cos(a1), (trackWidth / 2) * Math.sin(radBank) + 0.02, R_out * Math.sin(a1),
        (R_out + 0.35) * Math.cos(a0), (trackWidth / 2 + 0.35) * Math.sin(radBank) + 0.02, (R_out + 0.35) * Math.sin(a0),
        (R_out + 0.35) * Math.cos(a1), (trackWidth / 2 + 0.35) * Math.sin(radBank) + 0.02, (R_out + 0.35) * Math.sin(a1),
      ];
      kOutGeo.setAttribute('position', new THREE.Float32BufferAttribute(kOutPos, 3));
      kOutGeo.computeVertexNormals();
      group.add(new THREE.Mesh(kOutGeo, kMat));
    }

    // 3. Dashed Center Line along R_vis
    const numDashes = 32;
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    for (let d = 0; d < numDashes; d += 2) {
      const a0 = (d / numDashes) * Math.PI * 2;
      const a1 = ((d + 1) / numDashes) * Math.PI * 2;
      const dashGeo = new THREE.BufferGeometry();
      const dPos = [
        (R_vis - 0.08) * Math.cos(a0), 0.02, (R_vis - 0.08) * Math.sin(a0),
        (R_vis + 0.08) * Math.cos(a0), 0.02, (R_vis + 0.08) * Math.sin(a0),
        (R_vis - 0.08) * Math.cos(a1), 0.02, (R_vis - 0.08) * Math.sin(a1),

        (R_vis - 0.08) * Math.cos(a1), 0.02, (R_vis - 0.08) * Math.sin(a1),
        (R_vis + 0.08) * Math.cos(a0), 0.02, (R_vis + 0.08) * Math.sin(a0),
        (R_vis + 0.08) * Math.cos(a1), 0.02, (R_vis + 0.08) * Math.sin(a1),
      ];
      dashGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
      dashGeo.computeVertexNormals();
      group.add(new THREE.Mesh(dashGeo, dashMat));
    }

    // 4. Outer Concrete Barrier / Guardrail Wall
    const barrierR = R_out + 0.4;
    const barrierHeight = 0.8;
    const bPosList: number[] = [];
    const bIdxList: number[] = [];
    const yB_base = (trackWidth / 2 + 0.4) * Math.sin(radBank);

    for (let i = 0; i <= segments; i++) {
      const alpha = (i / segments) * Math.PI * 2;
      const bx = barrierR * Math.cos(alpha);
      const bz = barrierR * Math.sin(alpha);
      bPosList.push(bx, yB_base, bz);
      bPosList.push(bx, yB_base + barrierHeight, bz);

      if (i < segments) {
        const v0 = i * 2;
        const v1 = i * 2 + 1;
        const v2 = (i + 1) * 2;
        const v3 = (i + 1) * 2 + 1;
        bIdxList.push(v0, v2, v1);
        bIdxList.push(v1, v2, v3);
      }
    }
    const barrierGeo = new THREE.BufferGeometry();
    barrierGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPosList, 3));
    barrierGeo.setIndex(bIdxList);
    barrierGeo.computeVertexNormals();
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.6,
      metalness: 0.3,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(barrierGeo, barrierMat));

    // 5. Solid Architectural Foundation / Earth Embankment
    const fPosList: number[] = [];
    const fIdxList: number[] = [];
    const groundY = -3.0;

    for (let i = 0; i <= segments; i++) {
      const alpha = (i / segments) * Math.PI * 2;
      const cosA = Math.cos(alpha);
      const sinA = Math.sin(alpha);

      // Outer top
      fPosList.push(barrierR * cosA, yB_base, barrierR * sinA);
      // Outer ground base
      fPosList.push((barrierR + 1.2) * cosA, groundY, (barrierR + 1.2) * sinA);

      if (i < segments) {
        const v0 = i * 2;
        const v1 = i * 2 + 1;
        const v2 = (i + 1) * 2;
        const v3 = (i + 1) * 2 + 1;
        fIdxList.push(v0, v2, v1);
        fIdxList.push(v1, v2, v3);
      }
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPosList, 3));
    fGeo.setIndex(fIdxList);
    fGeo.computeVertexNormals();
    const fMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.9,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(fGeo, fMat));
  }

  private updateCircularMotion(ctx: SimRenderContext) {
    const { radius = 35, velocity = 18, theta = 20, mu = 0.35 } = ctx.params;
    const g = 9.8;
    const radBank = (theta * Math.PI) / 180;
    const tanT = Math.tan(radBank);

    // 1. Check if track needs geometry rebuild due to parameter change
    const roadGroup = this.objectsGroup.getObjectByName('banked-road-group') as THREE.Group;
    if (roadGroup) {
      const uData = (roadGroup as any).userData || {};
      if (uData.lastTheta !== theta || uData.lastRadius !== radius) {
        uData.lastTheta = theta;
        uData.lastRadius = radius;
        this.buildBankedTrack(roadGroup, radius, radBank);
      }
    }

    // 2. Real-Life Critical Physics & Frictional Limits
    // v0: Optimum speed (zero lateral friction needed)
    const v0 = Math.sqrt(Math.max(0, radius * g * tanT));
    // vMax: Maximum speed before skidding outwards
    const denomMax = Math.max(0.01, 1 - mu * tanT);
    const vMax = Math.sqrt(Math.max(0, radius * g * ((tanT + mu) / denomMax)));
    // vMin: Minimum speed before slipping inwards (if tan theta > mu)
    const vMin = tanT > mu ? Math.sqrt(Math.max(0, radius * g * ((tanT - mu) / Math.max(0.01, 1 + mu * tanT)))) : 0;

    // Viewport scaling for 3D track radius
    const R_vis = Math.max(5.5, Math.min(10.0, radius * 0.22));

    // Dynamic Lateral Drift & Skid Physics
    let driftOffset = 0;
    let oversteerYaw = 0;
    let isSkidding = false;

    if (velocity > vMax) {
      isSkidding = true;
      const speedExcess = velocity - vMax;
      driftOffset = Math.min(1.4, speedExcess * 0.18);
      oversteerYaw = -Math.min(0.25, speedExcess * 0.04);
    } else if (velocity < vMin && vMin > 0) {
      const speedDeficit = vMin - velocity;
      driftOffset = -Math.min(1.2, speedDeficit * 0.18);
      oversteerYaw = Math.min(0.15, speedDeficit * 0.03);
    }

    // Effective car radius on the banked cone
    const r_car = R_vis + driftOffset;

    // Azimuthal angle around the circular track
    const angularSpeed = velocity / radius;
    const angle = ctx.simTime * angularSpeed * 0.5;

    // 3. Exact 3D Banked Surface Coordinates
    // Surface elevation: y(r) = (r - R_vis) * sin(radBank)
    const x = r_car * Math.cos(angle);
    const z = r_car * Math.sin(angle);
    const y = (r_car - R_vis) * Math.sin(radBank);

    // 4. Exact Orthonormal Orientation Matrix on Banked Incline
    // Forward direction along circular track tangent + oversteer yaw
    const tangentDir = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).normalize();
    // Upward Road Normal: tilted toward center (0,0,0) by radBank
    const normalDir = new THREE.Vector3(
      -Math.cos(angle) * Math.sin(radBank),
      Math.cos(radBank),
      -Math.sin(angle) * Math.sin(radBank)
    ).normalize();
    // Slope Vector (lateral uphill toward outer rim)
    const slopeDir = new THREE.Vector3(
      Math.cos(angle) * Math.cos(radBank),
      Math.sin(radBank),
      Math.sin(angle) * Math.cos(radBank)
    ).normalize();

    // Combine with oversteer yaw
    const fwdDir = new THREE.Vector3()
      .copy(tangentDir)
      .multiplyScalar(Math.cos(oversteerYaw))
      .add(slopeDir.clone().multiplyScalar(Math.sin(oversteerYaw)))
      .normalize();
    const leftDir = new THREE.Vector3().crossVectors(normalDir, fwdDir).normalize();

    const carGroup = this.objectsGroup.getObjectByName('circular-car-group');
    if (carGroup) {
      // Placing carGroup at (x, y, z) places the bottom of all 4 tires (local y = 0)
      // in 100% continuous, flush contact with the asphalt surface!
      carGroup.position.set(x, y, z);

      const rotMat = new THREE.Matrix4();
      // Local coordinate system: +X is Forward, +Y is Up (Normal), +Z is Left
      rotMat.makeBasis(fwdDir, normalDir, leftDir);
      carGroup.quaternion.setFromRotationMatrix(rotMat);

      // Wheel Rotation Physics (omega_wheel = velocity / r_wheel)
      const wheelAngularSpeed = (velocity / 0.32) * 0.5;
      const wheelRotAngle = ctx.simTime * wheelAngularSpeed;

      ['wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr'].forEach((wName) => {
        const wheel = carGroup.getObjectByName(wName);
        if (wheel) {
          wheel.rotation.z = -wheelRotAngle;
          // Front steering articulation (steers into turn + counter-steer if skidding)
          if (wName.includes('f')) {
            wheel.rotation.y = -0.12 - oversteerYaw * 1.8;
          }
        }
      });

      // 5. Articulated Ragdoll Driver & Real-Life G-Force Physics
      // Net lateral acceleration in car's non-inertial frame: a_lat = (v^2/R)*cos(theta) - g*sin(theta)
      const a_c = (velocity * velocity) / Math.max(1, radius);
      const a_lat = a_c * Math.cos(radBank) - g * Math.sin(radBank);

      // Inertial roll: at optimum speed v = v0, a_lat = 0, so driver sits perfectly upright!
      // If v > v0, driver feels centrifugal push outward and leans right (+Z in car frame).
      // If v < v0, driver leans left down the bank.
      const inertialTilt = Math.max(-0.45, Math.min(0.45, a_lat * 0.04));

      const driverTorso = carGroup.getObjectByName('driver-torso');
      if (driverTorso) {
        driverTorso.rotation.x = inertialTilt;
        driverTorso.rotation.y = -0.05;
        driverTorso.rotation.z = Math.sin(ctx.simTime * 14) * 0.02; // Engine vibration
      }

      const driverHead = carGroup.getObjectByName('driver-head-group');
      if (driverHead) {
        driverHead.rotation.x = inertialTilt * 1.4;
        driverHead.rotation.y = -0.15; // Looks through the apex of the curve
      }

      // Chassis suspension body-roll under cornering load
      const chassis = carGroup.getObjectByName('car-chassis');
      if (chassis) {
        chassis.rotation.x = inertialTilt * 0.15;
      }
    }

    // 6. Dynamic Tire Smoke Particles when Skidding
    const smokeGroup = this.objectsGroup.getObjectByName('skid-smoke-group');
    if (smokeGroup) {
      smokeGroup.children.forEach((pMesh: any, idx) => {
        if (isSkidding) {
          const tOffset = (ctx.simTime * 6 + idx * 0.4) % 2.0;
          const trailAngle = angle - tOffset * 0.4;
          const trailX = (r_car + (Math.random() - 0.5) * 0.3) * Math.cos(trailAngle);
          const trailZ = (r_car + (Math.random() - 0.5) * 0.3) * Math.sin(trailAngle);
          const trailY = (r_car - R_vis) * Math.sin(radBank) + tOffset * 0.35 + 0.1;

          pMesh.position.set(trailX, trailY, trailZ);
          pMesh.scale.setScalar(0.6 + tOffset * 1.2);
          pMesh.material.opacity = Math.max(0, 0.7 - tOffset * 0.35);
          pMesh.visible = true;
        } else {
          pMesh.visible = false;
          pMesh.material.opacity = 0;
        }
      });
    }

    // 7. Physical Force Vectors (Free Body Diagram in 3D)
    // Anchored at the car's center of mass
    const carPos = new THREE.Vector3(x, y, z).add(normalDir.clone().multiplyScalar(0.45));

    // Tangential Velocity Vector (Green)
    const vArrow = this.vectorGroup.getObjectByName('circ-v-arrow') as THREE.ArrowHelper;
    if (vArrow) {
      vArrow.position.copy(carPos);
      vArrow.setDirection(fwdDir);
      const vLen = Math.min(5.5, velocity * 0.18 + 0.8);
      vArrow.setLength(vLen, 0.4, 0.2);
      this.updateArrowLabel(
        'circ-v-arrow',
        `v = ${velocity.toFixed(1)} m/s`,
        '#22c55e',
        carPos.clone().add(fwdDir.clone().multiplyScalar(vLen + 0.6)),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Centripetal Acceleration Vector (Red: pointing horizontally towards center)
    const fcArrow = this.vectorGroup.getObjectByName('circ-fc-arrow') as THREE.ArrowHelper;
    if (fcArrow) {
      fcArrow.position.copy(carPos);
      const centerDir = new THREE.Vector3(-Math.cos(angle), 0, -Math.sin(angle)).normalize();
      fcArrow.setDirection(centerDir);
      const a_c_val = (velocity * velocity) / radius;
      const fcLen = Math.min(5.2, a_c_val * 0.25 + 0.8);
      fcArrow.setLength(fcLen, 0.4, 0.2);
      this.updateArrowLabel(
        'circ-fc-arrow',
        `a_c = ${a_c_val.toFixed(1)} m/s²`,
        '#ef4444',
        carPos.clone().add(centerDir.clone().multiplyScalar(fcLen + 0.7)),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Normal Reaction Vector (Sky Blue: perpendicular to banked surface)
    const nArrow = this.vectorGroup.getObjectByName('circ-n-arrow') as THREE.ArrowHelper;
    if (nArrow) {
      nArrow.position.copy(carPos);
      nArrow.setDirection(normalDir);
      nArrow.setLength(2.6, 0.4, 0.2);
      this.updateArrowLabel(
        'circ-n-arrow',
        'Normal Force N',
        '#38bdf8',
        carPos.clone().add(normalDir.clone().multiplyScalar(3.0)),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Weight mg Vector (Amber: straight down)
    const mgArrow = this.vectorGroup.getObjectByName('circ-mg-arrow') as THREE.ArrowHelper;
    if (mgArrow) {
      mgArrow.position.copy(carPos);
      const downDir = new THREE.Vector3(0, -1, 0);
      mgArrow.setDirection(downDir);
      mgArrow.setLength(2.2, 0.4, 0.2);
      this.updateArrowLabel(
        'circ-mg-arrow',
        'Weight mg',
        '#f59e0b',
        carPos.clone().add(new THREE.Vector3(0, -2.6, 0)),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Lateral Friction Force Vector (Rose)
    // Points down the slope if v > v0, or up the slope if v < v0
    const fricArrow = this.vectorGroup.getObjectByName('circ-fric-arrow') as THREE.ArrowHelper;
    if (fricArrow) {
      fricArrow.position.copy(carPos);
      const speedDiff = velocity - v0;
      if (Math.abs(speedDiff) > 0.4) {
        // Friction direction along banked slope
        const fricDir = speedDiff > 0 ? slopeDir.clone().negate() : slopeDir.clone();
        fricArrow.setDirection(fricDir);
        const fricLen = Math.min(3.5, Math.abs(speedDiff) * 0.25 + 0.6);
        fricArrow.setLength(fricLen, 0.35, 0.18);
        fricArrow.visible = ctx.showVectors;
        this.updateArrowLabel(
          'circ-fric-arrow',
          speedDiff > 0 ? 'Friction f_s (Inward)' : 'Friction f_s (Outward)',
          '#f43f5e',
          carPos.clone().add(fricDir.clone().multiplyScalar(fricLen + 0.6)),
          ctx.showLabels && ctx.showVectors
        );
      } else {
        // Optimum speed: zero friction needed!
        fricArrow.visible = false;
        this.updateArrowLabel(
          'circ-fric-arrow',
          'f_s ≈ 0 (Optimum Speed)',
          '#10b981',
          carPos.clone().add(normalDir.clone().multiplyScalar(1.5)),
          ctx.showLabels && ctx.showVectors
        );
      }
    }
  }

  // ==========================================
  // 15. PURE ROLLING MOTION ON INCLINE
  // ==========================================
  private setupPureRolling(ctx: SimRenderContext) {
    const rollingGroup = new THREE.Group();
    rollingGroup.name = 'rolling-group';

    // 1. Dynamic Incline Board (Slope)
    const boardGroup = new THREE.Group();
    boardGroup.name = 'rolling-incline-board';

    const boardGeo = new THREE.BoxGeometry(13, 0.3, 5.2);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.3,
    });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.name = 'rolling-board-mesh';
    board.position.set(6.5, -0.15, 0); // Origin at top pivot
    boardGroup.add(board);

    // High-contrast yellow runway track lines
    const stripeGeo = new THREE.BoxGeometry(12.8, 0.02, 0.08);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const stripeL = new THREE.Mesh(stripeGeo, stripeMat);
    stripeL.position.set(6.5, 0.01, 1.8);
    boardGroup.add(stripeL);

    const stripeR = new THREE.Mesh(stripeGeo, stripeMat);
    stripeR.position.set(6.5, 0.01, -1.8);
    boardGroup.add(stripeR);

    // Center dash line
    for (let i = 0; i < 12; i++) {
      const dashGeo = new THREE.BoxGeometry(0.5, 0.02, 0.06);
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(0.6 + i * 1.0, 0.01, 0);
      boardGroup.add(dash);
    }

    // Distance tick markers along slope (every 2m)
    for (let i = 1; i <= 6; i++) {
      const tickGeo = new THREE.BoxGeometry(0.06, 0.02, 3.4);
      const tickMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(i * 2.0, 0.01, 0);
      boardGroup.add(tick);
    }

    // Aluminum safety guide rails along sides
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.2 });
    const railGeo = new THREE.BoxGeometry(13, 0.4, 0.15);
    const railL = new THREE.Mesh(railGeo, railMat);
    railL.position.set(6.5, 0.2, 2.52);
    boardGroup.add(railL);

    const railR = new THREE.Mesh(railGeo, railMat);
    railR.position.set(6.5, 0.2, -2.52);
    boardGroup.add(railR);

    rollingGroup.add(boardGroup);

    // 2. Dynamic Wedge Support Mesh (pre-allocated buffer)
    const wedgeGeo = new THREE.BufferGeometry();
    wedgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(54), 3));
    const wedgeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.65,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const wedgeMesh = new THREE.Mesh(wedgeGeo, wedgeMat);
    wedgeMesh.name = 'rolling-wedge-mesh';
    rollingGroup.add(wedgeMesh);

    // Telescoping Screw Jack Support Stand + Pivot Clevis beneath Top Hinge
    const rollJackGroup = new THREE.Group();
    rollJackGroup.name = 'rolling-jack-stand';
    const jackMetalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
    const jackBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 4.8), jackMetalMat);
    jackBase.position.set(0, 0.08, 0);
    rollJackGroup.add(jackBase);
    const jackCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.0, 16), jackMetalMat);
    jackCol.name = 'rolling-jack-column';
    rollJackGroup.add(jackCol);
    [-2.55, 2.55].forEach((zp) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 16), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 }));
      cap.rotation.x = Math.PI / 2;
      cap.name = `rolling-pivot-${zp > 0 ? 'f' : 'b'}`;
      rollJackGroup.add(cap);
    });
    rollingGroup.add(rollJackGroup);

    // 3. Ground Level Horizontal Track (Extension at bottom)
    const groundTrackGeo = new THREE.BoxGeometry(14, 0.15, 5.2);
    const groundTrackMat = new THREE.MeshStandardMaterial({ color: 0x14141e, roughness: 0.7, metalness: 0.2 });
    const groundTrack = new THREE.Mesh(groundTrackGeo, groundTrackMat);
    groundTrack.name = 'rolling-ground-track';
    groundTrack.position.set(7, -0.075, 0);
    rollingGroup.add(groundTrack);

    // End stopper bumper with rubber cushion pad
    const stopperGroup = new THREE.Group();
    stopperGroup.name = 'rolling-end-stopper';
    stopperGroup.position.set(13.85, 0.6, 0);
    const stopMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.5 });
    stopperGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.2, 5.0), stopMat));
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 4.8), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    cushion.position.set(-0.16, 0, 0);
    stopperGroup.add(cushion);
    rollingGroup.add(stopperGroup);

    // 4. Rolling Cylinder Assembly (High-contrast, non-blending multi-texture rigid body)
    const rollerGroup = new THREE.Group();
    rollerGroup.name = 'rolling-cylinder';

    const spinGroup = new THREE.Group();
    spinGroup.name = 'roller-spin-group';

    const R = 1.2;
    const depth = 2.6;

    // Main Cylinder Core (Axis oriented along Z)
    const rollGeo = new THREE.CylinderGeometry(R, R, depth, 36);
    rollGeo.rotateX(Math.PI / 2); // Rotate so circular faces point along ±Z
    const rollMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4, // Anodized Cyan
      metalness: 0.75,
      roughness: 0.2,
    });
    const cylinderCore = new THREE.Mesh(rollGeo, rollMat);
    spinGroup.add(cylinderCore);

    // High-contrast circumferential grip treads (8 evenly spaced ribs around perimeter)
    const numRibs = 8;
    for (let i = 0; i < numRibs; i++) {
      const angle = (i * 2 * Math.PI) / numRibs;
      const ribGeo = new THREE.BoxGeometry(0.12, 0.08, depth + 0.02);
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
      const rib = new THREE.Mesh(ribGeo, ribMat);
      rib.position.set((R - 0.02) * Math.cos(angle), (R - 0.02) * Math.sin(angle), 0);
      rib.rotation.z = angle;
      spinGroup.add(rib);
    }

    // High-contrast 4-Quadrant spoke discs on both circular end caps (±Z)
    [-depth / 2 - 0.01, depth / 2 + 0.01].forEach((zPos, sideIdx) => {
      // Chrome rim ring
      const rimGeo = new THREE.RingGeometry(R * 0.82, R, 32);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.1, side: THREE.DoubleSide });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.z = zPos;
      spinGroup.add(rim);

      // 4 Alternating quadrant sectors (Amber Gold & Dark Slate)
      for (let q = 0; q < 4; q++) {
        const sectorGeo = new THREE.RingGeometry(0.25, R * 0.82, 16, 1, (q * Math.PI) / 2, Math.PI / 2);
        const sectorMat = new THREE.MeshBasicMaterial({
          color: q % 2 === 0 ? 0xf59e0b : 0x0f172a,
          side: THREE.DoubleSide,
        });
        const sector = new THREE.Mesh(sectorGeo, sectorMat);
        sector.position.z = zPos;
        spinGroup.add(sector);
      }

      // Radial spoke arms
      for (let s = 0; s < 4; s++) {
        const spokeGeo = new THREE.BoxGeometry(0.06, R * 1.6, 0.02);
        const spokeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.8, roughness: 0.2 });
        const spoke = new THREE.Mesh(spokeGeo, spokeMat);
        spoke.position.z = zPos + (sideIdx === 0 ? -0.005 : 0.005);
        spoke.rotation.z = (s * Math.PI) / 4;
        spinGroup.add(spoke);
      }
    });

    // Central axle rod with brass end caps
    const axleGeo = new THREE.CylinderGeometry(0.2, 0.2, depth + 0.5, 24);
    axleGeo.rotateX(Math.PI / 2);
    const axleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.1 });
    const axle = new THREE.Mesh(axleGeo, axleMat);
    spinGroup.add(axle);

    rollerGroup.add(spinGroup);

    // Contact shadow beneath rolling cylinder (with depth bias to prevent z-fighting with runway)
    const shadowGeo = new THREE.PlaneGeometry(R * 1.8, depth * 0.9);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
    this.physicsMiddleware.applyDepthBias(shadowMat, -2.0, -4.0);
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.name = 'roller-contact-shadow';
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -R + 0.005;
    rollerGroup.add(contactShadow);

    // Instantaneous Axis of Rotation (IAOR) contact point marker (glowing magenta disc)
    const iaorGeo = new THREE.CylinderGeometry(0.12, 0.12, depth * 0.8, 16);
    iaorGeo.rotateX(Math.PI / 2);
    const iaorMat = new THREE.MeshBasicMaterial({ color: 0xd946ef });
    this.physicsMiddleware.applyDepthBias(iaorMat, -1.0, -2.0);
    const iaorMarker = new THREE.Mesh(iaorGeo, iaorMat);
    iaorMarker.name = 'iaor-marker';
    iaorMarker.position.y = -R;
    rollerGroup.add(iaorMarker);

    rollingGroup.add(rollerGroup);
    this.objectsGroup.add(rollingGroup);

    // Vector Arrows: Velocity v_cm, Static Friction f_s, Normal N, Gravity mg
    this.createArrow('roll-v-arrow', 0x22c55e);
    this.createArrow('roll-fric-arrow', 0xf97316);
    this.createArrow('roll-n-arrow', 0x38bdf8);
    this.createArrow('roll-mg-arrow', 0xef4444);
  }

  private updatePureRolling(ctx: SimRenderContext) {
    const { theta = 30, shapeFactor = 0.5, R = 1.2, mass = 2 } = ctx.params;
    const g = 9.81;

    const roller = this.objectsGroup.getObjectByName('rolling-cylinder');
    const spinGroup = roller?.getObjectByName('roller-spin-group');
    const boardGroup = this.objectsGroup.getObjectByName('rolling-incline-board');
    const wedge = this.objectsGroup.getObjectByName('rolling-wedge-mesh') as THREE.Mesh;
    const jackStand = this.objectsGroup.getObjectByName('rolling-jack-stand');
    const stopper = this.objectsGroup.getObjectByName('rolling-end-stopper');
    const groundTrack = this.objectsGroup.getObjectByName('rolling-ground-track');

    // 1. Compute geometry profile and physics transforms via physics-engine-middleware
    const profile = this.physicsMiddleware.computeInclineProfile(ctx.params, 12.0);
    const { topX, topY, botX, thetaRad, trackLength } = profile;

    // 2. Update Incline Board Position & Slope
    if (boardGroup) {
      boardGroup.position.set(topX, topY, 0);
      boardGroup.rotation.z = -thetaRad;
    }

    if (jackStand) {
      jackStand.position.set(topX, 0, 0);
      const col = jackStand.getObjectByName('rolling-jack-column');
      if (col) {
        const colH = Math.max(0.1, topY);
        col.scale.set(1, colH, 1);
        col.position.set(0, colH / 2, 0);
      }
      const capF = jackStand.getObjectByName('rolling-pivot-f');
      const capB = jackStand.getObjectByName('rolling-pivot-b');
      if (capF) capF.position.set(0, topY, 2.65);
      if (capB) capB.position.set(0, topY, -2.65);
    }

    // 3. Update Ground Track Position & Stopper
    if (groundTrack && stopper) {
      groundTrack.position.set(botX + trackLength / 2, -0.075, 0);
      groundTrack.scale.set(trackLength / 14, 1, 1);
      stopper.position.set(botX + trackLength - 0.15, 0.6, 0);
    }

    // 4. Update Pre-allocated Triangular Wedge Buffer ONLY when theta changes
    if (wedge && wedge.userData.lastTheta !== theta) {
      wedge.userData.lastTheta = theta;
      const posAttr = wedge.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (posAttr && posAttr.array) {
        const arr = posAttr.array as Float32Array;
        const hDepth = 2.5;
        arr.set([
          topX, topY, hDepth,  topX, 0, hDepth,   botX, 0, hDepth,
          topX, topY, -hDepth, botX, 0, -hDepth,  topX, 0, -hDepth,
          topX, topY, hDepth,  topX, topY, -hDepth, topX, 0, -hDepth,
          topX, topY, hDepth,  topX, 0, -hDepth,  topX, 0, hDepth,
          topX, 0, hDepth,     topX, 0, -hDepth,  botX, 0, -hDepth,
          topX, 0, hDepth,     botX, 0, -hDepth,  botX, 0, hDepth,
        ]);
        posAttr.needsUpdate = true;
        wedge.geometry.computeVertexNormals();
        wedge.geometry.computeBoundingSphere();
      }
    }

    // 5. Compute rigorous non-penetration transform via PhysicsEngineMiddleware
    const transform = this.physicsMiddleware.computePureRollingTransform(ctx.params, ctx.simTime);

    if (roller) {
      // Apply exact non-penetration position, orientation, and spin angle
      this.physicsMiddleware.applyTransformToObject(roller, transform, spinGroup);
      
      // Real-time parameter mapping for cylinder radius
      const rScale = R / 1.2;
      roller.scale.set(rScale, rScale, 1);
    }

    // 6. Force & Velocity Vectors + High-Contrast 3D Floating Labels
    const center = transform.position;
    const currentVel = transform.linearVelocity.length();
    const safeR = Math.max(0.01, R || 1.2);
    const omega = currentVel / safeR;
    const currentInclineAngle = -transform.rotation.z;
    const f_s = (shapeFactor / (1 + shapeFactor)) * mass * g * Math.sin(thetaRad);
    const N = mass * g * Math.cos(thetaRad);

    // Velocity Vector (v_cm)
    const vArrow = this.vectorGroup.getObjectByName('roll-v-arrow') as THREE.ArrowHelper;
    if (vArrow) {
      vArrow.position.copy(center);
      const vDir = transform.surfaceTangent.clone();
      vArrow.setDirection(vDir);
      const vLen = Math.min(4.5, Math.max(0.4, currentVel * 0.35 + 0.3));
      vArrow.setLength(vLen, 0.35, 0.18);
      this.updateArrowLabel(
        'roll-v-arrow',
        `v_{cm} = ${currentVel.toFixed(2)} m/s (ω = ${omega.toFixed(1)} rad/s)`,
        '#22c55e',
        center.clone().add(vDir.clone().multiplyScalar(vLen + 0.6)),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Static Friction Vector (f_s) - at contact point
    const fricArrow = this.vectorGroup.getObjectByName('roll-fric-arrow') as THREE.ArrowHelper;
    if (fricArrow) {
      const contactPos = transform.contactPoint;
      fricArrow.position.copy(contactPos);
      if (transform.isOnRamp) {
        fricArrow.visible = ctx.showVectors;
        // Static friction points UP the incline to provide torque opposing sliding
        const fricDir = new THREE.Vector3(-Math.cos(currentInclineAngle), Math.sin(currentInclineAngle), 0);
        fricArrow.setDirection(fricDir);
        fricArrow.setLength(1.8, 0.35, 0.18);
        this.updateArrowLabel(
          'roll-fric-arrow',
          `f_s = ${f_s.toFixed(1)} N (Static Friction, v_{contact} = 0)`,
          '#f97316',
          contactPos.clone().add(fricDir.clone().multiplyScalar(2.2)),
          ctx.showLabels && ctx.showVectors
        );
      } else {
        fricArrow.visible = false;
        this.updateArrowLabel('roll-fric-arrow', '', '#f97316', contactPos, false);
      }
    }

    // Normal Reaction (N)
    const normArrow = this.vectorGroup.getObjectByName('roll-n-arrow') as THREE.ArrowHelper;
    if (normArrow) {
      const contactPos = transform.contactPoint;
      normArrow.position.copy(contactPos);
      const nDir = transform.surfaceNormal.clone();
      normArrow.setDirection(nDir);
      normArrow.setLength(2.2, 0.35, 0.18);
      this.updateArrowLabel(
        'roll-n-arrow',
        `N = ${(transform.isOnRamp ? N : mass * g).toFixed(1)} N`,
        '#38bdf8',
        contactPos.clone().add(nDir.clone().multiplyScalar(2.5)),
        ctx.showLabels && ctx.showVectors
      );
    }

    // Gravity (mg)
    const mgArrow = this.vectorGroup.getObjectByName('roll-mg-arrow') as THREE.ArrowHelper;
    if (mgArrow) {
      mgArrow.position.copy(center);
      mgArrow.setDirection(new THREE.Vector3(0, -1, 0));
      mgArrow.setLength(2.4, 0.35, 0.18);
      this.updateArrowLabel(
        'roll-mg-arrow',
        `mg = ${(mass * g).toFixed(1)} N`,
        '#ef4444',
        new THREE.Vector3(center.x, center.y - 2.8, center.z),
        ctx.showLabels && ctx.showVectors
      );
    }
  }

  // ==========================================
  // 16. ELECTROMAGNETIC INDUCTION (FARADAY-LENZ EXPERIMENTAL APPARATUS)
  // ==========================================
  private setupEMI(ctx: SimRenderContext) {
    const emiGroup = new THREE.Group();
    emiGroup.name = 'emi-apparatus-group';

    // 1. Heavy Laboratory Optical Rail Track
    const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.2 });
    const trackGeo = new THREE.BoxGeometry(18, 0.4, 4.0);
    const track = new THREE.Mesh(trackGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }));
    track.position.set(0, -3.2, 0);
    emiGroup.add(track);

    // Dual Chrome Guide Rails
    [-1.2, 1.2].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 17.5, 16), railMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, -2.95, rz);
      emiGroup.add(rail);
    });

    // Millimeter distance scale along track
    for (let i = -8; i <= 8; i += 2) {
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.02, 2.2),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      tick.position.set(i, -2.98, 0);
      emiGroup.add(tick);
    }

    // 2. High-Precision Solenoid Induction Coil Assembly (Fixed at x = -3.5)
    const solGroup = new THREE.Group();
    solGroup.name = 'emi-solenoid-assembly';
    solGroup.position.set(-3.5, 0, 0);

    // Acrylic core tube (transparent bobbin)
    const bobbinMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.9,
      opacity: 0.35,
      transparent: true,
      roughness: 0.1,
    });
    const bobbinTube = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 5.6, 32, 1, true), bobbinMat);
    bobbinTube.rotation.z = Math.PI / 2;
    solGroup.add(bobbinTube);

    // End Flanges (Acrylic bobbin rims)
    [-2.8, 2.8].forEach((fx) => {
      const flange = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.25, 16, 32), bobbinMat);
      flange.rotation.y = Math.PI / 2;
      flange.position.set(fx, 0, 0);
      solGroup.add(flange);
    });

    // Heavy Stanchion Base
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const stand = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.8, 3.2), standMat);
    stand.position.set(0, -2.5, 0);
    solGroup.add(stand);

    // Tightly wound enameled copper magnet wire turns
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.15 });
    const numTurns = 20;
    for (let i = 0; i < numTurns; i++) {
      const xPos = -2.5 + (i * 5.0) / (numTurns - 1);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.08, 12, 36), copperMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(xPos, 0, 0);
      solGroup.add(ring);
    }

    // Brass Binding Post Terminals (Red & Black)
    const termRed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.6, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.8 })
    );
    termRed.position.set(-1.2, 2.4, 1.2);
    solGroup.add(termRed);

    const termBlack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.6, 16),
      new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.8 })
    );
    termBlack.position.set(1.2, 2.4, 1.2);
    solGroup.add(termBlack);

    emiGroup.add(solGroup);

    // 3. Motorized Magnetic Slider Carriage & High-Fidelity AlNiCo Bar Magnet
    const sliderGroup = new THREE.Group();
    sliderGroup.name = 'bar-magnet-slider-group';

    // Slider base on rails
    const sliderBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.5, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.25 })
    );
    sliderBase.position.set(0, -2.6, 0);
    sliderGroup.add(sliderBase);

    // Magnet Support Stanchion
    const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.5, 16), postMat);
    post.position.set(0, -1.3, 0);
    sliderGroup.add(post);

    // Cylindrical AlNiCo Bar Magnet (North - Red, South - Blue)
    const northGeo = new THREE.CylinderGeometry(0.85, 0.85, 2.2, 28);
    northGeo.rotateZ(Math.PI / 2);
    const northMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.7, roughness: 0.2 });
    const northMesh = new THREE.Mesh(northGeo, northMat);
    northMesh.position.set(-1.1, 0, 0);
    sliderGroup.add(northMesh);

    // Chrome North Pole Face Plate
    const nFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 0.1, 28),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1 })
    );
    nFace.rotation.z = Math.PI / 2;
    nFace.position.set(-2.2, 0, 0);
    sliderGroup.add(nFace);

    const southGeo = new THREE.CylinderGeometry(0.85, 0.85, 2.2, 28);
    southGeo.rotateZ(Math.PI / 2);
    const southMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.7, roughness: 0.2 });
    const southMesh = new THREE.Mesh(southGeo, southMat);
    southMesh.position.set(1.1, 0, 0);
    sliderGroup.add(southMesh);

    // Chrome South Pole Face Plate
    const sFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 0.1, 28),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1 })
    );
    sFace.rotation.z = Math.PI / 2;
    sFace.position.set(2.2, 0, 0);
    sliderGroup.add(sFace);

    emiGroup.add(sliderGroup);

    // 4. Center-Zero Analog Mirror Galvanometer (Left Station at x = -3.5, y = 3.6)
    const galvoGroup = new THREE.Group();
    galvoGroup.name = 'emi-galvanometer';
    galvoGroup.position.set(-3.5, 3.6, 0);

    // Vintage Bakelite Body
    const galvoBody = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 1.8, 0.6, 36),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4 })
    );
    galvoBody.rotation.x = Math.PI / 2;
    galvoGroup.add(galvoBody);

    // Arched Meter Dial Face
    const dialMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.65, 36),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    dialMesh.position.z = 0.31;
    galvoGroup.add(dialMesh);

    // Dial Scale markings
    const scaleLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-1.2, 0.4, 0.32),
        new THREE.Vector3(0, 0.8, 0.32),
        new THREE.Vector3(1.2, 0.4, 0.32),
      ]),
      new THREE.LineBasicMaterial({ color: 0x0f172a, linewidth: 2 })
    );
    galvoGroup.add(scaleLine);

    // Pivoting Deflection Needle Pointer
    const needlePivot = new THREE.Group();
    needlePivot.name = 'galvo-needle-pivot';
    needlePivot.position.set(0, -0.4, 0.33);

    const needleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 1.6, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    needleMesh.position.y = 0.8;
    needlePivot.add(needleMesh);
    galvoGroup.add(needlePivot);

    // High-Brightness Directional LED on top
    const ledGeo = new THREE.SphereGeometry(0.35, 20, 20);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.2 });
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.name = 'emi-indicator-led';
    led.position.set(0, 2.2, 0);
    galvoGroup.add(led);

    emiGroup.add(galvoGroup);

    // 5. Dynamic 3D Magnetic Flux Lines Group
    const fluxLinesGroup = new THREE.Group();
    fluxLinesGroup.name = 'emi-flux-lines';
    emiGroup.add(fluxLinesGroup);

    // 6. Circulating Lenz Induced Current Arrows
    const inducedIGroup = new THREE.Group();
    inducedIGroup.name = 'emi-induced-current-group';
    emiGroup.add(inducedIGroup);

    this.objectsGroup.add(emiGroup);

    // Dynamic Vectors
    this.createArrow('emi-v-arrow', 0xf59e0b); // Magnet velocity vector (Amber)
    this.createArrow('emi-b-arrow', 0x38bdf8); // Bar magnet B-field vector (Cyan)
  }

  private updateEMI(ctx: SimRenderContext) {
    const { magnetSpeed = 4, magnetDistance = 6 } = ctx.params;
    const oscFreq = magnetSpeed * 0.7;
    const oscX = 1.0 + Math.sin(ctx.simTime * oscFreq) * (magnetDistance * 0.7);
    const v_magnet = Math.cos(ctx.simTime * oscFreq) * oscFreq * (magnetDistance * 0.7);

    // Position Bar Magnet Carriage
    const slider = this.objectsGroup.getObjectByName('bar-magnet-slider-group');
    if (slider) {
      slider.position.set(oscX, 0, 0);
    }

    // Distance between magnet North pole (x = oscX - 2.2) and solenoid center (x = -3.5)
    const distToCoil = Math.abs((oscX - 2.2) - (-3.5));
    const fluxGradient = 1 / Math.pow(1 + distToCoil * distToCoil * 0.08, 1.5);
    // Faraday's Law: Induced EMF ε = -dΦ/dt = - (dΦ/dx) * (dx/dt)
    const inducedEMF = -v_magnet * fluxGradient * 1.8;
    const absEMF = Math.abs(inducedEMF);

    // 1. Update Galvanometer Needle Deflection
    const needlePivot = this.objectsGroup.getObjectByName('galvo-needle-pivot');
    if (needlePivot) {
      const maxDeflect = 0.85; // radians (~48 degrees)
      const targetAngle = -Math.max(-maxDeflect, Math.min(maxDeflect, inducedEMF * 0.35));
      needlePivot.rotation.z = targetAngle;
    }

    // 2. Update Directional Bi-Color LED
    const led = this.objectsGroup.getObjectByName('emi-indicator-led') as THREE.Mesh;
    if (led) {
      const mat = led.material as THREE.MeshStandardMaterial;
      const isApproaching = v_magnet < 0;
      mat.emissiveIntensity = Math.min(2.5, absEMF * 0.8);
      mat.color.setHex(isApproaching ? 0x22c55e : 0xf43f5e);
      mat.emissive.setHex(isApproaching ? 0x16a34a : 0xe11d48);
    }

    // 3. Dynamic Magnetic Flux Streamlines (Pooled BufferGeometry Lines — 0 allocations/frame)
    const fluxLines = this.objectsGroup.getObjectByName('emi-flux-lines') as THREE.Group;
    if (fluxLines) {
      const numLines = 8;
      const numPts = 31;
      if (!fluxLines.userData.initialized) {
        const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 });
        fluxLines.userData.sharedLineMat = lineMat;
        for (let i = 0; i < numLines; i++) {
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(numPts * 3), 3));
          fluxLines.add(new THREE.Line(geom, lineMat));
        }
        fluxLines.userData.initialized = true;
      }
      fluxLines.visible = ctx.showVectors;
      if (ctx.showVectors) {
        const magnetTipX = oscX - 2.2;
        for (let i = 0; i < numLines; i++) {
          const line = fluxLines.children[i] as THREE.Line;
          if (!line) continue;
          const phi = (i * 2 * Math.PI) / numLines;
          const cosP = Math.cos(phi);
          const sinP = Math.sin(phi);
          const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          for (let step = 0; step < numPts; step++) {
            const t = step / (numPts - 1);
            const px = magnetTipX - t * 8.0;
            const spread = 0.7 + Math.sin(t * Math.PI) * (1.6 + distToCoil * 0.15);
            arr[step * 3] = px;
            arr[step * 3 + 1] = spread * cosP;
            arr[step * 3 + 2] = spread * sinP;
          }
          posAttr.needsUpdate = true;
          line.geometry.computeBoundingSphere();
        }
      }
    }

    // 4. Circulating Induced Current Arrows in Solenoid (Pooled 4 ArrowHelpers)
    const inducedIGroup = this.objectsGroup.getObjectByName('emi-induced-current-group') as THREE.Group;
    if (inducedIGroup) {
      const numArrows = 4;
      if (!inducedIGroup.userData.initialized) {
        for (let a = 0; a < numArrows; a++) {
          const curArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-3.5, 0, 0), 0.9, 0x22c55e, 0.3, 0.15);
          inducedIGroup.add(curArrow);
        }
        inducedIGroup.userData.initialized = true;
      }

      const showCurrentArrows = ctx.showVectors && absEMF > 0.1;
      inducedIGroup.visible = showCurrentArrows;
      if (showCurrentArrows) {
        const sign = inducedEMF > 0 ? 1 : -1;
        const arrowColor = sign > 0 ? 0x22c55e : 0xf43f5e;
        for (let a = 0; a < numArrows; a++) {
          const curArrow = inducedIGroup.children[a] as THREE.ArrowHelper;
          if (!curArrow) continue;
          const ang = (a * 2 * Math.PI) / numArrows + ctx.simTime * sign * 4.0;
          curArrow.position.set(-3.5, 2.15 * Math.cos(ang), 2.15 * Math.sin(ang));
          this.setSafeArrowDirection(curArrow, 0, -sign * Math.sin(ang), sign * Math.cos(ang), 0, 1, 0);
          curArrow.setColor(arrowColor);
        }
      }
    }

    // 5. Magnet Velocity Vector Arrow
    const vArrow = this.vectorGroup.getObjectByName('emi-v-arrow') as THREE.ArrowHelper;
    if (vArrow && slider) {
      vArrow.position.set(oscX, 1.8, 0);
      const vDir = v_magnet >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      vArrow.setDirection(vDir);
      const vLen = Math.min(3.5, Math.max(0.4, Math.abs(v_magnet) * 0.6));
      vArrow.setLength(vLen, 0.35, 0.18);
    }

    // 6. Dynamic 3D Labels
    const lenzOpposition = v_magnet < 0 ? 'Repulsive Opposing Force' : v_magnet > 0 ? 'Attractive Opposing Force' : 'Static (ε = 0)';
    this.updateArrowLabel(
      'emi-status-label',
      `ε = -N(dΦ/dt) = ${inducedEMF.toFixed(2)} V | v_mag = ${v_magnet.toFixed(2)} m/s [${lenzOpposition}]`,
      absEMF > 0.4 ? (v_magnet < 0 ? '#4ade80' : '#f87171') : '#94a3b8',
      new THREE.Vector3(0, 4.4, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'emi-galvo-label',
      `Mirror Galvanometer: ${inducedEMF >= 0 ? '+' : ''}${(inducedEMF * 10).toFixed(1)} μA`,
      '#38bdf8',
      new THREE.Vector3(-3.5, 5.2, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 17. PHOTOELECTRIC EFFECT (REAL-LIFE APPARATUS & QUANTUM KINEMATICS)
  // ==========================================
  private getPhotoelectricSpectralColor(freq: number): { hex: number; hexStr: string; label: string } {
    if (freq < 4.8) return { hex: 0xef4444, hexStr: '#ef4444', label: 'Red (680 nm)' };
    if (freq < 5.5) return { hex: 0xf59e0b, hexStr: '#f59e0b', label: 'Amber / Yellow (580 nm)' };
    if (freq < 6.3) return { hex: 0x22c55e, hexStr: '#22c55e', label: 'Green (530 nm)' };
    if (freq < 7.5) return { hex: 0x06b6d4, hexStr: '#06b6d4', label: 'Cyan / Blue (460 nm)' };
    if (freq < 8.8) return { hex: 0x8b5cf6, hexStr: '#8b5cf6', label: 'Violet (400 nm)' };
    return { hex: 0xc084fc, hexStr: '#c084fc', label: 'Ionizing UV (250 nm)' };
  }

  private setupPhotoelectric(ctx: SimRenderContext) {
    // 1. Heavy Laboratory Bench & Dual Optical Rails
    const benchGeo = new THREE.BoxGeometry(16, 0.4, 8);
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8, metalness: 0.3 });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, -3.8, 0);
    this.objectsGroup.add(bench);

    // Bench Grid and Rails
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
    const rail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 15, 16), railMat);
    rail1.rotation.z = Math.PI / 2;
    rail1.position.set(0, -3.55, -1.2);
    this.objectsGroup.add(rail1);

    const rail2 = rail1.clone();
    rail2.position.set(0, -3.55, 1.2);
    this.objectsGroup.add(rail2);

    // 2. Dual Insulated Tube Mounting Pillars & Clamps
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
    const clampMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 });

    [-4.5, 4.5].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.4, 20), pillarMat);
      pillar.position.set(px, -2.0, 0);
      this.objectsGroup.add(pillar);

      const clamp = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.12, 16, 32), clampMat);
      clamp.rotation.y = Math.PI / 2;
      clamp.position.set(px, 0, 0);
      this.objectsGroup.add(clamp);
    });

    // 3. Evacuated Quartz Glass Envelope (Lenard Vacuum Tube)
    const glassGeo = new THREE.CylinderGeometry(2.2, 2.2, 11.2, 36, 1, true);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.92,
      opacity: 0.35,
      transparent: true,
      roughness: 0.05,
      metalness: 0.1,
      reflectivity: 0.9,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const glassTube = new THREE.Mesh(glassGeo, glassMat);
    glassTube.rotation.z = Math.PI / 2;
    glassTube.position.set(0, 0, 0);
    this.objectsGroup.add(glassTube);

    // Glass Hemispherical End Caps
    const endCapMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });
    [-5.6, 5.6].forEach((px, idx) => {
      const capRing = new THREE.Mesh(new THREE.CylinderGeometry(2.26, 2.26, 0.3, 32), endCapMat);
      capRing.rotation.z = Math.PI / 2;
      capRing.position.set(px, 0, 0);
      this.objectsGroup.add(capRing);

      // Terminal binding posts
      const postColor = idx === 0 ? 0x3b82f6 : 0xef4444; // Blue = Cathode (-), Red = Anode (+)
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.8, 16),
        new THREE.MeshStandardMaterial({ color: postColor, metalness: 0.9, roughness: 0.2 })
      );
      post.position.set(px + (idx === 0 ? -0.4 : 0.4), 0, 0);
      post.rotation.z = Math.PI / 2;
      this.objectsGroup.add(post);
    });

    // Top Evacuation Tip / Nipple
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 16), glassMat);
    tip.position.set(0, 2.4, 0);
    this.objectsGroup.add(tip);

    // Angled Quartz Inlet Window Collar
    const windowCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.4, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.3 })
    );
    windowCollar.position.set(-4.5, 2.1, 0);
    windowCollar.rotation.z = -Math.PI / 5;
    this.objectsGroup.add(windowCollar);

    // 4. Photosensitive Cathode (Emitter Plate C)
    const cathodePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.85, 0.15, 32),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.2 })
    );
    cathodePlate.rotation.z = Math.PI / 2;
    cathodePlate.position.set(-4.5, 0, 0);
    this.objectsGroup.add(cathodePlate);

    // Cathode Active Photosensitive Spot
    const spotGeo = new THREE.CircleGeometry(1.4, 32);
    const spotMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const cathodeSpot = new THREE.Mesh(spotGeo, spotMat);
    cathodeSpot.name = 'photoelectric-cathode-spot';
    cathodeSpot.rotation.y = Math.PI / 2;
    cathodeSpot.position.set(-4.42, 0, 0);
    this.objectsGroup.add(cathodeSpot);

    // Cathode Lead Wire to Post
    const leadC = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 12), pillarMat);
    leadC.rotation.z = Math.PI / 2;
    leadC.position.set(-5.05, 0, 0);
    this.objectsGroup.add(leadC);

    // 5. Collector Plate (Anode A)
    const anodePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.85, 0.15, 32),
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.9, roughness: 0.25 })
    );
    anodePlate.rotation.z = Math.PI / 2;
    anodePlate.position.set(4.5, 0, 0);
    this.objectsGroup.add(anodePlate);

    // Anode Lead Wire to Post
    const leadA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 12), pillarMat);
    leadA.rotation.z = Math.PI / 2;
    leadA.position.set(5.05, 0, 0);
    this.objectsGroup.add(leadA);

    // 6. Monochromatic Arc Lamp / UV Illuminator Housing
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-7.5, 3.6, 0);

    const lampBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.4, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
    );
    lampGroup.add(lampBody);

    const lensBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.75, 1.4, 24),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.2 })
    );
    lensBarrel.rotation.z = -Math.PI / 3.4;
    lensBarrel.position.set(0.8, -0.6, 0);
    lampGroup.add(lensBarrel);

    const lampStand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 16), pillarMat);
    lampStand.position.set(0, -3.6, 0);
    lampGroup.add(lampStand);

    this.objectsGroup.add(lampGroup);

    // 7. Dynamic Incident Light Cone Beam
    const beamGeo = new THREE.ConeGeometry(1.85, 5.6, 32, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lightBeam = new THREE.Mesh(beamGeo, beamMat);
    lightBeam.name = 'incident-light-beam';
    lightBeam.position.set(-5.9, 1.9, 0);
    lightBeam.rotation.z = -Math.PI / 3.4;
    this.objectsGroup.add(lightBeam);

    // 8. Streaming Photon Wave Packets Group
    const photonGroup = new THREE.Group();
    photonGroup.name = 'photoelectric-photons';
    this.objectsGroup.add(photonGroup);

    // 9. Emitted Photoelectron Particles Group
    const electronGroup = new THREE.Group();
    electronGroup.name = 'photoelectron-group';
    this.objectsGroup.add(electronGroup);

    // 10. Stopping Potential Barrier Plane Marker
    const barrierGeo = new THREE.RingGeometry(0.3, 2.1, 32);
    const barrierMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
    barrierMesh.name = 'photoelectric-stopping-barrier';
    barrierMesh.rotation.y = Math.PI / 2;
    barrierMesh.position.set(0, 0, 0);
    barrierMesh.visible = false;
    this.objectsGroup.add(barrierMesh);

    // 11. Front Tabletop Instrumentation: Precision Microammeter & Voltmeter Station
    const meterBaseMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.6, roughness: 0.4 });

    // Microammeter (μA)
    const ammeterGroup = new THREE.Group();
    ammeterGroup.name = 'photoelectric-ammeter';
    ammeterGroup.position.set(2.8, -3.2, 2.5);

    const ammeterBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 1.8), meterBaseMat);
    ammeterGroup.add(ammeterBody);

    const ammeterDial = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.8, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
    );
    ammeterDial.position.set(0, 0.1, 0.91);
    ammeterGroup.add(ammeterDial);

    // Needle pivot and needle
    const needlePivot = new THREE.Group();
    needlePivot.name = 'photoelectric-ammeter-needle';
    needlePivot.position.set(0, -0.2, 0.94);

    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.65, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 })
    );
    needle.position.set(0, 0.3, 0);
    needlePivot.add(needle);
    ammeterGroup.add(needlePivot);

    this.objectsGroup.add(ammeterGroup);

    // Voltmeter (V)
    const voltGroup = new THREE.Group();
    voltGroup.name = 'photoelectric-voltmeter';
    voltGroup.position.set(-2.8, -3.2, 2.5);

    const voltBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 1.8), meterBaseMat);
    voltGroup.add(voltBody);

    const voltDial = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.8, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 })
    );
    voltDial.position.set(0, 0.1, 0.91);
    voltGroup.add(voltDial);

    this.objectsGroup.add(voltGroup);

    // Commutator / Battery Station Box
    const commBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.8, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.7, roughness: 0.3 })
    );
    commBox.position.set(0, -3.35, 2.5);
    this.objectsGroup.add(commBox);

    // Circuit Connecting Wires
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.6 });
    const wireCurve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.8, 0, 0),
      new THREE.Vector3(-5.8, -3.2, 0),
      new THREE.Vector3(-3.8, -3.2, 2.5),
    ]);
    const wire1 = new THREE.Mesh(new THREE.TubeGeometry(wireCurve1, 24, 0.04, 8, false), wireMat);
    this.objectsGroup.add(wire1);

    const wireCurve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(5.8, 0, 0),
      new THREE.Vector3(5.8, -3.2, 0),
      new THREE.Vector3(3.8, -3.2, 2.5),
    ]);
    const wire2 = new THREE.Mesh(new THREE.TubeGeometry(wireCurve2, 24, 0.04, 8, false), wireMat);
    this.objectsGroup.add(wire2);

    // 12. Electric Field Arrows Group
    const eFieldGroup = new THREE.Group();
    eFieldGroup.name = 'photoelectric-efield';
    this.objectsGroup.add(eFieldGroup);
  }

  private updatePhotoelectric(ctx: SimRenderContext) {
    const {
      frequency = 8.0,
      workFunction = 2.3,
      intensity = 5,
      retardingV = 0,
      stoppingPotential = 0,
    } = ctx.params;

    // Applied voltage: positive accelerates electrons toward anode, negative retards them
    const appliedV = typeof ctx.params.retardingV !== 'undefined' ? retardingV : -stoppingPotential;

    // Physical Quantum Computations
    const h_eVs = 4.1357e-15;
    const freq_Hz = frequency * 1e14;
    const photonEnergy_eV = h_eVs * freq_Hz; // E = hν (e.g. 8.0 * 0.41357 = 3.31 eV)
    const K_max = Math.max(0, photonEnergy_eV - workFunction);
    const V_stop = K_max; // Stopping potential in Volts: eV_0 = K_max => V_0 = K_max
    const isAboveThreshold = K_max > 0;
    const isStopped = appliedV <= -V_stop && isAboveThreshold;

    // Photocurrent Calculation
    const I_sat = intensity * 2.4; // Saturation current in μA
    let current_uA = 0;
    if (isAboveThreshold) {
      if (appliedV >= 0) {
        current_uA = I_sat; // Saturation regime
      } else if (appliedV > -V_stop) {
        const frac = Math.max(0, (K_max + appliedV) / K_max);
        current_uA = I_sat * Math.pow(frac, 1.25);
      } else {
        current_uA = 0; // Cutoff at stopping potential
      }
    }

    // 1. Spectral Light Beam Color & Geometry
    const spectral = this.getPhotoelectricSpectralColor(frequency);
    const lightBeam = this.objectsGroup.getObjectByName('incident-light-beam') as THREE.Mesh;
    if (lightBeam && lightBeam.material) {
      const bMat = lightBeam.material as THREE.MeshBasicMaterial;
      bMat.color.setHex(spectral.hex);
      bMat.opacity = 0.25 + (intensity / 10) * 0.45;
    }

    // Cathode Spot Glow
    const cathodeSpot = this.objectsGroup.getObjectByName('photoelectric-cathode-spot') as THREE.Mesh;
    if (cathodeSpot && cathodeSpot.material) {
      const sMat = cathodeSpot.material as THREE.MeshBasicMaterial;
      sMat.color.setHex(spectral.hex);
      sMat.opacity = 0.35 + (intensity / 10) * 0.5;
    }

    // 2. Animate Streaming Photons (Pooled 30 Reusable Spheres — 0 allocations/frame)
    const photonGroup = this.objectsGroup.getObjectByName('photoelectric-photons') as THREE.Group;
    if (photonGroup) {
      const maxPhotons = 30;
      if (!photonGroup.userData.initialized) {
        const pGeo = new THREE.SphereGeometry(0.11, 8, 8);
        const pMat = new THREE.MeshBasicMaterial({ color: spectral.hex });
        photonGroup.userData.sharedGeo = pGeo;
        photonGroup.userData.sharedMat = pMat;
        for (let i = 0; i < maxPhotons; i++) {
          const mesh = new THREE.Mesh(pGeo, pMat);
          mesh.visible = false;
          photonGroup.add(mesh);
        }
        photonGroup.userData.initialized = true;
      }

      (photonGroup.userData.sharedMat as THREE.MeshBasicMaterial).color.setHex(spectral.hex);
      const pCount = Math.min(maxPhotons, Math.max(8, Math.floor(intensity * 3.0)));
      const lampPosX = -6.7, lampPosY = 3.0;
      const targetPosX = -4.45, targetPosY = 0;
      const beamLen = Math.hypot(targetPosX - lampPosX, targetPosY - lampPosY);
      const speed = 5.4;
      const cyclePeriod = Math.max(0.1, beamLen / speed);

      for (let i = 0; i < maxPhotons; i++) {
        const photonMesh = photonGroup.children[i] as THREE.Mesh;
        if (!photonMesh) continue;
        if (i >= pCount) {
          photonMesh.visible = false;
          continue;
        }
        photonMesh.visible = true;
        const phase = (i / pCount) * cyclePeriod;
        const t = ((ctx.simTime + phase) % cyclePeriod) / cyclePeriod;
        const px = lampPosX + (targetPosX - lampPosX) * t;
        const waveAmp = 0.08 * (1 - t * 0.5);
        const py = lampPosY + (targetPosY - lampPosY) * t + Math.cos(t * 16.0 + i) * waveAmp;
        const pz = Math.sin(t * 16.0 + i) * waveAmp;
        photonMesh.position.set(px, py, pz);
      }
    }

    // 3. Physical Photoelectron Trajectories (Pooled 50 Reusable Spheres — 0 allocations/frame)
    const electronGroup = this.objectsGroup.getObjectByName('photoelectron-group') as THREE.Group;
    if (electronGroup) {
      const maxElectrons = 50;
      if (!electronGroup.userData.initialized) {
        const eGeo = new THREE.SphereGeometry(0.13, 10, 10);
        const eMatCyan = new THREE.MeshStandardMaterial({
          color: 0x06b6d4,
          emissive: 0x0891b2,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        });
        const eMatReturn = new THREE.MeshStandardMaterial({
          color: 0x60a5fa,
          emissive: 0x3b82f6,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        });
        electronGroup.userData.sharedGeo = eGeo;
        electronGroup.userData.sharedMatCyan = eMatCyan;
        electronGroup.userData.sharedMatReturn = eMatReturn;
        for (let i = 0; i < maxElectrons; i++) {
          const eMesh = new THREE.Mesh(eGeo, eMatCyan);
          eMesh.visible = false;
          electronGroup.add(eMesh);
        }
        electronGroup.userData.initialized = true;
      }

      const matCyan = electronGroup.userData.sharedMatCyan as THREE.MeshStandardMaterial;
      const matReturn = electronGroup.userData.sharedMatReturn as THREE.MeshStandardMaterial;
      const eCount = isAboveThreshold ? Math.min(maxElectrons, Math.max(12, Math.floor(intensity * 4.8))) : 0;
      const plateDist = 9.0;

      for (let i = 0; i < maxElectrons; i++) {
        const eMesh = electronGroup.children[i] as THREE.Mesh;
        if (!eMesh) continue;
        if (i >= eCount) {
          eMesh.visible = false;
          continue;
        }
        eMesh.visible = true;
        const normIdx = (i + 0.5) / eCount;
        const energyFraction = 0.12 + 0.88 * Math.sin((normIdx * Math.PI) / 2);
        const eK = Math.max(0.01, K_max * energyFraction);
        const v_init = Math.sqrt(eK) * 3.6;

        const spreadAngle = (((i * 17) % 31) / 30) * 0.24;
        const azimuth = i * 2.39996;
        const v0x = v_init * Math.cos(spreadAngle);
        const v0y = v_init * Math.sin(spreadAngle) * Math.cos(azimuth);
        const v0z = v_init * Math.sin(spreadAngle) * Math.sin(azimuth);

        const accelX = (appliedV / plateDist) * 4.2;
        let flightTime = 0;
        let doesReachAnode = false;
        let xTurnaround = 4.5;
        let tStop = 0;

        const safePlateDist = Math.max(0.1, plateDist);
        const safeV0x = Math.max(1e-4, v0x);

        if (accelX >= 0) {
          doesReachAnode = true;
          if (accelX < 1e-4) {
            flightTime = safePlateDist / safeV0x;
          } else {
            flightTime = (-v0x + Math.sqrt(Math.max(0, v0x * v0x + 2 * accelX * safePlateDist))) / accelX;
          }
        } else {
          const absA = Math.max(1e-4, Math.abs(accelX));
          const discriminant = v0x * v0x - 2 * absA * safePlateDist;
          if (discriminant >= 0) {
            doesReachAnode = true;
            flightTime = (v0x - Math.sqrt(Math.max(0, discriminant))) / absA;
          } else {
            doesReachAnode = false;
            tStop = v0x / absA;
            flightTime = 2 * tStop;
            xTurnaround = -4.5 + (v0x * v0x) / (2 * absA);
          }
        }

        flightTime = Math.max(0.2, flightTime);
        const phaseOffset = (i / eCount) * flightTime;
        const tCycle = ((ctx.simTime * 1.5 + phaseOffset) % flightTime + flightTime) % flightTime;

        let posX = -4.5;
        let posY = 0;
        let posZ = 0;

        if (doesReachAnode) {
          posX = -4.5 + v0x * tCycle + 0.5 * accelX * tCycle * tCycle;
          posY = v0y * tCycle;
          posZ = v0z * tCycle;
        } else if (tCycle <= tStop) {
          posX = -4.5 + v0x * tCycle - 0.5 * Math.abs(accelX) * tCycle * tCycle;
          posY = v0y * tCycle;
          posZ = v0z * tCycle;
        } else {
          const tReturn = tCycle - tStop;
          posX = xTurnaround - 0.5 * Math.abs(accelX) * tReturn * tReturn;
          posY = v0y * tStop - v0y * tReturn * 0.7;
          posZ = v0z * tStop - v0z * tReturn * 0.7;
        }

        eMesh.position.set(
          Math.max(-4.48, Math.min(4.48, posX)),
          Math.max(-1.7, Math.min(1.7, posY)),
          Math.max(-1.7, Math.min(1.7, posZ))
        );
        const isReturning = !doesReachAnode && tCycle > tStop;
        eMesh.material = isReturning ? matReturn : matCyan;
      }
    }

    // 4. Stopping Potential Barrier Indicator Line / Plane
    const barrierMesh = this.objectsGroup.getObjectByName('photoelectric-stopping-barrier') as THREE.Mesh;
    if (barrierMesh) {
      if (appliedV < 0 && isAboveThreshold && Math.abs(appliedV) <= V_stop * 1.5) {
        const penetrationDist = Math.min(9.0, (K_max / Math.abs(appliedV || 0.001)) * 9.0);
        const barrierX = -4.5 + penetrationDist;
        barrierMesh.position.set(barrierX, 0, 0);
        barrierMesh.visible = barrierX < 4.45;
      } else {
        barrierMesh.visible = false;
      }
    }

    // 5. Dynamic Analog Microammeter Needle & Voltmeter Display
    const ammeterNeedle = this.objectsGroup.getObjectByName('photoelectric-ammeter-needle') as THREE.Group;
    if (ammeterNeedle) {
      const maxCurrent = 30.0;
      const targetAngle = -Math.PI / 4 + (Math.min(maxCurrent, current_uA) / maxCurrent) * (Math.PI / 2);
      ammeterNeedle.rotation.z = -targetAngle;
    }

    // 6. Dynamic Electric Field Vectors between Plates (Pooled 4 ArrowHelpers)
    const eFieldGroup = this.objectsGroup.getObjectByName('photoelectric-efield') as THREE.Group;
    if (eFieldGroup) {
      if (!eFieldGroup.userData.initialized) {
        [-1.0, 1.0].forEach((yOff) => {
          [-0.8, 0.8].forEach((zOff) => {
            const arrow = new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(3.8, yOff, zOff), 7.6, 0x22c55e, 0.5, 0.3);
            arrow.userData = { yOff, zOff };
            eFieldGroup.add(arrow);
          });
        });
        eFieldGroup.userData.initialized = true;
      }

      const showEField = ctx.showVectors && Math.abs(appliedV) > 0.2;
      eFieldGroup.visible = showEField;
      if (showEField) {
        const arrowColor = appliedV > 0 ? 0x22c55e : 0xef4444;
        const dirX = appliedV > 0 ? -1 : 1;
        const origX = appliedV > 0 ? 3.8 : -3.8;
        eFieldGroup.children.forEach((child) => {
          const arrow = child as THREE.ArrowHelper;
          const { yOff, zOff } = arrow.userData as { yOff: number; zOff: number };
          arrow.position.set(origX, yOff, zOff);
          this.setSafeArrowDirection(arrow, dirX, 0, 0, -1, 0, 0);
          arrow.setColor(arrowColor);
        });
      }
    }

    // 7. Dynamic 3D Floating Status Labels
    this.updateArrowLabel(
      'pe-emitter',
      `Cathode (Φ = ${workFunction.toFixed(1)} eV)`,
      '#06b6d4',
      new THREE.Vector3(-4.5, 2.6, 0),
      true
    );

    this.updateArrowLabel(
      'pe-collector',
      `Anode (${appliedV >= 0 ? '+' : ''}${appliedV.toFixed(1)} V)`,
      appliedV >= 0 ? '#22c55e' : '#ef4444',
      new THREE.Vector3(4.5, 2.6, 0),
      true
    );

    let statusText = `hν = ${photonEnergy_eV.toFixed(2)} eV | K_max = ${K_max.toFixed(2)} eV | I = ${current_uA.toFixed(1)} μA`;
    let statusColor = '#38bdf8';
    if (!isAboveThreshold) {
      statusText = `[!] hν < Φ₀ (Below ν₀): Zero Emission | I = 0 μA`;
      statusColor = '#ef4444';
    } else if (isStopped) {
      statusText = `[!] V ≤ -V₀ (${appliedV.toFixed(2)} V ≤ -${V_stop.toFixed(2)} V): Cutoff | I = 0.00 μA`;
      statusColor = '#f59e0b';
    } else if (appliedV >= 0) {
      statusText = `[✓] Saturation Regime: I_sat = ${current_uA.toFixed(1)} μA | V_stop = ${V_stop.toFixed(2)} V`;
      statusColor = '#10b981';
    }

    this.updateArrowLabel(
      'pe-status',
      statusText,
      statusColor,
      new THREE.Vector3(0, 3.3, 0),
      true
    );

    this.updateArrowLabel(
      'pe-ammeter-read',
      `Microammeter: ${current_uA.toFixed(1)} μA`,
      '#38bdf8',
      new THREE.Vector3(2.8, -2.4, 2.5),
      true
    );
  }

  // ==========================================
  // 18. THERMODYNAMICS: PV CYCLE & STIRLING HEAT ENGINE
  // ==========================================
  private setupThermoPVCycle(ctx: SimRenderContext) {
    const engineGroup = new THREE.Group();
    engineGroup.name = 'thermo-engine-group';

    // 1. Cast-Iron Engine Bed & Mounting Platform
    const bedGeo = new THREE.BoxGeometry(18, 0.8, 8);
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.35 });
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.position.set(0, -3.2, 0);
    engineGroup.add(bed);

    // Vibration Isolation Rubber Mount Feet
    const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    [
      [-7.5, -3.8, -3.2],
      [-7.5, -3.8, 3.2],
      [7.5, -3.8, -3.2],
      [7.5, -3.8, 3.2],
    ].forEach(([fx, fy, fz]) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.4, 16), footMat);
      foot.position.set(fx, fy, fz);
      engineGroup.add(foot);
    });

    // 2. Heavy Engine Cylinder Block & Cooling Radiator Fins
    const blockMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
    const cylinderBlock = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.8, 5.6), blockMat);
    cylinderBlock.position.set(-2.5, 0, 0);
    engineGroup.add(cylinderBlock);

    // Bronze Cooling Radiator Fins along Cylinder Outer Body
    const finMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.85, roughness: 0.25 });
    for (let i = -2.6; i <= 0.6; i += 0.8) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.4, 6.2), finMat);
      fin.position.set(i, 0, 0);
      engineGroup.add(fin);
    }

    // 3. Transparent Borosilicate Precision Cylinder Sleeve
    const cylGeo = new THREE.CylinderGeometry(2.35, 2.35, 7.8, 36, 1, true);
    const cylMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.92,
      opacity: 0.3,
      transparent: true,
      roughness: 0.08,
      reflectivity: 0.9,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const cylinder = new THREE.Mesh(cylGeo, cylMat);
    cylinder.rotation.z = Math.PI / 2;
    cylinder.position.set(-2.0, 0, 0);
    engineGroup.add(cylinder);

    // Cylinder Head with Intake / Exhaust Valve Bosses
    const headMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.25 });
    const cylHead = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.8, 32), headMat);
    cylHead.rotation.z = Math.PI / 2;
    cylHead.position.set(-6.1, 0, 0);
    engineGroup.add(cylHead);

    // 4. Working Bourdon Tube Pressure Gauge
    const gaugeGroup = new THREE.Group();
    gaugeGroup.name = 'thermo-pressure-gauge';
    gaugeGroup.position.set(-6.1, 3.2, 0);

    const gaugeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 16), finMat);
    gaugeStem.position.y = -0.6;
    gaugeGroup.add(gaugeStem);

    const dialBody = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.35, 32), blockMat);
    dialBody.rotation.x = Math.PI / 2;
    gaugeGroup.add(dialBody);

    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 32),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    dialFace.position.z = 0.19;
    gaugeGroup.add(dialFace);

    // Red Needle Pointer
    const needlePivot = new THREE.Group();
    needlePivot.name = 'gauge-needle-pivot';
    needlePivot.position.set(0, 0, 0.21);
    const needle = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.85, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    needle.position.y = 0.4;
    needlePivot.add(needle);
    gaugeGroup.add(needlePivot);
    engineGroup.add(gaugeGroup);

    // 5. Dual Thermal Reservoirs: Hot Source Ceramic Block & Cold Heat Sink
    const hotBaseMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const hotSource = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.5, 4.5), hotBaseMat);
    hotSource.name = 'hot-source-block';
    hotSource.position.set(-4.2, -2.5, 0);
    engineGroup.add(hotSource);

    // Cold Heat Sink (Fin array at top)
    const coldMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.7, roughness: 0.3 });
    const coldSink = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.4, 4.0), coldMat);
    coldSink.name = 'cold-sink-block';
    coldSink.position.set(0.2, 3.1, 0);
    engineGroup.add(coldSink);

    // 6. Movable Precision Piston Assembly
    const pistonGroup = new THREE.Group();
    pistonGroup.name = 'thermo-piston';

    const pistonCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 0.9, 32),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.2 })
    );
    pistonCrown.rotation.z = Math.PI / 2;
    pistonGroup.add(pistonCrown);

    // Chrome Piston Rod
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1 });
    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.8, 20), rodMat);
    pistonRod.rotation.z = Math.PI / 2;
    pistonRod.position.set(2.0, 0, 0);
    pistonGroup.add(pistonRod);

    // Crosshead Slider Block
    const crosshead = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 1.0), blockMat);
    crosshead.position.set(3.9, 0, 0);
    pistonGroup.add(crosshead);
    engineGroup.add(pistonGroup);

    // 7. Rotating Counterweighted Flywheel & Crankshaft Bearing
    const flywheelGroup = new THREE.Group();
    flywheelGroup.name = 'thermo-flywheel';
    flywheelGroup.position.set(6.2, 0, 0);

    // Flywheel Heavy Outer Rim
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const flywheelRim = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.4, 16, 48), rimMat);
    flywheelGroup.add(flywheelRim);

    // Central Crank Hub
    const crankHub = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.8, 24), blockMat);
    crankHub.rotation.x = Math.PI / 2;
    flywheelGroup.add(crankHub);

    // 6 Curved Flywheel Spokes
    for (let s = 0; s < 6; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.1, 12), finMat);
      spoke.rotation.z = (s * Math.PI) / 3;
      spoke.position.set(1.5 * Math.sin((s * Math.PI) / 3), 1.5 * Math.cos((s * Math.PI) / 3), 0);
      flywheelGroup.add(spoke);
    }

    // Heavy Counterweight Block
    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.6), blockMat);
    counterweight.position.set(0, -2.2, 0);
    flywheelGroup.add(counterweight);

    // Crankshaft Bearing Pedestal
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 3.2, 20), blockMat);
    pedestal.position.set(6.2, -1.6, 0);
    engineGroup.add(pedestal);

    engineGroup.add(flywheelGroup);

    // 8. Connecting Rod Link between Crosshead and Crank
    const conRod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.2, 16), rodMat);
    conRod.name = 'thermo-con-rod';
    conRod.rotation.z = Math.PI / 2;
    conRod.position.set(5.1, 0, 0);
    engineGroup.add(conRod);

    // 9. Kinetic Gas Molecules Group (Maxwell-Boltzmann distribution)
    const gasGroup = new THREE.Group();
    gasGroup.name = 'gas-molecules-group';
    for (let i = 0; i < 48; i++) {
      const molGeo = new THREE.SphereGeometry(0.16, 12, 12);
      const molMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.6,
        roughness: 0.3,
      });
      const mol = new THREE.Mesh(molGeo, molMat);
      gasGroup.add(mol);
    }
    engineGroup.add(gasGroup);

    this.objectsGroup.add(engineGroup);
  }

  private updateThermoPVCycle(ctx: SimRenderContext) {
    const { T_hot = 500, T_cold = 300, compressionRatio = 2.5 } = ctx.params;
    const cycleTime = ctx.simTime % 4.0;
    let volumeScale = 1.0;
    let strokeType = 'Isothermal Expansion';

    // 4 Distinct Thermodynamic Strokes
    if (cycleTime < 1.0) {
      // 1. Isothermal expansion at T_hot (Heat absorbed Q_in)
      volumeScale = 1.0 + cycleTime * (compressionRatio - 1.0) * 0.5;
      strokeType = 'Isothermal Expansion (T = T_hot)';
    } else if (cycleTime < 2.0) {
      // 2. Adiabatic expansion (Q = 0, cooling T_hot -> T_cold)
      volumeScale = 1.0 + (compressionRatio - 1.0) * 0.5 + (cycleTime - 1.0) * (compressionRatio - 1.0) * 0.5;
      strokeType = 'Adiabatic Expansion (Work Done)';
    } else if (cycleTime < 3.0) {
      // 3. Isothermal compression at T_cold (Heat rejected Q_out)
      volumeScale = compressionRatio - (cycleTime - 2.0) * (compressionRatio - 1.0) * 0.5;
      strokeType = 'Isothermal Compression (T = T_cold)';
    } else {
      // 4. Adiabatic compression (Q = 0, warming T_cold -> T_hot)
      volumeScale = 1.0 + (compressionRatio - 1.0) * 0.5 - (cycleTime - 3.0) * (compressionRatio - 1.0) * 0.5;
      strokeType = 'Adiabatic Compression (Work on Gas)';
    }

    // Kinematic stroke limits
    const minPistonX = -3.8;
    const maxPistonX = -0.5;
    const strokeNorm = (volumeScale - 1.0) / Math.max(0.1, compressionRatio - 1.0);
    const pistonX = minPistonX + strokeNorm * (maxPistonX - minPistonX);

    const piston = this.objectsGroup.getObjectByName('thermo-piston');
    if (piston) {
      piston.position.set(pistonX, 0, 0);
    }

    // Kinematic Flywheel Rotation synchronized with stroke
    const flywheel = this.objectsGroup.getObjectByName('thermo-flywheel') as THREE.Group;
    const crankAngle = (ctx.simTime * Math.PI * 1.5) % (Math.PI * 2);
    if (flywheel) {
      flywheel.rotation.z = -crankAngle;
    }

    // Connecting rod articulating with crank pin
    const conRod = this.objectsGroup.getObjectByName('thermo-con-rod') as THREE.Mesh;
    if (conRod) {
      const crankPinX = 6.2 + Math.cos(-crankAngle) * 1.4;
      const crankPinY = Math.sin(-crankAngle) * 1.4;
      const crossheadX = pistonX + 3.9;
      conRod.position.set((crossheadX + crankPinX) / 2, crankPinY / 2, 0);
      conRod.rotation.z = Math.atan2(crankPinY, crankPinX - crossheadX);
    }

    // Live Bourdon Pressure Gauge Needle (P ∝ T / V)
    const currentTemp = cycleTime < 1.0 ? T_hot : cycleTime < 2.0 ? T_hot - (cycleTime - 1.0) * (T_hot - T_cold) : cycleTime < 3.0 ? T_cold : T_cold + (cycleTime - 3.0) * (T_hot - T_cold);
    const livePressure = (currentTemp / 300) / Math.max(0.8, volumeScale);
    const needlePivot = this.objectsGroup.getObjectByName('gauge-needle-pivot');
    if (needlePivot) {
      const needleAngle = -Math.PI / 3 + livePressure * 0.7;
      needlePivot.rotation.z = -needleAngle;
    }

    // Thermal reservoir glow intensity modulation
    const hotSource = this.objectsGroup.getObjectByName('hot-source-block') as THREE.Mesh;
    if (hotSource) {
      const isHotStroke = cycleTime < 2.0;
      (hotSource.material as THREE.MeshStandardMaterial).emissiveIntensity = isHotStroke ? 1.2 : 0.2;
    }

    // Jiggle gas molecules according to temperature and confined volume
    const gasGroup = this.objectsGroup.getObjectByName('gas-molecules-group') as THREE.Group;
    if (gasGroup) {
      const speed = Math.sqrt(currentTemp / 300) * 0.09;
      const chamberLeft = -5.7;
      const chamberRight = pistonX - 0.45;
      const chamberLen = Math.max(0.4, chamberRight - chamberLeft);

      gasGroup.children.forEach((mol, idx) => {
        const seed = idx * 1.37;
        const normPos = (Math.sin(ctx.simTime * 9 * speed + seed) + 1) / 2;
        const mx = chamberLeft + normPos * chamberLen;
        const my = Math.sin(ctx.simTime * 7 * speed + seed * 2) * 1.8;
        const mz = Math.cos(ctx.simTime * 8 * speed + seed * 3) * 1.8;
        mol.position.set(mx, my, mz);

        // Dynamically color particles hot (orange-red) vs cold (cyan)
        const mesh = mol as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (currentTemp > 400) {
          mat.color.setHex(0xef4444);
          mat.emissive.setHex(0xdc2626);
        } else {
          mat.color.setHex(0x06b6d4);
          mat.emissive.setHex(0x0284c7);
        }
      });
    }

    this.updateArrowLabel(
      'thermo-cycle-label',
      `Stroke: ${strokeType} | P: ${livePressure.toFixed(2)} atm | V: ${volumeScale.toFixed(2)} V₀ | T: ${currentTemp.toFixed(0)} K`,
      '#f59e0b',
      new THREE.Vector3(-2.0, 3.8, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 19. DOPPLER EFFECT (SOUND WAVES)
  // ==========================================
  private setupDopplerEffect(ctx: SimRenderContext) {
    // Sound Source (Horn / Siren)
    const sourceGeo = new THREE.SphereGeometry(0.6, 24, 24);
    const sourceMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.8 });
    const source = new THREE.Mesh(sourceGeo, sourceMat);
    source.name = 'doppler-source';
    this.objectsGroup.add(source);

    // Observer Ear / Microphone
    const obsGeo = new THREE.BoxGeometry(0.8, 1.4, 0.8);
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x22c55e });
    const obs = new THREE.Mesh(obsGeo, obsMat);
    obs.position.set(8, 0, 0);
    obs.name = 'doppler-observer';
    this.objectsGroup.add(obs);

    // Wavefronts Group - Pre-allocate 16 unit rings to eliminate 720 allocations/sec GC pressure
    const wavefronts = new THREE.Group();
    wavefronts.name = 'doppler-wavefronts';
    const unitRingGeo = new THREE.RingGeometry(0.95, 1.05, 48);

    for (let i = 0; i < 16; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(unitRingGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      ring.name = `doppler-ring-${i}`;
      wavefronts.add(ring);
    }
    this.objectsGroup.add(wavefronts);
  }

  private updateDopplerEffect(ctx: SimRenderContext) {
    const { sourceSpeed = 15, soundSpeed = 340, frequency = 400 } = ctx.params;
    const safeSoundSpeed = Math.max(1, soundSpeed || 340);
    const v_s = (sourceSpeed / safeSoundSpeed) * 8; // normalized source speed
    const tCycle = ctx.simTime % 4.0;
    const curSourceX = -8 + v_s * tCycle * 3;

    const source = this.objectsGroup.getObjectByName('doppler-source');
    if (source) {
      source.position.set(curSourceX, 0, 0);
    }

    const wavefronts = this.objectsGroup.getObjectByName('doppler-wavefronts') as THREE.Group;
    if (wavefronts) {
      const numWaves = 16;
      const c = 6.0; // wave propagation speed in 3D units

      for (let i = 0; i < numWaves; i++) {
        const ring = wavefronts.children[i] as THREE.Mesh;
        if (!ring) continue;

        const emissionTime = tCycle - (i * 0.25);
        if (emissionTime > 0) {
          const emitX = -8 + v_s * emissionTime * 3;
          const radius = (tCycle - emissionTime) * c;

          if (radius > 0.2 && radius < 20) {
            ring.position.set(emitX, 0, 0);
            ring.scale.set(radius, radius, 1);
            ring.visible = true;
            (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - radius / 18);
          } else {
            ring.visible = false;
          }
        } else {
          ring.visible = false;
        }
      }
    }
  }

  // ==========================================
  // 1. BIOT-SAVART & AMPERE CIRCUITAL LAW
  // ==========================================
  private setupBiotSavart(ctx: SimRenderContext) {
    // Central Axis Line
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-15, 0, 0),
      new THREE.Vector3(15, 0, 0),
    ]);
    const axisMat = new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: 0.5, gapSize: 0.2 });
    const axisLine = new THREE.Line(axisGeo, axisMat);
    axisLine.computeLineDistances();
    this.objectsGroup.add(axisLine);

    // Conductor Group
    const coilGroup = new THREE.Group();
    coilGroup.name = 'bs-coil-group';
    this.objectsGroup.add(coilGroup);

    // Magnetic Field Lines Group
    const bFieldGroup = new THREE.Group();
    bFieldGroup.name = 'bs-field-group';
    this.objectsGroup.add(bFieldGroup);

    // Axial Test Point Indicator
    const probeGeo = new THREE.SphereGeometry(0.35, 16, 16);
    const probeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.4 });
    const probe = new THREE.Mesh(probeGeo, probeMat);
    probe.name = 'bs-probe';
    this.objectsGroup.add(probe);
  }

  private updateBiotSavart(ctx: SimRenderContext) {
    const { current = 10, loopRadius = 8, axialDist = 6, numTurns = 10, geometry = 0 } = ctx.params;
    const R = Math.max(0.4, loopRadius * 0.4);
    const x = axialDist * 0.4;

    const coilGroup = this.objectsGroup.getObjectByName('bs-coil-group') as THREE.Group;
    if (coilGroup) {
      const cacheKey = `${geometry}_${R.toFixed(2)}`;
      if (coilGroup.userData.cacheKey !== cacheKey) {
        coilGroup.userData.cacheKey = cacheKey;
        while (coilGroup.children.length > 0) {
          this.disposeObject(coilGroup.children[0]);
          coilGroup.remove(coilGroup.children[0]);
        }

        if (geometry === 0) {
          const torusGeo = new THREE.TorusGeometry(R, 0.15, 16, 64);
          const torusMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.8, roughness: 0.2 });
          const torus = new THREE.Mesh(torusGeo, torusMat);
          torus.rotation.y = Math.PI / 2;
          coilGroup.add(torus);

          const curArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, R, 0), 1.2, 0xef4444, 0.4, 0.3);
          curArrow.name = 'bs-current-arrow';
          coilGroup.add(curArrow);
        } else if (geometry === 1) {
          const wireGeo = new THREE.CylinderGeometry(0.12, 0.12, 20, 16);
          const wireMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.8, roughness: 0.2 });
          coilGroup.add(new THREE.Mesh(wireGeo, wireMat));
        } else {
          const solLen = 10;
          const solTurns = 16;
          const torusGeo = new THREE.TorusGeometry(R, 0.08, 12, 32);
          const torusMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.8 });
          coilGroup.userData.sharedGeo = torusGeo;
          coilGroup.userData.sharedMat = torusMat;
          for (let i = 0; i < solTurns; i++) {
            const torus = new THREE.Mesh(torusGeo, torusMat);
            torus.rotation.y = Math.PI / 2;
            torus.position.x = -solLen / 2 + (i * solLen) / (solTurns - 1);
            coilGroup.add(torus);
          }
        }
      }

      if (geometry === 0) {
        const curArrow = coilGroup.getObjectByName('bs-current-arrow') as THREE.ArrowHelper;
        if (curArrow) {
          const arrowAngle = (ctx.simTime * (current / 5)) % (Math.PI * 2);
          curArrow.position.set(0, R * Math.cos(arrowAngle), R * Math.sin(arrowAngle));
          this.setSafeArrowDirection(curArrow, 0, -Math.sin(arrowAngle), Math.cos(arrowAngle), 0, 0, 1);
        }
      }
    }

    // Update Probe Position & Live Magnetic Field Vector
    const probe = this.objectsGroup.getObjectByName('bs-probe');
    if (probe) {
      probe.position.set(x, 0, 0);
    }

    const fieldGroup = this.objectsGroup.getObjectByName('bs-field-group') as THREE.Group;
    if (fieldGroup) {
      const fieldCacheKey = `${R.toFixed(2)}`;
      if (fieldGroup.userData.cacheKey !== fieldCacheKey) {
        fieldGroup.userData.cacheKey = fieldCacheKey;
        while (fieldGroup.children.length > 0) {
          this.disposeObject(fieldGroup.children[0]);
          fieldGroup.remove(fieldGroup.children[0]);
        }
        const curveMat = new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.4 });
        fieldGroup.userData.sharedLineMat = curveMat;
        const numLines = 6;
        for (let i = 0; i < numLines; i++) {
          const phi = (i * Math.PI * 2) / numLines;
          const curvePoints: THREE.Vector3[] = [];
          for (let t = -Math.PI; t <= Math.PI; t += 0.1) {
            const lx = 4 * Math.sin(t);
            const lr = R * 1.2 + 2.5 * Math.pow(Math.cos(t / 2), 2);
            curvePoints.push(new THREE.Vector3(lx, lr * Math.cos(phi), lr * Math.sin(phi)));
          }
          fieldGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curvePoints), curveMat));
        }
      }
      fieldGroup.visible = ctx.showVectors;
    }

    let bArrow = this.vectorGroup.getObjectByName('bs-b-arrow') as THREE.ArrowHelper;
    if (!bArrow) {
      bArrow = this.createArrow('bs-b-arrow', 0x38bdf8, new THREE.Vector3(x, 0, 0), new THREE.Vector3(1, 0, 0), 2.0);
    }
    if (bArrow) {
      const bFieldMag = (numTurns * current * R * R) / Math.pow(Math.max(0.1, R * R + x * x), 1.5);
      const arrowLength = Math.min(8, Math.max(0.8, bFieldMag * 1.5));
      bArrow.position.set(x, 0, 0);
      this.setSafeArrowDirection(bArrow, current >= 0 ? 1 : -1, 0, 0, 1, 0, 0);
      bArrow.setLength(arrowLength, 0.6, 0.4);
    }
  }

  // ==========================================
  // 2. GAUSS'S LAW & ELECTRIC FLUX (PHYSICAL EXPERIMENTAL APPARATUS)
  // ==========================================
  private setupGaussLaw(ctx: SimRenderContext) {
    const glGroup = new THREE.Group();
    glGroup.name = 'gauss-law-apparatus-group';

    // 1. High-Voltage Laboratory Insulated Stand
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });

    const basePlatform = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.4, 0.6, 36), baseMat);
    basePlatform.position.y = -4.5;
    glGroup.add(basePlatform);

    // Amber Dielectric Insulating Quartz Pillar
    const quartzMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      transmission: 0.85,
      opacity: 0.75,
      transparent: true,
      roughness: 0.15,
      ior: 1.54,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 3.8, 24), quartzMat);
    pillar.position.y = -2.4;
    glGroup.add(pillar);

    // Brass Top Mount Collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.5, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 })
    );
    collar.position.y = -0.4;
    glGroup.add(collar);

    // 2. Charged Sphere / Conducting Metallic Shell Body
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.4,
      metalness: 0.75,
      roughness: 0.25,
    });
    const chargeMesh = new THREE.Mesh(new THREE.SphereGeometry(2.0, 36, 36), sphereMat);
    chargeMesh.name = 'gl-charge-body';
    chargeMesh.position.y = 1.6;
    glGroup.add(chargeMesh);

    // Microscopic Surface Charge Distribution Dots Group (pre-allocated pool of 32 dots)
    const dotsGroup = new THREE.Group();
    dotsGroup.name = 'gl-surface-charges';
    dotsGroup.position.y = 1.6;
    const dotGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfecaca });
    dotsGroup.userData = { sharedGeo: dotGeo, sharedMat: dotMat };
    for (let i = 0; i < 32; i++) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.visible = false;
      dotsGroup.add(dot);
    }
    glGroup.add(dotsGroup);

    // 3. Mathematical Gaussian Closed Surface (High-Refraction Borosilicate Glass Sphere)
    const gaussMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transmission: 0.88,
      opacity: 0.15,
      transparent: true,
      roughness: 0.1,
      wireframe: false,
      side: THREE.DoubleSide,
    });
    const gaussMesh = new THREE.Mesh(new THREE.SphereGeometry(3.5, 36, 36), gaussMat);
    gaussMesh.name = 'gl-gaussian-surface';
    gaussMesh.position.y = 1.6;
    glGroup.add(gaussMesh);

    // Gaussian Surface Latitude & Longitude Meridian Rings
    const wireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4 });
    const wireframe = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(3.5, 18, 18)), wireMat);
    wireframe.name = 'gl-gaussian-wireframe';
    wireframe.position.y = 1.6;
    glGroup.add(wireframe);

    // 4. Pooled Area Normal dA & Electric Field E Arrows
    for (let i = 0; i < 20; i++) {
      this.createArrow(`gl-da-${i}`, 0xf59e0b, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 0.7);
      this.createArrow(`gl-e-${i}`, 0x22c55e, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 1.0);
    }

    this.objectsGroup.add(glGroup);
  }

  private updateGaussLaw(ctx: SimRenderContext) {
    const { chargeQ = 20, sphereRadius = 5, gaussianRadius = 8, chargeType = 0 } = ctx.params;
    const R = Math.max(1.0, sphereRadius * 0.4);
    const r = Math.max(0.8, gaussianRadius * 0.4);
    const isPositive = chargeQ >= 0;
    const qAbs = Math.abs(chargeQ);
    const centerY = 1.6;
    const centerPos = new THREE.Vector3(0, centerY, 0);

    // 1. Update Charged Sphere Geometry & Materials
    const chargeBody = this.objectsGroup.getObjectByName('gl-charge-body') as THREE.Mesh;
    if (chargeBody) {
      chargeBody.scale.set(R / 2, R / 2, R / 2);
      const mat = chargeBody.material as THREE.MeshStandardMaterial;
      mat.color.setHex(isPositive ? 0xef4444 : 0x06b6d4);
      mat.emissive.setHex(isPositive ? 0x991b1b : 0x0e7490);
    }

    // 2. Microscopic Discrete Charge Grid on Sphere (Pooled)
    const dotsGroup = this.objectsGroup.getObjectByName('gl-surface-charges') as THREE.Group;
    if (dotsGroup) {
      const dotMat = dotsGroup.userData.sharedMat as THREE.MeshBasicMaterial | undefined;
      if (dotMat) dotMat.color.setHex(isPositive ? 0xfecaca : 0xa5f3fc);
      const numDots = Math.min(32, Math.max(8, Math.round(qAbs * 1.2)));
      for (let i = 0; i < 32; i++) {
        const dot = dotsGroup.children[i] as THREE.Mesh;
        if (!dot) continue;
        if (i >= numDots) {
          dot.visible = false;
          continue;
        }
        dot.visible = true;
        const phi = Math.acos(THREE.MathUtils.clamp(-1 + (2 * i) / numDots, -1, 1));
        const theta = Math.sqrt(numDots * Math.PI) * phi;
        const radFrac = chargeType === 0 ? 1.02 : Math.cbrt((i + 1) / numDots) * 0.98;
        const dotRadius = R * radFrac;
        dot.position.set(
          dotRadius * Math.sin(phi) * Math.cos(theta),
          dotRadius * Math.cos(phi),
          dotRadius * Math.sin(phi) * Math.sin(theta)
        );
      }
    }

    // 3. Gaussian Surface Scaling (Radius r)
    const gaussSurface = this.objectsGroup.getObjectByName('gl-gaussian-surface') as THREE.Mesh;
    if (gaussSurface) gaussSurface.scale.set(r / 3.5, r / 3.5, r / 3.5);
    const gaussWire = this.objectsGroup.getObjectByName('gl-gaussian-wireframe') as THREE.LineSegments;
    if (gaussWire) gaussWire.scale.set(r / 3.5, r / 3.5, r / 3.5);

    // 4. Physical Gauss's Law Computations
    let q_enclosed = 0;
    let E_mag = 0;
    if (r >= R) {
      q_enclosed = chargeQ;
      E_mag = (8.99 * qAbs) / (r * r);
    } else if (chargeType === 0) {
      q_enclosed = 0;
      E_mag = 0;
    } else {
      const volFraction = Math.pow(r / R, 3);
      q_enclosed = chargeQ * volFraction;
      E_mag = (8.99 * qAbs * r) / Math.pow(R, 3);
    }

    // 5. Electric Field Vector Arrows (E) & Surface Normal Vectors (dA) — Pooled Update
    const numArrows = 20;
    for (let i = 0; i < numArrows; i++) {
      const phi = Math.acos(THREE.MathUtils.clamp(-1 + (2 * i) / numArrows, -1, 1));
      const theta = Math.sqrt(numArrows * Math.PI) * phi;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);

      const daArrow = this.vectorGroup.getObjectByName(`gl-da-${i}`) as THREE.ArrowHelper;
      if (daArrow) {
        daArrow.visible = ctx.showVectors;
        daArrow.position.set(centerPos.x + nx * r, centerPos.y + ny * r, centerPos.z + nz * r);
        this.setSafeArrowDirection(daArrow, nx, ny, nz, 0, 1, 0);
        daArrow.setLength(0.7, 0.2, 0.1);
      }

      const eArrow = this.vectorGroup.getObjectByName(`gl-e-${i}`) as THREE.ArrowHelper;
      if (eArrow) {
        const showE = ctx.showVectors && E_mag > 0.05;
        eArrow.visible = showE;
        if (showE) {
          const sign = isPositive ? 1 : -1;
          eArrow.position.set(centerPos.x + nx * r, centerPos.y + ny * r, centerPos.z + nz * r);
          this.setSafeArrowDirection(eArrow, nx * sign, ny * sign, nz * sign, 0, 1, 0);
          const arrowLen = Math.min(2.5, Math.max(0.4, E_mag * 0.15));
          eArrow.setLength(arrowLen, 0.25, 0.12);
        }
      }
    }

    // 6. Dynamic 3D Floating Labels
    const flux_val = (q_enclosed / 8.854).toFixed(2); // Φ = q_enc / ε_0 (scaled)
    this.updateArrowLabel(
      'gl-flux-label',
      `∮ E·dA = q_enc/ε_0 = ${flux_val} N·m²/C | q_enc = ${q_enclosed.toFixed(1)} μC (r=${r.toFixed(1)}m, R=${R.toFixed(1)}m)`,
      '#38bdf8',
      new THREE.Vector3(0, centerY + r + 1.2, 0),
      ctx.showLabels
    );

    this.updateArrowLabel(
      'gl-field-label',
      `E(r) = ${E_mag.toFixed(2)} N/C [${r < R ? (chargeType === 0 ? 'Conductor Interior: E=0' : 'Dielectric Interior: E∝r') : 'Exterior: E∝1/r²'}]`,
      '#4ade80',
      new THREE.Vector3(0, centerY - r - 1.2, 0),
      ctx.showLabels && ctx.showVectors
    );
  }

  // ==========================================
  // 3. BERNOULLI'S PRINCIPLE & FLUID FLOW
  // ==========================================
  // ==========================================
  // 3. BERNOULLI'S PRINCIPLE & FLUID FLOW APPARATUS
  // ==========================================
  private setupBernoulliFlow(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const fluidGroup = new THREE.Group();
    fluidGroup.name = 'bernoulli-apparatus-group';

    // 1. Heavy Laboratory Stand & Catch Basin
    const basinMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x475569,
      metalness: 0.7,
      roughness: 0.4,
    });
    const basin = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, 6.0), basinMat);
    basin.position.set(2.0, -0.3, 0);
    fluidGroup.add(basin);

    // Sturdy Cast Iron Tank Platform Pedestal
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 1.2, 24), pedestalMat);
    pedestal.position.set(-6, 0.6, 0);
    fluidGroup.add(pedestal);

    // 2. Calibrated Borosilicate Fluid Tank Cylinder
    const tankGeo = new THREE.CylinderGeometry(2.4, 2.4, 7.5, 36, 1, true);
    const tankMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.94,
      opacity: 0.3,
      transparent: true,
      roughness: 0.05,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.name = 'bf-tank';
    tank.position.set(-6, 4.95, 0);
    fluidGroup.add(tank);

    // Metric Fluid Height Graduation Scale Bar
    const scaleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 7.2, 0.04),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    scaleBar.position.set(-3.55, 4.95, 0);
    fluidGroup.add(scaleBar);

    // Water Column
    const waterGeo = new THREE.CylinderGeometry(2.35, 2.35, 7.0, 32);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.72,
      roughness: 0.1,
      metalness: 0.2,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.name = 'bf-water';
    water.position.set(-6, 4.7, 0);
    fluidGroup.add(water);

    // 3. Machined Brass Torricelli Orifice Nozzle & Tap
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 });
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.16, 1.2, 16), brassMat);
    nozzle.name = 'bf-nozzle';
    nozzle.rotation.z = -Math.PI / 2;
    nozzle.position.set(-3.1, 2.5, 0);
    fluidGroup.add(nozzle);

    // 4. Parabolic Water Efflux Jet Stream (Zero-GC Persistent Geometry)
    const jetGeo = new THREE.BufferGeometry();
    const jetPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) jetPts.push(new THREE.Vector3(-3.1, 2.5, 0));
    jetGeo.setFromPoints(jetPts);
    const jetMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 3 });
    const jetLine = new THREE.Line(jetGeo, jetMat);
    jetLine.name = 'bf-jet';
    fluidGroup.add(jetLine);

    // 5. Impact Splash Ring & Ground Landing Target
    const targetGeo = new THREE.RingGeometry(0.35, 0.75, 32);
    const targetMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide });
    const target = new THREE.Mesh(targetGeo, targetMat);
    target.name = 'bf-target';
    target.rotation.x = -Math.PI / 2;
    target.position.set(4, 0.02, 0);
    fluidGroup.add(target);

    this.objectsGroup.add(fluidGroup);
  }

  private updateBernoulliFlow(ctx: SimRenderContext) {
    const { tankHeight = 5, orificeHeight = 2 } = ctx.params;
    const g = 9.8;
    const H = Math.max(1.0, tankHeight);
    const h = Math.min(orificeHeight, H - 0.1);
    const depth = Math.max(0, H - h);

    const v_eff = Math.sqrt(2 * g * depth); // Torricelli velocity
    const range = 2 * Math.sqrt(Math.max(0.01, h * depth)); // Theoretical horizontal range

    const scale = 1.0;
    const tankX = -6;
    const holeX = tankX + 2.9;
    const holeY = Math.max(0.5, 1.2 + h * 0.9);

    // Update Water Column Height
    const water = this.objectsGroup.getObjectByName('bf-water') as THREE.Mesh;
    if (water) {
      const waterH = Math.max(0.2, H * 0.9);
      water.scale.set(1, waterH / 7.0, 1);
      water.position.y = 1.2 + waterH / 2;
    }

    // Update Nozzle Position along tank side
    const nozzle = this.objectsGroup.getObjectByName('bf-nozzle');
    if (nozzle) {
      nozzle.position.set(holeX, holeY, 0);
    }

    // Parabolic Jet Points (Zero-GC update via setFromPoints)
    const jet = this.objectsGroup.getObjectByName('bf-jet') as THREE.Line;
    if (jet) {
      const points: THREE.Vector3[] = [];
      const dt = 0.02;
      const safeHoleY = Math.max(0.1, holeY);
      const t_flight = Math.sqrt((2 * safeHoleY) / g);
      for (let t = 0; t <= t_flight; t += dt) {
        const jx = holeX + (v_eff * scale * 0.72) * t;
        const jy = safeHoleY - 0.5 * g * t * t;
        points.push(new THREE.Vector3(jx, Math.max(0, jy), 0));
      }
      this.setLinePoints(jet, points);
    }

    // Ground landing target
    const target = this.objectsGroup.getObjectByName('bf-target');
    if (target) {
      const landX = holeX + (v_eff * scale * 0.72) * Math.sqrt((2 * Math.max(0.1, holeY)) / g);
      target.position.set(landX, 0.05, 0);
    }

    this.updateArrowLabel(
      'bernoulli-flow-status',
      `v_eff = √(2g(H - h)) = ${v_eff.toFixed(2)} m/s | Range R = ${range.toFixed(2)} m | Depth: ${depth.toFixed(2)} m`,
      '#38bdf8',
      new THREE.Vector3(-0.5, 4.8, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 4. POLARIZATION & WAVE OPTICS (MALUS LAW BENCH)
  // ==========================================
  private setupPolarization(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const polGroup = new THREE.Group();
    polGroup.name = 'polarization-apparatus-group';

    // 1. Heavy Optical Bed
    const railMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x475569,
      metalness: 0.85,
      roughness: 0.25,
    });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 2.8), railMat);
    rail.position.set(0, -2.5, 0);
    polGroup.add(rail);

    // 2. Semiconductor Laser Diode Light Emitter Box (at x = -10.5)
    const laserBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.0, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    laserBox.position.set(-10.5, -1.2, 0);
    polGroup.add(laserBox);

    // Laser Aperture Collar & Glowing Nozzle
    const laserAperture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.6, 20),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.0 })
    );
    laserAperture.rotation.z = Math.PI / 2;
    laserAperture.position.set(-9.0, -1.2, 0);
    polGroup.add(laserAperture);

    // 3. Polarizer 1 (Fixed Vertical Axis at x = -4.0)
    const pol1Mount = new THREE.Group();
    pol1Mount.position.set(-4.0, 0, 0);

    const ringMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
    const pol1OuterRing = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.25, 16, 48), ringMat);
    pol1OuterRing.rotation.y = Math.PI / 2;
    pol1Mount.add(pol1OuterRing);

    // Polarizing Sheet with Vertical Transmission Axis Lines
    const pol1Sheet = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x64748b, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    pol1Sheet.rotation.y = Math.PI / 2;
    pol1Mount.add(pol1Sheet);

    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.5, 16), ringMat);
    post1.position.set(0, -1.25, 0);
    pol1Mount.add(post1);
    polGroup.add(pol1Mount);

    // 4. Analyzer 2 (Rotatable with 360° Azimuth Dial at x = +4.0)
    const pol2Mount = new THREE.Group();
    pol2Mount.name = 'analyzer-mount';
    pol2Mount.position.set(4.0, 0, 0);

    const pol2OuterRing = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.25, 16, 48), ringMat);
    pol2OuterRing.rotation.y = Math.PI / 2;
    pol2Mount.add(pol2OuterRing);

    // Azimuth Protractor Scale Ring
    const dialRing = new THREE.Mesh(
      new THREE.RingGeometry(2.25, 2.45, 36),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    dialRing.rotation.y = Math.PI / 2;
    pol2Mount.add(dialRing);

    // Rotating Analyzer Disk
    const pol2Disk = new THREE.Group();
    pol2Disk.name = 'pol-disk-2';

    const sheet2 = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    sheet2.rotation.y = Math.PI / 2;
    pol2Disk.add(sheet2);

    // Brass Pointer Needle on Analyzer
    const needle = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.9, 12),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 })
    );
    needle.position.set(0.05, 1.8, 0);
    pol2Disk.add(needle);

    pol2Mount.add(pol2Disk);

    const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.5, 16), ringMat);
    post2.position.set(0, -1.25, 0);
    pol2Mount.add(post2);
    polGroup.add(pol2Mount);

    // 5. Silicon Photodiode Optical Power Detector (at x = +10.5)
    const detectorBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.4, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    detectorBox.position.set(10.5, -1.2, 0);
    polGroup.add(detectorBox);

    const sensorWindow = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x10b981, transmission: 0.8, opacity: 0.9, transparent: true })
    );
    sensorWindow.rotation.y = -Math.PI / 2;
    sensorWindow.position.set(9.38, -1.2, 0);
    polGroup.add(sensorWindow);

    // 6. Persistent Propagating EM Light Wave (Zero-GC line)
    const waveGeo = new THREE.BufferGeometry();
    const initWavePts: THREE.Vector3[] = [];
    for (let x = -9.0; x <= 9.3; x += 0.1) initWavePts.push(new THREE.Vector3(x, 0, 0));
    waveGeo.setFromPoints(initWavePts);
    const waveMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 });
    const waveLine = new THREE.Line(waveGeo, waveMat);
    waveLine.name = 'pol-wave-line';
    polGroup.add(waveLine);

    this.objectsGroup.add(polGroup);
  }

  private updatePolarization(ctx: SimRenderContext) {
    const { analyzerAngle = 45 } = ctx.params;
    const thetaRad = (analyzerAngle * Math.PI) / 180;

    const pol2 = this.objectsGroup.getObjectByName('pol-disk-2');
    if (pol2) {
      pol2.rotation.x = thetaRad;
    }

    // Zero-GC in-place wave line point updates
    const waveLine = this.objectsGroup.getObjectByName('pol-wave-line') as THREE.Line;
    if (waveLine) {
      const points: THREE.Vector3[] = [];
      const k = 2.0;
      const omega = 5.0;
      const t = ctx.simTime;

      // Section 1: Unpolarized (x: -9.0 to -4.0) -> Circularly unpolarized superposition
      for (let x = -9.0; x < -4.0; x += 0.1) {
        const y = 1.1 * Math.sin(k * x - omega * t);
        const z = 1.1 * Math.cos(k * x - omega * t * 1.3);
        points.push(new THREE.Vector3(x, y, z));
      }

      // Section 2: Vertically Polarized (x: -4.0 to 4.0) -> Pure vertical oscillation along Y
      for (let x = -4.0; x < 4.0; x += 0.1) {
        const y = 1.1 * Math.sin(k * x - omega * t);
        points.push(new THREE.Vector3(x, y, 0));
      }

      // Section 3: After Analyzer (x: 4.0 to 9.3) -> Amplitude scaled by cos(theta) (Malus' Law)
      const transmittedAmp = 1.1 * Math.cos(thetaRad);
      for (let x = 4.0; x <= 9.3; x += 0.1) {
        const wave = transmittedAmp * Math.sin(k * x - omega * t);
        const y = wave * Math.cos(thetaRad);
        const z = wave * Math.sin(thetaRad);
        points.push(new THREE.Vector3(x, y, z));
      }

      this.setLinePoints(waveLine, points);
    }

    const intensityFraction = Math.pow(Math.cos(thetaRad), 2);
    this.updateArrowLabel(
      'malus-law-status',
      `θ = ${analyzerAngle}° | Malus' Law: I = I₀ cos²θ = ${(intensityFraction * 100).toFixed(1)}% I₀ | Transmitted Amp: ${Math.abs(Math.cos(thetaRad)).toFixed(2)} E₀`,
      '#f59e0b',
      new THREE.Vector3(0, 3.8, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 5. STANDING WAVES & ACOUSTIC RESONANCE TUBE APPARATUS
  // ==========================================
  private setupStandingWaves(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const acGroup = new THREE.Group();
    acGroup.name = 'acoustics-apparatus-group';

    // 1. Heavy Tripod Workbench Bed
    const benchGeo = new THREE.BoxGeometry(18, 0.5, 5);
    const benchMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0f172a : 0x475569,
      roughness: 0.6,
      metalness: 0.3,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, -2.6, 0);
    acGroup.add(bench);

    // 2. Calibrated Borosilicate Resonance Organ Pipe
    const pipeGeo = new THREE.CylinderGeometry(1.6, 1.6, 14, 36, 1, true);
    const pipeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.92,
      opacity: 0.3,
      transparent: true,
      roughness: 0.08,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.name = 'sw-pipe';
    acGroup.add(pipe);

    // Cast Pipe Support Brackets
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
    [-6.2, 6.2].forEach((bx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.15, 16, 32), bracketMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(bx, 0, 0);
      acGroup.add(ring);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.5, 16), bracketMat);
      leg.position.set(bx, -1.35, 0);
      acGroup.add(leg);
    });

    // 3. 3D Precision Acoustic Tuning Fork (Exciter at Left Opening x = -7.6)
    const forkGroup = new THREE.Group();
    forkGroup.name = 'tuning-fork';
    forkGroup.position.set(-7.6, 0, 0);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.15 });
    // Tuning Fork Stem
    const forkStem = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.6, 16), brassMat);
    forkStem.rotation.z = Math.PI / 2;
    forkStem.position.set(-1.0, 0, 0);
    forkGroup.add(forkStem);

    // Tuning Fork Prongs (Upper and Lower)
    [-0.45, 0.45].forEach((py) => {
      const prong = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.22), brassMat);
      prong.position.set(-0.35, py, 0);
      forkGroup.add(prong);
    });

    // Wooden Acoustic Sounding Box
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 });
    const soundBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.4), woodMat);
    soundBox.position.set(-1.8, -1.0, 0);
    forkGroup.add(soundBox);

    acGroup.add(forkGroup);

    // 4. Longitudinal Displacement Wave Profile (Persistent Line)
    const waveGeo = new THREE.BufferGeometry();
    const initWavePts: THREE.Vector3[] = [];
    for (let x = -7; x <= 7; x += 0.1) initWavePts.push(new THREE.Vector3(x, 0, 0));
    waveGeo.setFromPoints(initWavePts);
    const waveMat = new THREE.LineBasicMaterial({ color: 0xa855f7, linewidth: 3 });
    const wave = new THREE.Line(waveGeo, waveMat);
    wave.name = 'sw-line';
    acGroup.add(wave);

    this.objectsGroup.add(acGroup);
  }

  private updateStandingWaves(ctx: SimRenderContext) {
    const { tubeLength = 1.5, harmonicMode = 2, soundSpeed = 340, pipeType = 0 } = ctx.params;
    const n = Math.max(1, Math.round(harmonicMode || 1));
    const L = 14; // 3D units matching pipe length
    const safeTubeLen = Math.max(0.1, tubeLength || 1.5);

    const wave = this.objectsGroup.getObjectByName('sw-line') as THREE.Line;
    if (wave) {
      const points: THREE.Vector3[] = [];
      const freq = pipeType === 1 ? ((2 * n - 1) * soundSpeed) / (4 * safeTubeLen) : (n * soundSpeed) / (2 * safeTubeLen);
      const omega = Math.min(10, (freq / 50) * Math.PI);
      const k = pipeType === 1 ? ((2 * n - 1) * Math.PI) / (2 * L) : (n * Math.PI) / L;

      for (let x = -L / 2; x <= L / 2; x += 0.1) {
        const xNorm = x + L / 2;
        const amp = 1.2 * Math.sin(k * xNorm) * Math.cos(omega * ctx.simTime);
        points.push(new THREE.Vector3(x, amp, 0));
      }
      this.setLinePoints(wave, points);
    }

    // Gentle tuning fork prongs vibration
    const fork = this.objectsGroup.getObjectByName('tuning-fork');
    if (fork) {
      fork.position.y = Math.sin(ctx.simTime * 28) * 0.04;
    }

    const modeName = pipeType === 1 ? `Closed Pipe Harmonic #${2 * n - 1}` : `Open Pipe Harmonic #${n}`;
    const fVal = pipeType === 1 ? ((2 * n - 1) * soundSpeed) / (4 * safeTubeLen) : (n * soundSpeed) / (2 * safeTubeLen);
    this.updateArrowLabel(
      'standing-waves-status',
      `${modeName} | Resonant Frequency f = ${fVal.toFixed(1)} Hz | v_sound = ${soundSpeed} m/s | L = ${safeTubeLen.toFixed(2)} m`,
      '#a855f7',
      new THREE.Vector3(0, 3.8, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 6. RADIOACTIVE DECAY & GEIGER-MÜLLER CHAMBER
  // ==========================================
  private setupRadioactivity(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const radGroup = new THREE.Group();
    radGroup.name = 'radioactivity-apparatus-group';

    // 1. Cast Lead Shielded Crucible / Isotope Container
    const leadMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x64748b,
      metalness: 0.9,
      roughness: 0.35,
    });
    const crucible = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 3.5, 32), leadMat);
    crucible.position.set(-4.5, -0.8, 0);
    radGroup.add(crucible);

    // Radiation Trefoil Warning Plaque Badge
    const trefoilMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.4,
      roughness: 0.4,
    });
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 16), trefoilMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(-4.5, -0.6, 2.5);
    radGroup.add(badge);

    // Collimation Exit Beam Slit Collar
    const slitMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    const slit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 16), slitMat);
    slit.rotation.z = -Math.PI / 2;
    slit.position.set(-2.0, 0.2, 0);
    radGroup.add(slit);

    // 2. Nuclei Lattice Cluster
    const cluster = new THREE.Group();
    cluster.name = 'rad-nuclei-cluster';
    cluster.position.set(-4.5, 0.2, 0);
    radGroup.add(cluster);

    // 3. Geiger-Müller Counter Detector Tube (at x = +4.5)
    const gmGroup = new THREE.Group();
    gmGroup.name = 'geiger-counter';
    gmGroup.position.set(4.5, 0.2, 0);

    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });
    const gmTube = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 3.8, 24), tubeMat);
    gmTube.rotation.z = Math.PI / 2;
    gmGroup.add(gmTube);

    // Thin Mica Entrance Window (Facing Source)
    const micaWindow = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transmission: 0.9, transparent: true, opacity: 0.6 })
    );
    micaWindow.rotation.y = -Math.PI / 2;
    micaWindow.position.set(-1.91, 0, 0);
    gmGroup.add(micaWindow);

    // BNC Coaxial Signal Cable Connector
    const bnc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.8, 16),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 })
    );
    bnc.rotation.z = Math.PI / 2;
    bnc.position.set(2.2, 0, 0);
    gmGroup.add(bnc);

    // Pulse Ionization Glow LED (Flashes on radiation detection)
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.2 })
    );
    led.name = 'gm-pulse-led';
    led.position.set(0, 0.9, 0);
    gmGroup.add(led);

    // GM Tube Stand Post
    const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.5, 16), leadMat);
    standPost.position.set(0, -1.4, 0);
    gmGroup.add(standPost);
    radGroup.add(gmGroup);

    // 4. Emitted Radiation Particles Beam (Alpha, Beta, Gamma)
    const emitted = new THREE.Group();
    emitted.name = 'rad-emitted-rays';
    radGroup.add(emitted);

    this.objectsGroup.add(radGroup);
  }

  private updateRadioactivity(ctx: SimRenderContext) {
    const { initialNuclei = 1000, halfLife = 5, decayType = 0 } = ctx.params;
    const lambda = Math.LN2 / Math.max(0.1, halfLife);
    const remainingFraction = Math.exp(-lambda * (ctx.simTime % 20.0));

    const cluster = this.objectsGroup.getObjectByName('rad-nuclei-cluster') as THREE.Group;
    if (cluster && cluster.children.length === 0) {
      // Build 3D lattice of 64 sample nuclei inside the crucible
      const totalVisual = 64;
      for (let i = 0; i < totalVisual; i++) {
        const nGeo = new THREE.SphereGeometry(0.24, 12, 12);
        const nMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
        const nucleus = new THREE.Mesh(nGeo, nMat);
        const radius = 1.5 * Math.cbrt(Math.random());
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        nucleus.position.set(
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.sin(phi) * Math.sin(theta),
          radius * Math.cos(phi)
        );
        nucleus.userData = { decayThreshold: i / totalVisual };
        cluster.add(nucleus);
      }
    }

    if (cluster) {
      cluster.children.forEach((n) => {
        const mesh = n as THREE.Mesh;
        if (mesh.userData.decayThreshold > remainingFraction) {
          (mesh.material as THREE.MeshStandardMaterial).color.setHex(0x06b6d4); // Decayed daughter nucleus
        } else {
          (mesh.material as THREE.MeshStandardMaterial).color.setHex(0xf59e0b); // Undecayed parent
        }
      });
    }

    // Geiger-Müller Pulse LED detection flashes
    const led = this.objectsGroup.getObjectByName('gm-pulse-led') as THREE.Mesh;
    if (led) {
      const isDetectionPulse = Math.sin(ctx.simTime * 18) > 0.6;
      (led.material as THREE.MeshStandardMaterial).emissiveIntensity = isDetectionPulse ? 1.8 : 0.1;
    }

    const activity = (initialNuclei * lambda * remainingFraction).toFixed(1);
    this.updateArrowLabel(
      'radioactive-decay-status',
      `N(t) = N₀ e^(-λt) = ${(remainingFraction * 100).toFixed(1)}% | Activity A = λN = ${activity} Bq | T_½ = ${halfLife} s`,
      '#06b6d4',
      new THREE.Vector3(0, 3.8, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 7. HEAT TRANSFER & RADIATION LAWS
  // ==========================================
  // ==========================================
  // 7. HEAT TRANSFER & STEFAN-BOLTZMANN BLACKBODY CAVITY
  // ==========================================
  private setupHeatRadiation(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const furnaceGroup = new THREE.Group();
    furnaceGroup.name = 'heat-furnace-group';

    // 1. Heavy Laboratory Bench Platform
    const benchGeo = new THREE.BoxGeometry(18, 0.6, 8);
    const benchMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0f172a : 0x475569,
      roughness: 0.5,
      metalness: 0.3,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, -3.2, 0);
    furnaceGroup.add(bench);

    // 2. Lummer-Pringsheim Cylindrical Blackbody Furnace
    const furnaceMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x334155,
      metalness: 0.85,
      roughness: 0.3,
    });
    const furnaceBody = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5.8, 36), furnaceMat);
    furnaceBody.rotation.z = Math.PI / 2;
    furnaceBody.position.set(-3.5, 0, 0);
    furnaceGroup.add(furnaceBody);

    // Steel Reinforcing Retaining Bands
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 });
    [-5.6, -3.5, -1.4].forEach((bx) => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.1, 16, 36), bandMat);
      band.rotation.y = Math.PI / 2;
      band.position.set(bx, 0, 0);
      furnaceGroup.add(band);
    });

    // Water Cooling Inlet & Outlet Brass Pipe Bosses
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 });
    const inletPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 16), brassMat);
    inletPipe.position.set(-4.5, 2.8, 0);
    furnaceGroup.add(inletPipe);

    const outletPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 16), brassMat);
    outletPipe.position.set(-2.5, 2.8, 0);
    furnaceGroup.add(outletPipe);

    // Conical Collimation Aperture Nozzle
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.2, 32, 1, true), furnaceMat);
    nozzle.rotation.z = -Math.PI / 2;
    nozzle.position.set(-0.2, 0, 0);
    furnaceGroup.add(nozzle);

    // Radiating Blackbody Core (Inside Aperture)
    const coreGeo = new THREE.SphereGeometry(1.1, 32, 32);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.0,
      roughness: 0.1,
    });
    const radiator = new THREE.Mesh(coreGeo, coreMat);
    radiator.name = 'ht-radiator';
    radiator.position.set(-1.0, 0, 0);
    furnaceGroup.add(radiator);

    // Furnace Trunnion Mounting Pedestals
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    [-5.2, -1.8].forEach((px) => {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 3.6), pedestalMat);
      ped.position.set(px, -2.0, 0);
      furnaceGroup.add(ped);
    });

    // 3. Focused Optical Pyrometer / Thermopile Sensor Assembly (at x = +4.5)
    const sensorGroup = new THREE.Group();
    sensorGroup.name = 'optical-pyrometer';
    sensorGroup.position.set(4.5, 0, 0);

    // Sensor Telescope Cylinder
    const telescope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.45, 2.6, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 })
    );
    telescope.rotation.z = Math.PI / 2;
    sensorGroup.add(telescope);

    // Germanium Infrared Objective Lens
    const irLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transmission: 0.9, opacity: 0.8, transparent: true })
    );
    irLens.rotation.y = -Math.PI / 2;
    irLens.position.set(-1.31, 0, 0);
    sensorGroup.add(irLens);

    // Tripod Stand Column
    const tripodCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.5, 16), bandMat);
    tripodCol.position.set(0, -1.5, 0);
    sensorGroup.add(tripodCol);

    // Tripod Cast Base
    const tripodBase = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.4, 3), pedestalMat);
    tripodBase.position.set(0, -2.75, 0);
    sensorGroup.add(tripodBase);

    furnaceGroup.add(sensorGroup);

    // 4. Pre-Allocated Thermal Wave Front Shells (Zero-GC Rendering)
    const wavesGroup = new THREE.Group();
    wavesGroup.name = 'ht-waves';
    const numWaveShells = 8;
    for (let i = 0; i < numWaveShells; i++) {
      const shellGeo = new THREE.RingGeometry(0.9, 1.05, 36);
      const shellMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.rotation.y = Math.PI / 2;
      shell.position.set(-0.2, 0, 0);
      shell.name = `ht-shell-${i}`;
      wavesGroup.add(shell);
    }
    furnaceGroup.add(wavesGroup);

    this.objectsGroup.add(furnaceGroup);
  }

  private updateHeatRadiation(ctx: SimRenderContext) {
    const { bodyTemp = 1500, emissivity = 0.8 } = ctx.params;

    // Stefan-Boltzmann Total Emissive Power: E = e * sigma * T^4
    const sigma = 5.670374e-8;
    const totalPower_W_m2 = emissivity * sigma * Math.pow(bodyTemp, 4);
    // Wien's Displacement Law: lambda_max * T = b = 2.898 × 10^-3 m*K
    const lambdaMax_um = (2898 / Math.max(100, bodyTemp)).toFixed(2);

    const radiator = this.objectsGroup.getObjectByName('ht-radiator') as THREE.Mesh;
    if (radiator) {
      let hexColor = 0x991b1b;
      if (bodyTemp > 4500) hexColor = 0xbae6fd; // Blue-white hot
      else if (bodyTemp > 3000) hexColor = 0xfef08a; // Yellow hot
      else if (bodyTemp > 1200) hexColor = 0xf97316; // Orange hot
      else hexColor = 0xef4444; // Red hot

      (radiator.material as THREE.MeshStandardMaterial).color.setHex(hexColor);
      (radiator.material as THREE.MeshStandardMaterial).emissive.setHex(hexColor);
      (radiator.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.min(2.5, (bodyTemp / 1600) * emissivity);
    }

    // In-place scale and opacity updates on pre-allocated wave shells (Zero-GC)
    const wavesGroup = this.objectsGroup.getObjectByName('ht-waves') as THREE.Group;
    if (wavesGroup) {
      const numWaveShells = wavesGroup.children.length;
      for (let i = 0; i < numWaveShells; i++) {
        const shell = wavesGroup.children[i] as THREE.Mesh;
        const phase = (ctx.simTime * 2.2 + (i / numWaveShells) * 4.0) % 4.0;
        const normDist = phase / 4.0;
        const scaleVal = 1.0 + normDist * 4.5;
        shell.scale.set(scaleVal, scaleVal, scaleVal);
        shell.position.x = -0.2 + normDist * 4.6;

        const mat = shell.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (1 - normDist) * 0.75 * emissivity);
        if (bodyTemp > 3500) mat.color.setHex(0x38bdf8);
        else if (bodyTemp > 1800) mat.color.setHex(0xfbbf24);
        else mat.color.setHex(0xf97316);
      }
    }

    const powerKW = (totalPower_W_m2 / 1000).toFixed(1);
    this.updateArrowLabel(
      'ht-stefan-status',
      `T = ${bodyTemp} K | E = σ e T⁴ = ${powerKW} kW/m² | λ_max = ${lambdaMax_um} µm | e = ${emissivity.toFixed(2)}`,
      '#f59e0b',
      new THREE.Vector3(0, 3.8, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 27. WORK, ENERGY & COLLISIONS (1D/2D RESTITUTION & BUFFER)
  // ==========================================
  private setupCollisions(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const trackGroup = new THREE.Group();
    trackGroup.name = 'collisions-root';

    // 1. Air Track Rail (Long polished anodized aluminum beam)
    const trackGeo = new THREE.BoxGeometry(26, 0.4, 1.8);
    const trackMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x94a3b8,
      metalness: 0.85,
      roughness: 0.25,
    });
    const trackMesh = new THREE.Mesh(trackGeo, trackMat);
    trackMesh.position.y = 0;
    trackGroup.add(trackMesh);

    // Track Centimeter Graduation Line
    const centerLineGeo = new THREE.BoxGeometry(26, 0.02, 0.06);
    const centerLineMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const centerLine = new THREE.Mesh(centerLineGeo, centerLineMat);
    centerLine.position.y = 0.21;
    trackGroup.add(centerLine);

    // Track End Bumpers
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const bumperLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 1.8), bumperMat);
    bumperLeft.position.set(-13, 0.4, 0);
    const bumperRight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 1.8), bumperMat);
    bumperRight.position.set(13, 0.4, 0);
    trackGroup.add(bumperLeft, bumperRight);

    // Support Pedestals
    const legMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x1e293b : 0x64748b, roughness: 0.7 });
    [-9, 0, 9].forEach((xPos) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.8, 16), legMat);
      leg.position.set(xPos, -1.0, 0);
      trackGroup.add(leg);
    });

    // 2. Glider 1 (Primary Impact Body, Cyan)
    const glider1Group = new THREE.Group();
    glider1Group.name = 'glider-1';

    const g1Base = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.7, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.5, roughness: 0.3 })
    );
    g1Base.position.y = 0.55;
    glider1Group.add(g1Base);

    // Glider 1 Mass Plates
    const g1Plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.35, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.2 })
    );
    g1Plate.name = 'g1-mass-plate';
    g1Plate.position.y = 1.05;
    glider1Group.add(g1Plate);

    // Spring Bumper 1 (Contact coil on right nose)
    const bumper1Geo = new THREE.CylinderGeometry(0.2, 0.2, 0.6, 12);
    const bumper1Mat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.1 });
    const bumper1 = new THREE.Mesh(bumper1Geo, bumper1Mat);
    bumper1.name = 'g1-buffer';
    bumper1.rotation.z = Math.PI / 2;
    bumper1.position.set(1.4, 0.55, 0);
    glider1Group.add(bumper1);

    trackGroup.add(glider1Group);

    // 3. Glider 2 (Target Body, Amber)
    const glider2Group = new THREE.Group();
    glider2Group.name = 'glider-2';

    const g2Base = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.7, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.5, roughness: 0.3 })
    );
    g2Base.position.y = 0.55;
    glider2Group.add(g2Base);

    // Glider 2 Mass Plates
    const g2Plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.35, 1.0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.2 })
    );
    g2Plate.name = 'g2-mass-plate';
    g2Plate.position.y = 1.05;
    glider2Group.add(g2Plate);

    // Spring Bumper 2 (Contact coil on left nose)
    const bumper2 = new THREE.Mesh(bumper1Geo.clone(), bumper1Mat);
    bumper2.name = 'g2-buffer';
    bumper2.rotation.z = Math.PI / 2;
    bumper2.position.set(-1.4, 0.55, 0);
    glider2Group.add(bumper2);

    trackGroup.add(glider2Group);

    // 4. Center of Mass Indicator (Glowing Purple Diamond)
    const comGroup = new THREE.Group();
    comGroup.name = 'com-marker-group';
    const comMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.35),
      new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0xa855f7, emissiveIntensity: 0.8 })
    );
    comMarker.position.y = 2.0;
    const comPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.5),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.6 })
    );
    comPole.position.y = 1.0;
    comGroup.add(comMarker, comPole);
    trackGroup.add(comGroup);

    this.objectsGroup.add(trackGroup);

    // 5. Setup Live Vector Arrows
    this.createArrow('v1-arrow', 0x38bdf8, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 2.0);
    this.createArrow('v2-arrow', 0xf59e0b, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 2.0);
    this.createArrow('vcm-arrow', 0xa855f7, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 2.0);
    this.createArrow('spring-force-arrow', 0xef4444, new THREE.Vector3(), new THREE.Vector3(-1, 0, 0), 1.5);
  }

  private updateCollisions(ctx: SimRenderContext) {
    const { m1 = 2, m2 = 3, u1 = 6, u2 = -2, e = 0.8, kBuffer = 600 } = ctx.params;
    const glider1 = this.objectsGroup.getObjectByName('glider-1');
    const glider2 = this.objectsGroup.getObjectByName('glider-2');
    const comMarker = this.objectsGroup.getObjectByName('com-marker-group');
    if (!glider1 || !glider2 || !comMarker) return;

    // Scale mass plate geometries visually based on m1 and m2
    const g1Plate = glider1.getObjectByName('g1-mass-plate') as THREE.Mesh;
    if (g1Plate) g1Plate.scale.set(1, Math.min(2.5, Math.max(0.6, m1 / 2)), 1);
    const g2Plate = glider2.getObjectByName('g2-mass-plate') as THREE.Mesh;
    if (g2Plate) g2Plate.scale.set(1, Math.min(2.5, Math.max(0.6, m2 / 3)), 1);

    // Collision Kinematics
    const v1Post = ((m1 - e * m2) * u1 + (1 + e) * m2 * u2) / (m1 + m2);
    const v2Post = ((m2 - e * m1) * u2 + (1 + e) * m1 * u1) / (m1 + m2);
    const vcm = (m1 * u1 + m2 * u2) / (m1 + m2);
    const mu = (m1 * m2) / (m1 + m2);
    const urel = Math.abs(u1 - u2);
    const xMaxComp = Math.sqrt((mu * urel * urel) / Math.max(50, kBuffer));

    // Looped collision cycle: Period T = 6.0s
    const period = 6.0;
    const tCycle = ctx.simTime % period;
    const tCol = 2.6; // Instant of collision
    const colDuration = 0.28; // Duration of buffer spring compression phase

    let curX1 = 0;
    let curX2 = 0;
    let curV1 = u1;
    let curV2 = u2;
    let compression = 0;

    const xCol = 0.0; // Collision point near center
    const gHalfWidth = 1.4;

    if (tCycle < tCol - colDuration / 2) {
      // Phase 1: Approaching before collision
      const dt = tCol - colDuration / 2 - tCycle;
      curX1 = xCol - gHalfWidth - dt * u1 * 0.75;
      curX2 = xCol + gHalfWidth + dt * (-u2) * 0.75;
      curV1 = u1;
      curV2 = u2;
      compression = 0;
    } else if (tCycle <= tCol + colDuration / 2) {
      // Phase 2: Impact & Spring Buffer Compression Phase
      const progress = (tCycle - (tCol - colDuration / 2)) / colDuration;
      compression = Math.sin(progress * Math.PI) * Math.min(0.7, xMaxComp * 1.5);
      curX1 = xCol - gHalfWidth + compression * 0.5;
      curX2 = xCol + gHalfWidth - compression * 0.5;
      // Interpolate velocities during contact pulse
      curV1 = u1 + (v1Post - u1) * progress;
      curV2 = u2 + (v2Post - u2) * progress;
    } else {
      // Phase 3: Moving apart after collision
      const dt = tCycle - (tCol + colDuration / 2);
      curX1 = xCol - gHalfWidth + dt * v1Post * 0.75;
      curX2 = xCol + gHalfWidth + dt * v2Post * 0.75;
      curV1 = v1Post;
      curV2 = v2Post;
      compression = 0;
    }

    // Bound within visible track length
    curX1 = Math.max(-11.5, Math.min(11.5, curX1));
    curX2 = Math.max(-11.5, Math.min(11.5, curX2));
    glider1.position.x = curX1;
    glider2.position.x = curX2;

    // Center of mass position
    const xcm = (m1 * curX1 + m2 * curX2) / (m1 + m2);
    comMarker.position.x = xcm;

    // Buffer visual compression
    const b1 = glider1.getObjectByName('g1-buffer') as THREE.Mesh;
    const b2 = glider2.getObjectByName('g2-buffer') as THREE.Mesh;
    if (b1 && b2) {
      const scaleX = Math.max(0.25, 1 - compression);
      b1.scale.set(1, scaleX, 1);
      b2.scale.set(1, scaleX, 1);
    }

    // Update Vector Arrows & Labels
    const arrV1 = this.vectorGroup.getObjectByName('v1-arrow') as THREE.ArrowHelper;
    if (arrV1) {
      const len = Math.max(0.2, Math.min(4.0, Math.abs(curV1) * 0.35));
      const dir = curV1 >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      arrV1.position.set(curX1, 1.4, 0);
      arrV1.setDirection(dir);
      arrV1.setLength(len, 0.35, 0.18);
      this.updateArrowLabel('v1-arrow', `v₁ = ${curV1.toFixed(1)} m/s`, '#38bdf8', new THREE.Vector3(curX1, 2.2, 0));
    }

    const arrV2 = this.vectorGroup.getObjectByName('v2-arrow') as THREE.ArrowHelper;
    if (arrV2) {
      const len = Math.max(0.2, Math.min(4.0, Math.abs(curV2) * 0.35));
      const dir = curV2 >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      arrV2.position.set(curX2, 1.4, 0);
      arrV2.setDirection(dir);
      arrV2.setLength(len, 0.35, 0.18);
      this.updateArrowLabel('v2-arrow', `v₂ = ${curV2.toFixed(1)} m/s`, '#f59e0b', new THREE.Vector3(curX2, 2.2, 0));
    }

    const arrVcm = this.vectorGroup.getObjectByName('vcm-arrow') as THREE.ArrowHelper;
    if (arrVcm) {
      const len = Math.max(0.2, Math.min(3.5, Math.abs(vcm) * 0.35));
      const dir = vcm >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      arrVcm.position.set(xcm, 2.5, 0);
      arrVcm.setDirection(dir);
      arrVcm.setLength(len, 0.35, 0.18);
      this.updateArrowLabel('vcm-arrow', `v_cm = ${vcm.toFixed(2)} m/s`, '#a855f7', new THREE.Vector3(xcm, 3.2, 0));
    }

    const arrFs = this.vectorGroup.getObjectByName('spring-force-arrow') as THREE.ArrowHelper;
    if (arrFs) {
      const springF = compression * kBuffer;
      const isCompressing = compression > 0.02;
      arrFs.visible = isCompressing && ctx.showVectors;
      if (isCompressing) {
        const len = Math.min(3.0, Math.max(0.4, (springF / 400) * 1.5));
        arrFs.position.set(curX1 + gHalfWidth, 0.55, 0);
        arrFs.setDirection(new THREE.Vector3(-1, 0, 0));
        arrFs.setLength(len, 0.35, 0.18);
        this.updateArrowLabel('spring-force-arrow', `F_buffer = ${springF.toFixed(0)} N`, '#ef4444', new THREE.Vector3(xCol, -0.4, 0), isCompressing);
      } else {
        this.updateArrowLabel('spring-force-arrow', '', '#ef4444', new THREE.Vector3(), false);
      }
    }
  }

  // ==========================================
  // 28. NEWTON'S LAWS & ACCELERATING ELEVATOR ATWOOD MACHINE
  // ==========================================
  private setupPulley(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const root = new THREE.Group();
    root.name = 'pulley-root';

    // 1. Elevator Cabin (Enclosing transparent chamber with metallic structural frame)
    const cabin = new THREE.Group();
    cabin.name = 'elevator-cabin';

    const cabinWidth = 8.0;
    const cabinHeight = 11.0;
    const cabinDepth = 6.0;

    // Glass back panel
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      roughness: 0.1,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(cabinWidth, cabinHeight), glassMat);
    backWall.position.z = -cabinDepth / 2;
    cabin.add(backWall);

    // Floor and Ceiling
    const metalMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x475569,
      metalness: 0.7,
      roughness: 0.3,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(cabinWidth, 0.4, cabinDepth), metalMat);
    floor.position.y = -cabinHeight / 2;
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(cabinWidth, 0.4, cabinDepth), metalMat);
    ceiling.position.y = cabinHeight / 2;
    cabin.add(floor, ceiling);

    // Corner Support Columns
    const colMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x0f172a : 0x334155, metalness: 0.8, roughness: 0.2 });
    const colGeo = new THREE.CylinderGeometry(0.12, 0.12, cabinHeight, 16);
    [
      [-cabinWidth / 2 + 0.15, -cabinDepth / 2 + 0.15],
      [cabinWidth / 2 - 0.15, -cabinDepth / 2 + 0.15],
      [-cabinWidth / 2 + 0.15, cabinDepth / 2 - 0.15],
      [cabinWidth / 2 - 0.15, cabinDepth / 2 - 0.15],
    ].forEach(([cx, cz]) => {
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(cx, 0, cz);
      cabin.add(col);
    });

    // Floor Weighing Scale Platform + Analog Dial Bezel & Needle
    const scaleMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.6, roughness: 0.3 });
    const scaleMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.18, 24), scaleMat);
    scaleMesh.position.set(2.4, -cabinHeight / 2 + 0.29, 0);
    cabin.add(scaleMesh);

    const scaleFace = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    scaleFace.position.set(2.4, -cabinHeight / 2 + 0.31, 1.25);
    cabin.add(scaleFace);
    const scaleNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.02), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    scaleNeedle.name = 'scale-dial-needle';
    scaleNeedle.position.set(2.4, -cabinHeight / 2 + 0.42, 1.27);
    cabin.add(scaleNeedle);

    // External Elevator Shaft Stripes (Move vertically to simulate cabin acceleration!)
    const shaftMarkers = new THREE.Group();
    shaftMarkers.name = 'shaft-markers';
    for (let sy = -16; sy <= 16; sy += 3.5) {
      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.8, 0.05),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.35 })
      );
      marker.position.set(-cabinWidth / 2 - 0.6, sy, 0);
      shaftMarkers.add(marker);
    }
    root.add(shaftMarkers);

    // 2. Atwood Machine Pulley Suspension (Centered at Y = 3.2; ceiling top underside is at Y = 5.3 -> bridge exact 2.1 span!)
    const atwood = new THREE.Group();
    atwood.name = 'atwood-assembly';
    atwood.position.set(-0.8, 3.2, 0);

    // Flush Ceiling Mounting Flange Plate + Bolted Clevis Yoke (atwood Y = +2.1 touches ceiling underside at 5.3!)
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.2 });
    const ceilingFlange = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.2), bracketMat);
    ceilingFlange.position.set(0, 2.04, 0);
    atwood.add(ceilingFlange);
    [-0.45, 0.45].forEach((bx) => {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 10), colMat);
      bolt.position.set(bx, 1.95, 0.35);
      atwood.add(bolt);
    });
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.1, 0.48), bracketMat);
    bracket.position.y = 1.05;
    atwood.add(bracket);

    // Grooved Spoked Pulley Sheave Group (so rotation is visually crisp!)
    const pulleyGroup = new THREE.Group();
    pulleyGroup.name = 'pulley-wheel';
    const wheelDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 0.26, 32),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 })
    );
    wheelDisc.rotation.x = Math.PI / 2;
    pulleyGroup.add(wheelDisc);
    const sheaveRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.08, 12, 36),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 })
    );
    pulleyGroup.add(sheaveRim);
    const spokeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.3), spokeMat);
      spoke.rotation.z = (s * Math.PI) / 3;
      pulleyGroup.add(spoke);
    }
    const axleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.6, 16),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 })
    );
    axleCap.rotation.x = Math.PI / 2;
    pulleyGroup.add(axleCap);
    atwood.add(pulleyGroup);

    const hookMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 });

    // Left Mass (m1, Cyan) + Top Eyelet Hook
    const m1Group = new THREE.Group();
    m1Group.name = 'm1-group';
    const m1Mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 1.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.6, roughness: 0.3 })
    );
    m1Group.add(m1Mesh);
    const m1Hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 16), hookMat);
    m1Hook.position.set(0, 0.66, 0);
    m1Group.add(m1Hook);
    m1Group.position.set(-1.2, -2.5, 0);
    atwood.add(m1Group);

    // Right Mass (m2, Amber) + Top Eyelet Hook
    const m2Group = new THREE.Group();
    m2Group.name = 'm2-group';
    const m2Mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 1.6, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 })
    );
    m2Group.add(m2Mesh);
    const m2Hook = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16), hookMat);
    m2Hook.position.set(0, 0.86, 0);
    m2Group.add(m2Hook);
    m2Group.position.set(1.2, -3.8, 0);
    atwood.add(m2Group);

    // Unit-Height Braided Steel Cables (exact length scaling so cords terminate cleanly at pulley tangent & mass hooks!)
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.35 });
    const cordLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.0, 12), cordMat);
    cordLeft.name = 'cord-left';
    const cordRight = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.0, 12), cordMat);
    cordRight.name = 'cord-right';
    atwood.add(cordLeft, cordRight);

    cabin.add(atwood);
    root.add(cabin);
    this.objectsGroup.add(root);

    // 3. Live Vector Arrows
    this.createArrow('tension-arrow', 0x06b6d4, new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 2.2);
    this.createArrow('pseudo-force-arrow', 0xf43f5e, new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 1.8);
    this.createArrow('accel-arrow', 0x10b981, new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 1.8);
    this.createArrow('weight-arrow', 0xeab308, new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 2.5);
  }

  private updatePulley(ctx: SimRenderContext) {
    const { m1 = 3, m2 = 5, aFrame = 2.5 } = ctx.params;
    const root = this.objectsGroup.getObjectByName('pulley-root');
    if (!root) return;

    const geff = Math.max(0.01, 9.8 + aFrame);
    const arel = (Math.abs(m2 - m1) * geff) / Math.max(0.1, m1 + m2);
    const T = (2 * m1 * m2 * geff) / Math.max(0.1, m1 + m2);

    // Shaft marker vertical animation to show elevator upward/downward movement
    const shaft = root.getObjectByName('shaft-markers') as THREE.Group;
    if (shaft) {
      shaft.position.y = (-(ctx.simTime * aFrame * 1.2) % 3.5);
    }

    // Scale Dial Needle Deflection proportional to apparent weight
    const scaleNeedle = root.getObjectByName('scale-dial-needle');
    if (scaleNeedle) {
      const appNorm = Math.min(1, Math.max(-0.5, (m2 * geff) / 90 - 0.5));
      scaleNeedle.rotation.z = -appNorm * 1.2;
    }

    // Oscillating Atwood mass motion (simulating periodic turnaround inside cabin)
    const atwood = root.getObjectByName('atwood-assembly') as THREE.Group;
    const m1Group = atwood?.getObjectByName('m1-group') as THREE.Group;
    const m2Group = atwood?.getObjectByName('m2-group') as THREE.Group;
    const pulleyWheel = atwood?.getObjectByName('pulley-wheel');
    const cordLeft = atwood?.getObjectByName('cord-left') as THREE.Mesh;
    const cordRight = atwood?.getObjectByName('cord-right') as THREE.Mesh;

    if (m1Group && m2Group && atwood) {
      const m1ScaleY = Math.max(0.6, Math.min(2.0, m1 / 3));
      const m2ScaleY = Math.max(0.6, Math.min(2.0, m2 / 5));
      m1Group.scale.set(1, m1ScaleY, 1);
      m2Group.scale.set(1, m2ScaleY, 1);

      const travelAmp = 2.2;
      const motionFreq = Math.min(2.5, Math.max(0.5, Math.sqrt(arel / 2.0)));
      const relDisp = Math.sin(ctx.simTime * motionFreq) * travelAmp * (m2 >= m1 ? 1 : -1);

      const yM1 = -3.2 + relDisp;
      const yM2 = -3.2 - relDisp;

      m1Group.position.set(-1.2, yM1, 0);
      m2Group.position.set(1.2, yM2, 0);

      if (pulleyWheel) {
        pulleyWheel.rotation.z = -relDisp * 0.9;
      }

      if (cordLeft && cordRight) {
        const m1HookY = yM1 + 0.62 * m1ScaleY;
        const lenL = Math.max(0.05, -m1HookY);
        cordLeft.scale.set(1, lenL, 1);
        cordLeft.position.set(-1.2, m1HookY / 2, 0);

        const m2HookY = yM2 + 0.82 * m2ScaleY;
        const lenR = Math.max(0.05, -m2HookY);
        cordRight.scale.set(1, lenR, 1);
        cordRight.position.set(1.2, m2HookY / 2, 0);
      }

      // World positions for arrows
      const worldPosM1 = new THREE.Vector3();
      m1Group.getWorldPosition(worldPosM1);
      const worldPosM2 = new THREE.Vector3();
      m2Group.getWorldPosition(worldPosM2);

      // Update Cable Tension Arrow
      const arrT = this.vectorGroup.getObjectByName('tension-arrow') as THREE.ArrowHelper;
      if (arrT) {
        const tLen = Math.min(3.5, Math.max(0.5, (T / 40) * 2.0));
        arrT.position.copy(worldPosM2).add(new THREE.Vector3(0, 0.9, 0));
        arrT.setDirection(new THREE.Vector3(0, 1, 0));
        arrT.setLength(tLen, 0.35, 0.18);
        this.updateArrowLabel('tension-arrow', `Tension T = ${T.toFixed(1)} N`, '#06b6d4', new THREE.Vector3(worldPosM2.x + 1.8, worldPosM2.y + 1.2, 0));
      }

      // Update Pseudo-Force Arrow (-m2 * aFrame)
      const arrPseudo = this.vectorGroup.getObjectByName('pseudo-force-arrow') as THREE.ArrowHelper;
      if (arrPseudo) {
        const hasPseudo = Math.abs(aFrame) > 0.1;
        arrPseudo.visible = hasPseudo && ctx.showVectors;
        if (hasPseudo) {
          const pForce = m2 * aFrame;
          const pDir = aFrame > 0 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 1, 0);
          const pLen = Math.min(3.0, Math.max(0.4, (Math.abs(pForce) / 35) * 1.8));
          arrPseudo.position.copy(worldPosM2).add(new THREE.Vector3(0, -0.6, 0));
          arrPseudo.setDirection(pDir);
          arrPseudo.setLength(pLen, 0.35, 0.18);
          this.updateArrowLabel('pseudo-force-arrow', `F_pseudo = ${Math.abs(pForce).toFixed(1)} N`, '#f43f5e', new THREE.Vector3(worldPosM2.x + 1.8, worldPosM2.y - 1.0, 0), true);
        } else {
          this.updateArrowLabel('pseudo-force-arrow', '', '#f43f5e', new THREE.Vector3(), false);
        }
      }

      // Relative Acceleration Arrow
      const arrAccel = this.vectorGroup.getObjectByName('accel-arrow') as THREE.ArrowHelper;
      if (arrAccel) {
        const aLen = Math.min(3.2, Math.max(0.4, (arel / 8.0) * 2.0));
        const aDir = m2 >= m1 ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 1, 0);
        arrAccel.position.copy(worldPosM2).add(new THREE.Vector3(1.1, 0, 0));
        arrAccel.setDirection(aDir);
        arrAccel.setLength(aLen, 0.35, 0.18);
        this.updateArrowLabel('accel-arrow', `a_rel = ${arel.toFixed(2)} m/s²`, '#10b981', new THREE.Vector3(worldPosM2.x + 1.8, worldPosM2.y, 0));
      }

      // Apparent Weight Arrow on cabin floor
      const arrWeight = this.vectorGroup.getObjectByName('weight-arrow') as THREE.ArrowHelper;
      if (arrWeight) {
        const wApp = m2 * geff;
        const wLen = Math.min(3.5, Math.max(0.5, (wApp / 60) * 2.2));
        arrWeight.position.set(1.6, -2.5, 0);
        arrWeight.setDirection(new THREE.Vector3(0, -1, 0));
        arrWeight.setLength(wLen, 0.35, 0.18);
        this.updateArrowLabel('weight-arrow', `W_app = ${wApp.toFixed(1)} N`, '#eab308', new THREE.Vector3(1.6, -3.4, 0));
      }
    }
  }

  // ==========================================
  // 29. RELATIVE MOTION: RIVER-BOAT & RAIN-MAN KINEMATICS
  // ==========================================
  private setupRelativeMotion(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const root = new THREE.Group();
    root.name = 'relative-root';

    // 1. River Environment & Banks
    const riverWidth = 14.0;
    const riverLength = 40.0;

    // Water Surface
    const waterGeo = new THREE.PlaneGeometry(riverLength, riverWidth);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.78,
      roughness: 0.15,
      metalness: 0.3,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0;
    root.add(waterMesh);

    // River flow foam streak particles
    const streamCount = 50;
    const streamGeo = new THREE.BufferGeometry();
    const streamPositions = new Float32Array(streamCount * 3);
    for (let i = 0; i < streamCount; i++) {
      streamPositions[i * 3] = (Math.random() - 0.5) * riverLength;
      streamPositions[i * 3 + 1] = 0.05;
      streamPositions[i * 3 + 2] = (Math.random() - 0.5) * (riverWidth - 2);
    }
    streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPositions, 3));
    const streamMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.25, transparent: true, opacity: 0.8 });
    const streamPoints = new THREE.Points(streamGeo, streamMat);
    streamPoints.name = 'river-foam-points';
    root.add(streamPoints);

    // North Bank (Destination Shore, z = -7)
    const bankMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x14532d : 0x16a34a,
      roughness: 0.8,
    });
    const northBank = new THREE.Mesh(new THREE.BoxGeometry(riverLength, 0.8, 6.0), bankMat);
    northBank.position.set(0, 0.4, -riverWidth / 2 - 3.0);
    root.add(northBank);

    // South Bank (Departure Shore, z = +7) with pedestrian path
    const southBank = new THREE.Mesh(new THREE.BoxGeometry(riverLength, 0.8, 6.0), bankMat);
    southBank.position.set(0, 0.4, riverWidth / 2 + 3.0);
    root.add(southBank);

    // Stone Quay / Promenade Walkway along South Bank
    const pathMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x334155 : 0xcbd5e1, roughness: 0.5 });
    const promenade = new THREE.Mesh(new THREE.BoxGeometry(riverLength, 0.85, 2.2), pathMat);
    promenade.position.set(0, 0.42, riverWidth / 2 + 1.1);
    root.add(promenade);

    // 2. Motor Speedboat Model
    const boat = new THREE.Group();
    boat.name = 'motor-boat';

    // Hull (Streamlined wedge)
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.2, roughness: 0.2 });
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 5), hullMat);
    hull.rotation.z = -Math.PI / 2;
    hull.rotation.y = Math.PI / 2;
    hull.position.y = 0.3;
    boat.add(hull);

    // Cockpit / Windshield
    const cabinMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.6, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2 })
    );
    cabinMesh.position.set(-0.3, 0.6, 0);
    boat.add(cabinMesh);

    // Engine Outboard
    const engineMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.7, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.2 })
    );
    engineMesh.position.set(-1.6, 0.4, 0);
    boat.add(engineMesh);

    boat.position.set(0, 0, riverWidth / 2 - 1.0);
    root.add(boat);

    // Boat Ground Path Trajectory Line
    const pathLineGeo = new THREE.BufferGeometry();
    const pathLineMat = new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 });
    const pathLine = new THREE.Line(pathLineGeo, pathLineMat);
    pathLine.name = 'boat-ground-path';
    root.add(pathLine);

    // 3. Pedestrian Walker & Tilting Umbrella
    const walker = new THREE.Group();
    walker.name = 'walker-figure';
    walker.position.set(-8, 0.85, riverWidth / 2 + 1.1);

    // Body & Head
    const bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0x3b82f6 }));
    bodyMesh.position.y = 0.6;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), new THREE.MeshStandardMaterial({ color: 0xfde047 }));
    headMesh.position.y = 1.35;
    walker.add(bodyMesh, headMesh);

    // Umbrella (Canopy & Shaft)
    const umbrellaGroup = new THREE.Group();
    umbrellaGroup.name = 'umbrella-group';
    umbrellaGroup.position.set(0.3, 1.3, 0);

    const shaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0), new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    shaftMesh.position.y = 0.5;
    const canopyMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 0.45, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, roughness: 0.3 })
    );
    canopyMesh.position.y = 0.95;
    umbrellaGroup.add(shaftMesh, canopyMesh);
    walker.add(umbrellaGroup);

    root.add(walker);

    // 4. Falling Rain Particles
    const rainCount = 180;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 36;
      rainPos[i * 3 + 1] = Math.random() * 12;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.15, transparent: true, opacity: 0.7 })
    );
    rainPoints.name = 'rain-particles';
    root.add(rainPoints);

    this.objectsGroup.add(root);

    // 5. Setup Live Vector Arrows
    this.createArrow('v-boat-water', 0x3b82f6, new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 2.5);
    this.createArrow('v-river-flow', 0x06b6d4, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 2.0);
    this.createArrow('v-boat-ground', 0x10b981, new THREE.Vector3(), new THREE.Vector3(1, 0, -1), 3.0);
    this.createArrow('v-rain-relative', 0xa855f7, new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 2.2);
  }

  private updateRelativeMotion(ctx: SimRenderContext) {
    const { vBoat = 10, vRiver = 4, theta = 115, vMan = 3, vRainX = 2, vRainY = 8 } = ctx.params;
    const root = this.objectsGroup.getObjectByName('relative-root');
    if (!root) return;

    const boat = root.getObjectByName('motor-boat') as THREE.Group;
    const walker = root.getObjectByName('walker-figure') as THREE.Group;
    const rain = root.getObjectByName('rain-particles') as THREE.Points;
    const foam = root.getObjectByName('river-foam-points') as THREE.Points;

    const riverW = 14.0;
    const thetaRad = (theta * Math.PI) / 180;

    // Kinematic vectors:
    // River flows downstream along +X axis
    // Boat heads at angle theta measured from downstream bank (+X axis towards -Z across river)
    const vbxWater = vBoat * Math.cos(thetaRad);
    const vbzWater = -vBoat * Math.sin(thetaRad); // Cross river towards negative Z
    const vxGround = vRiver + vbxWater;
    const vzGround = vbzWater;
    const vGroundMag = Math.sqrt(vxGround * vxGround + vzGround * vzGround);

    // Crossing cycle: Crossing distance Δz = -riverW + 2
    const totalCrossingDist = riverW - 2.0;
    const tCrossTotal = totalCrossingDist / Math.max(0.5, Math.abs(vbzWater));
    const cyclePeriod = Math.max(3.0, tCrossTotal + 1.5);
    const tProg = ctx.simTime % cyclePeriod;

    let boatZ = 0;
    let boatX = 0;

    if (tProg <= tCrossTotal) {
      const frac = tProg / tCrossTotal;
      boatZ = (riverW / 2 - 1.0) - frac * totalCrossingDist;
      boatX = -8.0 + frac * (vxGround * tCrossTotal) * 0.4;
    } else {
      // Pause at opposite bank before resetting
      boatZ = -riverW / 2 + 1.0;
      boatX = -8.0 + (vxGround * tCrossTotal) * 0.4;
    }

    if (boat) {
      boat.position.set(boatX, 0, boatZ);
      // Boat heading angle relative to world
      boat.rotation.y = thetaRad;
    }

    // Animate river water foam streaks downstream
    if (foam) {
      const posArr = foam.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < posArr.length; i += 3) {
        posArr[i] += vRiver * 0.015;
        if (posArr[i] > 20) posArr[i] = -20;
      }
      foam.geometry.attributes.position.needsUpdate = true;
    }

    // Animate Pedestrian along South Bank
    if (walker) {
      const walkerX = -14 + ((ctx.simTime * vMan * 0.8) % 28);
      walker.position.x = walkerX;

      // Relative rain velocity seen by walker:
      // v_rel = (v_rx - v_m) î - v_ry ĵ
      const vrelX = vRainX - vMan;
      const vrelMag = Math.sqrt(vrelX * vrelX + vRainY * vRainY);
      const umbrellaTilt = Math.atan2(vrelX, Math.max(0.5, vRainY));

      const umbrella = walker.getObjectByName('umbrella-group') as THREE.Group;
      if (umbrella) {
        // Tilt umbrella towards oncoming rain
        umbrella.rotation.z = umbrellaTilt;
      }

      // Rain Relative Vector Arrow
      const arrRain = this.vectorGroup.getObjectByName('v-rain-relative') as THREE.ArrowHelper;
      if (arrRain) {
        const rLen = Math.min(3.2, Math.max(0.5, (vrelMag / 10) * 2.0));
        arrRain.position.set(walkerX, 3.2, riverW / 2 + 1.1);
        this.setSafeArrowDirection(arrRain, vrelX, -vRainY, 0, 0, -1, 0);
        arrRain.setLength(rLen, 0.35, 0.18);
        this.updateArrowLabel('v-rain-relative', `v_{r/m} = ${vrelMag.toFixed(1)} m/s (Tilt: ${(umbrellaTilt * 180 / Math.PI).toFixed(1)}°)`, '#a855f7', new THREE.Vector3(walkerX, 4.0, riverW / 2 + 1.1));
      }
    }

    // Animate Rain Particles
    if (rain) {
      const rArr = rain.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < rArr.length; i += 3) {
        rArr[i] += vRainX * 0.02;
        rArr[i + 1] -= vRainY * 0.04;
        if (rArr[i + 1] < 0) {
          rArr[i + 1] = 12;
          rArr[i] = (Math.random() - 0.5) * 36;
        }
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }

    // Live Boat Velocity Vectors
    const arrVb = this.vectorGroup.getObjectByName('v-boat-water') as THREE.ArrowHelper;
    if (arrVb) {
      const len = Math.min(3.5, Math.max(0.5, (vBoat / 12) * 2.2));
      arrVb.position.set(boatX, 1.2, boatZ);
      this.setSafeArrowDirection(arrVb, vbxWater, 0, vbzWater, 0, 0, -1);
      arrVb.setLength(len, 0.35, 0.18);
      this.updateArrowLabel('v-boat-water', `v_{b/r} = ${vBoat.toFixed(1)} m/s (θ=${theta.toFixed(0)}°)`, '#3b82f6', new THREE.Vector3(boatX, 2.0, boatZ - 0.8));
    }

    const arrVr = this.vectorGroup.getObjectByName('v-river-flow') as THREE.ArrowHelper;
    if (arrVr) {
      const len = Math.min(3.2, Math.max(0.5, (vRiver / 8) * 2.0));
      arrVr.position.set(boatX, 0.6, boatZ);
      this.setSafeArrowDirection(arrVr, 1, 0, 0, 1, 0, 0);
      arrVr.setLength(len, 0.35, 0.18);
      this.updateArrowLabel('v-river-flow', `v_{river} = ${vRiver.toFixed(1)} m/s`, '#06b6d4', new THREE.Vector3(boatX + 1.6, 0.4, boatZ));
    }

    const arrVg = this.vectorGroup.getObjectByName('v-boat-ground') as THREE.ArrowHelper;
    if (arrVg) {
      const len = Math.min(3.8, Math.max(0.5, (vGroundMag / 12) * 2.4));
      arrVg.position.set(boatX, 1.6, boatZ);
      this.setSafeArrowDirection(arrVg, vxGround, 0, vzGround, 1, 0, -1);
      arrVg.setLength(len, 0.35, 0.18);
      this.updateArrowLabel('v-boat-ground', `v_{ground} = ${vGroundMag.toFixed(1)} m/s`, '#10b981', new THREE.Vector3(boatX, 2.6, boatZ + 0.8));
    }
  }

  // ==========================================
  // 30. PROPERTIES OF MATTER: ELASTICITY & STOKES VISCOUS DRAG
  // ==========================================
  private setupElasticityStokes(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const root = new THREE.Group();
    root.name = 'matter-root';

    // 1. Heavy Laboratory Workbench
    const benchGeo = new THREE.BoxGeometry(22, 1.0, 10);
    const benchMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x475569,
      roughness: 0.4,
      metalness: 0.3,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.y = -4.5;
    root.add(bench);

    // ----------------------------------------------------
    // LEFT STATION: Searle's Apparatus for Young's Modulus
    // ----------------------------------------------------
    const searle = new THREE.Group();
    searle.name = 'searle-apparatus';
    searle.position.set(-5.5, 0, 0);

    // Sturdy Cast Iron Ceiling Frame
    const frameMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x0f172a : 0x334155, metalness: 0.8, roughness: 0.2 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.6, 1.2), frameMat);
    topBar.position.y = 5.2;
    searle.add(topBar);

    // Reference Wire (Left)
    const wireRef = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 7.5),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.1 })
    );
    wireRef.position.set(-1.0, 1.45, 0);
    searle.add(wireRef);

    // Experimental Test Wire (Right, Tensile Elongation)
    const wireExp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 7.5),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.9, roughness: 0.1 })
    );
    wireExp.name = 'searle-exp-wire';
    wireExp.position.set(1.0, 1.45, 0);
    searle.add(wireExp);

    // Spherometer / Spirit Level Bridge between wires
    const bridgeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.3, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.3 })
    );
    bridgeMesh.name = 'searle-bridge';
    bridgeMesh.position.set(0, -2.3, 0);
    searle.add(bridgeMesh);

    // Weight Hanger with Slotted Disc Weights
    const hangerGroup = new THREE.Group();
    hangerGroup.name = 'searle-hanger';
    hangerGroup.position.set(1.0, -2.5, 0);

    const hangerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8), frameMat);
    hangerRod.position.y = -0.9;
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.15), frameMat);
    basePlate.position.y = -1.8;
    hangerGroup.add(hangerRod, basePlate);

    // Slotted Mass Discs
    const massDiscs = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.8, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 })
    );
    massDiscs.name = 'searle-mass-discs';
    massDiscs.position.y = -1.3;
    hangerGroup.add(massDiscs);

    searle.add(hangerGroup);
    root.add(searle);

    // ----------------------------------------------------
    // RIGHT STATION: Stokes' Viscometer Tall Fluid Column
    // ----------------------------------------------------
    const stokes = new THREE.Group();
    stokes.name = 'stokes-apparatus';
    stokes.position.set(5.5, 0, 0);

    // Transparent Graduated Glass Cylinder
    const cylHeight = 8.5;
    const cylRadius = 1.6;
    const glassCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(cylRadius, cylRadius, cylHeight, 32, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
        metalness: 0.2,
        side: THREE.DoubleSide,
      })
    );
    glassCyl.position.y = 0.25;
    stokes.add(glassCyl);

    // Viscous Fluid Column (Glycerin amber tint)
    const fluidMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(cylRadius - 0.05, cylRadius - 0.05, cylHeight - 0.2, 32),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.48,
        roughness: 0.3,
      })
    );
    fluidMesh.position.y = 0.25;
    stokes.add(fluidMesh);

    // Millimeter Calibration Marks along cylinder side
    const scaleLines = new THREE.Group();
    for (let my = -3.8; my <= 4.0; my += 0.8) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(cylRadius - 0.04, cylRadius + 0.04, 32),
        new THREE.MeshBasicMaterial({ color: 0x475569, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = my;
      scaleLines.add(ring);
    }
    stokes.add(scaleLines);

    // Falling Metallic Spherical Bob
    const sphereBob = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.15 })
    );
    sphereBob.name = 'stokes-sphere';
    sphereBob.position.set(0, 3.8, 0);
    stokes.add(sphereBob);

    root.add(stokes);
    this.objectsGroup.add(root);

    // Live Vector Arrows
    this.createArrow('stokes-drag-arrow', 0xf59e0b, new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 2.0);
    this.createArrow('buoyant-arrow', 0x38bdf8, new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 1.6);
    this.createArrow('gravity-sphere-arrow', 0xef4444, new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 2.2);
    this.createArrow('wire-tension-arrow', 0x10b981, new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 2.2);
  }

  private updateElasticityStokes(ctx: SimRenderContext) {
    const {
      hangingMass = 10,
      wireLength = 2.5,
      wireRadius = 0.5,
      youngModulus = 200,
      sphereRadius = 1.5,
      sphereDensity = 7800,
      fluidDensity = 1260,
      viscosity = 1.5,
    } = ctx.params;

    const root = this.objectsGroup.getObjectByName('matter-root');
    if (!root) return;

    // 1. Searle Wire Elastic Elongation Dynamics
    const searle = root.getObjectByName('searle-apparatus') as THREE.Group;
    const wireExp = searle?.getObjectByName('searle-exp-wire') as THREE.Mesh;
    const bridge = searle?.getObjectByName('searle-bridge') as THREE.Mesh;
    const hanger = searle?.getObjectByName('searle-hanger') as THREE.Group;
    const massDiscs = searle?.getObjectByName('searle-mass-discs') as THREE.Mesh;

    const rwM = wireRadius * 0.001;
    const area = Math.PI * rwM * rwM;
    const forceLoad = hangingMass * 9.8;
    const Y_Pa = youngModulus * 1e9;
    const stress = forceLoad / area;
    const strain = stress / Y_Pa;
    const deltaL = strain * wireLength;

    if (searle && wireExp && bridge && hanger && massDiscs) {
      // Scale visual discs with mass
      massDiscs.scale.set(1, Math.min(2.2, Math.max(0.5, hangingMass / 10)), 1);

      // Microscopic deltaL magnified by factor for clear 3D observability
      const visualElongation = Math.min(0.6, deltaL * 800);
      wireExp.scale.set(1, 1 + visualElongation * 0.1, 1);
      wireExp.position.y = 1.45 - visualElongation * 0.5;

      bridge.position.y = -2.3 - visualElongation;
      bridge.rotation.z = -visualElongation * 0.3; // Spirit level tilt!
      hanger.position.y = -2.5 - visualElongation;

      // Tensile Stress Vector Arrow
      const arrStress = this.vectorGroup.getObjectByName('wire-tension-arrow') as THREE.ArrowHelper;
      if (arrStress) {
        const sLen = Math.min(3.2, Math.max(0.5, (stress / 1.5e8) * 2.0));
        arrStress.position.set(-4.5, -2.4 - visualElongation, 0);
        arrStress.setDirection(new THREE.Vector3(0, 1, 0));
        arrStress.setLength(sLen, 0.35, 0.18);
        this.updateArrowLabel('wire-tension-arrow', `Stress σ = ${(stress / 1e6).toFixed(1)} MPa (ΔL=${(deltaL * 1000).toFixed(3)} mm)`, '#10b981', new THREE.Vector3(-4.5, -1.4, 0));
      }
    }

    // 2. Stokes' Viscometer Falling Sphere Dynamics
    const stokes = root.getObjectByName('stokes-apparatus') as THREE.Group;
    const sphereBob = stokes?.getObjectByName('stokes-sphere') as THREE.Mesh;

    const rM = sphereRadius * 0.01;
    const volSphere = (4 / 3) * Math.PI * rM * rM * rM;
    const massSphere = volSphere * sphereDensity;
    const weightForce = massSphere * 9.8;
    const buoyantForce = volSphere * fluidDensity * 9.8;

    // Terminal velocity vt = (2/9) * r^2 * (rho_s - rho_f) * g / eta
    const vt = (2 / 9) * ((rM * rM * (sphereDensity - fluidDensity) * 9.8) / Math.max(0.01, viscosity));
    const tau = (2 * sphereDensity * rM * rM) / (9 * Math.max(0.01, viscosity));

    // Looped drop cycle: duration 4.5s
    const dropPeriod = 4.8;
    const tDrop = ctx.simTime % dropPeriod;

    let curY = 3.8;
    let curV = 0;

    if (tDrop < 4.0) {
      // Free fall & viscous settling
      curV = vt * (1 - Math.exp(-tDrop / Math.max(0.05, tau)));
      curY = 3.8 - curV * tDrop * 1.8;
      if (curY < -3.5) curY = -3.5;
    } else {
      // Sits at bottom briefly before reset
      curY = -3.5;
      curV = 0;
    }

    const stokesDragForce = 6 * Math.PI * viscosity * rM * curV;

    if (sphereBob) {
      // Scale sphere geometry with radius
      const geomScale = Math.min(2.0, Math.max(0.4, sphereRadius / 1.5));
      sphereBob.scale.set(geomScale, geomScale, geomScale);
      sphereBob.position.y = curY;

      const worldPosSphere = new THREE.Vector3();
      sphereBob.getWorldPosition(worldPosSphere);

      // Stokes Drag Arrow (Upward)
      const arrDrag = this.vectorGroup.getObjectByName('stokes-drag-arrow') as THREE.ArrowHelper;
      if (arrDrag) {
        const dLen = Math.min(3.0, Math.max(0.3, (stokesDragForce / Math.max(0.01, weightForce)) * 1.8));
        arrDrag.position.copy(worldPosSphere).add(new THREE.Vector3(0, 0.4, 0));
        arrDrag.setDirection(new THREE.Vector3(0, 1, 0));
        arrDrag.setLength(dLen, 0.35, 0.18);
        this.updateArrowLabel('stokes-drag-arrow', `Drag F_v = ${stokesDragForce.toFixed(3)} N`, '#f59e0b', new THREE.Vector3(worldPosSphere.x + 1.8, worldPosSphere.y + 0.8, 0));
      }

      // Buoyant Force Arrow (Upward)
      const arrBuoy = this.vectorGroup.getObjectByName('buoyant-arrow') as THREE.ArrowHelper;
      if (arrBuoy) {
        const bLen = Math.min(2.5, Math.max(0.3, (buoyantForce / Math.max(0.01, weightForce)) * 1.5));
        arrBuoy.position.copy(worldPosSphere).add(new THREE.Vector3(-0.4, 0.4, 0));
        arrBuoy.setDirection(new THREE.Vector3(0, 1, 0));
        arrBuoy.setLength(bLen, 0.35, 0.18);
        this.updateArrowLabel('buoyant-arrow', `Buoyancy F_b = ${buoyantForce.toFixed(3)} N`, '#38bdf8', new THREE.Vector3(worldPosSphere.x - 1.8, worldPosSphere.y + 0.6, 0));
      }

      // Gravitational Weight Arrow (Downward)
      const arrWeight = this.vectorGroup.getObjectByName('gravity-sphere-arrow') as THREE.ArrowHelper;
      if (arrWeight) {
        const wLen = Math.min(3.2, Math.max(0.4, 2.0));
        arrWeight.position.copy(worldPosSphere).add(new THREE.Vector3(0, -0.4, 0));
        arrWeight.setDirection(new THREE.Vector3(0, -1, 0));
        arrWeight.setLength(wLen, 0.35, 0.18);
        this.updateArrowLabel('gravity-sphere-arrow', `Weight W = ${weightForce.toFixed(3)} N (v_t = ${vt.toFixed(2)} m/s)`, '#ef4444', new THREE.Vector3(worldPosSphere.x + 1.8, worldPosSphere.y - 0.8, 0));
      }
    }
  }

  // ----------------------------------------------------
  // CENTER OF MASS & ARTICULATED RAGDOLL SYSTEM OF PARTICLES
  // ----------------------------------------------------
  private setupRagdollCOM(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const p = ctx.params;
    const h0 = p.dropHeight ?? 15;
    const v0x = p.v0x ?? 10;
    const v0y = p.v0y ?? 8;
    const g = p.gravityPreset === 0 ? 1.62 : p.gravityPreset === 1 ? 9.81 : p.gravityPreset === 2 ? 24.79 : 0.001;

    // 1. High-Tech Launch Tower & Staging Platform at x = 0, y = h0
    const towerGroup = new THREE.Group();
    towerGroup.name = 'ragdoll-launch-tower';

    if (h0 > 2) {
      const scaffoldGeo = new THREE.CylinderGeometry(0.8, 1.2, h0, 8);
      const scaffoldMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x1e293b : 0x475569,
        wireframe: true,
        metalness: 0.8,
        roughness: 0.4,
      });
      const scaffold = new THREE.Mesh(scaffoldGeo, scaffoldMat);
      scaffold.position.set(-1.5, h0 / 2, 0);
      towerGroup.add(scaffold);

      const deckGeo = new THREE.BoxGeometry(3.5, 0.4, 2.8);
      const deckMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x334155 : 0x64748b,
        metalness: 0.8,
        roughness: 0.3,
      });
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set(-0.8, h0 - 0.2, 0);
      towerGroup.add(deck);

      const railGeo = new THREE.BoxGeometry(0.1, 0.8, 2.8);
      const railMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.5, roughness: 0.3 });
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(-2.4, h0 + 0.4, 0);
      towerGroup.add(rail);
    }
    this.objectsGroup.add(towerGroup);

    // 2. Heavy-duty Concrete Ground Plane with Metric Scale
    const groundGrid = new THREE.GridHelper(60, 60, isDark ? 0x06b6d4 : 0x0284c7, isDark ? 0x1e293b : 0xcfd8dc);
    groundGrid.position.set(20, 0.01, 0);
    this.objectsGroup.add(groundGrid);

    for (let x = 0; x <= 50; x += 5) {
      const hashGeo = new THREE.PlaneGeometry(0.12, 1.6);
      const hashMat = new THREE.MeshBasicMaterial({ color: x % 10 === 0 ? 0x38bdf8 : 0x64748b, side: THREE.DoubleSide });
      const hash = new THREE.Mesh(hashGeo, hashMat);
      hash.rotation.x = -Math.PI / 2;
      hash.position.set(x, 0.02, 0);
      this.objectsGroup.add(hash);
    }

    // 3. Initialize WASM Ragdoll Engine
    this.ragdollSimulator = new RagdollPhysicsSimulator();
    const ragParams: RagdollSimParams = {
      dropHeight: p.dropHeight ?? 15,
      v0x: p.v0x ?? 10,
      v0y: p.v0y ?? 8,
      gravityPreset: p.gravityPreset ?? 1,
      freezeJoints: p.freezeJoints ?? 0,
      flailTorque: p.flailTorque ?? 40,
      initialSpin: p.initialSpin ?? 0,
    };
    this.ragdollSimulator.initialize().then(() => {
      this.ragdollSimulator?.reset(ragParams);
    }).catch((err) => {
      console.error('Failed to init Rapier Ragdoll Simulator:', err);
    });

    // 4. Create 3D Visual Meshes for each of the 10 Articulated Bones
    this.ragdollMeshes.clear();

    const ragdollVisualGroup = new THREE.Group();
    ragdollVisualGroup.name = 'ragdoll-visual-assembly';

    RAGDOLL_BONES.forEach((bone) => {
      const boneGroup = new THREE.Group();
      boneGroup.name = `bone-group-${bone.id}`;

      let geom: THREE.BufferGeometry;
      if (bone.halfExtents) {
        geom = new THREE.BoxGeometry(
          bone.halfExtents[0] * 2,
          bone.halfExtents[1] * 2,
          bone.halfExtents[2] * 2
        );
      } else if (bone.capsuleRadius && bone.capsuleHalfHeight) {
        geom = new THREE.CapsuleGeometry(
          bone.capsuleRadius,
          bone.capsuleHalfHeight * 2,
          8,
          16
        );
      } else {
        geom = new THREE.SphereGeometry(0.2, 16, 16);
      }

      const mat = new THREE.MeshStandardMaterial({
        color: bone.color,
        metalness: 0.6,
        roughness: 0.35,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      boneGroup.add(mesh);

      const ringGeo = new THREE.RingGeometry(0.08, 0.12, 16);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, opacity: 0.6, transparent: true });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.z = (bone.halfExtents ? bone.halfExtents[2] : (bone.capsuleRadius || 0.1)) + 0.02;
      boneGroup.add(ring);

      this.ragdollMeshes.set(bone.id, boneGroup);
      ragdollVisualGroup.add(boneGroup);
    });

    this.objectsGroup.add(ragdollVisualGroup);

    // 5. Center of Mass Pulsing Beacon & Reticle
    const comBeacon = new THREE.Group();
    comBeacon.name = 'ragdoll-com-beacon';

    const coreGeo = new THREE.SphereGeometry(0.25, 24, 24);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    comBeacon.add(coreMesh);

    const reticleGeo1 = new THREE.RingGeometry(0.38, 0.44, 32);
    const reticleMat1 = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const reticle1 = new THREE.Mesh(reticleGeo1, reticleMat1);
    comBeacon.add(reticle1);

    const reticle2 = new THREE.Mesh(reticleGeo1, reticleMat1);
    reticle2.rotation.y = Math.PI / 2;
    comBeacon.add(reticle2);

    const reticle3 = new THREE.Mesh(reticleGeo1, reticleMat1);
    reticle3.rotation.x = Math.PI / 2;
    comBeacon.add(reticle3);

    const crossAxes = new THREE.AxesHelper(0.6);
    comBeacon.add(crossAxes);

    comBeacon.position.set(0, h0, 0);
    this.ragdollComBeacon = comBeacon;
    this.objectsGroup.add(comBeacon);

    // 6. Center of Mass Trajectory Trails:
    // A. Theoretical Analytical Parabolic Path (CYAN DOTTED LINE)
    const analyticTrajGeo = new THREE.BufferGeometry();
    const analyticTrajMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.5,
      gapSize: 0.3,
      linewidth: 2,
    });
    this.ragdollAnalyticLine = new THREE.Line(analyticTrajGeo, analyticTrajMat);
    this.ragdollAnalyticLine.name = 'ragdoll-analytic-line';
    this.objectsGroup.add(this.ragdollAnalyticLine);

    const analyticPoints: THREE.Vector3[] = [];
    for (let t = 0; t <= 4.0; t += 0.05) {
      const x = v0x * t;
      const y = h0 + v0y * t - 0.5 * g * t * t;
      if (y < 0.2 && t > 0.2) {
        analyticPoints.push(new THREE.Vector3(x, 0.2, 0));
        break;
      }
      analyticPoints.push(new THREE.Vector3(x, Math.max(0.2, y), 0));
    }
    this.setLinePoints(this.ragdollAnalyticLine, analyticPoints);
    this.ragdollAnalyticLine.computeLineDistances();

    // B. Real-time Simulated COM Trail (EMERALD DOTTED LINE)
    const simTrailGeo = new THREE.BufferGeometry();
    const simTrailMat = new THREE.LineDashedMaterial({
      color: 0x10b981,
      dashSize: 0.35,
      gapSize: 0.2,
      linewidth: 3,
    });
    this.ragdollSimTrailLine = new THREE.Line(simTrailGeo, simTrailMat);
    this.ragdollSimTrailLine.name = 'ragdoll-sim-trail-line';
    this.objectsGroup.add(this.ragdollSimTrailLine);

    // C. Dotted Beads along COM Trajectory
    const trailDotsGroup = new THREE.Group();
    trailDotsGroup.name = 'ragdoll-trail-dots-group';
    const beadGeo = new THREE.SphereGeometry(0.09, 12, 12);
    const beadMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    for (let i = 0; i < 80; i++) {
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.visible = false;
      trailDotsGroup.add(bead);
    }
    this.ragdollTrailDotsGroup = trailDotsGroup;
    this.objectsGroup.add(trailDotsGroup);

    // 7. Mass-Weighted Radii Rays from COM to each bone (LineSegments)
    const limbLinesGeo = new THREE.BufferGeometry();
    const limbLinesMat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.4,
    });
    this.ragdollLimbConnectingLines = new THREE.LineSegments(limbLinesGeo, limbLinesMat);
    this.objectsGroup.add(this.ragdollLimbConnectingLines);

    // 8. Vector Helpers in this.vectorGroup
    const gravityArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, h0, 0),
      2.5,
      0xef4444,
      0.5,
      0.25
    );
    gravityArrow.name = 'ragdoll-fext-arrow';
    this.vectorGroup.add(gravityArrow);

    const vcmArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, h0, 0),
      2.0,
      0x38bdf8,
      0.45,
      0.22
    );
    vcmArrow.name = 'ragdoll-vcm-arrow';
    this.vectorGroup.add(vcmArrow);
  }

  private updateRagdollCOM(ctx: SimRenderContext) {
    if (!this.ragdollSimulator) return;

    const ragParams: RagdollSimParams = {
      dropHeight: ctx.params.dropHeight ?? 15,
      v0x: ctx.params.v0x ?? 10,
      v0y: ctx.params.v0y ?? 8,
      gravityPreset: ctx.params.gravityPreset ?? 1,
      freezeJoints: ctx.params.freezeJoints ?? 0,
      flailTorque: ctx.params.flailTorque ?? 40,
      initialSpin: ctx.params.initialSpin ?? 0,
    };
    this.ragdollSimulator.stepTo(ctx.simTime, ragParams);

    const diag = this.ragdollSimulator.getCOMState();
    const simCOM = diag.simCOM;

    // 1. Update each bone's transform
    RAGDOLL_BONES.forEach((bone) => {
      const transform = this.ragdollSimulator!.getBodyTransform(bone.id);
      const meshGroup = this.ragdollMeshes.get(bone.id);
      if (transform && meshGroup) {
        meshGroup.position.copy(transform.position);
        meshGroup.quaternion.copy(transform.rotation);
      }
    });

    // 2. Update COM Beacon
    if (this.ragdollComBeacon) {
      this.ragdollComBeacon.position.copy(simCOM);
      if (this.ragdollComBeacon.children.length > 2) {
        this.ragdollComBeacon.children[1].rotation.z += 0.02;
        this.ragdollComBeacon.children[2].rotation.x += 0.02;
      }
    }

    // 3. Update Simulated COM Trail (Dotted)
    if (this.ragdollSimTrailLine && diag.trajectoryPoints.length > 1) {
      this.setLinePoints(this.ragdollSimTrailLine, diag.trajectoryPoints);
      this.ragdollSimTrailLine.computeLineDistances();
      this.ragdollSimTrailLine.visible = ctx.showTrajectory;
    }

    // 4. Update Dotted Trail Beads
    if (this.ragdollTrailDotsGroup) {
      this.ragdollTrailDotsGroup.visible = ctx.showTrajectory;
      const pts = diag.trajectoryPoints;
      const totalDots = this.ragdollTrailDotsGroup.children.length;
      for (let i = 0; i < totalDots; i++) {
        const dot = this.ragdollTrailDotsGroup.children[i] as THREE.Mesh;
        if (i < pts.length && i % 2 === 0) {
          dot.position.copy(pts[i]);
          dot.visible = ctx.showTrajectory;
        } else {
          dot.visible = false;
        }
      }
    }

    // 5. Update Limb-to-COM connecting rays
    if (this.ragdollLimbConnectingLines && diag.segments.length > 0) {
      const segPts: THREE.Vector3[] = [];
      diag.segments.forEach((seg) => {
        segPts.push(simCOM.clone(), seg.position.clone());
      });
      this.setLinePoints(this.ragdollLimbConnectingLines, segPts);
    }

    // 6. Update Vector Arrows & HUD Labels
    const fextArrow = this.vectorGroup.getObjectByName('ragdoll-fext-arrow') as THREE.ArrowHelper;
    if (fextArrow) {
      fextArrow.position.copy(simCOM);
      const g = ctx.params.gravityPreset === 0 ? 1.62 : ctx.params.gravityPreset === 1 ? 9.81 : ctx.params.gravityPreset === 2 ? 24.79 : 0;
      const fLen = Math.min(4.0, Math.max(0.5, (g / 9.81) * 2.2));
      fextArrow.setDirection(new THREE.Vector3(0, -1, 0));
      fextArrow.setLength(fLen, 0.4, 0.2);
      this.updateArrowLabel(
        'ragdoll-fext-arrow',
        `Σ F_ext = ${(70.0 * g).toFixed(1)} N (Down)`,
        '#ef4444',
        new THREE.Vector3(simCOM.x + 0.6, simCOM.y - 1.2, simCOM.z),
        ctx.showVectors
      );
    }

    const vcmArrow = this.vectorGroup.getObjectByName('ragdoll-vcm-arrow') as THREE.ArrowHelper;
    if (vcmArrow) {
      vcmArrow.position.copy(simCOM);
      const vMag = diag.simVelocity.length();
      const vDir = vMag > 0.05 ? diag.simVelocity.clone().normalize() : new THREE.Vector3(1, 0, 0);
      const vLen = Math.min(4.5, Math.max(0.4, vMag * 0.22));
      vcmArrow.setDirection(vDir);
      vcmArrow.setLength(vLen, 0.4, 0.2);
      this.updateArrowLabel(
        'ragdoll-vcm-arrow',
        `v_cm = ${vMag.toFixed(2)} m/s`,
        '#38bdf8',
        new THREE.Vector3(simCOM.x + vDir.x * vLen + 0.4, simCOM.y + vDir.y * vLen + 0.3, simCOM.z),
        ctx.showVectors
      );
    }

    const errMm = (diag.errorMeters * 1000).toFixed(1);
    this.updateArrowLabel(
      'ragdoll-com-status',
      `C.O.M. [x: ${simCOM.x.toFixed(2)}m, y: ${simCOM.y.toFixed(2)}m] | Err: ${errMm} mm | Σ F_int ≡ 0 N`,
      '#10b981',
      new THREE.Vector3(simCOM.x, simCOM.y + 0.8, simCOM.z),
      ctx.showLabels
    );
  }

  // ==========================================
  // 32. VAN DE GRAAFF GENERATOR & DIELECTRIC BREAKDOWN
  // ==========================================
  private setupVanDeGraaff(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const vdgGroup = new THREE.Group();
    vdgGroup.name = 'vdg-generator-group';

    // 1. Heavy Circular Laboratory Base & Shock Absorber Feet
    const baseMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0x475569,
      metalness: 0.85,
      roughness: 0.3,
    });
    const basePedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 0.8, 36), baseMat);
    basePedestal.position.set(-3.0, -4.0, 0);
    vdgGroup.add(basePedestal);

    // Motor Housing at Base
    const motorBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.8, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    motorBox.position.set(-3.0, -2.7, 0);
    vdgGroup.add(motorBox);

    // Power Toggle Switch
    const switchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.5, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.5 })
    );
    switchMesh.position.set(-3.0, -2.5, 1.15);
    vdgGroup.add(switchMesh);

    // 2. Insulating Transparent Acrylic Column
    const columnMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.94,
      opacity: 0.28,
      transparent: true,
      roughness: 0.08,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const column = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 6.4, 32, 1, true), columnMat);
    column.position.set(-3.0, 1.4, 0);
    vdgGroup.add(column);

    // Upper and Lower Machined Aluminum Mounting Collars
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 });
    [-1.8, 4.6].forEach((cy) => {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.14, 16, 36), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(-3.0, cy, 0);
      vdgGroup.add(collar);
    });

    // 3. Conveyor Pulleys & Continuous Moving Rubber Belt
    // Lower driving pulley
    const lowerPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.4, 24), collarMat);
    lowerPulley.rotation.z = Math.PI / 2;
    lowerPulley.position.set(-3.0, -1.6, 0);
    vdgGroup.add(lowerPulley);

    // Upper collector pulley
    const upperPulley = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 1.4, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 })
    );
    upperPulley.rotation.z = Math.PI / 2;
    upperPulley.position.set(-3.0, 4.4, 0);
    vdgGroup.add(upperPulley);

    // Running Rubber Belt (Dual flat ribbons)
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
    const beltFront = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 6.0), beltMat);
    beltFront.position.set(-3.0, 1.4, 0.5);
    vdgGroup.add(beltFront);

    const beltBack = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 6.0), beltMat);
    beltBack.position.set(-3.0, 1.4, -0.5);
    beltBack.rotation.y = Math.PI;
    vdgGroup.add(beltBack);

    // Conveyor static charge bead markers (animated upward)
    const chargeBeadsGroup = new THREE.Group();
    chargeBeadsGroup.name = 'vdg-belt-charges';
    for (let i = 0; i < 16; i++) {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      bead.position.set(-3.0 + ((i % 3) - 1) * 0.35, -1.5 + (i * 5.8) / 16, 0.55);
      chargeBeadsGroup.add(bead);
    }
    vdgGroup.add(chargeBeadsGroup);

    // Lower Ground Spray Comb with Sharp Needle Tips
    const combMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.2 });
    const lowerComb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.4), combMat);
    lowerComb.position.set(-3.0, -1.4, 0.7);
    vdgGroup.add(lowerComb);

    // 4. Large Hollow Spherical Terminal Dome
    const domeGroup = new THREE.Group();
    domeGroup.name = 'vdg-dome-group';
    domeGroup.position.set(-3.0, 5.2, 0);

    const domeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.96,
      roughness: 0.12,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 48, 48), domeMat);
    dome.name = 'vdg-dome-mesh';
    domeGroup.add(dome);

    // Corona Discharge Aura
    const coronaAura = new THREE.Mesh(
      new THREE.SphereGeometry(2.65, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.0, wireframe: true })
    );
    coronaAura.name = 'vdg-corona-aura';
    domeGroup.add(coronaAura);
    vdgGroup.add(domeGroup);

    // 5. Articulated Grounding Discharge Wand & Counter-Electrode Sphere
    const wandGroup = new THREE.Group();
    wandGroup.name = 'vdg-ground-wand';
    wandGroup.position.set(3.5, 0, 0);

    const wandStandMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const wandBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.6, 24), wandStandMat);
    wandBase.position.y = -3.8;
    wandGroup.add(wandBase);

    const wandStem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7.8, 16), wandStandMat);
    wandStem.position.y = 0.1;
    wandGroup.add(wandStem);

    // Insulated Handle and Counter-Electrode Sphere
    const counterSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1 })
    );
    counterSphere.name = 'counter-sphere';
    counterSphere.position.set(0, 5.2, 0);
    wandGroup.add(counterSphere);

    // Flexible Grounding Cable to Bench
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 5.0, 12),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.6 })
    );
    cable.position.set(0.6, -1.8, 0);
    wandGroup.add(cable);

    vdgGroup.add(wandGroup);

    // 6. High-Voltage Electric Spark Discharge Arcs (Zero-GC Persistent Lines)
    const sparksGroup = new THREE.Group();
    sparksGroup.name = 'vdg-sparks-group';
    for (let s = 0; s < 3; s++) {
      const sparkGeo = new THREE.BufferGeometry();
      const sparkPts: THREE.Vector3[] = [];
      for (let p = 0; p <= 12; p++) sparkPts.push(new THREE.Vector3(0, 0, 0));
      sparkGeo.setFromPoints(sparkPts);
      const sparkMat = new THREE.LineBasicMaterial({
        color: s === 0 ? 0xffffff : s === 1 ? 0x818cf8 : 0x38bdf8,
        linewidth: 3,
        transparent: true,
        opacity: 0.0,
      });
      const sparkLine = new THREE.Line(sparkGeo, sparkMat);
      sparkLine.name = `spark-line-${s}`;
      sparksGroup.add(sparkLine);
    }
    vdgGroup.add(sparksGroup);

    this.objectsGroup.add(vdgGroup);

    // Vectors: Surface Field E and Spray Current I
    this.createArrow('vdg-field-arrow', 0x38bdf8);
    this.createArrow('vdg-current-arrow', 0xf59e0b);
  }

  private updateVanDeGraaff(ctx: SimRenderContext) {
    const { domeRadius = 0.25, sprayCurrent = 20, sparkGap = 8, dielectricStrength = 3.0 } = ctx.params;
    const R = Math.max(0.1, Math.min(0.5, domeRadius || 0.25));
    const d_cm = Math.max(2, Math.min(20, sparkGap || 8));
    const Eb = Math.max(1.0, dielectricStrength || 3.0) * 1e6; // V/m

    // Theoretical maximum breakdown voltage
    const V_max = Eb * R; // in Volts
    // Charging cycle with period ~2.5s
    const period = 2.5;
    const cycle = ctx.simTime % period;
    const tau = 1.0;
    const V_live = V_max * Math.min(1.0, (1 - Math.exp(-cycle / tau)) * 1.04);
    const isSparksActive = cycle > 2.38 || V_live >= V_max * 0.98;

    // Scale 3D Dome according to parameter
    const domeGroup = this.objectsGroup.getObjectByName('vdg-dome-group');
    if (domeGroup) {
      const domeScale = R / 0.25;
      domeGroup.scale.set(domeScale, domeScale, domeScale);

      // Corona discharge aura glow
      const corona = domeGroup.getObjectByName('vdg-corona-aura') as THREE.Mesh;
      if (corona) {
        const auraMat = corona.material as THREE.MeshBasicMaterial;
        auraMat.opacity = Math.max(0, (V_live / V_max - 0.7) * 1.5);
      }
    }

    // Position Grounding Discharge Wand according to sparkGap
    const wand = this.objectsGroup.getObjectByName('vdg-ground-wand');
    const domeX = -3.0;
    const domeRight = domeX + (R / 0.25) * 2.4;
    const wandX = domeRight + (d_cm / 8.0) * 2.8;
    if (wand) {
      wand.position.x = wandX;
    }

    // Animate charge conveyor beads moving upward
    const beadsGroup = this.objectsGroup.getObjectByName('vdg-belt-charges') as THREE.Group;
    if (beadsGroup) {
      const speed = 4.0;
      beadsGroup.children.forEach((b, idx) => {
        const initY = -1.5 + (idx * 5.8) / 16;
        const curY = -1.5 + ((initY + 1.5 + ctx.simTime * speed) % 5.8);
        b.position.y = curY;
      });
    }

    // Dynamic Electric Spark Lightning Discharge
    const sparksGroup = this.objectsGroup.getObjectByName('vdg-sparks-group') as THREE.Group;
    if (sparksGroup) {
      sparksGroup.children.forEach((obj, sIdx) => {
        const line = obj as THREE.Line;
        const mat = line.material as THREE.LineBasicMaterial;
        if (isSparksActive) {
          mat.opacity = 1.0;
          const pts: THREE.Vector3[] = [];
          const numSegs = 12;
          const p1 = new THREE.Vector3(domeRight, 5.2, 0);
          const p2 = new THREE.Vector3(wandX - 1.0, 5.2, 0);

          for (let i = 0; i <= numSegs; i++) {
            const t = i / numSegs;
            const px = p1.x + (p2.x - p1.x) * t;
            const jitterY = i === 0 || i === numSegs ? 0 : (Math.random() - 0.5) * 0.9;
            const jitterZ = i === 0 || i === numSegs ? 0 : (Math.random() - 0.5) * 0.9;
            pts.push(new THREE.Vector3(px, 5.2 + jitterY, jitterZ));
          }
          this.setLinePoints(line, pts);
        } else {
          mat.opacity = 0.0;
        }
      });
    }

    // Vector: Surface Field E (radial outward)
    const fieldArrow = this.vectorGroup.getObjectByName('vdg-field-arrow') as THREE.ArrowHelper;
    if (fieldArrow) {
      fieldArrow.position.set(domeX + (R / 0.25) * 2.4, 5.2, 0);
      fieldArrow.setDirection(new THREE.Vector3(1, 0.4, 0).normalize());
      fieldArrow.setLength(Math.max(0.2, (V_live / V_max) * 2.8), 0.4, 0.2);
    }

    // Vector: Conveyor current (upward)
    const curArrow = this.vectorGroup.getObjectByName('vdg-current-arrow') as THREE.ArrowHelper;
    if (curArrow) {
      curArrow.position.set(domeX - 0.9, 1.4, 0.6);
      curArrow.setDirection(new THREE.Vector3(0, 1, 0));
      curArrow.setLength(1.8, 0.4, 0.2);
    }

    const kv = (V_live / 1000).toFixed(0);
    const maxKv = (V_max / 1000).toFixed(0);
    const statusText = isSparksActive ? '⚡ DIELECTRIC BREAKDOWN SPARK' : 'Charging Belt Transmitting';
    this.updateArrowLabel(
      'vdg-live-status',
      `V = ${kv} kV / ${maxKv} kV | E = ${(V_live / (R * 1e6)).toFixed(2)} MV/m | Gap d = ${d_cm} cm | ${statusText}`,
      isSparksActive ? '#ef4444' : '#38bdf8',
      new THREE.Vector3(-0.5, 8.2, 0),
      ctx.showLabels
    );
  }

  // ==========================================
  // 33. WHEATSTONE METER BRIDGE LABORATORY APPARATUS
  // ==========================================
  private setupMeterBridge(ctx: SimRenderContext) {
    const isDark = ctx.isDark;
    const mbGroup = new THREE.Group();
    mbGroup.name = 'meter-bridge-apparatus-group';

    // 1. Polished Teakwood 1.0-Meter Baseboard
    const woodMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x451a03 : 0x78350f,
      roughness: 0.5,
      metalness: 0.1,
    });
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 8.0), woodMat);
    baseboard.position.set(0, -2.5, 0);
    mbGroup.add(baseboard);

    // Millimeter Inlaid Scale Plate along front
    const scalePlate = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 0.05, 0.8),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    scalePlate.position.set(0, -2.08, 1.2);
    mbGroup.add(scalePlate);

    // Metric graduation ticks (0 to 100 cm)
    for (let c = -9.0; c <= 9.0; c += 0.9) {
      const isMajor = Math.round(c * 10) % 9 === 0;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.02, isMajor ? 0.6 : 0.3),
        new THREE.MeshBasicMaterial({ color: 0x0f172a })
      );
      tick.position.set(c, -2.05, 1.2);
      mbGroup.add(tick);
    }

    // 2. Uniform 1.0-Meter Manganin / Constantan Bridge Wire
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 });
    const bridgeWire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 18.2, 16), wireMat);
    bridgeWire.rotation.z = Math.PI / 2;
    bridgeWire.position.set(0, -2.0, 1.2);
    mbGroup.add(bridgeWire);

    // 3. Thick Heavy Low-Resistance Copper Connecting Strips
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.15 });
    // Left L-plate
    const leftPlate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 4.0), copperMat);
    leftPlate.position.set(-9.8, -2.0, -0.6);
    mbGroup.add(leftPlate);

    // Right L-plate
    const rightPlate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 4.0), copperMat);
    rightPlate.position.set(9.8, -2.0, -0.6);
    mbGroup.add(rightPlate);

    // Central I-plate (creating left gap and right gap)
    const centerPlate = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.15, 1.8), copperMat);
    centerPlate.position.set(0, -2.0, -1.8);
    mbGroup.add(centerPlate);

    // Knurled Brass Binding Terminals
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.2 });
    [-9.2, -4.5, -2.2, 2.2, 4.5, 9.2].forEach((tx) => {
      const term = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.6, 16), brassMat);
      term.position.set(tx, -1.7, -1.8);
      mbGroup.add(term);
    });

    // 4. Standard Resistance Box (R) in Left Gap (x = -5.8)
    const rBoxGroup = new THREE.Group();
    rBoxGroup.name = 'resistance-box';
    rBoxGroup.position.set(-5.8, -1.2, -1.8);

    const rBoxCase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 1.8), woodMat);
    rBoxGroup.add(rBoxCase);

    const rBoxTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.1, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    rBoxTop.position.y = 0.75;
    rBoxGroup.add(rBoxTop);

    // Brass plug blocks
    for (let p = -1.0; p <= 1.0; p += 0.5) {
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.45, 12), brassMat);
      plug.position.set(p, 1.0, 0);
      rBoxGroup.add(plug);
    }
    mbGroup.add(rBoxGroup);

    // 5. Unknown Resistance Spool (S) in Right Gap (x = +5.8)
    const sSpoolGroup = new THREE.Group();
    sSpoolGroup.name = 'unknown-resistance-spool';
    sSpoolGroup.position.set(5.8, -1.2, -1.8);

    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const spoolCore = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.6, 24), ceramicMat);
    sSpoolGroup.add(spoolCore);

    // Tightly wound resistance wire coils
    const coilMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, metalness: 0.8, roughness: 0.3 });
    const wireCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.2, 24), coilMat);
    sSpoolGroup.add(wireCoil);
    mbGroup.add(sSpoolGroup);

    // 6. Sensitive Center-Zero Dead-Beat Galvanometer (at x = 0, y = 1.6, z = -1.8)
    const galvGroup = new THREE.Group();
    galvGroup.name = 'dead-beat-galvanometer';
    galvGroup.position.set(0, 0.8, -1.8);

    const galvCase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 1.4, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
    );
    galvCase.rotation.x = Math.PI / 2;
    galvGroup.add(galvCase);

    // Dial Glass & Graduated Scale (-30 ... 0 ... +30)
    const galvFace = new THREE.Mesh(
      new THREE.CircleGeometry(1.48, 32),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    galvFace.position.z = 0.72;
    galvGroup.add(galvFace);

    // Center-Zero Marker Ring
    const zeroMark = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.4, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    zeroMark.position.set(0, 0.8, 0.74);
    galvGroup.add(zeroMark);

    // Pivoted Red Indicator Needle
    const needlePivot = new THREE.Group();
    needlePivot.name = 'galv-needle-pivot';
    needlePivot.position.set(0, -0.4, 0.75);

    const needleMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.04, 1.3, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    needleMesh.position.y = 0.65;
    needlePivot.add(needleMesh);
    galvGroup.add(needlePivot);
    mbGroup.add(galvGroup);

    // 7. Sliding Jockey with Knife-Edge Contact Point
    const jockeyGroup = new THREE.Group();
    jockeyGroup.name = 'meter-bridge-jockey';
    jockeyGroup.position.set(-1.8, -1.2, 1.2);

    // Insulated handle
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.6, 16), handleMat);
    handle.position.y = 1.0;
    jockeyGroup.add(handle);

    // Brass knife edge
    const knife = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 4), brassMat);
    knife.rotation.y = Math.PI / 4;
    knife.position.y = 0.1;
    jockeyGroup.add(knife);

    mbGroup.add(jockeyGroup);

    // Insulated Copper Connecting Leads (Center terminal -> Galvanometer -> Sliding Jockey)
    const bridgeToGalvLeadGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.7, -1.8),
      new THREE.Vector3(-0.35, -0.5, -1.8),
      new THREE.Vector3(-0.35, 0.1, -1.8),
    ]);
    mbGroup.add(new THREE.Line(bridgeToGalvLeadGeo, new THREE.LineBasicMaterial({ color: 0xef4444, linewidth: 2 })));

    const galvToJockeyLeadGeo = new THREE.BufferGeometry();
    galvToJockeyLeadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    const galvToJockeyLead = new THREE.Line(
      galvToJockeyLeadGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 })
    );
    galvToJockeyLead.name = 'mb-jockey-lead';
    mbGroup.add(galvToJockeyLead);

    this.objectsGroup.add(mbGroup);

    // Arrow Helpers for Galvanometer Deflection
    this.createArrow('mb-ig-arrow', 0x10b981);
  }

  private updateMeterBridge(ctx: SimRenderContext) {
    const { standardR = 10, unknownS = 15, jockeyPos = 40 } = ctx.params;
    const R = Math.max(1, standardR || 10);
    const S = Math.max(1, unknownS || 15);
    const l1 = Math.max(5, Math.min(95, jockeyPos || 40));

    // Exact theoretical null point length: l_null = (R / (R + S)) * 100
    const l_null = (R / (R + S)) * 100;
    const imbalanceCm = (l1 - l_null);
    const isBalanced = Math.abs(imbalanceCm) < 0.5;

    // Calculated S from current jockey setting
    const S_calc = R * ((100 - l1) / l1);

    // Map jockey length l1 ∈ [0, 100] to 3D X coordinate ∈ [-9.0, +9.0]
    const jockey3DX = -9.0 + (l1 / 100) * 18.0;
    const jockey = this.objectsGroup.getObjectByName('meter-bridge-jockey');
    if (jockey) {
      jockey.position.x = jockey3DX;
    }

    // Update flexible jumper lead between Galvanometer terminal and Sliding Jockey top
    const jockeyLead = this.objectsGroup.getObjectByName('mb-jockey-lead') as THREE.Line;
    if (jockeyLead) {
      const posAttr = jockeyLead.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (posAttr && posAttr.array) {
        const arr = posAttr.array as Float32Array;
        arr[0] = 0.4; arr[1] = 0.1; arr[2] = -1.6;
        arr[3] = jockey3DX * 0.35; arr[4] = -0.35; arr[5] = -0.4;
        arr[6] = jockey3DX * 0.75; arr[7] = -0.25; arr[8] = 0.65;
        arr[9] = jockey3DX; arr[10] = 0.65; arr[11] = 1.2;
        posAttr.needsUpdate = true;
        jockeyLead.geometry.computeBoundingSphere();
      }
    }

    // Galvanometer needle deflection proportional to bridge imbalance
    const needlePivot = this.objectsGroup.getObjectByName('galv-needle-pivot');
    if (needlePivot) {
      // Angular deflection in radians, max ±45°
      const maxAngle = Math.PI / 4;
      const targetAngle = -Math.max(-maxAngle, Math.min(maxAngle, (imbalanceCm / 35) * maxAngle));
      needlePivot.rotation.z = targetAngle;
    }

    // Arrow helper for galvanometer current
    const igArrow = this.vectorGroup.getObjectByName('mb-ig-arrow') as THREE.ArrowHelper;
    if (igArrow) {
      const igMag = Math.abs(imbalanceCm) * 0.08;
      const igDir = imbalanceCm >= 0 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      igArrow.position.set(0, 2.5, -1.8);
      igArrow.setDirection(igDir);
      igArrow.setLength(Math.max(0.1, igMag), 0.3, 0.15);
      igArrow.visible = !isBalanced && ctx.showVectors;
    }

    const stateDesc = isBalanced ? '⭐ NULL DEFLECTION (BALANCED)' : imbalanceCm > 0 ? 'Deflection → RIGHT' : 'Deflection ← LEFT';
    this.updateArrowLabel(
      'meter-bridge-status',
      `l₁ = ${l1.toFixed(1)} cm | Null: ${l_null.toFixed(1)} cm | R = ${R} Ω | S_true = ${S} Ω | S_calc = ${S_calc.toFixed(2)} Ω | ${stateDesc}`,
      isBalanced ? '#10b981' : '#f59e0b',
      new THREE.Vector3(0, 3.8, 0),
      ctx.showLabels
    );
  }

  private setupDefault() {
    const geo = new THREE.BoxGeometry(2, 2, 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8 });
    this.objectsGroup.add(new THREE.Mesh(geo, mat));
  }
}
