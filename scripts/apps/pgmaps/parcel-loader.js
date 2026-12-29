import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

// A cold assessment map can keep the browser busy past Field's 15 s
// deadline. The full comparison also inflates two city-wide layers per
// archived date before querying the City. Keep Field's signal, slow-load
// notice, explicit Retry and comparison button for each individual read.
export function browserParcelReads(file, source) {
  function replace(before, after) {
    if (source.split(before).length !== 2) throw Error('Check PGMaps ' + file + ' at ' + before);
    source = source.replace(before, after);
  }
  if (file === 'ParcelZoning.tsx') {
    const key = '!offline && expanded && key ? key : undefined';
    replace(`useRead(${key}, loadZones)`, `useRead(${key}, loadZones, 60000)`);
  } else if (file === 'ParcelComparison.tsx') {
    replace("useRead('city', cityDates)", "useRead('city', cityDates, 60000)");
    replace('useRead(selected, compareDates, 60000)', 'useRead(selected, compareDates, 150000)');
    // dates.status already reports loading, errors and Retry. The fallback
    // otherwise also says "unavailable" throughout a successful request.
    if (!source.includes('{dates.status}')) throw Error('Check PGMaps parcel date status');
    replace(`        ) : (
          <Text>City dates unavailable.</Text>
        )}`, '        ) : null}');
  }
  return source;
}

export function installParcelReads(build, root) {
  build.onLoad({ filter: /\/tools\/Parcel(?:Comparison|Zoning)\.tsx$/ }, ({ path }) => {
    const file = basename(path);
    if (path !== join(root, 'src/tools', file)) return;
    return { contents: browserParcelReads(file, readFileSync(path, 'utf8')), loader: 'tsx' };
  });
}
