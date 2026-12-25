import { renderFrame, type Background } from '../resize/render';
import { fontString, type FontDef } from './fonts';
import { layoutBlock, wrapText, type Align, type Box } from './text';

export type Legibility = 'box' | 'blur' | 'shadow' | 'none';

export type CoverText = {
  text: string;
  font: FontDef;
  weight: number;
  /** Font size as a percentage of the canvas width. */
  sizePct: number;
  lineHeight: number;
  /** Maximum text width as a percentage of the canvas width. */
  widthPct: number;
  color: string;
  align: Align;
  uppercase: boolean;
  /** Centre of the text block, 0..1 of the canvas. */
  x: number;
  y: number;
  style: Legibility;
  /** Box or blur-tint color and opacity. */
  boxColor: string;
  boxOpacity: number;
  /** Corner radius as a fraction of the font size. */
  radius: number;
  fullWidth: boolean;
  /** Blur amount, 0..1. */
  blur: number;
};

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const makeCanvas = (w: number, h: number): AnyCanvas => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/**
 * Smooth blur by halving the image repeatedly and scaling it back up (each step is a bilinear
 * filter, which together approximate a Gaussian). Works in every browser, unlike ctx.filter.
 */
export function blurCanvas(src: AnyCanvas, amount: number): AnyCanvas {
  const W = src.width;
  const H = src.height;
  const target = Math.max(4, W / (6 + amount * 58));
  const sizes: [number, number][] = [];
  let w = W,
    h = H;
  while (w / 2 >= target) {
    w = Math.max(1, Math.round(w / 2));
    h = Math.max(1, Math.round(h / 2));
    sizes.push([w, h]);
  }
  let cur: AnyCanvas = src;
  const steps = [...sizes, ...sizes.slice(0, -1).reverse(), [W, H] as [number, number]];
  for (const [sw, sh] of steps) {
    const c = makeCanvas(sw, sh);
    const ctx = c.getContext('2d') as Ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, sw, sh);
    cur = c;
  }
  return cur;
}

function hexToRgba(hex: string, a: number) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
  if (!m) return `rgba(0,0,0,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}

function roundRectPath(ctx: Ctx, b: Box, r: number) {
  ctx.beginPath();
  if ('roundRect' in ctx) ctx.roundRect(b.x, b.y, b.w, b.h, Math.min(r, b.w / 2, b.h / 2));
  else (ctx as CanvasRenderingContext2D).rect(b.x, b.y, b.w, b.h);
}

/**
 * Draw a full cover at W×H: the padded image (same as Resize & pad), then the title with its
 * legibility treatment. Returns the title box in canvas pixels (for the drag handle), or null.
 */
export function renderCover(
  ctx: Ctx,
  W: number,
  H: number,
  image: { el: CanvasImageSource; w: number; h: number },
  bg: Background,
  marginPct: number,
  t: CoverText,
): Box | null {
  // 1. Base frame, rendered separately so the blur can sample it.
  const base = makeCanvas(W, H);
  renderFrame(base.getContext('2d') as Ctx, W, H, image.w, image.h, (c, x, y, w, h) => c.drawImage(image.el, x, y, w, h), bg, marginPct);
  ctx.drawImage(base, 0, 0);

  const raw = t.uppercase ? t.text.toUpperCase() : t.text;
  if (!raw.trim()) return null;

  // 2. Layout.
  const sizePx = (W * t.sizePct) / 100;
  ctx.save();
  ctx.font = fontString(t.font, t.weight, sizePx);
  const measure = (s: string) => ctx.measureText(s).width;
  const padPx = t.style === 'box' || t.style === 'blur' ? sizePx * 0.45 : 0;
  const lines = wrapText(raw, (W * t.widthPct) / 100 - 2 * padPx, measure);
  const layout = layoutBlock({
    lines,
    measure,
    canvasW: W,
    canvasH: H,
    cx: t.x * W,
    cy: t.y * H,
    sizePx,
    lineHeight: t.lineHeight,
    padPx,
    align: t.align,
    fullWidth: t.fullWidth && (t.style === 'box' || t.style === 'blur'),
  });
  const radius = t.fullWidth ? 0 : t.radius * sizePx;

  // 3. Legibility treatment.
  if (t.style === 'blur') {
    const blurred = blurCanvas(base, t.blur);
    ctx.save();
    roundRectPath(ctx, layout.box, radius);
    ctx.clip();
    ctx.drawImage(blurred, 0, 0, W, H);
    ctx.fillStyle = hexToRgba(t.boxColor, t.boxOpacity);
    ctx.fillRect(layout.box.x, layout.box.y, layout.box.w, layout.box.h);
    ctx.restore();
  } else if (t.style === 'box') {
    ctx.fillStyle = hexToRgba(t.boxColor, t.boxOpacity);
    roundRectPath(ctx, layout.box, radius);
    ctx.fill();
  } else if (t.style === 'shadow') {
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = sizePx * 0.35;
    ctx.shadowOffsetY = sizePx * 0.04;
  }

  // 4. Text.
  ctx.fillStyle = t.color;
  ctx.textAlign = t.align;
  ctx.textBaseline = 'middle';
  for (const l of layout.lines) {
    ctx.fillText(l.text, l.x, l.y);
    if (t.style === 'shadow') ctx.fillText(l.text, l.x, l.y); // a second pass makes the shadow denser
  }
  ctx.restore();
  // A shadow-only or plain title has no box, but the handle still needs the text area.
  if (!padPx) {
    const p = sizePx * 0.2;
    return { x: layout.box.x - p, y: layout.box.y - p, w: layout.box.w + 2 * p, h: layout.box.h + 2 * p };
  }
  return layout.box;
}
