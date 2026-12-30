// Give PGMaps' ski ride Field's own buttons on a computer, with the stick in
// view, and start on the gear the person chose. The tutorial, mini-map and
// physics are Hart's own.
import { readFileSync as read } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only the phone with Field's native buttons keeps the stick visible while
// the player switches between keys, a mouse, touch and a pen. Hart still
// owns capture, steering, braking, pointer cancellation and keyboard input.
function updateControls(source) {
  function edit(from, to) {
    if (source.split(from).length !== 2) throw Error('Check Hart RideControls at ' + from);
    source = source.replace(from, () => to);
  }
  edit(
    'private readonly stick: HTMLElement;',
    `private readonly stick: HTMLElement;
  private readonly nativeThumbs: boolean;
  private pendingSwitch = false;`,
  );
  edit(
    'this.root = root;',
    `this.root = root;
    this.nativeThumbs = !!root.closest('[data-thumbs="native"]');`,
  );
  edit(
    "this.setTouch(window.matchMedia('(pointer: coarse)').matches)",
    "this.setTouch(this.nativeThumbs || window.matchMedia('(pointer: coarse)').matches)",
  );
  edit(
    "this.setTouch(event.pointerType === 'touch')",
    "this.setTouch(this.nativeThumbs || event.pointerType === 'touch')",
  );
  edit("toggle('is-touch', touch)", "toggle('is-touch', this.nativeThumbs || touch)");
  edit(
    'if (this.stickPointer !== null) return;',
    'if (this.stickPointer !== null || (this.nativeThumbs && !startsRideStick(this.stick, event))) return;',
  );
  edit(
    "target.closest('button, input, select, label, a, .touch-zone, .ride-pause, .ride-tuner')",
    `target.closest('button, input, select, label, a, .ride-pause, .ride-tuner') ||
      (target.closest('.touch-zone') && (!this.nativeThumbs || event.pointerType === 'touch' ||
        event.button !== 0 || this.stickPointer === event.pointerId))`,
  );
  // A ground Switch acts on the leading edge. A complete touch or accessible
  // press can land between two reads. Keep that edge until the first read
  // only, including when the button is still held. Boost and Grab are holds.
  edit(
    'press(name: ThumbButton, phase: ThumbPhase, pointer = -1): void {',
    'press(name: ThumbButton, phase: ThumbPhase, pointer = -1, switching = false): void {',
  );
  edit(
    'this.held.set(name, pointer);',
    `this.held.set(name, pointer);
      if (name === 'grab') this.pendingSwitch = this.nativeThumbs && switching;`,
  );
  edit(
    'this.held.delete(name);',
    `this.held.delete(name);
      if (name === 'grab' && phase === 'cancel') this.pendingSwitch = false;`,
  );
  edit('this.held.clear();', 'this.held.clear();\n    this.pendingSwitch = false;');
  edit(
    'read(): RideInput {',
    `read(): RideInput {
    const switching = this.pendingSwitch;
    this.pendingSwitch = false;`,
  );
  edit("this.held.has('grab')", "this.held.has('grab') || switching");
  return "import { startsRideStick } from 'apppath-ride-stick';\n" + source;
}

function updateRide(source) {
  function edit(from, to) {
    if (source.split(from).length !== 2) throw Error('Check Hart RideView at ' + from);
    source = source.replace(from, () => to);
  }
  edit(
    'this.controls.press(action, phase);',
    `const switching = action === 'grab' && phase === 'down' && !this.onLift && !this.lying &&
        this.ride.grounded && !this.ride.pushingOff && this.ride.down === 0;
      this.controls.press(action, phase, undefined, switching);`,
  );
  const start = "    let gear: Gear = 'board';";
  const end = '    this.setGear(gear);\n    try {';
  const a = source.indexOf(start),
    b = source.indexOf(end);
  if (a < 0 || b < a) throw Error('Check the Hart RideView gear');
  edit(source.slice(a, b), '    const gear = initialRideGear(container);\n');
  return "import {initialRideGear} from 'apppath-ride-gear';\n" + source;
}

export function installRide(build, repo) {
  const game = join(repo, 'vendor/hart-ski-hill/src/game');
  for (const name of ['gear', 'stick'])
    build.onResolve({ filter: new RegExp('^apppath-ride-' + name + '$') }, () => ({
      path: fileURLToPath(new URL('./ride-' + name + '.js', import.meta.url)),
    }));
  build.onLoad({ filter: /\/hart-ski-hill\/src\/game\/(controls|rideView)\.ts$/ }, ({ path }) => {
    if (path === join(game, 'controls.ts'))
      return { contents: updateControls(read(path, 'utf8')), loader: 'ts' };
    if (path === join(game, 'rideView.ts')) return { contents: updateRide(read(path, 'utf8')), loader: 'ts' };
  });
}
