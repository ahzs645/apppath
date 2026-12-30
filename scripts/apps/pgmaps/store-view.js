// Launch the PGMaps screens shown in the iPhone listing. These links
// can open a draft but never save one.
import { useEffect, useRef, useState } from 'react';
import { Compression } from 'pmtiles';
import { boundedGunzip, readMiniApp } from '@/lib/mapApps/miniApp';
import { openTrailTiles } from '@/lib/mapApps/trailTiles';
import sample from 'apppath-store-loop';

// The live guide uses the current Field skin, clock and insets. Only the
// historical listing comparison sets data-store-view and forces dark mode.
const guideLoop = (window.previewRoute ?? new URL(location.href).searchParams.get('page')) === 'sample-loop';

// Approximate the listing's seven taps using Cottonwood Island Park's
// boundary as a geographic reference. PGMaps measures these coordinates.
const cottonwood = { lng: -122.72763158, lat: 53.9230963, z: 14 };
const survey = [
  [-122.73089315, 53.92403134],
  [-122.72844697, 53.92339955],
  [-122.7263012, 53.92256559],
  [-122.72527124, 53.92051852],
  [-122.7279749, 53.91905265],
  [-122.73170854, 53.92029106],
  [-122.73218061, 53.9218327],
];

// Read the official trail archive with PGMaps' validator. The renderer,
// planner and search share the package without importing it into Saved.
async function readSample() {
  const { manifest, offset, length, index } = await readMiniApp({
    size: sample.length,
    read: (start, n) => sample.subarray(start, start + n),
  });
  const tileFile = new Blob([sample.subarray(offset, offset + length)]);
  const [west, south, east, north] = manifest.bounds;
  return {
    manifest,
    key: manifest.id,
    bytes: sample.length,
    uri: URL.createObjectURL(tileFile),
    switchedFrom: { center: [(west + east) / 2, (south + north) / 2], zoom: 14, pitch: 0, bearing: 0 },
    sampleIndex: new TextDecoder().decode(sample.subarray(index.offset, index.offset + index.length)),
    sampleTiles: () =>
      openTrailTiles(
        (start, n) => tileFile.slice(start, start + n).arrayBuffer(),
        async (data, compression) => {
          if (compression === Compression.None) return data;
          if (compression !== Compression.Gzip) throw Error('Unsupported sample compression');
          return boundedGunzip(new Uint8Array(data), 16 * 1024 * 1024, 'Tile exceeds 16 MiB.').buffer;
        },
      ),
  };
}

export function useStoreView(ready, w, tools) {
  const route = document.documentElement.dataset.storeView;
  const [legend, setLegend] = useState('expanded');
  const phase = useRef('start');
  // Only the Explorer preview should start expanded. The workspace is a
  // fresh view model each render. Keep its interactive toggle in this tab.
  if (route === 'store-explorer') {
    w.legendMode = legend;
    w.setLegendMode = setLegend;
  }

  useEffect(() => {
    if (!ready || (route !== 'store-loop' && !guideLoop)) return;
    let disposed = false;
    let uri;
    readSample()
      .then((item) => {
        if (disposed) return URL.revokeObjectURL(item.uri);
        uri = item.uri;
        w.openMiniMap(item);
      })
      .catch(() => {
        if (!disposed) window.alert('The Sample loops map could not be opened.');
      });
    return () => {
      disposed = true;
      if (uri) URL.revokeObjectURL(uri);
    };
  }, [ready, route]);

  useEffect(() => {
    if (!ready || phase.current === 'done') return;
    if (phase.current === 'start') {
      phase.current = 'done';
      if (route === 'store-maps') return w.navigate('maps');
      if (route === 'store-explorer') return w.navigate('explore');
      if (route !== 'store-parks' && route !== 'store-measure') return;
      phase.current = 'parks';
      void w.open('parks', route === 'store-measure' ? cottonwood : undefined);
      return;
    }
    if (phase.current === 'parks') {
      if (w.app.id !== 'parks' || w.pending || w.previous) return;
      phase.current = 'done';
      if (w.error || w.panel || tools.draft) return;
      const park = w.results.find((p) => p.title === 'Cottonwood Island Park' && p.layer === 'Parks');
      if (route === 'store-parks') {
        if (park) {
          // Match opening the result from Search. PGMaps uses the resting
          // sheet geometry when it fits the camera to the park boundary.
          phase.current = 'search';
          w.setPanel('search');
        }
        return;
      }
      // Locate the park before zooming in, so its actual boundary stays
      // selected while sketching. The camera and the draft are independent.
      if (park) {
        w.locate(park);
        void w.open('parks', cottonwood);
      }
      phase.current = 'drawing';
      tools.start('polygon');
      return;
    }
    if(phase.current==='search'){
      if(w.panel!=='search')return;
      const park=w.results.find(p=>p.title==='Cottonwood Island Park' && p.layer==='Parks');
      if(!park || w.error || w.pending)return;
      let second;
      const first=requestAnimationFrame(()=>{
        second=requestAnimationFrame(()=>{
          phase.current='done';
          w.selectResult(park);
        });
      });
      return ()=>{cancelAnimationFrame(first);cancelAnimationFrame(second)};
    }
    // Each action consumes the preceding draft. Stop seeding before the
    // last update so Undo, Edit, Discard and Next remain entirely native.
    const points = tools.draft?.points;
    if (!points || points.length >= survey.length) {
      phase.current = 'done';
      return;
    }
    if (points.length === survey.length - 1) phase.current = 'done';
    tools.add(survey[points.length]);
  });
}

export function useStoreLoop(app, planner, openLoop, styleRevision, toggleLabels) {
  const phase = useRef('start');
  useEffect(() => {
    if (!app.sampleTiles || !styleRevision || !planner.available) return;
    if (phase.current === 'start') {
      phase.current = 'locating';
      toggleLabels?.(false);
      openLoop();
      // Field starts a walk from a chosen place. The listing's release had
      // the middle of the map as a choice.
      if (planner.startAt) planner.startAt({ point: app.switchedFrom.center, name: 'Map centre' });
      else planner.chooseStart('centre');
    } else if (phase.current === 'locating' && planner.open && (planner.from || planner.start === 'centre')) {
      phase.current = 'done';
      planner.plan();
    }
  });
}
