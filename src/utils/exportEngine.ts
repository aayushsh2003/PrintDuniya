import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import { jsPDF } from 'jspdf';
import type { DuplexPass, PaperSize, SheetSettings, SheetSlotItem } from '../types';

export interface PlacedItem {
  item: SheetSlotItem;
  personIndex?: number;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
}

export interface ComputedPage {
  pageIndex: number;
  widthMm: number;
  heightMm: number;
  placements: PlacedItem[];
}

export interface PassportPersonSummary {
  id: string;
  name: string;
  copies: number;
  startPage: number;
  endPage: number;
  personIndex: number;
}

export interface PassportSheetAnalysis {
  cols: number;
  rowsPerPage: number;
  slotsPerPage: number;
  totalPhotos: number;
  totalPages: number;
  allFitOnOnePage: boolean;
  overflowCount: number;
  lastPageUsedBottomMm: number;
  lastPageBlankBottomMm: number;
  lastPageUsedPercent: number;
  people: PassportPersonSummary[];
}

export const PAPER_DIMENSIONS: Record<PaperSize, { widthMm: number; heightMm: number; label: string }> = {
  A4: { widthMm: 210, heightMm: 297, label: 'A4 (210 × 297 mm)' },
  LETTER: { widthMm: 215.9, heightMm: 279.4, label: 'Letter (215.9 × 279.4 mm)' },
  PHOTO_4X6: { widthMm: 101.6, heightMm: 152.4, label: '4×6" Photo (102 × 152 mm)' },
};

function fitInsideBox(
  aspectRatio: number,
  maxW: number,
  maxH: number
): { wMm: number; hMm: number } {
  const safeRatio = aspectRatio > 0.05 ? aspectRatio : 1.585;
  let wMm = maxW;
  let hMm = wMm / safeRatio;
  if (hMm > maxH) {
    hMm = maxH;
    wMm = hMm * safeRatio;
  }
  return { wMm, hMm };
}

export function computeSheetPages(
  items: SheetSlotItem[],
  settings: SheetSettings
): ComputedPage[] {
  const { widthMm, heightMm } = PAPER_DIMENSIONS[settings.paperSize];
  const marginMm = Math.max(5, Math.min(22, settings.marginMm || 12));
  const usableW = widthMm - marginMm * 2;
  const usableH = heightMm - marginMm * 2;

  if (items.length === 0) {
    return [{ pageIndex: 0, widthMm, heightMm, placements: [] }];
  }

  if (settings.layoutMode === 'id-stack') {
    const targetCardW = Math.min(usableW - 10, 85.6 * (settings.idScalePercent / 100));
    const maxCardH = Math.min(115, (usableH - settings.gapMm) / 2);

    const pairs: SheetSlotItem[][] = [];
    for (let i = 0; i < items.length; i += 2) {
      pairs.push(items.slice(i, i + 2));
    }

    const pages: ComputedPage[] = [];

    const nudgeX = Math.max(-5, Math.min(5, settings.pvcNudgeXMm || 0));
    const nudgeY = Math.max(-5, Math.min(5, settings.pvcNudgeYMm || 0));

    for (let p = 0; p < pairs.length; p++) {
      const pair = pairs[p];
      const placements: PlacedItem[] = [];

      if (settings.duplicateIdPair && pair.length >= 1) {
        const colW = Math.min(targetCardW, (usableW - 14) / 2);
        const colCenters = [widthMm / 2 - colW / 2 - 7, widthMm / 2 + colW / 2 + 7];

        const sized = pair.map((item) => fitInsideBox(item.width / item.height, colW, maxCardH));
        const totalStackH =
          sized.reduce((acc, s) => acc + s.hMm, 0) + (sized.length > 1 ? settings.gapMm : 0);
        const startY = Math.max(marginMm, (heightMm - totalStackH) / 2);

        for (const centerX of colCenters) {
          let curY = startY;
          pair.forEach((item, idx) => {
            const { wMm, hMm } = sized[idx];
            placements.push({
              item,
              xMm: Math.max(0, centerX - wMm / 2 + nudgeX),
              yMm: Math.max(0, curY + nudgeY),
              wMm,
              hMm,
            });
            curY += hMm + settings.gapMm;
          });
        }
      } else {
        const sized = pair.map((item) => fitInsideBox(item.width / item.height, targetCardW, maxCardH));
        const totalStackH =
          sized.reduce((acc, s) => acc + s.hMm, 0) + (sized.length > 1 ? settings.gapMm : 0);
        let curY = Math.max(marginMm, (heightMm - totalStackH) / 2);

        pair.forEach((item, idx) => {
          const { wMm, hMm } = sized[idx];
          placements.push({
            item,
            xMm: Math.max(0, (widthMm - wMm) / 2 + nudgeX),
            yMm: Math.max(0, curY + nudgeY),
            wMm,
            hMm,
          });
          curY += hMm + settings.gapMm;
        });
      }

      pages.push({ pageIndex: p, widthMm, heightMm, placements });
    }

    return pages;
  }

  if (settings.layoutMode === 'full-page') {
    return items.map((item, idx) => {
      const { wMm, hMm } = fitInsideBox(item.width / item.height, usableW, usableH);
      return {
        pageIndex: idx,
        widthMm,
        heightMm,
        placements: [
          {
            item,
            xMm: (widthMm - wMm) / 2,
            yMm: (heightMm - hMm) / 2,
            wMm,
            hMm,
          },
        ],
      };
    });
  }

  if (settings.layoutMode === 'two-up') {
    const pages: ComputedPage[] = [];
    const slotMaxH = (usableH - settings.gapMm) / 2;
    for (let i = 0; i < items.length; i += 2) {
      const chunk = items.slice(i, i + 2);
      const placements: PlacedItem[] = [];
      let curY = marginMm;
      chunk.forEach((item) => {
        const { wMm, hMm } = fitInsideBox(item.width / item.height, usableW, slotMaxH);
        const yCenteredInSlot = curY + (slotMaxH - hMm) / 2;
        placements.push({
          item,
          xMm: (widthMm - wMm) / 2,
          yMm: yCenteredInSlot,
          wMm,
          hMm,
        });
        curY += slotMaxH + settings.gapMm;
      });
      pages.push({ pageIndex: pages.length, widthMm, heightMm, placements });
    }
    return pages;
  }

  if (settings.layoutMode === 'passport-grid') {
    const isPhoto4x6 = settings.paperSize === 'PHOTO_4X6';
    const variant = settings.passportVariant || 'standard';

    if (variant === 'combo-stamp') {
      // Combo sheet: Passport photos (35x45mm) using items[0] + Stamp photos (20x25mm) using items[1] || items[0]
      const primaryItem = items[0];
      const stampItem = items[1] || items[0];
      const passCols = isPhoto4x6 ? 2 : 4;
      const passRows = 2;
      const passW = 35;
      const passH = 45;
      const passGap = isPhoto4x6 ? 3 : Math.min(8, Math.max(2, settings.passportGapMm ?? 4));

      const stampCols = 4;
      const stampRows = isPhoto4x6 ? 1 : 2;
      const stampW = 20;
      const stampH = 25;
      const stampGapX = isPhoto4x6 ? 3 : 6;
      const stampGapY = 3;
      const sectionGap = isPhoto4x6 ? 6 : 8;

      const passGridW = passCols * passW + (passCols - 1) * passGap;
      const passGridH = passRows * passH + (passRows - 1) * passGap;
      const stampGridW = stampCols * stampW + (stampCols - 1) * stampGapX;

      const startY = Math.max(4, settings.passportMarginMm ?? 6);
      const passStartX = Math.max(2, (widthMm - passGridW) / 2);
      const stampStartX = Math.max(2, (widthMm - stampGridW) / 2);

      const placements: PlacedItem[] = [];
      for (let r = 0; r < passRows; r++) {
        for (let c = 0; c < passCols; c++) {
          placements.push({
            item: primaryItem,
            personIndex: 0,
            xMm: passStartX + c * (passW + passGap),
            yMm: startY + r * (passH + passGap),
            wMm: passW,
            hMm: passH,
          });
        }
      }
      const stampStartY = startY + passGridH + sectionGap;
      for (let r = 0; r < stampRows; r++) {
        for (let c = 0; c < stampCols; c++) {
          placements.push({
            item: stampItem,
            personIndex: items[1] ? 1 : 0,
            xMm: stampStartX + c * (stampW + stampGapX),
            yMm: stampStartY + r * (stampH + stampGapY),
            wMm: stampW,
            hMm: stampH,
          });
        }
      }
      return [{ pageIndex: 0, widthMm, heightMm, placements }];
    }

    // Standard 35x45mm or Visa 2x2" (51x51mm): Top-down minimal-paper multi-person packing
    const isVisa = variant === 'visa-2x2';
    const gap = Math.max(2, Math.min(12, settings.passportGapMm ?? 3));
    const marginX = isPhoto4x6 ? 3 : Math.max(4, Math.min(18, settings.passportMarginMm ?? 6));
    const marginTop = isPhoto4x6 ? 3 : Math.max(4, Math.min(18, settings.passportMarginMm ?? 6));
    const pUsableW = widthMm - marginX * 2;
    const pUsableH = heightMm - marginTop * 2;

    const photoW = isVisa
      ? isPhoto4x6
        ? Math.min(50.8, (widthMm - 3 - gap) / 2)
        : 51
      : 35;
    const photoH = isVisa ? photoW : 45;

    const maxColsFit = Math.max(1, Math.floor((pUsableW + gap) / (photoW + gap)));
    const cols =
      !isVisa && !isPhoto4x6 && settings.passportCols === 4
        ? Math.min(4, maxColsFit)
        : maxColsFit;
    const rowsPerPage = Math.max(1, Math.floor((pUsableH + gap) / (photoH + gap)));

    const gridW = cols * photoW + (cols - 1) * gap;
    const startX = Math.max(2, (widthMm - gridW) / 2);
    const startY = marginTop;
    const packTight = settings.passportPackTight !== false;
    const defaultCopies = Math.max(1, Math.round(settings.passportCount || 8));

    const pagesMap = new Map<number, PlacedItem[]>();
    let curPage = 0;
    let curRow = 0;
    let curCol = 0;

    const advanceSlot = () => {
      curCol += 1;
      if (curCol >= cols) {
        curCol = 0;
        curRow += 1;
        if (curRow >= rowsPerPage) {
          curRow = 0;
          curPage += 1;
        }
      }
    };

    items.forEach((item, personIdx) => {
      const copies = Math.max(1, Math.min(120, Math.round(item.copies ?? defaultCopies)));
      if (!packTight && personIdx > 0 && curCol > 0) {
        curCol = 0;
        curRow += 1;
        if (curRow >= rowsPerPage) {
          curRow = 0;
          curPage += 1;
        }
      }

      for (let k = 0; k < copies; k++) {
        if (!pagesMap.has(curPage)) pagesMap.set(curPage, []);
        pagesMap.get(curPage)!.push({
          item,
          personIndex: personIdx,
          xMm: startX + curCol * (photoW + gap),
          yMm: startY + curRow * (photoH + gap),
          wMm: photoW,
          hMm: photoH,
        });
        advanceSlot();
      }
    });

    const pages: ComputedPage[] = [];
    const totalPagesCount = Math.max(1, ...Array.from(pagesMap.keys()).map((p) => p + 1));
    for (let p = 0; p < totalPagesCount; p++) {
      pages.push({
        pageIndex: p,
        widthMm,
        heightMm,
        placements: pagesMap.get(p) || [],
      });
    }
    return pages;
  }

  if (settings.layoutMode === 'labels-grid') {
    // Courier / Parcel address sticker sheet: 12-Up (2x6) or 24-Up (3x8) on A4/Letter
    const isPhoto4x6 = settings.paperSize === 'PHOTO_4X6';
    const is24 = settings.labelsPerPage === 24;
    const cols = isPhoto4x6 ? 2 : is24 ? 3 : 2;
    const rows = isPhoto4x6 ? (is24 ? 4 : 3) : is24 ? 8 : 6;
    const totalSlots = cols * rows;
    const colGap = Math.max(3, Math.min(8, settings.gapMm * 0.4));
    const rowGap = Math.max(3, Math.min(8, settings.gapMm * 0.35));
    const cellW = (usableW - colGap * (cols - 1)) / cols;
    const cellH = (usableH - rowGap * (rows - 1)) / rows;

    const pageCount = Math.max(1, Math.ceil(items.length / totalSlots));
    const pages: ComputedPage[] = [];

    for (let p = 0; p < pageCount; p++) {
      const placements: PlacedItem[] = [];
      const startIdx = p * totalSlots;
      for (let slot = 0; slot < totalSlots; slot++) {
        const sourceItem =
          items.length <= totalSlots
            ? items[slot % items.length]
            : items[startIdx + slot];
        if (!sourceItem) break;
        const c = slot % cols;
        const r = Math.floor(slot / cols);
        const { wMm, hMm } = fitInsideBox(sourceItem.width / sourceItem.height, cellW, cellH);
        const cellX = marginMm + c * (cellW + colGap);
        const cellY = marginMm + r * (cellH + rowGap);
        placements.push({
          item: sourceItem,
          xMm: cellX + (cellW - wMm) / 2,
          yMm: cellY + (cellH - hMm) / 2,
          wMm,
          hMm,
        });
      }
      pages.push({ pageIndex: p, widthMm, heightMm, placements });
    }
    return pages;
  }

  if (settings.layoutMode === 'multi-id-8') {
    // 2 columns x 4 rows = 8 CR80 ID cards (4 Front+Back customer pairs) per A4/Letter sheet for lamination
    const pages: ComputedPage[] = [];
    const colGap = Math.max(6, Math.min(14, settings.gapMm));
    const rowGap = Math.max(4, Math.min(10, settings.gapMm * 0.6));
    const cellW = Math.min(85.6 * (settings.idScalePercent / 100), (usableW - colGap) / 2);
    const cellH = (usableH - rowGap * 3) / 4;
    const gridW = cellW * 2 + colGap;
    const startX = Math.max(marginMm, (widthMm - gridW) / 2);

    const nudgeX = Math.max(-5, Math.min(5, settings.pvcNudgeXMm || 0));
    const nudgeY = Math.max(-5, Math.min(5, settings.pvcNudgeYMm || 0));

    for (let i = 0; i < items.length; i += 8) {
      const chunk = items.slice(i, i + 8);
      const placements: PlacedItem[] = chunk.map((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const { wMm, hMm } = fitInsideBox(item.width / item.height, cellW, cellH);
        const cellX = startX + col * (cellW + colGap);
        const cellY = marginMm + row * (cellH + rowGap);
        return {
          item,
          xMm: Math.max(0, cellX + (cellW - wMm) / 2 + nudgeX),
          yMm: Math.max(0, cellY + (cellH - hMm) / 2 + nudgeY),
          wMm,
          hMm,
        };
      });
      pages.push({ pageIndex: pages.length, widthMm, heightMm, placements });
    }
    return pages;
  }

  // grid-4up (2x2 grid per page)
  const pages: ComputedPage[] = [];
  const cellW = (usableW - 10) / 2;
  const cellH = (usableH - settings.gapMm) / 2;
  for (let i = 0; i < items.length; i += 4) {
    const chunk = items.slice(i, i + 4);
    const placements: PlacedItem[] = chunk.map((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const { wMm, hMm } = fitInsideBox(item.width / item.height, cellW, cellH);
      const cellX = marginMm + col * (cellW + 10);
      const cellY = marginMm + row * (cellH + settings.gapMm);
      return {
        item,
        xMm: cellX + (cellW - wMm) / 2,
        yMm: cellY + (cellH - hMm) / 2,
        wMm,
        hMm,
      };
    });
    pages.push({ pageIndex: pages.length, widthMm, heightMm, placements });
  }
  return pages;
}

export function analyzePassportSheetFit(
  items: SheetSlotItem[],
  settings: SheetSettings
): PassportSheetAnalysis {
  const { widthMm, heightMm } = PAPER_DIMENSIONS[settings.paperSize];
  const isPhoto4x6 = settings.paperSize === 'PHOTO_4X6';
  const variant = settings.passportVariant || 'standard';
  const isVisa = variant === 'visa-2x2';
  const gap = Math.max(2, Math.min(12, settings.passportGapMm ?? 3));
  const marginX = isPhoto4x6 ? 3 : Math.max(4, Math.min(18, settings.passportMarginMm ?? 6));
  const marginTop = isPhoto4x6 ? 3 : Math.max(4, Math.min(18, settings.passportMarginMm ?? 6));
  const pUsableW = widthMm - marginX * 2;
  const pUsableH = heightMm - marginTop * 2;

  const photoW = isVisa
    ? isPhoto4x6
      ? Math.min(50.8, (widthMm - 3 - gap) / 2)
      : 51
    : 35;
  const photoH = isVisa ? photoW : 45;
  const maxColsFit = Math.max(1, Math.floor((pUsableW + gap) / (photoW + gap)));
  const cols =
    !isVisa && !isPhoto4x6 && settings.passportCols === 4
      ? Math.min(4, maxColsFit)
      : maxColsFit;
  const rowsPerPage = Math.max(1, Math.floor((pUsableH + gap) / (photoH + gap)));
  const slotsPerPage = cols * rowsPerPage;

  if (items.length === 0) {
    return {
      cols,
      rowsPerPage,
      slotsPerPage,
      totalPhotos: 0,
      totalPages: 1,
      allFitOnOnePage: true,
      overflowCount: 0,
      lastPageUsedBottomMm: 0,
      lastPageBlankBottomMm: Math.round(heightMm),
      lastPageUsedPercent: 0,
      people: [],
    };
  }

  const pages = computeSheetPages(items, { ...settings, layoutMode: 'passport-grid' });
  const defaultCopies = Math.max(1, Math.round(settings.passportCount || 8));

  const people: PassportPersonSummary[] = items.map((item, idx) => {
    const copies =
      variant === 'combo-stamp'
        ? idx === 0
          ? isPhoto4x6
            ? 4
            : 8
          : isPhoto4x6
          ? 4
          : 8
        : Math.max(1, Math.min(120, Math.round(item.copies ?? defaultCopies)));
    let startPage = 1;
    let endPage = 1;
    const matchedPages: number[] = [];
    pages.forEach((p) => {
      if (p.placements.some((pl) => pl.personIndex === idx || pl.item.id === item.id)) {
        matchedPages.push(p.pageIndex + 1);
      }
    });
    if (matchedPages.length > 0) {
      startPage = matchedPages[0];
      endPage = matchedPages[matchedPages.length - 1];
    }
    return {
      id: item.id,
      name: item.name,
      copies,
      startPage,
      endPage,
      personIndex: idx,
    };
  });

  const totalPhotos = pages.reduce((sum, p) => sum + p.placements.length, 0);
  const page1Count = pages[0]?.placements.length || 0;
  const overflowCount = Math.max(0, totalPhotos - page1Count);
  const lastPage = pages[pages.length - 1];
  const lastPageBottom =
    lastPage && lastPage.placements.length > 0
      ? Math.max(...lastPage.placements.map((pl) => pl.yMm + pl.hMm))
      : 0;
  const usedBottomMm = Math.round(lastPageBottom);
  const blankBottomMm = Math.max(0, Math.round(heightMm - lastPageBottom - 4));
  const usedPercent = Math.min(100, Math.round((lastPageBottom / heightMm) * 100));

  return {
    cols,
    rowsPerPage,
    slotsPerPage,
    totalPhotos,
    totalPages: pages.length,
    allFitOnOnePage: pages.length === 1,
    overflowCount,
    lastPageUsedBottomMm: usedBottomMm,
    lastPageBlankBottomMm: blankBottomMm,
    lastPageUsedPercent: usedPercent,
    people,
  };
}

export function applyPrinterScale(
  pages: ComputedPage[],
  printerScalePercent = 100
): ComputedPage[] {
  const safePercent = Math.max(92, Math.min(108, printerScalePercent || 100));
  if (Math.abs(safePercent - 100) < 0.05) return pages;
  const factor = safePercent / 100;
  return pages.map((page) => {
    const cx = page.widthMm / 2;
    const cy = page.heightMm / 2;
    return {
      ...page,
      placements: page.placements.map((p) => ({
        ...p,
        xMm: cx + (p.xMm - cx) * factor,
        yMm: cy + (p.yMm - cy) * factor,
        wMm: p.wMm * factor,
        hMm: p.hMm * factor,
      })),
    };
  });
}

export function filterPagesByDuplexPass(
  pages: ComputedPage[],
  duplexPass: DuplexPass = 'all'
): ComputedPage[] {
  if (duplexPass === 'all' || pages.length <= 1) return pages;
  const filtered = pages.filter((p) =>
    duplexPass === 'odd' ? (p.pageIndex + 1) % 2 === 1 : (p.pageIndex + 1) % 2 === 0
  );
  return filtered.length > 0 ? filtered : pages;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function mmToDocxPx(mm: number): number {
  return Math.round((mm * 96) / 25.4);
}

async function transformDataUrlForExport(
  dataUrl: string,
  mirrorMode: boolean,
  watermarkText: string,
  maxDim?: number,
  jpegQuality = 0.92
): Promise<string> {
  const wm = watermarkText.trim();
  if (!mirrorMode && !wm && !maxDim) return dataUrl;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for export'));
    el.src = dataUrl;
  });
  const scale = maxDim ? Math.min(1, maxDim / Math.max(img.width, img.height)) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(40, Math.round(img.width * scale));
  canvas.height = Math.max(40, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return dataUrl;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  if (mirrorMode) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  if (wm) {
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-Math.PI / 6.5);
    const fontSize = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) * 0.085));
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = Math.max(2, fontSize * 0.1);
    ctx.strokeText(wm.toUpperCase(), 0, 0, canvas.width * 0.92);
    ctx.fillText(wm.toUpperCase(), 0, 0, canvas.width * 0.92);
    ctx.restore();
  }

  const out = canvas.toDataURL('image/jpeg', jpegQuality);
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

async function resolveExportItems(
  items: SheetSlotItem[],
  mirrorMode: boolean,
  watermarkText: string,
  maxDim?: number,
  jpegQuality = 0.92
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const item of items) {
    if (map.has(item.id)) continue;
    map.set(
      item.id,
      await transformDataUrlForExport(item.dataUrl, mirrorMode, watermarkText, maxDim, jpegQuality)
    );
  }
  return map;
}

function buildJsPdfDocument(
  pages: ComputedPage[],
  settings: SheetSettings,
  dataUrlMap: Map<string, string>
): jsPDF {
  const format: 'a4' | 'letter' | [number, number] =
    settings.paperSize === 'A4'
      ? 'a4'
      : settings.paperSize === 'LETTER'
      ? 'letter'
      : [101.6, 152.4];
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
    compress: true,
  });

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) doc.addPage(format, 'portrait');

    for (const placed of page.placements) {
      const imgUrl = dataUrlMap.get(placed.item.id) || placed.item.dataUrl;
      const isJpeg = imgUrl.startsWith('data:image/jpeg');
      doc.addImage(
        imgUrl,
        isJpeg ? 'JPEG' : 'PNG',
        placed.xMm,
        placed.yMm,
        placed.wMm,
        placed.hMm,
        undefined,
        'FAST'
      );

      if (settings.showCutGuides) {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.22);
        doc.setLineDashPattern([1.6, 1.6], 0);
        doc.rect(placed.xMm, placed.yMm, placed.wMm, placed.hMm);
        doc.setLineDashPattern([], 0);

        if (settings.layoutMode === 'passport-grid') {
          const tick = 1.4;
          const x1 = placed.xMm;
          const y1 = placed.yMm;
          const x2 = placed.xMm + placed.wMm;
          const y2 = placed.yMm + placed.hMm;
          doc.setDrawColor(71, 85, 105);
          doc.setLineWidth(0.24);
          // Corner crop tick marks (stay tight around photo so blank bottom stays clean)
          doc.line(x1 - tick, y1, x1, y1);
          doc.line(x1, y1 - tick, x1, y1);
          doc.line(x2, y1, x2 + tick, y1);
          doc.line(x2, y1 - tick, x2, y1);
          doc.line(x1 - tick, y2, x1, y2);
          doc.line(x1, y2, x1, y2 + tick);
          doc.line(x2, y2, x2 + tick, y2);
          doc.line(x2, y2, x2, y2 + tick);
        }
      }
    }
  });

  return doc;
}

export async function exportToPdf(
  items: SheetSlotItem[],
  settings: SheetSettings,
  fileName = 'PrintDuniya_Sheet.pdf',
  targetMaxKb?: number
): Promise<{ actualKb: number }> {
  const allPages = computeSheetPages(items, settings);
  const filteredPages = filterPagesByDuplexPass(allPages, settings.duplexPass);
  const pages = applyPrinterScale(filteredPages, settings.printerScalePercent);

  if (!targetMaxKb || targetMaxKb <= 0) {
    const dataUrlMap = await resolveExportItems(
      items,
      Boolean(settings.mirrorMode),
      settings.watermarkText || ''
    );
    const doc = buildJsPdfDocument(pages, settings, dataUrlMap);
    const bytes = doc.output('arraybuffer').byteLength;
    doc.save(fileName);
    return { actualKb: Math.max(1, Math.round(bytes / 1024)) };
  }

  const maxBytes = Math.max(40, targetMaxKb) * 1024;
  const presets: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1650, quality: 0.78 },
    { maxDim: 1200, quality: 0.62 },
    { maxDim: 900, quality: 0.46 },
    { maxDim: 680, quality: 0.34 },
    { maxDim: 500, quality: 0.24 },
  ];

  let finalDoc: jsPDF | null = null;
  let finalBytes = 0;

  for (const step of presets) {
    const dataUrlMap = await resolveExportItems(
      items,
      Boolean(settings.mirrorMode),
      settings.watermarkText || '',
      step.maxDim,
      step.quality
    );
    const candidate = buildJsPdfDocument(pages, settings, dataUrlMap);
    const bytes = candidate.output('arraybuffer').byteLength;
    finalDoc = candidate;
    finalBytes = bytes;
    if (bytes <= maxBytes) break;
  }

  if (finalDoc) {
    finalDoc.save(fileName);
  }
  return { actualKb: Math.max(1, Math.round(finalBytes / 1024)) };
}

export function exportCalibrationRulerPdf(
  fileName = 'PrintDuniya_85.6mm_Calibration.pdf'
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setFontSize(14);
  doc.text('PrintDuniya — Printer Size Calibration Card', 20, 24);
  doc.setFontSize(10);
  doc.text(
    '1. Print this sheet at 100% / Actual Size (no fit-to-page).',
    20,
    33
  );
  doc.text(
    '2. Measure the outer box width below with a ruler (ideal CR80 ID width = 85.6 mm).',
    20,
    39
  );
  doc.text(
    '3. Enter your measured mm inside PrintDuniya -> Sheet -> Calibrate mm.',
    20,
    45
  );

  const boxX = 62.2;
  const boxY = 64;
  const boxW = 85.6;
  const boxH = 54;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.rect(boxX, boxY, boxW, boxH);

  // Millimeter ruler ticks along top and bottom edge
  for (let mm = 0; mm <= 85; mm += 1) {
    const isMajor = mm % 10 === 0;
    const isMid = mm % 5 === 0;
    const tickH = isMajor ? 5 : isMid ? 3.2 : 1.8;
    doc.setLineWidth(isMajor ? 0.35 : 0.2);
    doc.line(boxX + mm, boxY, boxX + mm, boxY + tickH);
    if (isMajor) {
      doc.setFontSize(7);
      doc.text(`${mm}`, boxX + mm, boxY + 9, { align: 'center' });
    }
  }

  doc.setFontSize(11);
  doc.text('EXACT 85.6 mm × 54.0 mm (CR80 ID CARD)', boxX + boxW / 2, boxY + 30, {
    align: 'center',
  });
  doc.setFontSize(8);
  doc.text('PrintDuniya Offline Calibration Bar', boxX + boxW / 2, boxY + 37, {
    align: 'center',
  });

  doc.save(fileName);
}

/**
 * Generates an offline Inkjet Nozzle-Check & Printhead Cleaning Strip PDF
 * (either a tiny top-corner strip for scrap paper or a full A4 alignment check).
 */
export function exportNozzleCheckPdf(
  mode: 'corner-strip' | 'full-a4' = 'corner-strip',
  fileName?: string
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const drawNozzleBlock = (x: number, y: number, scale = 1) => {
    doc.setFontSize(9 * scale);
    doc.setTextColor(15, 23, 42);
    doc.text('PrintDuniya CMYK + K Nozzle Health Strip', x, y + 4 * scale);

    const colors: Array<{ label: string; rgb: [number, number, number] }> = [
      { label: 'C', rgb: [0, 174, 239] },
      { label: 'M', rgb: [236, 0, 140] },
      { label: 'Y', rgb: [255, 242, 0] },
      { label: 'K', rgb: [15, 23, 42] },
    ];

    colors.forEach((c, idx) => {
      const bx = x + idx * 18 * scale;
      const by = y + 7 * scale;
      doc.setFillColor(c.rgb[0], c.rgb[1], c.rgb[2]);
      doc.rect(bx, by, 15 * scale, 6 * scale, 'F');
      doc.setFontSize(7 * scale);
      doc.setTextColor(71, 85, 105);
      doc.text(c.label, bx + 7.5 * scale, by + 9.5 * scale, { align: 'center' });
    });

    // Fine diagonal staircase lines (reveal clogged nozzles immediately)
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.2);
    const gx = x;
    const gy = y + 20 * scale;
    for (let i = 0; i < 12; i++) {
      doc.line(gx + i * 5.8 * scale, gy, gx + i * 5.8 * scale + 3 * scale, gy + 5 * scale);
    }
    doc.setDrawColor(0, 174, 239);
    for (let i = 0; i < 12; i++) {
      doc.line(gx + i * 5.8 * scale, gy + 6 * scale, gx + i * 5.8 * scale + 3 * scale, gy + 11 * scale);
    }
    doc.setDrawColor(236, 0, 140);
    for (let i = 0; i < 12; i++) {
      doc.line(gx + i * 5.8 * scale, gy + 12 * scale, gx + i * 5.8 * scale + 3 * scale, gy + 17 * scale);
    }
  };

  if (mode === 'corner-strip') {
    drawNozzleBlock(10, 10, 1);
  } else {
    doc.setFontSize(13);
    doc.text('PrintDuniya — Full A4 Nozzle Check & Color Calibration Sheet', 15, 18);
    drawNozzleBlock(15, 26, 1.35);
    drawNozzleBlock(110, 26, 1.35);
    // Gradient bars
    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const shade = Math.round((s / (steps - 1)) * 255);
      doc.setFillColor(shade, shade, shade);
      doc.rect(15 + s * 17.5, 92, 17, 10, 'F');
    }
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('Grayscale step check (0% -> 100%) · Print at Actual Size (100%)', 15, 108);
  }

  doc.save(fileName || (mode === 'corner-strip' ? 'PrintDuniya_Nozzle_Strip.pdf' : 'PrintDuniya_A4_Nozzle_Test.pdf'));
}

export async function exportToDocx(
  items: SheetSlotItem[],
  settings: SheetSettings,
  fileName = 'PrintDuniya_Document.docx'
): Promise<void> {
  const pages = filterPagesByDuplexPass(
    computeSheetPages(items, settings),
    settings.duplexPass
  );
  const dataUrlMap = await resolveExportItems(
    items,
    Boolean(settings.mirrorMode),
    settings.watermarkText || ''
  );
  const { widthMm, heightMm } = PAPER_DIMENSIONS[settings.paperSize];
  const marginMm = Math.max(5, Math.min(22, settings.marginMm || 12));

  const children: Array<Paragraph | Table> = [];

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    const useGridTable =
      (settings.layoutMode === 'id-stack' && settings.duplicateIdPair) ||
      settings.layoutMode === 'multi-id-8' ||
      settings.layoutMode === 'grid-4up' ||
      settings.layoutMode === 'passport-grid' ||
      settings.layoutMode === 'labels-grid';

    if (useGridTable) {
      const colCount =
        settings.layoutMode === 'passport-grid'
          ? analyzePassportSheetFit(items, settings).cols
          : settings.layoutMode === 'labels-grid'
          ? settings.paperSize === 'PHOTO_4X6'
            ? 2
            : settings.labelsPerPage === 24
            ? 3
            : 2
          : 2;
      const sorted = [...page.placements].sort((a, b) => a.yMm - b.yMm || a.xMm - b.xMm);
      const uniqueRowYs: number[] = [];
      for (const p of sorted) {
        if (!uniqueRowYs.some((ry) => Math.abs(ry - p.yMm) < 2)) {
          uniqueRowYs.push(p.yMm);
        }
      }
      const uniqueColXs: number[] = [];
      for (const p of sorted) {
        if (!uniqueColXs.some((cx) => Math.abs(cx - p.xMm) < 2)) {
          uniqueColXs.push(p.xMm);
        }
      }
      uniqueColXs.sort((a, b) => a - b);

      const effectiveCols = Math.max(colCount, uniqueColXs.length || 1);
      const rowsData: Array<Array<PlacedItem | undefined>> = uniqueRowYs.map((ry) => {
        const rowSlots: Array<PlacedItem | undefined> = Array(effectiveCols).fill(undefined);
        sorted
          .filter((p) => Math.abs(p.yMm - ry) < 2)
          .forEach((p) => {
            const colIdx = uniqueColXs.findIndex((cx) => Math.abs(cx - p.xMm) < 2);
            if (colIdx >= 0 && colIdx < effectiveCols) {
              rowSlots[colIdx] = p;
            }
          });
        return rowSlots;
      });

      const noBorders = {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      };

      const tableRows = rowsData.map((rowItems) => {
        const cells = Array.from({ length: effectiveCols }, (_, colIdx) => {
          const placed = rowItems[colIdx];
          if (!placed) {
            return new TableCell({
              borders: noBorders,
              children: [new Paragraph({})],
            });
          }
          const imgUrl = dataUrlMap.get(placed.item.id) || placed.item.dataUrl;
          const isJpeg = imgUrl.startsWith('data:image/jpeg');
          return new TableCell({
            borders: noBorders,
            margins: {
              top: convertMillimetersToTwip(Math.max(1.5, (settings.passportGapMm ?? settings.gapMm) / 2)),
              bottom: convertMillimetersToTwip(Math.max(1.5, (settings.passportGapMm ?? settings.gapMm) / 2)),
              left: convertMillimetersToTwip(1.5),
              right: convertMillimetersToTwip(1.5),
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    type: isJpeg ? 'jpg' : 'png',
                    data: dataUrlToUint8Array(imgUrl),
                    transformation: {
                      width: mmToDocxPx(placed.wMm),
                      height: mmToDocxPx(placed.hMm),
                    },
                  }),
                ],
              }),
            ],
          });
        });
        return new TableRow({ children: cells });
      });

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          },
          rows: tableRows,
        })
      );
    } else {
      page.placements.forEach((placed, idx) => {
        const imgUrl = dataUrlMap.get(placed.item.id) || placed.item.dataUrl;
        const isJpeg = imgUrl.startsWith('data:image/jpeg');
        const spaceBeforeMm =
          idx === 0 ? Math.max(0, placed.yMm - marginMm) : Math.max(4, settings.gapMm);

        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: {
              before: convertMillimetersToTwip(spaceBeforeMm),
              after: 0,
            },
            children: [
              new ImageRun({
                type: isJpeg ? 'jpg' : 'png',
                data: dataUrlToUint8Array(imgUrl),
                transformation: {
                  width: mmToDocxPx(placed.wMm),
                  height: mmToDocxPx(placed.hMm),
                },
              }),
            ],
          })
        );
      });
    }
  });

  if (children.length === 0) {
    children.push(
      new Paragraph({
        children: [new TextRun('PrintDuniya Empty Sheet')],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(widthMm),
              height: convertMillimetersToTwip(heightMm),
            },
            margin: {
              top: convertMillimetersToTwip(marginMm),
              bottom: convertMillimetersToTwip(marginMm),
              left: convertMillimetersToTwip(marginMm),
              right: convertMillimetersToTwip(marginMm),
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
