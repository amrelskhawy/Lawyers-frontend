import { FormBuilder } from '@angular/forms';
import { convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SessionReport } from './session-report/session-report';
import { FieldVisitReport } from './field-visit-report/field-visit-report';
import { SessionReport as V1SessionReport } from '../dashboard-v1/session-report/session-report';
import { FieldVisitReport as V1FieldVisitReport } from '../dashboard-v1/field-visit-report/field-visit-report';

for (const definition of [
  { component: SessionReport, base: '/dashboard/v2', endpoint: 'session-reports', field: 'sessionSummary' },
  { component: FieldVisitReport, base: '/dashboard/v2', endpoint: 'field-visit-reports', field: 'reportSummary' },
  { component: V1SessionReport, base: '/dashboard/content', endpoint: 'session-reports', field: 'sessionSummary' },
  { component: V1FieldVisitReport, base: '/dashboard/content', endpoint: 'field-visit-reports', field: 'reportSummary' },
]) {
  describe(`${definition.endpoint} explicit save`, () => {
    let component: SessionReport | FieldVisitReport | V1SessionReport | V1FieldVisitReport;
    let api: { get: jasmine.Spy; post: jasmine.Spy; patch: jasmine.Spy };
    let router: { url: string; navigate: jasmine.Spy };

    beforeEach(() => {
      api = {
        get: jasmine.createSpy('get').and.callFake((path: string) => of({ data: path.startsWith('cases/') && path !== 'cases/lawyers' ? { id: 'case', customer: { fullName: 'Test customer' }, agencyNumber: 'agency' } : [] })),
        post: jasmine.createSpy('post').and.returnValue(of({ data: { id: 'report' } })),
        patch: jasmine.createSpy('patch').and.returnValue(of({ data: { id: 'report' } })),
      };
      router = { url: definition.base, navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
      component = new definition.component(new FormBuilder(), api as any, { snapshot: { paramMap: convertToParamMap({ caseId: 'case' }) } } as any, router as any);
      component.ngOnInit();
    });

    afterEach(() => component.ngOnDestroy());

    it('opens and edits a new report without creating a record', () => {
      component.Form.patchValue({ [definition.field]: 'Unsaved text' });
      expect(api.post).not.toHaveBeenCalled();
      expect(api.patch).not.toHaveBeenCalled();
      expect(component.reportId()).toBe('');
    });

    it('creates and persists the entered content only when saved', () => {
      component.Form.patchValue({ [definition.field]: 'Entered content' });
      component.save();
      expect(api.post).toHaveBeenCalledOnceWith(definition.endpoint, { caseId: 'case' });
      expect(api.patch).toHaveBeenCalledOnceWith(`${definition.endpoint}/report`, jasmine.objectContaining({ [definition.field]: 'Entered content' }));
      expect(component.saveStatus()).toBe('saved');
      expect(router.navigate).toHaveBeenCalledWith(jasmine.arrayContaining([definition.base + '/' + (definition.endpoint === 'session-reports' ? 'session-report' : 'field-visit-report')]), { replaceUrl: true });
    });

    it('retries a failed content save without creating another draft', () => {
      api.patch.and.returnValue(throwError(() => new Error('Unavailable')));
      component.Form.patchValue({ [definition.field]: 'Retry content' });
      component.save();
      expect(component.saveStatus()).toBe('error');
      api.patch.and.returnValue(of({ data: { id: 'report' } }));
      component.save();
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(component.saveStatus()).toBe('saved');
      expect(component.Form.get(definition.field)?.value).toBe('Retry content');
    });
  });
}
