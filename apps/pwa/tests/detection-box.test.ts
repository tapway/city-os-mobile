import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { boxesFor, drawable, padded } from '../src/lib/detection-box';
import { BoxOverlay } from '../src/routes/boxed-photo';

const BOX = { xmin: 731, ymin: 728, xmax: 803, ymax: 809 };
const SIZE = { width: 1920, height: 1080 };
const overlay = (boxes = [BOX], fit: 'cover' | 'contain' = 'contain') =>
  renderToStaticMarkup(createElement(BoxOverlay, { boxes, size: SIZE, fit }));

describe('which boxes belong to a picture', () => {
  const detection = { image_url: 'https://172.22.4.4/a.jpg', boxes: [BOX] };

  it('only the picture they were measured on', () => {
    expect(boxesFor(detection, 'https://172.22.4.4/a.jpg')).toEqual([BOX]);
    expect(boxesFor(detection, '/api/uploads/officer.jpg')).toEqual([]);
  });

  it('none when City Help sends none, or is too old to know the field', () => {
    expect(boxesFor(null, 'x')).toEqual([]);
    expect(boxesFor(undefined, 'x')).toEqual([]);
  });

  it('none when a box does not fit inside the picture', () => {
    expect(drawable([BOX, { ...BOX, xmax: 2671 }], SIZE)).toEqual([BOX]);
    expect(drawable([{ ...BOX, xmax: BOX.xmin }], SIZE)).toEqual([]);
  });
});

describe('drawing the box', () => {
  it('leaves air around the box but stays inside the picture', () => {
    const r = padded(BOX, SIZE);
    expect(r.x).toBeLessThan(BOX.xmin);
    expect(r.x + r.width).toBeGreaterThan(BOX.xmax);
    const edge = padded({ xmin: 0, ymin: 0, xmax: 1920, ymax: 1080 }, SIZE);
    expect(edge).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });

  it('scales and crops the way the picture does', () => {
    expect(overlay()).toContain('viewBox="0 0 1920 1080"');
    expect(overlay([BOX], 'contain')).toContain('xMidYMid meet');
    expect(overlay([BOX], 'cover')).toContain('xMidYMid slice');
  });

  it('draws nothing without a box', () => {
    expect(overlay([])).toBe('');
  });
});
