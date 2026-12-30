// The displacement field encodes the surface's slope in red and green.
// Use it again for reflections so a capsule's curved ends catch different
// light from its flat sides. All operations stay inside the cached filter.
export function appendGlassOptics(filter, svg, { width, height, radius, kind, surface, dark }) {
  if (kind === 'sheet' || surface === 'floor' || height > 96 || width > 600 || radius < 8) return;

  // A raised selector is the only surface sharp enough to see dispersion.
  // Bend one colour channel a fraction further at the shoulder. The two
  // samples coincide away from the bend and leave uniform colours intact.
  if (kind === 'lens') {
    const blur = filter.querySelector('[result="smooth"]');
    const split = [
      svg('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'field',
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        scale: 33,
        result: 'outer',
      }),
      svg('feColorMatrix', {
        in: 'outer',
        result: 'red',
        values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
      }),
      svg('feColorMatrix', {
        in: 'bent',
        result: 'cyan',
        values: '0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0',
      }),
      svg('feBlend', { in: 'red', in2: 'cyan', mode: 'screen', result: 'split' }),
    ];
    for (const node of split) filter.insertBefore(node, blur);
    blur.setAttribute('in', 'split');
  }

  // Neutral slope lives at byte 128. Project onto an almost vertical
  // lighting axis, then soften the two glints around a transparent centre.
  // The existing body supplies the live backdrop and its luminance tint.
  const gain = Math.min(3, Math.max(1, (kind === 'lens' ? 31 : 40) / radius));
  const amount = (dark ? 0.14 : 0.34) * (kind === 'bar' ? 0.65 : 1);
  const opacity = [1, 0.87, 0.46, 0.12, 0, 0, 0, 0.08, 0.34, 0.74, 0.9].map((v) => v * amount);
  const reflection = svg('feComponentTransfer', { in: 'slope', result: 'reflection' });
  reflection.append(svg('feFuncA', { type: 'table', tableValues: opacity.join(' ') }));
  filter.lastElementChild.setAttribute('result', 'glass');
  filter.append(
    svg('feColorMatrix', {
      in: 'field',
      result: 'slope',
      values:
        '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ' +
        [gain * 0.09, gain * 0.91, 0, 0, 0.5 - (gain * 128) / 255].join(' '),
    }),
    reflection,
    svg('feComposite', { in: 'reflection', in2: 'glass', operator: 'over' }),
  );
}
