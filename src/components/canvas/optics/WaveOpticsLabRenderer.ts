import * as THREE from 'three';
import type { SimRenderContext } from '../SimulationRenderer';
import type { OpticsHostBridge } from './RayOpticsLabRenderer';
import {
  DEG2RAD,
  solveCircularApertureDiffraction,
  solveHuygensRefraction,
  solveSingleSlitDiffraction,
  solveWaveSuperposition,
  wavelengthToRgb,
} from '../../../physics/opticsMath';
import {
  buildOpticalBench,
  buildOpticalMountPost,
  createAnodizedMetalMaterial,
  createCoherentWaveTankShaderMaterial,
  createDiffractionScreenShaderMaterial,
  createMachinedBrassMaterial,
  createMirrorReflectiveMaterial,
  createOpticalGlassMaterial,
} from './opticsMaterials';

function makeWaveLine(
  points: THREE.Vector3[],
  colorHex: number,
  dashed = false,
  opacity = 1.0
): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = dashed
    ? new THREE.LineDashedMaterial({
        color: colorHex,
        dashSize: 0.22,
        gapSize: 0.14,
        transparent: opacity < 1,
        opacity,
      })
    : new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: opacity < 1,
        opacity,
      });
  const line = new THREE.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

/**
 * Modular 3D Wave Optics Laboratory Renderer:
 *   1. wave-optics-huygens      (Plane Wavefront, Spherical Wavefront, Secondary Wavelets, Reflection & Refraction via Huygens' Principle)
 *   2. wave-optics-diffraction  (Single-Slit Fraunhofer Diffraction, Narrow vs Wide Comparison, Circular Aperture Airy Disk)
 *   3. wave-optics-interference (Constructive/Destructive Superposition + Live Phasor Diagram + Dual-Source 3D Interference Tank)
 *   4. wave-optics-polarization (Enhanced Polariser/Analyser Bench, Malus' Law I = I0 cos²θ, 3-Polarizer & Brewster's Law)
 */
export class WaveOpticsLabRenderer {
  private dynamicGroup: THREE.Group | null = null;
  private lastBuildKey = '';

  // Live animated handles for Huygens
  private huygensWavelets: THREE.InstancedMesh | null = null;
  private huygensWavefrontPlanes: THREE.Mesh[] = [];
  private huygensDummy = new THREE.Object3D();

  // Live animated handles for Diffraction
  private diffScreenMat: THREE.ShaderMaterial | null = null;
  private diffIntensityLine: THREE.Line | null = null;

  // Live animated handles for Superposition & Interference
  private supWave1Line: THREE.Line | null = null;
  private supWave2Line: THREE.Line | null = null;
  private supResLine: THREE.Line | null = null;
  private supPhasor1: THREE.ArrowHelper | null = null;
  private supPhasor2: THREE.ArrowHelper | null = null;
  private supPhasorR: THREE.ArrowHelper | null = null;
  private waveTankMat: THREE.ShaderMaterial | null = null;

  // Live animated handles for Polarization
  private polUnpolLines: THREE.Line[] = [];
  private polMidLine: THREE.Line | null = null;
  private polOutLine: THREE.Line | null = null;
  private polAnalyzerGroup: THREE.Group | null = null;
  private polMiddleGroup: THREE.Group | null = null;
  private polDetectorBar: THREE.Mesh | null = null;

  // Pre-allocated scratch buffers for zero-GC per-frame wave & phasor updates
  private scratchSupPts1: THREE.Vector3[] = Array.from({ length: 141 }, () => new THREE.Vector3());
  private scratchSupPts2: THREE.Vector3[] = Array.from({ length: 141 }, () => new THREE.Vector3());
  private scratchSupPtsR: THREE.Vector3[] = Array.from({ length: 141 }, () => new THREE.Vector3());
  private scratchPolUnpolPts: THREE.Vector3[] = Array.from({ length: 43 }, () => new THREE.Vector3());
  private scratchPolMidPts: THREE.Vector3[] = Array.from({ length: 71 }, () => new THREE.Vector3());
  private scratchPolOutPts: THREE.Vector3[] = Array.from({ length: 47 }, () => new THREE.Vector3());
  private scratchV1 = new THREE.Vector3();
  private scratchV2 = new THREE.Vector3();
  private scratchVR = new THREE.Vector3();
  private scratchOrigin = new THREE.Vector3(5.6, 0, 0);
  private scratchDir = new THREE.Vector3();

  constructor(private host: OpticsHostBridge) {}

  public cleanup() {
    this.dynamicGroup = null;
    this.lastBuildKey = '';
    this.huygensWavelets = null;
    this.huygensWavefrontPlanes = [];
    this.diffScreenMat = null;
    this.diffIntensityLine = null;
    this.supWave1Line = null;
    this.supWave2Line = null;
    this.supResLine = null;
    this.supPhasor1 = null;
    this.supPhasor2 = null;
    this.supPhasorR = null;
    this.waveTankMat = null;
    this.polUnpolLines = [];
    this.polMidLine = null;
    this.polOutLine = null;
    this.polAnalyzerGroup = null;
    this.polMiddleGroup = null;
    this.polDetectorBar = null;
  }

  private ensureDynamicGroup(): THREE.Group {
    if (!this.dynamicGroup || !this.host.objectsGroup.children.includes(this.dynamicGroup)) {
      this.dynamicGroup = new THREE.Group();
      this.dynamicGroup.name = 'wave-optics-dynamic';
      this.host.objectsGroup.add(this.dynamicGroup);
    }
    return this.dynamicGroup;
  }

  private resetDynamicScene() {
    const dyn = this.ensureDynamicGroup();
    while (dyn.children.length > 0) {
      const c = dyn.children[0];
      this.host.disposeObject(c);
      dyn.remove(c);
    }
    while (this.host.labelsGroup.children.length > 0) {
      const c = this.host.labelsGroup.children[0];
      this.host.disposeObject(c);
      this.host.labelsGroup.remove(c);
    }
    this.huygensWavelets = null;
    this.huygensWavefrontPlanes = [];
    this.diffScreenMat = null;
    this.diffIntensityLine = null;
    this.supWave1Line = null;
    this.supWave2Line = null;
    this.supResLine = null;
    this.supPhasor1 = null;
    this.supPhasor2 = null;
    this.supPhasorR = null;
    this.waveTankMat = null;
    this.polUnpolLines = [];
    this.polMidLine = null;
    this.polOutLine = null;
    this.polAnalyzerGroup = null;
    this.polMiddleGroup = null;
    this.polDetectorBar = null;
  }

  // ==========================================================================
  // 1. HUYGENS' PRINCIPLE & WAVEFRONT CONSTRUCTION ('wave-optics-huygens')
  // ==========================================================================
  public setupHuygens(ctx: SimRenderContext) {
    this.cleanup();
    this.updateHuygens(ctx);
  }

  public updateHuygens(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.huygensMode ?? 0); // 0=Plane, 1=Spherical, 2=Reflection, 3=Refraction
    const angleIDeg = p.incidentAngle ?? 35;
    const n1 = p.n1 ?? 1.0;
    const n2 = p.n2 ?? 1.5;
    const wlNm = p.wavelength ?? 520;
    const waveCol = wavelengthToRgb(wlNm);

    const key = `h:${mode}|i:${angleIDeg}|n1:${n1}|n2:${n2}|w:${wlNm}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      this.resetDynamicScene();
      const dyn = this.ensureDynamicGroup();

      const wfMat = new THREE.MeshPhysicalMaterial({
        color: waveCol.hex,
        emissive: waveCol.hex,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.32,
        roughness: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      if (mode === 0) {
        // ---- MODE 0: PLANE WAVEFRONT & SECONDARY WAVELETS ----
        // Primary & Secondary Wavefront 3D Planes along X
        for (let k = 0; k < 5; k++) {
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), wfMat.clone());
          plane.rotation.y = Math.PI / 2;
          plane.position.set(-5.0 + k * 2.5, 0, 0);
          dyn.add(plane);
          this.huygensWavefrontPlanes.push(plane);
        }

        // InstancedMesh of 15 expanding hemispherical secondary wavelets on the central primary wavefront
        const waveletGeo = new THREE.SphereGeometry(1.0, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
        waveletGeo.rotateZ(-Math.PI / 2); // Open hemisphere facing +X
        const waveletMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          wireframe: true,
          transparent: true,
          opacity: 0.65,
        });
        const inst = new THREE.InstancedMesh(waveletGeo, waveletMat, 15);
        dyn.add(inst);
        this.huygensWavelets = inst;

        // Propagation ray vectors perpendicular to wavefronts
        for (const y of [-1.4, 0, 1.4]) {
          const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-5.8, y, 0), 11.8, 0x38bdf8, 0.4, 0.22);
          dyn.add(arrow);
        }

        this.host.updateArrowLabel('h-p-1', 'Primary Plane Wavefront AB', '#38bdf8', new THREE.Vector3(-2.5, 2.75, 0));
        this.host.updateArrowLabel('h-p-2', 'Expanding Secondary Wavelets (r = cΔt)', '#facc15', new THREE.Vector3(0.4, 2.75, 0));
        this.host.updateArrowLabel('h-p-3', 'Tangent Envelope = New Wavefront A\'B\'', '#22c55e', new THREE.Vector3(3.2, 2.75, 0));
      } else if (mode === 1) {
        // ---- MODE 1: SPHERICAL WAVEFRONT FROM POINT SOURCE ----
        const source = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 24, 24),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: waveCol.hex, emissiveIntensity: 1.5 })
        );
        dyn.add(source);

        // 4 concentric cutaway spherical wavefront shells
        for (let k = 0; k < 4; k++) {
          const shell = new THREE.Mesh(
            new THREE.SphereGeometry(1.0, 32, 24, 0, Math.PI * 1.45),
            wfMat.clone()
          );
          dyn.add(shell);
          this.huygensWavefrontPlanes.push(shell);
        }

        // InstancedMesh of 12 secondary wavelets radiating from shell
        const inst = new THREE.InstancedMesh(
          new THREE.SphereGeometry(1.0, 16, 12),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true, transparent: true, opacity: 0.52 }),
          12
        );
        dyn.add(inst);
        this.huygensWavelets = inst;

        // Radial propagation normal vectors
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
          dyn.add(new THREE.ArrowHelper(dir, dir.clone().multiplyScalar(0.5), 4.6, 0x38bdf8, 0.32, 0.18));
        }

        this.host.updateArrowLabel('h-s-src', 'Point Source S', '#fef08a', new THREE.Vector3(0, -0.7, 0));
        this.host.updateArrowLabel('h-s-wf', 'Spherical Wavefronts (I ∝ 1/r²)', '#38bdf8', new THREE.Vector3(3.4, 2.9, 0));
        this.host.updateArrowLabel('h-s-wl', 'Secondary Huygens Wavelets', '#facc15', new THREE.Vector3(-3.3, 2.8, 0));
      } else if (mode === 2) {
        // ---- MODE 2: REFLECTION USING HUYGENS' PRINCIPLE (∠i = ∠r) ----
        const iRad = angleIDeg * DEG2RAD;
        // Horizontal reflecting mirror surface at y = -1.6
        const mirrorY = -1.6;
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 3.2), createMirrorReflectiveMaterial(ctx.isDark));
        mirror.position.set(0, mirrorY - 0.11, 0);
        dyn.add(mirror);

        // Normal at point A (-2.0, mirrorY)
        const pA = new THREE.Vector3(-2.0, mirrorY, 0);
        dyn.add(makeWaveLine([pA.clone(), new THREE.Vector3(pA.x, mirrorY + 4.4, 0)], 0x94a3b8, true, 0.8));

        // Incident ray direction coming down-right at angle i to vertical normal
        const incDir = new THREE.Vector3(Math.sin(iRad), -Math.cos(iRad), 0);
        const refDir = new THREE.Vector3(Math.sin(iRad), +Math.cos(iRad), 0);

        // Incident wavefront AB perpendicular to incDir (A hits mirror first; B is distance BC = v*dt above mirror)
        const wfWidth = 3.2;
        const incWfDir = new THREE.Vector3(Math.cos(iRad), Math.sin(iRad), 0);
        const pB = pA.clone().addScaledVector(incWfDir, wfWidth);
        const tToMirror = (mirrorY - pB.y) / incDir.y;
        const pC = pB.clone().addScaledVector(incDir, Math.max(0.5, tToMirror));
        const bcDist = pB.distanceTo(pC);

        // Secondary wavelet centered at A of radius AE = BC = v*dt
        const waveletCircle = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.2, bcDist - 0.04), bcDist + 0.04, 48, 1, 0, Math.PI),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
        );
        waveletCircle.position.copy(pA);
        dyn.add(waveletCircle);

        // Point E on wavelet where reflected wavefront EC is tangent: AE perpendicular to EC
        const pE = pA.clone().addScaledVector(refDir, bcDist);

        // Draw 3D translucent Incident Wavefront (AB) & Reflected Wavefront (EC)
        const makeWfStrip = (a: THREE.Vector3, b: THREE.Vector3, colHex: number) => {
          const len = a.distanceTo(b);
          const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const geo = new THREE.PlaneGeometry(len, 2.4);
          geo.rotateX(Math.PI / 2);
          const strip = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
          );
          strip.position.copy(mid);
          strip.rotation.z = ang;
          return strip;
        };

        dyn.add(makeWfStrip(pA, pB, 0x38bdf8));
        dyn.add(makeWfStrip(pE, pC, 0x22c55e));
        dyn.add(makeWaveLine([pA, pB], 0x38bdf8));
        dyn.add(makeWaveLine([pE, pC], 0x22c55e));

        // Incident & Reflected Rays at A and B->C
        dyn.add(makeWaveLine([pA.clone().addScaledVector(incDir, -3.5), pA, pE.clone().addScaledVector(refDir, 2.2)], 0xfacc15));
        dyn.add(makeWaveLine([pB.clone().addScaledVector(incDir, -2.5), pB, pC, pC.clone().addScaledVector(refDir, 3.2)], 0xfacc15));

        this.host.updateArrowLabel('h-r-inc', `Incident Wavefront AB (∠i = ${angleIDeg.toFixed(0)}°)`, '#38bdf8', pB.clone().add(new THREE.Vector3(-0.6, 0.6, 0)));
        this.host.updateArrowLabel('h-r-ref', `Reflected Wavefront EC (∠r = ${angleIDeg.toFixed(0)}°, ΔABC ≅ ΔAEC)`, '#22c55e', pE.clone().add(new THREE.Vector3(0.4, 0.75, 0)));
        this.host.updateArrowLabel('h-r-wl', `Wavelet r = AE = BC = vΔt`, '#facc15', pA.clone().add(new THREE.Vector3(-0.2, -0.55, 0)));
      } else {
        // ---- MODE 3: REFRACTION USING HUYGENS' PRINCIPLE (sin i / sin r = v1 / v2 = n2 / n1) ----
        const huy = solveHuygensRefraction(angleIDeg, n1, n2);
        const iRad = huy.angleIDeg * DEG2RAD;
        const rRad = huy.angleRDeg * DEG2RAD;

        // Interface at y = 0: Medium 1 above (n1), Medium 2 denser below (n2)
        const block = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.8, 3.0), createOpticalGlassMaterial(0x38bdf8, n2, 0.28));
        block.position.set(0, -1.9, 0);
        dyn.add(block);

        const pA = new THREE.Vector3(-2.1, 0, 0);
        dyn.add(makeWaveLine([new THREE.Vector3(pA.x, 3.4, 0), new THREE.Vector3(pA.x, -3.4, 0)], 0x94a3b8, true, 0.8));

        const incDir = new THREE.Vector3(Math.sin(iRad), -Math.cos(iRad), 0);
        const refrDir = new THREE.Vector3(Math.sin(rRad), -Math.cos(rRad), 0);
        const incWfDir = new THREE.Vector3(Math.cos(iRad), Math.sin(iRad), 0);

        const wfWidth = 3.0;
        const pB = pA.clone().addScaledVector(incWfDir, wfWidth);
        const tHit = (0 - pB.y) / incDir.y;
        const pC = pB.clone().addScaledVector(incDir, Math.max(0.5, tHit));
        const bcDist = pB.distanceTo(pC); // v1 * dt
        const aeDist = bcDist * huy.velocityRatio; // v2 * dt = (n1/n2) * BC

        // Expanding wavelet in Medium 2 centered at A of smaller radius AE = v2 * dt
        const waveletLower = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.15, aeDist - 0.04), aeDist + 0.04, 48, 1, Math.PI, Math.PI),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
        );
        waveletLower.position.copy(pA);
        dyn.add(waveletLower);

        const pE = pA.clone().addScaledVector(refrDir, aeDist);

        // Incident & Refracted wavefront segments + rays
        dyn.add(makeWaveLine([pA, pB], 0x38bdf8));
        dyn.add(makeWaveLine([pE, pC], 0x22c55e));
        dyn.add(makeWaveLine([pA.clone().addScaledVector(incDir, -3.2), pA, pE, pE.clone().addScaledVector(refrDir, 2.2)], 0xfacc15));
        dyn.add(makeWaveLine([pB.clone().addScaledVector(incDir, -2.2), pB, pC, pC.clone().addScaledVector(refrDir, 2.8)], 0xfacc15));

        // Additional parallel wavefront lines illustrating shorter wavelength λ2 = λ1 * (n1/n2) in Medium 2!
        for (let k = 1; k <= 3; k++) {
          const shift1 = incDir.clone().multiplyScalar(-k * 0.95);
          dyn.add(makeWaveLine([pA.clone().add(shift1), pB.clone().add(shift1)], 0x38bdf8, false, 0.55));
          const shift2 = refrDir.clone().multiplyScalar(k * 0.95 * huy.wavelengthRatio);
          dyn.add(makeWaveLine([pE.clone().add(shift2), pC.clone().add(shift2)], 0x22c55e, false, 0.55));
        }

        this.host.updateArrowLabel('h-rf-1', `Medium 1 (n₁=${n1.toFixed(2)}, i=${huy.angleIDeg.toFixed(1)}°, v₁=c/n₁)`, '#38bdf8', new THREE.Vector3(-2.6, 2.75, 0));
        this.host.updateArrowLabel('h-rf-2', `Medium 2 (n₂=${n2.toFixed(2)}, r=${huy.angleRDeg.toFixed(1)}°, λ₂/λ₁=${huy.wavelengthRatio.toFixed(2)})`, '#22c55e', new THREE.Vector3(2.4, -2.75, 0));
        this.host.updateArrowLabel('h-rf-wl', `Wavelet AE = v₂Δt = ${(huy.velocityRatio * 100).toFixed(0)}% of BC`, '#facc15', pE.clone().add(new THREE.Vector3(-1.4, -0.5, 0)));
      }
    }

    // Live wavefront propagation & expanding secondary wavelet animation
    const t = ctx.simTime;
    const cycle = (t * 0.55) % 1;
    if (mode === 0 && this.huygensWavelets) {
      let idx = 0;
      const baseX = -2.5 + cycle * 2.5;
      const rad = Math.max(0.08, cycle * 2.45);
      for (let yi = -2; yi <= 2; yi++) {
        for (let zi = -1; zi <= 1; zi++) {
          this.huygensDummy.position.set(-2.5, yi * 0.95, zi * 1.15);
          this.huygensDummy.scale.setScalar(rad);
          this.huygensDummy.updateMatrix();
          this.huygensWavelets.setMatrixAt(idx++, this.huygensDummy.matrix);
        }
      }
      this.huygensWavelets.instanceMatrix.needsUpdate = true;

      this.huygensWavefrontPlanes.forEach((pl, k) => {
        const xPos = -5.0 + ((k * 2.5 + cycle * 2.5) % 12.5);
        pl.position.x = xPos;
      });
      // Prevent unused warning
      void baseX;
    } else if (mode === 1 && this.huygensWavelets) {
      this.huygensWavefrontPlanes.forEach((shell, k) => {
        const r = 0.7 + ((k * 1.15 + cycle * 1.15) % 4.6);
        shell.scale.setScalar(r);
      });
      const rRing = 2.0;
      const wRad = Math.max(0.08, cycle * 1.12);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        this.huygensDummy.position.set(rRing * Math.cos(a), rRing * Math.sin(a), 0);
        this.huygensDummy.scale.setScalar(wRad);
        this.huygensDummy.updateMatrix();
        this.huygensWavelets.setMatrixAt(i, this.huygensDummy.matrix);
      }
      this.huygensWavelets.instanceMatrix.needsUpdate = true;
    }
  }

  // ==========================================================================
  // 2. SINGLE-SLIT & CIRCULAR APERTURE DIFFRACTION ('wave-optics-diffraction')
  // ==========================================================================
  public setupDiffraction(ctx: SimRenderContext) {
    this.cleanup();
    this.updateDiffraction(ctx);
  }

  public updateDiffraction(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.diffractionMode ?? 0); // 0=Single-Slit, 1=Narrow vs Wide, 2=Circular Aperture Airy Disk
    const slitMm = p.slitWidth ?? 0.25;
    const wlNm = p.wavelength ?? 550;
    const screenD = p.screenDistance ?? 1.5;
    const waveCol = wavelengthToRgb(wlNm);

    const key = `diff:${mode}|a:${slitMm}|w:${wlNm}|D:${screenD}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      this.resetDynamicScene();
      const dyn = this.ensureDynamicGroup();

      const yBench = -2.6;
      dyn.add(buildOpticalBench(16.5, yBench, ctx.isDark));

      const xLaser = -6.4;
      const xSlit = -2.4;
      const xScreen = Math.min(6.4, xSlit + 3.2 + screenD * 2.2);

      // 1. Realistic He-Ne / Tunable Laser Cylinder on Mount
      const pLaser = buildOpticalMountPost(2.6, yBench, ctx.isDark);
      pLaser.position.x = xLaser;
      dyn.add(pLaser);

      const laserTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 2.2, 24),
        createAnodizedMetalMaterial(ctx.isDark, 0x1e293b)
      );
      laserTube.rotation.z = Math.PI / 2;
      laserTube.position.set(xLaser, 0, 0);
      dyn.add(laserTube);

      const laserAperture = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.16, 18),
        new THREE.MeshStandardMaterial({ color: waveCol.hex, emissive: waveCol.hex, emissiveIntensity: 1.6 })
      );
      laserAperture.rotation.z = Math.PI / 2;
      laserAperture.position.set(xLaser + 1.14, 0, 0);
      dyn.add(laserAperture);

      // Collimated laser beam from laser to slit plate
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, xSlit - (xLaser + 1.15), 16),
        new THREE.MeshBasicMaterial({ color: waveCol.hex, transparent: true, opacity: 0.72 })
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.set((xLaser + 1.15 + xSlit) / 2, 0, 0);
      dyn.add(beam);

      // 2. Physical Slit / Circular Aperture Barrier Plate
      const pSlit = buildOpticalMountPost(2.6, yBench, ctx.isDark);
      pSlit.position.x = xSlit;
      dyn.add(pSlit);

      const barrierMat = createAnodizedMetalMaterial(ctx.isDark, 0x0f172a);
      if (mode === 2) {
        // Circular pinhole aperture plate (ring with central hole scaling with slitMm)
        const holeR = Math.max(0.08, Math.min(0.45, slitMm * 0.45));
        const plateShape = new THREE.Shape();
        plateShape.moveTo(-1.8, -1.8);
        plateShape.lineTo(1.8, -1.8);
        plateShape.lineTo(1.8, 1.8);
        plateShape.lineTo(-1.8, 1.8);
        plateShape.closePath();
        const holePath = new THREE.Path();
        holePath.absarc(0, 0, holeR, 0, Math.PI * 2, false);
        plateShape.holes.push(holePath);
        const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.14, bevelEnabled: false });
        plateGeo.rotateY(Math.PI / 2);
        const plateMesh = new THREE.Mesh(plateGeo, barrierMat);
        plateMesh.position.set(xSlit - 0.07, 0, 0);
        dyn.add(plateMesh);
      } else {
        // Two movable precision razor-edge slit jaws forming physical narrow slit opening along Z
        const gapVisual = Math.max(0.06, Math.min(0.55, slitMm * 0.6));
        const jawW = 1.6;
        for (const s of [-1, 1]) {
          const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.6, jawW), barrierMat);
          jaw.position.set(xSlit, 0, s * (gapVisual / 2 + jawW / 2));
          dyn.add(jaw);
        }
      }

      // 3. Expanding Diffracted Light Cone from slit to screen
      const coneLen = xScreen - xSlit;
      const singleRes = solveSingleSlitDiffraction(0, slitMm, wlNm, screenD);
      const airyRes = solveCircularApertureDiffraction(0, slitMm, wlNm, screenD);
      const spreadVisual = Math.min(2.6, Math.max(0.55, (mode === 2 ? airyRes.airyRadiusMm : singleRes.firstMinPosMm) * 0.22));
      const diffCone = new THREE.Mesh(
        new THREE.ConeGeometry(spreadVisual, coneLen, 28, 1, true),
        new THREE.MeshBasicMaterial({ color: waveCol.hex, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
      );
      diffCone.rotation.z = Math.PI / 2;
      diffCone.position.set((xSlit + xScreen) / 2, 0, 0);
      dyn.add(diffCone);

      // 4. Observation Screen with Real-Time Exact GLSL Diffraction / Airy Shader
      const pScr = buildOpticalMountPost(2.6, yBench, ctx.isDark);
      pScr.position.x = xScreen;
      dyn.add(pScr);

      const scrW = 5.4;
      const scrH = 3.8;
      this.diffScreenMat = createDiffractionScreenShaderMaterial();
      this.diffScreenMat.uniforms.uColor.value.setRGB(waveCol.r, waveCol.g, waveCol.b);
      this.diffScreenMat.uniforms.uSlitWidthMm.value = slitMm;
      this.diffScreenMat.uniforms.uWavelengthNm.value = wlNm;
      this.diffScreenMat.uniforms.uScreenDistM.value = screenD;
      this.diffScreenMat.uniforms.uScreenSpanMm.value = 36.0;
      this.diffScreenMat.uniforms.uMode.value = mode;

      const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(scrW, scrH), this.diffScreenMat);
      screenPlane.rotation.y = -Math.PI / 2;
      screenPlane.position.set(xScreen - 0.08, 0.25, 0);
      dyn.add(screenPlane);

      const screenBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, scrH + 0.18, scrW + 0.18), barrierMat);
      screenBack.position.set(xScreen, 0.25, 0);
      dyn.add(screenBack);

      // 5. 3D Analytical Intensity Curve I(θ) Floating Above/Along Screen
      const curvePts: THREE.Vector3[] = [];
      const samples = 140;
      const spanMm = 36.0;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples - 0.5; // -0.5 to +0.5
        const zPos = u * scrW;
        const yMm = u * spanMm;
        const normI =
          mode === 2
            ? solveCircularApertureDiffraction(yMm, slitMm, wlNm, screenD).normalizedIntensity
            : solveSingleSlitDiffraction(yMm, slitMm, wlNm, screenD).normalizedIntensity;
        curvePts.push(new THREE.Vector3(xScreen - 0.14 - normI * 1.45, 2.35, zPos));
      }
      this.diffIntensityLine = makeWaveLine(curvePts, waveCol.hex);
      dyn.add(this.diffIntensityLine);

      // Labels
      this.host.updateArrowLabel('d-laser', `Laser (λ = ${wlNm.toFixed(0)} nm)`, waveCol.css, new THREE.Vector3(xLaser, 1.1, 0));
      this.host.updateArrowLabel(
        'd-slit',
        mode === 2 ? `Circular Aperture (D_ap = ${slitMm.toFixed(2)} mm)` : mode === 1 ? `Top: a=${slitMm.toFixed(2)}mm | Bottom: 2.5a` : `Single Slit (a = ${slitMm.toFixed(2)} mm)`,
        '#38bdf8',
        new THREE.Vector3(xSlit, 2.25, 0)
      );
      this.host.updateArrowLabel(
        'd-scr',
        mode === 2
          ? `Airy Disk r₁ = 1.22λD/a = ${airyRes.airyRadiusMm.toFixed(2)} mm`
          : `Central Max W₀ = 2λD/a = ${singleRes.centralMaxWidthMm.toFixed(2)} mm (1st Min ±${singleRes.firstMinPosMm.toFixed(2)} mm)`,
        '#22c55e',
        new THREE.Vector3(xScreen, 3.05, 0)
      );
    }
  }

  // ==========================================================================
  // 3. COHERENT INTERFERENCE & WAVE SUPERPOSITION ('wave-optics-interference')
  // ==========================================================================
  public setupInterference(ctx: SimRenderContext) {
    this.cleanup();
    this.updateInterference(ctx);
  }

  public updateInterference(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.interferenceMode ?? 0); // 0=Superposition + Phasor, 1=Dual-Source 3D Wave Tank
    const A1 = p.amplitude1 ?? 1.0;
    const A2 = p.amplitude2 ?? 1.0;
    const phaseDeg = p.phaseDiff ?? 0;
    const wlNm = p.wavelength ?? 550;
    const waveCol = wavelengthToRgb(wlNm);
    const sup = solveWaveSuperposition(A1, A2, phaseDeg, wlNm);

    const key = `int:${mode}|w:${wlNm}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      this.resetDynamicScene();
      const dyn = this.ensureDynamicGroup();

      if (mode === 0) {
        // ---- MODE 0: TWO HARMONIC WAVES + RESULTANT SUPERPOSITION + 3D PHASOR DIAGRAM ----
        // Reference horizontal zero-displacement axes
        dyn.add(makeWaveLine([new THREE.Vector3(-6.2, 2.0, 0), new THREE.Vector3(3.4, 2.0, 0)], 0x475569, true, 0.55));
        dyn.add(makeWaveLine([new THREE.Vector3(-6.2, 0.0, 0), new THREE.Vector3(3.4, 0.0, 0)], 0x475569, true, 0.55));
        dyn.add(makeWaveLine([new THREE.Vector3(-6.2, -2.1, 0), new THREE.Vector3(3.4, -2.1, 0)], 0x475569, true, 0.65));

        const initPts = [new THREE.Vector3(-6, 0, 0), new THREE.Vector3(3, 0, 0)];
        this.supWave1Line = makeWaveLine(initPts, 0x38bdf8);
        this.supWave2Line = makeWaveLine(initPts, 0xf59e0b);
        this.supResLine = makeWaveLine(initPts, 0x22c55e);
        dyn.add(this.supWave1Line, this.supWave2Line, this.supResLine);

        // 3D Phasor Dial on the right at (5.6, 0, 0)
        const dialRing = new THREE.Mesh(
          new THREE.RingGeometry(1.75, 1.82, 48),
          new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide })
        );
        dialRing.position.set(5.6, 0, 0);
        dyn.add(dialRing);

        const originP = new THREE.Vector3(5.6, 0, 0);
        this.supPhasor1 = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), originP, 1.0, 0x38bdf8, 0.25, 0.14);
        this.supPhasor2 = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), originP, 1.0, 0xf59e0b, 0.25, 0.14);
        this.supPhasorR = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), originP, 1.0, 0x22c55e, 0.30, 0.18);
        dyn.add(this.supPhasor1, this.supPhasor2, this.supPhasorR);
      } else {
        // ---- MODE 1: DUAL-SOURCE 3D COHERENT WAVE INTERFERENCE TANK ----
        this.waveTankMat = createCoherentWaveTankShaderMaterial();
        this.waveTankMat.uniforms.uColor.value.setRGB(waveCol.r, waveCol.g, waveCol.b);
        const tankPlane = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 7.6, 110, 72), this.waveTankMat);
        tankPlane.rotation.x = -Math.PI / 2;
        tankPlane.position.set(0, -0.4, 0);
        dyn.add(tankPlane);

        // Two coherent dipper/emitter source markers at x = -4.5, z = ±1.1
        for (const s of [-1, 1]) {
          const src = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 1.1, 18),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.7 })
          );
          src.position.set(-4.5, 0.15, s * 1.1);
          dyn.add(src);
        }

        // Frame around ripple tank
        const rim = new THREE.Mesh(
          new THREE.BoxGeometry(12.0, 0.35, 8.0),
          createAnodizedMetalMaterial(ctx.isDark, 0x0f172a)
        );
        rim.position.set(0, -0.75, 0);
        dyn.add(rim);
      }
    }

    const t = ctx.simTime;
    const phiRad = phaseDeg * DEG2RAD;
    const kWave = (2 * Math.PI) / (1.8 + ((wlNm - 400) / 300) * 1.2);
    const omega = 3.2;

    if (mode === 0 && this.supWave1Line && this.supWave2Line && this.supResLine) {
      const pts1 = this.scratchSupPts1;
      const pts2 = this.scratchSupPts2;
      const ptsR = this.scratchSupPtsR;
      const nSeg = 140;
      const ampScale = 0.72;
      for (let i = 0; i <= nSeg; i++) {
        const x = -6.2 + (i / nSeg) * 9.6;
        const y1 = A1 * Math.sin(kWave * x - omega * t);
        const y2 = A2 * Math.sin(kWave * x - omega * t + phiRad);
        pts1[i].set(x, 2.0 + y1 * ampScale, 0);
        pts2[i].set(x, 0.0 + y2 * ampScale, 0);
        ptsR[i].set(x, -2.1 + (y1 + y2) * ampScale, 0);
      }
      this.host.setLinePoints(this.supWave1Line, pts1);
      this.host.setLinePoints(this.supWave2Line, pts2);
      this.host.setLinePoints(this.supResLine, ptsR);

      // Update rotating 3D phasor vectors with zero allocations
      if (this.supPhasor1 && this.supPhasor2 && this.supPhasorR) {
        const baseAng = -omega * t;
        const pScale = 0.85;
        this.scratchV1.set(Math.cos(baseAng) * A1 * pScale, Math.sin(baseAng) * A1 * pScale, 0);
        this.scratchV2.set(Math.cos(baseAng + phiRad) * A2 * pScale, Math.sin(baseAng + phiRad) * A2 * pScale, 0);
        this.scratchVR.addVectors(this.scratchV1, this.scratchV2);
        const originP = this.scratchOrigin;

        this.supPhasor1.position.copy(originP);
        const len1 = this.scratchV1.length();
        if (len1 > 0.02) {
          this.scratchDir.copy(this.scratchV1).divideScalar(len1);
          this.supPhasor1.setDirection(this.scratchDir);
          this.supPhasor1.setLength(len1, 0.24, 0.13);
        }
        // Tip-to-tail phasor addition: v2 starts at tip of v1
        this.supPhasor2.position.copy(originP).add(this.scratchV1);
        const len2 = this.scratchV2.length();
        if (len2 > 0.02) {
          this.scratchDir.copy(this.scratchV2).divideScalar(len2);
          this.supPhasor2.setDirection(this.scratchDir);
          this.supPhasor2.setLength(len2, 0.24, 0.13);
        }
        this.supPhasorR.position.copy(originP);
        const lenR = this.scratchVR.length();
        if (lenR > 0.04) {
          this.supPhasorR.visible = true;
          this.scratchDir.copy(this.scratchVR).divideScalar(lenR);
          this.supPhasorR.setDirection(this.scratchDir);
          this.supPhasorR.setLength(lenR, 0.28, 0.16);
        } else {
          this.supPhasorR.visible = false;
        }
      }

      this.host.updateArrowLabel('s-w1', `Wave 1: A₁ = ${A1.toFixed(1)}`, '#38bdf8', new THREE.Vector3(-4.5, 3.05, 0));
      this.host.updateArrowLabel('s-w2', `Wave 2: A₂ = ${A2.toFixed(1)} (Δϕ = ${phaseDeg.toFixed(0)}°, Δx = ${sup.pathDiffWavelengths.toFixed(2)}λ)`, '#f59e0b', new THREE.Vector3(-4.0, 1.05, 0));
      this.host.updateArrowLabel('s-res', `Resultant: A_R = ${sup.resultantAmplitude.toFixed(2)} | I = ${sup.resultantIntensity.toFixed(2)} — ${sup.regime}`, '#22c55e', new THREE.Vector3(-3.0, -3.55, 0));
      this.host.updateArrowLabel('s-ph', `Phasor Sum (Δϕ = ${phaseDeg.toFixed(0)}°)`, '#e2e8f0', new THREE.Vector3(5.6, 2.3, 0));
    } else if (mode === 1 && this.waveTankMat) {
      this.waveTankMat.uniforms.uTime.value = t;
      this.waveTankMat.uniforms.uA1.value = A1;
      this.waveTankMat.uniforms.uA2.value = A2;
      this.waveTankMat.uniforms.uPhaseRad.value = phiRad;
      this.waveTankMat.uniforms.uWaveNumber.value = 3.2 + (700 - wlNm) / 140;

      this.host.updateArrowLabel('t-src', `Coherent Sources S₁ & S₂ (Δϕ = ${phaseDeg.toFixed(0)}°)`, '#facc15', new THREE.Vector3(-4.5, 1.3, 0));
      this.host.updateArrowLabel('t-reg', `Constructive Antinodal Crests & Destructive Nodal Lines | V = ${sup.visibility.toFixed(2)}`, '#38bdf8', new THREE.Vector3(1.2, 1.4, 0));
    }
  }

  // ==========================================================================
  // 4. ENHANCED POLARISATION & MALUS'S LAW BENCH ('wave-optics-polarization')
  // ==========================================================================
  public setupPolarizationLab(ctx: SimRenderContext) {
    this.cleanup();
    this.updatePolarizationLab(ctx);
  }

  public updatePolarizationLab(ctx: SimRenderContext) {
    const p = ctx.params;
    const I0 = p.initialIntensity ?? 100;
    const angleDeg = p.analyzerAngle ?? 45;
    const mu = p.mediumIndex ?? 1.5;
    const numPol = Math.round(p.numPolarizers ?? 2);

    const key = `pol:${numPol}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      this.resetDynamicScene();
      const dyn = this.ensureDynamicGroup();

      const yBench = -2.5;
      dyn.add(buildOpticalBench(16.5, yBench, ctx.isDark));

      const xSource = -6.5;
      const xP1 = -2.6;
      const xPmid = 0.4;
      const xAnalyzer = 3.4;
      const xDetector = 6.5;

      // 1. Unpolarized incandescent/monochromatic lamp housing
      const sPost = buildOpticalMountPost(2.5, yBench, ctx.isDark);
      sPost.position.x = xSource;
      dyn.add(sPost);
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, 1.3, 24),
        createAnodizedMetalMaterial(ctx.isDark, 0x1e293b)
      );
      lamp.rotation.z = Math.PI / 2;
      lamp.position.set(xSource, 0, 0);
      dyn.add(lamp);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 20, 20),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.5 })
      );
      bulb.position.set(xSource + 0.65, 0, 0);
      dyn.add(bulb);

      // Helper to construct a realistic rotatable Polaroid filter disc with parallel grid lines
      const buildPolaroidDisc = (rimColorHex: number, axisColorHex: number): THREE.Group => {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.65, 0.09, 14, 44),
          createMachinedBrassMaterial()
        );
        ring.rotation.y = Math.PI / 2;
        g.add(ring);

        const sheet = new THREE.Mesh(
          new THREE.CylinderGeometry(1.6, 1.6, 0.08, 36),
          new THREE.MeshPhysicalMaterial({
            color: rimColorHex,
            roughness: 0.12,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          })
        );
        sheet.rotation.z = Math.PI / 2;
        g.add(sheet);

        // Parallel polarizing transmission slits (along local Y)
        for (let z = -1.2; z <= 1.21; z += 0.3) {
          const halfH = Math.sqrt(Math.max(0.01, 1.55 * 1.55 - z * z));
          g.add(makeWaveLine([new THREE.Vector3(0, -halfH, z), new THREE.Vector3(0, halfH, z)], axisColorHex, false, 0.55));
        }

        // Bold double-headed transmission axis indicator bar
        const axisRod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 3.6, 12),
          new THREE.MeshBasicMaterial({ color: axisColorHex })
        );
        g.add(axisRod);
        return g;
      };

      // 2. Fixed Polarizer P1 (vertical transmission axis = 0°)
      const p1Post = buildOpticalMountPost(2.5, yBench, ctx.isDark);
      p1Post.position.x = xP1;
      dyn.add(p1Post);
      const p1Disc = buildPolaroidDisc(0x38bdf8, 0x38bdf8);
      p1Disc.position.set(xP1, 0, 0);
      dyn.add(p1Disc);

      // Optional 3rd Middle Polarizer at θ/2 (when numPolarizers >= 3)
      if (numPol >= 3) {
        const pmPost = buildOpticalMountPost(2.5, yBench, ctx.isDark);
        pmPost.position.x = xPmid;
        dyn.add(pmPost);
        this.polMiddleGroup = buildPolaroidDisc(0xa855f7, 0xc084fc);
        this.polMiddleGroup.position.set(xPmid, 0, 0);
        dyn.add(this.polMiddleGroup);
      }

      // 3. Rotatable Analyzer A (rotates live with analyzerAngle θ)
      const aPost = buildOpticalMountPost(2.5, yBench, ctx.isDark);
      aPost.position.x = xAnalyzer;
      dyn.add(aPost);
      this.polAnalyzerGroup = buildPolaroidDisc(0xf59e0b, 0xfacc15);
      this.polAnalyzerGroup.position.set(xAnalyzer, 0, 0);
      dyn.add(this.polAnalyzerGroup);

      // 4. Photodetector Lux Meter at right end
      const dPost = buildOpticalMountPost(2.5, yBench, ctx.isDark);
      dPost.position.x = xDetector;
      dyn.add(dPost);
      const detBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 2.2, 1.8),
        createAnodizedMetalMaterial(ctx.isDark, 0x0f172a)
      );
      detBox.position.set(xDetector + 0.25, 0, 0);
      dyn.add(detBox);

      const barGeo = new THREE.BoxGeometry(0.18, 1.6, 0.45);
      this.polDetectorBar = new THREE.Mesh(
        barGeo,
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.9 })
      );
      this.polDetectorBar.position.set(xDetector - 0.08, 0, 0);
      dyn.add(this.polDetectorBar);

      // Wave lines (4 multi-plane waves for unpolarized light + plane-polarized mid wave + Malus emergent wave)
      this.polUnpolLines = [];
      for (let k = 0; k < 4; k++) {
        const ln = makeWaveLine([new THREE.Vector3(xSource + 0.7, 0, 0), new THREE.Vector3(xP1, 0, 0)], k % 2 === 0 ? 0xfacc15 : 0xfb923c, false, 0.85);
        dyn.add(ln);
        this.polUnpolLines.push(ln);
      }
      this.polMidLine = makeWaveLine([new THREE.Vector3(xP1, 0, 0), new THREE.Vector3(xAnalyzer, 0, 0)], 0x38bdf8);
      this.polOutLine = makeWaveLine([new THREE.Vector3(xAnalyzer, 0, 0), new THREE.Vector3(xDetector - 0.1, 0, 0)], 0x22c55e);
      dyn.add(this.polMidLine, this.polOutLine);
    }

    // Live Malus's Law calculation & transverse E-field wave animation
    const thetaRad = angleDeg * DEG2RAD;
    const I1 = I0 / 2;
    let Iout: number;
    let ampRatio: number;
    if (numPol >= 3) {
      // N-1 equal angular steps from 0 to theta
      const stepAng = thetaRad / (numPol - 1);
      const cosPow = Math.pow(Math.abs(Math.cos(stepAng)), numPol - 1);
      ampRatio = cosPow;
      Iout = I1 * cosPow * cosPow;
    } else {
      ampRatio = Math.abs(Math.cos(thetaRad));
      Iout = I1 * Math.cos(thetaRad) * Math.cos(thetaRad);
    }

    if (this.polAnalyzerGroup) {
      this.polAnalyzerGroup.rotation.x = thetaRad;
    }
    if (this.polMiddleGroup) {
      this.polMiddleGroup.rotation.x = thetaRad / 2;
    }
    if (this.polDetectorBar) {
      const norm = Math.max(0.04, Iout / Math.max(1, I1));
      this.polDetectorBar.scale.y = norm;
      this.polDetectorBar.position.y = -0.8 + norm * 0.8;
      const mat = this.polDetectorBar.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.15 + norm * 1.1;
    }

    const t = ctx.simTime;
    const k = 2.6;
    const w = 4.2;

    // 1. Unpolarized transverse vibrations across 4 azimuth planes (0°, 45°, 90°, 135°)
    for (let planeIdx = 0; planeIdx < this.polUnpolLines.length; planeIdx++) {
      const ln = this.polUnpolLines[planeIdx];
      const planeAng = (planeIdx * Math.PI) / 4;
      const cosP = Math.cos(planeAng);
      const sinP = Math.sin(planeAng);
      const pts = this.scratchPolUnpolPts;
      for (let i = 0; i <= 42; i++) {
        const x = -5.47 + (i / 42) * 2.87;
        const amp = 0.85 * Math.sin(k * x - w * t + planeIdx * 0.9);
        pts[i].set(x, amp * cosP, amp * sinP);
      }
      this.host.setLinePoints(ln, pts);
    }

    // 2. Linearly polarized wave between Polarizer P1 and Analyzer A
    if (this.polMidLine) {
      const pts = this.scratchPolMidPts;
      const midCos = Math.cos(thetaRad / 2);
      const midSin = Math.sin(thetaRad / 2);
      const midGain = Math.abs(midCos);
      for (let i = 0; i <= 70; i++) {
        const x = -2.6 + (i / 70) * 6.0;
        const pastMid = numPol >= 3 && x > 0.4;
        const gain = pastMid ? midGain : 1.0;
        const amp = 0.95 * gain * Math.sin(k * x - w * t);
        pts[i].set(x, amp * (pastMid ? midCos : 1.0), amp * (pastMid ? midSin : 0.0));
      }
      this.host.setLinePoints(this.polMidLine, pts);
    }

    // 3. Transmitted wave after Analyzer A following Malus' Law (amplitude ∝ cos θ, plane rotated to θ)
    if (this.polOutLine) {
      const pts = this.scratchPolOutPts;
      const outCos = Math.cos(thetaRad);
      const outSin = Math.sin(thetaRad);
      for (let i = 0; i <= 46; i++) {
        const x = 3.4 + (i / 46) * 3.0;
        const amp = 0.95 * ampRatio * Math.sin(k * x - w * t);
        pts[i].set(x, amp * outCos, amp * outSin);
      }
      this.host.setLinePoints(this.polOutLine, pts);
    }

    const brewsterDeg = (Math.atan(mu) * 180) / Math.PI;
    this.host.updateArrowLabel('pol-src', `Unpolarised Light (I₀ = ${I0.toFixed(0)} W/m²)`, '#facc15', new THREE.Vector3(-5.8, 1.55, 0));
    this.host.updateArrowLabel('pol-p1', `Polariser P₁ (I₁ = I₀/2 = ${I1.toFixed(0)} W/m²)`, '#38bdf8', new THREE.Vector3(-2.6, 2.25, 0));
    this.host.updateArrowLabel('pol-a', `Analyser A (θ = ${angleDeg.toFixed(0)}° | θ_B = ${brewsterDeg.toFixed(1)}°)`, '#f59e0b', new THREE.Vector3(3.4, 2.25, 0));
    this.host.updateArrowLabel('pol-out', `Malus: I = ${Iout.toFixed(1)} W/m² (${((Iout / Math.max(1, I0)) * 100).toFixed(1)}%)`, '#22c55e', new THREE.Vector3(6.2, 1.75, 0));
  }
}
