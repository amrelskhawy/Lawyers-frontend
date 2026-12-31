import { FormBuilder } from '@angular/forms';
import { convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LawyerFeesContract } from './lawyer-fees-contract';

describe('contract explicit save', () => {
  let component: LawyerFeesContract;
  let api: { get: jasmine.Spy; post: jasmine.Spy; patch: jasmine.Spy };

  beforeEach(() => {
    api = {
      get: jasmine.createSpy('get').and.returnValue(of({ data: [] })),
      post: jasmine.createSpy('post').and.returnValue(of({ data: { id: 'contract', contractNumber: '1000001' } })),
      patch: jasmine.createSpy('patch').and.returnValue(of({ data: { id: 'contract' } })),
    };
    component = new LawyerFeesContract(new FormBuilder(), api as any,
      { snapshot: { paramMap: convertToParamMap({ id: 'new' }) } } as any,
      { url: '/dashboard/v2', navigate: jasmine.createSpy('navigate').and.resolveTo(true) } as any,
      { _Error: { next: jasmine.createSpy('error') } } as any, { instant: (key: string) => key } as any,
      { currentUser: () => ({ role: 'ADMIN' }) } as any);
    component.ngOnInit();
  });

  afterEach(() => component.ngOnDestroy());

  it('fills the government ID from the selected client and includes it when saving', () => {
    component.customers.set([
      { id: 'customer', fullName: 'Test customer', nationalId: '0123456789' } as any,
    ]);
    component.Form.patchValue({ customerId: 'customer' });
    component.onCustomerChange('customer');
    expect(component.Form.get('clientIdNumber')?.value).toBe('0123456789');
    component.save();
    expect(api.patch).toHaveBeenCalledWith('lawyer-fees-contracts/contract',
      jasmine.objectContaining({ clientIdNumber: '0123456789' }));
  });

  it('clears the previous government ID when selecting a client without one', () => {
    component.customers.set([{ id: 'customer', fullName: 'Test customer' } as any]);
    component.Form.patchValue({ clientIdNumber: '0123456789' });
    component.onCustomerChange('customer');
    expect(component.Form.get('clientIdNumber')?.value).toBe('');
  });

  it('does not create a contract when its form opens', () => {
    expect(api.post).not.toHaveBeenCalled();
    expect(component.contractId()).toBe('');
  });

  it('preserves entered fields and the generated contract number when saving', () => {
    component.Form.patchValue({ clientName: 'Test customer', serviceDescription: 'Entered service' });
    component.save();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.patch).toHaveBeenCalledWith('lawyer-fees-contracts/contract', jasmine.objectContaining({ clientName: 'Test customer', serviceDescription: 'Entered service', contractNumber: '1000001' }));
    expect(component.saveStatus()).toBe('saved');
  });

  it('retries a failed update without creating another contract', () => {
    api.patch.and.returnValue(throwError(() => new Error('Unavailable')));
    component.save();
    expect(component.saveStatus()).toBe('error');
    api.patch.and.returnValue(of({ data: { id: 'contract' } }));
    component.save();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(component.saveStatus()).toBe('saved');
  });
});
