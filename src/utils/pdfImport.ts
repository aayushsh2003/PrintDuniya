import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedPdfPage {
  name: string;
  blob: Blob;
}

/**
 * Renders pages of a customer PDF document (e.g. Aadhaar/PAN/scanned form) into
 * crisp JPEG blobs sequentially so memory remains bounded on 2 GB RAM PCs.
 */
export async function extractPdfPagesAsImages(
  pdfBlob: Blob,
  fileName: string,
  maxPages = 8,
  maxDim = 1800
): Promise<ExtractedPdfPage[]> {
  const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;

  const baseName = fileName.replace(/\.pdf$/i, '') || 'Document';
  const total = Math.min(pdf.numPages, maxPages);
  const pages: ExtractedPdfPage[] = [];

  try {
    for (let pageNum = 1; pageNum <= total; pageNum++) {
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
