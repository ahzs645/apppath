import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function IconButton({ icon: Icon, label, active, className = '', ...props }) {
  return (
    <button
      type="button"
      className={'icon ' + (active ? 'active ' : '') + className}
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon size={17} />
    </button>
  );
}

export function Dialog({ title, close, children, className = '' }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={className}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <IconButton className="close" label="Close" icon={X} onClick={close} />
        {children}
      </div>
    </dialog>
  );
}

export function src(review, node) {
  return review.images[review.doc.screens[node.screen].variants.light.src];
}

export function Phone({ review, node }) {
  const { width, height } = review.doc.screens[node.screen].variants.light;
  const shape = review.platform.endsWith('-web')
    ? review.platform
    : height > 1.85 * width && review.runtime === 'Web Sim'
      ? review.platform
      : '';
  return (
    <div className={'phone ' + shape}>
      <img draggable={false} alt={node.title} src={src(review, node)} width={width} height={height} />
    </div>
  );
}

export function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
