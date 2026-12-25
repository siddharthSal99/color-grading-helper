import { describe, expect, it } from 'vitest';
import { layoutBlock, wrapText } from './text';

const measure = (s: string) => s.length * 10; // 10 px per character

describe('wrapText', () => {
  it('wraps greedily and keeps explicit line breaks', () => {
    expect(wrapText('one two three four', 90, measure)).toEqual(['one two', 'three', 'four']);
    expect(wrapText('a b\nc', 1000, measure)).toEqual(['a b', 'c']);
  });
  it('puts an over-long word on its own line and drops trailing blank lines', () => {
    expect(wrapText('hi supercalifragilistic yo', 100, measure)).toEqual(['hi', 'supercalifragilistic', 'yo']);
    expect(wrapText('title\n\n', 1000, measure)).toEqual(['title']);
  });
});

describe('layoutBlock', () => {
  const base = { measure, canvasW: 1080, canvasH: 1920, sizePx: 100, lineHeight: 1.2, padPx: 40, align: 'center' as const, fullWidth: false };
  it('centres the box on the anchor point', () => {
    const l = layoutBlock({ ...base, lines: ['HELLO', 'WORLD!'], cx: 540, cy: 960 });
    expect(l.box.w).toBe(60 + 80);
    expect(l.box.h).toBe(240 + 80);
    expect(l.box.x + l.box.w / 2).toBeCloseTo(540);
    expect(l.box.y + l.box.h / 2).toBeCloseTo(960);
    expect(l.lines[0].y).toBeCloseTo(960 - 60);
    expect(l.lines[1].y).toBeCloseTo(960 + 60);
  });
  it('keeps the box inside the canvas', () => {
    const l = layoutBlock({ ...base, lines: ['EDGE'], cx: 0, cy: 1920 });
    expect(l.box.x).toBe(0);
    expect(l.box.y + l.box.h).toBe(1920);
  });
  it('aligns lines within the text column and spans the width for a band', () => {
    const left = layoutBlock({ ...base, lines: ['AB', 'ABCD'], cx: 540, cy: 960, align: 'left' });
    expect(left.lines[0].x).toBeCloseTo(540 - 20);
    const band = layoutBlock({ ...base, lines: ['AB'], cx: 540, cy: 960, fullWidth: true });
    expect(band.box).toMatchObject({ x: 0, w: 1080 });
  });
});
