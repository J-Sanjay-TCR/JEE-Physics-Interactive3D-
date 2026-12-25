import * as THREE from 'three';
import type { SimRenderContext } from '../SimulationRenderer';
import type { OpticsHostBridge } from '../optics/RayOpticsLabRenderer';

/**
 * Modular 3D Renderer for the 8 CBSE Class 11/12 & JEE Main/Advanced Curriculum Labs:
 *   1. capacitance-dielectric         (Ch.12.2: Parallel-Plate Capacitor, Dielectric Slab, Bound Charges & Field Lines)
 *   2. magnetism-matter-dipole        (Ch.12.5: Bar Magnet Dipole Torque, Field Loops, Dia/Para/Ferro Sample & B-H Behavior)
 *   3. em-waves-maxwell               (Ch.12.8: Orthogonal E ⊥ B ⊥ k Wave, Poynting Vector, Displacement Current & Spectrum)
 *   4. semiconductor-pn-logic         (Ch.12.14: p-n Junction Depletion Layer, Carriers, Bias & Interactive Logic Gate Bench)
 *   5. thermal-expansion-calorimetry  (Ch.11.10: Metal Rod Thermal Expansion Micrometer & Copper Calorimeter Phase Chamber)
 *   6. ktg-maxwell-chamber            (Ch.11.12: Kinetic Theory Piston Chamber with Instanced Speed-Colored Gas Molecules)
 *   7. rutherford-scattering          (Ch.12.12: Geiger-Marsden Alpha Scattering with Exact Hyperbolic Coulomb Trajectories)
 *   8. resonance-tube-sound           (Unit 20 Practical: Resonance Column Tube, Water Level, Tuning Fork & Standing Wave)
 */
export class CurriculumLabsRenderer {
  private labGroup: THREE.Group | null = null;

  // Scratch vectors & object3D to keep per-frame allocations at zero
  private readonly dummy = new THREE.Object3D();
  private readonly scratchV1 = new THREE.Vector3();
  private readonly scratchV2 = new THREE.Vector3();
  private readonly scratchColor = new THREE.Color();

  // 1. Capacitance handles
  private capTopPlate: THREE.Mesh | null = null;
  private capBotPlate: THREE.Mesh | null = null;
  private capDielectric: THREE.Group | null = null;
  private capDielectricBody: THREE.Mesh | null = null;
  private capFieldLines: THREE.Group | null = null;
  private capEnergyCore: THREE.Mesh | null = null;
  private capBoundTop: THREE.Group | null = null;
  private capBoundBot: THREE.Group | null = null;
  private capBatteryLed: THREE.Mesh | null = null;
  private capTopWire: THREE.Line | null = null;
  private capBotWire: THREE.Line | null = null;
  private capPillars: THREE.Group[] = [];

  // 2. Magnetism & Matter handles
  private magPivot: THREE.Group | null = null;
  private magExtLines: THREE.Line[] = [];
  private magSample: THREE.Mesh | null = null;
  private magTorqueArrow: THREE.ArrowHelper | null = null;
  private magMomentArrow: THREE.ArrowHelper | null = null;
  private magDomainArrows: THREE.InstancedMesh | null = null;

  // 3. EM Waves handles
  private emELine: THREE.Line | null = null;
  private emBLine: THREE.Line | null = null;
  private emERibbon: THREE.Mesh | null = null;
  private emBRibbon: THREE.Mesh | null = null;
  private emEVectors: THREE.ArrowHelper[] = [];
  private emBVectors: THREE.ArrowHelper[] = [];
  private emPoyntingArrow: THREE.ArrowHelper | null = null;
  private emBandGlow: THREE.Mesh | null = null;
  private readonly emSamples = 120;
  private readonly emEPts: THREE.Vector3[] = Array.from({ length: 120 }, () => new THREE.Vector3());
  private readonly emBPts: THREE.Vector3[] = Array.from({ length: 120 }, () => new THREE.Vector3());

  // 4. Semiconductor p-n & Logic Gate handles
  private semiDepletion: THREE.Mesh | null = null;
  private semiElectrons: THREE.InstancedMesh | null = null;
  private semiHoles: THREE.InstancedMesh | null = null;
  private semiLedA: THREE.Mesh | null = null;
  private semiLedB: THREE.Mesh | null = null;
  private semiLedOut: THREE.Mesh | null = null;
  private semiGateBadgeMat: THREE.MeshStandardMaterial | null = null;

  // 5. Thermal Expansion & Calorimetry handles
  private thmRod: THREE.Mesh | null = null;
  private thmRodTip: THREE.Mesh | null = null;
  private thmBurnerGlow: THREE.Mesh | null = null;
  private thmCalFluid: THREE.Mesh | null = null;
  private thmThermMercury: THREE.Mesh | null = null;

  // 6. KTG chamber handles
  private ktgPiston: THREE.Group | null = null;
  private ktgMolecules: THREE.InstancedMesh | null = null;
  private readonly ktgCount = 96;
  private ktgPos: Float32Array = new Float32Array(96 * 3);
  private ktgVel: Float32Array = new Float32Array(96 * 3);
  private ktgInitSeed = -1;

  // 7. Rutherford scattering handles
  private ruthNucleus: THREE.Mesh | null = null;
  private ruthAlphaInst: THREE.InstancedMesh | null = null;
  private ruthTrajLines: THREE.Line[] = [];
  private ruthClosestMarker: THREE.Mesh | null = null;

  // 8. Resonance tube handles
  private resWaterMesh: THREE.Mesh | null = null;
  private resForkProngL: THREE.Mesh | null = null;
  private resForkProngR: THREE.Mesh | null = null;
  private resWaveLinePos: THREE.Line | null = null;
  private resWaveLineNeg: THREE.Line | null = null;
  private resNodeMarkers: THREE.Mesh[] = [];
  private resReservoirGroup: THREE.Group | null = null;
  private resHoseMesh: THREE.Mesh | null = null;
  private resLastResY = Number.NaN;
  private readonly resWaveSamples = 80;
  private readonly resPtsPos: THREE.Vector3[] = Array.from({ length: 80 }, () => new THREE.Vector3());
  private readonly resPtsNeg: THREE.Vector3[] = Array.from({ length: 80 }, () => new THREE.Vector3());

  constructor(private host: OpticsHostBridge) {}

  public cleanup() {
    this.labGroup = null;

    this.capTopPlate = null;
    this.capBotPlate = null;
    this.capDielectric = null;
    this.capDielectricBody = null;
    this.capFieldLines = null;
    this.capEnergyCore = null;
    this.capBoundTop = null;
    this.capBoundBot = null;
    this.capBatteryLed = null;
    this.capTopWire = null;
    this.capBotWire = null;
    this.capPillars = [];

    this.magPivot = null;
    this.magExtLines = [];
    this.magSample = null;
    this.magTorqueArrow = null;
    this.magMomentArrow = null;
    this.magDomainArrows = null;

    this.emELine = null;
    this.emBLine = null;
    this.emERibbon = null;
    this.emBRibbon = null;
    this.emEVectors = [];
    this.emBVectors = [];
    this.emPoyntingArrow = null;
    this.emBandGlow = null;

    this.semiDepletion = null;
    this.semiElectrons = null;
    this.semiHoles = null;
    this.semiLedA = null;
    this.semiLedB = null;
    this.semiLedOut = null;
    this.semiGateBadgeMat = null;

    this.thmRod = null;
    this.thmRodTip = null;
    this.thmBurnerGlow = null;
    this.thmCalFluid = null;
    this.thmThermMercury = null;

    this.ktgPiston = null;
    this.ktgMolecules = null;
    this.ktgInitSeed = -1;

    this.ruthNucleus = null;
    this.ruthAlphaInst = null;
    this.ruthTrajLines = [];
    this.ruthClosestMarker = null;

    this.resWaterMesh = null;
    this.resForkProngL = null;
    this.resForkProngR = null;
    this.resWaveLinePos = null;
    this.resWaveLineNeg = null;
    this.resNodeMarkers = [];
    this.resReservoirGroup = null;
    this.resHoseMesh = null;
    this.resLastResY = Number.NaN;
  }

  private resetRootGroup(name: string): THREE.Group {
    if (this.labGroup) {
      this.host.objectsGroup.remove(this.labGroup);
      this.host.disposeObject(this.labGroup);
    }
    const g = new THREE.Group();
    g.name = name;
    this.labGroup = g;
    this.host.objectsGroup.add(g);
    return g;
  }

  private makeLabBase(width: number, depth: number, y: number, isDark: boolean): THREE.Group {
    const base = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x0f172a : 0xdbe4ee,
      roughness: 0.72,
      metalness: 0.18,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.36, depth), deckMat);
    deck.position.y = y - 0.18;
    deck.receiveShadow = true;
    base.add(deck);

    const trimMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x94a3b8,
      roughness: 0.4,
      metalness: 0.65,
    });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.08, depth + 0.16), trimMat);
    trim.position.y = y - 0.36;
    base.add(trim);
    return base;
  }

  private makeArrow(colorHex: number, length = 2.0): THREE.ArrowHelper {
    return new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
      length,
      colorHex,
      Math.min(0.45, length * 0.25),
      Math.min(0.24, length * 0.14)
    );
  }

  // =========================================================================
  // 1. CAPACITANCE & DIELECTRIC LAB (Class 12 Ch. 2)
  // =========================================================================
  public setupCapacitance(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('capacitance-lab');
    root.add(this.makeLabBase(12.5, 7.6, -2.5, ctx.isDark));

    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.88,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.35,
      metalness: 0.8,
    });

    // Vertical guide pillars holding adjustable plates (repositioned dynamically outside scaled plates)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pg = new THREE.Group();
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.2, 16), steelMat);
        pillar.position.set(0, 0.1, 0);
        pg.add(pillar);
        const insulator = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.26, 0.28, 16),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 })
        );
        insulator.position.set(0, -2.36, 0);
        pg.add(insulator);
        pg.position.set(sx * 3.1, 0, sz * 2.05);
        this.capPillars.push(pg);
        root.add(pg);
      }
    }

    // Bottom & Top parallel plates (scaled along X/Z by area parameter)
    this.capBotPlate = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 3.6), copperMat);
    this.capBotPlate.position.set(0, -1.2, 0);
    root.add(this.capBotPlate);

    const topPlateMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.32,
      metalness: 0.72,
    });
    this.capTopPlate = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 3.6), topPlateMat);
    this.capTopPlate.position.set(0, 1.2, 0);
    root.add(this.capTopPlate);

    // Subtle energy density core inside gap
    this.capEnergyCore = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 2.0, 3.3),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    root.add(this.capEnergyCore);

    // Uniform E-field arrows grid
    this.capFieldLines = new THREE.Group();
    for (let ix = -2; ix <= 2; ix++) {
      for (let iz = -1; iz <= 1; iz++) {
        const arr = new THREE.ArrowHelper(
          new THREE.Vector3(0, -1, 0),
          new THREE.Vector3(ix * 1.05, 1.0, iz * 1.05),
          2.0,
          0x38bdf8,
          0.32,
          0.16
        );
        this.capFieldLines.add(arr);
      }
    }
    root.add(this.capFieldLines);

    // Movable Dielectric slab + bound surface charge markers
    this.capDielectric = new THREE.Group();
    this.capDielectricBody = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 1.9, 3.25),
      new THREE.MeshPhysicalMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.42,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 0.65,
        clearcoatRoughness: 0.15,
      })
    );
    this.capDielectric.add(this.capDielectricBody);

    const boundNegMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const boundPosMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    this.capBoundTop = new THREE.Group();
    this.capBoundBot = new THREE.Group();
    for (let i = -2; i <= 2; i++) {
      const mTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.09), boundNegMat);
      mTop.position.set(i * 0.95, 0.95, 1.66);
      this.capBoundTop.add(mTop);
      const mBot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), boundPosMat);
      mBot.position.set(i * 0.95, -0.95, 1.66);
      this.capBoundBot.add(mBot);
    }
    this.capDielectric.add(this.capBoundTop);
    this.capDielectric.add(this.capBoundBot);
    root.add(this.capDielectric);

    // Side DC Battery Unit seated flush on base deck (y = -2.5)
    const batBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.2, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 })
    );
    batBody.position.set(-4.85, -1.4, 0);
    root.add(batBody);
    const batCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.26, 16), copperMat);
    batCap.position.set(-4.85, -0.17, 0);
    root.add(batCap);
    this.capBatteryLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 1.4,
      })
    );
    this.capBatteryLed.position.set(-4.85, -0.7, 0.74);
    root.add(this.capBatteryLed);

    // Dynamic lead wires tracking plate height, width, and battery connection state
    const wireMat = new THREE.LineBasicMaterial({ color: 0xf59e0b });
    const topWireGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-4.85, -0.04, 0),
      new THREE.Vector3(-4.85, 1.2, 0),
      new THREE.Vector3(-2.8, 1.2, 0),
    ]);
    const botWireGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-4.85, -2.32, 0),
      new THREE.Vector3(-4.85, -1.2, 0),
      new THREE.Vector3(-2.8, -1.2, 0),
    ]);
    this.capTopWire = new THREE.Line(topWireGeo, wireMat);
    this.capBotWire = new THREE.Line(botWireGeo, wireMat);
    root.add(this.capTopWire);
    root.add(this.capBotWire);

    this.updateCapacitance(ctx);
  }

  public updateCapacitance(ctx: SimRenderContext) {
    if (!this.capTopPlate || !this.capBotPlate || !this.capDielectric || !this.capEnergyCore) return;
    const areaCm2 = Math.max(20, ctx.params.area ?? 100);
    const dMm = Math.max(1, ctx.params.separation ?? 5);
    const K = Math.max(1, ctx.params.dielectricK ?? 4);
    const insertFrac = THREE.MathUtils.clamp(ctx.params.insertion ?? 0.5, 0, 1);
    const V0 = Math.max(1, ctx.params.voltage ?? 100);
    const batteryConnected = (ctx.params.batteryMode ?? 0) < 0.5;

    const scaleXZ = Math.sqrt(areaCm2 / 100);
    const gap = THREE.MathUtils.clamp(dMm * 0.34, 0.9, 3.6);
    const halfGap = gap * 0.5;

    this.capTopPlate.scale.set(scaleXZ, 1, scaleXZ);
    this.capBotPlate.scale.set(scaleXZ, 1, scaleXZ);
    this.capTopPlate.position.y = halfGap + 0.12;
    this.capBotPlate.position.y = -halfGap - 0.12;

    const plateW = 5.6 * scaleXZ;
    const plateD = 3.6 * scaleXZ;
    const topPlateY = halfGap + 0.12;
    const botPlateY = -halfGap - 0.12;
    // Keep guide pillars cleanly outside scaled capacitor plates
    const pillarX = Math.max(3.05, plateW * 0.5 + 0.24);
    const pillarZ = Math.max(1.95, plateD * 0.5 + 0.24);
    this.capPillars.forEach((pg, idx) => {
      const sx = idx < 2 ? -1 : 1;
      const sz = idx % 2 === 0 ? -1 : 1;
      pg.position.set(sx * pillarX, 0, sz * pillarZ);
    });
    // Track lead wires dynamically to plate edges and hide when isolated
    if (this.capTopWire && this.capBotWire) {
      this.capTopWire.visible = batteryConnected;
      this.capBotWire.visible = batteryConnected;
      if (batteryConnected) {
        const leftEdgeX = -plateW * 0.5;
        this.host.setLinePoints(this.capTopWire, [
          new THREE.Vector3(-4.85, -0.04, 0),
          new THREE.Vector3(-4.85, topPlateY, 0),
          new THREE.Vector3(leftEdgeX, topPlateY, 0),
        ]);
        this.host.setLinePoints(this.capBotWire, [
          new THREE.Vector3(-4.85, -2.32, 0),
          new THREE.Vector3(-4.85, botPlateY, 0),
          new THREE.Vector3(leftEdgeX, botPlateY, 0),
        ]);
      }
    }

    this.capDielectric.scale.set(scaleXZ, (gap - 0.14) / 1.9, scaleXZ);
    this.capDielectric.position.x = (1 - insertFrac) * (plateW * 0.96);
    this.capDielectric.visible = insertFrac > 0.01;
    if (this.capBoundTop) this.capBoundTop.visible = K > 1.05;
    if (this.capBoundBot) this.capBoundBot.visible = K > 1.05;
    if (this.capDielectricBody) {
      const mat = this.capDielectricBody.material as THREE.MeshPhysicalMaterial;
      mat.opacity = K > 1.05 ? THREE.MathUtils.clamp(0.2 + K * 0.055, 0.2, 0.72) : 0.08;
    }

    const eps0 = 8.854e-12;
    const A = areaCm2 * 1e-4;
    const d = dMm * 1e-3;
    const C0 = (eps0 * A) / d;
    const Ceff = C0 * (1 + insertFrac * (K - 1));
    const V = batteryConnected ? V0 : (C0 * V0) / Math.max(1e-18, Ceff);
    const Q = Ceff * V;
    const E = V / d;
    const U = 0.5 * Q * V;

    this.capEnergyCore.scale.set(scaleXZ, gap / 2.0, scaleXZ);
    const coreMat = this.capEnergyCore.material as THREE.MeshStandardMaterial;
    coreMat.opacity = THREE.MathUtils.clamp(0.06 + (E / 40000) * 0.22, 0.06, 0.34);

    if (this.capFieldLines) {
      const arrowLen = Math.max(0.55, gap - 0.18);
      this.capFieldLines.children.forEach((child, idx) => {
        const arr = child as THREE.ArrowHelper;
        const ix = Math.floor(idx / 3) - 2;
        const iz = (idx % 3) - 1;
        arr.position.set(ix * 1.02 * scaleXZ, halfGap - 0.05, iz * 1.02 * scaleXZ);
        arr.setLength(arrowLen, Math.min(0.32, arrowLen * 0.24), 0.14);
        const insideSlab = arr.position.x >= this.capDielectric!.position.x - plateW * 0.48;
        arr.setColor(insideSlab && K > 1.05 ? 0xa78bfa : 0x38bdf8);
      });
    }

    if (this.capBatteryLed) {
      const lm = this.capBatteryLed.material as THREE.MeshStandardMaterial;
      lm.color.setHex(batteryConnected ? 0x22c55e : 0x64748b);
      lm.emissive.setHex(batteryConnected ? 0x22c55e : 0x000000);
      lm.emissiveIntensity = batteryConnected ? 1.4 : 0;
    }

    if (ctx.showLabels) {
      this.host.updateArrowLabel(
        'cap-main',
        `C = ${(Ceff * 1e12).toFixed(2)} pF | V = ${V.toFixed(1)} V | Q = ${(Q * 1e9).toFixed(2)} nC | U = ${(U * 1e6).toFixed(2)} µJ`,
        batteryConnected ? '#38bdf8' : '#f59e0b',
        this.scratchV1.set(0, halfGap + 1.05, 0)
      );
      this.host.updateArrowLabel(
        'cap-mode',
        batteryConnected ? 'Battery Connected (Constant V)' : 'Isolated Plates (Constant Q)',
        batteryConnected ? '#22c55e' : '#fb923c',
        this.scratchV2.set(-4.85, 0.75, 0)
      );
      this.host.updateArrowLabel(
        'cap-slab',
        `Dielectric κ = ${K.toFixed(1)} (${Math.round(insertFrac * 100)}% inserted)`,
        '#c084fc',
        this.scratchV1.set(this.capDielectric.position.x, -halfGap - 0.85, 1.8)
      );
    }
  }

  // =========================================================================
  // 2. MAGNETISM & MATTER DIPOLE LAB (Class 12 Ch. 5)
  // =========================================================================
  public setupMagnetismMatter(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('magnetism-matter-lab');
    root.add(this.makeLabBase(13.5, 8.2, -2.5, ctx.isDark));

    // Uniform external field pole pieces grounded flush on base deck (y = -2.5)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
    const leftPole = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 4.5, 3.4),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.35 })
    );
    leftPole.position.set(-5.8, -0.25, 0);
    root.add(leftPole);
    const rightPole = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 4.5, 3.4),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4, metalness: 0.35 })
    );
    rightPole.position.set(5.8, -0.25, 0);
    root.add(rightPole);

    // Pivot stand grounded flush on base deck (y = -2.5)
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 2.6, 16), frameMat);
    stand.position.set(0, -1.2, 0);
    root.add(stand);

    // External uniform field lines with N -> S directional arrowheads
    const coneGeo = new THREE.ConeGeometry(0.1, 0.26, 8);
    coneGeo.rotateZ(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 });
    for (const py of [-1.2, 0.1, 1.4]) {
      for (const pz of [-1.1, 1.1]) {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-5.5, py, pz),
            new THREE.Vector3(5.5, py, pz),
          ]),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
        );
        root.add(line);
        this.magExtLines.push(line);
        const head = new THREE.Mesh(coneGeo, coneMat);
        head.position.set(2.8, py, pz);
        root.add(head);
      }
    }

    // Rotating Bar Magnet Dipole
    this.magPivot = new THREE.Group();
    this.magPivot.position.set(0, 0.1, 0);

    const nHalf = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.45 })
    );
    nHalf.position.set(1.05, 0, 0);
    this.magPivot.add(nHalf);

    const sHalf = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.45 })
    );
    sHalf.position.set(-1.05, 0, 0);
    this.magPivot.add(sHalf);

    // Dipole field loops around magnet
    const loopMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x0891b2,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.65,
    });
    for (const sign of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.9, 0, 0),
        new THREE.Vector3(1.7, sign * 1.45, 0),
        new THREE.Vector3(0, sign * 2.05, 0),
        new THREE.Vector3(-1.7, sign * 1.45, 0),
        new THREE.Vector3(-1.9, 0, 0),
      ]);
      const loopMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.032, 8, false), loopMat);
      this.magPivot.add(loopMesh);
    }

    this.magMomentArrow = this.makeArrow(0xfacc15, 2.8);
    this.magMomentArrow.setDirection(new THREE.Vector3(1, 0, 0));
    this.magPivot.add(this.magMomentArrow);
    root.add(this.magPivot);

    // Material susceptibility sample block grounded flush on base deck (y = -2.5)
    this.magSample = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.9, 1.4),
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.25,
        roughness: 0.25,
        metalness: 0.4,
      })
    );
    this.magSample.position.set(0, -2.05, 2.6);
    root.add(this.magSample);

    this.magDomainArrows = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.08, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.6 }),
      12
    );
    this.magDomainArrows.position.set(0, -2.05, 2.6);
    root.add(this.magDomainArrows);

    this.magTorqueArrow = this.makeArrow(0xf97316, 2.2);
    this.magTorqueArrow.position.set(0, 0.1, 0);
    this.host.vectorGroup.add(this.magTorqueArrow);

    this.updateMagnetismMatter(ctx);
  }

  public updateMagnetismMatter(ctx: SimRenderContext) {
    if (!this.magPivot || !this.magDomainArrows) return;
    const M = Math.max(0.5, ctx.params.dipoleMoment ?? 4.0);
    const B = Math.max(0.05, ctx.params.magneticField ?? 0.5);
    const theta0Deg = ctx.params.angleDeg ?? 45;
    const matType = Math.round(ctx.params.materialType ?? 2); // 0: Dia, 1: Para, 2: Ferro
    const I = 0.25;
    const omega = Math.sqrt((M * B) / I);
    const theta0Rad = (theta0Deg * Math.PI) / 180;
    // Smooth harmonic oscillation of bar magnet in uniform field
    const theta = theta0Rad * Math.cos(omega * ctx.simTime * 0.6);
    this.magPivot.rotation.y = -theta;

    const tau = M * B * Math.sin(theta);
    const U = -M * B * Math.cos(theta);

    if (this.magTorqueArrow) {
      // M = (cos θ, 0, sin θ), B = (B, 0, 0) => τ = M × B = (0, +MB sin θ, 0)
      const sign = tau >= 0 ? 1 : -1;
      this.magTorqueArrow.setDirection(this.scratchV1.set(0, sign, 0));
      const len = THREE.MathUtils.clamp(Math.abs(tau) * 0.9, 0.25, 2.8);
      this.magTorqueArrow.setLength(len, Math.min(0.4, len * 0.25), 0.18);
      this.magTorqueArrow.visible = ctx.showVectors && Math.abs(tau) > 0.02;
    }

    // Update microscopic domain cones inside sample (Dia opposes, Para slightly aligns, Ferro strongly aligns)
    for (let i = 0; i < 12; i++) {
      const col = (i % 4) - 1.5;
      const row = Math.floor(i / 4) - 1;
      this.dummy.position.set(col * 0.46, row * 0.26, 0);
      if (matType === 0) {
        // Diamagnetic: weakly opposing B (+X → -X)
        this.dummy.rotation.set(0, 0, Math.PI * 0.5);
      } else if (matType === 1) {
        // Paramagnetic: partial thermal alignment
        const jitter = Math.sin(ctx.simTime * 3.2 + i * 1.7) * 0.55;
        this.dummy.rotation.set(0, jitter, -Math.PI * 0.5 + jitter * 0.4);
      } else {
        // Ferromagnetic: locked strongly along +X
        this.dummy.rotation.set(0, 0, -Math.PI * 0.5);
      }
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.magDomainArrows.setMatrixAt(i, this.dummy.matrix);
    }
    this.magDomainArrows.instanceMatrix.needsUpdate = true;

    const dm = this.magDomainArrows.material as THREE.MeshStandardMaterial;
    if (matType === 0) {
      dm.color.setHex(0x60a5fa);
      dm.emissive.setHex(0x2563eb);
    } else if (matType === 1) {
      dm.color.setHex(0xfacc15);
      dm.emissive.setHex(0xca8a04);
    } else {
      dm.color.setHex(0x22c55e);
      dm.emissive.setHex(0x16a34a);
    }

    if (ctx.showLabels) {
      const matName = matType === 0 ? 'Diamagnetic (χ < 0)' : matType === 1 ? 'Paramagnetic (χ > 0 small)' : 'Ferromagnetic (χ ≫ 1)';
      this.host.updateArrowLabel(
        'mag-dipole',
        `τ = ${tau.toFixed(2)} N·m | U = ${U.toFixed(2)} J | T = ${((2 * Math.PI) / Math.max(0.1, omega)).toFixed(2)} s`,
        '#facc15',
        this.scratchV1.set(0, 2.35, 0)
      );
      this.host.updateArrowLabel(
        'mag-sample',
        matName,
        matType === 0 ? '#60a5fa' : matType === 1 ? '#facc15' : '#4ade80',
        this.scratchV2.set(0, -1.05, 2.6)
      );
    }
  }

  // =========================================================================
  // 3. ELECTROMAGNETIC WAVES & POYNTING VECTOR (Class 12 Ch. 8)
  // =========================================================================
  public setupEMWaves(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('em-waves-lab');
    root.add(this.makeLabBase(15.2, 6.2, -3.0, ctx.isDark));

    // Propagation axis k (+X)
    const axis = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-6.8, 0, 0),
      13.8,
      0x94a3b8,
      0.45,
      0.22
    );
    root.add(axis);

    // Displacement current capacitor emitter grounded on pedestal flush with base deck (y = -3.0)
    const emitStand = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.7, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 })
    );
    emitStand.position.set(-6.8, -2.15, 0);
    root.add(emitStand);
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.85 });
    const emitL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 2.6), plateMat);
    emitL.position.set(-7.1, 0, 0);
    root.add(emitL);
    const emitR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 2.6), plateMat);
    emitR.position.set(-6.5, 0, 0);
    root.add(emitR);
    this.emBandGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 2.3, 2.3),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.38,
      })
    );
    this.emBandGlow.position.set(-6.8, 0, 0);
    root.add(this.emBandGlow);

    // E-field & B-field curves
    this.emELine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(this.emEPts),
      new THREE.LineBasicMaterial({ color: 0xef4444 })
    );
    this.emBLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(this.emBPts),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    root.add(this.emELine);
    root.add(this.emBLine);

    // Translucent sinusoidal ribbons for E (XY plane) and B (XZ plane)
    const eRibbonGeo = new THREE.PlaneGeometry(13.0, 1, this.emSamples - 1, 1);
    this.emERibbon = new THREE.Mesh(
      eRibbonGeo,
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    root.add(this.emERibbon);

    const bRibbonGeo = new THREE.PlaneGeometry(13.0, 1, this.emSamples - 1, 1);
    this.emBRibbon = new THREE.Mesh(
      bRibbonGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    root.add(this.emBRibbon);

    // Sparse sampled orthogonal arrows
    for (let i = 0; i < 16; i++) {
      const ea = this.makeArrow(0xef4444, 1.0);
      const ba = this.makeArrow(0x38bdf8, 1.0);
      this.emEVectors.push(ea);
      this.emBVectors.push(ba);
      this.host.vectorGroup.add(ea);
      this.host.vectorGroup.add(ba);
    }

    this.emPoyntingArrow = this.makeArrow(0x22c55e, 2.5);
    this.emPoyntingArrow.position.set(-5.8, -2.1, 0);
    this.emPoyntingArrow.setDirection(new THREE.Vector3(1, 0, 0));
    this.host.vectorGroup.add(this.emPoyntingArrow);

    this.updateEMWaves(ctx);
  }

  public updateEMWaves(ctx: SimRenderContext) {
    if (!this.emELine || !this.emBLine || !this.emERibbon || !this.emBRibbon) return;
    const E0 = Math.max(10, ctx.params.amplitudeE ?? 120);
    const freqNorm = Math.max(0.4, ctx.params.frequency ?? 1.5);
    const mediumN = Math.max(1, ctx.params.refractiveIndex ?? 1.0);
    const band = Math.round(ctx.params.spectrumBand ?? 3); // 0:Radio 1:Micro 2:IR 3:Visible 4:UV 5:X 6:Gamma

    const ampViz = THREE.MathUtils.clamp(E0 / 60, 0.55, 2.5);
    const k = (2 * Math.PI * freqNorm * mediumN) / 6.0;
    const omega = (2 * Math.PI * freqNorm) / 1.4;
    const c = 3e8;
    const vPhase = c / mediumN;
    const B0nT = (E0 / vPhase) * 1e9;
    const S_avg = 0.5 * 8.854e-12 * vPhase * E0 * E0;

    const ePosAttr = this.emERibbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    const bPosAttr = this.emBRibbon.geometry.getAttribute('position') as THREE.BufferAttribute;

    for (let i = 0; i < this.emSamples; i++) {
      const frac = i / (this.emSamples - 1);
      const x = -6.2 + frac * 12.6;
      const val = Math.sin(k * (x + 6.2) - omega * ctx.simTime);
      const y = val * ampViz;
      const z = val * ampViz * 0.92;
      this.emEPts[i].set(x, y, 0);
      this.emBPts[i].set(x, 0, z);

      // Update ribbon top & bottom rows
      ePosAttr.setXYZ(i, x, y, 0);
      ePosAttr.setXYZ(i + this.emSamples, x, 0, 0);
      bPosAttr.setXYZ(i, x, 0, z);
      bPosAttr.setXYZ(i + this.emSamples, x, 0, 0);
    }
    ePosAttr.needsUpdate = true;
    bPosAttr.needsUpdate = true;
    this.emERibbon.geometry.computeBoundingSphere();
    this.emBRibbon.geometry.computeBoundingSphere();
    this.host.setLinePoints(this.emELine, this.emEPts);
    this.host.setLinePoints(this.emBLine, this.emBPts);

    for (let i = 0; i < this.emEVectors.length; i++) {
      const x = -5.8 + (i / (this.emEVectors.length - 1)) * 11.8;
      const val = Math.sin(k * (x + 6.2) - omega * ctx.simTime);
      const magE = Math.abs(val) * ampViz;
      const ea = this.emEVectors[i];
      ea.position.set(x, 0, 0);
      ea.setDirection(this.scratchV1.set(0, val >= 0 ? 1 : -1, 0));
      ea.setLength(Math.max(0.05, magE), Math.min(0.24, magE * 0.35), 0.11);
      ea.visible = ctx.showVectors && magE > 0.12;

      const magB = magE * 0.92;
      const ba = this.emBVectors[i];
      ba.position.set(x, 0, 0);
      ba.setDirection(this.scratchV2.set(0, 0, val >= 0 ? 1 : -1));
      ba.setLength(Math.max(0.05, magB), Math.min(0.24, magB * 0.35), 0.11);
      ba.visible = ctx.showVectors && magB > 0.12;
    }

    const bandColors = [0xf97316, 0xf59e0b, 0xef4444, 0x22c55e, 0x8b5cf6, 0x38bdf8, 0xe879f9];
    const bandNames = ['Radio Waves', 'Microwaves', 'Infrared', 'Visible Light', 'Ultraviolet', 'X-Rays', 'Gamma Rays'];
    if (this.emBandGlow) {
      const gm = this.emBandGlow.material as THREE.MeshStandardMaterial;
      gm.color.setHex(bandColors[band] ?? 0x22c55e);
      gm.emissive.setHex(bandColors[band] ?? 0x22c55e);
    }

    if (ctx.showLabels) {
      this.host.updateArrowLabel(
        'em-e',
        `E⃗ (E₀ = ${E0.toFixed(0)} V/m, y-axis)`,
        '#f87171',
        this.scratchV1.set(-3.2, ampViz + 0.65, 0)
      );
      this.host.updateArrowLabel(
        'em-b',
        `B⃗ (B₀ = ${B0nT.toFixed(0)} nT, z-axis)`,
        '#38bdf8',
        this.scratchV2.set(2.4, 0.45, ampViz + 0.55)
      );
      this.host.updateArrowLabel(
        'em-s',
        `S⃗ = E⃗×B⃗/μ₀ | I_avg = ${S_avg.toFixed(1)} W/m² | ${bandNames[band] ?? 'Visible'}`,
        '#4ade80',
        this.scratchV1.set(0, -2.15, 0)
      );
    }
  }

  // =========================================================================
  // 4. SEMICONDUCTOR p-n JUNCTION & LOGIC GATES (Class 12 Ch. 14)
  // =========================================================================
  public setupSemiconductor(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('semiconductor-lab');
    root.add(this.makeLabBase(14.5, 7.2, -2.5, ctx.isDark));

    // p-type slab (left) & n-type slab (right)
    const pMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.28,
      roughness: 0.25,
    });
    const nMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.28,
      roughness: 0.25,
    });

    const pSlab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 2.2), pMat);
    pSlab.position.set(-2.3, 0.3, -0.8);
    root.add(pSlab);

    const nSlab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 2.2), nMat);
    nSlab.position.set(2.3, 0.3, -0.8);
    root.add(nSlab);

    // Metallic Ohmic contacts + grounded support pedestals flush on base deck (y = -2.5)
    const contactMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 });
    const leftLead = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.55, 2.35), contactMat);
    leftLead.position.set(-4.75, 0.3, -0.8);
    root.add(leftLead);
    const rightLead = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.55, 2.35), contactMat);
    rightLead.position.set(4.75, 0.3, -0.8);
    root.add(rightLead);
    for (const px of [-3.4, 3.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 1.4), contactMat);
      leg.position.set(px, -1.7, -0.8);
      root.add(leg);
    }

    // Dynamic depletion region barrier
    this.semiDepletion = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.44, 2.26),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xa16207,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.36,
      })
    );
    this.semiDepletion.position.set(0, 0.3, -0.8);
    root.add(this.semiDepletion);

    // Instanced electrons & holes
    this.semiElectrons = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }),
      28
    );
    this.semiHoles = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.11, 0.036, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.85 }),
      28
    );
    root.add(this.semiElectrons);
    root.add(this.semiHoles);

    // Front Logic Gate Truth-Table Bench
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.8, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 })
    );
    bench.position.set(0, -2.05, 1.85);
    root.add(bench);

    this.semiGateBadgeMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.38,
      metalness: 0.55,
    });
    const icChip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 1.15), this.semiGateBadgeMat);
    icChip.position.set(0, -1.5, 1.85);
    root.add(icChip);

    this.semiLedA = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.8 })
    );
    this.semiLedA.position.set(-2.2, -1.45, 1.85);
    root.add(this.semiLedA);

    this.semiLedB = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.8 })
    );
    this.semiLedB.position.set(-1.5, -1.45, 1.85);
    root.add(this.semiLedB);

    this.semiLedOut = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 })
    );
    this.semiLedOut.position.set(2.2, -1.42, 1.85);
    root.add(this.semiLedOut);

    this.updateSemiconductor(ctx);
  }

  public updateSemiconductor(ctx: SimRenderContext) {
    if (!this.semiDepletion || !this.semiElectrons || !this.semiHoles) return;
    const biasV = ctx.params.biasVoltage ?? 0.6;
    const barrierV = ctx.params.barrierPotential ?? 0.7;
    const gateType = Math.round(ctx.params.gateType ?? 0); // 0:AND 1:OR 2:NOT 3:NAND 4:NOR 5:XOR
    const inA = (ctx.params.inputA ?? 1) >= 0.5 ? 1 : 0;
    const inB = (ctx.params.inputB ?? 1) >= 0.5 ? 1 : 0;

    // Effective barrier shrinks in forward bias, widens in reverse bias
    const wNorm = THREE.MathUtils.clamp((barrierV - biasV) / Math.max(0.2, barrierV), 0.14, 2.8);
    this.semiDepletion.scale.x = wNorm;

    const halfDepl = 0.7 * wNorm;
    const isConducting = biasV > barrierV * 0.72;
    const isReverse = biasV < -0.05;
    const driftSpeed = isConducting ? Math.max(0.25, (biasV - barrierV * 0.5) * 2.2) : isReverse ? -0.15 : 0.08;
    for (let i = 0; i < 28; i++) {
      const seedY = ((i * 7) % 11) / 10 - 0.5;
      const seedZ = ((i * 13) % 9) / 8 - 0.5;
      const phase = (i / 28 + ctx.simTime * 0.2 * driftSpeed) % 1;
      const pNorm = phase < 0 ? phase + 1 : phase;

      // Holes drift across junction under forward bias; pull back away from widened depletion zone under reverse bias
      const pSpan = Math.max(0.35, 4.35 - halfDepl);
      const hx = isConducting
        ? -4.3 + pNorm * 8.6
        : -4.3 + ((i * 1.37) % 1.0) * pSpan;
      this.dummy.position.set(hx, 0.3 + seedY * 1.75, -0.8 + seedZ * 1.45);
      this.dummy.rotation.set(0, ctx.simTime + i, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.semiHoles.setMatrixAt(i, this.dummy.matrix);

      // Electrons drift right -> left under forward bias; retract right of depletion zone under reverse bias
      const ex = isConducting
        ? 4.3 - pNorm * 8.6
        : 4.3 - ((i * 1.19) % 1.0) * pSpan;
      this.dummy.position.set(ex, 0.3 - seedY * 1.75, -0.8 - seedZ * 1.45);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.semiElectrons.setMatrixAt(i, this.dummy.matrix);
    }
    this.semiHoles.instanceMatrix.needsUpdate = true;
    this.semiElectrons.instanceMatrix.needsUpdate = true;

    const gateNames = ['AND', 'OR', 'NOT (A)', 'NAND', 'NOR', 'XOR'];
    let outY = 0;
    if (gateType === 0) outY = inA & inB;
    else if (gateType === 1) outY = inA | inB;
    else if (gateType === 2) outY = inA ? 0 : 1;
    else if (gateType === 3) outY = (inA & inB) ? 0 : 1;
    else if (gateType === 4) outY = (inA | inB) ? 0 : 1;
    else outY = inA ^ inB;

    const setLed = (mesh: THREE.Mesh | null, on: boolean, onHex: number) => {
      if (!mesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.color.setHex(on ? onHex : 0x334155);
      m.emissive.setHex(on ? onHex : 0x000000);
      m.emissiveIntensity = on ? 1.55 : 0;
    };
    setLed(this.semiLedA, inA === 1, 0x38bdf8);
    setLed(this.semiLedB, inB === 1, 0x38bdf8);
    setLed(this.semiLedOut, outY === 1, 0x22c55e);

    if (ctx.showLabels) {
      const biasState = biasV > 0.05 ? 'Forward Bias' : biasV < -0.05 ? 'Reverse Bias' : 'Unbiased Equilibrium';
      this.host.updateArrowLabel(
        'semi-pn',
        `p-n Junction • ${biasState} (V = ${biasV.toFixed(2)} V, V_b = ${barrierV.toFixed(2)} V)`,
        biasV > barrierV * 0.7 ? '#4ade80' : '#facc15',
        this.scratchV1.set(0, 2.15, -0.8)
      );
      this.host.updateArrowLabel(
        'semi-gate',
        `${gateNames[gateType] ?? 'AND'} Gate | A=${inA}, B=${inB} → Y=${outY}`,
        outY ? '#4ade80' : '#f87171',
        this.scratchV2.set(0, -0.75, 1.9)
      );
    }
  }

  // =========================================================================
  // 5. THERMAL EXPANSION & CALORIMETRY (Class 11 Ch. 10)
  // =========================================================================
  public setupThermalExpansion(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('thermal-expansion-lab');
    root.add(this.makeLabBase(14.0, 7.6, -2.5, ctx.isDark));

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.75 });

    // Fixed Left Clamp grounded flush on base deck (y = -2.5)
    const clampL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.0, 2.0), steelMat);
    clampL.position.set(-5.2, -0.5, -1.2);
    root.add(clampL);

    // Expanding Metal Rod
    this.thmRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 6.2, 24),
      brassMat
    );
    this.thmRod.rotation.z = Math.PI / 2;
    this.thmRod.position.set(-1.65, 0.45, -1.2);
    root.add(this.thmRod);

    // Micrometer indicator tip
    this.thmRodTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.65, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.7 })
    );
    this.thmRodTip.rotation.z = -Math.PI / 2;
    this.thmRodTip.position.set(1.8, 0.45, -1.2);
    root.add(this.thmRodTip);

    // Heating burner body grounded flush on base deck (y = -2.5) + glow strip
    const burnerBody = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.89, 1.1), steelMat);
    burnerBody.position.set(-1.65, -1.555, -1.2);
    root.add(burnerBody);
    this.thmBurnerGlow = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.22, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.3 })
    );
    this.thmBurnerGlow.position.set(-1.65, -0.5, -1.2);
    root.add(this.thmBurnerGlow);

    // Insulated Copper Calorimeter Chamber on right side with solid base cap on deck (y = -2.5)
    const calFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.16, 28), steelMat);
    calFloor.position.set(4.1, -2.42, 0.7);
    root.add(calFloor);
    const calWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 3.0, 28, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.3, roughness: 0.15, side: THREE.DoubleSide })
    );
    calWall.position.set(4.1, -0.9, 0.7);
    root.add(calWall);

    this.thmCalFluid = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.42, 1.9, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62, roughness: 0.12 })
    );
    this.thmCalFluid.position.set(4.1, -1.4, 0.7);
    root.add(this.thmCalFluid);

    // Thermometer column with red mercury bulb
    const glassStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 3.6, 12),
      new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.35 })
    );
    glassStem.position.set(4.1, 0.55, 0.7);
    root.add(glassStem);
    const thermBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 })
    );
    thermBulb.position.set(4.1, -1.02, 0.7);
    root.add(thermBulb);
    this.thmThermMercury = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 1.6, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 })
    );
    this.thmThermMercury.position.set(4.1, -0.1, 0.7);
    root.add(this.thmThermMercury);

    this.updateThermalExpansion(ctx);
  }

  public updateThermalExpansion(ctx: SimRenderContext) {
    if (!this.thmRod || !this.thmRodTip || !this.thmBurnerGlow || !this.thmThermMercury || !this.thmCalFluid) return;
    const L0 = Math.max(0.5, ctx.params.rodLength ?? 2.0);
    const alpha = Math.max(1, ctx.params.alphaExp ?? 19); // × 10^-6 /°C
    const deltaT = Math.max(0, ctx.params.deltaT ?? 180);
    const QkJ = Math.max(0, ctx.params.heatInput ?? 180);

    const dL_mm = L0 * (alpha * 1e-6) * deltaT * 1000;
    const visualStretch = THREE.MathUtils.clamp(dL_mm * 0.22, 0, 1.85);
    const rodLen = 6.2 + visualStretch;
    this.thmRod.scale.y = rodLen / 6.2;
    this.thmRod.position.x = -4.75 + rodLen * 0.5;
    this.thmRodTip.position.x = -4.75 + rodLen + 0.32;

    const heatFrac = THREE.MathUtils.clamp(deltaT / 400, 0, 1);
    const rodMat = this.thmRod.material as THREE.MeshStandardMaterial;
    rodMat.color.setRGB(0.85, THREE.MathUtils.lerp(0.55, 0.22, heatFrac), THREE.MathUtils.lerp(0.18, 0.08, heatFrac));
    const bm = this.thmBurnerGlow.material as THREE.MeshStandardMaterial;
    bm.emissiveIntensity = 0.25 + heatFrac * 1.65;

    // 0.5 kg ice at -20°C heating curve telemetry (Lf=334 kJ/kg, c_w=4.186, Lv=2260)
    const mIce = 0.5;
    const q1 = mIce * 2.1 * 20; // 21 kJ to 0°C
    const q2 = q1 + mIce * 334; // 188 kJ melted
    const q3 = q2 + mIce * 4.186 * 100; // 397.3 kJ at 100°C
    let T_cal = -20;
    let phaseLabel = 'Solid Ice';
    let fluidHex = 0xbae6fd;
    if (QkJ <= q1) {
      T_cal = -20 + QkJ / (mIce * 2.1);
      phaseLabel = 'Ice Warming';
      fluidHex = 0x93c5fd;
    } else if (QkJ <= q2) {
      T_cal = 0;
      phaseLabel = 'Melting Plateau (Latent Lf)';
      fluidHex = 0x60a5fa;
    } else if (QkJ <= q3) {
      T_cal = (QkJ - q2) / (mIce * 4.186);
      phaseLabel = 'Liquid Water Heating';
      fluidHex = 0x38bdf8;
    } else {
      T_cal = 100;
      phaseLabel = 'Boiling Plateau (Latent Lv)';
      fluidHex = 0xf97316;
    }
    const fm = this.thmCalFluid.material as THREE.MeshPhysicalMaterial;
    fm.color.setHex(fluidHex);

    const hMerc = THREE.MathUtils.clamp(((T_cal + 20) / 120) * 2.6 + 0.35, 0.35, 3.0);
    this.thmThermMercury.scale.y = hMerc / 1.6;
    this.thmThermMercury.position.y = -0.9 + hMerc * 0.5;

    if (ctx.showLabels) {
      this.host.updateArrowLabel(
        'thm-rod',
        `ΔL = ${dL_mm.toFixed(2)} mm (α = ${alpha.toFixed(0)}×10⁻⁶/°C, ΔT = ${deltaT.toFixed(0)}°C)`,
        '#fb923c',
        this.scratchV1.set(-1.3, 1.55, -1.2)
      );
      this.host.updateArrowLabel(
        'thm-cal',
        `T = ${T_cal.toFixed(1)}°C • ${phaseLabel}`,
        '#38bdf8',
        this.scratchV2.set(4.1, 2.75, 0.7)
      );
    }
  }

  // =========================================================================
  // 6. KINETIC THEORY OF GASES CHAMBER (Class 11 Ch. 12)
  // =========================================================================
  public setupKTGChamber(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('ktg-chamber-lab');
    root.add(this.makeLabBase(11.0, 8.2, -2.5, ctx.isDark));

    // Translucent glass cylinder chamber
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 5.2, 32, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.16,
        roughness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    wall.position.y = 0.1;
    root.add(wall);

    // Metallic base rim & top guide flange ring
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.78 });
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(3.32, 3.32, 0.24, 32), rimMat);
    botCap.position.y = -2.42;
    root.add(botCap);
    const topFlange = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.11, 12, 36), rimMat);
    topFlange.rotation.x = Math.PI / 2;
    topFlange.position.y = 2.7;
    root.add(topFlange);

    // Movable heavy piston with weight stack
    this.ktgPiston = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.16, 3.16, 0.32, 32),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 })
    );
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.2, 16), rimMat);
    stem.position.y = 1.1;
    this.ktgPiston.add(disc);
    this.ktgPiston.add(stem);
    root.add(this.ktgPiston);

    // Instanced gas molecules colored dynamically by speed
    this.ktgMolecules = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.1 }),
      this.ktgCount
    );
    root.add(this.ktgMolecules);
    this.seedGasParticles();
    this.updateKTGChamber(ctx);
  }

  private seedGasParticles() {
    for (let i = 0; i < this.ktgCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = Math.sqrt((i + 0.5) / this.ktgCount) * 2.55;
      this.ktgPos[i * 3] = Math.cos(ang) * rad;
      this.ktgPos[i * 3 + 1] = -2.0 + ((i * 0.71) % 3.2);
      this.ktgPos[i * 3 + 2] = Math.sin(ang) * rad;

      const s = 0.65 + ((i * 1.37) % 1.0) * 1.25;
      const th = (i * 1.91) % (Math.PI * 2);
      const ph = ((i * 0.83) % 1.0) * Math.PI - Math.PI * 0.5;
      this.ktgVel[i * 3] = s * Math.cos(ph) * Math.cos(th);
      this.ktgVel[i * 3 + 1] = s * Math.sin(ph);
      this.ktgVel[i * 3 + 2] = s * Math.cos(ph) * Math.sin(th);
    }
    this.ktgInitSeed = 1;
  }

  public updateKTGChamber(ctx: SimRenderContext) {
    if (!this.ktgPiston || !this.ktgMolecules) return;
    if (this.ktgInitSeed < 0) this.seedGasParticles();

    const T = Math.max(100, ctx.params.temperature ?? 300);
    const V_liters = Math.max(1, ctx.params.volume ?? 10);
    const M_g = Math.max(2, ctx.params.molarMass ?? 28);
    const dof = Math.max(3, Math.round(ctx.params.dof ?? 5));

    const yBottom = -2.16; // botCap top (-2.30) + molecule radius (0.14)
    const height = THREE.MathUtils.clamp((V_liters / 20) * 4.5, 1.35, 4.6);
    const yTop = -2.25 + height;
    const ySpan = Math.max(0.4, yTop - 0.14 - yBottom);
    this.ktgPiston.position.y = yTop + 0.16;

    const R = 8.314;
    const M_kg = M_g * 1e-3;
    const v_rms = Math.sqrt((3 * R * T) / M_kg);
    const speedScale = THREE.MathUtils.clamp(v_rms / 480, 0.35, 3.2);
    const t = ctx.simTime;
    const radLim = 2.94; // inner glass radius (3.2) - radius margin

    for (let i = 0; i < this.ktgCount; i++) {
      const i3 = i * 3;
      const vx = this.ktgVel[i3] * speedScale;
      const vy = this.ktgVel[i3 + 1] * speedScale;
      const vz = this.ktgVel[i3 + 2] * speedScale;

      // Vertical deterministic triangle-wave bounce (stays smooth under pause/scrub/reset)
      const reflect = (x0: number, v: number, span: number) => {
        const s = Math.max(0.2, span);
        const raw = ((x0 + v * t) % (2 * s) + 2 * s) % (2 * s);
        return raw > s ? 2 * s - raw : raw;
      };
      const y = yBottom + reflect(this.ktgPos[i3 + 1] - yBottom, vy, ySpan);

      // True 2D chord reflection inside circular cylinder (no unnatural wall sliding!)
      const x0 = this.ktgPos[i3];
      const z0 = this.ktgPos[i3 + 2];
      const vPlanar = Math.hypot(vx, vz);
      let x = x0;
      let z = z0;
      if (vPlanar > 1e-4) {
        const ux = vx / vPlanar;
        const uz = vz / vPlanar;
        // Impact parameter along perpendicular to velocity vector
        const perpX = -uz;
        const perpZ = ux;
        const dPerp = THREE.MathUtils.clamp(x0 * perpX + z0 * perpZ, -radLim * 0.92, radLim * 0.92);
        const halfChord = Math.sqrt(Math.max(0.04, radLim * radLim - dPerp * dPerp));
        const s0 = x0 * ux + z0 * uz;
        const sPos = -halfChord + reflect(s0 + halfChord, vPlanar, halfChord * 2);
        x = dPerp * perpX + sPos * ux;
        z = dPerp * perpZ + sPos * uz;
      }

      this.dummy.position.set(x, y, z);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.ktgMolecules.setMatrixAt(i, this.dummy.matrix);

      const spdNorm = THREE.MathUtils.clamp(Math.hypot(vx, vy, vz) / 3.8, 0, 1);
      this.scratchColor.setHSL(THREE.MathUtils.lerp(0.62, 0.02, spdNorm), 0.92, 0.58);
      this.ktgMolecules.setColorAt(i, this.scratchColor);
    }
    this.ktgMolecules.instanceMatrix.needsUpdate = true;
    if (this.ktgMolecules.instanceColor) this.ktgMolecules.instanceColor.needsUpdate = true;

    const P_kPa = (1 * R * T) / (V_liters * 1e-3) / 1000;
    const U_kJ = (dof / 2) * R * T / 1000;

    if (ctx.showLabels) {
      this.host.updateArrowLabel(
        'ktg-top',
        `P = ${P_kPa.toFixed(1)} kPa | v_rms = ${v_rms.toFixed(0)} m/s | U = ${U_kJ.toFixed(2)} kJ (f=${dof})`,
        '#38bdf8',
        this.scratchV1.set(0, yTop + 2.55, 0)
      );
    }
  }

  // =========================================================================
  // 7. RUTHERFORD ALPHA SCATTERING LAB (Class 12 Ch. 12)
  // =========================================================================
  public setupRutherford(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('rutherford-lab');
    root.add(this.makeLabBase(14.6, 8.8, -2.5, ctx.isDark));

    // Lead collimator cannon shooting α²⁺ particles along +X, mounted on steel stand
    const leadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.7 });
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 2.2, 16), leadMat);
    cannon.rotation.z = Math.PI / 2;
    cannon.position.set(-6.0, 0, 0);
    root.add(cannon);
    const cannonStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 2.5, 14), leadMat);
    cannonStand.position.set(-6.0, -1.25, 0);
    root.add(cannonStand);

    // Thin gold foil marker plane grounded on base deck (y = -2.5)
    const foilFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 5.4), leadMat);
    foilFrame.position.set(0, -2.4, 0);
    root.add(foilFrame);
    const foil = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 4.6, 5.2),
      new THREE.MeshPhysicalMaterial({ color: 0xfacc15, transparent: true, opacity: 0.16, roughness: 0.25, metalness: 0.85 })
    );
    foil.position.set(0, 0, 0);
    root.add(foil);

    // Heavy positive nucleus at origin
    this.ruthNucleus = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.05, roughness: 0.22 })
    );
    root.add(this.ruthNucleus);

    // Closest approach marker bead
    this.ruthClosestMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.25 })
    );
    root.add(this.ruthClosestMarker);

    // 7 trajectory lines at symmetric impact parameters
    for (let i = 0; i < 7; i++) {
      const col = i === 3 ? 0xef4444 : 0x38bdf8;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-5, 0, 0), new THREE.Vector3(5, 0, 0)]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: i === 3 ? 0.95 : 0.65 })
      );
      this.ruthTrajLines.push(line);
      root.add(line);
    }

    // Animated alpha particles along each trajectory
    this.ruthAlphaInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.14, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.2 }),
      7
    );
    root.add(this.ruthAlphaInst);

    this.updateRutherford(ctx);
  }

  public updateRutherford(ctx: SimRenderContext) {
    if (!this.ruthNucleus || !this.ruthAlphaInst || !this.ruthClosestMarker) return;
    const Z = Math.max(10, ctx.params.atomicZ ?? 79);
    const K_MeV = Math.max(1, ctx.params.kineticEnergy ?? 5.5);
    const b_fm = Math.max(0.5, ctx.params.impactParam ?? 18);

    // True Rutherford distance of closest approach r0 = k(2e)(Ze)/K in femtometres
    const r0_fm = (1.44 * 2 * Z) / K_MeV;
    const thetaRad = 2 * Math.atan(r0_fm / (2 * b_fm));
    const thetaDeg = (thetaRad * 180) / Math.PI;
    const nucScale = THREE.MathUtils.clamp(0.7 + (Z / 79) * 0.45, 0.7, 1.45);
    this.ruthNucleus.scale.setScalar(nucScale);

    // Closest approach marker along -X head-on trajectory
    const r0_viz = THREE.MathUtils.clamp(r0_fm * 0.045, 0.65, 2.8);
    this.ruthClosestMarker.position.set(-r0_viz, 0, 0);

    const bList = [-3.0, -2.0, -b_fm * 0.06, 0, b_fm * 0.06, 2.0, 3.0];
    const samples = 64;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j < 7; j++) {
      const bj = bList[j];
      pts.length = 0;

      if (Math.abs(bj) < 0.01) {
        // Head-on back-scattering turns around smoothly at (-r0_viz, 0, 0)
        for (let s = 0; s < samples; s++) {
          const u = s / (samples - 1);
          const x = u < 0.5 ? THREE.MathUtils.lerp(-5.0, -r0_viz, u * 2) : THREE.MathUtils.lerp(-r0_viz, -5.0, (u - 0.5) * 2);
          pts.push(new THREE.Vector3(x, u < 0.5 ? 0.04 : -0.04, 0));
        }
      } else {
        // Exact analytical repulsive Coulomb hyperbola:
        // r(φ) = p / (e * cos(φ - φ_axis) - 1), where p = 2b²/r0, e = sqrt(1 + (2b/r0)²)
        const sign = bj > 0 ? 1 : -1;
        const absB = Math.abs(bj);
        const ecc = Math.sqrt(1 + Math.pow((2 * absB) / r0_viz, 2));
        const semiLatus = (2 * absB * absB) / r0_viz;
        const phiAsymp = Math.acos(1 / ecc); // half-angle between incoming & outgoing asymptotes
        const phiMargin = 0.08;
        const phiHalf = Math.max(0.15, phiAsymp - phiMargin);
        // Incoming ray travels from -X (+absB*sign) -> symmetry axis lies at angle φ_axis = π - sign*phiAsymp
        const phiAxis = Math.PI - sign * phiAsymp;

        for (let s = 0; s < samples; s++) {
          const u = s / (samples - 1);
          // Sweep relative angle from +phiHalf (incoming) to -phiHalf (outgoing)
          const rel = THREE.MathUtils.lerp(sign * phiHalf, -sign * phiHalf, u);
          const denom = ecc * Math.cos(rel) - 1;
          const r = Math.min(6.4, semiLatus / Math.max(0.08, denom));
          const phi = phiAxis + rel;
          pts.push(new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), 0));
        }
      }
      this.host.setLinePoints(this.ruthTrajLines[j], pts);

      const pIdx = Math.min(samples - 1, Math.floor((((ctx.simTime * 0.55 + j * 0.14) % 1) + 1) % 1 * (samples - 1)));
      this.dummy.position.copy(pts[pIdx]);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.ruthAlphaInst.setMatrixAt(j, this.dummy.matrix);
    }
    this.ruthAlphaInst.instanceMatrix.needsUpdate = true;

    if (ctx.showLabels) {
      this.host.updateArrowLabel(
        'ruth-nuc',
        `Nucleus Z=${Z} | r₀ = ${r0_fm.toFixed(1)} fm | θ(b=${b_fm.toFixed(0)} fm) = ${thetaDeg.toFixed(1)}°`,
        '#fbbf24',
        this.scratchV1.set(0, 1.9, 0)
      );
      this.host.updateArrowLabel(
        'ruth-r0',
        `Closest Approach r₀`,
        '#f87171',
        this.scratchV2.set(-r0_viz, -0.85, 0)
      );
    }
  }

  // =========================================================================
  // 8. RESONANCE COLUMN TUBE (Unit 20 Practical — JEE Main & Adv)
  // =========================================================================
  public setupResonanceTube(ctx: SimRenderContext) {
    this.cleanup();
    const root = this.resetRootGroup('resonance-tube-lab');
    root.add(this.makeLabBase(10.6, 6.8, -3.2, ctx.isDark));

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.8 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Vertical graduated resonance glass tube seated inside base collar flush on -3.2
    const tubeCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.12, 0.2, 28), steelMat);
    tubeCollar.position.set(-1.3, -3.1, 0);
    root.add(tubeCollar);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 6.0, 28, 1, true), glassMat);
    tube.position.set(-1.3, -0.1, 0);
    root.add(tube);

    // Metre scale seated flush on base deck (y = -3.2)
    const scale = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 6.1, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.3 })
    );
    scale.position.set(-2.55, -0.15, 0);
    root.add(scale);

    // Water column inside resonance tube
    this.resWaterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 3.0, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.55, roughness: 0.1 })
    );
    this.resWaterMesh.position.set(-1.3, -1.6, 0);
    root.add(this.resWaterMesh);

    // Movable side reservoir connected by dynamic flexible rubber hose
    this.resReservoirGroup = new THREE.Group();
    const resGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.2, 20), glassMat);
    const resWater = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 1.4, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.6 })
    );
    resWater.position.y = -0.35;
    this.resReservoirGroup.add(resGlass);
    this.resReservoirGroup.add(resWater);
    this.resReservoirGroup.position.set(2.3, 0.0, 0);
    root.add(this.resReservoirGroup);

    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.3, -3.1, 0),
      new THREE.Vector3(0.4, -3.15, 0.15),
      new THREE.Vector3(2.3, -1.1, 0),
    ]);
    this.resHoseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 24, 0.09, 10, false),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 })
    );
    root.add(this.resHoseMesh);

    // Brass tuning fork above open end of tube + clamp arm from retort rod
    const forkMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.88 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 12), forkMat);
    handle.position.set(-1.3, 4.15, 0);
    root.add(handle);
    const forkArm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.1), steelMat);
    forkArm.position.set(-2.2, 4.15, -0.4);
    root.add(forkArm);
    const forkClamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.85), steelMat);
    forkClamp.position.set(-1.3, 4.15, -0.4);
    root.add(forkClamp);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.16), forkMat);
    yoke.position.set(-1.3, 3.7, 0);
    root.add(yoke);
    this.resForkProngL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.75, 0.14), forkMat);
    this.resForkProngL.position.set(-1.6, 3.3, 0);
    root.add(this.resForkProngL);
    this.resForkProngR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.75, 0.14), forkMat);
    this.resForkProngR.position.set(-1.0, 3.3, 0);
    root.add(this.resForkProngR);

    // Standing-wave displacement envelope inside air column
    this.resWaveLinePos = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(this.resPtsPos),
      new THREE.LineBasicMaterial({ color: 0x4ade80 })
    );
    this.resWaveLineNeg = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(this.resPtsNeg),
      new THREE.LineBasicMaterial({ color: 0x4ade80 })
    );
    root.add(this.resWaveLinePos);
    root.add(this.resWaveLineNeg);

    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 })
      );
      this.resNodeMarkers.push(m);
      root.add(m);
    }

    // Retort support rod grounded flush on base deck (y = -3.2) with tube clamp arm
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.6, 12), steelMat);
    rod.position.set(-3.1, 0.6, -0.8);
    root.add(rod);
    const tubeArm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.9), steelMat);
    tubeArm.position.set(-2.2, 0.8, -0.45);
    root.add(tubeArm);

    this.updateResonanceTube(ctx);
  }

  public updateResonanceTube(ctx: SimRenderContext) {
    if (!this.resWaterMesh || !this.resWaveLinePos || !this.resWaveLineNeg || !this.resReservoirGroup) return;
    const freq = Math.max(200, ctx.params.frequency ?? 512);
    const vSound = Math.max(300, ctx.params.speedSound ?? 340);
    const L_cm = Math.max(5, ctx.params.airLength ?? 16.0);
    const endCorr_cm = 0.6 * 2.5; // e ≈ 0.6 r

    const lambda_cm = (vSound / freq) * 100;
    const L1_cm = Math.max(1, lambda_cm / 4 - endCorr_cm);
    const L2_cm = Math.max(1, (3 * lambda_cm) / 4 - endCorr_cm);

    const res1Diff = Math.abs(L_cm - L1_cm);
    const res2Diff = Math.abs(L_cm - L2_cm);
    const isRes1 = res1Diff < 1.2;
    const isRes2 = res2Diff < 1.2;
    const resonanceAmp = Math.max(
      0.16,
      0.78 * Math.exp(-Math.pow(Math.min(res1Diff, res2Diff) / 2.2, 2))
    );

    const tubeTopY = 2.9;
    const tubeBotY = -3.1;
    const airH = THREE.MathUtils.clamp((L_cm / 100) * 6.0, 0.4, 5.6);
    const waterTopY = tubeTopY - airH;
    const waterH = Math.max(0.25, waterTopY - tubeBotY);

    this.resWaterMesh.scale.y = waterH / 3.0;
    this.resWaterMesh.position.y = tubeBotY + waterH * 0.5;
    this.resReservoirGroup.position.y = waterTopY;
    if (this.resHoseMesh && Math.abs(waterTopY - this.resLastResY) > 0.01) {
      this.resLastResY = waterTopY;
      const oldGeo = this.resHoseMesh.geometry;
      const dipY = Math.min(-3.05, waterTopY - 1.35);
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.3, -3.1, 0),
        new THREE.Vector3(0.45, dipY, 0.14),
        new THREE.Vector3(2.3, waterTopY - 1.08, 0),
      ]);
      this.resHoseMesh.geometry = new THREE.TubeGeometry(hoseCurve, 24, 0.09, 10, false);
      oldGeo.dispose();
    }

    const vib = Math.sin(ctx.simTime * 42) * 0.06;
    if (this.resForkProngL) this.resForkProngL.position.x = -1.6 - vib;
    if (this.resForkProngR) this.resForkProngR.position.x = -1.0 + vib;

    const phase = Math.cos(ctx.simTime * 10);
    const k = (2 * Math.PI) / Math.max(0.8, (lambda_cm / 100) * 6.0);
    for (let i = 0; i < this.resWaveSamples; i++) {
      const f = i / (this.resWaveSamples - 1);
      const y = waterTopY + f * airH;
      const dFromWater = f * airH;
      const disp = Math.sin(k * dFromWater) * resonanceAmp * phase;
      this.resPtsPos[i].set(-1.3 + disp, y, 0.12);
      this.resPtsNeg[i].set(-1.3 - disp, y, 0.12);
    }
    this.host.setLinePoints(this.resWaveLinePos, this.resPtsPos);
    this.host.setLinePoints(this.resWaveLineNeg, this.resPtsNeg);

    const colorHex = isRes1 || isRes2 ? 0x22c55e : 0x38bdf8;
    (this.resWaveLinePos.material as THREE.LineBasicMaterial).color.setHex(colorHex);
    (this.resWaveLineNeg.material as THREE.LineBasicMaterial).color.setHex(colorHex);

    // Highlight displacement nodes along standing wave
    const halfLamViz = ((lambda_cm / 2) / 100) * 6.0;
    this.resNodeMarkers.forEach((m, idx) => {
      const ny = waterTopY + idx * halfLamViz;
      m.visible = ny <= tubeTopY + 0.05;
      m.position.set(-1.3, ny, 0.16);
    });

    if (ctx.showLabels) {
      const status = isRes1
        ? '⭐ 1st Resonance (L₁ + e = λ/4)'
        : isRes2
        ? '⭐ 2nd Resonance (L₂ + e = 3λ/4)'
        : `L₁ ≈ ${L1_cm.toFixed(1)} cm | L₂ ≈ ${L2_cm.toFixed(1)} cm`;
      this.host.updateArrowLabel(
        'res-main',
        `L = ${L_cm.toFixed(1)} cm | v = ${vSound.toFixed(0)} m/s | ${status}`,
        isRes1 || isRes2 ? '#4ade80' : '#38bdf8',
        this.scratchV1.set(-0.2, 4.75, 0)
      );
    }
  }
}
