import { describe, expect, it } from 'vitest';
import { isoMonth, monthName, nearestMonth, thisMonth, yearOf } from './time';

describe('dates', () => {
    it('reads a month as a fractional year (January is the year itself)', () => {
        expect(yearOf('2026-01')).toBe(2026);
        expect(yearOf('2026-04')).toBe(2026.25);
        expect(yearOf('2026-12')).toBeCloseTo(2026 + 11 / 12);
    });

    it('puts today at the start of the current month', () => {
        expect(thisMonth(new Date('2026-10-14'))).toBeCloseTo(2026 + 9 / 12);
        expect(thisMonth(new Date('2027-01-31'))).toBe(2027);
    });

    it('reads today in UTC, so every machine builds the same month', () => {
        expect(thisMonth(new Date('2026-11-30T23:30:00Z'))).toBeCloseTo(2026 + 10 / 12);
        expect(thisMonth(new Date('2026-12-01T00:30:00Z'))).toBeCloseTo(2026 + 11 / 12);
    });

    it('rounds to the nearest month, just past its start so that month counts as reached', () => {
        expect(monthName(nearestMonth(2026.65), 'en')).toBe('Sep 2026');
        expect(nearestMonth(2026.65)).toBeGreaterThan(yearOf('2026-09'));
        expect(nearestMonth(2026.97)).toBeGreaterThan(yearOf('2027-01'));
    });

    it('names a month in each language', () => {
        expect(monthName(yearOf('2026-04'), 'en')).toBe('Apr 2026');
        expect(monthName(yearOf('2026-02'), 'fr')).toBe('févr. 2026');
        expect(monthName(yearOf('2026-12'), 'en')).toBe('Dec 2026');
    });

    it('rounds month and year together: just before January is January of the next year', () => {
        expect(monthName(yearOf('2027-01') - 1e-7, 'en')).toBe('Jan 2027');
        expect(monthName(yearOf('2026-12') - 1e-7, 'en')).toBe('Dec 2026');
        expect(monthName(nearestMonth(2026.97), 'fr')).toBe('janv. 2027');
    });
});

describe('isoMonth', () => {
    it('is the UTC month as YYYY-MM, a valid partial ISO date', () => {
        expect(isoMonth(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12');
        expect(isoMonth(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01');
        expect(isoMonth(new Date('2026-03-15T12:00:00+05:00'))).toBe('2026-03');
    });
});
