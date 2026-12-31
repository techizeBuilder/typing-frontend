// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isLiveTestOpen, liveAttemptsLeft, liveDaysAgo } from '../features/exams/examData';

const now = new Date(2026, 11, 31, 15, 0);
const on = (y, m, d) => ({ test_date: new Date(y, m, d, 9, 0).toISOString() });

describe('live test window', () => {
  it('is open today and for the last 3 days', () => {
    expect(isLiveTestOpen(on(2026, 11, 31), now)).toBe(true);
    expect(isLiveTestOpen(on(2026, 11, 28), now)).toBe(true);
    expect(isLiveTestOpen(on(2026, 11, 27), now)).toBe(false);
  });
  it('is closed before the scheduled date', () => {
    expect(isLiveTestOpen(on(2027, 0, 1), now)).toBe(false);
  });
  it('treats undated tests as today', () => {
    expect(liveDaysAgo({ test_date: null }, now)).toBe(0);
  });
});

describe('live test attempts', () => {
  it('allows 3 in total and never goes below zero', () => {
    expect([undefined, 0, 1, 2, 3, 5].map(liveAttemptsLeft)).toEqual([3, 3, 2, 1, 0, 0]);
  });
});
