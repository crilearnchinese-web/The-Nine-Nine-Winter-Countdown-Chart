import {
  BLOSSOM_BLUEPRINTS,
  LEGACY_PIGMENT_MAP,
  PIGMENT_MAP,
  PIGMENTS,
  PORTRAIT_BLOSSOM_BLUEPRINTS,
  SCROLL_BACKDROP_SRC,
} from '../constants/xiaoHanData';
import {
  GestureKind,
  Particle,
  PetalState,
  PigmentId,
  TrailPoint,
} from '../types/xiaoHan';

export interface PaperRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScrollGeometry {
  scrollRect: PaperRect;
  paperRect: PaperRect;
  baseRadius: number;
  isPortrait: boolean;
}

export interface HitPetalResult {
  petal: PetalState;
  cx: number;
  cy: number;
  localOffset: { x: number; y: number };
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  petals: PetalState[];
  paintedCount: number;
  hoveredPetalId: number | null;
  suggestedPetalId: number | null;
  cursor: { x: number; y: number; active: boolean };
  gesture: GestureKind;
  pinchHoldProgress: number; // 0..1 dwell/pinch visual cue
  activePigment: PigmentId;
  particles: Particle[];
  trail: TrailPoint[];
  backdropImg: HTMLImageElement | null;
  windImpulse: number; // 0..1 gentle branch sway
}

// Crop region inside the generated 16:9 image (xuan_scroll_backdrop)
const IMG_CROP = {
  sx: 0.06,
  sy: 0.10,
  sw: 0.88,
  sh: 0.80,
};

// Exact inner blank Xuan paper bounds relative to IMG_CROP
const PAPER_IN_CROP = {
  left: (0.215 - IMG_CROP.sx) / IMG_CROP.sw,
  right: (0.785 - IMG_CROP.sx) / IMG_CROP.sw,
  top: (0.308 - IMG_CROP.sy) / IMG_CROP.sh,
  bottom: (0.782 - IMG_CROP.sy) / IMG_CROP.sh,
};

function isPortraitRect(paperRect: PaperRect): boolean {
  return paperRect.h > paperRect.w * 1.05;
}

function getBlueprintsForRect(paperRect: PaperRect) {
  return isPortraitRect(paperRect) ? PORTRAIT_BLOSSOM_BLUEPRINTS : BLOSSOM_BLUEPRINTS;
}

export function getScrollGeometry(width: number, height: number): ScrollGeometry {
  const isPortrait = width < height * 0.92;

  if (isPortrait) {
    const sideMargin = Math.max(10, width * 0.032);
    const topReserve = Math.max(82, Math.min(116, height * 0.115));
    const bottomReserve = Math.max(114, Math.min(144, height * 0.145));

    const availW = Math.max(220, width - sideMargin * 2);
    const availH = Math.max(300, height - topReserve - bottomReserve);

    const scrollW = Math.min(availW, 560, availH * 0.72);
    const scrollH = availH;
    const scrollX = (width - scrollW) * 0.5;
    const scrollY = topReserve + (availH - scrollH) * 0.5;

    const silkSide = Math.max(8, scrollW * 0.03);
    const silkTop = Math.max(18, Math.min(30, scrollH * 0.04));
    const silkBottom = Math.max(42, Math.min(54, scrollH * 0.088));

    const paperX = scrollX + silkSide;
    const paperY = scrollY + silkTop;
    const paperW = scrollW - silkSide * 2;
    const paperH = scrollH - silkTop - silkBottom;

    const baseRadius = Math.min(paperW * 0.132, paperH * 0.086);

    return {
      scrollRect: { x: scrollX, y: scrollY, w: scrollW, h: scrollH },
      paperRect: { x: paperX, y: paperY, w: paperW, h: paperH },
      baseRadius,
      isPortrait: true,
    };
  }

  const cropAspect = (16 * IMG_CROP.sw) / (9 * IMG_CROP.sh); // ~1.955
  const maxW = width * 0.98;
  const maxH = height * 0.90;

  let scrollW = maxW;
  let scrollH = scrollW / cropAspect;

  if (scrollH > maxH) {
    scrollH = maxH;
    scrollW = scrollH * cropAspect;
  }

  const scrollX = (width - scrollW) * 0.5;
  const scrollY = (height - scrollH) * 0.5 + height * 0.01;

  const paperX = scrollX + scrollW * PAPER_IN_CROP.left;
  const paperY = scrollY + scrollH * PAPER_IN_CROP.top;
  const paperW = scrollW * (PAPER_IN_CROP.right - PAPER_IN_CROP.left);
  const paperH = scrollH * (PAPER_IN_CROP.bottom - PAPER_IN_CROP.top);

  const baseRadius = Math.min(paperW * 0.088, paperH * 0.145);

  return {
    scrollRect: { x: scrollX, y: scrollY, w: scrollW, h: scrollH },
    paperRect: { x: paperX, y: paperY, w: paperW, h: paperH },
    baseRadius,
    isPortrait: false,
  };
}

export function getBlossomCenter(
  blossomIndex: number,
  paperRect: PaperRect,
  time = 0,
  windImpulse = 0
): { x: number; y: number; radius: number } {
  const portrait = isPortraitRect(paperRect);
  const bp = getBlueprintsForRect(paperRect)[blossomIndex];
  const swayAmp = (0.002 + windImpulse * 0.009) * (0.6 + (portrait ? 1 - bp.ny : bp.nx) * 0.7);
  const swayX = Math.sin(time * 1.4 + bp.id * 0.9) * paperRect.w * swayAmp;
  const swayY = Math.cos(time * 1.1 + bp.id * 1.3) * paperRect.h * swayAmp * 0.5;

  const radius = portrait
    ? Math.min(paperRect.w * 0.132, paperRect.h * 0.086) * (bp.radiusScale / 0.142)
    : Math.min(paperRect.w * 0.086, paperRect.h * 0.148) * (bp.radiusScale / 0.088);
  return {
    x: paperRect.x + bp.nx * paperRect.w + swayX,
    y: paperRect.y + bp.ny * paperRect.h + swayY,
    radius,
  };
}

export function getPetalCenter(
  petal: PetalState,
  paperRect: PaperRect,
  time = 0,
  windImpulse = 0
): { x: number; y: number; radius: number } {
  const center = getBlossomCenter(petal.blossomIndex, paperRect, time, windImpulse);
  const dist = center.radius * 0.62 * petal.lengthScale;
  return {
    x: center.x + Math.cos(petal.angle) * dist,
    y: center.y + Math.sin(petal.angle) * dist,
    radius: center.radius,
  };
}

export function findPetalAtPoint(
  px: number,
  py: number,
  paperRect: PaperRect,
  petals: PetalState[],
  time = 0,
  windImpulse = 0
): HitPetalResult | null {
  let best: HitPetalResult | null = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < petals.length; i++) {
    const petal = petals[i];
    const center = getBlossomCenter(petal.blossomIndex, paperRect, time, windImpulse);
    const petalLen = center.radius * petal.lengthScale;
    const petalMidX = center.x + Math.cos(petal.angle) * petalLen * 0.60;
    const petalMidY = center.y + Math.sin(petal.angle) * petalLen * 0.60;

    const dx = px - petalMidX;
    const dy = py - petalMidY;
    const distSq = dx * dx + dy * dy;
    const hitRadius = center.radius * 0.36;

    if (distSq <= hitRadius * hitRadius && distSq < bestDistSq) {
      bestDistSq = distSq;
      best = {
        petal,
        cx: petalMidX,
        cy: petalMidY,
        localOffset: {
          x: Math.max(-1, Math.min(1, dx / hitRadius)),
          y: Math.max(-1, Math.min(1, dy / hitRadius)),
        },
      };
    }
  }

  return best;
}

function drawDeskAndScrollBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  geom: ScrollGeometry,
  backdropImg: HTMLImageElement | null,
  paintedCount: number
) {
  // Warm rosewood tabletop base
  const deskGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    width * 0.15,
    width * 0.5,
    height * 0.5,
    width * 0.78
  );
  deskGrad.addColorStop(0, '#2A1F18');
  deskGrad.addColorStop(1, '#140E0B');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, 0, width, height);

  if (geom.isPortrait) {
    const { scrollRect, paperRect } = geom;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.58)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;

    // Pale blue-celadon silk hanging-scroll mount (立轴)
    const silkGrad = ctx.createLinearGradient(
      scrollRect.x,
      scrollRect.y,
      scrollRect.x + scrollRect.w,
      scrollRect.y + scrollRect.h
    );
    silkGrad.addColorStop(0, '#C0CEC6');
    silkGrad.addColorStop(0.5, '#AEC0B8');
    silkGrad.addColorStop(1, '#BCCAC2');
    ctx.fillStyle = silkGrad;
    ctx.beginPath();
    ctx.roundRect(scrollRect.x, scrollRect.y, scrollRect.w, scrollRect.h, 3);
    ctx.fill();
    ctx.restore();

    // Subtle vertical woven-silk border sheen lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(scrollRect.x + 2, scrollRect.y + 4, scrollRect.w - 4, scrollRect.h - 8);

    // Inner Xuan paper backing (aspect-preserving cover crop so texture never stretches)
    if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
      const iw = backdropImg.naturalWidth;
      const ih = backdropImg.naturalHeight;
      const srcX = iw * 0.215;
      const srcY = ih * 0.308;
      const srcW = iw * 0.57;
      const srcH = ih * 0.474;
      const srcAspect = srcW / srcH;
      const dstAspect = paperRect.w / paperRect.h;

      let cropX = srcX;
      let cropY = srcY;
      let cropW = srcW;
      let cropH = srcH;

      if (srcAspect > dstAspect) {
        cropW = srcH * dstAspect;
        cropX = srcX + (srcW - cropW) * 0.5;
      } else {
        cropH = srcW / dstAspect;
        cropY = srcY + (srcH - cropH) * 0.5;
      }

      ctx.drawImage(
        backdropImg,
        cropX,
        cropY,
        cropW,
        cropH,
        paperRect.x,
        paperRect.y,
        paperRect.w,
        paperRect.h
      );
    } else {
      ctx.fillStyle = '#EFE6D5';
      ctx.fillRect(paperRect.x, paperRect.y, paperRect.w, paperRect.h);
    }

    // Crisp silk mounting hairline around Xuan paper
    ctx.strokeStyle = 'rgba(92, 82, 66, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(paperRect.x, paperRect.y, paperRect.w, paperRect.h);

    // Top & bottom rosewood hanging scroll rollers with subtle bronze caps
    const rodH = Math.max(8, Math.min(12, scrollRect.h * 0.018));
    const drawRoller = (ry: number) => {
      const rodGrad = ctx.createLinearGradient(0, ry, 0, ry + rodH);
      rodGrad.addColorStop(0, '#5E4332');
      rodGrad.addColorStop(0.35, '#3E2A1E');
      rodGrad.addColorStop(1, '#1E140E');
      ctx.fillStyle = rodGrad;
      ctx.beginPath();
      ctx.roundRect(scrollRect.x - 8, ry, scrollRect.w + 16, rodH, rodH * 0.4);
      ctx.fill();

      ctx.fillStyle = '#9E7F4A';
      ctx.beginPath();
      ctx.roundRect(scrollRect.x - 10, ry + 1, 7, rodH - 2, 2);
      ctx.roundRect(scrollRect.x + scrollRect.w + 3, ry + 1, 7, rodH - 2, 2);
      ctx.fill();
    };
    drawRoller(scrollRect.y - rodH * 0.55);
    drawRoller(scrollRect.y + scrollRect.h - rodH * 0.45);
    ctx.restore();
  } else if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    const iw = backdropImg.naturalWidth;
    const ih = backdropImg.naturalHeight;
    const { scrollRect } = geom;

    ctx.save();
    // Soft table shadow under the scroll
    ctx.shadowColor = 'rgba(0,0,0,0.58)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;

    ctx.drawImage(
      backdropImg,
      iw * IMG_CROP.sx,
      ih * IMG_CROP.sy,
      iw * IMG_CROP.sw,
      ih * IMG_CROP.sh,
      scrollRect.x,
      scrollRect.y,
      scrollRect.w,
      scrollRect.h
    );
    ctx.restore();
  } else {
    // Graceful procedural silk + Xuan paper fallback
    const { scrollRect, paperRect } = geom;
    ctx.save();
    ctx.fillStyle = '#B8C4B8';
    ctx.fillRect(scrollRect.x, scrollRect.y, scrollRect.w, scrollRect.h);
    ctx.fillStyle = '#EFE6D5';
    ctx.fillRect(paperRect.x, paperRect.y, paperRect.w, paperRect.h);
    ctx.restore();
  }

  // Seasonal warmth transition across the paper (Winter frost -> Spring sun)
  const springRatio = paintedCount / 81;
  const { paperRect } = geom;
  ctx.save();
  if (springRatio < 0.5) {
    // Subtle crisp winter overcast vignette
    const winterAlpha = (1 - springRatio * 2) * 0.08;
    ctx.fillStyle = `rgba(176, 196, 212, ${winterAlpha.toFixed(3)})`;
    ctx.fillRect(paperRect.x, paperRect.y, paperRect.w, paperRect.h);
  } else {
    // Warm sunlit spring wash from upper right
    const warmAlpha = (springRatio - 0.5) * 2 * 0.14;
    const sunGrad = ctx.createRadialGradient(
      paperRect.x + paperRect.w * 0.85,
      paperRect.y + paperRect.h * 0.15,
      paperRect.w * 0.05,
      paperRect.x + paperRect.w * 0.55,
      paperRect.y + paperRect.h * 0.5,
      paperRect.w * 0.85
    );
    sunGrad.addColorStop(0, `rgba(246, 206, 128, ${warmAlpha.toFixed(3)})`);
    sunGrad.addColorStop(1, 'rgba(246, 206, 128, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(paperRect.x, paperRect.y, paperRect.w, paperRect.h);
  }
  ctx.restore();
}

function drawTaperedStroke(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  startW: number,
  endW: number,
  color: string,
  alpha = 1
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;

  const segments = 24;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const p0 = evalSpline(points, t0);
    const p1 = evalSpline(points, t1);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineWidth = startW + (endW - startW) * ((t0 + t1) * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function evalSpline(pts: { x: number; y: number }[], t: number): { x: number; y: number } {
  const n = pts.length - 1;
  const f = Math.max(0, Math.min(n - 0.0001, t * n));
  const idx = Math.floor(f);
  const localT = f - idx;
  const p0 = pts[Math.max(0, idx - 1)];
  const p1 = pts[idx];
  const p2 = pts[Math.min(n, idx + 1)];
  const p3 = pts[Math.min(n, idx + 2)];

  const tt = localT * localT;
  const ttt = tt * localT;

  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * localT +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * tt +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * ttt);
  const y =
    0.5 *
    (2 * p1.y +
      (-p0.y + p2.y) * localT +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * tt +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * ttt);

  return { x, y };
}

function drawPlumBranches(
  ctx: CanvasRenderingContext2D,
  paperRect: PaperRect,
  time: number,
  windImpulse: number
) {
  const p = (nx: number, ny: number) => ({
    x: paperRect.x + nx * paperRect.w,
    y: paperRect.y + ny * paperRect.h,
  });

  const portrait = isPortraitRect(paperRect);
  const blueprints = getBlueprintsForRect(paperRect);

  if (portrait) {
    const swayX = Math.sin(time * 1.4) * paperRect.w * (0.002 + windImpulse * 0.008);
    const mainTrunk = [
      p(0.50, 0.99),
      p(0.52, 0.87),
      p(0.45, 0.77),
      p(0.58, 0.68),
      p(0.43, 0.57),
      p(0.57, 0.45),
      p(0.46 + swayX * 0.0005, 0.34),
      p(0.56 + swayX * 0.0008, 0.21),
      p(0.62 + swayX * 0.001, 0.07),
    ];

    const baseThick = Math.max(7, paperRect.w * 0.036);
    drawTaperedStroke(ctx, mainTrunk, baseThick * 1.18, baseThick * 0.14, '#4B4037', 0.42);
    drawTaperedStroke(ctx, mainTrunk, baseThick * 0.86, baseThick * 0.09, '#231E1B', 0.92);

    // Side ascending & arching twigs connecting the blossoms gracefully
    const twigSets: { pts: [number, number][]; startW: number; endW: number }[] = [
      { pts: [[0.51, 0.85], [0.40, 0.82], [0.28, 0.77]], startW: 0.42, endW: 0.08 },
      { pts: [[0.52, 0.82], [0.62, 0.85], [0.74, 0.87]], startW: 0.36, endW: 0.07 },
      { pts: [[0.57, 0.69], [0.66, 0.70], [0.78, 0.69]], startW: 0.36, endW: 0.07 },
      { pts: [[0.44, 0.61], [0.35, 0.62], [0.24, 0.60]], startW: 0.34, endW: 0.07 },
      { pts: [[0.56, 0.49], [0.65, 0.51], [0.78, 0.52]], startW: 0.34, endW: 0.07 },
      { pts: [[0.45, 0.44], [0.35, 0.44], [0.23, 0.42]], startW: 0.32, endW: 0.06 },
      { pts: [[0.55, 0.35], [0.66, 0.33], [0.78, 0.31]], startW: 0.30, endW: 0.06 },
      { pts: [[0.47, 0.31], [0.38, 0.27], [0.31, 0.23]], startW: 0.28, endW: 0.06 },
      { pts: [[0.57, 0.20], [0.66, 0.14], [0.74, 0.09]], startW: 0.24, endW: 0.05 },
    ];
    twigSets.forEach((t) => {
      drawTaperedStroke(
        ctx,
        t.pts.map(([nx, ny]) => p(nx, ny)),
        baseThick * t.startW,
        baseThick * t.endW,
        '#2A2320',
        0.86
      );
    });

    for (let i = 0; i < blueprints.length; i++) {
      const bp = blueprints[i];
      const center = getBlossomCenter(i, paperRect, time, windImpulse);
      const attach = p(bp.branchAttach.nx, bp.branchAttach.ny);
      drawTaperedStroke(
        ctx,
        [attach, { x: (attach.x + center.x) * 0.5, y: (attach.y + center.y) * 0.5 }, { x: center.x, y: center.y }],
        baseThick * 0.16,
        baseThick * 0.06,
        '#2B2420',
        0.85
      );
    }

    const mossSpots = [
      [0.51, 0.89], [0.47, 0.78], [0.55, 0.69], [0.45, 0.59],
      [0.54, 0.47], [0.48, 0.36], [0.54, 0.24],
    ];
    ctx.save();
    mossSpots.forEach(([mx, my], idx) => {
      const pt = p(mx, my);
      ctx.beginPath();
      ctx.ellipse(
        pt.x,
        pt.y,
        baseThick * (0.14 + (idx % 3) * 0.04),
        baseThick * 0.11,
        idx * 0.7,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(30, 25, 22, 0.78)' : 'rgba(65, 58, 49, 0.55)';
      ctx.fill();
    });
    ctx.restore();
    return;
  }

  const swayY = Math.sin(time * 1.4) * paperRect.h * (0.002 + windImpulse * 0.007);

  // Main gnarled S-curved trunk from bottom-left to upper-right
  const mainTrunk = [
    p(0.05, 0.90),
    p(0.15, 0.72),
    p(0.27, 0.59),
    p(0.41, 0.54),
    p(0.54, 0.50),
    p(0.68, 0.44 + swayY * 0.0005),
    p(0.84, 0.31 + swayY * 0.001),
    p(0.91, 0.21 + swayY * 0.0012),
  ];

  const baseThick = Math.max(8, paperRect.h * 0.036);
  // Warm ink wash underlayer
  drawTaperedStroke(ctx, mainTrunk, baseThick * 1.18, baseThick * 0.14, '#4B4037', 0.42);
  // Deep pine-soot core stroke
  drawTaperedStroke(ctx, mainTrunk, baseThick * 0.85, baseThick * 0.09, '#231E1B', 0.92);

  // Secondary ascending branch (left-center upward)
  const upperLeftBranch = [
    p(0.26, 0.60),
    p(0.30, 0.45),
    p(0.37, 0.31),
    p(0.44, 0.18),
  ];
  drawTaperedStroke(ctx, upperLeftBranch, baseThick * 0.44, baseThick * 0.08, '#2A2320', 0.88);

  // Secondary descending branch (lower center)
  const lowerBranch = [
    p(0.42, 0.54),
    p(0.51, 0.63),
    p(0.61, 0.73),
    p(0.69, 0.81),
  ];
  drawTaperedStroke(ctx, lowerBranch, baseThick * 0.38, baseThick * 0.07, '#2A2320', 0.86);

  // Upper right high twig
  const upperRightBranch = [
    p(0.59, 0.47),
    p(0.64, 0.34),
    p(0.71, 0.20),
  ];
  drawTaperedStroke(ctx, upperRightBranch, baseThick * 0.34, baseThick * 0.06, '#2A2320', 0.86);

  // Lower right trailing twig
  const rightTwig = [
    p(0.69, 0.44),
    p(0.75, 0.54),
    p(0.83, 0.64),
  ];
  drawTaperedStroke(ctx, rightTwig, baseThick * 0.28, baseThick * 0.06, '#2A2320', 0.84);

  // Left-most short twig
  const leftTwig = [
    p(0.16, 0.70),
    p(0.19, 0.55),
    p(0.17, 0.38),
  ];
  drawTaperedStroke(ctx, leftTwig, baseThick * 0.30, baseThick * 0.06, '#2A2320', 0.84);

  // Connective short pedicels & blossom stems
  for (let i = 0; i < blueprints.length; i++) {
    const bp = blueprints[i];
    const center = getBlossomCenter(i, paperRect, time, windImpulse);
    const attach = p(bp.branchAttach.nx, bp.branchAttach.ny);
    drawTaperedStroke(
      ctx,
      [attach, { x: (attach.x + center.x) * 0.5, y: (attach.y + center.y) * 0.5 }, { x: center.x, y: center.y }],
      baseThick * 0.16,
      baseThick * 0.06,
      '#2B2420',
      0.85
    );
  }

  // Traditional ink moss dots (苔点) along older trunk nodes
  const mossSpots = [
    [0.14, 0.74], [0.16, 0.70], [0.23, 0.62], [0.29, 0.57],
    [0.39, 0.55], [0.47, 0.51], [0.56, 0.49], [0.64, 0.46],
    [0.32, 0.42], [0.53, 0.64],
  ];
  ctx.save();
  mossSpots.forEach(([mx, my], idx) => {
    const pt = p(mx, my);
    ctx.beginPath();
    ctx.ellipse(
      pt.x,
      pt.y,
      baseThick * (0.14 + (idx % 3) * 0.04),
      baseThick * 0.11,
      idx * 0.6,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(30, 25, 22, 0.78)' : 'rgba(65, 58, 49, 0.55)';
    ctx.fill();
  });
  ctx.restore();
}

function tracePetalPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  radius: number,
  lengthScale: number,
  widthScale: number
) {
  const len = radius * lengthScale;
  const halfW = radius * 0.255 * widthScale;
  const baseR = radius * 0.17;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.moveTo(baseR, -halfW * 0.22);
  ctx.bezierCurveTo(
    len * 0.36,
    -halfW * 1.16,
    len * 0.98,
    -halfW * 1.05,
    len,
    0
  );
  ctx.bezierCurveTo(
    len * 0.98,
    halfW * 1.05,
    len * 0.36,
    halfW * 1.16,
    baseR,
    halfW * 0.22
  );
  ctx.closePath();
  ctx.restore();
}

function drawBlossom(
  ctx: CanvasRenderingContext2D,
  blossomIndex: number,
  petals: PetalState[],
  paperRect: PaperRect,
  time: number,
  windImpulse: number,
  hoveredPetalId: number | null,
  suggestedPetalId: number | null,
  activePigment: PigmentId
) {
  const bp = getBlueprintsForRect(paperRect)[blossomIndex];
  const center = getBlossomCenter(blossomIndex, paperRect, time, windImpulse);
  const blossomPetals = petals.slice(blossomIndex * 9, blossomIndex * 9 + 9);
  const allColored = blossomPetals.every((p) => p.coloredBy !== null);

  // Draw Nine-Nine label next to each blossom (1st Nine..9th Nine)
  ctx.save();
  ctx.font = `600 ${Math.max(10.5, Math.round(center.radius * 0.25))}px "Fraunces", Georgia, serif`;
  ctx.fillStyle = allColored ? 'rgba(155, 38, 32, 0.88)' : 'rgba(65, 55, 48, 0.62)';
  ctx.textAlign = 'center';
  ctx.fillText(bp.nineLabel, center.x, center.y + center.radius * 1.24);
  ctx.restore();

  // Draw each of the 9 petals
  for (let i = 0; i < blossomPetals.length; i++) {
    const petal = blossomPetals[i];
    const isHovered = hoveredPetalId === petal.id;
    const isSuggested = suggestedPetalId === petal.id && petal.coloredBy === null;

    ctx.save();
    tracePetalPath(
      ctx,
      center.x,
      center.y,
      petal.angle,
      center.radius,
      petal.lengthScale,
      petal.widthScale
    );

    if (petal.coloredBy) {
      const safeId = LEGACY_PIGMENT_MAP[petal.coloredBy] || 'red';
      const pig = PIGMENT_MAP[safeId] || PIGMENTS[0];
      const prog = Math.min(1, Math.max(0.05, petal.bloomProgress));

      // Unpainted faint paper base underneath during early spread
      ctx.fillStyle = 'rgba(249, 245, 236, 0.9)';
      ctx.fill();

      // Clip inside petal and paint radial ink dispersion
      ctx.save();
      ctx.clip();

      const midR = center.radius * 0.62 * petal.lengthScale;
      const ox =
        center.x +
        Math.cos(petal.angle) * (midR + petal.spreadOrigin.x * center.radius * 0.22);
      const oy =
        center.y +
        Math.sin(petal.angle) * (midR + petal.spreadOrigin.y * center.radius * 0.22);

      const bloomR = center.radius * 1.15 * prog;
      const grad = ctx.createRadialGradient(ox, oy, bloomR * 0.08, ox, oy, bloomR);
      grad.addColorStop(0, pig.darkHex);
      grad.addColorStop(0.55, pig.hex);
      grad.addColorStop(0.92, pig.highlightHex);
      grad.addColorStop(1, 'rgba(249, 245, 236, 0)');

      ctx.globalAlpha = 0.92;
      ctx.fillStyle = grad;
      ctx.fillRect(
        center.x - center.radius * 1.3,
        center.y - center.radius * 1.3,
        center.radius * 2.6,
        center.radius * 2.6
      );

      // Subtle petal vein lines
      ctx.strokeStyle = pig.darkHex;
      ctx.globalAlpha = 0.28 * prog;
      ctx.lineWidth = Math.max(0.8, center.radius * 0.02);
      ctx.beginPath();
      ctx.moveTo(
        center.x + Math.cos(petal.angle) * center.radius * 0.22,
        center.y + Math.sin(petal.angle) * center.radius * 0.22
      );
      ctx.lineTo(
        center.x + Math.cos(petal.angle) * center.radius * 0.72 * petal.lengthScale,
        center.y + Math.sin(petal.angle) * center.radius * 0.72 * petal.lengthScale
      );
      ctx.stroke();
      ctx.restore();

      // Re-stroke crisp Gongbi ink outline
      tracePetalPath(
        ctx,
        center.x,
        center.y,
        petal.angle,
        center.radius,
        petal.lengthScale,
        petal.widthScale
      );
      ctx.strokeStyle = isHovered ? '#D99B26' : pig.strokeHex;
      ctx.lineWidth = isHovered ? 2.2 : 1.35;
      ctx.stroke();
    } else {
      // Unpainted "素梅" (blank white plum contour awaiting ink)
      ctx.fillStyle = isHovered
        ? 'rgba(255, 248, 236, 0.96)'
        : 'rgba(252, 248, 240, 0.78)';
      ctx.fill();

      if (isHovered) {
        const previewPig = PIGMENT_MAP[activePigment] || PIGMENTS[0];
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = previewPig.hex;
        ctx.fill();
        ctx.restore();
      } else if (isSuggested) {
        const pulse = 0.14 + Math.sin(time * 3.4) * 0.08;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#C83228';
        ctx.fill();
        ctx.restore();
      }

      ctx.strokeStyle = isHovered
        ? PIGMENT_MAP[activePigment].hex
        : isSuggested
          ? 'rgba(185, 43, 39, 0.72)'
          : 'rgba(42, 36, 32, 0.78)';
      ctx.lineWidth = isHovered ? 2.3 : isSuggested ? 1.65 : 1.25;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Central calyx & delicate plum stamens (花蕊)
  ctx.save();
  ctx.beginPath();
  ctx.arc(center.x, center.y, center.radius * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = allColored ? '#6E1E19' : '#EAE1D0';
  ctx.fill();
  ctx.strokeStyle = '#2B2420';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const stamenCount = 11;
  for (let s = 0; s < stamenCount; s++) {
    const a = bp.rotationOffset + (s * Math.PI * 2) / stamenCount;
    const r0 = center.radius * 0.14;
    const r1 = center.radius * (0.28 + (s % 2) * 0.07);
    ctx.beginPath();
    ctx.moveTo(center.x + Math.cos(a) * r0, center.y + Math.sin(a) * r0);
    ctx.lineTo(center.x + Math.cos(a) * r1, center.y + Math.sin(a) * r1);
    ctx.strokeStyle = allColored ? '#3B1814' : 'rgba(54, 45, 39, 0.65)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      center.x + Math.cos(a) * r1,
      center.y + Math.sin(a) * r1,
      Math.max(1.2, center.radius * 0.028),
      0,
      Math.PI * 2
    );
    ctx.fillStyle = allColored ? '#E2B44B' : 'rgba(130, 110, 82, 0.65)';
    ctx.fill();
  }
  ctx.restore();
}

function drawScrollCalligraphy(
  ctx: CanvasRenderingContext2D,
  paperRect: PaperRect
) {
  ctx.save();
  const portrait = isPortraitRect(paperRect);

  if (portrait) {
    const fontSize = Math.max(19, Math.min(28, Math.round(paperRect.w * 0.08)));
    const titleX = paperRect.x + Math.max(fontSize * 0.72, paperRect.w * 0.085);
    const titleY = paperRect.y + Math.max(fontSize * 1.05, paperRect.h * 0.068);
    const lineStep = fontSize * 1.08;
    ctx.font = `400 ${fontSize}px "Ma Shan Zheng", serif`;
    ctx.fillStyle = 'rgba(35, 30, 27, 0.84)';
    ctx.textAlign = 'center';

    const chars = ['九', '九', '消', '寒', '图'];
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, titleX, titleY + idx * lineStep);
    });

    const enFontSize = Math.max(9.5, Math.min(12, Math.round(fontSize * 0.42)));
    const enX = titleX + fontSize * 0.72;
    const enY = titleY - fontSize * 0.62;
    ctx.save();
    ctx.translate(enX, enY);
    ctx.rotate(Math.PI / 2);
    ctx.font = `500 ${enFontSize}px "Fraunces", Georgia, serif`;
    ctx.fillStyle = 'rgba(35, 30, 27, 0.62)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Nine-Nine Plum Scroll', 0, 0);
    ctx.restore();

    ctx.restore();
    return;
  }

  // Enlarged vertical Chinese title inscription at top-left of Xuan paper
  const fontSize = Math.max(24, Math.round(paperRect.h * 0.095));
  const titleX = paperRect.x + Math.max(fontSize * 0.85, paperRect.w * 0.048);
  const titleY = paperRect.y + paperRect.h * 0.16;
  const lineStep = fontSize * 1.12;
  ctx.font = `400 ${fontSize}px "Ma Shan Zheng", serif`;
  ctx.fillStyle = 'rgba(35, 30, 27, 0.84)';
  ctx.textAlign = 'center';

  const chars = ['九', '九', '消', '寒', '图'];
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, titleX, titleY + idx * lineStep);
  });

  // English title written beside the vertical calligraphy
  const enFontSize = Math.max(11, Math.round(fontSize * 0.34));
  const enX = titleX + fontSize * 0.76;
  const enY = titleY - fontSize * 0.70;
  ctx.save();
  ctx.translate(enX, enY);
  ctx.rotate(Math.PI / 2);
  ctx.font = `500 ${enFontSize}px "Fraunces", Georgia, serif`;
  ctx.fillStyle = 'rgba(35, 30, 27, 0.64)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Nine-Nine Plum Scroll', 0, 0);
  ctx.restore();

  ctx.restore();
}

function drawSilkInstructions(
  ctx: CanvasRenderingContext2D,
  scrollRect: PaperRect,
  paperRect: PaperRect,
  isPortrait: boolean
) {
  if (isPortrait) {
    const bandTop = paperRect.y + paperRect.h;
    const bandBottom = scrollRect.y + scrollRect.h;
    const bandH = bandBottom - bandTop;
    if (bandH < 24) return;

    const centerX = scrollRect.x + scrollRect.w * 0.5;
    const maxTextW = scrollRect.w - 22;
    const lineSize = Math.max(9.5, Math.min(11.5, Math.round(scrollRect.w * 0.029)));

    ctx.save();
    ctx.fillStyle = 'rgba(232, 240, 238, 0.48)';
    ctx.beginPath();
    ctx.roundRect(paperRect.x + 2, bandTop + 5, paperRect.w - 4, bandH - 12, 4);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${lineSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(28, 38, 40, 0.90)';
    ctx.fillText(
      'Tap: paint petal · Double-tap: full flower · Bar: color',
      centerX,
      bandTop + bandH * 0.34,
      maxTextW
    );
    ctx.fillStyle = 'rgba(148, 38, 36, 0.88)';
    ctx.fillText(
      'Peace sign: bloom · Fist: color · Wave: blow snow & close card',
      centerX,
      bandTop + bandH * 0.66,
      maxTextW
    );
    ctx.restore();
    return;
  }

  // Position cleanly inside the right pale blue-celadon silk brocade band of the scroll
  const panelLeft = scrollRect.x + scrollRect.w * 0.834;
  const panelRight = scrollRect.x + scrollRect.w * 0.962;
  const panelW = panelRight - panelLeft;
  if (panelW < 64) return;

  const centerX = panelLeft + panelW * 0.5;
  const maxTextW = Math.max(52, panelW - 14);
  const topY = paperRect.y;
  const bottomY = paperRect.y + paperRect.h;
  const panelH = bottomY - topY;

  const headingSize = Math.max(11, Math.min(14.5, Math.round(panelW * 0.098)));
  const labelSize = Math.max(9.5, Math.min(11.5, Math.round(panelW * 0.078)));
  const detailSize = Math.max(8.5, Math.min(10.5, Math.round(panelW * 0.068)));

  const items = [
    { label: 'Paint Petal', lines: ['Click / Pinch', 'or hold fingertip'] },
    { label: 'Full Flower', lines: ['Double-click flower', 'or peace sign (V)'] },
    { label: 'Switch Color', lines: ['Bottom bar', 'or close fist'] },
    { label: 'Blow Snow', lines: ['Wave open hand', 'to clear & sway'] },
    { label: 'Close Lore Card', lines: ['Click card / ×', 'or wave open hand'] },
  ];

  // Subtle translucent silk wash behind text for crystal-clear legibility on brocade pattern
  ctx.save();
  const blockH = Math.min(panelH * 0.96, Math.max(250, panelH * 0.93));
  const blockTop = topY + (panelH - blockH) * 0.5;

  ctx.fillStyle = 'rgba(232, 240, 238, 0.46)';
  ctx.beginPath();
  ctx.roundRect(panelLeft + 2, blockTop - 4, panelW - 4, blockH + 8, 6);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Heading
  const headingY = blockTop + headingSize * 1.05;
  ctx.font = `600 ${headingSize}px "Fraunces", Georgia, serif`;
  ctx.fillStyle = 'rgba(28, 38, 40, 0.92)';
  ctx.fillText('How to Paint', centerX, headingY, maxTextW);

  const dividerY = headingY + headingSize * 0.85;
  ctx.strokeStyle = 'rgba(42, 58, 60, 0.30)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(centerX - maxTextW * 0.36, dividerY);
  ctx.lineTo(centerX + maxTextW * 0.36, dividerY);
  ctx.stroke();

  // Evenly spaced action blocks
  const contentTop = dividerY + 6;
  const contentBottom = blockTop + blockH - 6;
  const slotH = (contentBottom - contentTop) / items.length;

  items.forEach((item, idx) => {
    const slotCenter = contentTop + slotH * (idx + 0.5);
    const totalLines = 1 + item.lines.length;
    const lineStep = Math.min(detailSize * 1.38, slotH / (totalLines + 0.7));
    const startY = slotCenter - ((totalLines - 1) * lineStep) * 0.5;

    ctx.font = `600 ${labelSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(148, 38, 36, 0.92)';
    ctx.fillText(item.label, centerX, startY, maxTextW);

    ctx.font = `500 ${detailSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(32, 42, 44, 0.86)';
    item.lines.forEach((line, lIdx) => {
      ctx.fillText(line, centerX, startY + (lIdx + 1) * lineStep, maxTextW);
    });
  });

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.alpha));
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rotation);

    if (pt.kind === 'snow') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'ink') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'springPetal') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.size * 1.25, pt.size * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawCursorAndTrail(
  ctx: CanvasRenderingContext2D,
  cursor: { x: number; y: number; active: boolean },
  gesture: GestureKind,
  pinchHoldProgress: number,
  activePigment: PigmentId,
  trail: TrailPoint[]
) {
  // Motion ribbon trail
  if (trail.length > 1) {
    ctx.save();
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const lifeRatio = 1 - b.age;
      if (lifeRatio <= 0) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = lifeRatio * (b.pinching ? 0.55 : 0.25);
      ctx.lineWidth = (b.pinching ? 7 : 3) * lifeRatio;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!cursor.active) return;

  const pig = PIGMENT_MAP[activePigment];
  ctx.save();
  ctx.translate(cursor.x, cursor.y);

  if (gesture === 'OPEN_PALM') {
    // Wind-sweep ring
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(218, 232, 238, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fill();
  } else if (gesture === 'FIST') {
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(35, 30, 27, 0.85)';
    ctx.fill();
    ctx.strokeStyle = '#E5C37A';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (gesture === 'VICTORY') {
    const ringRadius = 24;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = pig.hex;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (pinchHoldProgress > 0.02) {
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        ringRadius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, pinchHoldProgress)
      );
      ctx.strokeStyle = pig.hex;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = pig.hex;
    ctx.fill();
    ctx.strokeStyle = '#FFF9F0';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    const isPinching = gesture === 'PINCH';
    const ringRadius = isPinching ? 16 : 20;

    // Outer brush halo
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = isPinching ? pig.hex : 'rgba(42, 34, 30, 0.52)';
    ctx.lineWidth = isPinching ? 2.5 : 1.5;
    ctx.stroke();

    // Dwell / pinch progress arc
    if (pinchHoldProgress > 0.02) {
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        ringRadius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, pinchHoldProgress)
      );
      ctx.strokeStyle = pig.hex;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Center brush nib ink dot
    ctx.beginPath();
    ctx.arc(0, 0, isPinching ? 7.5 : 5, 0, Math.PI * 2);
    ctx.fillStyle = pig.hex;
    ctx.fill();
    ctx.strokeStyle = '#FFF9F0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

export function renderPlumScrollScene(params: RenderFrameParams): ScrollGeometry {
  const {
    ctx,
    width,
    height,
    time,
    petals,
    paintedCount,
    hoveredPetalId,
    suggestedPetalId,
    cursor,
    gesture,
    pinchHoldProgress,
    activePigment,
    particles,
    trail,
    backdropImg,
    windImpulse,
  } = params;

  const geom = getScrollGeometry(width, height);

  drawDeskAndScrollBackdrop(ctx, width, height, geom, backdropImg, paintedCount);
  drawSilkInstructions(ctx, geom.scrollRect, geom.paperRect, geom.isPortrait);
  drawScrollCalligraphy(ctx, geom.paperRect);
  drawPlumBranches(ctx, geom.paperRect, time, windImpulse);

  for (let b = 0; b < BLOSSOM_BLUEPRINTS.length; b++) {
    drawBlossom(
      ctx,
      b,
      petals,
      geom.paperRect,
      time,
      windImpulse,
      hoveredPetalId,
      suggestedPetalId,
      activePigment
    );
  }

  drawParticles(ctx, particles);
  drawCursorAndTrail(ctx, cursor, gesture, pinchHoldProgress, activePigment, trail);

  return geom;
}

/**
 * Renders only the finished Nine-Nine Plum Diagram Xuan paper artwork
 * without the silk scroll mount, wooden rods, desk surface, or control notes.
 */
export function renderFinishedArtworkDataUrl(
  petals: PetalState[],
  backdropImg: HTMLImageElement | null
): string {
  const outW = 1280;
  const outH = 600;
  const off = document.createElement('canvas');
  off.width = outW;
  off.height = outH;
  const ctx = off.getContext('2d');
  if (!ctx) return '';

  const paperRect: PaperRect = { x: 0, y: 0, w: outW, h: outH };

  // Draw pure Xuan paper texture cropped directly from the scroll center
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    const iw = backdropImg.naturalWidth;
    const ih = backdropImg.naturalHeight;
    ctx.drawImage(
      backdropImg,
      iw * 0.215,
      ih * 0.308,
      iw * 0.57,
      ih * 0.474,
      0,
      0,
      outW,
      outH
    );
  } else {
    ctx.fillStyle = '#EFE6D5';
    ctx.fillRect(0, 0, outW, outH);
  }

  // Gentle sunlit spring warmth wash
  const sunGrad = ctx.createRadialGradient(
    outW * 0.85,
    outH * 0.15,
    outW * 0.05,
    outW * 0.55,
    outH * 0.5,
    outW * 0.85
  );
  sunGrad.addColorStop(0, 'rgba(248, 214, 142, 0.15)');
  sunGrad.addColorStop(1, 'rgba(248, 214, 142, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, outW, outH);

  drawScrollCalligraphy(ctx, paperRect);
  drawPlumBranches(ctx, paperRect, 0, 0);

  const completedPetals: PetalState[] = petals.map((p) => ({
    ...p,
    bloomProgress: p.coloredBy ? 1 : p.bloomProgress,
  }));

  for (let b = 0; b < BLOSSOM_BLUEPRINTS.length; b++) {
    drawBlossom(
      ctx,
      b,
      completedPetals,
      paperRect,
      0,
      0,
      null,
      null,
      'red'
    );
  }

  return off.toDataURL('image/png');
}

export { SCROLL_BACKDROP_SRC };
