import { describe, expect, it } from 'vitest';
import { units, untilNewYear } from './newyear';

const at = (iso: string) => Date.parse(iso);

describe('New Year in India', () => {
  it('turns at midnight IST, not UTC', () => {
    expect(untilNewYear(at('2026-12-31T18:29:59Z'))).toEqual({ year: 2027, arrived: false, ms: 1000 });
    expect(untilNewYear(at('2026-12-31T18:30:00Z'))).toEqual({ year: 2027, arrived: true, ms: 0 });
  });
  it('celebrates all of 1 January, then counts to the next year', () => {
    expect(untilNewYear(at('2027-01-01T23:59:59+05:30')).arrived).toBe(true);
    const next = untilNewYear(at('2027-01-02T00:00:00+05:30'));
    expect(next).toMatchObject({ year: 2028, arrived: false });
    expect(units(next.ms)).toEqual({ days: 364, hours: 0, minutes: 0 });
  });
  it('counts the burning minute until it is gone', () => {
    expect(units(untilNewYear(at('2026-12-31T23:59:30+05:30')).ms)).toEqual({ days: 0, hours: 0, minutes: 1 });
    expect(units(untilNewYear(at('2026-12-19T12:00:00+05:30')).ms)).toEqual({ days: 12, hours: 12, minutes: 0 });
  });
});
