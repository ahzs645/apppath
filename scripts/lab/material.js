// The Swift web runtime currently emits the same thin material for all three variants.
// Keep the Swift state and layout. Restore the distinction on the matching glass surfaces.
const cards = () => {
  for (const shape of document.querySelectorAll('svg[data-background-material]')) {
    const card = shape.parentElement?.parentElement;
    if (!card?.matches('[data-clip-shape]')) continue;
    const name = [...card.querySelectorAll('span')].find((n) =>
      ['Regular', 'Clear', 'Identity'].includes(n.textContent),
    )?.textContent;
    if (!name) continue;
    card.dataset.material = name;
    const icon = [...card.querySelectorAll('span')].find((n) => n.textContent === '•');
    if (icon) icon.dataset.sparkle = '';
  }
};
new MutationObserver(cards).observe(document.body, { subtree: true, childList: true, characterData: true });
cards();
