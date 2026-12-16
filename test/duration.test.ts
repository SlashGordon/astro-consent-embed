import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  parseDurationInput,
  parseIsoDuration,
  toIsoDuration,
} from '../src/internal/duration.js';

describe('durations', () => {
  it('parses Data API durations', () => {
    expect(parseIsoDuration('PT4M5S')).toBe(245);
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('P1DT2H')).toBe(93600);
    expect(parseIsoDuration('P0D')).toBe(0);
    expect(parseIsoDuration('PT')).toBeUndefined();
    expect(parseIsoDuration('4:05')).toBeUndefined();
    expect(parseIsoDuration(null)).toBeUndefined();
  });

  it('formats like YouTube', () => {
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(245)).toBe('4:05');
    expect(formatDuration(3723)).toBe('1:02:03');
  });

  it('writes ISO 8601 for JSON-LD', () => {
    expect(toIsoDuration(245)).toBe('PT4M5S');
    expect(toIsoDuration(3600)).toBe('PT1H');
    expect(toIsoDuration(0)).toBe('PT0S');
  });

  it('accepts every prop format', () => {
    expect(parseDurationInput(634)).toBe(634);
    expect(parseDurationInput('634')).toBe(634);
    expect(parseDurationInput('10:34')).toBe(634);
    expect(parseDurationInput('1:00:01')).toBe(3601);
    expect(parseDurationInput('PT10M34S')).toBe(634);
    expect(parseDurationInput('soon')).toBeUndefined();
    expect(parseDurationInput(undefined)).toBeUndefined();
  });
});
