import { HttpRequest, HttpResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { SuccessInterceptor } from './Sussess.interceptor';

describe('customer notification feedback', () => {
  for (const status of ['sent', 'no_phone', 'failed']) {
    it(`announces the delivery result: ${status}`, () => {
      const success = new Subject<string>();
      const errors = new Subject<string>();
      const successes: string[] = [];
      const failures: string[] = [];
      success.subscribe(message => successes.push(message));
      errors.subscribe(message => failures.push(message));
      const interceptor = new SuccessInterceptor(
        { _Sussess: success, _Error: errors } as never,
        { instant: (key: string) => key } as never,
      );
      interceptor.intercept(new HttpRequest('PATCH', '/api/v1/cases/c1/stage', {}), {
        handle: () => of(new HttpResponse({ body: { message: 'CASE_STAGE_SET_SUCCESS', data: { customerNotification: { status } } } })),
      }).subscribe();
      expect(successes).toContain('API_MESSAGES.CASE_STAGE_SET_SUCCESS');
      if (status === 'sent') expect(successes).toContain('case_status_customer_sent');
      else expect(failures).toContain(status === 'no_phone' ? 'case_status_customer_no_phone' : 'case_status_customer_failed');
    });
  }
});
