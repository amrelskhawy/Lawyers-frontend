import { FormBuilder } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { FormHoldays } from './form-holdays';

describe('Holiday scheduling form', () => {
  let form: FormHoldays;
  let api: { post: jasmine.Spy; patch: jasmine.Spy };
  beforeEach(() => {
    api = { post: jasmine.createSpy('post').and.returnValue(of({})), patch: jasmine.createSpy('patch').and.returnValue(of({})) };
    form = new FormHoldays(new FormBuilder(), api as never);
    form.ngOnInit();
    form.Form().patchValue({ name: 'Scheduled closure', date: new Date(2027, 0, 4) });
  });
  afterEach(() => form.ngOnDestroy());
  it('requires both times only for a partial closure', () => {
    expect(form.Form().valid).toBeTrue();
    form.Form().get('isFullDay')!.setValue(false);
    form.onSubmitData();
    expect(api.post).not.toHaveBeenCalled();
    expect(form.Form().get('startTime')!.hasError('required')).toBeTrue();
    form.Form().get('isFullDay')!.setValue(true);
    form.onSubmitData();
    expect(api.post).toHaveBeenCalledOnceWith('holidays', jasmine.objectContaining({ date: '2027-01-04T00:00:00.000Z', startTime: null, endTime: null, blocksBookings: true }));
  });
  it('opens existing partial closures and updates their original record', () => {
    form.objdata = { id: 'closure', name: 'Morning', date: '2027-01-04', isFullDay: false, blocksBookings: false, startTime: '09:00 AM', endTime: '12:00 PM' };
    expect(form.Form().get('endTime')!.value.getHours()).toBe(12);
    form.onSubmitData();
    expect(api.post).not.toHaveBeenCalled();
    expect(api.patch).toHaveBeenCalledOnceWith('holidays/closure', jasmine.objectContaining({ isFullDay: false, blocksBookings: false, startTime: '09:00 AM', endTime: '12:00 PM' }));
  });
  it('prevents duplicate saves while a request is pending', () => {
    api.post.and.returnValue(new Subject());
    form.onSubmitData(); form.onSubmitData();
    expect(api.post).toHaveBeenCalledTimes(1);
  });
  it('retains entered data and permits retry after a rejected save', () => {
    api.post.and.returnValue(throwError(() => new Error('Conflict')));
    form.onSubmitData();
    expect(form.submitting()).toBeFalse();
    expect(form.Form().get('name')!.value).toBe('Scheduled closure');
    api.post.and.returnValue(of({})); form.onSubmitData();
    expect(api.post).toHaveBeenCalledTimes(2);
  });
});
