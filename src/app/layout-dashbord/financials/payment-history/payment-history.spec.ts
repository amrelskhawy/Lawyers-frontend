import { FormBuilder } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { IContractPayment } from '../../../core/Models/financials.model';
import { ContractPaymentsDialog } from '../../contract-payments-dialog/contract-payments-dialog';
import { PaymentHistory } from './payment-history';

const payment = (id: string, amount: number, paidAt: string): IContractPayment => ({ id, amount, paidAt, createdAt: paidAt, contractId: 'contract', note: null, attachments: [] });
describe('Contract payment history', () => {
  it('uses the Drive embedded viewer for images stored on Drive', () => {
    const sanitizer = { bypassSecurityTrustResourceUrl: jasmine.createSpy().and.callFake((url: string) => url) };
    const history = new PaymentHistory({} as never, sanitizer as never);
    const file = { id: 'file', driveFileId: 'drive-image', fileName: 'signature.png', mimeType: 'image/png', sizeBytes: 10, url: 'https://drive.google.com/file/d/drive-image/view' };
    history.openAttachment(file);
    expect(history.attachmentUrl()).toBe('https://drive.google.com/file/d/drive-image/preview');
    history.openAttachment({ ...file, driveFileId: undefined, url: 'https://drive.google.com/uc?id=legacy-image&export=download' });
    expect(history.attachmentUrl()).toBe('https://drive.google.com/file/d/legacy-image/preview');
  });
  it('previews attachments and clears the preview when payment details close', () => {
    const sanitizer = { bypassSecurityTrustResourceUrl: jasmine.createSpy().and.returnValue('safe-pdf') };
    const history = new PaymentHistory({} as never, sanitizer as never);
    const file = { id: 'file', fileName: 'receipt.png', mimeType: 'image/png', sizeBytes: 10, url: 'https://example.com/receipt.png' };
    history.openAttachment(file);
    expect(history.attachment()).toEqual(file);
    expect(sanitizer.bypassSecurityTrustResourceUrl).not.toHaveBeenCalled();
    history.openAttachment({ ...file, mimeType: 'application/pdf', url: 'https://example.com/receipt.pdf' });
    expect(history.attachmentUrl()).toBe('safe-pdf');
    history.closeDetails();
    expect(history.attachment()).toBeNull();
    expect(history.attachmentUrl()).toBeNull();
    history.openAttachment({ ...file, url: 'javascript:alert(1)' });
    expect(history.attachment()).toBeNull();
  });
  it('closes payment details without closing the payment history and can reopen them', () => {
    const history = new PaymentHistory({} as never, {} as never);
    history.visible = true;
    history.viewing.set(payment('first', 20, '2026-02-01'));
    history.closeDetails();
    expect(history.viewing()).toBeNull();
    expect(history.visible).toBeTrue();
    history.viewing.set(payment('second', 30, '2026-02-02'));
    expect(history.viewing()?.id).toBe('second');
  });
  it('calculates cumulative collections in chronological order before filtering', () => {
    const history = new PaymentHistory({} as never, {} as never);
    history.summary.set({ contractId: 'contract', totalFees: 100, paidTotal: 40, remaining: 60, payments: [payment('new',30,'2026-02-01'), payment('old',10,'2025-12-01')] });
    expect(history.rows().map(row => [row.payment.id,row.paidTotal,row.remaining])).toEqual([['new',40,60],['old',10,90]]);
    history.setYear('2026');
    expect(history.rows().length).toBe(1);
    expect(history.rows()[0].paidTotal).toBe(40);
  });
  it('resets the page when a filter or page size changes', () => {
    const history = new PaymentHistory({} as never, {} as never);
    history.page.set(3); history.setSearch('2026'); expect(history.page()).toBe(1);
    history.page.set(3); history.setSize(25); expect(history.page()).toBe(1);
  });
  it('loads an existing payment into the editor and patches its record', () => {
    const existing = payment('payment',20,'2026-02-01');
    const api = { get: jasmine.createSpy().and.returnValue(of({ data: { contractId: 'contract', totalFees: 100, paidTotal: 100, remaining: 0, payments: [existing] } })), patch: jasmine.createSpy().and.returnValue(new Subject()), post: jasmine.createSpy() };
    const editor = new ContractPaymentsDialog(new FormBuilder(),api as never);
    editor.contractId = 'contract'; editor.editingPayment = existing; editor.visible = true; editor.showHistory = false; editor.ngOnChanges();
    expect(editor.form.value.amount).toBe(20);
    editor.form.patchValue({ amount: 15, note: 'Corrected amount' }); editor.submit();
    expect(api.post).not.toHaveBeenCalled();
    expect(api.patch).toHaveBeenCalledOnceWith('lawyer-fees-contracts/contract/payments/payment', jasmine.objectContaining({ amount: 15, note: 'Corrected amount' }));
    expect(editor.remainingAfterInput()).toBe(5);
  });
});
