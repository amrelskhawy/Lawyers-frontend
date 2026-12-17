import { format12h } from './time-format';

describe('format12h', () => {
  it('keeps the period of already formatted backend holiday times', () => {
    expect(format12h('01:35 PM', 'ar')).toBe('1:35 م');
    expect(format12h('12:00 AM')).toBe('12:00 AM');
    expect(format12h('12:00 PM')).toBe('12:00 PM');
  });
  it('continues to format 24-hour booking times', () => {
    expect(format12h('13:35', 'ar')).toBe('1:35 م');
    expect(format12h('00:05')).toBe('12:05 AM');
    expect(format12h('09:30:00')).toBe('9:30 AM');
    expect(format12h(null)).toBe('');
  });
});
