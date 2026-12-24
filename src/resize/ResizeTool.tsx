import { useEffect, useMemo, useRef, useState } from 'react';
import { batchOutputSize, outputSize, PRESETS, ratioLabel, type SizeMode } from './layout';
import { renderFrame, type Background } from './render';
import { padVideo, type VideoJobHandle } from './video';

type ImageItem = { kind: 'image'; id: string; file: File; el: ImageBitmap; w: number; h: number };
type VideoItem = { kind: 'video'; id: string; file: File; el: HTMLVideoElement; url: string; w: number; h: number };
type Item = ImageItem | VideoItem;
type Size = { w: number; h: number };

const SWATCHES = ['#000000', '#ffffff', '#1b1b1c', '#f4efe6'];
const isVideoFile = (f: File) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name);

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Render one padded picture at full output size. */
function renderImageBlob(item: ImageItem, out: Size, bg: Background, margin: number, format: 'png' | 'jpeg') {
  const c = document.createElement('canvas');
  c.width = out.w;
  c.height = out.h;
  renderFrame(c.getContext('2d')!, out.w, out.h, item.w, item.h, (cx, x, y, w, h) => cx.drawImage(item.el, x, y, w, h), bg, margin);
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), `image/${format}`, 0.95));
}

export default function ResizeTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [presetId, setPresetId] = useState('reels');
  const [custom, setCustom] = useState({ w: 9, h: 16 });
  const [sizeMode, setSizeMode] = useState<SizeMode>('instagram');
  const [bgKind, setBgKind] = useState<'color' | 'blur'>('color');
  const [color, setColor] = useState('#000000');
  const [dim, setDim] = useState(0.2);
  const [margin, setMargin] = useState(0);
  const [imgFormat, setImgFormat] = useState<'png' | 'jpeg'>('png');
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<{ progress: number; label: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const jobRef = useRef<VideoJobHandle | null>(null);

  const media = items[Math.min(sel, items.length - 1)] ?? null;
  const video = items.length === 1 && items[0].kind === 'video' ? items[0] : null;
  const images = items.filter((i): i is ImageItem => i.kind === 'image');
  const batch = images.length > 1;

  const ratio = presetId === 'custom' ? custom : PRESETS.find((p) => p.id === presetId)!;
  const ratioOk = ratio.w > 0 && ratio.h > 0;
  const sizesKey = items.map((i) => `${i.w}x${i.h}`).join(',');
  const out = useMemo(() => {
    if (!items.length || !ratioOk) return null;
    if (video) return outputSize(video.w, video.h, ratio.w, ratio.h, sizeMode);
    return batchOutputSize(images, ratio.w, ratio.h, sizeMode);
  }, [sizesKey, ratio.w, ratio.h, ratioOk, sizeMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const bg: Background = useMemo(() => (bgKind === 'color' ? { kind: 'color', color } : { kind: 'blur', dim }), [bgKind, color, dim]);

  const releaseVideo = (list: Item[]) => list.forEach((i) => i.kind === 'video' && URL.revokeObjectURL(i.url));

  /** Open files. One video replaces everything; images can be many, and `append` adds to the current set. */
  const load = async (files: File[], append: boolean) => {
    if (!files.length) return;
    setError(null);
    jobRef.current?.cancel();
    const videos = files.filter(isVideoFile);
    const imgs = files.filter((f) => !isVideoFile(f));
    const problems: string[] = [];

    if (videos.length === 1 && imgs.length === 0 && !append) {
      const file = videos[0];
      try {
        const url = URL.createObjectURL(file);
        const el = document.createElement('video');
        el.src = url;
        el.muted = true;
        el.loop = true;
        el.playsInline = true;
        el.preload = 'auto';
        await new Promise<void>((res, rej) => {
          el.onloadeddata = () => res();
          el.onerror = () => rej(new Error('decode'));
        });
        releaseVideo(items);
        setItems([{ kind: 'video', id: crypto.randomUUID(), file, el, url, w: el.videoWidth, h: el.videoHeight }]);
        setSel(0);
        setPlaying(false);
      } catch {
        setError(`Couldn't open "${file.name}". Try an MP4 or MOV.`);
      }
      return;
    }

    if (videos.length) problems.push(`Videos are padded one at a time, so ${videos.length === 1 ? 'the video was' : `${videos.length} videos were`} skipped.`);
    const loaded: ImageItem[] = [];
    for (const file of imgs) {
      try {
        const el = await createImageBitmap(file, { imageOrientation: 'from-image' });
        loaded.push({ kind: 'image', id: crypto.randomUUID(), file, el, w: el.width, h: el.height });
      } catch {
        problems.push(`Couldn't open "${file.name}".`);
      }
    }
    if (loaded.length) {
      const keep = append ? items.filter((i) => i.kind === 'image') : [];
      if (!append) releaseVideo(items);
      setItems([...keep, ...loaded]);
      setSel(keep.length);
      setPlaying(false);
    }
    if (problems.length) setError(problems.join(' '));
  };

  const remove = (id: string) => {
    const idx = items.findIndex((i) => i.id === id);
    releaseVideo(items.filter((i) => i.id === id));
    setItems(items.filter((i) => i.id !== id));
    if (sel >= idx && sel > 0) setSel(sel - 1);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[idx], next[j]] = [next[j], next[idx]];
    setItems(next);
    setSel(j);
  };

  // Draw the preview: once for images and paused video, every frame while video plays.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!media || !out || !canvas) return;
    const scale = Math.min(1, 900 / Math.max(out.w, out.h));
    const pw = Math.round(out.w * scale);
    const ph = Math.round(out.h * scale);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d')!;
    const draw = () =>
      renderFrame(ctx, pw, ph, media.w, media.h, (c, x, y, w, h) => c.drawImage(media.el, x, y, w, h), bg, margin);
    draw();
    if (media.kind !== 'video') return;
    const v = media.el;
    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    const onSeeked = () => draw();
    v.addEventListener('seeked', onSeeked);
    if (playing) {
      v.play().catch(() => setPlaying(false));
      loop();
    } else v.pause();
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener('seeked', onSeeked);
    };
  }, [media, out, bg, margin, playing]);

  const suffix = `${ratio.w}x${ratio.h}`;
  const ext = imgFormat === 'png' ? 'png' : 'jpg';
  const baseOf = (f: File) => f.name.replace(/\.[^.]+$/, '');
  // Numbered in the current order so they stay in sequence when you add them to a reel.
  const nameFor = (item: ImageItem, idx: number) =>
    batch ? `${String(idx + 1).padStart(2, '0')}-${baseOf(item.file)}-${suffix}.${ext}` : `${baseOf(item.file)}-${suffix}.${ext}`;

  const renderAll = async () => {
    if (!out) return [];
    const files: File[] = [];
    for (let i = 0; i < images.length; i++) {
      setBusy({ progress: i / images.length, label: `Rendering ${i + 1} of ${images.length}` });
      await new Promise((r) => setTimeout(r, 0)); // let the progress bar paint
      const blob = await renderImageBlob(images[i], out, bg, margin, imgFormat);
      files.push(new File([blob], nameFor(images[i], i), { type: blob.type }));
    }
    return files;
  };

  const exportOne = async (item: ImageItem) => {
    if (!out) return;
    const blob = await renderImageBlob(item, out, bg, margin, imgFormat);
    download(blob, nameFor(item, images.indexOf(item)));
  };

  const exportZip = async () => {
    setError(null);
    try {
      const files = await renderAll();
      setBusy({ progress: 1, label: 'Zipping' });
      const { zipSync } = await import('fflate');
      const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const f of files) entries[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }];
      const zip = zipSync(entries);
      download(new Blob([zip as BlobPart], { type: 'application/zip' }), `padded-${suffix}.zip`);
    } catch {
      setError('Export failed. Try fewer or smaller pictures.');
    } finally {
      setBusy(null);
    }
  };

  // iOS can't save a download to the photo library; the share sheet ("Save Image" / "Save Video") can.
  const probe = (name: string, type: string) => {
    try {
      return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], name, { type })] });
    } catch {
      return false;
    }
  };
  const [shareImages] = useState(() => typeof navigator !== 'undefined' && probe('x.png', 'image/png'));
  const [shareVideo] = useState(() => typeof navigator !== 'undefined' && probe('x.mp4', 'video/mp4'));
  const [touch] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  const canSave = video ? shareVideo : shareImages;
  // On phones, saving to Photos is the main action; on computers, downloading is.
  const saveFirst = canSave && touch;

  // Phones only open the share sheet straight after a tap. Rendering or encoding can take longer
  // than that, so if the browser refuses, keep the files and share them instantly on the next tap.
  const [ready, setReady] = useState<File[] | null>(null);
  const encodedRef = useRef<File | null>(null);
  useEffect(() => {
    setReady(null);
    encodedRef.current = null;
  }, [items, out, bg, margin, imgFormat]);

  /** Encode the padded video once; saving and downloading reuse the result. */
  const encodeVideo = async (): Promise<File> => {
    if (encodedRef.current) return encodedRef.current;
    if (!video || !out) throw new Error('No video');
    setPlaying(false);
    setBusy({ progress: 0, label: 'Encoding' });
    const job = padVideo({
      file: video.file,
      outW: out.w,
      outH: out.h,
      bg,
      marginPct: margin,
      onProgress: (p) => setBusy({ progress: p, label: 'Encoding' }),
    });
    jobRef.current = job;
    try {
      const blob = await job.promise;
      encodedRef.current = new File([blob], `${baseOf(video.file)}-${suffix}.mp4`, { type: 'video/mp4' });
      return encodedRef.current;
    } finally {
      jobRef.current = null;
    }
  };

  const reportError = (e: unknown, fallback: string) => {
    const name = e instanceof Error ? e.name : '';
    if (name === 'AbortError' || name === 'ConversionCanceledError') return;
    setError(e instanceof Error && video ? e.message : fallback);
  };

  const saveToPhotos = async (make: () => Promise<File[]>) => {
    setError(null);
    let files = ready;
    try {
      if (!files) files = await make();
      setBusy(null);
      if (!navigator.canShare?.({ files })) {
        setError("This browser can't save these files to Photos. Use Download instead.");
        return;
      }
      await navigator.share({ files });
      setReady(null);
    } catch (e) {
      if (e instanceof Error && e.name === 'NotAllowedError' && files) setReady(files);
      else reportError(e, "Couldn't open the share sheet. Use Download instead.");
    } finally {
      setBusy(null);
    }
  };

  const makeCurrent = async () => {
    if (video) return [await encodeVideo()];
    if (batch) return renderAll();
    const item = media as ImageItem;
    const blob = await renderImageBlob(item, out!, bg, margin, imgFormat);
    return [new File([blob], nameFor(item, 0), { type: blob.type })];
  };

  const exportVideo = async () => {
    setError(null);
    try {
      const f = await encodeVideo();
      download(f, f.name);
    } catch (e) {
      reportError(e, 'Video export failed.');
    } finally {
      setBusy(null);
    }
  };

  const fileInput = (ref: React.RefObject<HTMLInputElement | null>, append: boolean, accept: string) => (
    <input
      ref={ref}
      type="file"
      accept={accept}
      multiple
      hidden
      onChange={(e) => {
        const fs = Array.from(e.target.files ?? []);
        e.target.value = '';
        load(fs, append);
      }}
    />
  );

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
        const fs = Array.from(e.dataTransfer.files);
        // Dropping more pictures onto a set of pictures adds to it.
        load(fs, items.length > 0 && !video && fs.every((f) => !isVideoFile(f)));
      }}
    >
      {fileInput(fileRef, false, 'image/*,video/*')}
      {fileInput(addRef, true, 'image/*')}
      {error && <div className="error" role="alert">{error}</div>}

      {!media ? (
        <button className="drop" onClick={() => fileRef.current?.click()}>
          <span className="drop-title">Drop images or a video here, or click to choose</span>
          <span className="drop-sub">
            Pads to a new aspect ratio without cropping. Pick several pictures to give them all the same shape. Everything
            runs in your browser; nothing is uploaded.
          </span>
        </button>
      ) : (
        <main className="layout">
          <section className="imagecol">
            <div className="stage-wrap checker">
              <canvas ref={canvasRef} className="resize-canvas" />
            </div>

            {!video && (
              <div className="thumbs" role="list" aria-label="Pictures in this set">
                {items.map((item, i) => (
                  <Thumb
                    key={item.id}
                    item={item as ImageItem}
                    index={i}
                    out={out}
                    bg={bg}
                    margin={margin}
                    selected={item === media}
                    onSelect={() => setSel(i)}
                    onRemove={() => remove(item.id)}
                  />
                ))}
                <button className="thumb add" onClick={() => addRef.current?.click()} disabled={!!busy} title="Add more pictures">
                  <span>+</span>
                  Add
                </button>
              </div>
            )}

            <div className="imagebar">
              {video && (
                <button className="btn" onClick={() => setPlaying((p) => !p)} disabled={!!busy}>
                  {playing ? 'Pause preview' : 'Play preview'}
                </button>
              )}
              {batch && media && (
                <>
                  <button className="btn" onClick={() => move(sel, -1)} disabled={sel === 0 || !!busy} aria-label="Move earlier">
                    ←
                  </button>
                  <button className="btn" onClick={() => move(sel, 1)} disabled={sel >= items.length - 1 || !!busy} aria-label="Move later">
                    →
                  </button>
                </>
              )}
              <button className="btn ghost" onClick={() => fileRef.current?.click()} disabled={!!busy}>
                {batch ? 'Start over' : 'Open another file'}
              </button>
              {busy ? (
                <span className="progress">
                  <span className="bar">
                    <span style={{ width: `${Math.round(busy.progress * 100)}%` }} />
                  </span>
                  {busy.label === 'Encoding' ? `${Math.round(busy.progress * 100)}%` : busy.label}
                  {video && (
                    <button className="link" onClick={() => jobRef.current?.cancel()}>
                      Cancel
                    </button>
                  )}
                </span>
              ) : (
                <span className="actions">
                  {batch && (
                    <button className="btn" onClick={() => media && exportOne(media as ImageItem)} disabled={!out}>
                      Download this one
                    </button>
                  )}
                  {canSave && (
                    <button className={`btn${saveFirst ? ' primary' : ''}`} onClick={() => saveToPhotos(makeCurrent)} disabled={!out}>
                      {ready ? 'Ready: tap to save' : batch ? `Save all ${images.length} to Photos` : 'Save to Photos'}
                    </button>
                  )}
                  <button
                    className={`btn${saveFirst ? '' : ' primary'}`}
                    onClick={video ? exportVideo : batch ? exportZip : () => media && exportOne(media as ImageItem)}
                    disabled={!out}
                  >
                    {video ? 'Download MP4' : batch ? `Download all ${images.length} (.zip)` : `Download ${imgFormat.toUpperCase()}`}
                  </button>
                </span>
              )}
            </div>
            {canSave && !busy && (
              <p className="muted small hint">
                {ready
                  ? 'Your files are ready. Tap the button again to open the share sheet.'
                  : `Save to Photos opens the share sheet. Choose ${video ? '“Save Video”' : batch ? '“Save Images”' : '“Save Image”'} to add ${batch ? 'them' : 'it'} to your photo library.`}
              </p>
            )}
            <p className="muted small">
              {batch && <>#{sel + 1} of {items.length} · </>}
              {media.file.name}: {media.w}×{media.h} ({ratioLabel(media.w, media.h)})
              {out && (
                <>
                  {' '}
                  → {out.w}×{out.h} ({ratioLabel(out.w, out.h)}){batch && ', same for every picture'}
                </>
              )}
            </p>
          </section>

          <section className="sidecol">
            {batch && (
              <div className="card">
                <h2>Batch</h2>
                <p className="muted small" style={{ marginTop: 0 }}>
                  All {items.length} pictures get the same aspect ratio, size and padding, so vertical and horizontal shots
                  sit together in one reel or carousel. Files are numbered in this order; use ← → to reorder.
                </p>
              </div>
            )}

            <div className="card">
              <h2>Aspect ratio</h2>
              <div className="harmonies">
                {PRESETS.map((p) => (
                  <button key={p.id} className={`harm${presetId === p.id ? ' on' : ''}`} onClick={() => setPresetId(p.id)}>
                    <span className="harm-name">{p.label}</span>
                    <span className="harm-dev">{p.detail}</span>
                  </button>
                ))}
                <div className={`harm${presetId === 'custom' ? ' on' : ''}`} onClick={() => setPresetId('custom')}>
                  <span className="harm-name">Custom</span>
                  <span className="ratio-in">
                    <input
                      type="number"
                      min={1}
                      value={custom.w}
                      aria-label="Ratio width"
                      onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })}
                      onFocus={() => setPresetId('custom')}
                    />
                    :
                    <input
                      type="number"
                      min={1}
                      value={custom.h}
                      aria-label="Ratio height"
                      onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })}
                      onFocus={() => setPresetId('custom')}
                    />
                  </span>
                </div>
              </div>
            </div>

            <div className="card">
              <h2>Output size</h2>
              <div className="seg">
                <button className={sizeMode === 'instagram' ? 'on' : ''} onClick={() => setSizeMode('instagram')}>
                  Instagram (1080 px)
                </button>
                <button className={sizeMode === 'source' ? 'on' : ''} onClick={() => setSizeMode('source')}>
                  Full resolution
                </button>
              </div>
              <p className="muted small">
                {sizeMode === 'instagram'
                  ? 'Short side is 1080 px, the size Instagram recommends; it would downscale anything larger.'
                  : batch
                    ? 'Sized for the picture that needs the biggest canvas, so every picture keeps as much detail as possible (capped at 3840 px).'
                    : 'Keeps every source pixel; the canvas grows to fit (capped at 3840 px).'}
              </p>
            </div>

            <div className="card">
              <h2>Padding</h2>
              <div className="seg">
                <button className={bgKind === 'color' ? 'on' : ''} onClick={() => setBgKind('color')}>
                  Solid color
                </button>
                <button className={bgKind === 'blur' ? 'on' : ''} onClick={() => setBgKind('blur')}>
                  Blurred fill
                </button>
              </div>
              {bgKind === 'color' ? (
                <div className="swatches">
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      className={`swatch${color === c ? ' on' : ''}`}
                      style={{ background: c }}
                      onClick={() => setColor(c)}
                      aria-label={`Padding color ${c}`}
                    />
                  ))}
                  <label className="swatch picker" title="Pick any color">
                    <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom padding color" />
                  </label>
                  <span className="muted small mono">{color}</span>
                </div>
              ) : (
                <Slider label="Darken" value={dim} min={0} max={0.7} step={0.01} onChange={setDim} fmt={(v) => `${Math.round(v * 100)}%`} />
              )}
              <Slider label="Extra margin" value={margin} min={0} max={20} step={0.5} onChange={setMargin} fmt={(v) => `${v}%`} />
            </div>

            {!video ? (
              <div className="card">
                <h2>Format</h2>
                <div className="seg">
                  <button className={imgFormat === 'png' ? 'on' : ''} onClick={() => setImgFormat('png')}>
                    PNG (lossless)
                  </button>
                  <button className={imgFormat === 'jpeg' ? 'on' : ''} onClick={() => setImgFormat('jpeg')}>
                    JPEG
                  </button>
                </div>
              </div>
            ) : (
              <div className="card">
                <h2>Video</h2>
                <p className="muted small" style={{ marginTop: 0 }}>
                  Exports an MP4 (H.264 where your browser supports it) at the original frame rate, keeping the audio. The
                  video is re-encoded on your device, so long clips take a while. Keep this tab open until it finishes.
                </p>
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

/** Small live preview of one picture in the batch, drawn with the current settings. */
function Thumb(props: {
  item: ImageItem;
  index: number;
  out: Size | null;
  bg: Background;
  margin: number;
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { item, out, bg, margin } = props;
  useEffect(() => {
    const c = ref.current;
    if (!c || !out) return;
    const h = 160;
    const w = Math.round((h * out.w) / out.h);
    c.width = w;
    c.height = h;
    renderFrame(c.getContext('2d')!, w, h, item.w, item.h, (cx, x, y, ww, hh) => cx.drawImage(item.el, x, y, ww, hh), bg, margin);
  }, [item, out, bg, margin]);
  return (
    <div className={`thumb${props.selected ? ' on' : ''}`} role="listitem">
      <button className="thumb-pick" onClick={props.onSelect} aria-label={`Show picture ${props.index + 1}, ${item.file.name}`}>
        <canvas ref={ref} />
        <span className="thumb-num">{props.index + 1}</span>
      </button>
      <button className="thumb-x" onClick={props.onRemove} aria-label={`Remove picture ${props.index + 1}`}>
        ×
      </button>
    </div>
  );
}

function Slider(props: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string }) {
  return (
    <label className="slider">
      <span className="slider-row">
        <span>{props.label}</span>
        <span className="val">{props.fmt(props.value)}</span>
      </span>
      <input type="range" min={props.min} max={props.max} step={props.step} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
    </label>
  );
}
