/** Settings panels shared by the Resize & pad and Reel cover tools. */
import { PRESETS, type SizeMode } from '../resize/layout';

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt: (v: number) => string;
}) {
  return (
    <label className="slider">
      <span className="slider-row">
        <span>{props.label}</span>
        <span className="val">{props.fmt(props.value)}</span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function Seg<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} role="radio" aria-checked={props.value === o.value} className={props.value === o.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Swatches(props: { value: string; options: string[]; onChange: (c: string) => void; label: string }) {
  return (
    <div className="swatches">
      {props.options.map((c) => (
        <button
          key={c}
          className={`swatch${props.value === c ? ' on' : ''}`}
          style={{ background: c }}
          onClick={() => props.onChange(c)}
          aria-label={`${props.label} ${c}`}
        />
      ))}
      <label className="swatch picker" title="Pick any color">
        <input type="color" value={props.value} onChange={(e) => props.onChange(e.target.value)} aria-label={`Custom ${props.label.toLowerCase()}`} />
      </label>
      <span className="muted small mono">{props.value}</span>
    </div>
  );
}

export function RatioCard(props: {
  presetId: string;
  setPresetId: (id: string) => void;
  custom: { w: number; h: number };
  setCustom: (r: { w: number; h: number }) => void;
}) {
  const { presetId, setPresetId, custom, setCustom } = props;
  return (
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
  );
}

export function SizeCard(props: { sizeMode: SizeMode; setSizeMode: (m: SizeMode) => void; sourceNote?: string }) {
  return (
    <div className="card">
      <h2>Output size</h2>
      <Seg
        value={props.sizeMode}
        onChange={props.setSizeMode}
        label="Output size"
        options={[
          { value: 'instagram', label: 'Instagram (1080 px)' },
          { value: 'source', label: 'Full resolution' },
        ]}
      />
      <p className="muted small">
        {props.sizeMode === 'instagram'
          ? 'Short side is 1080 px, the size Instagram recommends; it would downscale anything larger.'
          : (props.sourceNote ?? 'Keeps every source pixel; the canvas grows to fit (capped at 3840 px).')}
      </p>
    </div>
  );
}

export const PAD_SWATCHES = ['#000000', '#ffffff', '#1b1b1c', '#f4efe6'];

export function PaddingCard(props: {
  bgKind: 'color' | 'blur';
  setBgKind: (k: 'color' | 'blur') => void;
  color: string;
  setColor: (c: string) => void;
  dim: number;
  setDim: (d: number) => void;
  blur: number;
  setBlur: (b: number) => void;
  margin: number;
  setMargin: (m: number) => void;
}) {
  return (
    <div className="card">
      <h2>Padding</h2>
      <Seg
        value={props.bgKind}
        onChange={props.setBgKind}
        label="Padding style"
        options={[
          { value: 'color', label: 'Solid color' },
          { value: 'blur', label: 'Zoomed image' },
        ]}
      />
      {props.bgKind === 'color' ? (
        <Swatches value={props.color} options={PAD_SWATCHES} onChange={props.setColor} label="Padding color" />
      ) : (
        <>
          <Slider
            label="Blur"
            value={props.blur}
            min={0}
            max={1}
            step={0.01}
            onChange={props.setBlur}
            fmt={(v) => (v <= 0.005 ? 'sharp' : `${Math.round(v * 100)}%`)}
          />
          <Slider label="Darken" value={props.dim} min={0} max={0.7} step={0.01} onChange={props.setDim} fmt={(v) => `${Math.round(v * 100)}%`} />
        </>
      )}
      <Slider label="Extra margin" value={props.margin} min={0} max={20} step={0.5} onChange={props.setMargin} fmt={(v) => `${v}%`} />
    </div>
  );
}

export function FormatCard(props: { value: 'png' | 'jpeg'; onChange: (f: 'png' | 'jpeg') => void }) {
  return (
    <div className="card">
      <h2>Format</h2>
      <Seg
        value={props.value}
        onChange={props.onChange}
        label="File format"
        options={[
          { value: 'png', label: 'PNG (lossless)' },
          { value: 'jpeg', label: 'JPEG' },
        ]}
      />
    </div>
  );
}
