// A leading clip gives us a small transparent source for a shadow, e.g.
// the area of a single binder thumbnail. Leave the destination unclipped
// to keep the original kernel, offset, alpha and edge falloff.
export function clippedSource(ops, index, matrix, width, height) {
  const first = ops[index+1], clip = ops[index+2];
  if (first?.op !== 'save' || clip?.op !== 'clip' || clip.inverse ||
      !Array.isArray(clip.path?.rect) || matrix.b || matrix.c) return false;
  let depth = 1;
  for (let j=index+3; j<ops.length; j++) {
    const kind = ops[j]?.op;
    if (kind === 'save' || kind === 'layer') depth++;
    if (kind === 'restore' || kind === 'endLayer') depth--;
    if (depth) continue;
    if (kind !== 'restore' || ops[j+1]?.op !== 'endLayer') return false;
    const [x,y,w,h] = clip.path.rect;
    if (![x,y,w,h,matrix.a,matrix.d,matrix.e,matrix.f].every(Number.isFinite)) return false;
    const l = x*matrix.a + matrix.e, t = y*matrix.d + matrix.f;
    const r = l+w*matrix.a, b = t+h*matrix.d;
    // Two device pixels of empty margin for antialiasing at a curved edge.
    const left = Math.max(0,Math.floor(Math.min(l,r))-2);
    const top = Math.max(0,Math.floor(Math.min(t,b))-2);
    const right = Math.min(width,Math.ceil(Math.max(l,r))+2);
    const bottom = Math.min(height,Math.ceil(Math.max(t,b))+2);
    return right>left && bottom>top ? [left,top,right-left,bottom-top] : null;
  }
  return false;
}
