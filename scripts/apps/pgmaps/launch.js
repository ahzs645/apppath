// One-shot links from the page guide. Use PGMaps' navigation actions and data.
// A URL can select a screen, never save a place, start a transfer or edit a record.
import { useEffect, useRef } from 'react';
import catalogue from './catalogue.json';

export function usePreviewRoute(ready, w, navigation, showMini, showCloudburst, openSpecialist, layers) {
  const route = useRef(new URLSearchParams(location.search).get('page'));
  useEffect(() => {
    if (!ready || !route.current) return;
    const page = route.current;
    route.current = null;
    if (page.startsWith('store-') || page === 'sample-loop') return;
    if (['maps', 'saved', 'field', 'explore'].includes(page)) return w.navigate(page);
    if (page === 'forestry') {
      w.navigate('field');
      layers.startSurvey();
      navigation.setSheet('layers');
      return;
    }
    const specialist = new Map([
      ['trip', 'outdoors'],
      ['online-planner', 'outdoorsOnline'],
      ['online-tools', 'library'],
      ['online-forestry', 'forestry'],
      ['online-road', 'road'],
      ['online-blocks', 'blocks'],
    ]).get(page);
    if (specialist) {
      w.navigate('field');
      return openSpecialist(specialist);
    }
    if (['add', 'layers', 'packs', 'observations', 'library', 'measure', 'record'].includes(page)) {
      w.navigate('field');
      if (page === 'record') {
        const { lng, lat } = w.resultCenter();
        navigation.setTarget({ coordinate: [lng, lat], source: 'map' });
      } else navigation.setSheet(page);
      return;
    }
    if (page === 'mini') return showMini({});
    if (page === 'open-cloudburst') return showCloudburst(true);
    if (page === 'open-unbc') return w.openIndoor();
    if (page === 'open-ski-hills') return w.openSki('revelstoke');
    if (page.startsWith('mode-') && catalogue.some(([id]) => id === page)) {
      if (page !== 'mode-explorer') void w.open(page.slice(5));
      return;
    }
    if (['downloads', 'settings'].includes(page)) {
      w.navigate('maps');
      w.setPanel(page);
      return;
    }
    if (page === 'search') return w.setPanel(page);
    const project = page === 'flight' ? 'flight-paths' : /^project-([a-z0-9_-]+)$/i.exec(page)?.[1];
    const map = page === 'tool' ? 'parks' : project ? 'projects' : 'explorer';
    if (w.app.id !== map) {
      route.current = page;
      void w.open(map);
      return;
    }
    if (w.error || (w.panel && !project)) return;
    if (!w.results.length || w.pending || w.previous) {
      route.current = page;
      return;
    }
    if (['results', 'table', 'legend'].includes(page)) return w.setPanel(page);
    if (page === 'download' || page === 'data') return w.prepareMap('explorer', page === 'download');
    if (page === 'detail') return w.selectResult(w.results[0]);
    if (project) {
      const item = w.results.find((place) => place.project === project);
      if (item) w.selectResult(item);
      else w.setPanel('results');
      return;
    }
    if (page === 'tool') {
      const guide = w.tools?.find((t) => t.id === 'parks');
      if (guide) w.openTool(guide);
    }
    if (page === 'matches') {
      // Select the busiest actual point, just as tapping its marker does.
      const points = new Map();
      w.results.forEach(({ geometry }, row) => {
        if (geometry?.type !== 'Point') return;
        const key = geometry.coordinates.join(',');
        if (!points.has(key)) points.set(key, []);
        points.get(key).push({ properties: { row } });
      });
      const hits = [...points.values()].sort((a, b) => b.length - a.length)[0];
      if (hits?.length > 1) w.chooseHits(hits);
      else w.setPanel('results');
    }
  });
}

// Jump to a chapter only when the requested project has supplied its own
// scene list. Keep every subsequent gesture and map movement under PGMaps.
const query = new URLSearchParams(location.search);
const destination = window.previewDestination || {
  route: query.get('page'),
  chapter: query.get('chapter'),
  map: query.get('map'),
};

export function useStoryDestination(project, scenes, reader) {
  const applied = useRef(false);
  const matches = destination.route === 'project-' + project;
  const chapter = matches && /^[1-9]\d{0,2}$/.test(destination.chapter) ? Number(destination.chapter) : 0;
  const valid = chapter > 0 && chapter <= (scenes?.length || 0);
  useEffect(() => {
    if (!matches || !reader?.stage || !scenes?.length || applied.current) return;
    if (valid) {
      applied.current = true;
      // The authored layout can arrive after the chapters. The reader only
      // applies this size when the selected story uses a resizable sheet.
      reader.resize('half');
      reader.go(chapter - 1);
    } else if (destination.map === 'map') {
      applied.current = true;
      reader.choose('strip');
    }
  }, [matches, valid, reader, chapter, scenes]);
  return valid;
}

export const initialFlatMap = destination.route === 'project-flight-paths' && destination.map === 'flat';
