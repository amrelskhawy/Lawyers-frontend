import * as pdfjsLib from 'pdfjs-dist';

/** A document page rasterised for on-screen preview. */
export interface PreviewPage {
  src: string;
  width: number;
  height: number;
}

// pdf.js v6 starts its worker as an ES module, and production Nginx serves `.mjs`
// as `application/octet-stream` with `nosniff`, so the browser refuses the served
// worker file. Fetching it ourselves and handing pdf.js a `text/javascript` Blob
// URL makes worker loading independent of the server's MIME mapping. Done once.
let workerReady: Promise<void> | null = null;
export function ensurePdfWorker(): Promise<void> {
  workerReady ??= (async () => {
    const res = await fetch(new URL('assets/pdf.worker.min.mjs', document.baseURI).href);
    if (!res.ok) throw new Error(`pdf worker fetch failed: ${res.status}`);
    const blob = new Blob([await res.text()], { type: 'text/javascript' });
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
  })().catch((err) => {
    workerReady = null; // let the next preview retry a transient failure
    throw err;
  });
  return workerReady;
}

/** Renders every page of a PDF to PNG data URLs. */
export async function renderPdfPages(data: ArrayBuffer, scale = 1.5): Promise<PreviewPage[]> {
  await ensurePdfWorker();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
  const pages: PreviewPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport } as Parameters<typeof page.render>[0]).promise;
    pages.push({ src: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height });
  }
  return pages;
}
