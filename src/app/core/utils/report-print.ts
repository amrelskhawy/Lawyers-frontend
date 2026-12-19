const REPORT_COVER_SRC = '/assets/dashboard-v2/letterhead/case-cover.jpg';

export async function prepareReportPrintCover(documentSelector: string): Promise<void> {
  const container = document.querySelector<HTMLElement>(documentSelector);
  if (!container) throw new Error(`Report print container missing: ${documentSelector}`);
  const cover = container.querySelector<HTMLImageElement>(':scope > .print-cover') ?? document.createElement('img');
  cover.classList.add('print-cover', 'report-print-cover');
  cover.src = REPORT_COVER_SRC;
  cover.alt = '';
  cover.style.display = 'none';
  container.prepend(cover);
  await cover.decode();
}

export async function printReportPreview(): Promise<void> {
  await prepareReportPrintCover('.preview-sticky');
  const bodyClass = 'printing-report-preview';
  document.body.classList.add(bodyClass);
  window.addEventListener('afterprint', () => document.body.classList.remove(bodyClass), { once: true });
  window.print();
}
