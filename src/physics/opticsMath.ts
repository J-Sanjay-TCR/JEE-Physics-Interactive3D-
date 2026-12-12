// Pure, unit-testable Ray Optics & Wave Optics mathematical physics engine.
// All optical formulas adhere strictly to NCERT Class 12 Physics (Cartesian Sign Convention)
// and JEE Main / JEE Advanced analytical accuracy.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const SPEED_OF_LIGHT = 2.99792458e8; // m/s

export interface Vec2 {
  x: number;
  y: number;
}

export interface SpectrumColor {
  r: number;
  g: number;
  b: number;
  hex: number;
  css: string;
}

/**
 * Physically mapped visible spectrum conversion (380 nm – 750 nm) with gamma correction.
 */
export function wavelengthToRgb(nm: number): SpectrumColor {
  const w = Math.max(380, Math.min(750, nm));
  let r = 0;
  let g = 0;
  let b = 0;

  if (w >= 380 && w < 440) {
    r = -(w - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (w >= 440 && w < 490) {
    r = 0;
    g = (w - 440) / (490 - 440);
    b = 1;
  } else if (w >= 490 && w < 510) {
    r = 0;
    g = 1;
    b = -(w - 510) / (510 - 490);
  } else if (w >= 510 && w < 580) {
    r = (w - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (w >= 580 && w < 645) {
    r = 1;
    g = -(w - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1.0;
  if (w >= 380 && w < 420) {
    factor = 0.35 + (0.65 * (w - 380)) / (420 - 380);
  } else if (w > 700 && w <= 750) {
    factor = 0.35 + (0.65 * (750 - w)) / (750 - 700);
  }

  const gamma = 0.8;
  const rc = Math.min(1, Math.max(0, r > 0 ? Math.pow(r * factor, gamma) : 0));
  const gc = Math.min(1, Math.max(0, g > 0 ? Math.pow(g * factor, gamma) : 0));
  const bc = Math.min(1, Math.max(0, b > 0 ? Math.pow(b * factor, gamma) : 0));

  const ri = Math.round(rc * 255);
  const gi = Math.round(gc * 255);
  const bi = Math.round(bc * 255);
  const hex = (ri << 16) | (gi << 8) | bi;

  return {
    r: rc,
    g: gc,
    b: bc,
    hex,
    css: `rgb(${ri}, ${gi}, ${bi})`,
  };
}

// ============================================================================
// 1. VECTOR SNELL'S LAW, TIR, GLASS SLAB, PRISM, FIBRE, APPARENT DEPTH & MEDIA
// ============================================================================

export interface SnellResult {
  angleIDeg: number;
  angleRDeg: number;
  criticalAngleDeg: number | null;
  isTIR: boolean;
  refractedDir: Vec2 | null;
  reflectedDir: Vec2;
  sinI: number;
  sinR: number;
}

export function normalize2(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-12) return { x: 1, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

/**
 * Vector-exact 2D Snell's Law: n1 sin(i) = n2 sin(r)
 * incidentDir points toward the boundary; surfaceNormal points into the incident medium (against incidentDir).
 */
export function refract2D(
  incidentDir: Vec2,
  surfaceNormal: Vec2,
  n1: number,
  n2: number
): SnellResult {
  const d = normalize2(incidentDir);
  let n = normalize2(surfaceNormal);
  // Ensure normal faces against incident ray so dot(d, n) <= 0
  let cosI = -(d.x * n.x + d.y * n.y);
  if (cosI < 0) {
    n = { x: -n.x, y: -n.y };
    cosI = -cosI;
  }
  cosI = Math.min(1, Math.max(0, cosI));

  const sinI = Math.sqrt(Math.max(0, 1 - cosI * cosI));
  const angleIDeg = Math.asin(Math.min(1, sinI)) * RAD2DEG;
  const safeN1 = Math.max(1.0, n1);
  const safeN2 = Math.max(1.0, n2);
  const eta = safeN1 / safeN2;

  const reflectedDir = normalize2({
    x: d.x + 2 * cosI * n.x,
    y: d.y + 2 * cosI * n.y,
  });

  const criticalAngleDeg =
    safeN1 > safeN2 ? Math.asin(Math.min(1, safeN2 / safeN1)) * RAD2DEG : null;

  const sinR = eta * sinI;
  const k = 1 - sinR * sinR;

  if (k < 0) {
    return {
      angleIDeg,
      angleRDeg: angleIDeg,
      criticalAngleDeg,
      isTIR: true,
      refractedDir: null,
      reflectedDir,
      sinI,
      sinR,
    };
  }

  const cosR = Math.sqrt(Math.max(0, k));
  const refractedDir = normalize2({
    x: eta * d.x + (eta * cosI - cosR) * n.x,
    y: eta * d.y + (eta * cosI - cosR) * n.y,
  });

  return {
    angleIDeg,
    angleRDeg: Math.asin(Math.min(1, Math.max(0, sinR))) * RAD2DEG,
    criticalAngleDeg,
    isTIR: false,
    refractedDir,
    reflectedDir,
    sinI,
    sinR,
  };
}

export interface GlassSlabResult {
  angleIDeg: number;
  angleRDeg: number;
  emergentAngleDeg: number;
  lateralShift: number;
  internalPathLength: number;
  opticalPathLength: number;
  /** Polyline coordinates (slab centered at x=0, thickness along x: [-t/2, +t/2]) */
  entryPoint: Vec2;
  exitPoint: Vec2;
  incidentStart: Vec2;
  emergentEnd: Vec2;
  undeflectedEnd: Vec2;
}

/**
 * Rectangular Glass Slab refraction & lateral shift d = t * sin(i - r) / cos(r).
 */
export function solveGlassSlab(
  angleIDeg: number,
  n1: number,
  n2: number,
  thickness: number
): GlassSlabResult {
  const clampedI = Math.max(0, Math.min(85, angleIDeg));
  const iRad = clampedI * DEG2RAD;
  const safeN1 = Math.max(1.0, n1);
  const safeN2 = Math.max(1.0, n2);
  const sinR = Math.min(0.9999, (safeN1 / safeN2) * Math.sin(iRad));
  const rRad = Math.asin(sinR);
  const cosR = Math.max(1e-4, Math.cos(rRad));

  const t = Math.max(0.5, thickness);
  const lateralShift = (t * Math.sin(iRad - rRad)) / cosR;
  const internalPathLength = t / cosR;
  const opticalPathLength = safeN2 * internalPathLength;

  // Slab spans x in [-t/2, +t/2], normal along -x for entry face
  const entryY = Math.min(2.2, Math.max(0.2, 0.8 + Math.sin(iRad) * 0.9));
  const entryPoint: Vec2 = { x: -t / 2, y: entryY };
  const exitY = entryY - t * Math.tan(rRad);
  const exitPoint: Vec2 = { x: t / 2, y: exitY };

  const incLen = 3.8;
  const incidentStart: Vec2 = {
    x: entryPoint.x - incLen * Math.cos(iRad),
    y: entryPoint.y + incLen * Math.sin(iRad),
  };

  const emLen = 4.2;
  const emergentEnd: Vec2 = {
    x: exitPoint.x + emLen * Math.cos(iRad),
    y: exitPoint.y - emLen * Math.sin(iRad),
  };

  const undeflectedDist = internalPathLength + emLen;
  const undeflectedEnd: Vec2 = {
    x: entryPoint.x + undeflectedDist * Math.cos(iRad),
    y: entryPoint.y - undeflectedDist * Math.sin(iRad),
  };

  return {
    angleIDeg: clampedI,
    angleRDeg: rRad * RAD2DEG,
    emergentAngleDeg: clampedI,
    lateralShift,
    internalPathLength,
    opticalPathLength,
    entryPoint,
    exitPoint,
    incidentStart,
    emergentEnd,
    undeflectedEnd,
  };
}

export interface PrismRayTrace {
  angleIDeg: number;
  r1Deg: number;
  r2Deg: number;
  emergentDeg: number;
  deviationDeg: number;
  minDeviationDeg: number;
  minDeviationIncidenceDeg: number;
  criticalAngleDeg: number;
  isTIRAtSecondFace: boolean;
  entryPoint: Vec2;
  exitPoint: Vec2;
  incidentStart: Vec2;
  emergentEnd: Vec2;
  apex: Vec2;
  baseLeft: Vec2;
  baseRight: Vec2;
}

/**
 * Exact triangular prism ray tracing & minimum deviation solver.
 * Apex sits at (0, apexY), symmetric isosceles prism of refracting angle A.
 */
export function solvePrism(
  angleIDeg: number,
  apexADeg: number,
  nPrism: number,
  nMedium = 1.0,
  prismHeight = 4.2
): PrismRayTrace {
  const A = Math.max(20, Math.min(85, apexADeg)) * DEG2RAD;
  const i1 = Math.max(0, Math.min(85, angleIDeg)) * DEG2RAD;
  const nRel = Math.max(1.01, nPrism / Math.max(1.0, nMedium));

  const halfBase = prismHeight * Math.tan(A / 2);
  const yBottom = -prismHeight * 0.45;
  const apex: Vec2 = { x: 0, y: yBottom + prismHeight };
  const baseLeft: Vec2 = { x: -halfBase, y: yBottom };
  const baseRight: Vec2 = { x: halfBase, y: yBottom };

  const sinR1 = Math.min(0.9999, Math.sin(i1) / nRel);
  const r1 = Math.asin(sinR1);
  const r2 = A - r1;
  const criticalRad = Math.asin(Math.min(1, 1 / nRel));

  const sinE = nRel * Math.sin(r2);
  const isTIRAtSecondFace = sinE >= 1.0 || r2 < -criticalRad;

  const e = isTIRAtSecondFace ? Math.PI / 2 : Math.asin(Math.max(-1, Math.min(1, sinE)));
  const deviationRad = isTIRAtSecondFace ? Math.PI - 2 * r2 : i1 + e - A;

  const sinMinDevArg = nRel * Math.sin(A / 2);
  const minDeviationRad =
    sinMinDevArg < 1 ? 2 * Math.asin(sinMinDevArg) - A : Math.PI - A;
  const minDeviationIncidenceRad = (A + minDeviationRad) / 2;

  // Compute exact geometry intersection points on left & right prism faces
  // Left face vector from apex to baseLeft
  const tEntry = 0.52;
  const entryPoint: Vec2 = {
    x: apex.x + (baseLeft.x - apex.x) * tEntry,
    y: apex.y + (baseLeft.y - apex.y) * tEntry,
  };

  // Outward normal of left face: rotated left-face direction
  // Left face goes from baseLeft to apex: dx = +halfBase, dy = +prismHeight
  // Outward normal points up-left: (-cos(A/2), sin(A/2))
  const leftNormal: Vec2 = { x: -Math.cos(A / 2), y: Math.sin(A / 2) };
  // Rotate -leftNormal (inward normal) by angle -i1 to find incident direction
  // Standard prism convention: ray comes from below-left tilting upward toward apex normal
  const normalAngleLeft = Math.atan2(leftNormal.y, leftNormal.x); // ~150 deg for A=60
  // Incident ray coming from left hits left face at angle i1 below the outward normal
  const incFromAngle = normalAngleLeft + i1;
  const incidentStart: Vec2 = {
    x: entryPoint.x + Math.cos(incFromAngle) * 4.4,
    y: entryPoint.y + Math.sin(incFromAngle) * 4.4,
  };

  // Inside prism: refracted ray makes angle r1 with inward normal (normalAngleLeft - PI)
  const inwardNormalLeft = normalAngleLeft - Math.PI;
  const internalAngle = inwardNormalLeft + r1;
  const internalDir: Vec2 = {
    x: Math.cos(internalAngle),
    y: Math.sin(internalAngle),
  };

  // Intersect internal ray with right face (segment apex -> baseRight)
  const rx = baseRight.x - apex.x;
  const ry = baseRight.y - apex.y;
  const det = internalDir.x * (-ry) - internalDir.y * (-rx);
  let sHit = 2.0;
  if (Math.abs(det) > 1e-6) {
    const bx = apex.x - entryPoint.x;
    const by = apex.y - entryPoint.y;
    sHit = (bx * (-ry) - by * (-rx)) / det;
  }
  sHit = Math.max(0.2, Math.min(8, sHit));
  const exitPoint: Vec2 = {
    x: entryPoint.x + internalDir.x * sHit,
    y: entryPoint.y + internalDir.y * sHit,
  };

  // Right face outward normal: (+cos(A/2), +sin(A/2))
  const rightNormal: Vec2 = { x: Math.cos(A / 2), y: Math.sin(A / 2) };
  const normalAngleRight = Math.atan2(rightNormal.y, rightNormal.x);

  let emergentDir: Vec2;
  if (isTIRAtSecondFace) {
    // Reflect off right face downward toward base
    const snell2 = refract2D(internalDir, { x: -rightNormal.x, y: -rightNormal.y }, nPrism, nMedium);
    emergentDir = snell2.reflectedDir;
  } else {
    // Emerges bending downward away from right outward normal by angle e
    const emergentAngle = normalAngleRight - e;
    emergentDir = { x: Math.cos(emergentAngle), y: Math.sin(emergentAngle) };
  }

  const emergentEnd: Vec2 = {
    x: exitPoint.x + emergentDir.x * 4.6,
    y: exitPoint.y + emergentDir.y * 4.6,
  };

  return {
    angleIDeg: i1 * RAD2DEG,
    r1Deg: r1 * RAD2DEG,
    r2Deg: r2 * RAD2DEG,
    emergentDeg: e * RAD2DEG,
    deviationDeg: deviationRad * RAD2DEG,
    minDeviationDeg: Math.max(0, minDeviationRad * RAD2DEG),
    minDeviationIncidenceDeg: minDeviationIncidenceRad * RAD2DEG,
    criticalAngleDeg: criticalRad * RAD2DEG,
    isTIRAtSecondFace,
    entryPoint,
    exitPoint,
    incidentStart,
    emergentEnd,
    apex,
    baseLeft,
    baseRight,
  };
}

/**
 * Cauchy dispersion model relative to sodium D-line (589 nm) for realistic glass prism spectra.
 */
export function cauchyRefractiveIndex(n589: number, wavelengthNm: number, dispersionB = 11500): number {
  const base = Math.max(1.05, n589);
  const w = Math.max(380, Math.min(750, wavelengthNm));
  return base + dispersionB * (1 / (w * w) - 1 / (589 * 589));
}

export interface OpticalFibreResult {
  numericalAperture: number;
  acceptanceAngleDeg: number;
  criticalAngleDeg: number;
  wallIncidenceDeg: number;
  isGuidedByTIR: boolean;
  bounceCount: number;
  rayPoints: Vec2[];
}

/**
 * Step-index optical fibre ray tracing (core + cladding, repeated TIR).
 * Fibre axis lies along x in [0, length], y in [-coreRadius, +coreRadius].
 */
export function solveOpticalFibre(
  launchAngleDeg: number,
  nCore: number,
  nCladding: number,
  coreRadius = 0.72,
  length = 11.0
): OpticalFibreResult {
  const n1 = Math.max(1.1, nCore);
  const n2 = Math.max(1.0, Math.min(n1 - 0.01, nCladding));
  const na = Math.sqrt(Math.max(0, n1 * n1 - n2 * n2));
  const acceptanceAngleDeg = Math.asin(Math.min(1, na)) * RAD2DEG;
  const criticalAngleDeg = Math.asin(Math.min(1, n2 / n1)) * RAD2DEG;

  const theta0 = Math.max(0, Math.min(82, launchAngleDeg)) * DEG2RAD;
  const sinR0 = Math.min(0.999, Math.sin(theta0) / n1);
  const r0 = Math.asin(sinR0);
  const wallIncidenceDeg = 90 - r0 * RAD2DEG;
  const isGuidedByTIR = wallIncidenceDeg >= criticalAngleDeg;

  const rayPoints: Vec2[] = [];
  // Incident ray in air entering at x = 0, y = 0
  rayPoints.push({
    x: -2.4 * Math.cos(theta0),
    y: -2.4 * Math.sin(theta0),
  });
  rayPoints.push({ x: 0, y: 0 });

  let x = 0;
  let y = 0;
  let dirY = Math.sin(r0);
  const dirX = Math.max(0.05, Math.cos(r0));
  let bounceCount = 0;

  if (Math.abs(dirY) < 1e-4) {
    rayPoints.push({ x: length, y: 0 });
    rayPoints.push({ x: length + 2.4, y: 0 });
  } else {
    for (let step = 0; step < 36 && x < length; step++) {
      const targetY = dirY > 0 ? coreRadius : -coreRadius;
      const dxToWall = ((targetY - y) / dirY) * dirX;
      if (x + dxToWall >= length) {
        const remainingX = length - x;
        const endY = y + (remainingX / dirX) * dirY;
        rayPoints.push({ x: length, y: endY });
        // Exit into air
        const exitTheta = Math.asin(Math.min(0.999, n1 * Math.abs(dirY)));
        const exitSign = dirY >= 0 ? 1 : -1;
        rayPoints.push({
          x: length + 2.4 * Math.cos(exitTheta),
          y: endY + exitSign * 2.4 * Math.sin(exitTheta),
        });
        break;
      }

      x += dxToWall;
      y = targetY;
      rayPoints.push({ x, y });

      if (!isGuidedByTIR) {
        // Refracts out through cladding (lossy leaky ray!)
        const sinRefClad = Math.min(0.999, (n1 / n2) * Math.sin(wallIncidenceDeg * DEG2RAD));
        const cladRefAngle = Math.asin(sinRefClad);
        const outSign = dirY > 0 ? 1 : -1;
        rayPoints.push({
          x: x + 2.2 * Math.sin(cladRefAngle),
          y: y + outSign * 2.2 * Math.cos(cladRefAngle),
        });
        break;
      }

      bounceCount++;
      dirY = -dirY;
    }
  }

  return {
    numericalAperture: na,
    acceptanceAngleDeg,
    criticalAngleDeg,
    wallIncidenceDeg,
    isGuidedByTIR,
    bounceCount,
    rayPoints,
  };
}

export interface ApparentDepthResult {
  realDepth: number;
  apparentDepth: number;
  normalShift: number;
  angleInMediumDeg: number;
  angleInAirDeg: number;
  isTIR: boolean;
}

export function solveApparentDepth(
  realDepth: number,
  nMedium: number,
  nObserver = 1.0,
  rayAngleInMediumDeg = 18
): ApparentDepthResult {
  const d = Math.max(0.5, realDepth);
  const n2 = Math.max(1.0, nMedium);
  const n1 = Math.max(1.0, nObserver);
  const apparentDepth = d * (n1 / n2);
  const normalShift = d - apparentDepth;

  const radIn = Math.max(2, Math.min(60, rayAngleInMediumDeg)) * DEG2RAD;
  const sinAir = (n2 / n1) * Math.sin(radIn);
  const isTIR = sinAir >= 1.0;
  const angleInAirDeg = isTIR ? 90 : Math.asin(sinAir) * RAD2DEG;

  return {
    realDepth: d,
    apparentDepth,
    normalShift,
    angleInMediumDeg: rayAngleInMediumDeg,
    angleInAirDeg,
    isTIR,
  };
}

export interface SphericalRefractionResult {
  u: number;
  v: number;
  magnification: number;
  atInfinity: boolean;
  nature: string;
  powerDiopters: number;
}

/**
 * Refraction at a single spherical interface: n2/v - n1/u = (n2 - n1)/R
 * All lengths in cm (Cartesian sign convention: u < 0 for real object on left).
 */
export function solveSphericalRefraction(
  u: number,
  n1: number,
  n2: number,
  R: number
): SphericalRefractionResult {
  const safeU = Math.abs(u) < 0.1 ? -0.1 : u;
  const safeR = Math.abs(R) < 0.5 ? (R >= 0 ? 0.5 : -0.5) : R;
  const rhs = (n2 - n1) / safeR + n1 / safeU;
  const atInfinity = Math.abs(rhs) < 1e-4;
  const v = atInfinity ? 9999 : n2 / rhs;
  const magnification = atInfinity ? 9999 : (n1 * v) / (n2 * safeU);
  const powerDiopters = ((n2 - n1) / safeR) * 100; // cm -> m^-1

  const nature = atInfinity
    ? 'Parallel Rays (Image at ∞)'
    : v > 0
      ? 'Real & Inverted (in Medium 2)'
      : 'Virtual & Erect (in Medium 1)';

  return { u: safeU, v, magnification, atInfinity, nature, powerDiopters };
}

export interface MultiMediumResult {
  theta1Deg: number;
  theta2Deg: number;
  theta3Deg: number;
  snellInvariant: number;
  tirAtBoundary12: boolean;
  tirAtBoundary23: boolean;
}

export function solveMultiMedium(
  angleIDeg: number,
  n1: number,
  n2: number,
  n3: number
): MultiMediumResult {
  const t1 = Math.max(0, Math.min(82, angleIDeg));
  const inv = n1 * Math.sin(t1 * DEG2RAD);
  const sin2 = inv / Math.max(1.0, n2);
  const tirAtBoundary12 = sin2 >= 1.0;
  const t2 = tirAtBoundary12 ? t1 : Math.asin(sin2) * RAD2DEG;

  const sin3 = inv / Math.max(1.0, n3);
  const tirAtBoundary23 = tirAtBoundary12 || sin3 >= 1.0;
  const t3 = tirAtBoundary23 ? t2 : Math.asin(sin3) * RAD2DEG;

  return {
    theta1Deg: t1,
    theta2Deg: t2,
    theta3Deg: t3,
    snellInvariant: inv,
    tirAtBoundary12,
    tirAtBoundary23,
  };
}

// ============================================================================
// 2. MIRRORS (PLANE, CONCAVE, CONVEX & INCLINED DUAL MIRRORS)
// ============================================================================

export interface MirrorResult {
  u: number;
  v: number;
  f: number;
  R: number;
  magnification: number;
  imageHeight: number;
  atInfinity: boolean;
  isReal: boolean;
  nature: string;
}

/**
 * Spherical mirror equation (Cartesian sign convention): 1/v + 1/u = 1/f = 2/R, m = -v/u.
 * Concave mirror: f < 0, R < 0. Convex mirror: f > 0, R > 0. Real object: u < 0.
 */
export function solveSphericalMirror(
  u: number,
  f: number,
  objectHeight: number
): MirrorResult {
  const safeU = Math.abs(u) < 0.1 ? -0.1 : u;
  const safeF = Math.abs(f) < 0.1 ? (f < 0 ? -0.1 : 0.1) : f;
  const invV = 1 / safeF - 1 / safeU;
  const atInfinity = Math.abs(invV) < 1e-4;
  const v = atInfinity ? 9999 : 1 / invV;
  const magnification = atInfinity ? 9999 : -v / safeU;
  const imageHeight = atInfinity ? 9999 : magnification * objectHeight;
  const isReal = !atInfinity && v < 0;

  let nature = 'Image at Infinity (Parallel Rays)';
  if (!atInfinity) {
    const orient = magnification < 0 ? 'Inverted' : 'Erect';
    const size =
      Math.abs(Math.abs(magnification) - 1) < 0.04
        ? 'Same Size'
        : Math.abs(magnification) > 1
          ? 'Magnified'
          : 'Diminished';
    nature = `${isReal ? 'Real' : 'Virtual'}, ${orient} & ${size}`;
  }

  return {
    u: safeU,
    v,
    f: safeF,
    R: 2 * safeF,
    magnification,
    imageHeight,
    atInfinity,
    isReal,
    nature,
  };
}

export interface InclinedMirrorImage {
  x: number;
  y: number;
  angleDeg: number;
  order: number;
}

export interface InclinedMirrorsResult {
  thetaDeg: number;
  ratio360OverTheta: number;
  imageCount: number;
  images: InclinedMirrorImage[];
}

/**
 * Multiple reflections between two plane mirrors inclined at angle θ.
 * Follows NCERT / JEE exact circle-of-images construction.
 */
export function solveInclinedMirrors(
  thetaDeg: number,
  radius = 3.2,
  symmetric = true
): InclinedMirrorsResult {
  const theta = Math.max(20, Math.min(180, thetaDeg));
  const m = 360 / theta;
  const mInt = Math.round(m);
  const isExactInteger = Math.abs(m - mInt) < 1e-4;

  let imageCount: number;
  if (isExactInteger) {
    if (mInt % 2 === 0) {
      imageCount = mInt - 1;
    } else {
      imageCount = symmetric ? mInt - 1 : mInt;
    }
  } else {
    imageCount = Math.floor(m);
  }

  const alpha = symmetric ? theta / 2 : theta * 0.38;
  const beta = theta - alpha;
  const images: InclinedMirrorImage[] = [];

  // Mirror 1 lies along +x (angle 0), Mirror 2 along angle +theta.
  // Object at angle alpha between them.
  // Images from Mirror 1 reflections sit at negative angles, Mirror 2 at angles > theta.
  const seenAngles: number[] = [];
  const pushUnique = (angDeg: number, order: number) => {
    const norm = ((angDeg % 360) + 360) % 360;
    // Skip if coincides with object
    if (Math.abs(norm - alpha) < 1.0) return;
    if (seenAngles.some((a) => Math.min(Math.abs(a - norm), 360 - Math.abs(a - norm)) < 1.5)) {
      return;
    }
    seenAngles.push(norm);
    const rad = norm * DEG2RAD;
    images.push({
      x: radius * Math.cos(rad),
      y: radius * Math.sin(rad),
      angleDeg: norm,
      order,
    });
  };

  // Iterative successive reflections across Mirror 1 (0°) and Mirror 2 (θ°)
  let curA = alpha; // reflect across M1 first -> -alpha
  for (let k = 1; k <= 18; k++) {
    const nextAng = k % 2 === 1 ? -curA : 2 * theta - curA;
    if (k % 2 === 1 && curA >= 180) break;
    if (k % 2 === 0 && curA <= theta - 180) break;
    // Check image lies behind reflecting mirror
    const distFromM1 = Math.abs(nextAng);
    if (distFromM1 >= 180 && nextAng < 0) break;
    if (nextAng - theta >= 180 && nextAng > theta) break;
    pushUnique(nextAng, k);
    curA = nextAng;
    if (images.length >= imageCount) break;
  }

  let curB = alpha; // reflect across M2 first -> 2θ - alpha
  for (let k = 1; k <= 18; k++) {
    const nextAng = k % 2 === 1 ? 2 * theta - curB : -curB;
    if (nextAng - theta >= 180 && nextAng > theta) break;
    if (-nextAng >= 180 && nextAng < 0) break;
    pushUnique(nextAng, k);
    curB = nextAng;
    if (images.length >= imageCount) break;
  }

  // Ensure displayed circle images never exceed analytical imageCount
  const finalImages = images.slice(0, Math.max(1, imageCount));

  return {
    thetaDeg: theta,
    ratio360OverTheta: m,
    imageCount,
    images: finalImages,
  };
}

// ============================================================================
// 3. LENSES, LENS MAKER'S, TWO-LENS COMBINATIONS, INSTRUMENTS & HUMAN EYE
// ============================================================================

export interface ThinLensResult {
  u: number;
  v: number;
  f: number;
  magnification: number;
  imageHeight: number;
  powerDiopters: number;
  atInfinity: boolean;
  isReal: boolean;
  nature: string;
}

export function solveThinLens(u: number, f: number, objectHeight: number): ThinLensResult {
  const safeU = Math.abs(u) < 0.1 ? -0.1 : u;
  const safeF = Math.abs(f) < 0.1 ? (f >= 0 ? 0.1 : -0.1) : f;
  const invV = 1 / safeF + 1 / safeU;
  const atInfinity = Math.abs(invV) < 1e-4;
  const v = atInfinity ? 9999 : 1 / invV;
  const magnification = atInfinity ? 9999 : v / safeU;
  const imageHeight = atInfinity ? 9999 : magnification * objectHeight;
  const powerDiopters = 100 / safeF;
  const isReal = !atInfinity && v > 0;

  let nature = 'At Focus (Image at ∞)';
  if (!atInfinity) {
    const orient = magnification < 0 ? 'Inverted' : 'Erect';
    const size =
      Math.abs(Math.abs(magnification) - 1) < 0.04
        ? 'Same Size'
        : Math.abs(magnification) > 1
          ? 'Magnified'
          : 'Diminished';
    nature = `${isReal ? 'Real' : 'Virtual'}, ${orient} & ${size}`;
  }

  return {
    u: safeU,
    v,
    f: safeF,
    magnification,
    imageHeight,
    powerDiopters,
    atInfinity,
    isReal,
    nature,
  };
}

export interface LensMakerResult {
  focalLengthCm: number;
  powerDiopters: number;
  relativeIndex: number;
  lensType: string;
}

/**
 * Lens Maker's Formula: 1/f = (n_lens / n_med - 1) * (1/R1 - 1/R2)
 * Lengths in cm; Power in dioptres (m^-1).
 */
export function solveLensMaker(
  nLens: number,
  nMedium: number,
  R1Cm: number,
  R2Cm: number
): LensMakerResult {
  const nRel = Math.max(0.2, nLens) / Math.max(1.0, nMedium);
  const invR1 = Math.abs(R1Cm) < 0.1 ? 0 : 1 / R1Cm;
  const invR2 = Math.abs(R2Cm) < 0.1 ? 0 : 1 / R2Cm;
  const invF = (nRel - 1) * (invR1 - invR2);
  const focalLengthCm = Math.abs(invF) < 1e-5 ? 9999 : 1 / invF;
  const powerDiopters = invF * 100;

  const lensType =
    Math.abs(invF) < 1e-5
      ? 'Zero Power (Plane Plate)'
      : focalLengthCm > 0
        ? 'Converging Lens (+P)'
        : 'Diverging Lens (-P)';

  return { focalLengthCm, powerDiopters, relativeIndex: nRel, lensType };
}

export interface TwoLensComboResult {
  fEqCm: number;
  powerEqDiopters: number;
  p1Diopters: number;
  p2Diopters: number;
  v1Cm: number;
  u2Cm: number;
  v2Cm: number;
  totalMagnification: number;
  finalImageHeight: number;
  isFinalReal: boolean;
}

/**
 * Two thin lenses of focal lengths f1, f2 separated by distance d (all in cm).
 * 1/F = 1/f1 + 1/f2 - d/(f1*f2)
 */
export function solveTwoLensCombination(
  f1: number,
  f2: number,
  d: number,
  u1: number,
  objectHeight: number
): TwoLensComboResult {
  const sf1 = Math.abs(f1) < 0.5 ? (f1 >= 0 ? 0.5 : -0.5) : f1;
  const sf2 = Math.abs(f2) < 0.5 ? (f2 >= 0 ? 0.5 : -0.5) : f2;
  const sd = Math.max(0, d);
  const su1 = Math.abs(u1) < 0.5 ? -0.5 : u1;

  const invFeq = 1 / sf1 + 1 / sf2 - sd / (sf1 * sf2);
  const fEqCm = Math.abs(invFeq) < 1e-5 ? 9999 : 1 / invFeq;
  const p1Diopters = 100 / sf1;
  const p2Diopters = 100 / sf2;
  const powerEqDiopters = invFeq * 100;

  // Stage 1: Lens 1 at x = -d/2
  const invV1 = 1 / sf1 + 1 / su1;
  const v1Cm = Math.abs(invV1) < 1e-4 ? 9999 : 1 / invV1;
  const m1 = Math.abs(invV1) < 1e-4 ? 1 : v1Cm / su1;

  // Stage 2: Lens 2 at x = +d/2, object distance u2 = v1 - d
  const u2Cm = Math.abs(invV1) < 1e-4 ? -9999 : v1Cm - sd;
  const invV2 = 1 / sf2 + (Math.abs(u2Cm) > 5000 ? 0 : 1 / u2Cm);
  const v2Cm = Math.abs(invV2) < 1e-4 ? 9999 : 1 / invV2;
  const m2 = Math.abs(u2Cm) < 0.1 ? 1 : Math.abs(invV2) < 1e-4 ? 1 : v2Cm / u2Cm;

  const totalMagnification = m1 * m2;
  const finalImageHeight = totalMagnification * objectHeight;

  return {
    fEqCm,
    powerEqDiopters,
    p1Diopters,
    p2Diopters,
    v1Cm,
    u2Cm,
    v2Cm,
    totalMagnification,
    finalImageHeight,
    isFinalReal: v2Cm > 0 && Math.abs(v2Cm) < 5000,
  };
}

export interface MicroscopeResult {
  voCm: number;
  ueCm: number;
  tubeLengthCm: number;
  mObjective: number;
  mEyepieceNear: number;
  mEyepieceNormal: number;
  totalMagNear: number;
  totalMagNormal: number;
}

/**
 * Compound Microscope (NCERT / JEE standard, near-point D = 25 cm).
 */
export function solveCompoundMicroscope(
  foCm: number,
  feCm: number,
  uoMagnitudeCm: number,
  D = 25
): MicroscopeResult {
  const fo = Math.max(0.5, foCm);
  const fe = Math.max(1.0, feCm);
  // Real magnified intermediate image requires |uo| > fo
  const uo = -Math.max(fo + 0.12, uoMagnitudeCm);
  const voCm = (uo * fo) / (uo + fo);
  const ueCm = (fe * D) / (fe + D); // eyepiece object distance for final image at -D
  const tubeLengthCm = voCm + ueCm;
  const mObjective = voCm / uo; // negative (inverted)
  const mEyepieceNear = 1 + D / fe;
  const mEyepieceNormal = D / fe;

  return {
    voCm,
    ueCm,
    tubeLengthCm,
    mObjective,
    mEyepieceNear,
    mEyepieceNormal,
    totalMagNear: mObjective * mEyepieceNear,
    totalMagNormal: mObjective * mEyepieceNormal,
  };
}

export interface TelescopeResult {
  magNormal: number;
  magNearPoint: number;
  tubeLengthNormalCm: number;
  tubeLengthNearCm: number;
  activeMag: number;
  activeTubeLengthCm: number;
}

/**
 * Refracting Astronomical Telescope (Normal Adjustment & Near-Point D = 25 cm).
 */
export function solveAstronomicalTelescope(
  foCm: number,
  feCm: number,
  nearPointMode: boolean,
  D = 25
): TelescopeResult {
  const fo = Math.max(10, foCm);
  const fe = Math.max(1, feCm);
  const magNormal = -fo / fe;
  const magNearPoint = -(fo / fe) * (1 + fe / D);
  const tubeLengthNormalCm = fo + fe;
  const tubeLengthNearCm = fo + (fe * D) / (fe + D);

  return {
    magNormal,
    magNearPoint,
    tubeLengthNormalCm,
    tubeLengthNearCm,
    activeMag: nearPointMode ? magNearPoint : magNormal,
    activeTubeLengthCm: nearPointMode ? tubeLengthNearCm : tubeLengthNormalCm,
  };
}

export interface HumanEyeResult {
  modeName: string;
  retinaAxialCm: number;
  uncorrectedFocusCm: number;
  correctedFocusCm: number;
  focusErrorMm: number;
  correctivePowerDiopters: number;
  correctiveFocalLengthCm: number;
  lensKind: string;
  crystallineCurvature: number; // 0 (relaxed) to 1 (max accommodation)
}

/**
 * Schematic Human Eye Optics Model (axial optical distance = 2.5 cm, standard power = 40 D relaxed).
 * mode: 0 = Normal Eye, 1 = Myopia, 2 = Hypermetropia, 3 = Presbyopia
 */
export function solveHumanEye(
  mode: number,
  objectDistCm: number,
  defectSeverityDiopters: number,
  correctionOn: boolean
): HumanEyeResult {
  const retinaAxialCm = 2.5; // 25 mm optical depth
  const uCm = Math.max(18, Math.min(500, objectDistCm));
  const sev = Math.max(0.5, Math.min(4.5, defectSeverityDiopters));
  const P_base = 100 / retinaAxialCm; // 40 D
  const P_needed = P_base + 100 / uCm;

  let modeName = 'Normal Emmetropic Eye';
  let P_eye_uncorrected = P_needed;
  let correctivePowerDiopters = 0;
  let lensKind = 'None Required';
  let crystallineCurvature = Math.min(1, Math.max(0, (100 / uCm) / 4.0));

  if (mode === 1) {
    // Myopia: excessive converging power / elongated eyeball -> focuses BEFORE retina
    modeName = 'Myopia (Nearsightedness)';
    P_eye_uncorrected = P_base + sev + Math.min(2.0, 100 / uCm);
    correctivePowerDiopters = -sev;
    lensKind = 'Concave (Diverging) Lens';
    crystallineCurvature = 0.2;
  } else if (mode === 2) {
    // Hypermetropia: insufficient power / shortened eyeball -> focuses BEHIND retina
    modeName = 'Hypermetropia (Farsightedness)';
    P_eye_uncorrected = Math.max(P_base - sev, P_needed - sev);
    correctivePowerDiopters = +sev;
    lensKind = 'Convex (Converging) Lens';
    crystallineCurvature = 0.85;
  } else if (mode === 3) {
    // Presbyopia: loss of ciliary accommodation for near vision
    modeName = 'Presbyopia (Bifocal Correction)';
    const maxAccomm = Math.max(0.5, 4.0 - sev * 0.75);
    const accommDemand = 100 / uCm;
    const deficit = Math.max(0, accommDemand - maxAccomm);
    P_eye_uncorrected = P_base + Math.min(accommDemand, maxAccomm);
    correctivePowerDiopters = Math.max(0.75, Math.min(3.5, deficit > 0.1 ? deficit : sev * 0.65));
    lensKind = 'Bifocal / Progressive (+Add)';
    crystallineCurvature = 0.35;
  }

  const invV_uncorr = Math.max(5, P_eye_uncorrected - 100 / uCm);
  const uncorrectedFocusCm = 100 / invV_uncorr;

  const P_total = P_eye_uncorrected + (correctionOn ? correctivePowerDiopters : 0);
  const invV_corr = Math.max(5, P_total - 100 / uCm);
  const correctedFocusCm = correctionOn && mode > 0 ? retinaAxialCm : 100 / invV_corr;
  const activeFocus = correctionOn ? correctedFocusCm : uncorrectedFocusCm;
  const focusErrorMm = (activeFocus - retinaAxialCm) * 10;

  return {
    modeName,
    retinaAxialCm,
    uncorrectedFocusCm,
    correctedFocusCm,
    focusErrorMm,
    correctivePowerDiopters,
    correctiveFocalLengthCm:
      Math.abs(correctivePowerDiopters) < 1e-4 ? 9999 : 100 / correctivePowerDiopters,
    lensKind,
    crystallineCurvature,
  };
}

// ============================================================================
// 4. WAVE OPTICS: HUYGENS, DIFFRACTION (SINGLE-SLIT & AIRY), SUPERPOSITION, MALUS
// ============================================================================

/**
 * High-accuracy Bessel function J1(x) (error < 1e-7 across all real x).
 */
export function besselJ1(x: number): number {
  const ax = Math.abs(x);
  const sign = x < 0 ? -1 : 1;
  if (ax < 1e-8) return 0.5 * x;

  if (ax < 8.0) {
    // Standard minimax rational polynomial approximation (Abramowitz & Stegun / Numerical Recipes)
    const y = x * x;
    const ans1 =
      x *
      (72362614232.0 +
        y *
          (-7895059235.0 +
            y *
              (242396853.1 +
                y * (-2972611.439 + y * (15704.4826 + y * -30.16036606)))));
    const ans2 =
      144725228442.0 +
      y *
        (2300535178.0 +
          y *
            (18583304.74 +
              y * (99447.43394 + y * (376.9991397 + y * 1.0))));
    return ans1 / ans2;
  }

  const z = 8.0 / ax;
  const y = z * z;
  const xx = ax - 2.356194491;
  const ans1 =
    1.0 +
    y *
      (0.183105e-2 +
        y *
          (-0.3516396496e-4 +
            y * (0.2457520174e-5 + y * -0.240337019e-6)));
  const ans2 =
    0.04687499995 +
    y *
      (-0.2002690873e-3 +
        y *
          (0.8449199096e-5 +
            y * (-0.88228987e-6 + y * 0.105787412e-6)));
  return sign * Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * ans1 - z * Math.sin(xx) * ans2);
}

export interface SingleSlitDiffractionResult {
  normalizedIntensity: number;
  alphaRad: number;
  centralMaxWidthMm: number;
  firstMinPosMm: number;
  angularHalfWidthDeg: number;
}

/**
 * Single-Slit Fraunhofer Diffraction:
 *   a sin(θ) = n λ  (minima)
 *   I(θ) = I0 * (sin α / α)^2,  α = (π a sin θ) / λ
 */
export function solveSingleSlitDiffraction(
  yMm: number,
  slitWidthMm: number,
  wavelengthNm: number,
  screenDistM: number
): SingleSlitDiffractionResult {
  const a = Math.max(0.02, slitWidthMm) * 1e-3;
  const lam = Math.max(380, Math.min(750, wavelengthNm)) * 1e-9;
  const D = Math.max(0.2, screenDistM);
  const y = yMm * 1e-3;

  const sinTheta = y / Math.hypot(D, y);
  const alphaRad = (Math.PI * a * sinTheta) / lam;
  const sinc = Math.abs(alphaRad) < 1e-6 ? 1 : Math.sin(alphaRad) / alphaRad;
  const normalizedIntensity = sinc * sinc;

  const firstMinPosMm = ((lam * D) / a) * 1000;
  const centralMaxWidthMm = 2 * firstMinPosMm;
  const angularHalfWidthDeg = Math.asin(Math.min(1, lam / a)) * RAD2DEG;

  return {
    normalizedIntensity,
    alphaRad,
    centralMaxWidthMm,
    firstMinPosMm,
    angularHalfWidthDeg,
  };
}

export interface CircularApertureResult {
  normalizedIntensity: number;
  airyRadiusMm: number;
  rayleighAngleMrad: number;
}

/**
 * Circular Aperture Airy Disk Diffraction:
 *   I(θ) = I0 * [ 2 J1(x) / x ]^2,  x = (π D_ap sin θ) / λ
 *   First dark ring: sin θ_1 = 1.22 λ / D_ap
 */
export function solveCircularApertureDiffraction(
  rMm: number,
  apertureDiameterMm: number,
  wavelengthNm: number,
  screenDistM: number
): CircularApertureResult {
  const dAp = Math.max(0.05, apertureDiameterMm) * 1e-3;
  const lam = Math.max(380, Math.min(750, wavelengthNm)) * 1e-9;
  const D = Math.max(0.2, screenDistM);
  const r = Math.abs(rMm) * 1e-3;

  const sinTheta = r / Math.hypot(D, r);
  const x = (Math.PI * dAp * sinTheta) / lam;
  const ratio = x < 1e-5 ? 1 : (2 * besselJ1(x)) / x;
  const normalizedIntensity = ratio * ratio;

  const airyRadiusMm = (1.22 * (lam * D) / dAp) * 1000;
  const rayleighAngleMrad = (1.22 * (lam / dAp)) * 1000;

  return { normalizedIntensity, airyRadiusMm, rayleighAngleMrad };
}

export interface SuperpositionResult {
  resultantAmplitude: number;
  resultantPhaseDeg: number;
  resultantIntensity: number;
  maxIntensity: number;
  minIntensity: number;
  visibility: number;
  pathDiffNm: number;
  pathDiffWavelengths: number;
  regime: string;
}

/**
 * Coherent Two-Wave Superposition:
 *   y = A1 sin(kx - ωt) + A2 sin(kx - ωt + φ)
 *   A_R = sqrt(A1^2 + A2^2 + 2 A1 A2 cos φ)
 *   I_R = I1 + I2 + 2 sqrt(I1 I2) cos φ
 */
export function solveWaveSuperposition(
  A1: number,
  A2: number,
  phaseDiffDeg: number,
  wavelengthNm: number
): SuperpositionResult {
  const a1 = Math.max(0, A1);
  const a2 = Math.max(0, A2);
  const phiRad = phaseDiffDeg * DEG2RAD;
  const cosPhi = Math.cos(phiRad);
  const sinPhi = Math.sin(phiRad);

  const resultantAmplitude = Math.sqrt(Math.max(0, a1 * a1 + a2 * a2 + 2 * a1 * a2 * cosPhi));
  const resultantPhaseDeg = Math.atan2(a2 * sinPhi, a1 + a2 * cosPhi) * RAD2DEG;

  const I1 = a1 * a1;
  const I2 = a2 * a2;
  const resultantIntensity = Math.max(0, I1 + I2 + 2 * Math.sqrt(I1 * I2) * cosPhi);
  const maxIntensity = (a1 + a2) * (a1 + a2);
  const minIntensity = (a1 - a2) * (a1 - a2);
  const visibility =
    maxIntensity + minIntensity > 1e-6
      ? (maxIntensity - minIntensity) / (maxIntensity + minIntensity)
      : 0;

  const pathDiffWavelengths = phaseDiffDeg / 360;
  const pathDiffNm = pathDiffWavelengths * wavelengthNm;

  const mod360 = ((phaseDiffDeg % 360) + 360) % 360;
  let regime = 'Partial Interference';
  if (mod360 <= 12 || mod360 >= 348) {
    regime = 'Constructive Maximum (Δϕ = 2nπ)';
  } else if (Math.abs(mod360 - 180) <= 12) {
    regime = 'Destructive Minimum (Δϕ = (2n+1)π)';
  }

  return {
    resultantAmplitude,
    resultantPhaseDeg,
    resultantIntensity,
    maxIntensity,
    minIntensity,
    visibility,
    pathDiffNm,
    pathDiffWavelengths,
    regime,
  };
}

export interface HuygensWavefrontResult {
  angleIDeg: number;
  angleRDeg: number;
  v1OverC: number;
  v2OverC: number;
  velocityRatio: number;
  wavelengthRatio: number;
  isTIR: boolean;
}

export function solveHuygensRefraction(
  angleIDeg: number,
  n1: number,
  n2: number
): HuygensWavefrontResult {
  const safeN1 = Math.max(1.0, n1);
  const safeN2 = Math.max(1.0, n2);
  const iRad = Math.max(0, Math.min(80, angleIDeg)) * DEG2RAD;
  const sinR = (safeN1 / safeN2) * Math.sin(iRad);
  const isTIR = sinR >= 1.0;
  const angleRDeg = isTIR ? angleIDeg : Math.asin(sinR) * RAD2DEG;

  return {
    angleIDeg,
    angleRDeg,
    v1OverC: 1 / safeN1,
    v2OverC: 1 / safeN2,
    velocityRatio: safeN1 / safeN2, // v2 / v1 = n1 / n2
    wavelengthRatio: safeN1 / safeN2, // λ2 / λ1 = n1 / n2
    isTIR,
  };
}
