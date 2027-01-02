// The page with a TV and a watch, for the site.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { publishPacks } from '../packs/site.js';
import { followProject, pageOf, projectAt } from './project.js';

const here = fileURLToPath(new URL('.', import.meta.url));

/** `projects` are folders of React Native TV apps for the list on the page. The public site has none. */
export async function buildTv(site, projects = []) {
  const out = site + '/lab/tv';
  mkdirSync(out, { recursive: true });
  for (const file of ['index.html', 'tv.css']) copyFileSync(here + file, out + '/' + file);
  await build({
    entryPoints: [here + 'page.js'],
    outfile: out + '/tv.js',
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    loader: { '.swift': 'text' },
    external: ['./solid.js'],
  });
  await build({
    entryPoints: [here + 'solid.js'],
    outfile: out + '/solid.js',
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    legalComments: 'none',
    banner: {
      js: '/* Includes three.js and parts of threejs-iphone-18, both MIT. See NOTICES.txt. */',
    },
  });
  const notices = ['../node_modules/three/LICENSE', '../licenses/threejs-iphone-18.txt'];
  writeFileSync(out + '/NOTICES.txt', notices.map((name) => readFileSync(here + name, 'utf8')).join('\n\n'));
  publishPacks(site);
  rmSync(out + '/apps', { recursive: true, force: true });
  const apps = [];
  for (const project of projects.map(projectAt)) {
    const address = `apps/${apps.length + 1}/`;
    const { errors, script } = await new Promise((done, fail) => {
      // Not returned: the build would wait for its own end.
      const stop = followProject(project, (built) => {
        stop.then((end) => end()).then(() => done(built), fail);
      });
      stop.catch(fail);
    });
    if (errors.length) throw Error(`${project.name}: ${errors[0].text}`);
    mkdirSync(out + '/' + address, { recursive: true });
    writeFileSync(out + '/' + address + 'index.html', pageOf(project));
    writeFileSync(out + '/' + address + 'app.js', script);
    apps.push({ name: project.title, address: './' + address });
  }
  writeFileSync(out + '/apps.json', JSON.stringify(apps));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await buildTv('dist/pages', process.argv.slice(2));
