import { describe, expect, it } from 'vitest';
import { aiDetection, placeLabel } from '../src/lib/ticket-text';

describe('placeLabel', () => {
  it('drops a location that is only a raw camera id', () => {
    expect(placeLabel('Camera: e168089b060b446a8a29cc0ef6727ce7')).toBeNull();
  });
  it('keeps a readable camera name', () => {
    expect(placeLabel('Camera: TF_909_132 JALAN PUCHONG')).toBe('Camera: TF_909_132 JALAN PUCHONG');
  });
  it('strips the id but keeps the road', () => {
    expect(placeLabel('Camera: e168089b060b446a8a29cc0ef6727ce7 Jalan Ampang')).toBe('Camera: Jalan Ampang');
  });
  it('treats empty as nothing', () => {
    expect(placeLabel(null)).toBeNull();
    expect(placeLabel('  ')).toBeNull();
  });
});

describe('aiDetection', () => {
  it('reads what was seen and when from the Nexus line', () => {
    expect(
      aiDetection('Source: kl_nexus Camera: e168089b060b446a8a29cc0ef6727ce7 Detection: flood Time: 2026-12-22T11:35:17.500000+00:00'),
    ).toEqual({ what: 'flood', at: '2026-12-22T11:35:17.500000+00:00' });
  });
  it('leaves a person-written description alone', () => {
    expect(aiDetection('Drain blocked near the market')).toBeNull();
    expect(aiDetection(null)).toBeNull();
  });
});

describe('aiDetection without a camera name (#53)', () => {
  it('reads the line when City Help leaves out the Camera part', () => {
    expect(aiDetection('Source: kl_nexus Detection: flood Time: 2026-12-28T03:15:00+00:00')).toEqual({
      what: 'flood',
      at: '2026-12-28T03:15:00+00:00',
    });
  });
});
