import { prepareReportPrintCover } from './report-print';

describe('shared report print cover', () => {
  let container: HTMLDivElement;
  beforeEach(() => {
    container = document.createElement('div');
    container.id = 'report-print-test';
    container.innerHTML = '<article>Report content</article>';
    document.body.append(container);
    spyOn(HTMLImageElement.prototype, 'decode').and.resolveTo();
  });
  afterEach(() => container.remove());

  it('prepends one cover and reuses it on repeated printing', async () => {
    await prepareReportPrintCover('#report-print-test');
    await prepareReportPrintCover('#report-print-test');
    expect(container.querySelectorAll('.report-print-cover').length).toBe(1);
    expect(container.firstElementChild?.tagName).toBe('IMG');
    expect(container.lastElementChild?.textContent).toBe('Report content');
  });

  it('reuses an existing report cover rather than adding a second page', async () => {
    const existing = document.createElement('img');
    existing.className = 'print-cover';
    container.append(existing);
    await prepareReportPrintCover('#report-print-test');
    expect(container.firstElementChild).toBe(existing);
    expect(container.querySelectorAll('img').length).toBe(1);
    expect(existing.classList.contains('report-print-cover')).toBeTrue();
  });
});
