// Saves a run as one page that needs nothing else: no site, no network and no
// other file. The code of this page goes into it as one script.
const parts = ['scrub.js', 'words.js', 'issue.js', 'show.js'];

const text = async (name) => {
  const answer = await fetch(new URL(name, import.meta.url));
  if (!answer.ok) throw Error('A part of the page could not be read.');
  return answer.text();
};
// The files import only from each other, and none uses a name of another.
export const join = (files) =>
  files
    .map((code) =>
      code
        .replace(/^import\s[^;]*?\sfrom\s'\.\/[\w-]+\.js';\n/gm, '')
        .replace(/^export (?=(?:async )?function|const|let|class)/gm, ''),
    )
    .join('\n');
// Nothing in a run can end the script that it is in.
export const inScript = (value) =>
  JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028');
const plain = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const dataUrl = (blob) =>
  new Promise((done, stop) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result);
    reader.onerror = () => stop(reader.error);
    reader.readAsDataURL(blob);
  });
// The run with its pictures in it. `picture` answers with a blob, if there is one.
export async function whole(run, picture) {
  const pictures = {};
  for (const name of new Set(run.screens.map((screen) => screen.picture).filter(Boolean))) {
    const blob = await picture(name);
    if (blob) pictures[name] = await dataUrl(new Blob([blob], { type: 'image/webp' }));
  }
  return { ...run, pictures };
}

export const page = ({ run, code, style, licence }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${plain(run.title || run.view)} · Run</title>
<link rel="icon" href="data:,">
<style>${style.replace(/@font-face\s*\{[^}]*\}/g, '').replaceAll('</', '<\\/')}</style>
</head>
<body class="alone">
<main id="run"></main>
<script type="application/json" id="run-data">${inScript(run)}</script>
<script type="text/plain" id="licence">Parts of this page follow Atlas Loop, under this licence.

${licence.replaceAll('</script', '<\\/script')}</script>
<script type="module">
${code}
const run = JSON.parse(document.getElementById('run-data').textContent);
showRun(document.getElementById('run'), run, { picture: (name) => run.pictures[name] });
</script>
</body>
</html>
`;
export async function oneFile(run, picture) {
  const [full, style, licence, ...files] = await Promise.all([
    whole(run, picture),
    ...['run.css', 'atlas-loop-LICENSE.txt', ...parts].map(text),
  ]);
  return page({ run: full, code: join(files), style, licence });
}
// A run in a file: the saved page, or the run itself.
export function readFile(content) {
  const html = /^\s*<!doctype html/i.test(content);
  const data = html
    ? new DOMParser().parseFromString(content, 'text/html').getElementById('run-data')?.textContent
    : content;
  try {
    return JSON.parse(data);
  } catch {
    throw Error('There is no run in this file.');
  }
}
