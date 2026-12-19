export function printReportPreview(): void {
  const bodyClass = 'printing-report-preview';
  document.body.classList.add(bodyClass);
  window.addEventListener('afterprint', () => document.body.classList.remove(bodyClass), { once: true });
  window.print();
}
