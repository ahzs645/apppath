// What the hot reload server knows of your edits, for the agent's tools.
const say = (names) => names.map((name) => name.split('/').at(-1)).join(', ');

const phoneWords = {
  yes: 'in this app',
  behind: 'did not compile, so the phone has the one before',
  start: 'needs a new apppath open',
  no: 'not part of this app',
};
// What is not committed, and what of it the phone shows. File names are data.
export function sayCode(code, source, most = 40) {
  if (!code?.git) return source?.changes ? [`${source.changes} files are not committed.`] : [];
  const { title, doing, files, count, unknown = [] } = code;
  return [
    title && `The last commit says ${JSON.stringify(title)}.`,
    doing && `Git is in the middle of ${doing}.`,
    count
      ? `${count === 1 ? '1 file is' : count + ' files are'} not committed:`
      : 'Everything is committed, so the files and the last commit are the same.',
    ...files.slice(0, most).map(({ path, state, staged, unstaged, phone }) => {
      const stage = staged && unstaged ? ', partly staged' : staged ? ', staged' : '';
      return `- ${JSON.stringify(path)}: ${state}${stage}, ${phoneWords[phone]}`;
    }),
    count > most && `and ${count - most} more.`,
    ...unknown.map((path) => `${path} is at a commit that was not fetched, so its edits are not listed.`),
  ].filter(Boolean);
}

export async function hotState(base, get = fetch) {
  try {
    const response = await get(new URL('lab/hot/state', base));
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

// Waits until the edits that were saved are on the phone, or did not compile.
// `shown` answers with the version that the phone has.
export async function waitForChange({ base, shown, app, after, seconds, get = fetch, rest = 120 }) {
  const until = Date.now() + seconds * 1000;
  // A file that was saved just now has not been noticed yet.
  await new Promise((done) => setTimeout(done, 250));
  for (;;) {
    const state = await hotState(base, get);
    if (!state)
      throw Error('The hot reload server does not answer. Start it with apppath open, or npm run hot.');
    const news = state.changes.filter(({ version }) => version > after);
    const errors = Object.entries(state.errors).filter(([name]) => !app || name === app);
    if (!state.busy && errors.length)
      return {
        version: state.version,
        text: errors
          .map(
            ([name, message]) =>
              `${name} did not compile, and the phone still shows the last good one:\n${message}`,
          )
          .join('\n\n'),
        failed: true,
      };
    const mine = news.filter((change) => !app || !change.app || change.app === app);
    if (!state.busy && news.length) {
      const last = mine.at(-1);
      const names = [...new Set(news.flatMap((change) => change.names))];
      if (!last)
        return {
          version: state.version,
          text: `Changed: ${say(names)}. The open screen is not built from it, so it stays as it was.`,
        };
      const phone = await shown();
      if (phone?.version >= last.version)
        return {
          version: state.version,
          text:
            `On the phone now: ${say(names)}.` +
            (phone.error ? `\nIt went wrong there:\n${phone.error}` : ''),
          failed: !!phone.error,
          changed: true,
        };
    }
    if (Date.now() > until)
      return {
        version: after,
        text: state.busy
          ? `Still building after ${seconds} seconds. Call wait_for_change again.`
          : news.length
            ? `The change was built, but the phone did not take it in ${seconds} seconds. Open the view again.`
            : `No file was saved in ${seconds} seconds.`,
        failed: true,
      };
    await new Promise((done) => setTimeout(done, rest));
  }
}
