declare module 'gifenc' {
  type Color = number[]
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, max: number, o?: { format?: 'rgb565' | 'rgb444' | 'rgba4444' }): Color[]
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Color[], format?: 'rgb565' | 'rgb444' | 'rgba4444'): Uint8Array
  export function GIFEncoder(): { writeFrame(px: Uint8Array, w: number, h: number, o: { palette?: Color[]; delay?: number; repeat?: number; transparent?: boolean; transparentIndex?: number; dispose?: number }): void; finish(): void; bytes(): Uint8Array }
}
