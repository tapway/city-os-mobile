import { describe, expect, it } from 'vitest';
import type { CameraOption } from '../src/lib/help-api';
import { cameraChoices, distanceKm } from '../src/lib/camera-options';

const cam = (code: string, lat: number | null, lng: number | null, p: Partial<CameraOption> = {}): CameraOption => ({
  camera_code: code, name: `Jalan ${code}`, area_code: 'KL1', lat, lng, online_status: 'online', ...p,
});
const here = { lat: 3.1478, lng: 101.6953 };

describe('camera choices', () => {
  it('measures distance in km', () => {
    expect(distanceKm(here, { lat: 3.1478, lng: 101.6953 })).toBe(0);
    expect(distanceKm(here, { lat: 3.1568, lng: 101.6953 })).toBeCloseTo(1.0, 1);
  });

  it('lists nearest first and drops cameras without coordinates', () => {
    const list = cameraChoices([cam('FAR', 3.2, 101.7), cam('NONE', null, null), cam('NEAR', 3.148, 101.6955)], '', here);
    expect(list.map((c) => c.camera.camera_code)).toEqual(['NEAR', 'FAR']);
    expect(list[0]!.km).toBeLessThan(0.1);
  });

  it('keeps the server order without a GPS fix', () => {
    const list = cameraChoices([cam('B', 3.2, 101.7), cam('A', 3.1, 101.6)], '', null);
    expect(list.map((c) => c.camera.camera_code)).toEqual(['B', 'A']);
    expect(list[0]!.km).toBeNull();
  });

  it('searches code, name and area', () => {
    const list = [cam('KLC-01', 3.1, 101.6, { name: 'Jalan Ampang' }), cam('KLC-02', 3.1, 101.6, { area_code: 'BANGSAR' })];
    expect(cameraChoices(list, 'ampang', null).map((c) => c.camera.camera_code)).toEqual(['KLC-01']);
    expect(cameraChoices(list, 'bangsar', null).map((c) => c.camera.camera_code)).toEqual(['KLC-02']);
    expect(cameraChoices(list, 'klc-02', null)).toHaveLength(1);
  });

  it('marks cameras that are not online', () => {
    const list = cameraChoices([cam('A', 3.1, 101.6, { online_status: 'offline' }), cam('B', 3.1, 101.6, { online_status: null })], '', null);
    expect(list.map((c) => c.online)).toEqual([false, false]);
    expect(cameraChoices([cam('C', 3.1, 101.6, { online_status: 'ONLINE' })], '', null)[0]!.online).toBe(true);
  });
});
