import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { PigmentId } from '../src/types/xiaoHan';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const OUT_W = 1200;
const OUT_H = 630;
const MAX_CACHE_ITEMS = 120;

interface PigmentStyle {
  hex: string;
  darkHex: string;
  highlightHex: string;
  strokeHex: string;
}

const PIGMENT_STYLES: Record<PigmentId, PigmentStyle> = {
  red: {
    hex: '#DF3B3F',
    darkHex: '#A61E24',
    highlightHex: '#F98386',
    strokeHex: '#87181D',
  },
  pink: {
    hex: '#EE7CA5',
    darkHex: '#C24A75',
    highlightHex: '#FDC2D7',
    strokeHex: '#943054',
  },
  yellow: {
    hex: '#EFC034',
    darkHex: '#BF8E10',
    highlightHex: '#FCE68A',
    strokeHex: '#8E6608',
  },
  purple: {
    hex: '#9A6AD1',
    darkHex: '#693E9C',
    highlightHex: '#CCB0EF',
    strokeHex: '#4E2B78',
  },
  white: {
    hex: '#FCFAF5',
    darkHex: '#E0D9CC',
    highlightHex: '#FFFFFF',
    strokeHex: '#A39988',
  },
};

interface Blueprint {
  id: number;
  nineLabel: string;
  nx: number;
  ny: number;
  radiusScale: number;
  rotationOffset: number;
  attachX: number;
  attachY: number;
}

const BLOSSOMS: readonly Blueprint[] = [
  { id: 0, nineLabel: '1st Nine', nx: 0.19, ny: 0.44, radiusScale: 0.088, rotationOffset: -0.22, attachX: 0.21, attachY: 0.54 },
  { id: 1, nineLabel: '2nd Nine', nx: 0.28, ny: 0.72, radiusScale: 0.084, rotationOffset: 0.14, attachX: 0.25, attachY: 0.63 },
  { id: 2, nineLabel: '3rd Nine', nx: 0.36, ny: 0.33, radiusScale: 0.092, rotationOffset: 0.42, attachX: 0.35, attachY: 0.45 },
  { id: 3, nineLabel: '4th Nine', nx: 0.44, ny: 0.64, radiusScale: 0.086, rotationOffset: -0.35, attachX: 0.42, attachY: 0.54 },
  { id: 4, nineLabel: '5th Nine', nx: 0.52, ny: 0.41, radiusScale: 0.094, rotationOffset: 0.08, attachX: 0.51, attachY: 0.52 },
  { id: 5, nineLabel: '6th Nine', nx: 0.60, ny: 0.71, radiusScale: 0.085, rotationOffset: 0.51, attachX: 0.58, attachY: 0.60 },
  { id: 6, nineLabel: '7th Nine', nx: 0.66, ny: 0.30, radiusScale: 0.09, rotationOffset: -0.18, attachX: 0.65, attachY: 0.42 },
  { id: 7, nineLabel: '8th Nine', nx: 0.76, ny: 0.56, radiusScale: 0.088, rotationOffset: 0.29, attachX: 0.72, attachY: 0.49 },
  { id: 8, nineLabel: '9th Nine', nx: 0.82, ny: 0.31, radiusScale: 0.092, rotationOffset: -0.44, attachX: 0.78, attachY: 0.39 },
];

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface Pt {
  x: number;
  y: number;
}

function p(nx: number, ny: number): Pt {
  return { x: nx * OUT_W, y: ny * OUT_H };
}

function taperedStrokePath(
  points: Pt[],
  startWidth: number,
  endWidth: number,
  steps = 28
): string {
  if (points.length < 2) return '';
  const sampled: Pt[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const scaled = t * (points.length - 1);
    const idx = Math.min(points.length - 2, Math.floor(scaled));
    const localT = scaled - idx;
    const p0 = points[Math.max(0, idx - 1)];
    const p1 = points[idx];
    const p2 = points[idx + 1];
    const p3 = points[Math.min(points.length - 1, idx + 2)];
    const t2 = localT * localT;
    const t3 = t2 * localT;
    const x =
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * localT +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    const y =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * localT +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    sampled.push({ x, y });
  }

  const leftSide: Pt[] = [];
  const rightSide: Pt[] = [];
  for (let i = 0; i < sampled.length; i++) {
    const prev = sampled[Math.max(0, i - 1)];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const progress = i / (sampled.length - 1);
    const taper = Math.pow(1 - progress, 0.72);
    const halfW = (endWidth + (startWidth - endWidth) * taper) * 0.5;
    leftSide.push({ x: sampled[i].x + nx * halfW, y: sampled[i].y + ny * halfW });
    rightSide.push({ x: sampled[i].x - nx * halfW, y: sampled[i].y - ny * halfW });
  }

  const fmt = (pt: Pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  const segs: string[] = [`M ${fmt(leftSide[0])}`];
  for (let i = 1; i < leftSide.length; i++) {
    segs.push(`L ${fmt(leftSide[i])}`);
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    segs.push(`L ${fmt(rightSide[i])}`);
  }
  segs.push('Z');
  return segs.join(' ');
}

function petalLocalPath(radius: number, lengthScale: number, widthScale: number): string {
  const len = radius * lengthScale;
  const halfW = radius * 0.255 * widthScale;
  const baseR = radius * 0.17;
  const f = (n: number) => n.toFixed(2);
  return `M ${f(baseR)},${f(-halfW * 0.22)} C ${f(len * 0.36)},${f(-halfW * 1.16)} ${f(len * 0.98)},${f(-halfW * 1.05)} ${f(len)},0 C ${f(len * 0.98)},${f(halfW * 1.05)} ${f(len * 0.36)},${f(halfW * 1.16)} ${f(baseR)},${f(halfW * 0.22)} Z`;
}

function buildOverlaySvg(pigments: (PigmentId | null)[]): string {
  const defs: string[] = [];
  const body: string[] = [];

  // Gentle sunlit spring warmth wash
  defs.push(
    `<radialGradient id="sunWarmth" cx="85%" cy="15%" r="85%">
      <stop offset="0%" stop-color="#F8D68E" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#F8D68E" stop-opacity="0" />
    </radialGradient>`
  );
  body.push(`<rect x="0" y="0" width="${OUT_W}" height="${OUT_H}" fill="url(#sunWarmth)" />`);

  // Pigment radial gradients (centered inside each petal)
  for (const [id, st] of Object.entries(PIGMENT_STYLES)) {
    defs.push(
      `<radialGradient id="pg_${id}" cx="58%" cy="50%" r="58%">
        <stop offset="0%" stop-color="${st.darkHex}" stop-opacity="0.95" />
        <stop offset="56%" stop-color="${st.hex}" stop-opacity="0.94" />
        <stop offset="93%" stop-color="${st.highlightHex}" stop-opacity="0.92" />
        <stop offset="100%" stop-color="#F9F5EC" stop-opacity="0.25" />
      </radialGradient>`
    );
  }

  // Calligraphy inscription (matching drawScrollCalligraphy landscape mode)
  const enFontSize = Math.max(16, Math.round(OUT_H * 0.056));
  const zhFontSize = Math.max(14, Math.round(enFontSize * 0.88));
  const titleX = Math.max(zhFontSize * 0.82, OUT_W * 0.036);
  const enY = OUT_H * 0.13;
  const titleY = enY + zhFontSize * 0.72;
  const lineStep = zhFontSize * 1.16;

  const chars = ['九', '九', '消', '寒', '图'];
  chars.forEach((ch, idx) => {
    body.push(
      `<text x="${titleX.toFixed(1)}" y="${(titleY + idx * lineStep).toFixed(1)}" font-family="Ma Shan Zheng" font-size="${zhFontSize}" font-weight="400" fill="rgba(35,30,27,0.78)" text-anchor="middle">${ch}</text>`
    );
  });

  const enX = titleX + Math.max(zhFontSize * 1.08, enFontSize * 0.98);
  body.push(
    `<text transform="translate(${enX.toFixed(1)},${enY.toFixed(1)}) rotate(90)" font-family="Fraunces" font-size="${enFontSize}" font-weight="600" fill="rgba(35,30,27,0.86)" text-anchor="start" dominant-baseline="central">Cold-Dispelling Chart</text>`
  );

  // Branches (matching drawPlumBranches landscape mode)
  const baseThick = Math.max(8, OUT_H * 0.036);
  const mainTrunk = [
    p(0.05, 0.90),
    p(0.15, 0.72),
    p(0.27, 0.59),
    p(0.41, 0.54),
    p(0.54, 0.50),
    p(0.68, 0.44),
    p(0.84, 0.31),
    p(0.91, 0.21),
  ];
  body.push(
    `<path d="${taperedStrokePath(mainTrunk, baseThick * 1.18, baseThick * 0.14)}" fill="#4B4037" fill-opacity="0.42" />`
  );
  body.push(
    `<path d="${taperedStrokePath(mainTrunk, baseThick * 0.85, baseThick * 0.09)}" fill="#231E1B" fill-opacity="0.92" />`
  );

  const subBranches: Array<{ pts: Pt[]; s: number; e: number; fill: string; op: number }> = [
    { pts: [p(0.26, 0.60), p(0.30, 0.45), p(0.37, 0.31), p(0.44, 0.18)], s: 0.44, e: 0.08, fill: '#2A2320', op: 0.88 },
    { pts: [p(0.42, 0.54), p(0.51, 0.63), p(0.61, 0.73), p(0.69, 0.81)], s: 0.38, e: 0.07, fill: '#2A2320', op: 0.86 },
    { pts: [p(0.59, 0.47), p(0.64, 0.34), p(0.71, 0.20)], s: 0.34, e: 0.06, fill: '#2A2320', op: 0.86 },
    { pts: [p(0.69, 0.44), p(0.75, 0.54), p(0.83, 0.64)], s: 0.28, e: 0.06, fill: '#2A2320', op: 0.84 },
    { pts: [p(0.16, 0.70), p(0.19, 0.55), p(0.17, 0.38)], s: 0.30, e: 0.06, fill: '#2A2320', op: 0.84 },
  ];
  for (const br of subBranches) {
    body.push(
      `<path d="${taperedStrokePath(br.pts, baseThick * br.s, baseThick * br.e, 18)}" fill="${br.fill}" fill-opacity="${br.op}" />`
    );
  }

  for (const bp of BLOSSOMS) {
    const c = p(bp.nx, bp.ny);
    const a = p(bp.attachX, bp.attachY);
    const mid = { x: (a.x + c.x) * 0.5, y: (a.y + c.y) * 0.5 };
    body.push(
      `<path d="${taperedStrokePath([a, mid, c], baseThick * 0.16, baseThick * 0.06, 10)}" fill="#2B2420" fill-opacity="0.85" />`
    );
  }

  const mossSpots = [
    [0.14, 0.74], [0.16, 0.70], [0.23, 0.62], [0.29, 0.57],
    [0.39, 0.55], [0.47, 0.51], [0.56, 0.49], [0.64, 0.46],
    [0.32, 0.42], [0.53, 0.64],
  ];
  mossSpots.forEach(([mx, my], idx) => {
    const pt = p(mx, my);
    const rx = baseThick * (0.14 + (idx % 3) * 0.04);
    const ry = baseThick * 0.11;
    const deg = ((idx * 0.6 * 180) / Math.PI).toFixed(1);
    const fill = idx % 2 === 0 ? 'rgba(30,25,22,0.78)' : 'rgba(65,58,49,0.55)';
    body.push(
      `<ellipse cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${deg} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})" fill="${fill}" />`
    );
  });

  // 9 blossoms x 9 petals
  const labelNodes: string[] = [];
  for (let b = 0; b < BLOSSOMS.length; b++) {
    const bp = BLOSSOMS[b];
    const cx = bp.nx * OUT_W;
    const cy = bp.ny * OUT_H;
    const radius = Math.min(OUT_W * 0.086, OUT_H * 0.148) * (bp.radiusScale / 0.088);
    const slice = pigments.slice(b * 9, b * 9 + 9);
    const allColored = slice.every((pg) => pg !== null);

    // Queue label to render above all petals so none get clipped behind neighbors
    const labelSize = Math.max(10.5, Math.round(radius * 0.25));
    const labelColor = allColored ? 'rgba(155,38,32,0.94)' : 'rgba(65,55,48,0.72)';
    labelNodes.push(
      `<text x="${cx.toFixed(1)}" y="${(cy + radius * 1.24).toFixed(1)}" font-family="Fraunces" font-size="${labelSize}" font-weight="600" fill="${labelColor}" stroke="rgba(246,238,224,0.88)" stroke-width="4" stroke-linejoin="round" paint-order="stroke fill" text-anchor="middle">${bp.nineLabel}</text>`
    );

    // Petals
    for (let k = 0; k < 9; k++) {
      const id = b * 9 + k;
      const baseAngle = bp.rotationOffset + (k * Math.PI * 2) / 9;
      const angleJitter = (seededUnit(id + 11) - 0.5) * 0.06;
      const angleDeg = (((baseAngle + angleJitter) * 180) / Math.PI).toFixed(2);
      const lengthScale = 0.94 + seededUnit(id + 37) * 0.13;
      const widthScale = 0.93 + seededUnit(id + 73) * 0.14;
      const d = petalLocalPath(radius, lengthScale, widthScale);
      const pg = pigments[id];

      if (pg && PIGMENT_STYLES[pg]) {
        const st = PIGMENT_STYLES[pg];
        const veinLen = (radius * 0.72 * lengthScale).toFixed(1);
        const veinStart = (radius * 0.22).toFixed(1);
        const veinW = Math.max(0.8, radius * 0.02).toFixed(2);
        body.push(
          `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${angleDeg})">
            <path d="${d}" fill="url(#pg_${pg})" stroke="${st.strokeHex}" stroke-width="1.35" />
            <line x1="${veinStart}" y1="0" x2="${veinLen}" y2="0" stroke="${st.darkHex}" stroke-opacity="0.28" stroke-width="${veinW}" />
          </g>`
        );
      } else {
        body.push(
          `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${angleDeg})">
            <path d="${d}" fill="rgba(252,248,240,0.78)" stroke="rgba(42,36,32,0.78)" stroke-width="1.25" />
          </g>`
        );
      }
    }

    // Center calyx & stamens
    const calyxR = (radius * 0.2).toFixed(1);
    const calyxFill = allColored ? '#6E1E19' : '#EAE1D0';
    body.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${calyxR}" fill="${calyxFill}" stroke="#2B2420" stroke-width="1.2" />`
    );

    const stamenCount = 11;
    const stemStroke = allColored ? '#3B1814' : 'rgba(54,45,39,0.65)';
    const antherFill = allColored ? '#E2B44B' : 'rgba(130,110,82,0.65)';
    for (let s = 0; s < stamenCount; s++) {
      const a = bp.rotationOffset + (s * Math.PI * 2) / stamenCount;
      const r0 = radius * 0.14;
      const r1 = radius * (0.28 + (s % 2) * 0.07);
      const x0 = cx + Math.cos(a) * r0;
      const y0 = cy + Math.sin(a) * r0;
      const x1 = cx + Math.cos(a) * r1;
      const y1 = cy + Math.sin(a) * r1;
      body.push(
        `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${stemStroke}" stroke-width="0.9" />`
      );
      body.push(
        `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="${Math.max(1.2, radius * 0.028).toFixed(2)}" fill="${antherFill}" />`
      );
    }
  }

  body.push(...labelNodes);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${OUT_W} ${OUT_H}">
    <defs>${defs.join('')}</defs>
    ${body.join('')}
  </svg>`;
}

let cachedBackdropPromise: Promise<Buffer> | null = null;
let cachedFontFiles: string[] | null = null;
const cardCache = new Map<string, Buffer>();

function getFontFiles(): string[] {
  if (cachedFontFiles) return cachedFontFiles;
  const candidates = [
    path.join(ROOT_DIR, 'src/assets/fonts/ma-shan-zheng-title.ttf'),
    path.join(ROOT_DIR, 'src/assets/fonts/fraunces-title.ttf'),
  ];
  cachedFontFiles = candidates.filter((f) => fs.existsSync(f));
  return cachedFontFiles;
}

async function getBackdropBuffer(): Promise<Buffer> {
  if (cachedBackdropPromise) return cachedBackdropPromise;

  cachedBackdropPromise = (async () => {
    const backdropPath = path.join(
      ROOT_DIR,
      'src/assets/images/xuan_scroll_backdrop_1797575657118.jpg'
    );
    if (!fs.existsSync(backdropPath)) {
      return sharp({
        create: {
          width: OUT_W,
          height: OUT_H,
          channels: 3,
          background: { r: 239, g: 230, b: 213 },
        },
      })
        .png()
        .toBuffer();
    }

    const meta = await sharp(backdropPath).metadata();
    const iw = meta.width || 1376;
    const ih = meta.height || 768;

    return sharp(backdropPath)
      .extract({
        left: Math.round(iw * 0.215),
        top: Math.round(ih * 0.324),
        width: Math.round(iw * 0.57),
        height: Math.round(ih * 0.456),
      })
      .resize(OUT_W, OUT_H, { fit: 'cover' })
      .png()
      .toBuffer();
  })();

  return cachedBackdropPromise;
}

export async function renderShareCardJpeg(
  code: string,
  pigments: (PigmentId | null)[]
): Promise<Buffer> {
  const cached = cardCache.get(code);
  if (cached) return cached;

  const svg = buildOverlaySvg(pigments);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: OUT_W },
    font: {
      fontFiles: getFontFiles(),
      loadSystemFonts: false,
      defaultFontFamily: 'Fraunces',
    },
  });
  const overlayPng = resvg.render().asPng();
  const backdrop = await getBackdropBuffer();

  const finalJpeg = await sharp(backdrop)
    .composite([{ input: overlayPng, top: 0, left: 0 }])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  if (cardCache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = cardCache.keys().next().value;
    if (oldestKey) cardCache.delete(oldestKey);
  }
  cardCache.set(code, finalJpeg);

  return finalJpeg;
}
