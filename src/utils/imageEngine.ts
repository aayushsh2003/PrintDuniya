import type {
  AspectRatioMode,
  Corners,
  FilterAdjustments,
  FilterPreset,
  PassportStudioOptions,
  PlacedFormOverlay,
  Point,
} from '../types';

export const DEFAULT_CORNERS: Corners = [
  { x: 0.05, y: 0.05 },
  { x: 0.95, y: 0.05 },
  { x: 0.95, y: 0.95 },
  { x: 0.05, y: 0.95 },
];

export const FULL_CORNERS: Corners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const DEFAULT_ADJUSTMENTS: FilterAdjustments = {
  brightness: 6,
  contrast: 18,
  whiten: 55,
  sharpen: 25,
  denoise: true,
};

async function decodeImageToDrawable(
  blob: Blob
): Promise<{ drawable: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = url;
    });
    return {
      drawable: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function createLowMemThumbnail(blob: Blob, maxDim = 220): Promise<string> {
  const { drawable, width, height, cleanup } = await decodeImageToDrawable(blob);
  try {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const tw = Math.max(1, Math.round(width * scale));
    const th = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return '';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(drawable, 0, 0, tw, th);

    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.72)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!thumbBlob) return '';
    return URL.createObjectURL(thumbBlob);
  } finally {
    cleanup();
  }
}

export async function loadWorkingCanvas(
  blob: Blob,
  rotationDeg = 0,
  maxDim = 1100,
  straightenDeg = 0,
  flipHorizontal = false
): Promise<{ canvas: HTMLCanvasElement; origWidth: number; origHeight: number }> {
  const { drawable, width, height, cleanup } = await decodeImageToDrawable(blob);
  try {
    const normRot = ((rotationDeg % 360) + 360) % 360;
    const swapped = normRot === 90 || normRot === 270;
    const origWidth = swapped ? height : width;
    const origHeight = swapped ? width : height;

    const scale = Math.min(1, maxDim / Math.max(origWidth, origHeight));
    const cw = Math.max(1, Math.round(origWidth * scale));
    const ch = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    if (flipHorizontal) {
      ctx.scale(-1, 1);
    }
    ctx.rotate(((normRot + straightenDeg) * Math.PI) / 180);
    const drawW = swapped ? ch : cw;
    const drawH = swapped ? cw : ch;
    ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    return { canvas, origWidth, origHeight };
  } finally {
    cleanup();
  }
}

export interface EdgeMapData {
  w: number;
  h: number;
  grad: Float32Array;
  threshold: number;
}

/**
 * Computes a lightweight 360px Sobel + paper-contrast edge map
 * usable for both initial corner fitting and interactive corner edge-snapping.
 */
export function buildEdgeMap(sourceCanvas: HTMLCanvasElement): EdgeMapData {
  const maxDetect = 360;
  const scale = Math.min(1, maxDetect / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(32, Math.round(sourceCanvas.width * scale));
  const h = Math.max(32, Math.round(sourceCanvas.height * scale));

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tctx) return { w, h, grad: new Float32Array(w * h), threshold: 30 };

  tctx.drawImage(sourceCanvas, 0, 0, w, h);
  const img = tctx.getImageData(0, 0, w, h).data;
  tmp.width = 0;
  tmp.height = 0;

  // Fused paper signal: luminance minus partial chroma makes white/cream paper pop against colored/wood desks
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < img.length; i += 4, p++) {
    const r = img[i];
    const g = img[i + 1];
    const b = img[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    gray[p] = Math.max(0, lum - chroma * 0.22);
  }

  const blur = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      blur[idx] =
        (gray[idx - w - 1] +
          2 * gray[idx - w] +
          gray[idx - w + 1] +
          2 * gray[idx - 1] +
          4 * gray[idx] +
          2 * gray[idx + 1] +
          gray[idx + w - 1] +
          2 * gray[idx + w] +
          gray[idx + w + 1]) /
        16;
    }
  }

  const grad = new Float32Array(w * h);
  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 2; y < h - 2; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const idx = row + x;
      const gx =
        -blur[idx - w - 1] +
        blur[idx - w + 1] -
        2 * blur[idx - 1] +
        2 * blur[idx + 1] -
        blur[idx + w - 1] +
        blur[idx + w + 1];
      const gy =
        -blur[idx - w - 1] -
        2 * blur[idx - w] -
        blur[idx - w + 1] +
        blur[idx + w - 1] +
        2 * blur[idx + w] +
        blur[idx + w + 1];
      const mag = Math.hypot(gx, gy);
      grad[idx] = mag;
      sum += mag;
      sumSq += mag * mag;
      count++;
    }
  }

  const mean = count > 0 ? sum / count : 0;
  const std = count > 0 ? Math.sqrt(Math.max(0, sumSq / count - mean * mean)) : 0;
  const threshold = Math.max(24, mean + 1.15 * std);

  return { w, h, grad, threshold };
}

/**
 * Snaps a normalized drag coordinate to the strongest nearby document edge
 * within radiusPx on the edge map.
 */
export function snapPointToEdge(edgeMap: EdgeMapData, pt: Point, radiusNorm = 0.025): Point {
  const { w, h, grad, threshold } = edgeMap;
  const cx = Math.round(pt.x * w);
  const cy = Math.round(pt.y * h);
  const rx = Math.max(2, Math.round(radiusNorm * Math.max(w, h)));

  let bestScore = threshold * 1.15;
  let bestX = cx;
  let bestY = cy;

  const x0 = Math.max(2, cx - rx);
  const x1 = Math.min(w - 3, cx + rx);
  const y0 = Math.max(2, cy - rx);
  const y1 = Math.min(h - 3, cy + rx);

  for (let y = y0; y <= y1; y++) {
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const g = grad[row + x];
      if (g < threshold) continue;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > rx) continue;
      const score = g * (1 - (dist / (rx + 1)) * 0.45);
      if (score > bestScore) {
        bestScore = score;
        bestX = x;
        bestY = y;
      }
    }
  }

  return {
    x: Math.max(0.005, Math.min(0.995, bestX / w)),
    y: Math.max(0.005, Math.min(0.995, bestY / h)),
  };
}

/**
 * Fits a line ax + by + c = 0 (normalized) using 2-pass robust outlier rejection
 * so rounded ID card corners or small desk marks do not tilt the border line.
 */
function fitRobustLine(pts: Array<{ x: number; y: number }>, horizontal: boolean): { a: number; b: number; c: number } | null {
  if (pts.length < 4) return null;

  const regress = (subset: Array<{ x: number; y: number }>) => {
    let sx = 0,
      sy = 0,
      sxx = 0,
      syy = 0,
      sxy = 0;
    const n = subset.length;
    for (const p of subset) {
      sx += p.x;
      sy += p.y;
      sxx += p.x * p.x;
      syy += p.y * p.y;
      sxy += p.x * p.y;
    }
    const mx = sx / n;
    const my = sy / n;
    if (horizontal) {
      // y = m*x + q -> m*x - y + q = 0
      const denom = sxx - n * mx * mx;
      const m = Math.abs(denom) < 1e-6 ? 0 : (sxy - n * mx * my) / denom;
      const q = my - m * mx;
      const norm = Math.hypot(m, -1);
      return { a: m / norm, b: -1 / norm, c: q / norm };
    } else {
      // x = m*y + q -> x - m*y - q = 0
      const denom = syy - n * my * my;
      const m = Math.abs(denom) < 1e-6 ? 0 : (sxy - n * mx * my) / denom;
      const q = mx - m * my;
      const norm = Math.hypot(1, -m);
      return { a: 1 / norm, b: -m / norm, c: -q / norm };
    }
  };

  // Pass 1
  const line1 = regress(pts);
  // Pass 2: keep points within 3.5px perpendicular distance
  const inliers = pts.filter((p) => Math.abs(line1.a * p.x + line1.b * p.y + line1.c) <= 3.5);
  if (inliers.length >= 4) {
    return regress(inliers);
  }
  return line1;
}

function intersectLines(
  l1: { a: number; b: number; c: number },
  l2: { a: number; b: number; c: number }
): Point | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  if (Math.abs(det) < 1e-4) return null;
  const x = (l1.b * l2.c - l2.b * l1.c) / det;
  const y = (l1.c * l2.a - l2.c * l1.a) / det;
  return { x, y };
}

function validateCorners(corners: Corners): boolean {
  const area =
    0.5 *
    Math.abs(
      corners[0].x * corners[1].y -
        corners[1].x * corners[0].y +
        (corners[1].x * corners[2].y - corners[2].x * corners[1].y) +
        (corners[2].x * corners[3].y - corners[3].x * corners[2].y) +
        (corners[3].x * corners[0].y - corners[0].x * corners[3].y)
    );

  const validOrder =
    corners[0].x < corners[1].x - 0.14 &&
    corners[3].x < corners[2].x - 0.14 &&
    corners[0].y < corners[3].y - 0.14 &&
    corners[1].y < corners[2].y - 0.14;

  const inBounds = corners.every(
    (c) => c.x >= -0.02 && c.x <= 1.02 && c.y >= -0.02 && c.y <= 1.02
  );

  return validOrder && inBounds && area >= 0.14 && area <= 0.98;
}

/**
 * Upgraded 4-corner detector:
 * 1. Scans inward from all 4 outer margins along evenly spaced rays to locate
 *    the document's 4 true straight border lines.
 * 2. Fits 4 lines using 2-pass outlier rejection & computes their exact intersections
 *    (reconstructing sharp corners even on rounded ID cards).
 * 3. Falls back smoothly to quadrant extreme search if a border line is occluded.
 */
export function detectDocumentCorners(
  sourceCanvas: HTMLCanvasElement,
  precomputedEdgeMap?: EdgeMapData
): Corners {
  const { w, h, grad, threshold } = precomputedEdgeMap || buildEdgeMap(sourceCanvas);

  const marginX = Math.max(4, Math.round(w * 0.025));
  const marginY = Math.max(4, Math.round(h * 0.025));

  const topPts: Array<{ x: number; y: number }> = [];
  const botPts: Array<{ x: number; y: number }> = [];
  const leftPts: Array<{ x: number; y: number }> = [];
  const rightPts: Array<{ x: number; y: number }> = [];

  const rays = 36;
  const xStart = Math.round(w * 0.16);
  const xEnd = Math.round(w * 0.84);
  const yStart = Math.round(h * 0.16);
  const yEnd = Math.round(h * 0.84);

  // Top & Bottom inward rays
  for (let i = 0; i < rays; i++) {
    const x = Math.round(xStart + ((xEnd - xStart) * i) / (rays - 1));
    for (let y = marginY; y < Math.round(h * 0.48); y++) {
      if (grad[y * w + x] >= threshold) {
        topPts.push({ x, y });
        break;
      }
    }
    for (let y = h - marginY; y > Math.round(h * 0.52); y--) {
      if (grad[y * w + x] >= threshold) {
        botPts.push({ x, y });
        break;
      }
    }
  }

  // Left & Right inward rays
  for (let i = 0; i < rays; i++) {
    const y = Math.round(yStart + ((yEnd - yStart) * i) / (rays - 1));
    const row = y * w;
    for (let x = marginX; x < Math.round(w * 0.48); x++) {
      if (grad[row + x] >= threshold) {
        leftPts.push({ x, y });
        break;
      }
    }
    for (let x = w - marginX; x > Math.round(w * 0.52); x--) {
      if (grad[row + x] >= threshold) {
        rightPts.push({ x, y });
        break;
      }
    }
  }

  const topLine = fitRobustLine(topPts, true);
  const botLine = fitRobustLine(botPts, true);
  const leftLine = fitRobustLine(leftPts, false);
  const rightLine = fitRobustLine(rightPts, false);

  if (topLine && botLine && leftLine && rightLine) {
    const tl = intersectLines(topLine, leftLine);
    const tr = intersectLines(topLine, rightLine);
    const br = intersectLines(botLine, rightLine);
    const bl = intersectLines(botLine, leftLine);

    if (tl && tr && br && bl) {
      const clamp01 = (v: number) => Math.max(0.01, Math.min(0.99, v));
      const lineCorners: Corners = [
        { x: clamp01(tl.x / w), y: clamp01(tl.y / h) },
        { x: clamp01(tr.x / w), y: clamp01(tr.y / h) },
        { x: clamp01(br.x / w), y: clamp01(br.y / h) },
        { x: clamp01(bl.x / w), y: clamp01(bl.y / h) },
      ];
      if (validateCorners(lineCorners)) {
        return lineCorners;
      }
    }
  }

  // Fallback: quadrant extreme edge search
  const cx = w / 2;
  const cy = h / 2;
  let bestTL = { x: marginX, y: marginY, score: -Infinity };
  let bestTR = { x: w - marginX, y: marginY, score: -Infinity };
  let bestBR = { x: w - marginX, y: h - marginY, score: -Infinity };
  let bestBL = { x: marginX, y: h - marginY, score: -Infinity };
  let strongEdges = 0;

  for (let y = marginY; y < h - marginY; y++) {
    const row = y * w;
    for (let x = marginX; x < w - marginX; x++) {
      const g = grad[row + x];
      if (g < threshold) continue;
      strongEdges++;

      const nx = x / w;
      const ny = y / h;
      const edgeWeight = Math.min(g / threshold, 3) * 0.12;

      if (x < cx * 1.15 && y < cy * 1.15) {
        const s = 1 - nx + (1 - ny) + edgeWeight;
        if (s > bestTL.score) bestTL = { x, y, score: s };
      }
      if (x > cx * 0.85 && y < cy * 1.15) {
        const s = nx + (1 - ny) + edgeWeight;
        if (s > bestTR.score) bestTR = { x, y, score: s };
      }
      if (x > cx * 0.85 && y > cy * 0.85) {
        const s = nx + ny + edgeWeight;
        if (s > bestBR.score) bestBR = { x, y, score: s };
      }
      if (x < cx * 1.15 && y > cy * 0.85) {
        const s = 1 - nx + ny + edgeWeight;
        if (s > bestBL.score) bestBL = { x, y, score: s };
      }
    }
  }

  if (strongEdges < 40) return DEFAULT_CORNERS;

  const fallbackCorners: Corners = [
    { x: bestTL.x / w, y: bestTL.y / h },
    { x: bestTR.x / w, y: bestTR.y / h },
    { x: bestBR.x / w, y: bestBR.y / h },
    { x: bestBL.x / w, y: bestBL.y / h },
  ];

  return validateCorners(fallbackCorners) ? fallbackCorners : DEFAULT_CORNERS;
}

function computeHomography(dstPts: Point[], srcPts: Point[]): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;

    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) {
        maxRow = row;
      }
    }
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col] || 1e-12;
    for (let j = col; j < n; j++) A[col][j] /= pivot;
    b[col] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

export async function warpPerspectiveFromBlob(
  blob: Blob,
  corners: Corners,
  rotationDeg: number,
  maxOutputDim = 2200,
  straightenDeg = 0,
  flipHorizontal = false,
  aspectMode: AspectRatioMode = 'auto'
): Promise<HTMLCanvasElement> {
  const { canvas: srcCanvas } = await loadWorkingCanvas(
    blob,
    rotationDeg,
    maxOutputDim,
    straightenDeg,
    flipHorizontal
  );
  try {
    return warpPerspectiveCanvas(srcCanvas, corners, maxOutputDim, aspectMode);
  } finally {
    srcCanvas.width = 0;
    srcCanvas.height = 0;
  }
}

export function warpPerspectiveCanvas(
  srcCanvas: HTMLCanvasElement,
  corners: Corners,
  maxOutputDim = 2200,
  aspectMode: AspectRatioMode = 'auto'
): HTMLCanvasElement {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;

  const srcPts: Point[] = corners.map((c) => ({
    x: Math.max(0, Math.min(sw - 1, c.x * sw)),
    y: Math.max(0, Math.min(sh - 1, c.y * sh)),
  }));

  const topW = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
  const botW = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
  const leftH = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
  const rightH = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

  let outW = Math.max(32, Math.round((topW + botW) / 2));
  let outH = Math.max(32, Math.round((leftH + rightH) / 2));

  // Optional true aspect-ratio lock for tilted ID cards (CR80 85.6:54), Passport (35:45), or A4 sheets
  if (aspectMode === 'id-cr80') {
    const landscape = outW >= outH;
    const ratio = landscape ? 85.6 / 54 : 54 / 85.6;
    if (landscape) {
      outH = Math.max(32, Math.round(outW / ratio));
    } else {
      outW = Math.max(32, Math.round(outH * ratio));
    }
  } else if (aspectMode === 'passport-35x45') {
    const ratio = 35 / 45;
    outW = Math.max(32, Math.round(outH * ratio));
  } else if (aspectMode === 'visa-2x2') {
    // 51x51mm (2x2 inch US/International Visa photo, 1:1 square)
    const side = Math.max(32, Math.round((outW + outH) / 2));
    outW = side;
    outH = side;
  } else if (aspectMode === 'stamp-20x25') {
    const ratio = 20 / 25;
    outW = Math.max(32, Math.round(outH * ratio));
  } else if (aspectMode === 'a4') {
    const landscape = outW >= outH;
    const ratio = landscape ? 297 / 210 : 210 / 297;
    if (landscape) {
      outH = Math.max(32, Math.round(outW / ratio));
    } else {
      outW = Math.max(32, Math.round(outH * ratio));
    }
  }

  const scale = Math.min(1, maxOutputDim / Math.max(outW, outH));
  outW = Math.max(32, Math.round(outW * scale));
  outH = Math.max(32, Math.round(outH * scale));

  const dstPts: Point[] = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];

  const H = computeHomography(dstPts, srcPts);

  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) throw new Error('Source canvas context missing');
  const srcData = sctx.getImageData(0, 0, sw, sh).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!octx) throw new Error('Output canvas context missing');
  const outImg = octx.createImageData(outW, outH);
  const dst = outImg.data;

  const h0 = H[0],
    h1 = H[1],
    h2 = H[2],
    h3 = H[3],
    h4 = H[4],
    h5 = H[5],
    h6 = H[6],
    h7 = H[7],
    h8 = H[8];

  for (let y = 0; y < outH; y++) {
    const rowOffset = y * outW * 4;
    const h1y_h2 = h1 * y + h2;
    const h4y_h5 = h4 * y + h5;
    const h7y_h8 = h7 * y + h8;

    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + h7y_h8;
      const sx = (h0 * x + h1y_h2) / denom;
      const sy = (h3 * x + h4y_h5) / denom;

      const idx = rowOffset + x * 4;
      if (sx < 0 || sx >= sw - 1 || sy < 0 || sy >= sh - 1) {
        const cx = Math.max(0, Math.min(sw - 1, Math.round(sx)));
        const cy = Math.max(0, Math.min(sh - 1, Math.round(sy)));
        const si = (cy * sw + cx) * 4;
        dst[idx] = srcData[si];
        dst[idx + 1] = srcData[si + 1];
        dst[idx + 2] = srcData[si + 2];
        dst[idx + 3] = 255;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const fx1 = 1 - fx;
      const fy1 = 1 - fy;

      const w00 = fx1 * fy1;
      const w10 = fx * fy1;
      const w01 = fx1 * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      dst[idx] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dst[idx + 1] =
        srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
      dst[idx + 2] =
        srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
      dst[idx + 3] = 255;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Edge-preserving 3x3 selective denoise: removes WhatsApp JPEG compression blocks
 * in flat paper areas while keeping dark text & edges untouched.
 */
function denoiseWhatsAppJpeg(data: Uint8ClampedArray, w: number, h: number): void {
  const copy = new Uint8ClampedArray(data);
  const stride = w * 4;
  const diffThresh = 22;

  for (let y = 1; y < h - 1; y++) {
    const row = y * stride;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x * 4;
      const cr = copy[i];
      const cg = copy[i + 1];
      const cb = copy[i + 2];

      let sr = cr,
        sg = cg,
        sb = cb,
        cnt = 1;

      const neighbors = [i - 4, i + 4, i - stride, i + stride];
      for (const ni of neighbors) {
        const nr = copy[ni];
        const ng = copy[ni + 1];
        const nb = copy[ni + 2];
        if (
          Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb) <
          diffThresh * 3
        ) {
          sr += nr;
          sg += ng;
          sb += nb;
          cnt++;
        }
      }

      if (cnt > 1) {
        data[i] = sr / cnt;
        data[i + 1] = sg / cnt;
        data[i + 2] = sb / cnt;
      }
    }
  }
}

/**
 * Estimates warm/cool indoor lighting cast from bright neutral paper pixels
 * and computes balanced RGB white-point gains.
 */
function estimateWhiteBalanceGains(data: Uint8ClampedArray): [number, number, number] {
  let sumR = 0,
    sumG = 0,
    sumB = 0,
    count = 0;

  // Stride by 16 pixels for instant O(N/16) sampling
  for (let i = 0; i < data.length; i += 64) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    if (minC > 130 && maxC - minC < 55) {
      sumR += r;
      sumG += g;
      sumB += b;
      count++;
    }
  }

  if (count < 25) return [1, 1, 1];
  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const target = (avgR + avgG + avgB) / 3;

  const clampGain = (g: number) => Math.max(0.85, Math.min(1.22, g));
  return [
    clampGain(target / Math.max(1, avgR)),
    clampGain(target / Math.max(1, avgG)),
    clampGain(target / Math.max(1, avgB)),
  ];
}

function computeIlluminationMap(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const w = canvas.width;
  const h = canvas.height;
  const sw = Math.max(16, Math.round(w / 16));
  const sh = Math.max(16, Math.round(h / 16));

  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  if (!sctx) return new Uint8ClampedArray(w * h * 4);
  sctx.drawImage(canvas, 0, 0, sw, sh);

  const sImg = sctx.getImageData(0, 0, sw, sh);
  const sd = sImg.data;
  const dilated = new Uint8ClampedArray(sd.length);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let maxR = 0,
        maxG = 0,
        maxB = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = Math.max(0, Math.min(sh - 1, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.max(0, Math.min(sw - 1, x + dx));
          const i = (ny * sw + nx) * 4;
          if (sd[i] > maxR) maxR = sd[i];
          if (sd[i + 1] > maxG) maxG = sd[i + 1];
          if (sd[i + 2] > maxB) maxB = sd[i + 2];
        }
      }
      const oi = (y * sw + x) * 4;
      dilated[oi] = maxR;
      dilated[oi + 1] = maxG;
      dilated[oi + 2] = maxB;
      dilated[oi + 3] = 255;
    }
  }
  sImg.data.set(dilated);
  sctx.putImageData(sImg, 0, 0);

  const up = document.createElement('canvas');
  up.width = w;
  up.height = h;
  const uctx = up.getContext('2d', { willReadFrequently: true });
  if (!uctx) {
    small.width = 0;
    small.height = 0;
    return new Uint8ClampedArray(w * h * 4);
  }
  uctx.imageSmoothingEnabled = true;
  uctx.imageSmoothingQuality = 'high';
  uctx.drawImage(small, 0, 0, w, h);
  const data = uctx.getImageData(0, 0, w, h).data;

  small.width = 0;
  small.height = 0;
  up.width = 0;
  up.height = 0;
  return data;
}

/**
 * O(1)-per-pixel Sauvola adaptive local thresholding using integral images.
 * Keeps faint text & signatures legible even under heavy shadows.
 */
function applySauvolaBW(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  whitenStrength: number,
  brightnessOffset: number
): void {
  const n = w * h;
  const lum = new Uint8Array(n);
  const intSum = new Float64Array(n);
  const intSq = new Float64Array(n);

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    let rowSq = 0;
    const rowIdx = y * w;
    for (let x = 0; x < w; x++) {
      const p = rowIdx + x;
      const i = p * 4;
      const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
      lum[p] = l;
      rowSum += l;
      rowSq += l * l;
      if (y === 0) {
        intSum[p] = rowSum;
        intSq[p] = rowSq;
      } else {
        intSum[p] = intSum[p - w] + rowSum;
        intSq[p] = intSq[p - w] + rowSq;
      }
    }
  }

  const radius = Math.max(8, Math.round(Math.min(w, h) * 0.028));
  const k = 0.24 - whitenStrength * 0.1 + brightnessOffset * 0.002;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius) - 1;
    const y1 = Math.min(h - 1, y + radius);
    const rowIdx = y * w;

    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius) - 1;
      const x1 = Math.min(w - 1, x + radius);

      const area = (x1 - x0) * (y1 - y0);
      const d = intSum[y1 * w + x1];
      const dSq = intSq[y1 * w + x1];
      const b = y0 >= 0 ? intSum[y0 * w + x1] : 0;
      const bSq = y0 >= 0 ? intSq[y0 * w + x1] : 0;
      const c = x0 >= 0 ? intSum[y1 * w + x0] : 0;
      const cSq = x0 >= 0 ? intSq[y1 * w + x0] : 0;
      const a = x0 >= 0 && y0 >= 0 ? intSum[y0 * w + x0] : 0;
      const aSq = x0 >= 0 && y0 >= 0 ? intSq[y0 * w + x0] : 0;

      const sum = d - b - c + a;
      const sumSq = dSq - bSq - cSq + aSq;
      const mean = sum / area;
      const variance = Math.max(0, sumSq / area - mean * mean);
      const std = Math.sqrt(variance);

      const thresh = mean * (1 + k * (std / 128 - 1));
      const p = rowIdx + x;
      const val = lum[p];

      let outVal: number;
      if (val > thresh + 8) {
        outVal = 255;
      } else if (val < thresh - 16) {
        outVal = 12;
      } else {
        outVal = ((val - (thresh - 16)) / 24) * 243 + 12;
      }

      const i = p * 4;
      data[i] = outVal;
      data[i + 1] = outVal;
      data[i + 2] = outVal;
    }
  }
}

function applyUnsharpPass(data: Uint8ClampedArray, w: number, h: number, amount: number): void {
  const k = (amount / 100) * 0.75;
  if (k <= 0.01) return;
  const copy = new Uint8ClampedArray(data);
  const stride = w * 4;

  for (let y = 1; y < h - 1; y++) {
    const row = y * stride;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[i + c];
        const avg =
          (copy[i - 4 + c] + copy[i + 4 + c] + copy[i - stride + c] + copy[i + stride + c]) *
          0.25;
        const val = center + k * (center - avg) * 2.2;
        data[i + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
    }
  }
}

export function applyDocumentClean(
  inputCanvas: HTMLCanvasElement,
  preset: FilterPreset,
  adj: FilterAdjustments
): HTMLCanvasElement {
  const w = inputCanvas.width;
  const h = inputCanvas.height;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return inputCanvas;
  ctx.drawImage(inputCanvas, 0, 0);

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  // Step 1: Suppress WhatsApp JPEG artifacts before sharpening
  if (adj.denoise && preset !== 'original') {
    denoiseWhatsAppJpeg(data, w, h);
  }

  const whitenStrength = Math.max(0, Math.min(1, adj.whiten / 100));

  if (preset === 'bw') {
    applySauvolaBW(data, w, h, whitenStrength, adj.brightness);
    ctx.putImageData(img, 0, 0);
    return out;
  }

  if (preset === 'signature') {
    // Isolate dark/blue pen signature or rubber stamp cleanly onto pure #FFFFFF paper
    const bg = computeIlluminationMap(inputCanvas);
    const inkThresh = 0.78 - whitenStrength * 0.14 + adj.brightness * 0.002;
    const contrastBoost = 1.45 + Math.max(0, adj.contrast) * 0.025;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const bgLum = Math.max(90, 0.299 * bg[i] + 0.587 * bg[i + 1] + 0.114 * bg[i + 2]);
      const pxLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const ratio = pxLum / bgLum;
      if (ratio >= inkThresh) {
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
      } else {
        const strength = Math.min(1, (inkThresh - ratio) * contrastBoost + 0.35);
        data[i] = Math.max(0, Math.round(r * (1 - strength * 0.45)));
        data[i + 1] = Math.max(0, Math.round(g * (1 - strength * 0.45)));
        data[i + 2] = Math.max(0, Math.round(b * (1 - strength * 0.35)));
      }
    }
    ctx.putImageData(img, 0, 0);
    return out;
  }

  // Step 2: Neutralize yellow/warm ambient light cast
  const [wbR, wbG, wbB] =
    preset === 'auto' || preset === 'color' ? estimateWhiteBalanceGains(data) : [1, 1, 1];

  const bg = preset === 'auto' ? computeIlluminationMap(inputCanvas) : null;
  const brightOffset = adj.brightness * 2.1;
  const contrastFactor = Math.pow((100 + adj.contrast) / 100, 1.8);

  for (let i = 0; i < data.length; i += 4) {
    let r = Math.min(255, data[i] * wbR);
    let g = Math.min(255, data[i + 1] * wbG);
    let b = Math.min(255, data[i + 2] * wbB);

    if (preset === 'auto' && bg) {
      const br = Math.max(48, bg[i] * wbR);
      const bgG = Math.max(48, bg[i + 1] * wbG);
      const bb = Math.max(48, bg[i + 2] * wbB);
      const nr = Math.min(255, (r / br) * 248);
      const ng = Math.min(255, (g / bgG) * 248);
      const nb = Math.min(255, (b / bb) * 248);

      r = r * (1 - whitenStrength) + nr * whitenStrength;
      g = g * (1 - whitenStrength) + ng * whitenStrength;
      b = b * (1 - whitenStrength) + nb * whitenStrength;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const whiteCutoff = 232 - whitenStrength * 34;
      if (lum > whiteCutoff) {
        const push = (lum - whiteCutoff) / Math.max(1, 255 - whiteCutoff);
        r = r + (255 - r) * push;
        g = g + (255 - g) * push;
        b = b + (255 - b) * push;
      }
    } else if (preset === 'color') {
      // Portrait-safe ID color boost: strongly whiten neutral background while keeping portraits/skin natural
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;
      const avg = (r + g + b) / 3;

      if (chroma < 26 && avg > 180 - whitenStrength * 35) {
        const pull = 0.35 + whitenStrength * 0.45;
        r = r + (255 - r) * pull;
        g = g + (255 - g) * pull;
        b = b + (255 - b) * pull;
      } else {
        const satBoost = 1.12;
        r = avg + (r - avg) * satBoost;
        g = avg + (g - avg) * satBoost;
        b = avg + (b - avg) * satBoost;
      }
    }

    r = (r - 128) * contrastFactor + 128 + brightOffset;
    g = (g - 128) * contrastFactor + 128 + brightOffset;
    b = (b - 128) * contrastFactor + 128 + brightOffset;

    data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  if (adj.sharpen > 0 && preset !== 'original') {
    applyUnsharpPass(data, w, h, adj.sharpen);
  }

  ctx.putImageData(img, 0, 0);
  return out;
}

export async function rotateDataUrl90(
  dataUrl: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for rotation'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.height;
  canvas.height = img.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl, width: img.width, height: img.height };

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);

  const outUrl = canvas.toDataURL('image/jpeg', 0.92);
  const outW = canvas.width;
  const outH = canvas.height;
  canvas.width = 0;
  canvas.height = 0;
  return { dataUrl: outUrl, width: outW, height: outH };
}

/**
 * Compresses a cleaned document/photo canvas to stay strictly under a target
 * KB budget (e.g. 20 KB, 50 KB, 100 KB for govt/exam forms) via JPEG quality
 * binary search and gentle dimension scaling if needed.
 */
export async function compressCanvasToTargetKb(
  sourceCanvas: HTMLCanvasElement,
  targetKb: number
): Promise<{ blob: Blob; actualKb: number }> {
  const maxBytes = Math.max(5, targetKb) * 1024;
  const encodeJpeg = (c: HTMLCanvasElement, q: number) =>
    new Promise<Blob>((resolve, reject) =>
      c.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))),
        'image/jpeg',
        q
      )
    );

  const searchQuality = async (c: HTMLCanvasElement): Promise<Blob | null> => {
    let low = 0.14;
    let high = 0.94;
    let best: Blob | null = null;
    for (let step = 0; step < 6; step++) {
      const mid = (low + high) / 2;
      const blob = await encodeJpeg(c, mid);
      if (blob.size <= maxBytes) {
        best = blob;
        low = mid;
      } else {
        high = mid;
      }
    }
    return best;
  };

  let hit = await searchQuality(sourceCanvas);
  if (hit) {
    return { blob: hit, actualKb: Math.max(1, Math.round(hit.size / 1024)) };
  }

  for (const scale of [0.75, 0.55, 0.4, 0.28]) {
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(60, Math.round(sourceCanvas.width * scale));
    tmp.height = Math.max(60, Math.round(sourceCanvas.height * scale));
    const ctx = tmp.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, tmp.width, tmp.height);
      ctx.drawImage(sourceCanvas, 0, 0, tmp.width, tmp.height);
      hit = await searchQuality(tmp);
      if (!hit && scale === 0.28) {
        hit = await encodeJpeg(tmp, 0.14);
      }
    }
    tmp.width = 0;
    tmp.height = 0;
    if (hit) {
      return { blob: hit, actualKb: Math.max(1, Math.round(hit.size / 1024)) };
    }
  }

  const fallback = await encodeJpeg(sourceCanvas, 0.18);
  return { blob: fallback, actualKb: Math.max(1, Math.round(fallback.size / 1024)) };
}

/**
 * Converts white paper pixels to transparent alpha for digital signature / stamp PNG export.
 */
export async function canvasToTransparentSignatureBlob(
  sourceCanvas: HTMLCanvasElement
): Promise<Blob> {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.drawImage(sourceCanvas, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (lum > 236 && chroma < 24) {
      d[i + 3] = 0;
    } else if (lum > 195 && chroma < 28) {
      d[i + 3] = Math.max(0, Math.round(((236 - lum) / 41) * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png')
  );
  out.width = 0;
  out.height = 0;
  return blob;
}

/**
 * Applies optional Passport Studio post-processing in-place on a new canvas:
 * - Face Boost: lifts dull shadow midtones softly on phone selfies
 * - Border-seeded Flood-Fill BG Replace: swaps messy wall behind head with pure White or Sky Blue
 * - Name + Date of Photo (DOP) strip at bottom for SSC / Railway / UPSC forms
 * - Crisp 2px dark cut border
 */
export function applyPassportEnhancements(
  sourceCanvas: HTMLCanvasElement,
  opts: PassportStudioOptions
): HTMLCanvasElement {
  const needsWork =
    opts.faceBoost ||
    opts.bgMode !== 'keep' ||
    opts.addBorder ||
    opts.nameText.trim().length > 0 ||
    opts.dopText.trim().length > 0;

  if (!needsWork) return sourceCanvas;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceCanvas;
  ctx.drawImage(sourceCanvas, 0, 0);

  if (opts.faceBoost || opts.bgMode !== 'keep') {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;

    if (opts.faceBoost) {
      for (let i = 0; i < d.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const v = d[i + c] / 255;
          // Gentle midtone shadow lift (gamma 0.84) + slight warmth on red channel
          let lifted = Math.pow(v, 0.84) * 255;
          if (c === 0) lifted += 4;
          d[i + c] = lifted > 255 ? 255 : Math.round(lifted);
        }
      }
    }

    if (opts.bgMode !== 'keep') {
      // Sample border wall color along top & upper side edges (avoiding center head)
      let sr = 0,
        sg = 0,
        sb = 0,
        cnt = 0;
      const samplePts: Array<[number, number]> = [];
      for (let x = 2; x < w - 2; x += Math.max(2, Math.floor(w / 32))) {
        samplePts.push([x, 2]);
      }
      for (let y = 4; y < Math.floor(h * 0.55); y += Math.max(2, Math.floor(h / 24))) {
        samplePts.push([2, y], [w - 3, y]);
      }
      for (const [sx, sy] of samplePts) {
        const si = (sy * w + sx) * 4;
        sr += d[si];
        sg += d[si + 1];
        sb += d[si + 2];
        cnt++;
      }
      const refR = cnt > 0 ? sr / cnt : 220;
      const refG = cnt > 0 ? sg / cnt : 220;
      const refB = cnt > 0 ? sb / cnt : 220;

      // Fast BFS flood-fill from upper/side border pixels
      const visited = new Uint8Array(w * h);
      const bgMask = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const trySeed = (x: number, y: number) => {
        const p = y * w + x;
        if (visited[p]) return;
        const i = p * 4;
        const dist = Math.hypot(d[i] - refR, d[i + 1] - refG, d[i + 2] - refB);
        if (dist <= 62) {
          visited[p] = 1;
          queue[tail++] = p;
        }
      };

      for (let x = 0; x < w; x++) {
        trySeed(x, 0);
        trySeed(x, 1);
      }
      for (let y = 0; y < Math.floor(h * 0.78); y++) {
        trySeed(0, y);
        trySeed(w - 1, y);
      }

      while (head < tail) {
        const p = queue[head++];
        bgMask[p] = 1;
        const x = p % w;
        const y = (p / w) | 0;
        const pi = p * 4;
        const pr = d[pi];
        const pg = d[pi + 1];
        const pb = d[pi + 2];

        const neighbors = [
          x > 0 ? p - 1 : -1,
          x < w - 1 ? p + 1 : -1,
          y > 0 ? p - w : -1,
          y < Math.floor(h * 0.88) ? p + w : -1,
        ];
        for (const np of neighbors) {
          if (np < 0 || visited[np]) continue;
          visited[np] = 1;
          const ni = np * 4;
          const stepDist = Math.hypot(d[ni] - pr, d[ni + 1] - pg, d[ni + 2] - pb);
          const refDist = Math.hypot(d[ni] - refR, d[ni + 1] - refG, d[ni + 2] - refB);
          if (stepDist <= 22 && refDist <= 74) {
            queue[tail++] = np;
          }
        }
      }

      const [tr, tg, tb] = opts.bgMode === 'white' ? [255, 255, 255] : [214, 234, 252];
      for (let p = 0; p < w * h; p++) {
        if (bgMask[p]) {
          const i = p * 4;
          d[i] = tr;
          d[i + 1] = tg;
          d[i + 2] = tb;
        }
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  const nameClean = opts.nameText.trim().toUpperCase();
  const dopClean = opts.dopText.trim();
  if (nameClean || dopClean) {
    const lineCount = nameClean && dopClean ? 2 : 1;
    const stripH = Math.max(24, Math.round(h * (lineCount === 2 ? 0.145 : 0.1)));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, h - stripH, w, stripH);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, h - stripH, w, Math.max(1, Math.round(h * 0.004)));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(10, Math.round(stripH * (lineCount === 2 ? 0.36 : 0.52)));
    ctx.font = `700 ${fontSize}px sans-serif`;

    if (nameClean && dopClean) {
      ctx.fillText(nameClean, w / 2, h - stripH * 0.68, w - 12);
      ctx.fillText(`DOP: ${dopClean}`, w / 2, h - stripH * 0.28, w - 12);
    } else if (nameClean) {
      ctx.fillText(nameClean, w / 2, h - stripH * 0.5, w - 12);
    } else {
      ctx.fillText(`DOP: ${dopClean}`, w / 2, h - stripH * 0.5, w - 12);
    }
  }

  if (opts.addBorder) {
    const bw = Math.max(2, Math.round(Math.min(w, h) * 0.008));
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = bw;
    ctx.strokeRect(bw / 2, bw / 2, w - bw, h - bw);
  }

  return out;
}

/**
 * Composites positioned customer Photo / Signature stamps onto a form canvas
 * before adding to sheet or exporting.
 */
export async function renderFormOverlaysOnCanvas(
  baseCanvas: HTMLCanvasElement,
  overlays: PlacedFormOverlay[]
): Promise<HTMLCanvasElement> {
  if (overlays.length === 0) return baseCanvas;

  const out = document.createElement('canvas');
  out.width = baseCanvas.width;
  out.height = baseCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return baseCanvas;
  ctx.drawImage(baseCanvas, 0, 0);

  for (const ov of overlays) {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = ov.dataUrl;
    });
    if (!img) continue;
    const drawW = Math.max(20, ov.widthNorm * out.width);
    const drawH = drawW / Math.max(0.15, ov.aspectRatio);
    const x = ov.xNorm * out.width - drawW / 2;
    const y = ov.yNorm * out.height - drawH / 2;
    ctx.drawImage(img, x, y, drawW, drawH);
  }

  return out;
}

/**
 * Generates a crisp printable courier/parcel address label image (840x400px).
 */
export function renderAddressLabelDataUrl(
  toText: string,
  fromText: string
): { dataUrl: string; width: number; height: number } {
  const w = 840;
  const h = 400;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return { dataUrl: '', width: w, height: h };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // TO block (dominant top 65%)
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 22px sans-serif';
  ctx.fillText('TO:', 32, 48);

  const drawWrappedLines = (
    text: string,
    startX: number,
    startY: number,
    maxW: number,
    lineHeight: number,
    maxLines: number,
    font: string
  ) => {
    ctx.font = font;
    const rawParagraphs = text.split('\n').map((s) => s.trim()).filter(Boolean);
    const lines: string[] = [];
    for (const para of rawParagraphs) {
      const words = para.split(/\s+/);
      let current = '';
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxW && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
    }
    lines.slice(0, maxLines).forEach((line, i) => {
      ctx.fillText(line, startX, startY + i * lineHeight, maxW);
    });
  };

  drawWrappedLines(
    toText || 'Recipient Name, House/Street, City, State - PIN',
    32,
    84,
    w - 64,
    34,
    5,
    '600 24px sans-serif'
  );

  // Divider + FROM block
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 272);
  ctx.lineTo(w - 28, 272);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '700 17px sans-serif';
  ctx.fillText('FROM:', 32, 304);

  drawWrappedLines(
    fromText || 'Sender Name & Address / Phone',
    102,
    304,
    w - 132,
    24,
    3,
    '500 19px sans-serif'
  );

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return { dataUrl, width: w, height: h };
}

/**
 * Estimates slight camera tilt (-8 to +8 deg) from the dominant top/bottom edges
 * of a document or horizontal shoulder/frame alignment so operators can auto-level in 1 click.
 */
export function estimateDocumentTiltAngle(sourceCanvas: HTMLCanvasElement): number {
  const edgeMap = buildEdgeMap(sourceCanvas);
  const { w, h, grad, threshold } = edgeMap;
  const marginX = Math.max(4, Math.round(w * 0.04));
  const marginY = Math.max(4, Math.round(h * 0.04));

  const topPts: Array<{ x: number; y: number }> = [];
  const botPts: Array<{ x: number; y: number }> = [];
  const rays = 32;
  const xStart = Math.round(w * 0.18);
  const xEnd = Math.round(w * 0.82);

  for (let i = 0; i < rays; i++) {
    const x = Math.round(xStart + ((xEnd - xStart) * i) / (rays - 1));
    for (let y = marginY; y < Math.round(h * 0.45); y++) {
      if (grad[y * w + x] >= threshold) {
        topPts.push({ x, y });
        break;
      }
    }
    for (let y = h - marginY; y > Math.round(h * 0.55); y--) {
      if (grad[y * w + x] >= threshold) {
        botPts.push({ x, y });
        break;
      }
    }
  }

  const measureSlope = (pts: Array<{ x: number; y: number }>): number | null => {
    if (pts.length < 8) return null;
    const line = fitRobustLine(pts, true);
    if (!line || Math.abs(line.b) < 1e-4) return null;
    const slope = -line.a / line.b;
    const deg = (Math.atan(slope) * 180) / Math.PI;
    if (!Number.isFinite(deg) || Math.abs(deg) > 10) return null;
    return -deg;
  };

  const tDeg = measureSlope(topPts);
  const bDeg = measureSlope(botPts);
  let raw = 0;
  if (tDeg !== null && bDeg !== null && Math.abs(tDeg - bDeg) < 3.5) {
    raw = (tDeg + bDeg) / 2;
  } else if (tDeg !== null) {
    raw = tDeg;
  } else if (bDeg !== null) {
    raw = bDeg;
  }

  const clamped = Math.max(-8, Math.min(8, raw));
  return Math.round(clamped * 2) / 2;
}

/**
 * Offline Portrait Auto-Level & Head Centering:
 * Analyzes border wall color vs. foreground head silhouette in upper portrait region,
 * levels subtle head tilt (-6..+6 deg), and horizontally centers the head with balanced crown margin.
 */
export function autoLevelAndCenterPortrait(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w < 60 || h < 60) return sourceCanvas;

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceCanvas;
  const d = ctx.getImageData(0, 0, w, h).data;

  // Estimate border background RGB from outer left, top, and right margin pixels
  let sr = 0,
    sg = 0,
    sb = 0,
    cnt = 0;
  for (let x = 2; x < w - 2; x += Math.max(2, Math.floor(w / 24))) {
    const i = (2 * w + x) * 4;
    sr += d[i];
    sg += d[i + 1];
    sb += d[i + 2];
    cnt++;
  }
  for (let y = 4; y < Math.floor(h * 0.5); y += Math.max(2, Math.floor(h / 20))) {
    const li = (y * w + 2) * 4;
    const ri = (y * w + (w - 3)) * 4;
    sr += d[li] + d[ri];
    sg += d[li + 1] + d[ri + 1];
    sb += d[li + 2] + d[ri + 2];
    cnt += 2;
  }
  const refR = cnt > 0 ? sr / cnt : 230;
  const refG = cnt > 0 ? sg / cnt : 230;
  const refB = cnt > 0 ? sb / cnt : 230;

  let headMinY = h;
  let headSumX = 0;
  let headCount = 0;
  let upperSumX = 0;
  let upperCount = 0;
  let lowerSumX = 0;
  let lowerCount = 0;

  const yStart = Math.floor(h * 0.04);
  const yMid = Math.floor(h * 0.34);
  const yEnd = Math.floor(h * 0.62);
  const xMargin = Math.floor(w * 0.08);

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xMargin; x < w - xMargin; x++) {
      const i = (y * w + x) * 4;
      const dist = Math.hypot(d[i] - refR, d[i + 1] - refG, d[i + 2] - refB);
      const isForeground = dist > 38;
      if (!isForeground) continue;

      if (y < headMinY) headMinY = y;
      headSumX += x;
      headCount++;
      if (y < yMid) {
        upperSumX += x;
        upperCount++;
      } else {
        lowerSumX += x;
        lowerCount++;
      }
    }
  }

  if (headCount < w * h * 0.02) {
    return sourceCanvas;
  }

  const headCenterX = headSumX / headCount;
  const shiftX = Math.max(-w * 0.14, Math.min(w * 0.14, w / 2 - headCenterX));

  // Ideal crown space ~ 7% of photo height
  const targetTopY = h * 0.075;
  const shiftY = Math.max(-h * 0.08, Math.min(h * 0.08, targetTopY - headMinY));

  let tiltDeg = 0;
  if (upperCount > 60 && lowerCount > 60) {
    const ux = upperSumX / upperCount;
    const lx = lowerSumX / lowerCount;
    const dy = (yEnd - yStart) * 0.5;
    const angle = (Math.atan2(ux - lx, dy) * 180) / Math.PI;
    if (Number.isFinite(angle) && Math.abs(angle) > 0.6 && Math.abs(angle) <= 12) {
      tiltDeg = Math.max(-5, Math.min(5, -angle * 0.55));
    }
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  if (!octx) return sourceCanvas;

  octx.fillStyle = `rgb(${Math.round(refR)}, ${Math.round(refG)}, ${Math.round(refB)})`;
  octx.fillRect(0, 0, w, h);

  octx.save();
  octx.translate(w / 2 + shiftX, h / 2 + shiftY);
  octx.rotate((tiltDeg * Math.PI) / 180);
  // Subtle 4% zoom cushion so small shifts/rotations never leave edge seams
  const padScale = 1.04;
  octx.drawImage(sourceCanvas, (-w * padScale) / 2, (-h * padScale) / 2, w * padScale, h * padScale);
  octx.restore();

  return out;
}

/**
 * Combines two photographed pages (e.g. open Bank Passbook, Ration Card, or 2-Page Certificate)
 * with auto-corner perspective crop, size-matching, and document cleaning into one aligned spread.
 */
export async function buildPassbookSpreadDataUrl(
  blobA: Blob,
  blobB: Blob,
  opts: {
    orientation: 'side-by-side' | 'top-bottom';
    autoCrop: boolean;
    autoClean: boolean;
    showDivider: boolean;
  }
): Promise<{ dataUrl: string; width: number; height: number }> {
  const processHalf = async (blob: Blob): Promise<HTMLCanvasElement> => {
    if (opts.autoCrop) {
      const { canvas: work } = await loadWorkingCanvas(blob, 0, 950);
      const corners = detectDocumentCorners(work);
      work.width = 0;
      work.height = 0;
      const warped = await warpPerspectiveFromBlob(blob, corners, 0, 1400);
      if (!opts.autoClean) return warped;
      const cleaned = applyDocumentClean(warped, 'auto', DEFAULT_ADJUSTMENTS);
      if (cleaned !== warped) {
        warped.width = 0;
        warped.height = 0;
      }
      return cleaned;
    }

    const { canvas: raw } = await loadWorkingCanvas(blob, 0, 1400);
    if (!opts.autoClean) return raw;
    const cleaned = applyDocumentClean(raw, 'auto', DEFAULT_ADJUSTMENTS);
    if (cleaned !== raw) {
      raw.width = 0;
      raw.height = 0;
    }
    return cleaned;
  };

  const cA = await processHalf(blobA);
  const cB = await processHalf(blobB);

  const gap = 24;
  const pad = 28;
  let drawWA: number, drawHA: number, drawWB: number, drawHB: number;
  let totalW: number, totalH: number;

  if (opts.orientation === 'side-by-side') {
    const targetH = Math.max(600, Math.min(1250, Math.round((cA.height + cB.height) / 2)));
    drawHA = targetH;
    drawWA = Math.max(120, Math.round((cA.width / Math.max(1, cA.height)) * targetH));
    drawHB = targetH;
    drawWB = Math.max(120, Math.round((cB.width / Math.max(1, cB.height)) * targetH));
    totalW = pad * 2 + drawWA + gap + drawWB;
    totalH = pad * 2 + targetH;
  } else {
    const targetW = Math.max(700, Math.min(1400, Math.round((cA.width + cB.width) / 2)));
    drawWA = targetW;
    drawHA = Math.max(120, Math.round((cA.height / Math.max(1, cA.width)) * targetW));
    drawWB = targetW;
    drawHB = Math.max(120, Math.round((cB.height / Math.max(1, cB.width)) * targetW));
    totalW = pad * 2 + targetW;
    totalH = pad * 2 + drawHA + gap + drawHB;
  }

  const out = document.createElement('canvas');
  out.width = totalW;
  out.height = totalH;
  const ctx = out.getContext('2d', { alpha: false });
  if (!ctx) {
    cA.width = 0;
    cA.height = 0;
    cB.width = 0;
    cB.height = 0;
    return { dataUrl: '', width: 0, height: 0 };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalW, totalH);

  if (opts.orientation === 'side-by-side') {
    ctx.drawImage(cA, pad, pad, drawWA, drawHA);
    ctx.drawImage(cB, pad + drawWA + gap, pad, drawWB, drawHB);
    if (opts.showDivider) {
      ctx.save();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      const divX = pad + drawWA + gap / 2;
      ctx.beginPath();
      ctx.moveTo(divX, pad);
      ctx.lineTo(divX, totalH - pad);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.drawImage(cA, pad, pad, drawWA, drawHA);
    ctx.drawImage(cB, pad, pad + drawHA + gap, drawWB, drawHB);
    if (opts.showDivider) {
      ctx.save();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      const divY = pad + drawHA + gap / 2;
      ctx.beginPath();
      ctx.moveTo(pad, divY);
      ctx.lineTo(totalW - pad, divY);
      ctx.stroke();
      ctx.restore();
    }
  }

  const dataUrl = out.toDataURL('image/jpeg', 0.92);
  cA.width = 0;
  cA.height = 0;
  cB.width = 0;
  cB.height = 0;
  out.width = 0;
  out.height = 0;

  return { dataUrl, width: totalW, height: totalH };
}

