import { applyPalette, GIFEncoder, quantize } from "gifenc";

const KEEP_LAST_PICTURE = 1;

/**
 * Builds a GIF frame by frame. Each frame stores only the pixels that changed, and gets its own
 * colours. The camera holds still for most of a replay, so this saves most of the file.
 */
export class Gif {
  private readonly encoder = GIFEncoder();
  private previous: Uint32Array | null = null;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  /** `rgba` is opaque and stays untouched. `delay` is in milliseconds. */
  add(rgba: Uint8ClampedArray, delay: number): void {
    const pixels = new Uint32Array(rgba.slice().buffer);
    const changed: number[] = [];
    for (let i = 0; i < pixels.length; i++) {
      if (!this.previous || pixels[i] !== this.previous[i]) changed.push(i);
    }
    this.previous = pixels;

    let palette: number[][] = [];
    let colours = new Uint8Array();
    if (changed.length) {
      const fresh = new Uint8Array(Uint32Array.from(changed, (i) => pixels[i]).buffer);
      palette = quantize(fresh, 255);
      colours = new Uint8Array(applyPalette(fresh, palette));
    }
    const transparentIndex = palette.length;
    const index = new Uint8Array(pixels.length).fill(transparentIndex);
    changed.forEach((at, i) => (index[at] = colours[i]));
    this.encoder.writeFrame(index, this.width, this.height, {
      palette: [...palette, [0, 0, 0]],
      delay,
      transparent: true,
      transparentIndex,
      dispose: KEEP_LAST_PICTURE,
    });
  }

  finish(): Blob {
    this.encoder.finish();
    return new Blob([this.encoder.bytes()], { type: "image/gif" });
  }
}
