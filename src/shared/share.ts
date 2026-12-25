/** Helpers for saving results to the photo library via the share sheet (iOS can't save downloads to Photos). */

export function canShareType(name: string, type: string): boolean {
  try {
    return typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], name, { type })] });
  } catch {
    return false;
  }
}

export const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
