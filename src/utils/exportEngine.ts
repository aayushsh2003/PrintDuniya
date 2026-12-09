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
import type { PaperSize, SheetSettings, SheetSlotItem } from '../types';

export interface PlacedItem {
  item: SheetSlotItem;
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

export const PAPER_DIMENSIONS: Record<PaperSize, { widthMm: number; heightMm: number; label: string }> = {
  A4: { widthMm: 210, heightMm: 297, label: 'A4 (210 × 297 mm)' },
  LETTER: { widthMm: 215.9, heightMm: 279.4, label: 'Letter (215.9 × 279.4 mm)' },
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
              xMm: centerX - wMm / 2,
              yMm: curY,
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
            xMm: (widthMm - wMm) / 2,
            yMm: curY,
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
    // Standard 35x45mm Passport Photo grid (8-up: 4x2 or 12-up: 4x3)
    const cols = 4;
    const rows = settings.passportCount === 12 ? 3 : 2;
    const totalSlots = cols * rows;
    const photoW = 35;
    const photoH = 45;
    const gap = Math.min(10, Math.max(3, settings.gapMm * 0.5));
    const gridW = cols * photoW + (cols - 1) * gap;
    const startX = Math.max(marginMm, (widthMm - gridW) / 2);
    const startY = marginMm + 4;

    const placements: PlacedItem[] = [];
    for (let slot = 0; slot < totalSlots; slot++) {
      const sourceItem = items[slot % items.length];
      const c = slot % cols;
      const r = Math.floor(slot / cols);
      placements.push({
        item: sourceItem,
        xMm: startX + c * (photoW + gap),
        yMm: startY + r * (photoH + gap),
        wMm: photoW,
        hMm: photoH,
      });
    }
    return [{ pageIndex: 0, widthMm, heightMm, placements }];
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

export async function exportToPdf(
  items: SheetSlotItem[],
  settings: SheetSettings,
  fileName = 'PrintDuniya_Sheet.pdf'
): Promise<void> {
  const pages = computeSheetPages(items, settings);
  const format = settings.paperSize === 'A4' ? 'a4' : 'letter';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
    compress: true,
  });

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) doc.addPage(format, 'portrait');

    for (const placed of page.placements) {
      const isJpeg = placed.item.dataUrl.startsWith('data:image/jpeg');
      doc.addImage(
        placed.item.dataUrl,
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
        doc.setLineWidth(0.25);
        doc.setLineDashPattern([2, 2], 0);
        doc.rect(placed.xMm, placed.yMm, placed.wMm, placed.hMm);
        doc.setLineDashPattern([], 0);
      }
    }
  });

  doc.save(fileName);
}

export async function exportToDocx(
  items: SheetSlotItem[],
  settings: SheetSettings,
  fileName = 'PrintDuniya_Document.docx'
): Promise<void> {
  const pages = computeSheetPages(items, settings);
  const { widthMm, heightMm } = PAPER_DIMENSIONS[settings.paperSize];
  const marginMm = Math.max(5, Math.min(22, settings.marginMm || 12));

  const children: Array<Paragraph | Table> = [];

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    const useGridTable =
      (settings.layoutMode === 'id-stack' && settings.duplicateIdPair) ||
      settings.layoutMode === 'grid-4up' ||
      settings.layoutMode === 'passport-grid';

    if (useGridTable) {
      const colCount = settings.layoutMode === 'passport-grid' ? 4 : 2;
      const rowsData: PlacedItem[][] = [];
      const sorted = [...page.placements].sort((a, b) => a.yMm - b.yMm || a.xMm - b.xMm);
      for (let i = 0; i < sorted.length; i += colCount) {
        rowsData.push(sorted.slice(i, i + colCount));
      }

      const noBorders = {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      };

      const tableRows = rowsData.map((rowItems) => {
        const cells = Array.from({ length: colCount }, (_, colIdx) => {
          const placed = rowItems[colIdx];
          if (!placed) {
            return new TableCell({
              borders: noBorders,
              children: [new Paragraph({})],
            });
          }
          const isJpeg = placed.item.dataUrl.startsWith('data:image/jpeg');
          return new TableCell({
            borders: noBorders,
            margins: {
              top: convertMillimetersToTwip(Math.max(2, settings.gapMm / 2)),
              bottom: convertMillimetersToTwip(Math.max(2, settings.gapMm / 2)),
              left: convertMillimetersToTwip(2),
              right: convertMillimetersToTwip(2),
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    type: isJpeg ? 'jpg' : 'png',
                    data: dataUrlToUint8Array(placed.item.dataUrl),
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
        const isJpeg = placed.item.dataUrl.startsWith('data:image/jpeg');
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
                data: dataUrlToUint8Array(placed.item.dataUrl),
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
