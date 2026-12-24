/** A unity scale uses the WebView's native pixel ratio. */
export function simulatedPixelRatio(ratio: number): number | null {
  return Number.isFinite(ratio) && ratio > 0 && Math.abs(ratio - 1) >= 0.001
    ? ratio
    : null;
}
