/** Fonts for cover titles: a curated Google Fonts list, the system font, and fonts you upload. */

export type FontDef = {
  family: string;
  label: string;
  weights: number[];
  kind: 'sans' | 'serif' | 'display' | 'script' | 'system' | 'custom';
};

export const FONTS: FontDef[] = [
  { family: 'Inter', label: 'Inter', weights: [400, 700, 900], kind: 'sans' },
  { family: 'Montserrat', label: 'Montserrat', weights: [400, 700, 900], kind: 'sans' },
  { family: 'Space Grotesk', label: 'Space Grotesk', weights: [400, 700], kind: 'sans' },
  { family: 'Bebas Neue', label: 'Bebas Neue', weights: [400], kind: 'display' },
  { family: 'Anton', label: 'Anton', weights: [400], kind: 'display' },
  { family: 'Oswald', label: 'Oswald', weights: [400, 700], kind: 'display' },
  { family: 'Archivo Black', label: 'Archivo Black', weights: [400], kind: 'display' },
  { family: 'Playfair Display', label: 'Playfair Display', weights: [400, 700, 900], kind: 'serif' },
  { family: 'DM Serif Display', label: 'DM Serif Display', weights: [400], kind: 'serif' },
  { family: 'Lora', label: 'Lora', weights: [400, 700], kind: 'serif' },
  { family: 'Pacifico', label: 'Pacifico', weights: [400], kind: 'script' },
  { family: 'Caveat', label: 'Caveat', weights: [400, 700], kind: 'script' },
  { family: 'Permanent Marker', label: 'Permanent Marker', weights: [400], kind: 'script' },
  { family: 'system-ui', label: 'System', weights: [400, 700], kind: 'system' },
];

export const WEIGHT_LABEL: Record<number, string> = { 400: 'Regular', 700: 'Bold', 900: 'Black' };

/** CSS font-family value, with a generic fallback. */
export const cssFamily = (f: FontDef) => (f.kind === 'system' ? 'system-ui, -apple-system, sans-serif' : `"${f.family}", sans-serif`);

export const fontString = (f: FontDef, weight: number, px: number) => `${weight} ${px}px ${cssFamily(f)}`;

let linked = false;
/** Add one stylesheet link for all Google fonts, so the font picker can preview them. */
export function linkGoogleFonts() {
  if (linked || typeof document === 'undefined') return;
  linked = true;
  const families = FONTS.filter((f) => f.kind !== 'system')
    .map((f) => {
      const name = f.family.replace(/ /g, '+');
      return f.weights.length > 1 || f.weights[0] !== 400 ? `family=${name}:wght@${f.weights.join(';')}` : `family=${name}`;
    })
    .join('&');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
  document.head.appendChild(link);
}

/** Wait (briefly) for a font face to be ready for canvas drawing. Falls back silently if it can't load. */
export async function ensureFont(f: FontDef, weight: number): Promise<void> {
  if (f.kind === 'system' || typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.race([document.fonts.load(fontString(f, weight, 48), 'AaBb'), new Promise((r) => setTimeout(r, 5000))]);
  } catch {
    /* fall back to the generic family */
  }
}

/** Register a font file (TTF, OTF, WOFF, WOFF2) the user uploaded. */
export async function loadCustomFont(file: File): Promise<FontDef> {
  const label = file.name.replace(/\.[^.]+$/, '');
  const family = `Custom ${label}`;
  const face = new FontFace(family, await file.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  return { family, label, weights: [400], kind: 'custom' };
}
