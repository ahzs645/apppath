// A picture of a running phone, made in the page itself. The instant preview
// is one canvas, so its picture is exact. For the other apps the page is
// copied into an SVG image with its styles, and its canvases as pictures.
const quality = 0.72;
const xhtml = 'http://www.w3.org/1999/xhtml';

const dataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
const kept = new Map();
// Fonts and icons are the same on every screen.
function inline(url, base = location.href, limit = 3e6) {
  if (!kept.has(url))
    kept.set(
      url,
      fetch(new URL(url, base), { signal: AbortSignal.timeout(6000) })
        .then((response) => (response.ok ? response.blob() : undefined))
        .then((blob) => (blob && blob.size < limit ? dataUrl(blob) : 'data:,'))
        .catch(() => 'data:,'),
    );
  return kept.get(url);
}
const outside = /url\((?!['"]?(?:data:|#))(['"]?)(.*?)\1\)/g;
async function replaceUrls(css, base) {
  const values = await Promise.all(
    [...css.matchAll(outside)].map(([, , url]) => inline(new URL(url, base).href)),
  );
  let i = 0;
  return css.replace(outside, () => `url("${values[i++]}")`);
}
// Rules set by a script are only in the style sheet's own list.
async function readStyles(root, base) {
  const sheets = [...root.styleSheets, ...(root.adoptedStyleSheets || [])];
  const parts = await Promise.all(
    sheets.map((sheet) => {
      try {
        const text = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
        return replaceUrls(text, sheet.href || base);
      } catch {
        return '';
      }
    }),
  );
  // The root of the copy is the image, and a canvas in it is a picture.
  return parts
    .join('\n')
    .replaceAll(':root', 'html')
    .replace(/(?<![\w.#-])(canvas|iframe|video)(?![\w-])/g, '[data-was=$1]');
}

async function copy(node, view, out) {
  if (node.nodeType === 3) return out.createTextNode(node.data);
  if (node.nodeType !== 1 || /^(?:script|noscript|link|template|style)$/i.test(node.localName)) return;
  const style = view.getComputedStyle(node);
  // A volume bar or an earlier screenshot is not on the next one.
  if (style.display === 'none' || node.dataset?.hud !== undefined) return;
  const name = node.localName;
  const drawn = ['canvas', 'iframe', 'video'].includes(name);
  const el = out.createElementNS(node.namespaceURI, drawn ? 'img' : name);
  for (const { name: key, value } of node.attributes)
    if (!/^(?:on|src|srcset|sandbox|href$)/.test(key) && /^[\w:.-]+$/.test(key)) el.setAttribute(key, value);
  if (node.namespaceURI !== xhtml && node.hasAttribute('href'))
    el.setAttribute(
      'href',
      name === 'image' ? await inline(node.href.baseVal, view.location.href) : node.getAttribute('href'),
    );
  if (drawn) {
    el.setAttribute('data-was', name);
    let source = 'data:,';
    try {
      if (name === 'canvas') source = node.toDataURL('image/webp', 0.9);
      else if (name === 'iframe' && node.contentDocument?.body) source = await toSvg(node.contentWindow);
    } catch {
      // A canvas can hold another site's picture. It stays empty.
    }
    el.setAttribute('src', source);
    const { width, height } = style;
    el.style.width = width;
    el.style.height = height;
    return el;
  }
  if (name === 'img' && (node.currentSrc || node.src))
    el.setAttribute('src', await inline(node.currentSrc || node.src));
  if (name === 'input') el.setAttribute('value', node.type === 'password' ? '' : node.value);
  if (name === 'dialog' && node.matches(':modal')) el.style.position = 'fixed';
  const inside = node.shadowRoot || node;
  if (node.shadowRoot) {
    const sheet = out.createElementNS(xhtml, 'style');
    sheet.textContent = await readStyles(node.shadowRoot, view.location.href);
    el.append(sheet);
  }
  const text = name === 'textarea' ? [out.createTextNode(node.value)] : undefined;
  const children = text || (await Promise.all([...inside.childNodes].map((child) => copy(child, view, out))));
  el.append(...children.filter(Boolean));
  // A copy starts at the top, so move what it holds instead.
  if (node.scrollTop || node.scrollLeft)
    for (const child of el.children) child.style.translate = `${-node.scrollLeft}px ${-node.scrollTop}px`;
  return el;
}
async function toSvg(view) {
  const { document: doc, innerWidth: width, innerHeight: height } = view;
  const out = document.implementation.createDocument(xhtml, 'html');
  const html = out.documentElement;
  for (const { name, value } of doc.documentElement.attributes) html.setAttribute(name, value);
  const style = out.createElementNS(xhtml, 'style');
  style.textContent =
    (await readStyles(doc, view.location.href)) +
    '\n*{animation:none!important;transition:none!important;scrollbar-width:none!important}';
  const head = out.createElementNS(xhtml, 'head');
  head.append(style);
  html.append(head, await copy(doc.body, view, out));
  html.style.cssText += `;display:block;width:${width}px;height:${height}px;overflow:hidden;background:${view.getComputedStyle(doc.documentElement).backgroundColor}`;
  const text = new XMLSerializer().serializeToString(html);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${text}</foreignObject></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// What is on the phone, as a canvas. A larger `scale` keeps small text sharp.
export async function drawScreen(frame, scale = 1) {
  const view = frame.contentWindow;
  const { innerWidth: width, innerHeight: height } = view;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: Math.round(width * scale), height: Math.round(height * scale) });
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  if (view.appPathInstant) {
    const drawn = view.document.querySelector('canvas');
    context.drawImage(drawn, 0, 0, width, height);
  } else {
    const picture = new Image();
    picture.src = await toSvg(view);
    await picture.decode();
    // Fonts inside the image can come one drawing later.
    context.drawImage(picture, 0, 0, width, height);
    await new Promise((resolve) => setTimeout(resolve, 60));
    context.clearRect(0, 0, width, height);
    context.drawImage(picture, 0, 0, width, height);
  }
  return canvas;
}
export async function takePicture(frame) {
  const canvas = await drawScreen(frame);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('No picture'))), 'image/webp', quality),
  );
}
