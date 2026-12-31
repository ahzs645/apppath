// Takes pictures of views in this browser, in phones that nobody sees, for the
// settings that the site has no pictures of.
import { isVisible } from '../views/ready.js';
import { phoneAddress, phoneSize } from '../views/settings.js';
import { replay } from '../views/recorder.js';
import { takePicture } from './capture.js';
import { startsOf } from './flows.js';

const together = 2;

export function createCamera({ stage, pictures, settings, prepare, told }) {
  let run,
    done = 0,
    all = 0,
    finished = false;
  async function shoot(row, mine) {
    const now = { ...settings, clock: 'test', look: 'flat' };
    const [width, height] = phoneSize(now);
    const frame = document.createElement('iframe');
    frame.className = 'picture-phone';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = `width:${width}px;height:${height}px`;
    // The app keeps its canvases for a picture and does not vibrate.
    frame.appPathPictures = true;
    frame.appPathFeedback = () => {};
    prepare(frame, row);
    frame.src = phoneAddress(row, now, 'page');
    stage.append(frame);
    try {
      const until = Date.now() + 45000;
      let first;
      while (run === mine && Date.now() < until) {
        await new Promise((next) => setTimeout(next, 120));
        const doc = frame.contentDocument;
        if (!doc?.documentElement || doc.URL === 'about:blank') continue;
        const state = isVisible(doc, row.view || row);
        if (state === 'manual') {
          const wrong = row.version && doc.querySelector('#status[data-error]')?.textContent;
          if (wrong && run === mine) pictures.fail(row, now, wrong);
          return;
        }
        if (state !== 'ready') {
          first = undefined;
          continue;
        }
        first ||= Date.now();
        // The pictures inside the screen are still on their way.
        if (doc.documentElement.dataset.pictures && Date.now() - first < 8000) continue;
        if (Date.now() - first < (row.app === 'PGMaps' ? 1500 : 450)) continue;
        if (row.steps?.length) {
          const { problem } = await replay(frame, row.steps, { quick: true });
          if (problem && run === mine) pictures.fail(row, now, problem);
          if (problem) return;
          await new Promise((next) => setTimeout(next, row.app === 'PGMaps' ? 1500 : 700));
        }
        const from = row.links && startsOf(frame.contentWindow, row.links);
        const picture = await takePicture(frame);
        if (run === mine) await pictures.keep(row, now, picture, from);
        return;
      }
    } catch (error) {
      console.warn('No picture of ' + row.title, error);
    } finally {
      frame.remove();
    }
  }
  return {
    get busy() {
      return !!run;
    },
    get done() {
      return done;
    },
    get all() {
      return all;
    },
    // The last run ended by itself.
    get finished() {
      return finished;
    },
    // A ride is a whole game, so it keeps the site's picture.
    can: ({ id }) => !id.startsWith('ski-last-spike'),
    async take(rows) {
      const mine = (run = {});
      const waiting = [];
      done = 0;
      for (const row of rows) if (!(await pictures.has(row, settings))) waiting.push(row);
      if (run !== mine) return;
      all = waiting.length;
      told();
      const look = JSON.stringify(settings);
      await Promise.all(
        Array.from({ length: together }, async () => {
          while (run === mine && waiting.length) {
            await shoot(waiting.shift(), mine);
            // Another phone was chosen on the way.
            if (JSON.stringify(settings) !== look && run === mine) run = undefined;
            if (run !== mine) return;
            done++;
            told();
          }
        }),
      );
      if (run && run !== mine) return;
      run = undefined;
      finished = true;
      told();
      finished = false;
    },
    stop() {
      run = undefined;
      told();
    },
  };
}
