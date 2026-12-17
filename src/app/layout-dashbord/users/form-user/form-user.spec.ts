import { FormBuilder } from '@angular/forms';
import { SimpleChange } from '@angular/core';
import { Subject } from 'rxjs';
import { FormUser } from './form-user';
import { IUser } from '../users';

describe('User form validation', () => {
  let form: FormUser;
  let api: { post: jasmine.Spy; patch: jasmine.Spy };
  beforeEach(() => {
    api = { post: jasmine.createSpy('post').and.returnValue(new Subject()), patch: jasmine.createSpy('patch').and.returnValue(new Subject()) };
    form = new FormUser(new FormBuilder(), api as never);
  });
  it('shows errors for incomplete input without creating a user', () => {
    form.submit();
    expect(form.form.get('email')!.touched).toBeTrue();
    expect(api.post).not.toHaveBeenCalled();
  });
  it('accepts a blank edit password and rejects a short replacement', () => {
    form.user = { id: 'user', nameAr: 'Test user', email: 'user@example.test', role: 'RECEPTIONIST' } as IUser;
    form.visible = true;
    form.ngOnChanges({ visible: new SimpleChange(false, true, false) });
    expect(form.form.valid).toBeTrue();
    form.form.get('password')!.setValue('123');
    form.submit();
    expect(form.form.get('password')!.hasError('minlength')).toBeTrue();
    expect(api.patch).not.toHaveBeenCalled();
  });
  it('waits for a profile image upload before allowing a save', () => {
    form.form.patchValue({ nameAr: 'Test user', email: 'user@example.test', password: 'password123' });
    form.uploadingImage.set(true);
    form.submit();
    expect(api.post).not.toHaveBeenCalled();
  });
});
