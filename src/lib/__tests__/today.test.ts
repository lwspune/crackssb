import { describe, it, expect } from 'vitest';
import { todayInIndia } from '../today.ts';

describe('todayInIndia', () => {
  it('turns the day at midnight in India, not in UTC', () => {
    expect(todayInIndia(new Date('2026-11-30T18:29:59Z'))).toBe('2026-11-30');
    expect(todayInIndia(new Date('2026-11-30T18:30:00Z'))).toBe('2026-12-01');
  });
});
