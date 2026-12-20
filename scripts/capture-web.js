import { runProfile } from '../src/run-profile.js';
import { projects } from '../src/profiles.js';
import { web } from '../src/runtimes/web.js';

const [mode, app, ...sizes] = process.argv.slice(2);
const allowed =
  mode === 'native'
    ? ['ios', 'android']
    : mode === 'all'
      ? [...web.platforms, 'ios', 'android']
      : web.platforms;
const selected = projects.filter((p) => !app || app === p.id || app === 'all');
if (!selected.length || sizes.some((size) => !allowed.includes(size)))
  throw Error('Choose tcger, pgmaps or all and optional profiles: ' + allowed.join(', '));
const runId = process.env.APPPATH_RUN || 'web-' + Date.now();
for (const { id: project } of selected) {
  for (const platform of sizes.length ? sizes : allowed) {
    const id = runId + '-' + project + '-' + platform;
    console.log('Recording ' + id);
    try {
      await runProfile('captures', project, platform, runId);
    } catch (error) {
      console.error(id, error.message);
      process.exitCode = 1;
    }
  }
}
