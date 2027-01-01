// What TCGer leaves for its widgets, and where their links go. TCGer writes the same
// keys in EnvironmentStore.updateWidgetData. The binders and cards come from the compiled
// TCGer on this phone: each change there is kept (ios/App.swift), and the widgets show it.
// It has no wishlists, so those two are AppPath's own samples.
const card = (name, tcg, price, copies) => ({ name, tcg, price, copies });
/** What the compiled TCGer starts with. */
export const start = {
  showPricing: true,
  collections: [
    {
      name: 'First editions',
      colorHex: '#007AFF',
      cards: [
        card('Sunburst', 'Pokémon', 14, 2),
        card('Thunder', 'Pokémon', 25, 1),
        card('Forest', 'Pokémon', 5, 3),
        card('Tide', 'Pokémon', 7, 1),
        card('Flame', 'Pokémon', 15, 1),
      ],
    },
    {
      name: 'Trade binder',
      colorHex: '#AF52DE',
      cards: [
        card('Twilight', 'Magic', 10, 1),
        card('North Star', 'Magic', 8.5, 2),
        card('Tempest', 'Magic', 12, 1),
      ],
    },
  ],
};
const games = { Pokémon: 'pokemon', Magic: 'magic' };
const sum = (list, count) => list.reduce((all, one) => all + count(one), 0);
// The name of a binder is its id in the compiled app. In a link it has no spaces.
const idOf = (name) =>
  encodeURIComponent(
    name
      .toLowerCase()
      .trim()
      .replace(/[\s/?#%]+/g, '-'),
  );
export const bindersOf = ({ collections } = start) =>
  collections.map(({ name, colorHex, cards }) => ({
    id: idOf(name),
    name,
    uniqueCards: cards.length,
    totalCopies: sum(cards, ({ copies }) => copies),
    totalValue: sum(cards, ({ price, copies }) => price * copies),
    colorHex: '#' + colorHex.replace('#', ''),
  }));
/** The values that the widgets read, for a collection that the phone kept. */
export function dataOf(saved = start) {
  const binders = bindersOf(saved);
  return {
    suite: 'group.firstform.TCGer.shared',
    values: {
      'widget.lastUpdated': { ago: 0 },
      'widget.totalBinders': binders.length,
      'widget.uniqueCards': sum(binders, ({ uniqueCards }) => uniqueCards),
      'widget.totalCopies': sum(binders, ({ totalCopies }) => totalCopies),
      'widget.totalValue': sum(binders, ({ totalValue }) => totalValue),
      'widget.currencyCode': 'USD',
      'widget.showPricing': saved.showPricing,
      'widget.recentCards': saved.collections
        .flatMap(({ cards }) => cards)
        .slice(0, 5)
        .map(({ name, tcg }) => ({ name, tcg: games[tcg] || tcg })),
      'widget.binders': binders,
      'widget.wishlists': wishlists,
    },
  };
}
const wishlists = [
  {
    id: 'sky-and-sea',
    name: 'Sky and sea',
    colorHex: '#0A84FF',
    completionPercent: 60,
    ownedCards: 3,
    totalCards: 5,
    neededCardNames: ['Aurora', 'Riptide'],
  },
  {
    id: 'first-deck',
    name: 'My first deck',
    colorHex: '#FF2D55',
    completionPercent: 25,
    ownedCards: 5,
    totalCards: 20,
    neededCardNames: ['Ember', 'Moss', 'Gale', 'Boulder'],
  },
];

const compiled = (view) => ({ url: 'lab/tcger-ios/?ap-view=' + view });
const drawn = (view) => ({ url: 'lab/instant/?' + new URLSearchParams({ view }) });
/**
 * Where a tap on a widget leads on this phone. The compiled TCGer has no code for links,
 * so each goes to the start of the same screen: compiled if there is one, or else drawn
 * from the source. A binder that you made is opened by its name. The scanner needs a camera that neither has.
 */
export function screenOf(link, saved) {
  let url;
  try {
    url = new URL(link);
  } catch {
    return {};
  }
  const [place, id] = (url.protocol === 'tcger:' ? url.host + url.pathname : url.pathname.slice(1)).split(
    '/',
  );
  if (place === 'binder') {
    const sample = { 'first-editions': 'uikit-first', 'trade-binder': 'uikit-trade' }[id];
    if (sample) return compiled(sample);
    const made = bindersOf(saved).find((binder) => binder.id === id);
    if (made) return { url: 'lab/tcger-ios/?' + new URLSearchParams({ 'ap-binder': made.name }) };
    return compiled('uikit-collections');
  }
  if (place === 'collections') return compiled('uikit-collections');
  if (place === 'wishlist' || place === 'wishlists') return drawn('Wishlists');
  if (place === 'packs') return drawn('Pack opening');
  if (place === 'scan')
    return { missing: 'TCGer’s card scanner needs a camera, so it is not part of this preview.' };
  return {};
}
