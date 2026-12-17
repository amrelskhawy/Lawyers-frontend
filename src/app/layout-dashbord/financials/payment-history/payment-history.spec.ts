import { FormBuilder } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { IContractPayment } from '../../../core/Models/financials.model';
import { ContractPaymentsDialog } from '../../contract-payments-dialog/contract-payments-dialog';
import { PaymentHistory } from './payment-history';

const payment = (id: string, amount: number, paidAt: string): IContractPayment => ({ id, amount, paidAt, createdAt: paidAt, contractId: 'contract', note: null, attachments: [] });
describe('Contract payment history', () => {
  it('calculates cumulative collections in chronological order before filtering', () => {
    const history = new PaymentHistory({} as never);
    history.summary.set({ contractId: 'contract', totalFees: 100, paidTotal: 40, remaining: 60, payments: [payment('new',30,'2026-02-01'), payment('old',10,'2025-12-01')] });
    expect(history.rows().map(row => [row.payment.id,row.paidTotal,row.remaining])).toEqual([['new',40,60],['old',10,90]]);
    history.setYear('2026');
    expect(history.rows().length).toBe(1);
    expect(history.rows()[0].paidTotal).toBe(40);
  });
  it('resets the page when a filter or page size changes', () => {
    const history = new PaymentHistory({} as never);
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
