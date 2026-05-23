import { describe, it, expect } from 'vitest';

const COORDS: Record<string, [number, number]> = {
  LAD: [-8.858, 13.231],
  SDD: [-14.924, 13.575],
  CAB: [-5.597, 12.188],
  CBT: [-12.479, 13.487],
  VHC: [-9.689, 20.432],
  BUG: [-12.609, 13.404],
  LIS: [38.774, -9.134],
  DXB: [25.253, 55.365],
  GRU: [-23.432, -46.469],
  JFK: [40.641, -73.778],
  LHR: [51.477, -0.461],
  CDG: [49.009, 2.547],
  FRA: [50.033, 8.570],
  JNB: [-26.134, 28.242],
  CPT: [-33.969, 18.597],
};

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function calcDuration(o: string, d: string): number {
  const a = COORDS[o];
  const b = COORDS[d];
  if (!a || !b) return 180;
  return Math.round((haversineKm(a, b) / 850) * 60 + 45);
}

function calcBasePrice(dur: number): number {
  if (dur < 90) return 70 + Math.random() * 60;
  if (dur < 200) return 140 + Math.random() * 100;
  if (dur < 400) return 340 + Math.random() * 180;
  if (dur < 600) return 580 + Math.random() * 280;
  return 880 + Math.random() * 580;
}

function calcCurrentPrice(base: number, minUntilDep: number): number {
  let mult: number;
  if (minUntilDep > 30 * 24 * 60) mult = 0.85;
  else if (minUntilDep > 14 * 24 * 60) mult = 1.0;
  else if (minUntilDep > 7 * 24 * 60) mult = 1.15;
  else if (minUntilDep > 3 * 24 * 60) mult = 1.35;
  else if (minUntilDep > 1 * 24 * 60) mult = 1.6;
  else if (minUntilDep > 0) mult = 2.0;
  else mult = 2.2;
  return Math.round(base * mult);
}

function calcSoldFraction(hoursUntilDep: number): number {
  if (hoursUntilDep > 30 * 24) return 0.08 + Math.random() * 0.18;
  if (hoursUntilDep > 14 * 24) return 0.22 + Math.random() * 0.22;
  if (hoursUntilDep > 7 * 24) return 0.38 + Math.random() * 0.24;
  if (hoursUntilDep > 3 * 24) return 0.52 + Math.random() * 0.24;
  if (hoursUntilDep > 24) return 0.68 + Math.random() * 0.2;
  return 0.83 + Math.random() * 0.14;
}

describe('haversineKm', () => {
  it('calculates distance between LAD and LIS correctly', () => {
    const dist = haversineKm(COORDS['LAD']!, COORDS['LIS']!);
    expect(dist).toBeGreaterThan(5000);
    expect(dist).toBeLessThan(6000);
  });

  it('calculates zero distance for same airport', () => {
    const dist = haversineKm(COORDS['LAD']!, COORDS['LAD']!);
    expect(dist).toBe(0);
  });

  it('calculates distance between LAD and SDD (domestic)', () => {
    const dist = haversineKm(COORDS['LAD']!, COORDS['SDD']!);
    expect(dist).toBeGreaterThan(500);
    expect(dist).toBeLessThan(700);
  });
});

describe('calcDuration', () => {
  it('returns default for invalid airport', () => {
    const dur = calcDuration('XXX', 'LAD');
    expect(dur).toBe(180);
  });

  it('calculates realistic duration for intl flight', () => {
    const dur = calcDuration('LAD', 'LIS');
    expect(dur).toBeGreaterThan(300);
    expect(dur).toBeLessThan(500);
  });

  it('calculates realistic duration for domestic flight', () => {
    const dur = calcDuration('LAD', 'SDD');
    expect(dur).toBeGreaterThan(60);
    expect(dur).toBeLessThan(180);
  });
});

describe('calcBasePrice', () => {
  it('returns low price for short flights', () => {
    const price = calcBasePrice(60);
    expect(price).toBeGreaterThanOrEqual(70);
    expect(price).toBeLessThan(130);
  });

  it('returns medium price for medium flights', () => {
    const price = calcBasePrice(200);
    expect(price).toBeGreaterThanOrEqual(140);
    expect(price).toBeLessThan(600);
  });

  it('returns high price for long flights', () => {
    const price = calcBasePrice(500);
    expect(price).toBeGreaterThanOrEqual(580);
    expect(price).toBeLessThan(860);
  });
});

describe('calcCurrentPrice', () => {
  it('applies discount for early bookings', () => {
    const price = calcCurrentPrice(200, 31 * 24 * 60);
    expect(price).toBeLessThan(200);
  });

  it('applies premium for last minute bookings', () => {
    const price = calcCurrentPrice(200, 12 * 60);
    expect(price).toBeGreaterThan(200);
  });

  it('applies highest premium for past departure', () => {
    const price = calcCurrentPrice(200, -60);
    expect(price).toBe(440);
  });
});

describe('calcSoldFraction', () => {
  it('returns low fraction for flights far in future', () => {
    const frac = calcSoldFraction(31 * 24);
    expect(frac).toBeGreaterThanOrEqual(0.08);
    expect(frac).toBeLessThan(0.26);
  });

  it('returns high fraction for imminent flights', () => {
    const frac = calcSoldFraction(12);
    expect(frac).toBeGreaterThanOrEqual(0.83);
    expect(frac).toBeLessThan(0.97);
  });
});