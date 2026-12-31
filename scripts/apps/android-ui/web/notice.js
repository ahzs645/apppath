// A notification as Android shows it over an app. The Send tab sends it.
let shown, timer;
const make = (name, textContent = '') => Object.assign(document.createElement(name), { textContent });

export function notify({ title = '', body = '', link = '', seconds = 6, open }) {
  clearTimeout(timer);
  shown?.remove();
  const notice = make('button');
  shown = notice;
  notice.type = 'button';
  notice.className = 'notice';
  const icon = make('i', 'T');
  icon.setAttribute('aria-hidden', 'true');
  const about = make('small', 'TCGer · now');
  notice.append(icon, about, make('b', title || 'TCGer'), make('p', body));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const away = calm ? { opacity: 0 } : { translate: '0 -140%' };
  const rest = calm ? { opacity: 1 } : { translate: '0 0' };
  const close = () => {
    clearTimeout(timer);
    notice.animate([rest, away], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then(
      () => notice.remove(),
      () => {},
    );
  };
  let from;
  notice.onpointerdown = ({ clientY }) => (from = clientY);
  notice.onpointermove = ({ clientY }) => {
    if (from === undefined || from - clientY < 14) return;
    from = undefined;
    close();
  };
  notice.onclick = () => {
    close();
    if (link) open?.(link);
  };
  document.body.append(notice);
  notice.animate([away, rest], { duration: calm ? 200 : 350, easing: 'cubic-bezier(.05,.7,.1,1)' });
  timer = setTimeout(close, seconds * 1000);
}
