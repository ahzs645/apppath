// The parts that the phone's own apps are made of. Switches, segments, sliders and the
// page that slides are the ones PGMaps uses, so what gets better there is better here.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackAction, PageStack, PushedPage } from '../controls/navigation.jsx';
import { Toggle } from '../controls/form.jsx';
import { Symbol } from './icons.jsx';

const places = new Map();
/** A page: a title that shrinks into the bar as the list scrolls under it. */
export function Page({ title, large, children, end, foot, className = '' }) {
  const back = React.useContext(BackAction);
  const [scrolled, setScrolled] = useState(false);
  const list = useRef(null);
  // The page below is made again when you come back, and stays where it was.
  useLayoutEffect(() => {
    list.current.scrollTop = places.get(title) || 0;
    if (!back) return;
    return () => places.delete(title);
  }, []);
  const scroll = ({ target }) => {
    if (target !== list.current) return;
    places.set(title, target.scrollTop);
    setScrolled(target.scrollTop > 34);
  };
  return (
    <div className={'ph-page ' + className} data-scrolled={scrolled || !large}>
      <header className="ph-bar">
        {back ? (
          <button
            type="button"
            className="ph-round"
            data-bar-item="back"
            aria-label="Back"
            data-ios-material="regular"
            onClick={back}
          >
            <Symbol name="back" size={24} />
          </button>
        ) : (
          <span />
        )}
        <b aria-hidden={!!large && !scrolled}>{title}</b>
        <span className="ph-bar-end">{end}</span>
      </header>
      <div className="ph-scroll" ref={list} data-ios-list onScroll={scroll}>
        {large && <h1>{title}</h1>}
        {children}
      </div>
      {foot}
    </div>
  );
}

/** Pages on top of each other. `pages` is the way to the one on top. */
export function Stack({ pages, back, render }) {
  const draw = (at) => {
    const key = JSON.stringify(pages[at] ?? 'root');
    if (at < 0) return render();
    return (
      <PushedPage key={key} onBack={back} underneath={at ? <>{render(pages[at - 1])}</> : render()}>
        {render(pages[at])}
      </PushedPage>
    );
  };
  return <PageStack depth={pages.length}>{draw(pages.length - 1)}</PageStack>;
}

export const Group = ({ title, note, children }) => (
  <section className="ph-group">
    {title && <h2>{title}</h2>}
    <div>{children}</div>
    {note && <p>{note}</p>}
  </section>
);
export function Row({
  icon,
  colour,
  title,
  detail,
  value,
  onPress,
  checked,
  more = !!onPress && checked === undefined,
  end,
  danger,
  label,
}) {
  const inside = (
    <>
      {icon && (
        <i style={{ background: colour }}>
          {typeof icon === 'string' ? <Symbol name={icon} size={20} /> : icon}
        </i>
      )}
      <span className="ph-words">
        {title}
        {detail && <small>{detail}</small>}
      </span>
      {value !== undefined && <span className="ph-value">{value}</span>}
      {end}
      {checked && <Symbol name="done" size={20} width={2.6} />}
      {more && <Symbol name="more" size={17} width={2.4} />}
    </>
  );
  return onPress ? (
    <button
      type="button"
      className="ph-row"
      data-danger={danger}
      aria-label={label}
      aria-pressed={checked === undefined ? undefined : !!checked}
      onClick={onPress}
    >
      {inside}
    </button>
  ) : (
    <div className="ph-row" data-danger={danger}>
      {inside}
    </div>
  );
}
export const Switch = ({ title, detail, icon, colour, value, set }) => (
  <Row
    title={title}
    detail={detail}
    icon={icon}
    colour={colour}
    end={<Toggle accessibilityLabel={title} value={!!value} onValueChange={set} />}
  />
);
export const Choice = ({ choices, value, set }) =>
  choices.map(([id, title, detail]) => (
    <Row key={id} title={title} detail={detail} checked={id === value} onPress={() => set(id)} />
  ));

/** The time, again on each full second or as often as asked. */
export function useNow(every = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, every - (every === 1000 ? Date.now() % 1000 : 0));
    };
    timer = setTimeout(tick, every === 1000 ? 1000 - (Date.now() % 1000) : every);
    return () => clearTimeout(timer);
  }, [every]);
  return now;
}
export const useLatest = (value) => {
  const ref = useRef(value);
  ref.current = value;
  return ref;
};
