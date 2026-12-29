// Open a fixed destination in a freshly initialized, local three-tab TCGer.
// The controls are the accessibility elements created by SwiftUI's canvas
// host. Trigger their real actions instead of replacing the Swift screen.
(() => {
  const navigation = {"uikit-first-collections":[{"name":"Folder BINDERS 2","tab":"Collections","marker":"Collections","pricing":true},{"name":"First editions Forward Sun Bolt Fill Leaf Fill Drop Fill Flame Fill Pokémon 5 cards $90.00","tab":"Collections","marker":"‹ Back","pricing":true}],"uikit-trade-collections":[{"name":"Folder BINDERS 2","tab":"Collections","marker":"Collections","pricing":true},{"name":"Trade binder Forward Moon Star Cloud Magic 3 cards $39.00","tab":"Collections","marker":"‹ Back","pricing":true}],"uikit-add-to-first":[{"name":"First editions","tab":"Home","marker":"‹ Back","pricing":true},{"name":"Add card","tab":null,"marker":"Cancel","pricing":true}],"uikit-add-to-trade":[{"name":"Trade binder","tab":"Home","marker":"‹ Back","pricing":true},{"name":"Add card","tab":null,"marker":"Cancel","pricing":true}],"uikit-add-to-first-collections":[{"name":"Folder BINDERS 2","tab":"Collections","marker":"Collections","pricing":true},{"name":"First editions Forward Sun Bolt Fill Leaf Fill Drop Fill Flame Fill Pokémon 5 cards $90.00","tab":"Collections","marker":"‹ Back","pricing":true},{"name":"Add card","tab":null,"marker":"Cancel","pricing":true}],"uikit-add-to-trade-collections":[{"name":"Folder BINDERS 2","tab":"Collections","marker":"Collections","pricing":true},{"name":"Trade binder Forward Moon Star Cloud Magic 3 cards $39.00","tab":"Collections","marker":"‹ Back","pricing":true},{"name":"Add card","tab":null,"marker":"Cancel","pricing":true}],"uikit-create-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Collections","tab":"Collections","marker":"Collections","pricing":false},{"name":"New Binder","tab":null,"marker":"Cancel","pricing":false}],"uikit-first-collections-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Collections","tab":"Collections","marker":"Collections","pricing":false},{"name":"First editions Forward Sun Bolt Fill Leaf Fill Drop Fill Flame Fill Pokémon 5 cards","tab":"Collections","marker":"‹ Back","pricing":false}],"uikit-trade-collections-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Collections","tab":"Collections","marker":"Collections","pricing":false},{"name":"Trade binder Forward Moon Star Cloud Magic 3 cards","tab":"Collections","marker":"‹ Back","pricing":false}],"uikit-trade-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Home","tab":"Home","marker":"Overview","pricing":false},{"name":"Trade binder","tab":"Home","marker":"‹ Back","pricing":false}],"uikit-search-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Home","tab":"Home","marker":"Overview","pricing":false},{"name":"Search Cards","tab":null,"marker":"Search Cards","pricing":false}],"uikit-add-to-first-collections-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Collections","tab":"Collections","marker":"Collections","pricing":false},{"name":"First editions Forward Sun Bolt Fill Leaf Fill Drop Fill Flame Fill Pokémon 5 cards","tab":"Collections","marker":"‹ Back","pricing":false},{"name":"Add card","tab":null,"marker":"Cancel","pricing":false}],"uikit-add-to-trade-collections-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Collections","tab":"Collections","marker":"Collections","pricing":false},{"name":"Trade binder Forward Moon Star Cloud Magic 3 cards","tab":"Collections","marker":"‹ Back","pricing":false},{"name":"Add card","tab":null,"marker":"Cancel","pricing":false}],"uikit-add-to-details-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Home","tab":"Home","marker":"Overview","pricing":false},{"name":"First editions","tab":"Home","marker":"‹ Back","pricing":false},{"name":"Add card","tab":null,"marker":"Cancel","pricing":false}],"uikit-add-to-trade-pricing-off":[{"name":"Settings","tab":"Settings","marker":"Settings","pricing":true},{"name":"Show pricing","tab":"Settings","marker":"Settings","pricing":false},{"name":"Home","tab":"Home","marker":"Overview","pricing":false},{"name":"Trade binder","tab":"Home","marker":"‹ Back","pricing":false},{"name":"Add card","tab":null,"marker":"Cancel","pricing":false}],"uikit-search-case-a":{"query":"a"},"uikit-search-case-b":{"query":"b"},"uikit-search-case-c":{"query":"c"},"uikit-search-case-d":{"query":"d"},"uikit-search-case-e":{"query":"e"},"uikit-search-case-f":{"query":"f"},"uikit-search-case-h":{"query":"h"},"uikit-search-case-i":{"query":"i"},"uikit-search-case-l":{"query":"l"},"uikit-search-case-m":{"query":"m"},"uikit-search-case-n":{"query":"n"},"uikit-search-case-p":{"query":"p"},"uikit-search-case-r":{"query":"r"},"uikit-search-case-s":{"query":"s"},"uikit-search-case-t":{"query":"t"},"uikit-search-case-u":{"query":"u"},"uikit-search-case-space":{"query":" "},"uikit-search-case-am":{"query":"am"},"uikit-search-case-ar":{"query":"ar"},"uikit-search-case-bu":{"query":"bu"},"uikit-search-case-di":{"query":"di"},"uikit-search-case-em":{"query":"em"},"uikit-search-case-er":{"query":"er"},"uikit-search-case-es":{"query":"es"},"uikit-search-case-fo":{"query":"fo"},"uikit-search-case-hu":{"query":"hu"},"uikit-search-case-id":{"query":"id"},"uikit-search-case-or":{"query":"or"},"uikit-search-case-th":{"query":"th"},"uikit-pick-1":{"picks":[1]},"uikit-pick-1-1":{"picks":[1,1]},"uikit-pick-1-2":{"picks":[1,2]},"uikit-pick-1-3":{"picks":[1,3]},"uikit-pick-1-4":{"picks":[1,4]},"uikit-pick-1-5":{"picks":[1,5]},"uikit-pick-1-6":{"picks":[1,6]},"uikit-pick-1-7":{"picks":[1,7]},"uikit-pick-1-8":{"picks":[1,8]},"uikit-pick-2":{"picks":[2]},"uikit-pick-2-1":{"picks":[2,1]},"uikit-pick-2-2":{"picks":[2,2]},"uikit-pick-2-3":{"picks":[2,3]},"uikit-pick-2-4":{"picks":[2,4]},"uikit-pick-2-5":{"picks":[2,5]},"uikit-pick-2-6":{"picks":[2,6]},"uikit-pick-2-7":{"picks":[2,7]},"uikit-pick-2-8":{"picks":[2,8]},"uikit-pick-3":{"picks":[3]},"uikit-pick-3-1":{"picks":[3,1]},"uikit-pick-3-2":{"picks":[3,2]},"uikit-pick-3-3":{"picks":[3,3]},"uikit-pick-3-4":{"picks":[3,4]},"uikit-pick-3-5":{"picks":[3,5]},"uikit-pick-3-6":{"picks":[3,6]},"uikit-pick-3-7":{"picks":[3,7]},"uikit-pick-3-8":{"picks":[3,8]},"uikit-pick-4":{"picks":[4]},"uikit-pick-4-1":{"picks":[4,1]},"uikit-pick-4-2":{"picks":[4,2]},"uikit-pick-4-3":{"picks":[4,3]},"uikit-pick-4-4":{"picks":[4,4]},"uikit-pick-4-5":{"picks":[4,5]},"uikit-pick-4-6":{"picks":[4,6]},"uikit-pick-4-7":{"picks":[4,7]},"uikit-pick-4-8":{"picks":[4,8]},"uikit-pick-5":{"picks":[5]},"uikit-pick-5-1":{"picks":[5,1]},"uikit-pick-5-2":{"picks":[5,2]},"uikit-pick-5-3":{"picks":[5,3]},"uikit-pick-5-4":{"picks":[5,4]},"uikit-pick-5-5":{"picks":[5,5]},"uikit-pick-5-6":{"picks":[5,6]},"uikit-pick-5-7":{"picks":[5,7]},"uikit-pick-5-8":{"picks":[5,8]},"uikit-pick-6":{"picks":[6]},"uikit-pick-6-1":{"picks":[6,1]},"uikit-pick-6-2":{"picks":[6,2]},"uikit-pick-6-3":{"picks":[6,3]},"uikit-pick-6-4":{"picks":[6,4]},"uikit-pick-6-5":{"picks":[6,5]},"uikit-pick-6-6":{"picks":[6,6]},"uikit-pick-6-7":{"picks":[6,7]},"uikit-pick-6-8":{"picks":[6,8]},"uikit-pick-7":{"picks":[7]},"uikit-pick-7-1":{"picks":[7,1]},"uikit-pick-7-2":{"picks":[7,2]},"uikit-pick-7-3":{"picks":[7,3]},"uikit-pick-7-4":{"picks":[7,4]},"uikit-pick-7-5":{"picks":[7,5]},"uikit-pick-7-6":{"picks":[7,6]},"uikit-pick-7-7":{"picks":[7,7]},"uikit-pick-7-8":{"picks":[7,8]},"uikit-pick-8":{"picks":[8]},"uikit-pick-8-1":{"picks":[8,1]},"uikit-pick-8-2":{"picks":[8,2]},"uikit-pick-8-3":{"picks":[8,3]},"uikit-pick-8-4":{"picks":[8,4]},"uikit-pick-8-5":{"picks":[8,5]},"uikit-pick-8-6":{"picks":[8,6]},"uikit-pick-8-7":{"picks":[8,7]},"uikit-pick-8-8":{"picks":[8,8]}};
  const supported = new Set([
    'home', 'recent', 'trade', 'first', 'quantity', 'settings', 'pricing-off',
    'home-pricing-off', 'details-pricing-off', 'collections-pricing-off', 'collections',
    'search', 'search-typing', 'search-card', 'search-game', 'search-binder', 'search-empty',
    'keyboard-numbers', 'keyboard-symbols', 'keyboard-emoji',
    'create', 'create-name', 'create-duplicate', 'create-note', 'create-color',
    'empty', 'collections-empty', 'samples', 'samples-scroll', 'added', 'recalculated',
    'duplicate', 'all-samples', 'samples-end', 'expanded-preview', 'preview-counter'
  ]);
  const options = [
    'Moon Twilight Magic Add', 'Star North Star Magic Add', 'Cloud Tempest Magic Add',
    'Sun Sunburst Pokémon Add', 'Bolt Fill Thunder Pokémon Add', 'Leaf Fill Forest Pokémon Add',
    'Drop Fill Tide Pokémon Add', 'Flame Fill Flame Pokémon Add'
  ];
  const search = 'Search cards or binders';
  const first = 'First editions';
  const demo = 'Weekend trades';
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

  window.launchUIKit = async (id,signal) => {
    // Only the route name comes from outside the app. It can never specify a
    // selector, input text, event, URL or operation. Held gestures stay stills.
    if (typeof id !== 'string' || !id.startsWith('uikit-')) return false;
    const key = id.slice(6);
    const path = Object.hasOwn(navigation, id) ? navigation[id] : undefined;
    if ((!supported.has(key) && !path) || document.documentElement.dataset.device !== 'tcger') return false;
    const root = document.getElementById('app');
    if (!root) return false;
    function check() {
      if(signal?.aborted || !root.isConnected)throw Error('Continuing manually.');
    }
    const named = name => [...root.querySelectorAll('[aria-label]')].find(el => el.ariaLabel === name);
    const tabItem = name => [...document.querySelectorAll('.ap-tabs [role=tab]')].find(el => el.ariaLabel === name);
    async function waitFor(read) {
      const start = performance.now();
      for (;;) {
        check();
        const result = read();
        if (result) return result;
        if (performance.now() - start > 60000)
          throw Error('TCGer could not open this view.');
        await frame();
      }
    }
    const visible = name => waitFor(() => named(name));
    async function tap(name, destination) {
      const button = await waitFor(() => {
        const control = named(name);
        return control?.matches('button:enabled:not([aria-disabled=true])') && control;
      });
      check();
      button.click();
      if (destination) await visible(destination);
      else await frame();
    }
    async function tab(name, destination) {
      const target = await waitFor(() => tabItem(name));
      check();
      target.click();
      await waitFor(() => tabItem(name)?.ariaSelected === 'true' && named(destination));
    }
    async function fill(name, value, editing = false) {
      const input = await visible(name);
      check();
      if (!input.matches('input, textarea')) throw Error('TCGer field is unavailable.');
      if (editing) input.focus({preventScroll:true});
      input.value = value;
      input.setSelectionRange(value.length, value.length);
      input.dispatchEvent(new Event('input', {bubbles:true}));
      if (editing) window.appPathKeyboard?.show(input);
      await frame();
    }
    async function scroll(y, deltaY, deltaX = 0) {
      check();
      const canvas = root.querySelector('canvas');
      canvas.dispatchEvent(new WheelEvent('wheel', {
        clientX:180, clientY:y, deltaY, deltaX, bubbles:true, cancelable:true
      }));
      await frame();
      await frame();
    }

    async function openSearch() {
      await tap('Search Cards', search);
      if (key === 'search') return;
      const query = path?.query??{
        'search-typing':'', 'search-card':'twi', 'search-game':'poké', 'search-binder':'trade',
        'search-empty':'comet', 'keyboard-numbers':'comet2', 'keyboard-symbols':'comet2#',
        'keyboard-emoji':'comet2#😀'
      }[key];
      await fill(search, query, true);
      if (query.startsWith('comet')) await visible('No matching cards or binders');
      // Phone browsers keep their native IME. The desktop keyboard is
      // available only in previews that mount it.
      const panel = window.appPathKeyboard?.element;
      if (!panel || !key.startsWith('keyboard-')) return;
      const change = name => [...panel.querySelectorAll('button[data-key]')]
        .find(b => b.dataset.key === name)?.click();
      if (key === 'keyboard-emoji') change('Emoji');
      else {
        change('Numbers or letters');
        if (key === 'keyboard-symbols') change('Change layout');
      }
    }

    async function openBinder() {
      await tab('Collections', 'New Binder');
      if (key === 'collections') return;
      await tap('New Binder', 'Binder Name');
      if (key === 'create') return;
      if (key === 'create-name') return fill('Binder Name', '', true);
      if (key === 'create-duplicate') {
        await fill('Binder Name', ' FIRST    editions ');
        return visible('A binder already has this name.');
      }
      await fill('Binder Name', demo);
      await fill('Description (optional)', 'Ready for Saturday', key === 'create-note');
      if (key === 'create-note') return;
      await tap('Teal');
      if (key === 'create-color') return;
      await tap('Create', 'No cards yet');
      if (key === 'empty') return;
      if (key === 'collections-empty') return tap('‹ Back', 'New Binder');
      await tap('Add a sample card', options[0]);
      if (path?.picks) {
        for (const [i,choice] of path.picks.entries()) {
          if (i) await tap('Add card', options[0]);
          await tap(options[choice-1], 'Add card');
        }
        return;
      }
      if (key === 'samples') return;
      if (key === 'samples-scroll') return scroll(420, 180);
      await tap(options[0], 'Twilight');
      if (key === 'added') return;
      await tab('Home', demo);
      if (key === 'recalculated') return;
      await tap(demo, 'Add card');
      for (const choice of key === 'duplicate' ? [options[0]] : options.slice(1)) {
        await tap('Add card', choice);
        await tap(choice, 'Add card');
      }
      if (key === 'duplicate' || key === 'all-samples') return;
      if (key === 'samples-end') {
        await visible('Flame');
        const bar = document.querySelector('.ap-tabs');
        for (let i = 0; i < 5 && named('Flame').getBoundingClientRect().bottom >= bar.getBoundingClientRect().top; i++)
          await scroll(451, 290);
        return;
      }
      await tab('Collections', 'New Binder');
      if (key === 'preview-counter') await scroll(241, 0, 168);
    }

    // The launcher is a boot-time helper. It never overwrites an existing
    // edited collection or operates on the five-tab app.
    await waitFor(() => named('Overview') && tabItem('Home'));
    if (!named('Folder BINDERS 2') || !named('Dollarsign Circle Fill EST. VALUE $129.00')) return false;
    if (Array.isArray(path)) {
      for (const {name,tab:selection,marker,pricing} of path) {
        if (['Home','Collections','Settings'].includes(name)) await tab(name,marker);
        else if (name === 'Show pricing') {
          await tap(name);
          await waitFor(() => named(name)?.ariaChecked === String(pricing));
        } else await tap(name,marker);
        if (selection) await waitFor(() => tabItem(selection)?.ariaSelected === 'true');
        await frame();
      }
    } else if (key.startsWith('search') || key.startsWith('keyboard-')) {
      await openSearch();
    } else if (key === 'settings' || key.endsWith('pricing-off')) {
      await tab('Settings', 'Show pricing');
      if (key !== 'settings') {
        await tap('Show pricing');
        await waitFor(() => named('Show pricing')?.ariaChecked === 'false');
        if (key === 'collections-pricing-off') await tab('Collections', 'New Binder');
        else if (key !== 'pricing-off') {
          await tab('Home', 'Overview');
          if (key === 'details-pricing-off') await tap(first, 'Add card');
        }
      }
    } else if (key === 'first' || key === 'quantity' || key === 'trade') {
      await tap(key === 'trade' ? 'Trade binder' : first, 'Add card');
      if (key === 'quantity') await tap('+');
    } else if (key === 'recent') {
      await scroll(484, 208);
    } else if (key !== 'home') {
      await openBinder();
    }
    await frame();
    return true;
  };
})();

const allowed = new Set(["uikit-home","uikit-recent","uikit-trade","uikit-search","uikit-search-typing","uikit-search-card","uikit-search-game","uikit-search-binder","uikit-search-empty","uikit-keyboard-numbers","uikit-keyboard-symbols","uikit-keyboard-emoji","uikit-first","uikit-quantity","uikit-settings","uikit-pricing-off","uikit-home-pricing-off","uikit-details-pricing-off","uikit-collections-pricing-off","uikit-collections","uikit-create","uikit-create-name","uikit-create-duplicate","uikit-create-note","uikit-create-color","uikit-empty","uikit-collections-empty","uikit-samples","uikit-samples-scroll","uikit-added","uikit-recalculated","uikit-duplicate","uikit-all-samples","uikit-samples-end","uikit-expanded-preview","uikit-preview-counter","uikit-first-collections","uikit-trade-collections","uikit-add-to-first","uikit-add-to-trade","uikit-add-to-first-collections","uikit-add-to-trade-collections","uikit-create-pricing-off","uikit-first-collections-pricing-off","uikit-trade-collections-pricing-off","uikit-trade-pricing-off","uikit-search-pricing-off","uikit-add-to-first-collections-pricing-off","uikit-add-to-trade-collections-pricing-off","uikit-add-to-details-pricing-off","uikit-add-to-trade-pricing-off","uikit-search-case-a","uikit-search-case-b","uikit-search-case-c","uikit-search-case-d","uikit-search-case-e","uikit-search-case-f","uikit-search-case-h","uikit-search-case-i","uikit-search-case-l","uikit-search-case-m","uikit-search-case-n","uikit-search-case-p","uikit-search-case-r","uikit-search-case-s","uikit-search-case-t","uikit-search-case-u","uikit-search-case-space","uikit-search-case-am","uikit-search-case-ar","uikit-search-case-bu","uikit-search-case-di","uikit-search-case-em","uikit-search-case-er","uikit-search-case-es","uikit-search-case-fo","uikit-search-case-hu","uikit-search-case-id","uikit-search-case-or","uikit-search-case-th","uikit-pick-1","uikit-pick-1-1","uikit-pick-1-2","uikit-pick-1-3","uikit-pick-1-4","uikit-pick-1-5","uikit-pick-1-6","uikit-pick-1-7","uikit-pick-1-8","uikit-pick-2","uikit-pick-2-1","uikit-pick-2-2","uikit-pick-2-3","uikit-pick-2-4","uikit-pick-2-5","uikit-pick-2-6","uikit-pick-2-7","uikit-pick-2-8","uikit-pick-3","uikit-pick-3-1","uikit-pick-3-2","uikit-pick-3-3","uikit-pick-3-4","uikit-pick-3-5","uikit-pick-3-6","uikit-pick-3-7","uikit-pick-3-8","uikit-pick-4","uikit-pick-4-1","uikit-pick-4-2","uikit-pick-4-3","uikit-pick-4-4","uikit-pick-4-5","uikit-pick-4-6","uikit-pick-4-7","uikit-pick-4-8","uikit-pick-5","uikit-pick-5-1","uikit-pick-5-2","uikit-pick-5-3","uikit-pick-5-4","uikit-pick-5-5","uikit-pick-5-6","uikit-pick-5-7","uikit-pick-5-8","uikit-pick-6","uikit-pick-6-1","uikit-pick-6-2","uikit-pick-6-3","uikit-pick-6-4","uikit-pick-6-5","uikit-pick-6-6","uikit-pick-6-7","uikit-pick-6-8","uikit-pick-7","uikit-pick-7-1","uikit-pick-7-2","uikit-pick-7-3","uikit-pick-7-4","uikit-pick-7-5","uikit-pick-7-6","uikit-pick-7-7","uikit-pick-7-8","uikit-pick-8","uikit-pick-8-1","uikit-pick-8-2","uikit-pick-8-3","uikit-pick-8-4","uikit-pick-8-5","uikit-pick-8-6","uikit-pick-8-7","uikit-pick-8-8"]);
// Only the fresh, local TCGer sample is eligible. An actual touch, click,
// scroll or keystroke takes priority over the rest of the boot sequence.
const state = document.documentElement.dataset;
const key = new URL(location.href).searchParams.get('ap-view');
const input = new AbortController();
state.shortcut = 'opening';
for (const kind of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'pagehide']) {
  addEventListener(
    kind,
    (e) => {
      if (e.isTrusted) input.abort();
    },
    { capture: true, passive: true, signal: input.signal },
  );
}
try {
  const opened = allowed.has(key) && (await window.launchUIKit(key, input.signal));
  state.shortcut = opened && !input.signal.aborted ? 'ready' : 'manual';
} catch {
  state.shortcut = 'manual';
} finally {
  input.abort();
  delete window.launchUIKit;
}
