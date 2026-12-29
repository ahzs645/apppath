// Read-only. Run against a launch folder under WALK_OUT, for example
// node scripts/apps/research/walk/verify-swift.js swiftMore44
// Each runner atomically replaces results.json, so a running folder is OK.
// --rerun prints current failed IDs and any scanner IDs still lacking
// measurements. Guard the result before passing it to test-launch.js.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import source from './launches.cjs';
import { checkSwiftEvidence, swiftCaptures } from './swift-evidence.js';

export function verifySwiftResults(reports, known, captures, { rerun = false } = {}) {
  const routes = new Map(known.map((row) => [row.id, row]));
  const current = new Map();
  const issues = [];
  let stale = 0;
  for (const { engine, items } of reports) {
    assert(['Chromium', 'WebKit'].includes(engine) && Array.isArray(items), 'Expected browser results');
    for (const item of items) {
      const { id } = item;
      if (!/^(release|project)-(?!example-)/.test(id)) continue;
      const route = routes.get(id);
      if (!route || !item.token || route.token !== item.token || route.build !== item.build) {
        stale++;
        continue;
      }
      // A later targeted retry supersedes the earlier result for this ID.
      current.set(id, item);
    }
  }
  let sheets = 0;
  let cameras = 0;
  for (const [id, item] of current) {
    try {
      assert.equal(item.passed, true, 'Browser launch did not pass');
      if (id !== item.build + '-dashboard') assert.equal(item.state, 'ready', 'Manual launch');
      const desired = captures.get(id);
      checkSwiftEvidence(item, desired);
      if (item.sheet) sheets++;
      if (desired.camera) cameras++;
    } catch (error) {
      issues.push({ id, reason: error.message.split('\n')[0] });
    }
  }
  if (rerun) {
    const retry = new Set(issues.map(({ id }) => id));
    // Only add unfinished camera checks. Other unvisited routes may
    // already be queued by the regular launch runner in another folder.
    return known
      .map(({ id }) => id)
      .filter((id) => retry.has(id) || (!current.has(id) && captures.get(id)?.camera));
  }
  return { checked: current.size, verified: current.size - issues.length, sheets, cameras, stale, issues };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const rerun = args[0] === '--rerun';
  if (rerun) args.shift();
  assert(args.length, 'Provide launch report folder names under WALK_OUT');
  const reports = args.map((folder) => {
    assert.match(folder, /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/);
    return source.read(folder + '/results');
  });
  const captures = swiftCaptures(source.read('tcger/checks'));
  const result = verifySwiftResults(reports, source.launches({ probe: true }).known, captures, { rerun });
  if (rerun) {
    for (const id of result) assert.match(id, /^(release|project)-[a-z0-9-]+$/);
    if (result.length) console.log(result.join(' '));
    else process.exitCode = 1; // Unfiltered test-launch.js selects the entire catalogue.
  } else {
    console.log(JSON.stringify(result, null, 2));
    if (!result.checked || result.issues.length) process.exitCode = 1;
  }
}
