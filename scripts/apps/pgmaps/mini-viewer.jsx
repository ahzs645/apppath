import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { registerTiles } from '@/pages/mini-apps/tiles';

// Scope PGMaps' Blob-only protocol to the mounted viewer. The native
// workspace can keep this map selected when another tab covers its surface.
// Remounting gives it a new protocol, and late errors are ignored.
export function LocalMiniViewer({ Viewer, app, close, dark, tabHeight, scale: initial }) {
  const [scale, setScale] = useState(initial);
  const [ready, setReady] = useState();
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    let active = true;
    let warned = false;
    const { archive, minZoom, maxZoom } = app.localArchive.tiles;
    let protocol;
    try {
      protocol = registerTiles(archive, () => {
        if (!active || warned) return;
        warned = true;
        Alert.alert('Some tiles could not be read', 'Check the mini map ZIP and open it again.');
      });
    } catch {
      latest.current();
      Alert.alert('Cannot open mini map', 'This browser could not start the local tile reader.');
      return;
    }
    setReady({
      ...app,
      localSource: { tiles: [protocol.template], minzoom: minZoom, maxzoom: maxZoom },
    });
    return () => {
      active = false;
      protocol.unregister();
    };
  }, [app]);
  if (ready?.localArchive !== app.localArchive) return null;

  // Pass only the UI inputs this viewer needs. Do not share the camera,
  // location, library, measurements, preferences or Field actions with it.
  return (
    <Viewer
      app={ready}
      close={close}
      dark={dark}
      tabHeight={tabHeight}
      scale={scale}
      setScale={setScale}
      fitRef={null}
      fix={null}
      library={null}
      maps={[]}
      measurements={{}}
    />
  );
}
