import { contentRect, coverRect } from './layout';

/** `amount` is the blur strength, 0 (a sharp zoomed-in copy) to 1 (very soft). */
export type Background = { kind: 'color'; color: string } | { kind: 'blur'; dim: number; amount: number };

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Draws the source (an image, video element or video frame) into the given rect. */
export type DrawSource = (ctx: Ctx, x: number, y: number, w: number, h: number) => void;

// Scratch canvases reused across frames (video export renders hundreds of them), keyed by size.
const scratch = new Map<string, OffscreenCanvas | HTMLCanvasElement>();
function canvasOf(w: number, h: number) {
  const key = `${w}x${h}`;
  let c = scratch.get(key);
  if (!c) {
    c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    c.width = w;
    c.height = h;
    if (scratch.size > 24) scratch.clear();
    scratch.set(key, c);
  }
  const ctx = c.getContext('2d') as Ctx;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { c, ctx };
}

/** Smallest width the blur shrinks to; at full strength this gives the original heavy blur. */
const MIN_BLUR_WIDTH = 24;

/**
 * Fill the canvas with a zoomed-in copy of the source, blurred by `amount`.
 * The copy is drawn small and then enlarged in doubling steps; each step is a bilinear filter,
 * so together they look like a smooth blur, in every browser (ctx.filter isn't available everywhere).
 * Strength 0 skips the shrink and draws the zoomed copy sharp.
 */
function drawBlurredFill(ctx: Ctx, outW: number, outH: number, srcW: number, srcH: number, draw: DrawSource, amount: number) {
  if (amount <= 0.005) {
    const c = coverRect(srcW, srcH, outW, outH);
    draw(ctx, c.x, c.y, c.w, c.h);
    return;
  }
  // Geometric scale: equal slider steps feel like equal changes in softness.
  const sw = Math.max(MIN_BLUR_WIDTH, Math.round(outW * Math.pow(MIN_BLUR_WIDTH / outW, Math.min(1, amount))));
  const sh = Math.max(1, Math.round((sw * outH) / outW));
  let cur = canvasOf(sw, sh);
  // Draw a little larger than the canvas so every pixel is opaque; otherwise the
  // semi-transparent border left by downscaling shows up as dark bands.
  const c = coverRect(srcW, srcH, sw, sh);
  cur.ctx.clearRect(0, 0, sw, sh);
  draw(cur.ctx, c.x - 2, c.y - 2, c.w + 4, c.h + 4);
  let w = sw,
    h = sh;
  while (w * 2 < outW) {
    w *= 2;
    h = Math.max(1, Math.round((w * outH) / outW));
    const next = canvasOf(w, h);
    next.ctx.drawImage(cur.c, 0, 0, w, h);
    cur = next;
  }
  ctx.drawImage(cur.c, 0.5, 0.5, w - 1, h - 1, 0, 0, outW, outH);
}

/**
 * Render one output frame: background (a solid color, or a zoomed-in copy of the source that
 * can be blurred and darkened), then the source scaled to fit with no cropping.
 */
export function renderFrame(
  ctx: Ctx,
  outW: number,
  outH: number,
  srcW: number,
  srcH: number,
  draw: DrawSource,
  bg: Background,
  marginPct: number,
) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (bg.kind === 'color') {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, outW, outH);
  } else {
    drawBlurredFill(ctx, outW, outH, srcW, srcH, draw, bg.amount);
    if (bg.dim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${bg.dim})`;
      ctx.fillRect(0, 0, outW, outH);
    }
  }
  const r = contentRect(srcW, srcH, outW, outH, marginPct);
  draw(ctx, r.x, r.y, r.w, r.h);
  ctx.restore();
}
