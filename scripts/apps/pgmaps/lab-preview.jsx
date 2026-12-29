import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { localMapExport } from './lab-export.js';

export function MapExportPreview({ request }) {
  const modal = useRef(null);
  const [ready, setReady] = useState();
  const format = request.renderPdf ? 'PDF' : 'PNG';
  useEffect(() => {
    const dialog = modal.current;
    const controller = new AbortController();
    const { signal } = controller;
    function fail(reason) {
      if (signal.aborted) return;
      controller.abort();
      request.failed(reason);
    }
    const timer = setTimeout(() => fail(Error('The map image was not ready. Please try again.')), 20000);
    try {
      if (!dialog.showModal) throw Error('This browser cannot preview a map export. Use PGMaps Field.');
      dialog.showModal();
      localMapExport(request, signal)
        .then((result) => {
          if (!signal.aborted) setReady(result);
        })
        .catch(fail)
        .finally(() => clearTimeout(timer));
    } catch (error) {
      clearTimeout(timer);
      fail(error);
    }
    return () => {
      controller.abort();
      clearTimeout(timer);
      if (dialog.open) dialog.close();
    };
  }, [request]);

  return createPortal(
    <dialog
      ref={modal}
      className="pg-map-export"
      data-testid="map-export-preview"
      aria-label={format === 'PDF' ? 'PDF report preview' : 'Map PNG preview'}
      onCancel={(event) => {
        event.preventDefault();
        request.close();
      }}
    >
      <style>{styles}</style>
      <h2>{request.title}</h2>
      {ready ? (
        <>
          <img src={ready.preview} alt={request.title + ' map'} />
          <p>{ready.credit}</p>
          {format === 'PDF' && <p>This map is part of the PDF report.</p>}
          {!ready.href && (
            <p>Downloads are unavailable here. Open the web preview directly or use PGMaps Field.</p>
          )}
        </>
      ) : (
        <p role="status">{format === 'PDF' ? 'Preparing report…' : 'Preparing map…'}</p>
      )}
      <div>
        <button type="button" onClick={request.close}>
          Cancel
        </button>
        {ready?.href && (
          <a
            download={ready.filename}
            href={ready.href}
            onClick={(event) => {
              if (!event.isTrusted) event.preventDefault();
            }}
          >
            Download {format}
          </a>
        )}
      </div>
    </dialog>,
    document.body,
  );
}

const styles = `
dialog.pg-map-export {
  margin: auto; padding: 18px 16px 14px; border: 0; border-radius: 26px;
  width: min(390px, calc(100% - 32px)); box-sizing: border-box;
  max-height: calc(100% - var(--ap-top, 24px) - 40px); overscroll-behavior: contain; overflow: auto;
  color: #131316; background: #fafafd; box-shadow: 0 12px 60px #0003;
  font: 400 14px/1.35 var(--app-font, system-ui, sans-serif); text-align: center; overflow-wrap: anywhere;
}
dialog.pg-map-export::backdrop { background: rgb(0 0 0 / 42%); }
[data-appearance=dark] dialog.pg-map-export { color: white; background: #232326; }
.pg-map-export h2 { font: 600 18px/1.25 var(--app-font, system-ui, sans-serif); margin: 0 0 12px; }
.pg-map-export img { display: block; max-height: 48vh; max-width: 100%; margin: auto; border-radius: 8px; }
.pg-map-export p { margin: 9px 0 0; }
.pg-map-export > div { display: flex; flex-wrap: wrap; margin-top: 16px; gap: 8px; }
.pg-map-export button, .pg-map-export a {
  display: flex; align-items: center; justify-content: center; flex: auto; box-sizing: border-box;
  border: 0; border-radius: 24px; min-height: 46px; padding: 9px 12px; cursor: pointer; touch-action: manipulation;
  font: 600 16px/1.2 var(--app-font, system-ui, sans-serif); color: inherit; background: rgb(128 128 135 / 16%);
}
.pg-map-export a { background: #0066d4; color: white; text-decoration: none; }
.pg-map-export :focus-visible { outline: 2px solid #007aff; outline-offset: 2px; }
`;
