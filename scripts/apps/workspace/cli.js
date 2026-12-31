#!/usr/bin/env node
// AppPath on your own computer.
//   apppath open [folder]        see the app of this checkout, live
//   apppath mcp                  the tools for a coding agent
//   apppath workspaces           what you have
//   apppath export, import       a workspace as one file
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { sayMerge } from './merge.js';
import { reviewSource, sayReview } from './review.js';
import { appIn, known, missingParts, sayStamp, sourceOf } from './source.js';
import {
  allWorkspaces,
  createWorkspace,
  fileName,
  findWorkspace,
  unpack,
  workspaceAt,
  workspaceFor,
} from './workspace.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const help = `AppPath on your own computer

  apppath open [folder]       Show the app of this checkout. A saved file is on the phone at once.
    --workspace <name>        Use this workspace instead of the one for the repository
    --new <name>              Begin another workspace
    --untied                  Remember no repository, branch or commit
    --in-repo                 Keep the workspace in the repository, in .apppath
    --connect                 Add AppPath to the repository's .mcp.json for coding agents
    --wasmdroid               Enable full APKs in Android (1.3 GB the first time)
    --compose                 Read Kotlin screens directly, without running Gradle
    --android                 Rebuild TCGer's Android preview, and its debug APK with --wasmdroid
    --swift                   Also compile TCGer's Swift app after each change
    --editor <name>           vscode, vscode-insiders, cursor, windsurf or zed
    --port <number>           Another address. --no-browser opens no window
  apppath workspaces          List your workspaces
  apppath tie | untie         Remember the repository of a workspace, or forget it (--workspace <name>)
  apppath export [file]       Save a workspace as one file (--runs adds the runs)
  apppath import <file>       Add a workspace from such a file
    --into <name or folder>   Add what is in it to a workspace that you have
  apppath review [folder]     Look in Swift source for what App Review can refuse
  apppath expo [address]      Put the Expo app that you are working on inside the phone (8081)
    --iphone <folder>         Start that project, with its iPhone files
  apppath mcp                 The tools for a coding agent, over standard input and output

Workspaces are in ~/AppPath, or in APPPATH_HOME. Nothing is written to your
repository without --in-repo or --connect.`;

const options = {
  workspace: { type: 'string' },
  new: { type: 'string' },
  untied: { type: 'boolean' },
  'in-repo': { type: 'boolean' },
  connect: { type: 'boolean' },
  swift: { type: 'boolean' },
  android: { type: 'boolean' },
  wasmdroid: { type: 'boolean' },
  compose: { type: 'boolean' },
  editor: { type: 'string' },
  port: { type: 'string' },
  iphone: { type: 'string' },
  'no-browser': { type: 'boolean' },
  runs: { type: 'boolean' },
  into: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
};

// The workspace that a command is about, without making one.
function current(values, folder = '.') {
  if (values.workspace) return findWorkspace(values.workspace);
  const source = sourceOf(folder);
  const inside = join(source.folder, '.apppath');
  if (existsSync(join(inside, 'workspace.json'))) return workspaceAt(inside);
  const all = allWorkspaces();
  const running = all.filter((item) => item.running());
  return workspaceFor(source, all) || (running.length === 1 ? running[0] : undefined);
}
const need = (workspace) => {
  if (!workspace)
    throw Error('No workspace belongs to this folder. Name one with --workspace, or use apppath open.');
  return workspace;
};
const free = (port) =>
  new Promise((done) => {
    const server = createServer()
      .once('error', () => done(false))
      .listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });

// Only with --connect. Other servers in the file stay as they are.
export function connect(folder) {
  const file = join(folder, '.mcp.json');
  let config = {};
  if (existsSync(file))
    try {
      config = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      throw Error(file + ' could not be read, so it was left as it is.');
    }
  if (config.mcpServers?.apppath) return `${file} already has AppPath.`;
  config.mcpServers = { ...config.mcpServers, apppath: { command: 'apppath', args: ['mcp'] } };
  writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
  return 'Added AppPath to ' + file;
}

async function open(values, folder = '.') {
  if (!existsSync(folder)) throw Error('There is no folder ' + resolve(folder));
  const source = sourceOf(folder);
  const app = appIn(source.folder);
  if (!app)
    throw Error(
      `${source.folder} is not an app that AppPath can run yet. It knows ${Object.values(known)
        .map(({ title }) => title)
        .join(' and ')}.`,
    );
  const missing = missingParts(source.folder);
  const needed = missing.filter((path) => known[app].parts.includes(path));
  if (needed.length)
    throw Error(
      `${needed.join(' and ')} is empty, because this checkout has no submodules. Get them with:\n  git -C ${JSON.stringify(source.folder)} submodule update --init`,
    );
  if (missing.length)
    console.log(
      `These submodules are empty, and screens that need them can fail:\n  ${missing.join('\n  ')}\n`,
    );
  if (!existsSync(join(root, 'dist/pages/lab/pgmaps-uikit/index.html')))
    throw Error(`Build AppPath first, in ${root}. scripts/apps/README.md has the steps.`);

  if (values.workspace && values.new) throw Error('Use either --workspace or --new.');
  if (values['in-repo'] && (values.workspace || values.new))
    throw Error('--in-repo has one workspace for the repository. Leave out --workspace and --new.');
  const title = values.new || (source.repo?.split('/').at(-1) ?? known[app].title);
  const begin = (at) => createWorkspace({ name: title, app, source, tied: !values.untied, at });
  const inside = join(source.folder, '.apppath');
  const own = values['in-repo'] && !existsSync(join(inside, 'workspace.json'));
  const workspace = own
    ? begin(inside)
    : (!values.new && !values.untied && current(values, folder)) || begin();
  if (workspace.about.app !== app)
    throw Error(`“${workspace.about.name}” is a workspace for ${known[workspace.about.app]?.title}.`);
  const running = workspace.running();
  if (running) {
    const address =
      running.url +
      'AppPath-Views.html' +
      (values.compose ? '?source=1#android-home' : values.wasmdroid || values.android ? '#android-home' : '');
    console.log(`“${workspace.about.name}” is already open: ${address}`);
    if (values.compose && !running.compose)
      console.log('For Kotlin source, stop that server with Control-C and open it again with --compose.');
    else if (values.android && !running.android)
      console.log(
        'For Android edits, stop that server with Control-C and open it again with --android' +
          (values.wasmdroid ? ' --wasmdroid.' : '.'),
      );
    else if (values.wasmdroid && !running.wasmdroid)
      console.log('For Full APK, stop that server with Control-C and open it again with --wasmdroid.');
    else if (!values['no-browser']) show(address);
    return;
  }
  workspace.opened(source);

  console.log(`Workspace “${workspace.about.name}”\n  ${workspace.folder}`);
  console.log('  ' + (workspace.about.tied === false ? 'Not tied to a repository' : sayStamp(source)));
  if (values.connect) console.log(connect(source.folder));
  else
    console.log(
      '\nFor a coding agent, once for all your workspaces:\n  claude mcp add --scope user apppath -- apppath mcp\n',
    );

  const port = values.port || ((await free(4690)) ? '4690' : '0');
  const server = spawn(
    process.execPath,
    [
      'scripts/apps/hot/server.js',
      ...['--app', app, '--port', port],
      ...(values.editor ? ['--editor', values.editor] : []),
      ...(values.swift ? ['--swift'] : []),
      ...(values.android ? ['--android'] : []),
      ...(values.compose ? ['--compose'] : []),
      ...(values.wasmdroid ? ['--wasmdroid'] : []),
    ],
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'inherit'],
      env: {
        ...process.env,
        APPPATH_WORKSPACE: workspace.folder,
        ['APPPATH_' + app.toUpperCase()]: source.folder,
      },
    },
  );
  let shown = false;
  server.stdout.on('data', (text) => {
    process.stdout.write(text);
    const url = !shown && workspace.running()?.url;
    if (!url) return;
    shown = true;
    const start =
      values.wasmdroid || values.android || values.compose
        ? 'android-home'
        : app === 'pgmaps'
          ? 'explore'
          : 'instant-home';
    if (!values['no-browser']) show(`${url}AppPath-Views.html${values.compose ? '?source=1' : ''}#${start}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
  process.exitCode = await new Promise((done) => server.on('exit', (code) => done(code || 0)));
}
function show(url) {
  const [command, ...args] =
    process.platform === 'darwin'
      ? ['open', url]
      : process.platform === 'win32'
        ? ['rundll32', 'url.dll,FileProtocolHandler', url]
        : ['xdg-open', url];
  spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => console.log('Open ' + url))
    .unref();
}

async function main([command, ...rest]) {
  // The commands from before: serve, build and capture.
  if (['serve', 'build', 'capture'].includes(command)) return import('../../../src/cli.js');
  const {
    values,
    positionals: [first, ...more],
  } = parseArgs({ args: rest, options, allowPositionals: true });
  if (more.length) throw Error('Too many names: ' + more.join(' '));
  if (values.help || !command || ['help', '--help', '-h'].includes(command)) return console.log(help);
  if (command === 'open') return open(values, first);
  if (command === 'expo') {
    const server = spawn(
      process.execPath,
      [
        'scripts/apps/expo/server.js',
        first || '8081',
        ...['--port', values.port || '4695'],
        ...(values.iphone ? ['--iphone', resolve(values.iphone)] : []),
      ],
      { cwd: root, stdio: 'inherit' },
    );
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
    process.exitCode = await new Promise((done) => server.on('exit', (code) => done(code || 0)));
    return;
  }
  if (command === 'mcp') {
    const workspace = current(values);
    if (workspace) process.env.APPPATH_WORKSPACE = workspace.folder;
    return import('../agent/server.js');
  }
  if (command === 'workspaces') {
    const all = allWorkspaces();
    if (!all.length) return console.log('No workspaces yet. Go to a checkout and use apppath open.');
    for (const { about, folder, source, running, counts } of all) {
      const has = Object.entries(counts())
        .filter(([, n]) => n)
        .map(([name, n]) => `${n} ${n === 1 ? name.replace(/s$/, '') : name}`);
      console.log(
        `${about.name}${running() ? ' (open)' : ''}\n  ${about.tied === false ? 'Not tied to a repository' : sayStamp(source)}\n  ${has.join(', ') || 'Nothing in it yet'}\n  ${folder}`,
      );
    }
    return;
  }
  if (command === 'tie' || command === 'untie') {
    const workspace = need(current(values, first));
    if (workspace.running()) throw Error(`“${workspace.about.name}” is open. Stop it first.`);
    const tied = command === 'tie';
    workspace.tie(tied);
    if (tied) workspace.opened(sourceOf(first || workspace.local.folder || '.'));
    return console.log(
      tied
        ? `“${workspace.about.name}” belongs to ${sayStamp(workspace.source)}.`
        : `“${workspace.about.name}” remembers no repository, branch or commit any more.`,
    );
  }
  if (command === 'review') {
    const found = reviewSource(realpathSync(first || '.'));
    console.log(sayReview(found));
    if (found.missing.length || found.hidden.length) process.exitCode = 1;
    return;
  }
  // They were called save and load at first.
  if (command === 'export' || command === 'save') {
    const workspace = need(current(values));
    const file = resolve(first || fileName(workspace.about.name) + '.apppath.zip');
    if (existsSync(file)) throw Error(file + ' is already there.');
    writeFileSync(file, workspace.pack({ runs: values.runs }));
    return console.log(
      `Saved ${file}` + (values.runs ? '\nIt has your runs. Look through them before you share it.' : ''),
    );
  }
  if (command === 'import' || command === 'load') {
    if (!first) throw Error('Name the file: apppath import <file>');
    if (values.into) {
      const workspace = findWorkspace(values.into);
      if (workspace.running())
        throw Error(`“${workspace.about.name}” is open. Import the file in its Settings, or stop it first.`);
      const { results, runs } = workspace.add(readFileSync(first));
      return console.log(`${sayMerge(results, runs)}\n  ${workspace.folder}`);
    }
    const { about, folder } = unpack(readFileSync(first));
    return console.log(`Added “${about.name}”\n  ${folder}`);
  }
  throw Error(`There is no command “${command}”. See apppath --help`);
}
if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1]))
  main(process.argv.slice(2)).catch((error) => {
    console.error('AppPath: ' + error.message);
    process.exitCode = 1;
  });
