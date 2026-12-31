// What Compose says is on the screen, in the places of this page.
export function look(app, left) {
  const { layers, parts } = JSON.parse(app.inspect(devicePixelRatio));
  const move = ([x, y, width, height]) => [x + left, y, width, height];
  // A dialog covers what is behind it.
  const front = layers.slice(
    Math.max(
      0,
      layers.findLastIndex(({ dialog }) => dialog),
    ),
  );
  return {
    texts: front.flatMap(({ texts }) => texts.map((text) => ({ ...text, box: move(text.box) }))),
    touches: front.flatMap(({ touches }) =>
      touches.map((touch) => ({ ...touch, box: move(touch.box), touch: move(touch.touch) })),
    ),
    parts: parts.map(([name, file, ...box]) => ({ name, file, box: move(box) })),
  };
}
