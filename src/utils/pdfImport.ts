import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

let pdfjsPromise: Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> | null = null;

async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      return lib;
    });
  }
  return pdfjsPromise;
}

export interface ExtractedPdfPage {
  name: string;
  blob: Blob;
}

export class PdfPasswordRequiredError extends Error {
  incorrectPassword: boolean;
  constructor(incorrectPassword = false) {
    super(incorrectPassword ? 'Incorrect PDF password' : 'PDF is password-protected');
    this.name = 'PdfPasswordRequiredError';
    this.incorrectPassword = incorrectPassword;
  }
}

export function parsePageRangeInput(input: string, totalPages: number): number[] {
  const cleaned = input.trim();
  if (!cleaned) return [];
  const chosen = new Set<number>();
  const parts = cleaned.split(/[,\s]+/).filter(Boolean);
  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p >= 1 && p <= totalPages) chosen.add(p);
    } else if (/^(\d+)-(\d+)$/.test(part)) {
      const [, aStr, bStr] = part.match(/^(\d+)-(\d+)$/)!;
      const start = Math.max(1, Math.min(Number(aStr), Number(bStr)));
      const end = Math.min(totalPages, Math.max(Number(aStr), Number(bStr)));
      for (let p = start; p <= end && chosen.size < 32; p++) {
        chosen.add(p);
      }
    }
    if (chosen.size >= 32) break;
  }
  return Array.from(chosen).sort((a, b) => a - b);
}

export async function inspectPdfPageCount(
  pdfBlob: Blob,
  password?: string
): Promise<number> {
  const pdfjsLib = await getPdfJs();
  const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    password: password || undefined,
  });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await loadingTask.promise;
    return pdf.numPages;
  } catch (err) {
    const e = err as { name?: string; code?: number };
    if (e?.name === 'PasswordException') {
      throw new PdfPasswordRequiredError(e.code === 2);
    }
    throw err;
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Renders selected pages of a customer PDF document (including password-protected
 * e-Aadhaar / e-PAN / bank statements) into crisp JPEG blobs sequentially so
 * memory remains bounded on 2 GB RAM PCs.
 */
export async function extractPdfPagesAsImages(
  pdfBlob: Blob,
  fileName: string,
  maxPages = 8,
  maxDim = 1800,
  password?: string,
  selectedPages?: number[]
): Promise<ExtractedPdfPage[]> {
  const pdfjsLib = await getPdfJs();
  const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    password: password || undefined,
  });

  let pdf: PDFDocumentProxy;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    await loadingTask.destroy().catch(() => {});
    const e = err as { name?: string; code?: number };
    if (e?.name === 'PasswordException') {
      throw new PdfPasswordRequiredError(e.code === 2);
    }
    throw err;
  }

  const baseName = fileName.replace(/\.pdf$/i, '') || 'Document';
  const pageList =
    selectedPages && selectedPages.length > 0
      ? selectedPages.filter((p) => p >= 1 && p <= pdf.numPages).slice(0, 32)
      : Array.from({ length: Math.min(pdf.numPages, maxPages) }, (_, idx) => idx + 1);
  const pages: ExtractedPdfPage[] = [];

  try {
    for (const pageNum of pageList) {
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetScale = Math.min(
        2.4,
        maxDim / Math.max(1, baseViewport.width, baseViewport.height)
      );
      const viewport = page.getViewport({ scale: Math.max(1, targetScale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        page.cleanup();
        continue;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const outBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      if (outBlob) {
        const pageSuffix = pdf.numPages > 1 ? `_p${pageNum}` : '';
        pages.push({
          name: `${baseName}${pageSuffix}.jpg`,
          blob: outBlob,
        });
      }
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return pages;
}
