// Open a fixed destination in a freshly initialized, local three-tab TCGer.
// The controls are the accessibility elements created by SwiftUI's canvas
// host. Trigger their real actions instead of replacing the Swift screen.
(() => {
  const navigation = /*__NAVIGATION__*/{};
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
