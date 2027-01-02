// What a press of the phone's own buttons means: the side button, the two for the
// volume, the Action button and Camera Control. The rules are the ones of iOS. That each
// button waits in states of its own, and the times for it, came from
// doan-labs/duo (MIT, see licenses/duo.txt).
//
//   side            Click: sleep or wake. Hold: the slider that turns the phone off.
//   side + up       Click: a screenshot. Hold: that slider.
//   up, down        The volume, again and again while held. In Camera: a photo, or a video
//                   while held.
//   action          Hold: what Settings has for it. Click: what a hold would do.
//   camera          Click: opens Camera, or takes a photo in it. Hold: a video. Slide: zoom.
export const times = { off: 1200, action: 350, first: 390, repeat: 130, video: 500 };

/**
 * `acts` has side, slider, start, shot, volume(1 | -1), photo, video(on), action, hint,
 * silent, camera and zoom(by), and says whether the phone is `off` and whether Camera is
 * in front with `inCamera`.
 */
export function createButtons(acts, { later = setTimeout, stop = clearTimeout } = {}) {
  const held = new Map();
  const wait = (name, time, act) => {
    const button = held.get(name);
    button.timer = later(() => held.get(name) === button && act(button), time);
  };
  // The side button and one for the volume, together.
  function together() {
    const side = held.get('side');
    const other = held.get('up') || held.get('down');
    for (const button of [side, other]) {
      stop(button.timer);
      button.done = true;
    }
    side.pair = other.name;
    wait('side', times.off, () => {
      side.pair = undefined;
      acts.slider();
    });
  }
  const down = {
    side() {
      wait('side', times.off, (button) => {
        button.done = true;
        if (acts.off()) acts.start();
        else acts.slider();
      });
    },
    up: () => volume('up', 1),
    down: () => volume('down', -1),
    action() {
      wait('action', times.action, (button) => {
        button.done = true;
        acts.action();
      });
    },
    silent: () => acts.silent(),
    camera(button) {
      button.slid = 0;
      if (acts.inCamera())
        wait('camera', times.video, () => {
          button.done = button.video = true;
          acts.video(true);
        });
    },
  };
  function volume(name, by) {
    if (!acts.inCamera()) {
      const again = (time) =>
        wait(name, time, () => {
          acts.volume(by);
          again(times.repeat);
        });
      acts.volume(by);
      return again(times.first);
    }
    wait(name, times.video, (button) => {
      button.done = button.video = true;
      acts.video(true);
    });
  }
  const up = {
    side: ({ done, pair }) => {
      // Together with the lower button a click does nothing.
      if (pair) return pair === 'up' && acts.shot();
      if (!done && !acts.off()) acts.side();
    },
    action: ({ done }) => done || acts.hint(),
    camera: ({ done, slid }) => done || slid || acts.camera(),
  };
  return {
    press(name) {
      if (held.has(name)) return;
      held.set(name, { name, timer: 0 });
      if (acts.off() && name !== 'side') return;
      if (['side', 'up', 'down'].includes(name) && held.has('side') && (held.has('up') || held.has('down'))) {
        // The slider is there already.
        if (!held.get('side').done) together();
        return;
      }
      down[name]?.(held.get(name));
    },
    release(name) {
      const button = held.get(name);
      if (!button) return;
      held.delete(name);
      stop(button.timer);
      if (acts.off() && name !== 'side') return;
      if (button.video) return acts.video(false);
      // Letting go of either button ends the pair.
      const side = held.get('side');
      if (side?.pair === name) {
        stop(side.timer);
        side.pair = undefined;
        if (name === 'up') acts.shot();
        return;
      }
      if (['up', 'down'].includes(name)) {
        if (!button.done && acts.inCamera()) acts.photo();
        return;
      }
      up[name]?.(button);
    },
    /** A finger that slides along Camera Control, in points. */
    slide(name, by) {
      const button = held.get(name);
      if (name !== 'camera' || !button || !acts.inCamera()) return;
      if (!button.slid && Math.abs(by) < 6) return;
      if (!button.video) stop(button.timer);
      acts.zoom(by - button.slid);
      button.slid = by;
    },
  };
}
