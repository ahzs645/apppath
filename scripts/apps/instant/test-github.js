// Answers for GitHub from the files on this computer, so that a test does not
// ask it for hundreds of files, or a card server for pictures. `release` adds a newer TCGer: `edit` gives the
// text of its files. `down` stands for no connection.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sourceList, swiftSource } from './pack.js';

// Every picture is this green card.
export const card = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAD8AAABYCAIAAADNzLhqAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAdElEQVR4nO3OQQkAIAAAMQUrWtKUhvAxhFuCzXH2+NbSgSftnfZOe6e9095p77R32jvtnfZOe6e9095p77R32jvtnfZOe6e9095p77R32jvtnfZOe6e9095p77R32jvtnfZOe6e9095p77R32jvtnfZOe+cC+cACXWiB6TYAAAAASUVORK5CYII=',
  'base64',
);

export async function answerForGithub(target, { release, edit = (name, text) => text, down } = {}) {
  const list = JSON.parse(sourceList());
  const head = { 'Access-Control-Allow-Origin': '*' };
  const newer = 'f'.repeat(40);
  const asked = [];
  await target.route(/^https:\/\/(?:api\.github\.com|raw\.githubusercontent\.com)\//, (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    asked.push(path);
    if (down) return route.abort('internetdisconnected');
    const json = (value) => route.fulfill({ json: value, headers: head });
    const none = () => route.fulfill({ status: 404, json: {}, headers: head });
    if (url.host === 'api.github.com') {
      if (path.endsWith('/releases/latest')) return release ? json({ tag_name: release }) : none();
      if (path.endsWith('/commits/' + release)) return json({ sha: newer });
      if (path.includes('/git/trees/' + newer + ':'))
        return json({
          tree: [...list.files, ...list.pictures].map((name) => ({ type: 'blob', path: name })),
        });
      return none();
    }
    const [, sha, name] =
      path.match(/^\/ahzs645\/TCGer\/([0-9a-f]{40})\/mobile-apps\/ios\/TCGer\/TCGer\/(.+)$/) || [];
    // These are not in every checkout.
    if (list.pictures.includes(name)) return route.fulfill({ body: card, headers: head });
    const set = name?.endsWith('.imageset/Contents.json') && name.slice(0, -'Contents.json'.length);
    const picture = set && list.pictures.find((one) => one.startsWith(set));
    if (picture)
      return json({
        images: [{ filename: picture.slice(set.length), idiom: 'universal' }],
        info: { version: 1 },
      });
    const file = name && join(swiftSource, name);
    if (!file || !list.files.includes(name) || !existsSync(file)) return none();
    const text = readFileSync(file, 'utf8');
    return route.fulfill({
      body: sha === newer ? edit(name, text) : text,
      headers: { ...head, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  });
  await target.route(/^https:\/\/(?:[\w-]+\.)*(?:tcgdex\.net|pokemontcg\.io|scryfall\.io)\//, (route) =>
    down
      ? route.abort('internetdisconnected')
      : route.fulfill({ body: card, headers: { ...head, 'Content-Type': 'image/png' } }),
  );
  return asked;
}
