import { PDFDict, PDFDocument, PDFName, degrees } from 'pdf-lib';
import { PlacedSignature, loadHtmlImage, stampImage, stampPdf } from './signature-stamp';

function signatureImage(mime: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 20;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#0000ff';
  context.fillRect(0, 0, 20, 20);
  return canvas.toDataURL(mime);
}

function placement(src: string, pageIndex = 0): PlacedSignature {
  return { id: pageIndex + 1, pageIndex, src, xFrac: 0.1, yFrac: 0.1, wFrac: 0.2, aspect: 1 };
}

function imageCount(page: ReturnType<PDFDocument['getPages']>[number]): number {
  return page.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).keys().length;
}

describe('signature export', () => {
  for (const mime of ['image/png', 'image/jpeg', 'image/webp']) {
    it(`finishes embedding ${mime} signatures on every requested page before saving`, async () => {
      const original = await PDFDocument.create();
      original.addPage([300, 200]);
      original.addPage([300, 200]);
      const src = signatureImage(mime);
      const signed = await PDFDocument.load(await stampPdf(await original.save(), [placement(src), placement(src, 1)]));
      expect(signed.getPages().map(imageCount)).toEqual([1, 1]);
    });
  }

  it('exports a rotated page upright with its signature in the displayed coordinate system', async () => {
    const original = await PDFDocument.create();
    original.addPage([300, 200]).setRotation(degrees(90));
    const signed = await PDFDocument.load(await stampPdf(await original.save(), [placement(signatureImage('image/png'))]));
    const page = signed.getPages()[0];
    expect(page.getRotation().angle).toBe(0);
    expect(page.getSize()).toEqual({ width: 200, height: 300 });
    expect(imageCount(page)).toBe(2);
  });

  it('places an image signature at the same fractional position used by the preview', async () => {
    const base = document.createElement('canvas');
    base.width = base.height = 100;
    const stamped = await stampImage(base.toDataURL(), [placement(signatureImage('image/png'))]);
    const url = URL.createObjectURL(stamped);
    try {
      const image = await loadHtmlImage(url);
      const context = base.getContext('2d')!;
      context.drawImage(image, 0, 0);
      expect(Array.from(context.getImageData(15, 15, 1, 1).data)).toEqual([0, 0, 255, 255]);
      expect(context.getImageData(5, 5, 1, 1).data[3]).toBe(0);
    } finally {
      URL.revokeObjectURL(url);
    }
  });
});
