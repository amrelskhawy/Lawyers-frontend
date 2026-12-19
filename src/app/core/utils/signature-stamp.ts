import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, PDFImage, PDFPage, degrees } from 'pdf-lib';
import { ensurePdfWorker } from './pdf-preview';

/**
 * A signature placed on a page. Position and size are fractions (0–1) of the
 * page box, so they survive responsive resizing and map onto PDF points on export.
 */
export interface PlacedSignature {
  id: number;
  pageIndex: number;
  /** Base64 image data URL; PNG, JPEG and browser-decodable formats are accepted. */
  src: string;
  /** Top-left corner as a fraction of page width / height. */
  xFrac: number;
  yFrac: number;
  /** Width as a fraction of page width; height is derived from `aspect`. */
  wFrac: number;
  /** natural height / natural width of the signature image. */
  aspect: number;
}

/** Pixel scale used to rasterise rotated PDF pages on export. */
const ROTATED_EXPORT_SCALE = 2.5;

/** Returns the PDF with every placed signature stamped on its page. */
export async function stampPdf(pdfBytes: Uint8Array, placed: PlacedSignature[]): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pdfPages = pdfDoc.getPages();

  const embedCache = new Map<string, PDFImage>();
  const embed = async (src: string): Promise<PDFImage> => {
    let image = embedCache.get(src);
    if (!image) {
      image = await embedSignatureImage(pdfDoc, src);
      embedCache.set(src, image);
    }
    return image;
  };

  for (const [pageIndex, sigs] of groupSignaturesByPage(placed)) {
    await yieldToBrowser();
    const page = pdfPages[pageIndex];
    if (!page) continue;
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    if (rotation === 0) {
      await stampOnPage(page, page.getSize(), sigs, embed);
    } else {
      await flattenRotatedPage({ pdfDoc, pdfBytes, page, pageIndex, sigs, embed });
    }
  }
  return pdfDoc.save();
}

/** Returns a page image with every placed signature drawn on it, as PNG. */
export async function stampImage(pageSrc: string, placed: PlacedSignature[]): Promise<Blob> {
  const base = await loadHtmlImage(pageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = base.naturalWidth;
  canvas.height = base.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(base, 0, 0, canvas.width, canvas.height);

  for (const s of placed.filter((p) => p.pageIndex === 0)) {
    const sig = await loadHtmlImage(s.src);
    const w = s.wFrac * canvas.width;
    ctx.drawImage(sig, s.xFrac * canvas.width, s.yFrac * canvas.height, w, w * s.aspect);
  }

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('image export produced no blob'))), 'image/png'),
  );
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Lets the browser paint (and animate a spinner) between pages; microtasks alone do not. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Converts a `data:<mime>;base64,...` URL to a Blob without a network round trip. */
export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  const mime = dataUrl.slice(5, dataUrl.indexOf(';'));
  const bytes = Uint8Array.from(atob(dataUrl.slice(comma + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function groupSignaturesByPage(placed: PlacedSignature[]): Map<number, PlacedSignature[]> {
  const byPage = new Map<number, PlacedSignature[]>();
  for (const s of placed) {
    const bucket = byPage.get(s.pageIndex);
    if (bucket) bucket.push(s);
    else byPage.set(s.pageIndex, [s]);
  }
  return byPage;
}

/** Draws signatures on an upright page; fractions are measured from the top-left. */
async function stampOnPage(
  page: PDFPage,
  size: { width: number; height: number },
  sigs: PlacedSignature[],
  embed: (src: string) => Promise<PDFImage>,
): Promise<void> {
  for (const s of sigs) {
    const png = await embed(s.src);
    const w = s.wFrac * size.width;
    const h = w * s.aspect;
    page.drawImage(png, { x: s.xFrac * size.width, y: size.height - s.yFrac * size.height - h, width: w, height: h });
  }
}

interface RotatedPageStamp {
  pdfDoc: PDFDocument;
  pdfBytes: Uint8Array;
  page: PDFPage;
  pageIndex: number;
  sigs: PlacedSignature[];
  embed: (src: string) => Promise<PDFImage>;
}

async function embedSignatureImage(pdfDoc: PDFDocument, src: string): Promise<PDFImage> {
  if (src.startsWith('data:image/png;')) return pdfDoc.embedPng(src);
  if (/^data:image\/jpe?g;/.test(src)) return pdfDoc.embedJpg(src);
  const image = await loadHtmlImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return pdfDoc.embedPng(canvas.toDataURL('image/png'));
}

/** Rotation is baked into the page image so preview fractions still map to PDF points. */
async function flattenRotatedPage(stamp: RotatedPageStamp): Promise<void> {
  const { canvas, size } = await renderRotatedPage(stamp.pdfBytes, stamp.pageIndex);
  stamp.page.setRotation(degrees(0));
  stamp.page.setSize(size.width, size.height);
  const background = await stamp.pdfDoc.embedPng(canvas.toDataURL('image/png'));
  stamp.page.drawImage(background, { x: 0, y: 0, width: size.width, height: size.height });
  await stampOnPage(stamp.page, size, stamp.sigs, stamp.embed);
}

async function renderRotatedPage(pdfBytes: Uint8Array, pageIndex: number) {
  await ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes) });
  const pdfSource = await loadingTask.promise;
  try {
    const page = await pdfSource.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale: ROTATED_EXPORT_SCALE });
    const canvas = window.document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
    const size = { width: viewport.width / ROTATED_EXPORT_SCALE, height: viewport.height / ROTATED_EXPORT_SCALE };
    return { canvas, size };
  } finally {
    await loadingTask.destroy();
  }
}
