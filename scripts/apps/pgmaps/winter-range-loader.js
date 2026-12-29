import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep Field's own request, abort checks, streaming decoder and overlap
// sampler. GL JS workers can fetch a Blob URL directly. No browser-visible
// file protocol or second parse of the province-wide polygons is needed.
export function browserWinterRange(source) {
  const edit = (from, to) => {
    if (source.split(from).length !== 2) throw Error('Check PGMaps winter range reader');
    source = source.replace(from, to);
  };
  edit(
    `import { File, FileMode, Paths } from 'expo-file-system'
import { randomUUID } from 'expo-crypto'`,
    '',
  );
  edit('winterRangeFile(file: File, signal:', 'winterRangeFile(signal:');
  edit(
    `  file.create()
  const handle = file.open(FileMode.WriteOnly)
  try {
    await decodeChunks(bytes, signal, (chunk) => {
      handle.writeBytesSync(chunk)
      summary?.push(chunk)
    })
    return summary?.finish()
  } finally {
    handle.close()
  }`,
    `  const parts: Blob[] = []
  await decodeChunks(bytes, signal, (chunk) => {
    parts.push(new Blob([chunk]))
    summary?.push(chunk)
  })
  if (signal.aborted) throw Error('Cancelled')
  return { file: new Blob(parts, { type: 'application/geo+json' }), query: summary?.finish() }`,
  );
  edit(
    `    file: File
    query: Awaited<ReturnType<typeof winterRangeFile>>`,
    `    file: Blob
    query: Awaited<ReturnType<typeof winterRangeFile>>['query']`,
  );
  edit(
    `    const next = new File(Paths.cache, 'wars-' + randomUUID() + '.geojson')
    void winterRangeFile(next, controller.signal, base).then(
      (query) => {
        if (controller.signal.aborted) {
          if (next.exists) next.delete()
        } else setFile({ file: next, query, base })
      },
      () => {
        if (next.exists) next.delete()`,
    `    void winterRangeFile(controller.signal, base).then(
      (result) => {
        if (!controller.signal.aborted) setFile({ ...result, base })
      },
      () => {`,
  );
  // Create the URL only after a committed load. A hidden layer stays
  // mounted for quick reuse. Leaving the map or changing its data releases
  // the URL, and a late response can never replace a newer dataset.
  edit(
    `  useEffect(
    () => () => {
      if (file?.exists) file.delete()
    },
    [file],
  )
  const overlay = useMemo(() => (file ? { uri: file.uri, show } : undefined), [file, show])`,
    `  const [link, setLink] = useState<{ file: Blob; uri: string }>()
  useEffect(() => {
    if (!file) {
      setLink(undefined)
      return
    }
    const uri = URL.createObjectURL(file)
    setLink({ file, uri })
    return () => URL.revokeObjectURL(uri)
  }, [file])
  const overlay = useMemo(() => link && link.file === file ? { uri: link.uri, show } : undefined, [link, file, show])`,
  );
  return source;
}

export function installWinterRange(build, root) {
  build.onLoad({ filter: /\/maps\/useWinterRange\.ts$/ }, ({ path }) => {
    if (path !== join(root, 'src/maps/useWinterRange.ts')) return;
    return { contents: browserWinterRange(readFileSync(path, 'utf8')), loader: 'ts' };
  });
}
