/** Pure text layout for cover titles: wrapping and block placement. */

export type Align = 'left' | 'center' | 'right';
export type Box = { x: number; y: number; w: number; h: number };

/** Greedy word wrap. Explicit line breaks are kept; a word wider than maxWidth gets its own line. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = words[0];
    for (const w of words.slice(1)) {
      const next = `${line} ${w}`;
      if (measure(next) <= maxWidth) line = next;
      else {
        out.push(line);
        line = w;
      }
    }
    out.push(line);
  }
  // Drop trailing empty lines so a stray final newline doesn't grow the box.
  while (out.length > 1 && out[out.length - 1] === '') out.pop();
  return out;
}

export type TextLayout = {
  lines: { text: string; x: number; y: number }[];
  /** The background box (text block plus padding), kept inside the canvas. */
  box: Box;
  lineHeightPx: number;
};

/**
 * Place a wrapped block of text centred on (cx, cy) in canvas pixels.
 * Line x is the anchor for the given alignment; y is each line's vertical middle.
 */
export function layoutBlock(opts: {
  lines: string[];
  measure: (s: string) => number;
  canvasW: number;
  canvasH: number;
  cx: number;
  cy: number;
  sizePx: number;
  lineHeight: number;
  padPx: number;
  align: Align;
  fullWidth: boolean;
}): TextLayout {
  const { lines, measure, canvasW, canvasH, sizePx, lineHeight, padPx, align, fullWidth } = opts;
  const lineHeightPx = sizePx * lineHeight;
  const textW = Math.max(0, ...lines.map(measure));
  const blockH = lines.length * lineHeightPx;
  const boxW = fullWidth ? canvasW : Math.min(canvasW, textW + 2 * padPx);
  const boxH = Math.min(canvasH, blockH + 2 * padPx);
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const x = fullWidth ? 0 : clamp(opts.cx - boxW / 2, 0, canvasW - boxW);
  const y = clamp(opts.cy - boxH / 2, 0, canvasH - boxH);
  const box = { x, y, w: boxW, h: boxH };
  // Text sits in a column of the text's own width, centred on the box (or on cx for a full-width band).
  const colCx = fullWidth ? clamp(opts.cx, textW / 2 + padPx, canvasW - textW / 2 - padPx) : x + boxW / 2;
  const colLeft = colCx - textW / 2;
  const anchor = align === 'left' ? colLeft : align === 'right' ? colLeft + textW : colCx;
  const top = y + (boxH - blockH) / 2;
  return {
    lines: lines.map((text, i) => ({ text, x: anchor, y: top + (i + 0.5) * lineHeightPx })),
    box,
    lineHeightPx,
  };
}
