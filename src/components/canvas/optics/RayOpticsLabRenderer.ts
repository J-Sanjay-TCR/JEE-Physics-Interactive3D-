import * as THREE from 'three';
import type { SimRenderContext } from '../SimulationRenderer';
import {
  DEG2RAD,
  cauchyRefractiveIndex,
  refract2D,
  solveApparentDepth,
  solveAstronomicalTelescope,
  solveCompoundMicroscope,
  solveGlassSlab,
  solveHumanEye,
  solveInclinedMirrors,
  solveLensMaker,
  solveMultiMedium,
  solveOpticalFibre,
  solvePrism,
  solveSphericalMirror,
  solveSphericalRefraction,
  solveThinLens,
  solveTwoLensCombination,
  wavelengthToRgb,
} from '../../../physics/opticsMath';
import {
  buildOpticalArrow,
  buildOpticalBench,
  buildOpticalMountPost,
  createAnodizedMetalMaterial,
  createMachinedBrassMaterial,
  createMirrorBackingMaterial,
  createMirrorReflectiveMaterial,
  createOpticalGlassMaterial,
  createOpticalLensGeometry,
  createRefractionCausticsPlaneMaterial,
  createSphericalMirrorGeometry,
  type RefractionCausticsPlaneOptions,
} from './opticsMaterials';

export interface OpticsHostBridge {
  objectsGroup: THREE.Group;
  vectorGroup: THREE.Group;
  labelsGroup: THREE.Group;
  setLinePoints: (line: THREE.Line, points: THREE.Vector3[]) => void;
  updateArrowLabel: (
    name: string,
    text: string,
    colorHex: string,
    position: THREE.Vector3
  ) => void;
  disposeObject: (obj: THREE.Object3D) => void;
}

/**
 * Helper to create a clean line segment with solid or dashed material.
 */
function makeRayLine(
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
 * Helper to create a small illuminated point marker (Pole P, Focus F, Center C, Optical Center O).
 */
function makeMarkerDot(
  pos: THREE.Vector3,
  colorHex: number,
  radius = 0.11
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 16),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  m.position.copy(pos);
  return m;
}

/**
 * Helper to create a projected glass refraction caustic / chromatic dispersion plane
 * cleanly aligned above an optical bench, table, pedestal, or tank floor with zero Z-fighting.
 */
function makeCausticsPlane(
  width: number,
  depth: number,
  yPos: number,
  options: RefractionCausticsPlaneOptions,
  xPos = 0,
  zPos = 0
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  const mat = createRefractionCausticsPlaneMaterial(options);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(xPos, yPos, zPos);
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Modular 3D Ray Optics Laboratory Renderer:
 *   1. ray-optics-mirrors        (Plane, Concave, Convex & Inclined Dual Mirrors)
 *   2. ray-optics-refraction-tir (Glass Slab, Prism + Dispersion, TIR/Critical Angle, Optical Fibre, Apparent Depth, Spherical Surface, Multi-Medium)
 *   3. ray-optics-lens-prism     (Upgraded Thin Lenses, Lens Maker's Formula & Two-Lens Combination)
 *   4. ray-optics-instruments    (Compound Microscope & Astronomical Telescope)
 *   5. ray-optics-human-eye      (Human Eye Accommodation, Myopia, Hypermetropia & Presbyopia)
 */
export class RayOpticsLabRenderer {
  private dynamicGroup: THREE.Group | null = null;
  private photonGroup: THREE.Group | null = null;
  private lastBuildKey = '';
  private activeRayPaths: THREE.Vector3[][] = [];
  private scratchSegLens: number[] = [];

  constructor(private host: OpticsHostBridge) {}

  public cleanup() {
    this.dynamicGroup = null;
    this.photonGroup = null;
    this.lastBuildKey = '';
    this.activeRayPaths = [];
    this.scratchSegLens.length = 0;
  }

  private ensureGroups(): { dyn: THREE.Group; photons: THREE.Group } {
    if (!this.dynamicGroup || !this.host.objectsGroup.children.includes(this.dynamicGroup)) {
      this.dynamicGroup = new THREE.Group();
      this.dynamicGroup.name = 'ray-optics-dynamic';
      this.host.objectsGroup.add(this.dynamicGroup);
    }
    if (!this.photonGroup || !this.host.objectsGroup.children.includes(this.photonGroup)) {
      this.photonGroup = new THREE.Group();
      this.photonGroup.name = 'ray-optics-photons';
      this.host.objectsGroup.add(this.photonGroup);
    }
    return { dyn: this.dynamicGroup, photons: this.photonGroup };
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      const child = g.children[0];
      this.host.disposeObject(child);
      g.remove(child);
    }
  }

  private clearLabels() {
    while (this.host.labelsGroup.children.length > 0) {
      const child = this.host.labelsGroup.children[0];
      this.host.disposeObject(child);
      this.host.labelsGroup.remove(child);
    }
  }

  /**
   * Animate glowing photon pulses smoothly along the exact calculated ray paths.
   */
  private animatePhotons(simTime: number, showTraj: boolean, colorHex = 0xfef08a) {
    const { photons } = this.ensureGroups();
    photons.visible = showTraj;
    if (!showTraj || this.activeRayPaths.length === 0) return;

    const needed = this.activeRayPaths.length;
    while (photons.children.length < needed) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      photons.add(dot);
    }
    for (let i = 0; i < photons.children.length; i++) {
      const dot = photons.children[i] as THREE.Mesh;
      if (i >= needed) {
        dot.visible = false;
        continue;
      }
      const pts = this.activeRayPaths[i];
      if (!pts || pts.length < 2) {
        dot.visible = false;
        continue;
      }
      dot.visible = true;
      (dot.material as THREE.MeshBasicMaterial).color.setHex(colorHex);

      // Compute cumulative arc length using scratch buffer
      let totalLen = 0;
      const segLens = this.scratchSegLens;
      segLens.length = 0;
      for (let j = 0; j < pts.length - 1; j++) {
        const l = pts[j].distanceTo(pts[j + 1]);
        segLens.push(l);
        totalLen += l;
      }
      if (totalLen < 1e-4) {
        dot.visible = false;
        continue;
      }
      const u = ((simTime * 0.36 + i * 0.17) % 1 + 1) % 1;
      let targetDist = u * totalLen;
      for (let j = 0; j < segLens.length; j++) {
        if (targetDist <= segLens[j] || j === segLens.length - 1) {
          const frac = segLens[j] > 1e-5 ? Math.min(1, targetDist / segLens[j]) : 0;
          dot.position.lerpVectors(pts[j], pts[j + 1], frac);
          break;
        }
        targetDist -= segLens[j];
      }
    }
  }

  // ==========================================================================
  // 1. REFLECTION & SPHERICAL MIRRORS LAB ('ray-optics-mirrors')
  // ==========================================================================
  public setupMirrors(ctx: SimRenderContext) {
    this.cleanup();
    this.ensureGroups();
    this.updateMirrors(ctx);
  }

  public updateMirrors(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.mirrorMode ?? 1); // 0=Plane, 1=Concave, 2=Convex, 3=Inclined Dual
    const uCm = p.objectDistance ?? -30;
    const fMag = Math.max(5, Math.abs(p.focalLength ?? 15));
    const hObjCm = p.objectHeight ?? 4;
    const incAngleDeg = p.incidentAngle ?? 35;
    const thetaDeg = p.mirrorInclination ?? 60;

    const key = `m:${mode}|u:${uCm}|f:${fMag}|h:${hObjCm}|a:${incAngleDeg}|th:${thetaDeg}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      const { dyn } = this.ensureGroups();
      this.clearGroup(dyn);
      this.clearLabels();
      this.activeRayPaths = [];

      const yBench = -2.6;
      const axisColor = ctx.isDark ? 0x64748b : 0x475569;

      if (mode === 0) {
        // ---- MODE 0: PLANE MIRROR ----
        dyn.add(buildOpticalBench(14, yBench, ctx.isDark));
        dyn.add(buildOpticalMountPost(2.6, yBench, ctx.isDark));

        // Vertical silvered plane mirror at x = 0 facing -X
        const frontMat = createMirrorReflectiveMaterial(ctx.isDark);
        const backMat = createMirrorBackingMaterial();
        const front = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), frontMat);
        front.rotation.y = -Math.PI / 2;
        front.position.set(-0.04, 0.3, 0);
        dyn.add(front);

        const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.45, 3.25), backMat);
        body.position.set(0.05, 0.3, 0);
        dyn.add(body);

        // Principal axis & Normal at point of incidence (0, 0, 0)
        dyn.add(makeRayLine([new THREE.Vector3(-6.8, 0, 0), new THREE.Vector3(6.8, 0, 0)], axisColor, true, 0.7));
        dyn.add(makeMarkerDot(new THREE.Vector3(0, 0, 0), 0x38bdf8, 0.1));

        const scale = 0.14;
        const objX = Math.max(-5.8, Math.min(-1.2, uCm * scale));
        const objH = Math.max(0.8, Math.min(2.4, hObjCm * 0.42));

        // Real object at x = objX and Virtual erect image at x = -objX
        const objArrow = buildOpticalArrow(objH, 0x38bdf8, false);
        objArrow.position.set(objX, 0, 0);
        dyn.add(objArrow);

        const imgArrow = buildOpticalArrow(objH, 0x22c55e, true);
        imgArrow.position.set(-objX, 0, 0);
        dyn.add(imgArrow);

        // Law of reflection ray at controllable incidence angle
        const iRad = incAngleDeg * DEG2RAD;
        const hitY = 0;
        const rayLen = 4.5;
        const incStart = new THREE.Vector3(-rayLen * Math.cos(iRad), hitY + rayLen * Math.sin(iRad), 0);
        const hitPt = new THREE.Vector3(0, hitY, 0);
        const refEnd = new THREE.Vector3(-rayLen * Math.cos(iRad), hitY - rayLen * Math.sin(iRad), 0);

        dyn.add(makeRayLine([incStart, hitPt], 0xfacc15));
        dyn.add(makeRayLine([hitPt, refEnd], 0x22c55e));
        this.activeRayPaths.push([incStart, hitPt, refEnd]);

        // Image formation rays from object tip (objX, objH) -> mirror at (0, objH) & (0, 0)
        const objTip = new THREE.Vector3(objX, objH, 0);
        const imgTip = new THREE.Vector3(-objX, objH, 0);
        const mTop = new THREE.Vector3(0, objH, 0);
        const mMid = new THREE.Vector3(0, 0, 0);
        const refFromMid = new THREE.Vector3(objX, -objH, 0);

        // Ray 1: normal incidence reflects straight back
        dyn.add(makeRayLine([objTip, mTop], 0x38bdf8));
        dyn.add(makeRayLine([mTop, imgTip], 0x22c55e, true, 0.7));
        // Ray 2: oblique to pole P -> reflects symmetrically
        dyn.add(makeRayLine([objTip, mMid], 0xf97316));
        dyn.add(makeRayLine([mMid, refFromMid], 0xf97316));
        dyn.add(makeRayLine([mMid, imgTip], 0x22c55e, true, 0.7));
        this.activeRayPaths.push([objTip, mMid, refFromMid]);

        this.host.updateArrowLabel('m-obj', `Object (u = ${uCm.toFixed(0)} cm)`, '#38bdf8', new THREE.Vector3(objX, objH + 0.55, 0));
        this.host.updateArrowLabel('m-img', `Virtual Image (v = +${Math.abs(uCm).toFixed(0)} cm, m = +1)`, '#22c55e', new THREE.Vector3(-objX, objH + 0.55, 0));
        this.host.updateArrowLabel('m-law', `∠i = ∠r = ${incAngleDeg.toFixed(0)}° (Normal)`, '#facc15', new THREE.Vector3(-2.1, 0.55, 0));
      } else if (mode === 1 || mode === 2) {
        // ---- MODE 1: CONCAVE MIRROR (f < 0) | MODE 2: CONVEX MIRROR (f > 0) ----
        const isConcave = mode === 1;
        const fSigned = isConcave ? -fMag : +fMag;
        const sol = solveSphericalMirror(uCm, fSigned, hObjCm);

        dyn.add(buildOpticalBench(16, yBench, ctx.isDark));
        dyn.add(buildOpticalMountPost(2.6, yBench, ctx.isDark));

        const scale = 0.13;
        const fScene = fSigned * scale;
        const rScene = 2 * fScene;
        const uScene = Math.max(-7.2, Math.min(-0.8, uCm * scale));
        const objH = Math.max(0.7, Math.min(2.1, hObjCm * 0.36));

        // Realistic spherical mirror dish centered at Pole P = (0, 0, 0)
        // Concave curves toward -X (sign -1); Convex curves toward +X (sign +1)
        const dishRadius = Math.max(3.6, Math.min(10, Math.abs(rScene) * 1.15));
        const mirrorGeo = createSphericalMirrorGeometry(2.25, dishRadius, isConcave ? -1 : 1, 44);
        const mirrorFrontMat = createMirrorReflectiveMaterial(ctx.isDark);
        mirrorFrontMat.side = isConcave ? THREE.BackSide : THREE.FrontSide;
        const mirrorMesh = new THREE.Mesh(mirrorGeo, mirrorFrontMat);
        dyn.add(mirrorMesh);

        // Backing shell offset slightly along +X so copper/slate back is distinct
        const backMesh = new THREE.Mesh(mirrorGeo.clone(), createMirrorBackingMaterial());
        backMesh.position.x = 0.08;
        dyn.add(backMesh);

        // Rim frame ring
        const rimX = (isConcave ? -1 : 1) * (dishRadius - Math.sqrt(Math.max(0.01, dishRadius * dishRadius - 2.25 * 2.25)));
        const rimRing = new THREE.Mesh(
          new THREE.TorusGeometry(2.26, 0.06, 12, 44),
          createAnodizedMetalMaterial(ctx.isDark, 0x334155)
        );
        rimRing.rotation.y = Math.PI / 2;
        rimRing.position.x = rimX;
        dyn.add(rimRing);

        // Principal Axis & Key Optical Landmarks: Pole P, Focus F, Center of Curvature C
        dyn.add(makeRayLine([new THREE.Vector3(-7.8, 0, 0), new THREE.Vector3(7.2, 0, 0)], axisColor, true, 0.75));
        dyn.add(makeMarkerDot(new THREE.Vector3(0, 0, 0), 0xe2e8f0, 0.11));
        dyn.add(makeMarkerDot(new THREE.Vector3(fScene, 0, 0), 0xf59e0b, 0.13));
        dyn.add(makeMarkerDot(new THREE.Vector3(rScene, 0, 0), 0xec4899, 0.13));

        // Object arrow on sliding mount
        const objArrow = buildOpticalArrow(objH, 0x38bdf8, false);
        objArrow.position.set(uScene, 0, 0);
        dyn.add(objArrow);

        const objTip = new THREE.Vector3(uScene, objH, 0);
        const polePt = new THREE.Vector3(0, 0, 0);
        const focusPt = new THREE.Vector3(fScene, 0, 0);

        // Clamp image for clean 3D rendering while preserving exact mathematical direction
        const vClamped = sol.atInfinity ? -9.5 : Math.max(-7.6, Math.min(6.8, sol.v * scale));
        const hiClamped = sol.atInfinity
          ? -2.2
          : Math.max(-2.8, Math.min(2.8, (sol.imageHeight / Math.max(0.1, hObjCm)) * objH));
        const imgTip = new THREE.Vector3(vClamped, hiClamped, 0);

        if (!sol.atInfinity) {
          const imgArrow = buildOpticalArrow(hiClamped, sol.isReal ? 0x22c55e : 0xa855f7, !sol.isReal);
          imgArrow.position.set(vClamped, 0, 0);
          dyn.add(imgArrow);
        }

        // Compute exact sagitta x on mirror surface at height y
        const mirrorXAt = (y: number) => {
          const r = Math.min(2.15, Math.abs(y));
          const sag = dishRadius - Math.sqrt(Math.max(0.01, dishRadius * dishRadius - r * r));
          return (isConcave ? -1 : 1) * sag;
        };

        // PRINCIPAL RAY 1: Parallel to principal axis -> reflects through (or appears from) Focus F
        const hit1 = new THREE.Vector3(mirrorXAt(objH), objH, 0);
        const dir1 = isConcave
          ? new THREE.Vector3().subVectors(focusPt, hit1).normalize()
          : new THREE.Vector3().subVectors(hit1, focusPt).normalize();
        const ref1End = hit1.clone().addScaledVector(dir1, 7.6);
        dyn.add(makeRayLine([objTip, hit1], 0xfacc15));
        dyn.add(makeRayLine([hit1, ref1End], 0x22c55e));
        this.activeRayPaths.push([objTip, hit1, ref1End]);
        if (!sol.isReal && !sol.atInfinity) {
          dyn.add(makeRayLine([hit1, imgTip], 0xa855f7, true, 0.72));
        } else if (!isConcave) {
          dyn.add(makeRayLine([hit1, focusPt], 0xf59e0b, true, 0.6));
        }

        // PRINCIPAL RAY 2: Aimed at Pole P -> reflects symmetrically across principal axis (∠i = ∠r)
        const dir2 = new THREE.Vector3(uScene, -objH, 0).normalize();
        const ref2End = polePt.clone().addScaledVector(dir2, 7.4);
        dyn.add(makeRayLine([objTip, polePt], 0x38bdf8));
        dyn.add(makeRayLine([polePt, ref2End], 0x38bdf8));
        this.activeRayPaths.push([objTip, polePt, ref2End]);
        if (!sol.isReal && !sol.atInfinity) {
          dyn.add(makeRayLine([polePt, imgTip], 0xa855f7, true, 0.72));
        }

        // PRINCIPAL RAY 3: Through Focus F (or aimed toward virtual Focus) -> reflects parallel to axis
        const slopeToF = (0 - objH) / (fScene - uScene);
        const yHit3 = Math.max(-2.1, Math.min(2.1, objH + slopeToF * (0 - uScene)));
        if (Math.abs(fScene - uScene) > 0.35 && Math.abs(yHit3) <= 2.15) {
          const hit3 = new THREE.Vector3(mirrorXAt(yHit3), yHit3, 0);
          const ref3End = new THREE.Vector3(-7.6, yHit3, 0);
          dyn.add(makeRayLine([objTip, hit3], 0xf97316));
          dyn.add(makeRayLine([hit3, ref3End], 0xf97316));
          this.activeRayPaths.push([objTip, hit3, ref3End]);
          if (!sol.isReal && !sol.atInfinity) {
            dyn.add(makeRayLine([hit3, imgTip], 0xa855f7, true, 0.65));
          }
        }

        this.host.updateArrowLabel('m-pole', 'P (Pole)', '#e2e8f0', new THREE.Vector3(0.25, -0.55, 0));
        this.host.updateArrowLabel('m-focus', `F (f = ${fSigned > 0 ? '+' : ''}${fSigned.toFixed(0)} cm)`, '#f59e0b', new THREE.Vector3(fScene, -0.6, 0));
        this.host.updateArrowLabel('m-center', `C (R = ${sol.R > 0 ? '+' : ''}${sol.R.toFixed(0)} cm)`, '#ec4899', new THREE.Vector3(rScene, -0.6, 0));
        this.host.updateArrowLabel('m-obj', `Object (u = ${uCm.toFixed(0)} cm)`, '#38bdf8', new THREE.Vector3(uScene, objH + 0.55, 0));
        this.host.updateArrowLabel(
          'm-img',
          sol.atInfinity
            ? 'Image at ∞ (Parallel Rays)'
            : `${sol.isReal ? 'Real' : 'Virtual'} Image (v = ${sol.v.toFixed(1)} cm, m = ${sol.magnification.toFixed(2)})`,
          sol.isReal ? '#22c55e' : '#a855f7',
          new THREE.Vector3(vClamped, hiClamped + (hiClamped >= 0 ? 0.55 : -0.65), 0)
        );
      } else {
        // ---- MODE 3: INCLINED DUAL PLANE MIRRORS (Multiple Reflections) ----
        const inc = solveInclinedMirrors(thetaDeg, 3.0, true);
        const thetaRad = thetaDeg * DEG2RAD;
        const mirrorLen = 4.8;
        const mirrorH = 2.6;

        // Circular laboratory turntable base
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(5.2, 5.4, 0.25, 48),
          createAnodizedMetalMaterial(ctx.isDark, 0x1e293b)
        );
        base.position.set(0, -1.45, 0);
        dyn.add(base);

        // Circle of images (radius = 3.0) on horizontal XZ plane
        const circlePts: THREE.Vector3[] = [];
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          circlePts.push(new THREE.Vector3(3.0 * Math.cos(a), -1.28, -3.0 * Math.sin(a)));
        }
        dyn.add(makeRayLine(circlePts, 0x38bdf8, true, 0.55));

        const mirrorFrontMat = createMirrorReflectiveMaterial(ctx.isDark);
        mirrorFrontMat.side = THREE.DoubleSide;
        const mirrorBackMat = createMirrorBackingMaterial();

        // Mirror 1 along +X (angle 0)
        const m1 = new THREE.Group();
        const m1Glass = new THREE.Mesh(new THREE.BoxGeometry(mirrorLen, mirrorH, 0.08), mirrorFrontMat);
        m1Glass.position.set(mirrorLen / 2, 0, 0);
        m1.add(m1Glass);
        const m1Frame = new THREE.Mesh(new THREE.BoxGeometry(mirrorLen + 0.1, mirrorH + 0.12, 0.12), mirrorBackMat);
        m1Frame.position.set(mirrorLen / 2, 0, 0.06);
        m1.add(m1Frame);
        dyn.add(m1);

        // Mirror 2 at angle +thetaDeg in XZ plane (around Y)
        const m2 = new THREE.Group();
        m2.rotation.y = thetaRad;
        const m2Glass = new THREE.Mesh(new THREE.BoxGeometry(mirrorLen, mirrorH, 0.08), mirrorFrontMat);
        m2Glass.position.set(mirrorLen / 2, 0, 0);
        m2.add(m2Glass);
        const m2Frame = new THREE.Mesh(new THREE.BoxGeometry(mirrorLen + 0.1, mirrorH + 0.12, 0.12), mirrorBackMat);
        m2Frame.position.set(mirrorLen / 2, 0, -0.06);
        m2.add(m2Frame);
        dyn.add(m2);

        // Brass hinge pin at origin seated flush on turntable base (-1.325)
        const hinge = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, mirrorH + 0.2, 18),
          createMachinedBrassMaterial()
        );
        hinge.position.y = -0.025;
        dyn.add(hinge);

        // Real luminous object on bisector at angle theta/2 seated flush on base (-1.325)
        const halfRad = thetaRad / 2;
        const objPos = new THREE.Vector3(3.0 * Math.cos(halfRad), -1.325, -3.0 * Math.sin(halfRad));
        const objBeacon = buildOpticalArrow(1.6, 0x38bdf8, false);
        objBeacon.position.copy(objPos);
        dyn.add(objBeacon);

        // Generated virtual images on the image circle
        inc.images.forEach((im, idx) => {
          const imPos = new THREE.Vector3(im.x, -1.325, -im.y);
          const imArrow = buildOpticalArrow(1.5, idx < 2 ? 0x22c55e : 0xa855f7, true);
          imArrow.position.copy(imPos);
          dyn.add(imArrow);

          // Sample ray path from object to first two primary reflections
          if (idx < 2) {
            const midMirrorPt =
              idx === 0
                ? new THREE.Vector3(objPos.x, -0.3, 0)
                : new THREE.Vector3(
                    2.6 * Math.cos(thetaRad),
                    -0.3,
                    -2.6 * Math.sin(thetaRad)
                  );
            const objTop = new THREE.Vector3(objPos.x, -0.3, objPos.z);
            const imTop = new THREE.Vector3(imPos.x, -0.3, imPos.z);
            dyn.add(makeRayLine([objTop, midMirrorPt], 0xfacc15));
            dyn.add(makeRayLine([midMirrorPt, imTop], 0x22c55e, true, 0.6));
            this.activeRayPaths.push([objTop, midMirrorPt]);
          }
        });

        this.host.updateArrowLabel('m-inc-obj', `Object (θ = ${thetaDeg.toFixed(0)}°)`, '#38bdf8', new THREE.Vector3(objPos.x, 0.85, objPos.z));
        this.host.updateArrowLabel(
          'm-inc-cnt',
          `n = ${inc.imageCount} Virtual Images (360°/θ = ${inc.ratio360OverTheta.toFixed(1)})`,
          '#22c55e',
          new THREE.Vector3(0, 1.85, 0)
        );
      }
    }

    this.animatePhotons(ctx.simTime, ctx.showTrajectory, 0xfef08a);
  }

  // ==========================================================================
  // 2. REFRACTION, GLASS SLAB, PRISM, TIR & OPTICAL MEDIA ('ray-optics-refraction-tir')
  // ==========================================================================
  public setupRefractionLab(ctx: SimRenderContext) {
    this.cleanup();
    this.ensureGroups();
    this.updateRefractionLab(ctx);
  }

  public updateRefractionLab(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.refractionMode ?? 0); // 0=Slab, 1=Prism+Dispersion, 2=TIR, 3=Optical Fibre, 4=Apparent Depth, 5=Spherical Surface, 6=Multi-Medium
    const iDeg = p.incidentAngle ?? 42;
    const n1 = p.n1 ?? 1.0;
    const n2 = p.n2 ?? 1.52;
    const thickness = p.slabThickness ?? 3.6;
    const apexA = p.prismAngle ?? 60;

    const key = `r:${mode}|i:${iDeg}|n1:${n1}|n2:${n2}|t:${thickness}|A:${apexA}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      const { dyn } = this.ensureGroups();
      this.clearGroup(dyn);
      this.clearLabels();
      this.activeRayPaths = [];

      const normalColor = 0x94a3b8;
      const yBase = -2.3;

      if (mode === 0) {
        // ---- MODE 0: RECTANGULAR GLASS SLAB & LATERAL DISPLACEMENT ----
        const slab = solveGlassSlab(iDeg, n1, n2, thickness);

        // Laboratory granite optical table seated flush beneath glass slab (bottom at y = -2.3)
        const table = new THREE.Mesh(
          new THREE.BoxGeometry(13.5, 0.3, 5.2),
          createAnodizedMetalMaterial(ctx.isDark, 0x0f172a)
        );
        table.position.set(0, yBase - 0.15, 0);
        dyn.add(table);

        const pIn = new THREE.Vector3(slab.incidentStart.x, slab.incidentStart.y, 0);
        const pEntry = new THREE.Vector3(slab.entryPoint.x, slab.entryPoint.y, 0);
        const pExit = new THREE.Vector3(slab.exitPoint.x, slab.exitPoint.y, 0);
        const pEm = new THREE.Vector3(slab.emergentEnd.x, slab.emergentEnd.y, 0);
        const pUndef = new THREE.Vector3(slab.undeflectedEnd.x, slab.undeflectedEnd.y, 0);
        const slabLightDir = new THREE.Vector3().subVectors(pEntry, pIn).add(new THREE.Vector3(0, 0, 0.28)).normalize();

        // Realistic transparent optical glass slab with Cauchy chromatic dispersion & internal caustics
        const slabGeo = new THREE.BoxGeometry(thickness, 4.6, 2.2);
        const slabMesh = new THREE.Mesh(
          slabGeo,
          createOpticalGlassMaterial(0x67e8f9, n2, 0.32, {
            dispersion: Math.min(1.3, 0.55 + (n2 - 1.0) * 0.85),
            causticIntensity: 0.98,
            lightDir: slabLightDir,
            isDark: ctx.isDark,
          })
        );
        slabMesh.position.set(0, 0.0, 0);
        dyn.add(slabMesh);

        // Projected glass refraction caustic cusp & chromatic fringe on the granite optical table
        const tableW = 13.0;
        const focusU = Math.max(0.18, Math.min(0.84, (pExit.x + 1.15) / tableW + 0.5));
        dyn.add(
          makeCausticsPlane(tableW, 4.8, yBase + 0.022, {
            mode: 0,
            ior: n2,
            dispersion: Math.min(1.25, 0.5 + (n2 - 1.0) * 0.9),
            intensity: 0.88,
            disperseDir: new THREE.Vector2(1.0, 0.14),
            focusUv: new THREE.Vector2(focusU, 0.5),
            tintHex: 0x67e8f9,
          })
        );

        // Crisp bevel edge wireframe for optical clarity
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(slabGeo),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
        );
        dyn.add(edges);

        // Normals at entry and exit faces
        dyn.add(makeRayLine([new THREE.Vector3(pEntry.x - 1.6, pEntry.y, 0), new THREE.Vector3(pEntry.x + 1.6, pEntry.y, 0)], normalColor, true, 0.8));
        dyn.add(makeRayLine([new THREE.Vector3(pExit.x - 1.6, pExit.y, 0), new THREE.Vector3(pExit.x + 1.6, pExit.y, 0)], normalColor, true, 0.8));

        // Incident, Refracted inside slab, Emergent parallel ray & Undeflected dashed reference
        dyn.add(makeRayLine([pIn, pEntry], 0xfacc15));
        dyn.add(makeRayLine([pEntry, pExit], 0x38bdf8));
        dyn.add(makeRayLine([pExit, pEm], 0x22c55e));
        dyn.add(makeRayLine([pEntry, pUndef], 0x94a3b8, true, 0.65));
        this.activeRayPaths.push([pIn, pEntry, pExit, pEm]);

        // Perpendicular lateral shift double-marker bar between emergent & undeflected rays
        const iRad = iDeg * DEG2RAD;
        const perpDir = new THREE.Vector3(Math.sin(iRad), Math.cos(iRad), 0);
        const shiftEnd = pExit.clone().addScaledVector(perpDir, slab.lateralShift);
        dyn.add(makeRayLine([pExit, shiftEnd], 0xf43f5e));
        dyn.add(makeMarkerDot(pExit, 0x22c55e, 0.09));
        dyn.add(makeMarkerDot(shiftEnd, 0xf43f5e, 0.09));

        this.host.updateArrowLabel('r-inc', `Incident (i = ${slab.angleIDeg.toFixed(1)}°, n₁ = ${n1.toFixed(2)})`, '#facc15', pIn.clone().add(new THREE.Vector3(0.4, 0.45, 0)));
        this.host.updateArrowLabel('r-ref', `Refracted (r = ${slab.angleRDeg.toFixed(1)}°, n₂ = ${n2.toFixed(2)})`, '#38bdf8', new THREE.Vector3(0, (pEntry.y + pExit.y) / 2 + 0.55, 0));
        this.host.updateArrowLabel('r-shift', `Lateral Shift d = ${slab.lateralShift.toFixed(2)} cm (e = ${slab.emergentAngleDeg.toFixed(1)}°)`, '#f43f5e', pEm.clone().add(new THREE.Vector3(-0.3, 0.55, 0)));
      } else if (mode === 1) {
        // ---- MODE 1: TRIANGULAR PRISM & CAUCHY DISPERSION ----
        const mainTrace = solvePrism(iDeg, apexA, n2, n1, 4.4);

        // Accurate extruded triangular prism geometry
        const shape = new THREE.Shape();
        shape.moveTo(mainTrace.apex.x, mainTrace.apex.y);
        shape.lineTo(mainTrace.baseLeft.x, mainTrace.baseLeft.y);
        shape.lineTo(mainTrace.baseRight.x, mainTrace.baseRight.y);
        shape.closePath();

        const prismGeo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
        prismGeo.translate(0, 0, -1.1);
        const pIn = new THREE.Vector3(mainTrace.incidentStart.x, mainTrace.incidentStart.y, 0);
        const pEntry = new THREE.Vector3(mainTrace.entryPoint.x, mainTrace.entryPoint.y, 0);
        const prismLightDir = new THREE.Vector3().subVectors(pEntry, pIn).add(new THREE.Vector3(0, 0, 0.25)).normalize();
        const prismDispersion = Math.min(1.45, 0.92 + Math.max(0, n2 - 1.25) * 1.15);

        const prismMesh = new THREE.Mesh(
          prismGeo,
          createOpticalGlassMaterial(0xbae6fd, n2, 0.30, {
            dispersion: prismDispersion,
            causticIntensity: 1.12,
            lightDir: prismLightDir,
            isDark: ctx.isDark,
          })
        );
        dyn.add(prismMesh);
        dyn.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(prismGeo),
            new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 })
          )
        );

        // Pedestal plate beneath prism base
        const ped = new THREE.Mesh(
          new THREE.CylinderGeometry(3.2, 3.5, 0.25, 36),
          createAnodizedMetalMaterial(ctx.isDark, 0x1e293b)
        );
        ped.position.set(0, mainTrace.baseLeft.y - 0.13, 0);
        dyn.add(ped);

        // Projected prismatic chromatic dispersion caustic fan sweeping across the optical surface
        const fanW = 10.6;
        const fanD = 4.8;
        const fanCenterX = 1.6;
        const exitU = Math.max(0.15, Math.min(0.65, (mainTrace.exitPoint.x - fanCenterX) / fanW + 0.5));
        dyn.add(
          makeCausticsPlane(
            fanW,
            fanD,
            mainTrace.baseLeft.y + 0.022,
            {
              mode: 1,
              ior: n2,
              dispersion: prismDispersion,
              intensity: mainTrace.isTIRAtSecondFace ? 0.45 : 1.05,
              disperseDir: new THREE.Vector2(1.0, 0.0),
              focusUv: new THREE.Vector2(exitU, 0.5),
              tintHex: 0xbae6fd,
            },
            fanCenterX,
            0
          )
        );

        // Incident white/yellow beam
        dyn.add(makeRayLine([pIn, pEntry], 0xfef9c3));

        // Normal at entry face
        const halfA = (apexA * DEG2RAD) / 2;
        const nL = new THREE.Vector3(-Math.cos(halfA), Math.sin(halfA), 0);
        dyn.add(makeRayLine([pEntry.clone().addScaledVector(nL, -1.3), pEntry.clone().addScaledVector(nL, 1.3)], normalColor, true, 0.7));

        // 7-color spectral dispersion fan using Cauchy n(λ)
        const wavelengths = [680, 620, 589, 540, 490, 450, 415];
        wavelengths.forEach((wl, idx) => {
          const nWl = cauchyRefractiveIndex(n2, wl, 16000);
          const tr = solvePrism(iDeg, apexA, nWl, n1, 4.4);
          const col = wavelengthToRgb(wl);
          const zOff = (idx - 3) * 0.04;
          const ePt = new THREE.Vector3(tr.entryPoint.x, tr.entryPoint.y, zOff);
          const xPt = new THREE.Vector3(tr.exitPoint.x, tr.exitPoint.y, zOff);
          const emPt = new THREE.Vector3(tr.emergentEnd.x, tr.emergentEnd.y, zOff);

          dyn.add(makeRayLine([ePt, xPt], col.hex));
          dyn.add(makeRayLine([xPt, emPt], col.hex));
          if (idx === 2) {
            this.activeRayPaths.push([pIn, ePt, xPt, emPt]);
          }
        });

        this.host.updateArrowLabel('r-prism-a', `Prism Apex A = ${apexA.toFixed(0)}° (n = ${n2.toFixed(2)})`, '#38bdf8', new THREE.Vector3(0, mainTrace.apex.y + 0.55, 0));
        this.host.updateArrowLabel(
          'r-prism-d',
          mainTrace.isTIRAtSecondFace
            ? `TIR at 2nd Face (r₂ = ${mainTrace.r2Deg.toFixed(1)}° > i_c = ${mainTrace.criticalAngleDeg.toFixed(1)}°)`
            : `δ = ${mainTrace.deviationDeg.toFixed(1)}° | δ_min = ${mainTrace.minDeviationDeg.toFixed(1)}° (e = ${mainTrace.emergentDeg.toFixed(1)}°)`,
          mainTrace.isTIRAtSecondFace ? '#f43f5e' : '#22c55e',
          new THREE.Vector3(mainTrace.emergentEnd.x - 0.5, mainTrace.emergentEnd.y + 0.65, 0)
        );
      } else if (mode === 2) {
        // ---- MODE 2: TOTAL INTERNAL REFLECTION & CRITICAL ANGLE ----
        const nDenser = Math.max(n2, 1.2);
        const nRarer = Math.min(n1, nDenser - 0.05);
        const iRad = iDeg * DEG2RAD;
        // Ray originates inside denser bottom medium going UP toward y = 0 interface
        const incDir = { x: Math.sin(iRad), y: Math.cos(iRad) };
        const snell = refract2D(incDir, { x: 0, y: -1 }, nDenser, nRarer);

        // Lower denser optical block (glass/water) y in [-3.4, 0] with dispersive refraction shader
        const blockGeo = new THREE.BoxGeometry(11.5, 3.4, 3.2);
        const blockMesh = new THREE.Mesh(
          blockGeo,
          createOpticalGlassMaterial(0x38bdf8, nDenser, 0.34, {
            dispersion: Math.min(1.2, 0.55 + (nDenser - 1.0) * 0.75),
            causticIntensity: snell.isTIR ? 1.15 : 0.92,
            lightDir: new THREE.Vector3(incDir.x, incDir.y, 0.26).normalize(),
            isDark: ctx.isDark,
          })
        );
        blockMesh.position.set(0, -1.7, 0);
        dyn.add(blockMesh);

        // Shimmering pool/block refraction caustics projected onto the denser medium floor
        dyn.add(
          makeCausticsPlane(11.2, 3.0, -3.37, {
            mode: 2,
            ior: nDenser,
            dispersion: Math.min(1.15, 0.5 + (nDenser - 1.0) * 0.75),
            intensity: snell.isTIR ? 0.95 : 0.72,
            disperseDir: new THREE.Vector2(Math.max(0.25, incDir.x), 0.15),
            tintHex: snell.isTIR ? 0xfb7185 : 0x38bdf8,
          })
        );

        dyn.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(blockGeo),
            new THREE.LineBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.6 })
          )
        );
        // Shift edges to match blockMesh position
        dyn.children[dyn.children.length - 1].position.set(0, -1.7, 0);

        // Normal line at x = 0
        dyn.add(makeRayLine([new THREE.Vector3(0, -3.2, 0), new THREE.Vector3(0, 3.2, 0)], normalColor, true, 0.85));

        // Critical angle cone guide line inside denser medium
        if (snell.criticalAngleDeg !== null) {
          const icRad = snell.criticalAngleDeg * DEG2RAD;
          dyn.add(
            makeRayLine(
              [new THREE.Vector3(-3.3 * Math.sin(icRad), -3.3 * Math.cos(icRad), 0), new THREE.Vector3(0, 0, 0)],
              0xf97316,
              true,
              0.75
            )
          );
        }

        const pStart = new THREE.Vector3(-3.4 * incDir.x, -3.4 * incDir.y, 0);
        const pHit = new THREE.Vector3(0, 0, 0);
        const pRefl = new THREE.Vector3(3.4 * snell.reflectedDir.x, 3.4 * snell.reflectedDir.y, 0);

        // Underwater laser emitter housing
        const laser = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.22, 0.75, 16),
          createAnodizedMetalMaterial(ctx.isDark, 0x334155)
        );
        laser.position.copy(pStart);
        laser.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(incDir.x, incDir.y, 0).normalize());
        dyn.add(laser);

        dyn.add(makeRayLine([pStart, pHit], 0xfacc15));

        if (snell.isTIR) {
          // 100% Total Internal Reflection back into denser medium!
          dyn.add(makeRayLine([pHit, pRefl], 0xf43f5e));
          this.activeRayPaths.push([pStart, pHit, pRefl]);
          this.host.updateArrowLabel(
            'r-tir-status',
            `TOTAL INTERNAL REFLECTION! (i = ${iDeg.toFixed(1)}° > i_c = ${(snell.criticalAngleDeg ?? 0).toFixed(1)}°)`,
            '#f43f5e',
            new THREE.Vector3(0, 1.5, 0)
          );
        } else if (snell.refractedDir) {
          const pRefr = new THREE.Vector3(3.8 * snell.refractedDir.x, 3.8 * snell.refractedDir.y, 0);
          dyn.add(makeRayLine([pHit, pRefr], 0x22c55e));
          // Weak Fresnel partial reflection
          dyn.add(makeRayLine([pHit, pRefl], 0xf43f5e, true, 0.42));
          this.activeRayPaths.push([pStart, pHit, pRefr]);
          this.host.updateArrowLabel(
            'r-tir-status',
            `Refracted (r = ${snell.angleRDeg.toFixed(1)}° | Critical i_c = ${(snell.criticalAngleDeg ?? 0).toFixed(1)}°)`,
            '#22c55e',
            pRefr.clone().add(new THREE.Vector3(0, 0.4, 0))
          );
        }
        this.host.updateArrowLabel('r-tir-med', `Denser Medium (n₁ = ${nDenser.toFixed(2)}) -> Rarer (n₂ = ${nRarer.toFixed(2)})`, '#38bdf8', new THREE.Vector3(-3.2, -2.9, 0));
      } else if (mode === 3) {
        // ---- MODE 3: STEP-INDEX OPTICAL FIBRE (CORE + CLADDING, REPEATED TIR) ----
        const nCore = Math.max(1.38, n2);
        const nClad = Math.max(1.05, Math.min(nCore - 0.06, n1 > 1.05 ? n1 : nCore - 0.14));
        const fibreLen = 10.6;
        const coreR = 0.68;
        const cladR = 1.18;
        const fib = solveOpticalFibre(iDeg, nCore, nClad, coreR, fibreLen);

        // Shift fibre horizontally to center at x = 0: xOffset = -fibreLen / 2
        const xOff = -fibreLen / 2;

        // Inner high-index glass core cylinder
        const coreGeo = new THREE.CylinderGeometry(coreR, coreR, fibreLen, 32, 1, true);
        coreGeo.rotateZ(Math.PI / 2);
        const coreMesh = new THREE.Mesh(
          coreGeo,
          createOpticalGlassMaterial(0x38bdf8, nCore, 0.25, {
            dispersion: 0.72,
            causticIntensity: 0.95,
            lightDir: new THREE.Vector3(1.0, 0.22, 0.28).normalize(),
            isDark: ctx.isDark,
          })
        );
        dyn.add(coreMesh);

        // Outer lower-index cladding sleeve
        const cladGeo = new THREE.CylinderGeometry(cladR, cladR, fibreLen, 32, 1, true);
        cladGeo.rotateZ(Math.PI / 2);
        const cladMesh = new THREE.Mesh(
          cladGeo,
          createOpticalGlassMaterial(0x818cf8, nClad, 0.16, {
            dispersion: 0.35,
            causticIntensity: 0.45,
            lightDir: new THREE.Vector3(1.0, 0.22, 0.28).normalize(),
            isDark: ctx.isDark,
          })
        );
        dyn.add(cladMesh);

        // Machined brass ferrules at input & output ends + grounded V-groove stands
        const ferruleGeo = new THREE.TorusGeometry(cladR + 0.03, 0.08, 12, 32);
        const ferruleMat = createMachinedBrassMaterial();
        const fibBenchY = -2.6;
        dyn.add(buildOpticalBench(13.2, fibBenchY, ctx.isDark));
        for (const endX of [xOff, xOff + fibreLen]) {
          const fRing = new THREE.Mesh(ferruleGeo, ferruleMat);
          fRing.rotation.y = Math.PI / 2;
          fRing.position.x = endX;
          dyn.add(fRing);
          const fPost = buildOpticalMountPost(Math.abs(fibBenchY) - cladR, fibBenchY, ctx.isDark);
          fPost.position.x = endX;
          dyn.add(fPost);
        }

        // Acceptance cone guide at entry face
        const accRad = fib.acceptanceAngleDeg * DEG2RAD;
        const coneH = 2.0;
        const coneR = coneH * Math.tan(Math.min(1.2, accRad));
        const accCone = new THREE.Mesh(
          new THREE.ConeGeometry(coneR, coneH, 28, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
        );
        accCone.rotation.z = -Math.PI / 2;
        accCone.position.set(xOff - coneH / 2, 0, 0);
        dyn.add(accCone);

        // Exact zig-zag TIR ray path
        const ray3D = fib.rayPoints.map((pt) => new THREE.Vector3(pt.x + xOff, pt.y, 0));
        dyn.add(makeRayLine(ray3D, fib.isGuidedByTIR ? 0x22c55e : 0xf43f5e));
        this.activeRayPaths.push(ray3D);

        this.host.updateArrowLabel(
          'r-fib-top',
          fib.isGuidedByTIR
            ? `Guided TIR (${fib.bounceCount} bounces) | NA = ${fib.numericalAperture.toFixed(2)} | θ_a = ${fib.acceptanceAngleDeg.toFixed(1)}°`
            : `Cladding Loss! Launch ${iDeg.toFixed(0)}° > Acceptance θ_a = ${fib.acceptanceAngleDeg.toFixed(1)}°`,
          fib.isGuidedByTIR ? '#22c55e' : '#f43f5e',
          new THREE.Vector3(0, 1.9, 0)
        );
        this.host.updateArrowLabel('r-fib-core', `Core n₁ = ${nCore.toFixed(2)} | Cladding n₂ = ${nClad.toFixed(2)}`, '#38bdf8', new THREE.Vector3(0, -1.75, 0));
      } else if (mode === 4) {
        // ---- MODE 4: APPARENT DEPTH VS REAL DEPTH ----
        const realD = Math.max(1.5, Math.min(4.8, thickness));
        const app = solveApparentDepth(realD, n2, n1, Math.min(34, Math.max(10, iDeg * 0.55)));

        // Water/glass tank: surface at y = 0, bottom at y = -realD
        const tankGeo = new THREE.BoxGeometry(8.5, realD, 3.6);
        const tankMesh = new THREE.Mesh(
          tankGeo,
          createOpticalGlassMaterial(0x0ea5e9, n2, 0.28, {
            dispersion: 0.62,
            causticIntensity: 1.05,
            lightDir: new THREE.Vector3(0.24, -0.94, 0.22).normalize(),
            isDark: ctx.isDark,
          })
        );
        tankMesh.position.set(0, -realD / 2, 0);
        dyn.add(tankMesh);

        // Animated underwater refraction caustics web on tank bottom
        dyn.add(
          makeCausticsPlane(8.3, 3.4, -realD + 0.025, {
            mode: 2,
            ior: n2,
            dispersion: 0.72,
            intensity: 0.92,
            disperseDir: new THREE.Vector2(0.85, 0.52),
            tintHex: 0x38bdf8,
          })
        );

        const tankEdges = new THREE.LineSegments(
          new THREE.EdgesGeometry(tankGeo),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
        );
        tankEdges.position.set(0, -realD / 2, 0);
        dyn.add(tankEdges);

        // Real coin at bottom (0, -realD, 0) & Apparent virtual coin at (0, -apparentDepth, 0)
        const realCoin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24),
          createMachinedBrassMaterial()
        );
        realCoin.position.set(0, -realD + 0.06, 0);
        dyn.add(realCoin);

        const virtualCoin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24),
          new THREE.MeshStandardMaterial({
            color: 0xa855f7,
            emissive: 0xa855f7,
            emissiveIntensity: 0.5,
            transparent: true,
            opacity: 0.52,
          })
        );
        virtualCoin.position.set(0, -app.apparentDepth + 0.06, 0);
        dyn.add(virtualCoin);

        // Two symmetric rays from real coin -> water surface -> refracted to observer eye
        const rIn = app.angleInMediumDeg * DEG2RAD;
        const rOut = app.angleInAirDeg * DEG2RAD;
        const xSurf = realD * Math.tan(rIn);
        for (const s of [-1, 1]) {
          const pBot = new THREE.Vector3(0, -realD, 0);
          const pSurf = new THREE.Vector3(s * xSurf, 0, 0);
          const pAir = new THREE.Vector3(s * (xSurf + 2.8 * Math.sin(rOut)), 2.8 * Math.cos(rOut), 0);
          const pVirt = new THREE.Vector3(0, -app.apparentDepth, 0);
          dyn.add(makeRayLine([pBot, pSurf], 0xfacc15));
          dyn.add(makeRayLine([pSurf, pAir], 0x22c55e));
          dyn.add(makeRayLine([pSurf, pVirt], 0xa855f7, true, 0.72));
          this.activeRayPaths.push([pBot, pSurf, pAir]);
        }

        this.host.updateArrowLabel('r-dep-real', `Real Depth d = ${realD.toFixed(2)} m`, '#facc15', new THREE.Vector3(-2.6, -realD, 0));
        this.host.updateArrowLabel('r-dep-app', `Apparent Depth d' = d/n = ${app.apparentDepth.toFixed(2)} m (Shift Δd = ${app.normalShift.toFixed(2)} m)`, '#a855f7', new THREE.Vector3(2.8, -app.apparentDepth, 0));
      } else if (mode === 5) {
        // ---- MODE 5: REFRACTION AT A SINGLE SPHERICAL SURFACE ----
        const Rcm = Math.max(8, Math.min(35, thickness * 5));
        const uCm = -Math.max(10, Math.min(60, iDeg * 0.75 + 8));
        const sol = solveSphericalRefraction(uCm, n1, n2, Rcm);
        const scale = 0.12;
        const rScene = Rcm * scale;
        const uScene = Math.max(-6.8, uCm * scale);
        const vScene = sol.atInfinity ? 7.2 : Math.max(-6.8, Math.min(7.2, sol.v * scale));

        // Hemispherical glass cylinder (Medium 2 for x >= 0)
        const domeGeo = new THREE.SphereGeometry(rScene, 36, 24, Math.PI / 2, Math.PI);
        const dome = new THREE.Mesh(
          domeGeo,
          createOpticalGlassMaterial(0x67e8f9, n2, 0.30, {
            dispersion: 0.82,
            causticIntensity: 0.95,
            lightDir: new THREE.Vector3(0.95, -0.18, 0.24).normalize(),
            isDark: ctx.isDark,
          })
        );
        dome.position.set(rScene, 0, 0);
        dyn.add(dome);

        const bodyGeo = new THREE.CylinderGeometry(rScene, rScene, 6.2, 32);
        bodyGeo.rotateZ(Math.PI / 2);
        const body = new THREE.Mesh(
          bodyGeo,
          createOpticalGlassMaterial(0x38bdf8, n2, 0.22, {
            dispersion: 0.62,
            causticIntensity: 0.78,
            lightDir: new THREE.Vector3(0.95, -0.18, 0.24).normalize(),
            isDark: ctx.isDark,
          })
        );
        body.position.set(rScene + 3.1, 0, 0);
        dyn.add(body);

        // Principal axis + Pole P + Center C
        dyn.add(makeRayLine([new THREE.Vector3(-7.4, 0, 0), new THREE.Vector3(7.8, 0, 0)], normalColor, true, 0.75));
        dyn.add(makeMarkerDot(new THREE.Vector3(0, 0, 0), 0xe2e8f0, 0.1));
        dyn.add(makeMarkerDot(new THREE.Vector3(rScene, 0, 0), 0xec4899, 0.12));
        dyn.add(makeMarkerDot(new THREE.Vector3(uScene, 0, 0), 0x38bdf8, 0.15));
        if (!sol.atInfinity) {
          dyn.add(makeMarkerDot(new THREE.Vector3(vScene, 0, 0), sol.v > 0 ? 0x22c55e : 0xa855f7, 0.15));
        }

        // Upper & lower paraxial rays from point object O -> spherical surface -> image I
        for (const s of [-1, 1]) {
          const hitY = s * Math.min(1.5, rScene * 0.65);
          const sag = rScene - Math.sqrt(Math.max(0.01, rScene * rScene - hitY * hitY));
          const pObj = new THREE.Vector3(uScene, 0, 0);
          const pHit = new THREE.Vector3(sag, hitY, 0);
          dyn.add(makeRayLine([pObj, pHit], 0xfacc15));

          // Radial normal from C = (rScene, 0) through pHit
          const cPt = new THREE.Vector3(rScene, 0, 0);
          const nDir = new THREE.Vector3().subVectors(pHit, cPt).normalize();
          dyn.add(makeRayLine([cPt, pHit.clone().addScaledVector(nDir, 1.1)], normalColor, true, 0.45));

          if (sol.atInfinity) {
            const pEnd = new THREE.Vector3(7.6, hitY, 0);
            dyn.add(makeRayLine([pHit, pEnd], 0x22c55e));
            this.activeRayPaths.push([pObj, pHit, pEnd]);
          } else if (sol.v > 0) {
            const pImg = new THREE.Vector3(vScene, 0, 0);
            dyn.add(makeRayLine([pHit, pImg], 0x22c55e));
            this.activeRayPaths.push([pObj, pHit, pImg]);
          } else {
            const pVirt = new THREE.Vector3(vScene, 0, 0);
            const rDir = new THREE.Vector3().subVectors(pHit, pVirt).normalize();
            const pEnd = pHit.clone().addScaledVector(rDir, 5.5);
            dyn.add(makeRayLine([pHit, pEnd], 0x22c55e));
            dyn.add(makeRayLine([pHit, pVirt], 0xa855f7, true, 0.7));
            this.activeRayPaths.push([pObj, pHit, pEnd]);
          }
        }

        this.host.updateArrowLabel('r-sph-o', `Object O (u = ${uCm.toFixed(0)} cm, n₁ = ${n1.toFixed(2)})`, '#38bdf8', new THREE.Vector3(uScene, 0.65, 0));
        this.host.updateArrowLabel('r-sph-c', `C (R = +${Rcm.toFixed(0)} cm, n₂ = ${n2.toFixed(2)})`, '#ec4899', new THREE.Vector3(rScene, -0.65, 0));
        this.host.updateArrowLabel(
          'r-sph-i',
          sol.atInfinity ? 'Image at ∞' : `Image I (v = ${sol.v.toFixed(1)} cm) — ${sol.nature}`,
          sol.v > 0 ? '#22c55e' : '#a855f7',
          new THREE.Vector3(vScene, 0.75, 0)
        );
      } else {
        // ---- MODE 6: MULTI-MEDIUM STACKED LAYERS (Air -> Water -> Glass -> Air) ----
        const n3 = Math.max(1.15, Math.min(2.2, n2 + 0.25));
        const mm = solveMultiMedium(iDeg, n1, n2, n3);

        // Two stacked horizontal media slabs: Water/Medium 2 (y in [0, 2.0]), Glass/Medium 3 (y in [-2.0, 0])
        const mmLightDir = new THREE.Vector3(Math.sin(mm.theta1Deg * DEG2RAD), -Math.cos(mm.theta1Deg * DEG2RAD), 0.24).normalize();
        const m2Geo = new THREE.BoxGeometry(10.8, 2.0, 2.6);
        const m2Mesh = new THREE.Mesh(
          m2Geo,
          createOpticalGlassMaterial(0x38bdf8, n2, 0.26, {
            dispersion: 0.58,
            causticIntensity: 0.86,
            lightDir: mmLightDir,
            isDark: ctx.isDark,
          })
        );
        m2Mesh.position.set(0, 1.0, 0);
        dyn.add(m2Mesh);

        const m3Geo = new THREE.BoxGeometry(10.8, 2.0, 2.6);
        const m3Mesh = new THREE.Mesh(
          m3Geo,
          createOpticalGlassMaterial(0x818cf8, n3, 0.34, {
            dispersion: 0.98,
            causticIntensity: 1.02,
            lightDir: mmLightDir,
            isDark: ctx.isDark,
          })
        );
        m3Mesh.position.set(0, -1.0, 0);
        dyn.add(m3Mesh);

        // Optical table base seated flush beneath lower slab (y = -2.0)
        const mmBase = new THREE.Mesh(
          new THREE.BoxGeometry(12.2, 0.28, 3.6),
          createAnodizedMetalMaterial(ctx.isDark, 0x0f172a)
        );
        mmBase.position.set(0, -2.14, 0);
        dyn.add(mmBase);

        const t1 = mm.theta1Deg * DEG2RAD;
        const t2 = mm.theta2Deg * DEG2RAD;
        const t3 = mm.theta3Deg * DEG2RAD;

        const p1 = new THREE.Vector3(-1.8 - 2.6 * Math.sin(t1), 2.0 + 2.6 * Math.cos(t1), 0);
        const p2 = new THREE.Vector3(-1.8, 2.0, 0);
        const p3 = new THREE.Vector3(p2.x + 2.0 * Math.tan(t2), 0, 0);
        const p4 = new THREE.Vector3(p3.x + 2.0 * Math.tan(t3), -2.0, 0);
        const p5 = new THREE.Vector3(p4.x + 2.4 * Math.sin(t1), -2.0 - 2.4 * Math.cos(t1), 0);

        dyn.add(makeRayLine([new THREE.Vector3(p2.x, 3.2, 0), new THREE.Vector3(p2.x, 0.8, 0)], normalColor, true, 0.6));
        dyn.add(makeRayLine([new THREE.Vector3(p3.x, 1.0, 0), new THREE.Vector3(p3.x, -1.0, 0)], normalColor, true, 0.6));
        dyn.add(makeRayLine([new THREE.Vector3(p4.x, -1.0, 0), new THREE.Vector3(p4.x, -3.2, 0)], normalColor, true, 0.6));

        dyn.add(makeRayLine([p1, p2], 0xfacc15));
        dyn.add(makeRayLine([p2, p3], 0x38bdf8));
        dyn.add(makeRayLine([p3, p4], 0xa855f7));
        dyn.add(makeRayLine([p4, p5], 0x22c55e));
        this.activeRayPaths.push([p1, p2, p3, p4, p5]);

        this.host.updateArrowLabel('r-mm-1', `n₁=${n1.toFixed(2)} (θ₁=${mm.theta1Deg.toFixed(1)}°) | n·sinθ = ${mm.snellInvariant.toFixed(3)}`, '#facc15', new THREE.Vector3(-3.2, 3.3, 0));
        this.host.updateArrowLabel('r-mm-2', `Layer 2: n₂=${n2.toFixed(2)}, θ₂=${mm.theta2Deg.toFixed(1)}°`, '#38bdf8', new THREE.Vector3(3.4, 1.0, 0));
        this.host.updateArrowLabel('r-mm-3', `Layer 3: n₃=${n3.toFixed(2)}, θ₃=${mm.theta3Deg.toFixed(1)}°`, '#a855f7', new THREE.Vector3(3.4, -1.0, 0));
      }
    }

    this.animatePhotons(ctx.simTime, ctx.showTrajectory, 0xfef08a);
  }

  // ==========================================================================
  // 3. UPGRADED THIN LENSES, LENS MAKER'S & TWO-LENS COMBINATION ('ray-optics-lens-prism')
  // ==========================================================================
  public setupThinLensLab(ctx: SimRenderContext) {
    this.cleanup();
    this.ensureGroups();
    this.updateThinLensLab(ctx);
  }

  public updateThinLensLab(ctx: SimRenderContext) {
    const p = ctx.params;
    const lensMode = Math.round(p.lensMode ?? 0); // 0=Single Convex/Concave Lens, 1=Lens Maker's Formula, 2=Two-Lens Combination
    const fCm = p.focalLength ?? 15;
    const uCm = p.objectDistance ?? -25;
    const hObjCm = p.objectHeight ?? 4;
    const mu = p.prismMu ?? 1.5;
    const secondF = p.secondFocalLength ?? 20;
    const lensSep = p.lensSeparation ?? 10;

    const key = `l:${lensMode}|f:${fCm}|u:${uCm}|h:${hObjCm}|mu:${mu}|f2:${secondF}|d:${lensSep}|dk:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      const { dyn } = this.ensureGroups();
      this.clearGroup(dyn);
      this.clearLabels();
      this.activeRayPaths = [];

      const yBench = -2.6;
      const axisColor = ctx.isDark ? 0x64748b : 0x475569;
      dyn.add(buildOpticalBench(16.5, yBench, ctx.isDark));
      dyn.add(makeRayLine([new THREE.Vector3(-8.0, 0, 0), new THREE.Vector3(8.0, 0, 0)], axisColor, true, 0.75));

      const scale = 0.13;
      const objH = Math.max(0.75, Math.min(2.1, hObjCm * 0.36));

      if (lensMode === 0 || lensMode === 1) {
        // Mode 0 uses f directly; Mode 1 computes f from Lens Maker's Formula using R1 = +20 cm, R2 = -20 cm (or inverted for concave)
        const R1 = fCm >= 0 ? 20 : -20;
        const R2 = fCm >= 0 ? -20 : 20;
        const maker = solveLensMaker(mu, 1.0, R1, R2);
        const effF = lensMode === 1 ? maker.focalLengthCm : Math.abs(fCm) < 1 ? 15 : fCm;
        const isConvex = effF > 0;
        const sol = solveThinLens(uCm, effF, hObjCm);

        // Realistic glass biconvex or biconcave lens mounted on optical bench post
        dyn.add(buildOpticalMountPost(2.6, yBench, ctx.isDark));
        const lensGeo = isConvex
          ? createOpticalLensGeometry(2.15, 0.62, 0.14, 44)
          : createOpticalLensGeometry(2.15, 0.16, 0.56, 44);
        const lensMesh = new THREE.Mesh(
          lensGeo,
          createOpticalGlassMaterial(0x67e8f9, mu, 0.34, {
            dispersion: Math.min(1.3, 0.56 + (mu - 1.0) * 0.92),
            causticIntensity: 0.98,
            lightDir: new THREE.Vector3(0.95, -0.18, 0.24).normalize(),
            isDark: ctx.isDark,
          })
        );
        dyn.add(lensMesh);

        // Anodized lens holder ring
        const holder = new THREE.Mesh(
          new THREE.TorusGeometry(2.18, 0.065, 14, 44),
          createAnodizedMetalMaterial(ctx.isDark, 0x334155)
        );
        holder.rotation.y = Math.PI / 2;
        dyn.add(holder);

        const fScene = Math.max(-5.2, Math.min(5.2, effF * scale));
        const uScene = Math.max(-7.4, Math.min(-0.9, uCm * scale));
        const vScene = sol.atInfinity ? 7.6 : Math.max(-7.4, Math.min(7.6, sol.v * scale));
        const hiScene = sol.atInfinity
          ? -1.8
          : Math.max(-2.6, Math.min(2.6, (sol.imageHeight / Math.max(0.1, hObjCm)) * objH));

        // Projected focused lens refraction caustic cusp along the optical bench top
        const benchSpan = 15.2;
        const causticTargetX = isConvex
          ? sol.isReal && !sol.atInfinity
            ? vScene
            : Math.abs(fScene)
          : 1.8;
        const cuspU = Math.max(0.14, Math.min(0.88, causticTargetX / benchSpan + 0.5));
        dyn.add(
          makeCausticsPlane(benchSpan, 1.24, yBench + 0.026, {
            mode: 0,
            ior: mu,
            dispersion: Math.min(1.25, 0.55 + (mu - 1.0) * 0.88),
            intensity: isConvex ? 0.95 : 0.48,
            disperseDir: new THREE.Vector2(1.0, 0.0),
            focusUv: new THREE.Vector2(cuspU, 0.5),
            tintHex: isConvex ? 0x67e8f9 : 0xc084fc,
          })
        );

        // Optical center O, F1, F2, 2F1, 2F2 markers
        dyn.add(makeMarkerDot(new THREE.Vector3(0, 0, 0), 0xe2e8f0, 0.1));
        dyn.add(makeMarkerDot(new THREE.Vector3(-Math.abs(fScene), 0, 0), 0xf59e0b, 0.12));
        dyn.add(makeMarkerDot(new THREE.Vector3(Math.abs(fScene), 0, 0), 0xf59e0b, 0.12));
        dyn.add(makeMarkerDot(new THREE.Vector3(-2 * Math.abs(fScene), 0, 0), 0xec4899, 0.09));
        dyn.add(makeMarkerDot(new THREE.Vector3(2 * Math.abs(fScene), 0, 0), 0xec4899, 0.09));

        // Object & Image 3D arrows
        const objArrow = buildOpticalArrow(objH, 0x38bdf8, false);
        objArrow.position.set(uScene, 0, 0);
        dyn.add(objArrow);

        if (!sol.atInfinity) {
          const imgArrow = buildOpticalArrow(hiScene, sol.isReal ? 0x22c55e : 0xa855f7, !sol.isReal);
          imgArrow.position.set(vScene, 0, 0);
          dyn.add(imgArrow);
        }

        const objTip = new THREE.Vector3(uScene, objH, 0);
        const imgTip = new THREE.Vector3(vScene, hiScene, 0);

        // RAY 1: Parallel to principal axis -> refracts through F2 (convex) or diverges from F1 (concave)
        const hit1 = new THREE.Vector3(0, objH, 0);
        const fTarget = new THREE.Vector3(fScene, 0, 0);
        const dir1 = isConvex
          ? new THREE.Vector3().subVectors(fTarget, hit1).normalize()
          : new THREE.Vector3().subVectors(hit1, fTarget).normalize();
        const end1 = hit1.clone().addScaledVector(dir1, 8.0);
        dyn.add(makeRayLine([objTip, hit1], 0xfacc15));
        dyn.add(makeRayLine([hit1, end1], 0x22c55e));
        this.activeRayPaths.push([objTip, hit1, end1]);
        if (!sol.isReal && !sol.atInfinity) {
          dyn.add(makeRayLine([hit1, imgTip], 0xa855f7, true, 0.72));
        }

        // RAY 2: Through Optical Center O -> undeviated straight line
        const dir2 = new THREE.Vector3().subVectors(new THREE.Vector3(0, 0, 0), objTip).normalize();
        const end2 = new THREE.Vector3(0, 0, 0).addScaledVector(dir2, 7.8);
        dyn.add(makeRayLine([objTip, new THREE.Vector3(0, 0, 0), end2], 0x38bdf8));
        this.activeRayPaths.push([objTip, new THREE.Vector3(0, 0, 0), end2]);

        // RAY 3: Through F1 -> emerges parallel to principal axis
        if (Math.abs(uScene - (-fScene)) > 0.35) {
          const yHit3 = Math.max(-2.0, Math.min(2.0, objH * (-fScene) / (-fScene - uScene)));
          const hit3 = new THREE.Vector3(0, yHit3, 0);
          const end3 = new THREE.Vector3(7.8, yHit3, 0);
          dyn.add(makeRayLine([objTip, hit3], 0xf97316));
          dyn.add(makeRayLine([hit3, end3], 0xf97316));
          this.activeRayPaths.push([objTip, hit3, end3]);
          if (!sol.isReal && !sol.atInfinity) {
            dyn.add(makeRayLine([hit3, imgTip], 0xa855f7, true, 0.65));
          }
        }

        this.host.updateArrowLabel('l-o', `O | P = ${sol.powerDiopters >= 0 ? '+' : ''}${sol.powerDiopters.toFixed(1)} D`, '#e2e8f0', new THREE.Vector3(0, -2.35, 0));
        this.host.updateArrowLabel('l-f1', `F₁`, '#f59e0b', new THREE.Vector3(-Math.abs(fScene), -0.55, 0));
        this.host.updateArrowLabel('l-f2', `F₂ (f = ${effF.toFixed(1)} cm)`, '#f59e0b', new THREE.Vector3(Math.abs(fScene), -0.55, 0));
        this.host.updateArrowLabel('l-obj', `Object (u = ${uCm.toFixed(0)} cm)`, '#38bdf8', new THREE.Vector3(uScene, objH + 0.55, 0));
        this.host.updateArrowLabel(
          'l-img',
          sol.atInfinity
            ? 'Image at ∞'
            : `${sol.isReal ? 'Real' : 'Virtual'} Image (v = ${sol.v.toFixed(1)} cm, m = ${sol.magnification.toFixed(2)})`,
          sol.isReal ? '#22c55e' : '#a855f7',
          new THREE.Vector3(vScene, hiScene + (hiScene >= 0 ? 0.55 : -0.65), 0)
        );
      } else {
        // ---- MODE 2: COMBINATION OF TWO THIN LENSES (f1, f2, separation d) ----
        const f1 = Math.abs(fCm) < 2 ? 15 : fCm;
        const f2 = Math.abs(secondF) < 2 ? 20 : secondF;
        const combo = solveTwoLensCombination(f1, f2, lensSep, uCm, hObjCm);

        const dScene = Math.min(4.2, Math.max(0.45, lensSep * scale));
        const xL1 = -dScene / 2;
        const xL2 = +dScene / 2;

        // Mount both lenses cleanly on optical bench
        for (const [lx, lf] of [
          [xL1, f1],
          [xL2, f2],
        ] as [number, number][]) {
          const post = buildOpticalMountPost(2.6, yBench, ctx.isDark);
          post.position.x = lx;
          dyn.add(post);

          const g = lf > 0
            ? createOpticalLensGeometry(2.0, 0.52, 0.12, 40)
            : createOpticalLensGeometry(2.0, 0.14, 0.48, 40);
          const m = new THREE.Mesh(
            g,
            createOpticalGlassMaterial(lf > 0 ? 0x67e8f9 : 0xc084fc, mu, 0.34, {
              dispersion: 0.78,
              causticIntensity: 0.9,
              lightDir: new THREE.Vector3(0.95, -0.16, 0.24).normalize(),
              isDark: ctx.isDark,
            })
          );
          m.position.x = lx;
          dyn.add(m);

          const rim = new THREE.Mesh(
            new THREE.TorusGeometry(2.02, 0.055, 12, 40),
            createAnodizedMetalMaterial(ctx.isDark, 0x334155)
          );
          rim.rotation.y = Math.PI / 2;
          rim.position.x = lx;
          dyn.add(rim);
        }

        const uScene = Math.max(-7.4, Math.min(xL1 - 1.1, xL1 + uCm * scale));
        const v2Scene = Math.max(-7.4, Math.min(7.6, xL2 + combo.v2Cm * scale));
        const hi2Scene = Math.max(-2.5, Math.min(2.5, (combo.finalImageHeight / Math.max(0.1, hObjCm)) * objH));

        // Combined focal caustic cusp projected onto the optical bench rail
        const benchSpan2 = 15.2;
        const cuspU2 = Math.max(
          0.14,
          Math.min(0.88, (combo.isFinalReal ? v2Scene : xL2 + 1.8) / benchSpan2 + 0.5)
        );
        dyn.add(
          makeCausticsPlane(benchSpan2, 1.24, yBench + 0.026, {
            mode: 0,
            ior: mu,
            dispersion: 0.85,
            intensity: combo.isFinalReal ? 0.92 : 0.52,
            disperseDir: new THREE.Vector2(1.0, 0.0),
            focusUv: new THREE.Vector2(cuspU2, 0.5),
            tintHex: 0x67e8f9,
          })
        );

        const objArrow = buildOpticalArrow(objH, 0x38bdf8, false);
        objArrow.position.set(uScene, 0, 0);
        dyn.add(objArrow);

        if (Math.abs(combo.v2Cm) < 4000) {
          const imgArrow = buildOpticalArrow(hi2Scene, combo.isFinalReal ? 0x22c55e : 0xa855f7, !combo.isFinalReal);
          imgArrow.position.set(v2Scene, 0, 0);
          dyn.add(imgArrow);
        }

        // Exact paraxial ABCD ray tracing for 2 rays through Lens 1 -> Lens 2
        const traceParaxialRay = (y0: number, slope0: number, colorHex: number) => {
          const pts: THREE.Vector3[] = [];
          pts.push(new THREE.Vector3(uScene, y0, 0));
          const y1 = y0 + slope0 * (xL1 - uScene);
          pts.push(new THREE.Vector3(xL1, y1, 0));
          const slope1 = slope0 - y1 / (f1 * scale);
          const y2 = y1 + slope1 * (xL2 - xL1);
          pts.push(new THREE.Vector3(xL2, y2, 0));
          const slope2 = slope1 - y2 / (f2 * scale);
          const xEnd = 7.6;
          const yEnd = y2 + slope2 * (xEnd - xL2);
          pts.push(new THREE.Vector3(xEnd, Math.max(-3.5, Math.min(3.5, yEnd)), 0));
          dyn.add(makeRayLine(pts, colorHex));
          this.activeRayPaths.push(pts);
        };

        traceParaxialRay(objH, 0, 0xfacc15);
        traceParaxialRay(objH, -objH / (xL1 - uScene), 0x38bdf8);

        this.host.updateArrowLabel('l-c-1', `L₁ (f₁=${f1.toFixed(0)} cm, P₁=${combo.p1Diopters.toFixed(1)} D)`, '#67e8f9', new THREE.Vector3(xL1, 2.55, 0));
        this.host.updateArrowLabel('l-c-2', `L₂ (f₂=${f2.toFixed(0)} cm, P₂=${combo.p2Diopters.toFixed(1)} D)`, '#c084fc', new THREE.Vector3(xL2, -2.55, 0));
        this.host.updateArrowLabel('l-c-eq', `F_eq = ${combo.fEqCm.toFixed(1)} cm | P_eq = ${combo.powerEqDiopters.toFixed(2)} D`, '#22c55e', new THREE.Vector3(0, 3.15, 0));
      }
    }

    this.animatePhotons(ctx.simTime, ctx.showTrajectory, 0xfef08a);
  }

  // ==========================================================================
  // 4. OPTICAL INSTRUMENTS: COMPOUND MICROSCOPE & ASTRONOMICAL TELESCOPE
  // ==========================================================================
  public setupInstruments(ctx: SimRenderContext) {
    this.cleanup();
    this.ensureGroups();
    this.updateInstruments(ctx);
  }

  public updateInstruments(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.instrumentMode ?? 0); // 0=Compound Microscope, 1=Astronomical Telescope
    const fo = p.fo ?? 2.0;
    const fe = p.fe ?? 5.0;
    const uoMag = p.uo ?? 2.5;
    const nearPoint = Math.round(p.nearPointMode ?? 0) === 1;

    const key = `inst:${mode}|fo:${fo}|fe:${fe}|uo:${uoMag}|np:${nearPoint ? 1 : 0}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      const { dyn } = this.ensureGroups();
      this.clearGroup(dyn);
      this.clearLabels();
      this.activeRayPaths = [];

      const yBench = -2.6;
      const axisColor = ctx.isDark ? 0x64748b : 0x475569;
      dyn.add(buildOpticalBench(16, yBench, ctx.isDark));
      dyn.add(makeRayLine([new THREE.Vector3(-7.8, 0, 0), new THREE.Vector3(7.8, 0, 0)], axisColor, true, 0.7));

      const brassMat = createMachinedBrassMaterial();
      const barrelMat = createAnodizedMetalMaterial(ctx.isDark, 0x1e293b);

      if (mode === 0) {
        // ---- MODE 0: COMPOUND MICROSCOPE ----
        const mic = solveCompoundMicroscope(fo, fe, uoMag, 25);
        const xObjLens = -3.0;
        const xEyeLens = 3.2;

        // Cutaway brass/anodized microscope tube (back half-cylinder so internal rays remain 100% visible)
        const tubeGeo = new THREE.CylinderGeometry(1.45, 1.15, xEyeLens - xObjLens + 0.5, 32, 1, true, Math.PI * 0.15, Math.PI * 1.15);
        tubeGeo.rotateZ(-Math.PI / 2);
        const tubeMesh = new THREE.Mesh(tubeGeo, barrelMat);
        tubeMesh.material.side = THREE.DoubleSide;
        tubeMesh.position.set((xObjLens + xEyeLens) / 2, 0, 0);
        dyn.add(tubeMesh);

        // Objective & Eyepiece mounting collars + bench posts
        const p1 = buildOpticalMountPost(2.6, yBench, ctx.isDark);
        p1.position.x = xObjLens;
        dyn.add(p1);
        const p2 = buildOpticalMountPost(2.6, yBench, ctx.isDark);
        p2.position.x = xEyeLens;
        dyn.add(p2);

        // Objective lens (small aperture, short focal length)
        const instLightDir = new THREE.Vector3(0.96, -0.15, 0.22).normalize();
        const objLens = new THREE.Mesh(
          createOpticalLensGeometry(1.12, 0.36, 0.10, 36),
          createOpticalGlassMaterial(0x38bdf8, 1.54, 0.38, {
            dispersion: 0.72,
            causticIntensity: 0.88,
            lightDir: instLightDir,
            isDark: ctx.isDark,
          })
        );
        objLens.position.x = xObjLens;
        dyn.add(objLens);
        const objCollar = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 12, 36), brassMat);
        objCollar.rotation.y = Math.PI / 2;
        objCollar.position.x = xObjLens;
        dyn.add(objCollar);

        // Eyepiece lens (larger aperture, longer focal length)
        const eyeLens = new THREE.Mesh(
          createOpticalLensGeometry(1.48, 0.42, 0.11, 36),
          createOpticalGlassMaterial(0x67e8f9, 1.52, 0.35, {
            dispersion: 0.68,
            causticIntensity: 0.85,
            lightDir: instLightDir,
            isDark: ctx.isDark,
          })
        );
        eyeLens.position.x = xEyeLens;
        dyn.add(eyeLens);
        const eyeCollar = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 12, 36), brassMat);
        eyeCollar.rotation.y = Math.PI / 2;
        eyeCollar.position.x = xEyeLens;
        dyn.add(eyeCollar);

        // Microscopic Specimen Object just outside Fo
        const xSpec = xObjLens - 1.65;
        const hSpec = 0.55;
        const specArrow = buildOpticalArrow(hSpec, 0x38bdf8, false);
        specArrow.position.set(xSpec, 0, 0);
        dyn.add(specArrow);

        // Real, inverted, magnified intermediate image A'B' inside tube (just inside Fe)
        const xInter = xEyeLens - 1.55;
        const hInter = -Math.min(1.45, Math.max(0.85, Math.abs(mic.mObjective) * 0.25));
        const interArrow = buildOpticalArrow(hInter, 0xf59e0b, false);
        interArrow.position.set(xInter, 0, 0);
        dyn.add(interArrow);

        // Subtle focal caustic cusp on optical bench beneath intermediate image plane
        dyn.add(
          makeCausticsPlane(14.5, 1.2, yBench + 0.026, {
            mode: 0,
            ior: 1.54,
            dispersion: 0.72,
            intensity: 0.68,
            disperseDir: new THREE.Vector2(1.0, 0.0),
            focusUv: new THREE.Vector2(Math.max(0.18, Math.min(0.82, xInter / 14.5 + 0.5)), 0.5),
            tintHex: 0x38bdf8,
          })
        );

        // Final highly magnified virtual inverted image A''B'' at near point D = 25 cm
        const xFinal = -5.4;
        const hFinal = -Math.min(2.65, Math.abs(hInter) * 1.9);
        const finalArrow = buildOpticalArrow(hFinal, 0xa855f7, true);
        finalArrow.position.set(xFinal, 0, 0);
        dyn.add(finalArrow);

        // Exact ray bundles: Object -> Objective -> Intermediate Image -> Eyepiece -> Observer Eye (diverging back to Final Virtual Image)
        const pObjTip = new THREE.Vector3(xSpec, hSpec, 0);
        const pInterTip = new THREE.Vector3(xInter, hInter, 0);
        const pFinalTip = new THREE.Vector3(xFinal, hFinal, 0);

        const rayHitsObj = [new THREE.Vector3(xObjLens, hSpec, 0), new THREE.Vector3(xObjLens, 0, 0)];
        rayHitsObj.forEach((hitObj, idx) => {
          const dirToInter = new THREE.Vector3().subVectors(pInterTip, hitObj).normalize();
          const tToEye = (xEyeLens - hitObj.x) / Math.max(0.05, dirToInter.x);
          const hitEye = hitObj.clone().addScaledVector(dirToInter, tToEye);
          hitEye.y = Math.max(-1.4, Math.min(1.4, hitEye.y));

          // Emergent ray diverges as if originating from pFinalTip
          const outDir = new THREE.Vector3().subVectors(hitEye, pFinalTip).normalize();
          const pOut = hitEye.clone().addScaledVector(outDir, 3.4);

          const col = idx === 0 ? 0xfacc15 : 0x22c55e;
          dyn.add(makeRayLine([pObjTip, hitObj, pInterTip, hitEye, pOut], col));
          dyn.add(makeRayLine([hitEye, pFinalTip], 0xa855f7, true, 0.65));
          this.activeRayPaths.push([pObjTip, hitObj, pInterTip, hitEye, pOut]);
        });

        this.host.updateArrowLabel('i-spec', `Specimen (u_o = -${uoMag.toFixed(1)} cm)`, '#38bdf8', new THREE.Vector3(xSpec, 1.05, 0));
        this.host.updateArrowLabel('i-obj', `Objective (f_o = ${fo.toFixed(1)} cm)`, '#38bdf8', new THREE.Vector3(xObjLens, 1.8, 0));
        this.host.updateArrowLabel('i-inter', `Real Intermediate Image (m_o = ${mic.mObjective.toFixed(1)}×)`, '#f59e0b', new THREE.Vector3(xInter, hInter - 0.55, 0));
        this.host.updateArrowLabel('i-eye', `Eyepiece (f_e = ${fe.toFixed(1)} cm)`, '#67e8f9', new THREE.Vector3(xEyeLens, 2.1, 0));
        this.host.updateArrowLabel('i-final', `Virtual Image | M_D = ${mic.totalMagNear.toFixed(1)}× (L = ${mic.tubeLengthCm.toFixed(1)} cm)`, '#a855f7', new THREE.Vector3(xFinal, hFinal - 0.55, 0));
      } else {
        // ---- MODE 1: ASTRONOMICAL REFRACTING TELESCOPE ----
        const foTele = Math.max(20, fo * 18); // Scale fo cleanly to astronomical range (36–120 cm)
        const tele = solveAstronomicalTelescope(foTele, fe, nearPoint, 25);

        const xObjLens = -3.8;
        const xFocalPlane = 1.6;
        const xEyeLens = nearPoint ? 3.5 : 3.9;

        // Cutaway telescope optical tube
        const tubeGeo = new THREE.CylinderGeometry(1.15, 2.05, xEyeLens - xObjLens + 0.4, 36, 1, true, Math.PI * 0.15, Math.PI * 1.15);
        tubeGeo.rotateZ(-Math.PI / 2);
        const tubeMesh = new THREE.Mesh(tubeGeo, barrelMat);
        tubeMesh.material.side = THREE.DoubleSide;
        tubeMesh.position.set((xObjLens + xEyeLens) / 2, 0, 0);
        dyn.add(tubeMesh);

        const p1 = buildOpticalMountPost(2.6, yBench, ctx.isDark);
        p1.position.x = xObjLens;
        dyn.add(p1);
        const p2 = buildOpticalMountPost(2.6, yBench, ctx.isDark);
        p2.position.x = xEyeLens;
        dyn.add(p2);

        // Large-aperture objective lens
        const teleLightDir = new THREE.Vector3(0.95, -0.17, 0.22).normalize();
        const objLens = new THREE.Mesh(
          createOpticalLensGeometry(2.0, 0.44, 0.10, 44),
          createOpticalGlassMaterial(0x38bdf8, 1.52, 0.34, {
            dispersion: 0.7,
            causticIntensity: 0.9,
            lightDir: teleLightDir,
            isDark: ctx.isDark,
          })
        );
        objLens.position.x = xObjLens;
        dyn.add(objLens);
        const objCollar = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.08, 12, 44), brassMat);
        objCollar.rotation.y = Math.PI / 2;
        objCollar.position.x = xObjLens;
        dyn.add(objCollar);

        // Smaller high-power eyepiece lens
        const eyeLens = new THREE.Mesh(
          createOpticalLensGeometry(1.08, 0.34, 0.10, 36),
          createOpticalGlassMaterial(0x67e8f9, 1.52, 0.36, {
            dispersion: 0.68,
            causticIntensity: 0.85,
            lightDir: teleLightDir,
            isDark: ctx.isDark,
          })
        );
        eyeLens.position.x = xEyeLens;
        dyn.add(eyeLens);
        const eyeCollar = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 12, 36), brassMat);
        eyeCollar.rotation.y = Math.PI / 2;
        eyeCollar.position.x = xEyeLens;
        dyn.add(eyeCollar);

        // Projected objective focal plane caustic cusp on the optical bench
        dyn.add(
          makeCausticsPlane(14.5, 1.2, yBench + 0.026, {
            mode: 0,
            ior: 1.52,
            dispersion: 0.72,
            intensity: 0.72,
            disperseDir: new THREE.Vector2(1.0, 0.0),
            focusUv: new THREE.Vector2(Math.max(0.18, Math.min(0.82, xFocalPlane / 14.5 + 0.5)), 0.5),
            tintHex: 0x38bdf8,
          })
        );

        // Parallel oblique rays from distant star/planet at subtended angle alpha
        const alpha = 0.17;
        const hInter = -(xFocalPlane - xObjLens) * Math.tan(alpha);
        const pInter = new THREE.Vector3(xFocalPlane, hInter, 0);
        const interArrow = buildOpticalArrow(hInter, 0xf59e0b, false);
        interArrow.position.set(xFocalPlane, 0, 0);
        dyn.add(interArrow);

        // Emergent magnified angle beta = |M| * alpha (clamped visually)
        const beta = Math.min(0.58, alpha * Math.min(3.2, Math.abs(tele.activeMag) * 0.25 + 1.2));
        const yHits = [1.45, 0, -1.45];
        yHits.forEach((yh, idx) => {
          const pStart = new THREE.Vector3(-7.6, yh + (xObjLens - -7.6) * Math.tan(alpha), 0);
          const pHitObj = new THREE.Vector3(xObjLens, yh, 0);
          const dirInter = new THREE.Vector3().subVectors(pInter, pHitObj).normalize();
          const tEye = (xEyeLens - xObjLens) / Math.max(0.05, dirInter.x);
          const pHitEye = pHitObj.clone().addScaledVector(dirInter, tEye);
          pHitEye.y = Math.max(-1.02, Math.min(1.02, pHitEye.y));

          // Normal adjustment -> parallel emergent rays at steeper angle beta; Near point -> slightly diverging
          const outSlope = nearPoint ? Math.tan(beta) + (pHitEye.y - hInter) * 0.06 : Math.tan(beta);
          const pOut = new THREE.Vector3(7.6, pHitEye.y + (7.6 - xEyeLens) * outSlope, 0);

          const col = idx === 1 ? 0x38bdf8 : 0xfacc15;
          dyn.add(makeRayLine([pStart, pHitObj, pInter, pHitEye, pOut], col));
          this.activeRayPaths.push([pStart, pHitObj, pInter, pHitEye, pOut]);
        });

        this.host.updateArrowLabel('t-obj', `Objective (f_o = ${foTele.toFixed(0)} cm)`, '#38bdf8', new THREE.Vector3(xObjLens, 2.55, 0));
        this.host.updateArrowLabel('t-foc', `Focal Plane F_o`, '#f59e0b', new THREE.Vector3(xFocalPlane, hInter - 0.55, 0));
        this.host.updateArrowLabel('t-eye', `Eyepiece (f_e = ${fe.toFixed(1)} cm)`, '#67e8f9', new THREE.Vector3(xEyeLens, 1.7, 0));
        this.host.updateArrowLabel(
          't-mag',
          `${nearPoint ? 'Near-Point' : 'Normal Adjustment'} | M = ${tele.activeMag.toFixed(1)}× | L = ${tele.activeTubeLengthCm.toFixed(1)} cm`,
          '#22c55e',
          new THREE.Vector3(0.2, 3.1, 0)
        );
      }
    }

    this.animatePhotons(ctx.simTime, ctx.showTrajectory, 0xfef08a);
  }

  // ==========================================================================
  // 5. HUMAN EYE OPTICS & VISION DEFECT CORRECTION ('ray-optics-human-eye')
  // ==========================================================================
  public setupHumanEye(ctx: SimRenderContext) {
    this.cleanup();
    this.ensureGroups();
    this.updateHumanEye(ctx);
  }

  public updateHumanEye(ctx: SimRenderContext) {
    const p = ctx.params;
    const mode = Math.round(p.eyeMode ?? 1); // 0=Normal, 1=Myopia, 2=Hypermetropia, 3=Presbyopia
    const objDistCm = p.objectDistance ?? 100;
    const severity = p.defectSeverity ?? 2.0;
    const corrOn = Math.round(p.correctionEnabled ?? 1) === 1;

    const key = `eye:${mode}|u:${objDistCm}|s:${severity}|c:${corrOn ? 1 : 0}|d:${ctx.isDark ? 1 : 0}`;
    if (key !== this.lastBuildKey) {
      this.lastBuildKey = key;
      const { dyn } = this.ensureGroups();
      this.clearGroup(dyn);
      this.clearLabels();
      this.activeRayPaths = [];

      const eye = solveHumanEye(mode, objDistCm, severity, corrOn);

      // Center of cutaway eyeball at x = +2.2, radius = 2.65
      const eyeCenterX = 2.2;
      const eyeR = 2.65;
      const xRetina = eyeCenterX + eyeR - 0.14; // ~4.71
      const xEyeLens = eyeCenterX - 1.55; // ~0.65
      const xCornea = eyeCenterX - eyeR; // ~-0.45
      const xSpecLens = -2.25;

      // 1. Cutaway Anatomical Sclera (back hemisphere + inner warm retina lining)
      const scleraGeo = new THREE.SphereGeometry(eyeR, 44, 32, 0, Math.PI * 2, 0.38, Math.PI - 0.38);
      scleraGeo.rotateZ(-Math.PI / 2);
      // Cut open front Z-half so the interior optical chamber & focal point are clearly visible!
      const cutawaySclera = new THREE.SphereGeometry(eyeR, 44, 32, Math.PI * 0.05, Math.PI * 1.15);
      const scleraMat = new THREE.MeshStandardMaterial({
        color: ctx.isDark ? 0xdbeafe : 0xf1f5f9,
        roughness: 0.45,
        metalness: 0.05,
        side: THREE.FrontSide,
      });
      const scleraMesh = new THREE.Mesh(cutawaySclera, scleraMat);
      scleraMesh.position.set(eyeCenterX, 0, 0);
      dyn.add(scleraMesh);

      // Inner warm retina layer
      const retinaGeo = new THREE.SphereGeometry(eyeR - 0.12, 40, 28, Math.PI * 0.05, Math.PI * 1.15);
      const retinaMat = new THREE.MeshStandardMaterial({
        color: 0xe11d48,
        emissive: 0x881337,
        emissiveIntensity: 0.32,
        roughness: 0.65,
        side: THREE.BackSide,
      });
      const retinaMesh = new THREE.Mesh(retinaGeo, retinaMat);
      retinaMesh.position.set(eyeCenterX, 0, 0);
      dyn.add(retinaMesh);

      // Optic nerve bundle exiting rear of eyeball
      const nerve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.48, 1.6, 20),
        new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.6 })
      );
      nerve.rotation.z = Math.PI / 2;
      nerve.position.set(eyeCenterX + eyeR + 0.55, -0.35, -0.2);
      dyn.add(nerve);

      // Transparent Cornea dome at front of eye
      const eyeLightDir = new THREE.Vector3(0.96, -0.12, 0.22).normalize();
      const corneaGeo = new THREE.SphereGeometry(1.45, 32, 24, Math.PI * 0.5, Math.PI);
      const corneaMesh = new THREE.Mesh(
        corneaGeo,
        createOpticalGlassMaterial(0xbae6fd, 1.376, 0.25, {
          dispersion: 0.28,
          causticIntensity: 0.45,
          lightDir: eyeLightDir,
          isDark: ctx.isDark,
        })
      );
      corneaMesh.scale.set(0.62, 1.0, 1.0);
      corneaMesh.position.set(xCornea + 0.35, 0, 0);
      dyn.add(corneaMesh);

      // Colored Iris ring + pupil opening
      const iris = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 1.25, 32),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5, side: THREE.DoubleSide })
      );
      iris.rotation.y = Math.PI / 2;
      iris.position.set(xEyeLens - 0.38, 0, 0);
      dyn.add(iris);

      // Dynamic Crystalline Lens (thickness visibly thickens with ciliary accommodation!)
      const lensThickness = 0.42 + eye.crystallineCurvature * 0.36;
      const crystalLens = new THREE.Mesh(
        createOpticalLensGeometry(1.05, lensThickness, 0.14, 36),
        createOpticalGlassMaterial(0xfef08a, 1.42, 0.46, {
          dispersion: 0.38,
          causticIntensity: 0.62,
          lightDir: eyeLightDir,
          isDark: ctx.isDark,
        })
      );
      crystalLens.position.set(xEyeLens, 0, 0);
      dyn.add(crystalLens);

      // Fovea target dot on Retina
      dyn.add(makeMarkerDot(new THREE.Vector3(xRetina, 0, 0), 0x22c55e, 0.12));

      // Principal visual axis
      dyn.add(makeRayLine([new THREE.Vector3(-7.6, 0, 0), new THREE.Vector3(xRetina + 1.8, 0, 0)], 0x64748b, true, 0.65));

      // 2. Corrective Spectacle Lens (when defect mode > 0 and correctionEnabled)
      const hasCorrective = mode > 0 && corrOn;
      if (hasCorrective) {
        const isConcaveSpec = eye.correctivePowerDiopters < 0;
        const specGeo = isConcaveSpec
          ? createOpticalLensGeometry(1.65, 0.14, 0.48, 36)
          : createOpticalLensGeometry(1.65, 0.52, 0.12, 36);
        const specColor = mode === 1 ? 0x38bdf8 : mode === 2 ? 0xf59e0b : 0xa855f7;
        const specMesh = new THREE.Mesh(
          specGeo,
          createOpticalGlassMaterial(specColor, 1.52, 0.38, {
            dispersion: 0.65,
            causticIntensity: 0.78,
            lightDir: eyeLightDir,
            isDark: ctx.isDark,
          })
        );
        specMesh.position.set(xSpecLens, 0, 0);
        dyn.add(specMesh);

        // Spectacle frame rim
        const frame = new THREE.Mesh(
          new THREE.TorusGeometry(1.68, 0.055, 12, 36),
          createAnodizedMetalMaterial(ctx.isDark, 0x334155)
        );
        frame.rotation.y = Math.PI / 2;
        frame.position.set(xSpecLens, 0, 0);
        dyn.add(frame);

        // Presbyopia bifocal lower reading zone seam
        if (mode === 3) {
          dyn.add(makeRayLine([new THREE.Vector3(xSpecLens, -0.15, -1.2), new THREE.Vector3(xSpecLens, -0.15, 1.2)], 0xa855f7));
        }
      }

      // 3. Physically accurate focusing ray bundle
      const activeFocusCm = corrOn ? eye.correctedFocusCm : eye.uncorrectedFocusCm;
      const focusDeltaCm = activeFocusCm - eye.retinaAxialCm;
      // Amplify subtle millimeter error cleanly so students immediately see pre-retina vs post-retina focus!
      const xFocusScene = Math.max(xEyeLens + 0.9, Math.min(xRetina + 2.4, xRetina + focusDeltaCm * 2.4));
      const pFocus = new THREE.Vector3(xFocusScene, 0, 0);
      const isSharp = Math.abs(eye.focusErrorMm) < 0.35;

      // Focus point marker beacon
      dyn.add(makeMarkerDot(pFocus, isSharp ? 0x22c55e : 0xf43f5e, 0.15));

      // Incoming rays (parallel for distant object, slightly diverging for near object)
      const nearSpread = Math.min(0.42, 18 / Math.max(20, objDistCm));
      const yOffsets = [-0.72, -0.36, 0.36, 0.72];
      yOffsets.forEach((yEye) => {
        const yAtSpec = hasCorrective
          ? yEye * (eye.correctivePowerDiopters < 0 ? 0.84 : 1.15)
          : yEye * (1 - nearSpread * 0.25);
        const yStart = yAtSpec * (1 - nearSpread * 0.55);

        const p0 = new THREE.Vector3(-7.4, yStart, 0);
        const pSpec = new THREE.Vector3(xSpecLens, yAtSpec, 0);
        const pLens = new THREE.Vector3(xEyeLens, yEye, 0);

        const rayPts = hasCorrective ? [p0, pSpec, pLens, pFocus] : [p0, pLens, pFocus];
        // If focus is in front of retina (Myopia uncorrected), continue crossing rays to retina to illustrate blur circle!
        if (xFocusScene < xRetina - 0.1) {
          const dir = new THREE.Vector3().subVectors(pFocus, pLens).normalize();
          const tRet = (xRetina - pFocus.x) / Math.max(0.05, dir.x);
          rayPts.push(pFocus.clone().addScaledVector(dir, tRet));
        }

        const rayCol = isSharp ? 0x22c55e : 0xfacc15;
        dyn.add(makeRayLine(rayPts, rayCol));
        this.activeRayPaths.push(rayPts);
      });

      this.host.updateArrowLabel('e-mode', `${eye.modeName}`, '#38bdf8', new THREE.Vector3(eyeCenterX, 3.2, 0));
      this.host.updateArrowLabel(
        'e-focus',
        isSharp
          ? 'Sharp Focus ON Retina!'
          : eye.focusErrorMm < 0
            ? `Blurred: Focus ${Math.abs(eye.focusErrorMm).toFixed(1)} mm IN FRONT of Retina`
            : `Blurred: Focus ${eye.focusErrorMm.toFixed(1)} mm BEHIND Retina`,
        isSharp ? '#22c55e' : '#f43f5e',
        new THREE.Vector3(xFocusScene, -1.75, 0)
      );
      if (hasCorrective) {
        this.host.updateArrowLabel(
          'e-spec',
          `${eye.lensKind} (${eye.correctivePowerDiopters > 0 ? '+' : ''}${eye.correctivePowerDiopters.toFixed(2)} D)`,
          '#a855f7',
          new THREE.Vector3(xSpecLens, 2.25, 0)
        );
      }
      this.host.updateArrowLabel('e-lens', `Crystalline Lens (Accomm. ${(eye.crystallineCurvature * 100).toFixed(0)}%)`, '#fef08a', new THREE.Vector3(xEyeLens, -2.5, 0));
    }

    this.animatePhotons(ctx.simTime, ctx.showTrajectory, 0xfef08a);
  }
}
