import { FormControl } from '@angular/forms';
import { SessionTimePicker } from './session-time-picker';

describe('SessionTimePicker', () => {
  let picker: SessionTimePicker;
  let changed: jasmine.Spy;
  beforeEach(() => {
    picker = new SessionTimePicker();
    changed = jasmine.createSpy('changed');
    picker.registerOnChange(changed);
  });
  it('uses morning for 8 and afternoon for noon and 7', () => {
    for (const [hour, value] of [['8', '08:00'], ['12', '12:00'], ['19', '19:00']]) {
      picker.chooseHour(hour);
      expect(changed).toHaveBeenCalledWith(value);
    }
  });
  it('rejects unavailable hours', () => {
    picker.chooseHour('7');
    picker.chooseHour('20');
    expect(changed).not.toHaveBeenCalled();
  });
  it('limits the final hour to 19:00', () => {
    picker.writeValue('18:45');
    picker.chooseHour('19');
    expect(changed).toHaveBeenCalledWith('19:00');
    changed.calls.reset();
    picker.chooseMinute('01');
    expect(changed).not.toHaveBeenCalled();
  });
  it('flags existing out of range values without silently changing them', () => {
    picker.writeValue('23:30');
    expect(picker.hour).toBe('23');
    expect(picker.validate(new FormControl('23:30'))).toEqual({ sessionTimeRange: true });
    expect(changed).not.toHaveBeenCalled();
  });
});
