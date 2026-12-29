import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Only replace the native image writer and its share destination. Field still
// creates the capture, attribution, artwork, and (when requested) report.
export function browserLabExport(source) {
  const capture = '      const snapshot = await host.captureMap()';
  const save = '      async function save(png: Uint8Array) {';
  const end = '      setRequest({ image, done: (png) => void save(png).catch(failed) })';
  const view = `        <RowContent>
          <ImageWriter image={request.image} finish={request.done} failed={failed} />
        </RowContent>`;
  for (const marker of [capture, save, end, view, 'await renderLabPdf(options.title, summary, png)']) {
    if (source.split(marker).length !== 2) throw Error('Review PGMaps LensMapExport before building');
  }
  const browser = `      setRequest({
        image, filename: options.filename, title: options.title, failed,
        renderPdf: summary ? (png) => renderLabPdf(options.title, summary, png) : undefined,
        close: () => { setRequest(undefined); setBusy(undefined) },
      })`;
  const adapted =
    source.slice(0, source.indexOf(save)) + browser + source.slice(source.indexOf(end) + end.length);
  return (
    "import { MapExportPreview } from 'apppath-map-export'\n" +
    adapted
      .replace(
        capture,
        `      if (!MapExportPreview) throw Error('Map export requires the web preview or PGMaps Field.')\n` +
          capture,
      )
      .replace(view, '        <MapExportPreview request={request} />')
  );
}

export function installLabExport(build, root) {
  build.onResolve({ filter: /^apppath-map-export$/ }, ({ path }) => ({ path, external: true }));
  build.onLoad({ filter: /\/projects\/LensMapExport\.tsx$/ }, ({ path }) => {
    if (path !== join(root, 'src/projects/LensMapExport.tsx')) return;
    return { contents: browserLabExport(readFileSync(path, 'utf8')), loader: 'tsx' };
  });
}
