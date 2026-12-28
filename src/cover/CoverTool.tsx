import { useEffect, useMemo, useRef, useState } from 'react';
import { batchOutputSize, PRESETS, type SizeMode } from '../resize/layout';
import type { Background } from '../resize/render';
import { FormatCard, PaddingCard, RatioCard, Seg, SizeCard, Slider, Swatches } from '../shared/controls';
import { canShareType, download, isTouch } from '../shared/share';
import { cssFamily, ensureFont, FONTS, linkGoogleFonts, loadCustomFont, WEIGHT_LABEL, type FontDef } from './fonts';
import { renderCover, type CoverText, type Legibility } from './renderCover';
import type { Box } from './text';

type Img = { file: File; el: ImageBitmap; w: number; h: number };

const TEXT_SWATCHES = ['#ffffff', '#000000', '#f4efe6', '#ffd23f'];
const BOX_SWATCHES = ['#000000', '#ffffff', '#1b1b1c', '#f4efe6'];

const DEFAULT_TEXT: CoverText = {
  text: 'Your title',
  font: FONTS[0],
  weight: 700,
  sizePct: 10,
  lineHeight: 1.1,
  widthPct: 86,
  color: '#ffffff',
  align: 'center',
  uppercase: false,
  x: 0.5,
  y: 0.5,
  style: 'box',
  boxColor: '#000000',
  boxOpacity: 0.45,
  radius: 0.25,
  fullWidth: false,
  blur: 0.5,
};

export default function CoverTool() {
  const [img, setImg] = useState<Img | null>(null);
  const [t, setT] = useState<CoverText>(DEFAULT_TEXT);
  const [fonts, setFonts] = useState<FontDef[]>(FONTS);
  const [fontTick, setFontTick] = useState(0);
  const [presetId, setPresetId] = useState('reels');
  const [custom, setCustom] = useState({ w: 9, h: 16 });
  const [sizeMode, setSizeMode] = useState<SizeMode>('instagram');
  const [bgKind, setBgKind] = useState<'color' | 'blur'>('blur');
  const [color, setColor] = useState('#000000');
  const [dim, setDim] = useState(0.2);
  const [blurAmt, setBlurAmt] = useState(1);
  const [margin, setMargin] = useState(0);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [showGuide, setShowGuide] = useState(true);
  const [handle, setHandle] = useState<Box | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<File[] | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const fontRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const set = <K extends keyof CoverText>(k: K, v: CoverText[K]) => setT((prev) => ({ ...prev, [k]: v }));

  useEffect(linkGoogleFonts, []);
  // Redraw once the chosen font has actually loaded.
  useEffect(() => {
    let live = true;
    ensureFont(t.font, t.weight).then(() => live && setFontTick((n) => n + 1));
    return () => {
      live = false;
    };
  }, [t.font, t.weight]);

  const ratio = presetId === 'custom' ? custom : PRESETS.find((p) => p.id === presetId)!;
  const ratioOk = ratio.w > 0 && ratio.h > 0;
  const out = useMemo(
    () => (img && ratioOk ? batchOutputSize([img], ratio.w, ratio.h, sizeMode) : null),
    [img, ratio.w, ratio.h, ratioOk, sizeMode],
  );
  const bg: Background = useMemo(() => (bgKind === 'color' ? { kind: 'color', color } : { kind: 'blur', dim, amount: blurAmt }), [bgKind, color, dim, blurAmt]);

  const [canSave] = useState(() => canShareType('x.png', 'image/png'));
  const [touch] = useState(isTouch);
  const saveFirst = canSave && touch;
  useEffect(() => setReady(null), [img, t, out, bg, margin, format, fontTick]);

  const load = async (file: File) => {
    setError(null);
    try {
      const el = await createImageBitmap(file, { imageOrientation: 'from-image' });
      setImg({ file, el, w: el.width, h: el.height });
    } catch {
      setError(`Couldn't open "${file.name}". Try a JPEG, PNG or WebP.`);
    }
  };

  const addFont = async (file: File) => {
    setError(null);
    try {
      const f = await loadCustomFont(file);
      setFonts((prev) => [...prev.filter((p) => p.family !== f.family), f]);
      setT((prev) => ({ ...prev, font: f, weight: 400 }));
    } catch {
      setError(`Couldn't load "${file.name}" as a font. Use a TTF, OTF, WOFF or WOFF2 file.`);
    }
  };

  // Preview render.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!img || !out || !canvas) return;
    const id = requestAnimationFrame(() => {
      const scale = Math.min(1, 900 / Math.max(out.w, out.h));
      const pw = Math.round(out.w * scale);
      const ph = Math.round(out.h * scale);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const box = renderCover(canvas.getContext('2d')!, pw, ph, img, bg, margin, t);
      const norm = box && { x: box.x / pw, y: box.y / ph, w: box.w / pw, h: box.h / ph };
      setHandle((prev) => (JSON.stringify(prev) === JSON.stringify(norm) ? prev : norm));
    });
    return () => cancelAnimationFrame(id);
  }, [img, out, bg, margin, t, fontTick]);

  const renderFile = async (): Promise<File> => {
    await ensureFont(t.font, t.weight);
    const c = document.createElement('canvas');
    c.width = out!.w;
    c.height = out!.h;
    renderCover(c.getContext('2d')!, out!.w, out!.h, img!, bg, margin, t);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, `image/${format}`, 0.95));
    if (!blob) throw new Error('encode');
    const base = img!.file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${base}-cover.${format === 'png' ? 'png' : 'jpg'}`, { type: blob.type });
  };

  const exportFile = async () => {
    setError(null);
    try {
      const f = await renderFile();
      download(f, f.name);
    } catch {
      setError('Export failed.');
    }
  };

  // Phones only open the share sheet right after a tap; if rendering took too long, keep the file for a second tap.
  const saveToPhotos = async () => {
    setError(null);
    let files = ready;
    try {
      if (!files) {
        setBusy(true);
        files = [await renderFile()];
        setBusy(false);
      }
      await navigator.share({ files });
      setReady(null);
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      if (name === 'NotAllowedError' && files) setReady(files);
      else if (name !== 'AbortError') setError("Couldn't open the share sheet. Use Download instead.");
    } finally {
      setBusy(false);
    }
  };

  // Instagram's profile grid shows the middle 3:4 of a reel cover.
  const guide = out && out.h / out.w > 4 / 3 + 0.01 ? { top: (1 - (out.w * 4) / 3 / out.h) / 2 } : null;
  const hasBox = t.style === 'box' || t.style === 'blur';

  return (
    <div
      className={`tool${dragOver ? ' drag' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith('image/'));
        if (f) load(f);
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) load(f);
        }}
      />
      <input
        ref={fontRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2,font/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) addFont(f);
        }}
      />
      {error && <div className="error" role="alert">{error}</div>}

      {!img ? (
        <button className="drop" onClick={() => fileRef.current?.click()}>
          <span className="drop-title">Drop a photo here, or click to choose one</span>
          <span className="drop-sub">
            Make a reel cover: the photo is padded to 9:16 like Resize & pad, then you add a title on top. Everything runs
            in your browser.
          </span>
        </button>
      ) : (
        <main className="layout">
          <section className="imagecol">
            <div className="stage-wrap checker">
              <div className="cover-stage">
                <canvas ref={canvasRef} className="resize-canvas" />
                {showGuide && guide && (
                  <div className="grid-guide" style={{ top: `${guide.top * 100}%`, bottom: `${guide.top * 100}%` }} aria-hidden>
                    <span>Profile grid crop (3:4)</span>
                  </div>
                )}
                {handle && (
                  <div
                    className="text-handle"
                    style={{ left: `${handle.x * 100}%`, top: `${handle.y * 100}%`, width: `${handle.w * 100}%`, height: `${handle.h * 100}%` }}
                    title="Drag to move the title"
                    aria-label="Drag to move the title"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drag.current = { px: e.clientX, py: e.clientY, x: t.x, y: t.y };
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current;
                      const r = canvasRef.current?.getBoundingClientRect();
                      if (!d || !r) return;
                      const clamp = (v: number) => Math.min(1, Math.max(0, v));
                      setT((prev) => ({ ...prev, x: clamp(d.x + (e.clientX - d.px) / r.width), y: clamp(d.y + (e.clientY - d.py) / r.height) }));
                    }}
                    onPointerUp={() => (drag.current = null)}
                    onPointerCancel={() => (drag.current = null)}
                  />
                )}
              </div>
            </div>
            <div className="imagebar">
              <button className="btn ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
                Open another photo
              </button>
              <span className="actions">
                {canSave && (
                  <button className={`btn${saveFirst ? ' primary' : ''}`} onClick={saveToPhotos} disabled={!out || busy}>
                    {busy ? 'Rendering…' : ready ? 'Ready: tap to save' : 'Save to Photos'}
                  </button>
                )}
                <button className={`btn${saveFirst ? '' : ' primary'}`} onClick={exportFile} disabled={!out || busy}>
                  Download {format.toUpperCase()}
                </button>
              </span>
            </div>
            <p className="muted small">
              Drag the title to move it.{' '}
              {guide && 'The dashed frame shows what your profile grid will show; keep the title inside it. '}
              {out && `Output: ${out.w}×${out.h}.`}
              {canSave && ' Save to Photos opens the share sheet; choose “Save Image”.'}
            </p>
          </section>

          <section className="sidecol">
            <div className="card">
              <h2>Title</h2>
              <textarea
                className="title-input"
                value={t.text}
                rows={3}
                onChange={(e) => set('text', e.target.value)}
                placeholder="Type your title"
                aria-label="Title text"
              />
              <div className="font-grid" role="radiogroup" aria-label="Font">
                {fonts.map((f) => (
                  <button
                    key={f.family}
                    role="radio"
                    aria-checked={t.font.family === f.family}
                    className={`font-opt${t.font.family === f.family ? ' on' : ''}`}
                    style={{ fontFamily: cssFamily(f) }}
                    onClick={() => setT((prev) => ({ ...prev, font: f, weight: f.weights.includes(prev.weight) ? prev.weight : f.weights[f.weights.length - 1] }))}
                  >
                    {f.label}
                  </button>
                ))}
                <button className="font-opt upload" onClick={() => fontRef.current?.click()}>
                  + Your font
                </button>
              </div>
              {t.font.weights.length > 1 && (
                <Seg
                  value={String(t.weight)}
                  onChange={(v) => set('weight', Number(v))}
                  label="Weight"
                  options={t.font.weights.map((w) => ({ value: String(w), label: WEIGHT_LABEL[w] ?? String(w) }))}
                />
              )}
              <Slider label="Size" value={t.sizePct} min={3} max={22} step={0.5} onChange={(v) => set('sizePct', v)} fmt={(v) => `${v}%`} />
              <Slider label="Line spacing" value={t.lineHeight} min={0.8} max={1.8} step={0.05} onChange={(v) => set('lineHeight', v)} fmt={(v) => v.toFixed(2)} />
              <Slider label="Max width" value={t.widthPct} min={30} max={100} step={1} onChange={(v) => set('widthPct', v)} fmt={(v) => `${v}%`} />
              <div className="row">
                <Seg
                  value={t.align}
                  onChange={(v) => set('align', v)}
                  label="Alignment"
                  options={[
                    { value: 'left', label: 'Left' },
                    { value: 'center', label: 'Center' },
                    { value: 'right', label: 'Right' },
                  ]}
                />
              </div>
              <label className="check">
                <input type="checkbox" checked={t.uppercase} onChange={(e) => set('uppercase', e.target.checked)} /> ALL CAPS
              </label>
              <div className="sub-label">Text color</div>
              <Swatches value={t.color} options={TEXT_SWATCHES} onChange={(c) => set('color', c)} label="Text color" />
            </div>

            <div className="card">
              <h2>Make it readable</h2>
              <Seg<Legibility>
                value={t.style}
                onChange={(v) => set('style', v)}
                label="Text background"
                options={[
                  { value: 'box', label: 'Box' },
                  { value: 'blur', label: 'Blur' },
                  { value: 'shadow', label: 'Shadow' },
                  { value: 'none', label: 'None' },
                ]}
              />
              {t.style === 'blur' && (
                <Slider label="Blur" value={t.blur} min={0} max={1} step={0.01} onChange={(v) => set('blur', v)} fmt={(v) => `${Math.round(v * 100)}%`} />
              )}
              {hasBox && (
                <>
                  <div className="sub-label">{t.style === 'blur' ? 'Tint' : 'Box color'}</div>
                  <Swatches value={t.boxColor} options={BOX_SWATCHES} onChange={(c) => set('boxColor', c)} label="Box color" />
                  <Slider
                    label="Opacity"
                    value={t.boxOpacity}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(v) => set('boxOpacity', v)}
                    fmt={(v) => `${Math.round(v * 100)}%`}
                  />
                  {!t.fullWidth && (
                    <Slider label="Corner radius" value={t.radius} min={0} max={1} step={0.01} onChange={(v) => set('radius', v)} fmt={(v) => `${Math.round(v * 100)}%`} />
                  )}
                  <label className="check">
                    <input type="checkbox" checked={t.fullWidth} onChange={(e) => set('fullWidth', e.target.checked)} /> Full-width band
                  </label>
                </>
              )}
              {t.style === 'shadow' && <p className="muted small">A soft dark shadow behind the letters. Works best with bold fonts.</p>}
            </div>

            <div className="card">
              <h2>Position</h2>
              <Seg
                value={t.y < 0.4 ? 'top' : t.y > 0.6 ? 'bottom' : 'middle'}
                onChange={(v) => setT((prev) => ({ ...prev, x: 0.5, y: v === 'top' ? 0.3 : v === 'bottom' ? 0.7 : 0.5 }))}
                label="Quick position"
                options={[
                  { value: 'top', label: 'Upper' },
                  { value: 'middle', label: 'Middle' },
                  { value: 'bottom', label: 'Lower' },
                ]}
              />
              <p className="muted small">Or drag the title on the preview. Upper and Lower stay inside the profile grid crop.</p>
              {guide && (
                <label className="check">
                  <input type="checkbox" checked={showGuide} onChange={(e) => setShowGuide(e.target.checked)} /> Show profile grid crop
                </label>
              )}
            </div>

            <RatioCard presetId={presetId} setPresetId={setPresetId} custom={custom} setCustom={setCustom} />
            <SizeCard sizeMode={sizeMode} setSizeMode={setSizeMode} />
            <PaddingCard
              bgKind={bgKind}
              setBgKind={setBgKind}
              color={color}
              setColor={setColor}
              dim={dim}
              setDim={setDim}
              blur={blurAmt}
              setBlur={setBlurAmt}
              margin={margin}
              setMargin={setMargin}
            />
            <FormatCard value={format} onChange={setFormat} />
          </section>
        </main>
      )}
    </div>
  );
}
