// The embedded SwiftUI writer emits a complete tree with IDs 1..N on each tick.
// OpenPeach's shared applier expects incremental mutations and rejects duplicate IDs.
// Retire the previous tree only for a new full-root record in this embedded target.
export function acceptEmbeddedFrames(applier) {
  const apply = applier.applyBytes.bind(applier);
  applier.applyBytes = (bytes) => {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (
      bytes.length >= 40 &&
      v.getUint32(0, true) === 0x4d43504f &&
      v.getUint16(4, true) === 1 &&
      v.getUint32(8, true) === 24 &&
      v.getUint32(12, true) === bytes.length &&
      v.getUint16(24, true) === 1 &&
      v.getUint32(32, true) === 1 &&
      v.getUint32(36, true) === 5 &&
      applier.has(1)
    ) {
      for (let id = applier.layerCount; id > 0; id--) applier.applyOp({ op: 'destroy', id });
    }
    return apply(bytes);
  };
}
