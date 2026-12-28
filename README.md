# Color Grading Helper

Two browser tools for preparing images. Everything runs locally in the browser, so nothing is uploaded.

- **Hue harmony** (`#harmony`): maps a photo's hues onto a color wheel, fits a color harmony and shows where to push each hue.
- **Resize & pad** (`#resize`): changes the aspect ratio of an image or video by adding padding, so Instagram doesn't crop it.
- **Reel cover** (`#cover`): pads a photo to 9:16 the same way, then adds a title on top.

## Resize & pad

- **Ratios:** Reels/Stories 9:16 (1080×1920), feed portrait 4:5, square, landscape 16:9, or a custom W:H.
- **Size:** "Instagram" makes the short side 1080 px. "Full resolution" keeps every source pixel and grows the canvas around it (capped at 3840 px).
- **Padding:** a zoomed-in copy of the content (the default), with a **Blur** slider from sharp to very soft and a **Darken** slider; or a solid color (presets or a picker). An extra margin slider adds space on all sides. The Reel cover tab uses the same options.
- **Batches:** pick several pictures (or add more with **+ Add**) and they all get the same ratio, pixel size and padding, so vertical and horizontal shots sit together in one reel or carousel. Reorder with ← →; files are numbered in that order. Download them all as a .zip, or save them straight to Photos (below).
- **Images** export as PNG or JPEG. **Videos** are re-encoded on your device with WebCodecs (via [mediabunny](https://mediabunny.dev)) to MP4, H.264 where the browser supports it, keeping the frame rate and audio. Phone videos with rotation metadata come out upright. Needs a recent Chrome, Edge, Safari or Firefox.

- **Save to Photos:** on phones, browsers can only put downloads in Files, so there is a **Save to Photos** button for images, batches and videos. It opens the share sheet, where you choose "Save Image" or "Save Video". If preparing the file takes too long for the browser to allow the share sheet, the button changes to "Ready: tap to save" and a second tap opens it.

A 20:15 (4:3) drawing in a 9:16 reel is scaled to 1080×810 and centred, with 555 px of padding above and below.

## Reel cover

- The photo is padded exactly like Resize & pad (same ratio, size and padding options; 1080×1920 by default).
- **Title:** multi-line text that wraps automatically. Pick from 13 Google Fonts or the system font, or upload your own (TTF, OTF, WOFF, WOFF2). Set weight, size, line spacing, max width, alignment, ALL CAPS and color.
- **Make it readable:** a semi-transparent box (color, opacity, corner radius, optional full-width band), a blurred and tinted patch behind the text, a soft shadow, or nothing.
- **Position:** drag the title on the preview, or use Upper / Middle / Lower. A dashed frame shows the middle 3:4 that Instagram's profile grid displays, so the title can stay inside it. The frame isn't exported.
- Download as PNG or JPEG, or **Save to Photos** on phones.

## Hue harmony

1. **Hue clustering.** Each pixel's hue (HSV) goes into a 1° histogram. Near-neutral pixels (low saturation or brightness) are skipped, since their hue is unreliable; both cutoffs are adjustable. Hues are clustered with a weighted k-means that works on the circle, so 359° and 1° count as neighbours.
   - **Auto:** picks the *fewest* clusters (1 to 8) whose RMS hue spread is within the tolerance (default ±15°).
   - **Fixed:** choose 1 to 8 clusters yourself.
   - **Sampled:** click the photo to sample the colors you want to highlight. Those hues become the cluster centers, and the harmony is fitted to them only.
2. **Harmonies:** complementary, analogous, triadic, split complementary and tetradic (rectangle). Each one is auto-rotated to minimise the weighted squared distance from your hues to its nearest target hue. The list shows how far off each harmony is and marks the best fit. Drag the wheel to rotate the harmony by hand.
3. **Where to push:** each cluster is matched to its nearest harmony hue, and the app lists the signed shift (e.g. `+11°`).
4. **Live preview and export:** hue shifts are blended smoothly between clusters and applied to the photo (saturation and brightness are unchanged). Set the push strength, limit which hues are affected, hold the button to compare with the original, and download a full-resolution JPEG.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # unit tests for the color/cluster/harmony math
npm run build   # production build in dist/
```

## Deploy to Vercel (free)

1. Go to <https://vercel.com/new> and sign in with GitHub.
2. Import the `color-grading-helper` repository. Vercel detects Vite automatically (build `npm run build`, output `dist`).
3. Click **Deploy**. Each push to the production branch redeploys, and other branches get preview URLs.

Netlify, Cloudflare Pages and GitHub Pages also work, since the output is a plain static site.
