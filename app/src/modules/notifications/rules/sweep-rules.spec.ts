import { describe, expect, it } from 'vitest';
import { closedWindows, ReminderKind, reminderKind } from './sweep-rules.js';

const march = {
  name: 'March',
  startDate: new Date('2027-03-01T05:00:00Z'),
  endDate: new Date('2027-04-01T04:59:59.999Z'),
};

describe('sweep rules', () => {
  it('treats a window as closed only after its last instant', () => {
    expect(closedWindows([march], march.endDate)).toEqual([]);
    expect(
      closedWindows([march], new Date(march.endDate.getTime() + 1)),
    ).toEqual([march]);
  });

  it('ignores windows without a name or outside a report month', () => {
    const spring = {
      name: 'Spring',
      startDate: new Date('2027-04-02T05:00:00Z'),
      endDate: new Date('2027-04-10T05:00:00Z'),
    };
    const unnamed = { ...march, name: undefined };

    expect(
      closedWindows([spring, unnamed], new Date('2027-05-01T00:00:00Z')),
    ).toEqual([]);
  });

  it('sends the closing reminder in the last three days', () => {
    expect(reminderKind(march, new Date('2027-03-10T12:00:00Z'))).toBe(
      ReminderKind.OPENING,
    );
    expect(reminderKind(march, new Date('2027-03-29T12:00:00Z'))).toBe(
      ReminderKind.CLOSING,
    );
  });
});
