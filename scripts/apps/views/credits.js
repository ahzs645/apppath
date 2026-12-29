// One live source line per PGMaps preview, outside the scaled and clipped phone.
export function createMapCredits(after) {
  const line = document.createElement('div');
  line.id = 'map-credit';
  line.setAttribute('role', 'group');
  line.setAttribute('aria-label', 'Map credits');
  line.hidden = true;
  after.after(line);

  let current;
  function clear() {
    line.replaceChildren();
    line.hidden = true;
  }
  return function setFrame(frame) {
    clear();
    current = frame;
    if (!frame) return;
    let publisher;
    // A map can publish before the iframe's load event. Clear only credits
    // belonging to an earlier document when the frame navigates in place.
    frame.addEventListener('load', () => {
      if (current === frame && publisher !== frame.contentDocument) {
        publisher = undefined;
        clear();
      }
    });
    frame.showCredits = (items) => {
      if (current !== frame || !frame.isConnected || !line.isConnected) return false;
      publisher = frame.contentDocument;
      const content = document.createDocumentFragment();
      for (const { text, href } of items) {
        if (!/^https?:\/\//i.test(href)) {
          content.append(text);
          continue;
        }
        const link = document.createElement('a');
        link.textContent = text;
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        content.append(link);
      }
      line.hidden = !content.textContent.trim();
      line.replaceChildren(content);
      return !line.hidden;
    };
  };
}
