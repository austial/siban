// happy-dom has no 2D canvas. Textures are drawn on canvases, so give every canvas a
// context that accepts all drawing calls (geometry is what these tests check, not pixels).
const noop = () => {};
const ctx = new Proxy({}, {
  get: (_t, k) => (k === 'measureText' ? () => ({ width: 10, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
    : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop })
    : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) })
    : k === 'getTransform' ? () => ({ a: 1, d: 1, e: 0, f: 0 })
    : noop),
  set: () => true,
});
HTMLCanvasElement.prototype.getContext = function () { return ctx; } as never;
