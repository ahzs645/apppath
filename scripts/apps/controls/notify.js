// A notification as iOS 26 shows it over an app. The Device panel sends it.
import { profiles, springCurve } from './motion.js';

const css = `
.ap-notice{position:fixed;z-index:2137482900;top:calc(var(--ap-top,0px)*.2 + 8px);left:10px;right:calc(var(--ap-right,0px) + 10px);max-width:420px;margin-inline:auto;display:grid;grid-template-columns:38px 1fr auto;gap:1px 11px;align-items:start;padding:13px 15px;border-radius:26px;border:0;text-align:start;color:var(--ap-foreground);font:400 15px/19px var(--app-font,system-ui);touch-action:none;cursor:pointer}
html[data-rail] .ap-notice{top:12px}
/* Where the phone draws the island, its text must not lie under it. */
html:is([data-device=phone],[data-device=tcger]):is([data-cutout=island],[data-cutout=notch]) .ap-notice{top:calc(var(--ap-top,0px) - 4px)}
.ap-notice img,.ap-notice i{grid-row:1/3;width:38px;height:38px;border-radius:9px;align-self:center;display:grid;place-items:center;background:var(--ap-tint);color:#fff;font:700 19px/1 var(--app-font,system-ui)}
.ap-notice i svg{width:100%;height:100%;border-radius:inherit}
.ap-notice b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ap-notice time{font-size:13px;opacity:.55}
.ap-notice p{grid-column:2/4;margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;overflow-wrap:anywhere}
`;
let shown, timer;

export function notify({ title = '', body = '', link = '', pressed, icon, seconds = 6 }) {
  shown?.remove();
  clearTimeout(timer);
  if (!document.getElementById('ap-notice-style')) {
    const style = document.createElement('style');
    style.id = 'ap-notice-style';
    style.textContent = css;
    document.head.append(style);
  }
  const notice = (shown = document.createElement('button'));
  notice.type = 'button';
  notice.className = 'ap-notice';
  notice.dataset.iosMaterial = 'regular';
  const make = (tag, text) =>
    notice.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
  const app = document.documentElement.dataset.device === 'tcger' ? 'TCGer' : 'PGMaps Field';
  const face = make('i', icon ? '' : app[0]);
  // Drawn by the phone itself, never by an app.
  if (icon) face.replaceChildren(icon);
  make('b', title || app);
  make('time', 'now');
  make('p', body);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easing = CSS.supports('animation-timing-function', 'linear(0,1)')
    ? springCurve(profiles.panel)
    : 'ease-out';
  const away = reduced ? { opacity: 0 } : { translate: '0 -160%' };
  const move = (direction) =>
    notice.animate([away, reduced ? { opacity: 1 } : { translate: '0 0' }], {
      duration: reduced ? 200 : profiles.panel.duration,
      easing: direction === 'normal' ? easing : 'ease-in',
      direction,
      fill: 'both',
    });
  function close() {
    clearTimeout(timer);
    if (shown !== notice) return notice.remove();
    shown = undefined;
    const leaving = move('reverse');
    leaving.playbackRate = 2;
    leaving.finished.then(() => notice.remove());
  }
  let from;
  notice.onpointerdown = (event) => (from = event.clientY);
  notice.onpointermove = (event) => {
    if (from !== undefined && from - event.clientY > 14) {
      from = undefined;
      close();
    }
  };
  notice.onclick = () => {
    if (from === undefined && shown !== notice) return;
    close();
    if (link) openLink(link);
    pressed?.();
  };
  document.body.append(notice);
  move('normal');
  timer = setTimeout(close, seconds * 1000);
}

export function openLink(link) {
  window.dispatchEvent(new CustomEvent('apppath-link', { detail: String(link) }));
}
