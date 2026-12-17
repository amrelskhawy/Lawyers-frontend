import { FinancialAccess } from './financial-access';

describe('Finance access dialog', () => {
  it('keeps an incorrect code pending without granting access', async () => {
    const access = new FinancialAccess();
    const pending = access.request();
    access.verify('incorrect');
    expect(access.incorrect()).toBeTrue();
    expect(access.visible()).toBeTrue();
    access.cancel();
    expect(await pending).toBeFalse();
    expect(access.visible()).toBeFalse();
  });
  it('shares the active request and starts a fresh request after cancellation', async () => {
    const access = new FinancialAccess();
    const pending = access.request();
    expect(access.request()).toBe(pending);
    access.cancel();
    expect(await pending).toBeFalse();
    const next = access.request();
    expect(next).not.toBe(pending);
    access.cancel();
    expect(await next).toBeFalse();
  });
});
